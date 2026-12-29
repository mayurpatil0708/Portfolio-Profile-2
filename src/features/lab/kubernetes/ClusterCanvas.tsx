import { useEffect, useMemo, useRef, useState } from 'react'
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Maximize2,
  Minimize2,
  Network,
  RotateCcw,
  ZoomIn,
  ZoomOut,
} from 'lucide-react'
import type {
  ClusterMetrics,
  ClusterState,
  PodState,
  SelectedResourceRef,
  WorkerNodeState,
} from '../shared/simulationTypes.ts'
import { getReadyServicePods } from './simulationEngine.ts'
import { Pod } from './Pod.tsx'
import { WorkerNode } from './WorkerNode.tsx'

export interface ClusterCanvasProps {
  state: ClusterState
  metrics: ClusterMetrics
  selectedResource: SelectedResourceRef | null
  onSelectResource: (resource: SelectedResourceRef) => void
  onDeletePod?: (pod: PodState) => void
  compact?: boolean
  reducedMotion?: boolean
  isExpanded?: boolean
  onToggleExpand?: () => void
}

const ROLLOUT_BADGE_MAP: Record<
  ClusterState['rolloutStatus'],
  { label: string; color: string }
> = {
  idle: { label: 'Stable', color: 'var(--lab-healthy)' },
  rolling: { label: 'Rolling update', color: 'var(--lab-warning)' },
  paused: { label: 'Rollout paused', color: 'var(--lab-warning)' },
  stalled: { label: 'Rollout stalled', color: 'var(--lab-failure)' },
  complete: { label: 'Rollout complete', color: 'var(--lab-healthy)' },
}

export function ClusterCanvas({
  state,
  metrics,
  selectedResource,
  onSelectResource,
  onDeletePod,
  compact = false,
  reducedMotion = false,
  isExpanded = false,
  onToggleExpand,
}: ClusterCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const [isInView, setIsInView] = useState(true)
  const [zoom, setZoom] = useState<number>(1)

  useEffect(() => {
    const el = containerRef.current
    if (!el || typeof IntersectionObserver === 'undefined') return
    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0]
        if (entry) setIsInView(entry.isIntersecting)
      },
      { threshold: 0.05 },
    )
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  const readyPods = useMemo(() => getReadyServicePods(state), [state])
  const readyPodIds = useMemo(() => new Set(readyPods.map((p) => p.id)), [readyPods])
  const pendingPods = useMemo(
    () => state.pods.filter((p) => p.nodeId === null),
    [state.pods],
  )

  const nodePodsMap = useMemo(() => {
    const map = new Map<string, PodState[]>()
    for (const node of state.nodes) {
      map.set(node.id, [])
    }
    for (const pod of state.pods) {
      if (pod.nodeId && map.has(pod.nodeId)) {
        map.get(pod.nodeId)!.push(pod)
      }
    }
    return map
  }, [state.nodes, state.pods])

  const shouldAnimateTraffic = !reducedMotion && isInView && !state.paused && readyPods.length > 0
  const rolloutBadge = ROLLOUT_BADGE_MAP[state.rolloutStatus]
  const selectedPodId = selectedResource?.kind === 'Pod' ? selectedResource.id : null
  const isServiceSelected = selectedResource?.kind === 'Service'
  const isDeploymentSelected = selectedResource?.kind === 'Deployment'

  const handleSelectPod = (pod: PodState) => {
    onSelectResource({ kind: 'Pod', id: pod.id })
  }

  const handleSelectNode = (node: WorkerNodeState) => {
    onSelectResource({ kind: 'Node', id: node.id })
  }

  // Compute anchor x positions for the 3 worker columns inside SVG viewBox 0..600
  const nodeCount = state.nodes.length
  const getNodeCenterX = (index: number) => ((index + 0.5) / Math.max(1, nodeCount)) * 600

  return (
    <div
      ref={containerRef}
      className={`flex min-w-0 flex-col border border-[var(--border-hairline)] ${
        compact ? 'gap-2.5 p-2.5' : 'gap-3 p-3.5 sm:p-4'
      }`}
      style={{
        backgroundColor: 'var(--lab-canvas)',
        backgroundImage:
          'linear-gradient(to right, var(--lab-grid) 1px, transparent 1px), linear-gradient(to bottom, var(--lab-grid) 1px, transparent 1px)',
        backgroundSize: '28px 28px',
      }}
      aria-label={`Simulated Kubernetes cluster ${state.clusterName}`}
    >
      {/* Inline scoped animation keyframes for active Service traffic */}
      <style>{`
        @keyframes lab-traffic-dash {
          from { stroke-dashoffset: 24; }
          to { stroke-dashoffset: 0; }
        }
      `}</style>

      {/* Top cluster telemetry bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-hairline)] pb-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onSelectResource({ kind: 'Deployment', id: state.deploymentName })}
            aria-pressed={isDeploymentSelected}
            className="inline-flex min-h-[36px] items-center gap-1.5 border px-2.5 font-mono text-[11px] font-semibold transition-colors"
            style={{
              backgroundColor: isDeploymentSelected ? 'var(--lab-interactive)' : 'var(--lab-surface)',
              borderColor: isDeploymentSelected ? 'var(--lab-k8s-blue)' : 'var(--border-hairline)',
              color: 'var(--lab-text)',
            }}
          >
            <Activity className="h-3.5 w-3.5 text-[var(--lab-k8s-blue)]" aria-hidden="true" />
            <span>deployment/{state.deploymentName}</span>
          </button>

          <span
            className="inline-flex items-center gap-1 border border-[var(--border-hairline)] bg-[var(--lab-surface)] px-2 py-1 font-mono text-[10.5px] font-medium"
            style={{ color: rolloutBadge.color }}
          >
            {state.rolloutStatus === 'stalled' ? (
              <AlertTriangle className="h-3 w-3" aria-hidden="true" />
            ) : (
              <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
            )}
            <span>{rolloutBadge.label}</span>
          </span>
        </div>

        <dl className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[10.5px] tabular-nums text-[var(--lab-text-secondary)]">
          <div className="flex items-center gap-1">
            <dt>Desired</dt>
            <dd className="font-semibold text-[var(--lab-text)]">{metrics.desired}</dd>
          </div>
          <div className="flex items-center gap-1">
            <dt>Ready</dt>
            <dd
              className="font-semibold"
              style={{
                color:
                  metrics.ready === metrics.desired && metrics.desired > 0
                    ? 'var(--lab-healthy)'
                    : metrics.ready === 0
                      ? 'var(--lab-failure)'
                      : 'var(--lab-warning)',
              }}
            >
              {metrics.ready}/{metrics.desired}
            </dd>
          </div>
          <div className="flex items-center gap-1">
            <dt>Cap</dt>
            <dd className="font-semibold text-[var(--lab-text)]">
              {metrics.usedCapacity}/{metrics.totalCapacity}
            </dd>
          </div>
          {!compact && (
            <div className="flex items-center gap-1">
              <dt>Tick</dt>
              <dd className="text-[var(--lab-text)]">#{state.tick}</dd>
            </div>
          )}
        </dl>

        {!compact && (
          <div
            className="flex flex-wrap items-center gap-1"
            role="group"
            aria-label="Cluster canvas zoom controls"
          >
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(0.75, Number((z - 0.1).toFixed(2))))}
              disabled={zoom <= 0.75}
              aria-label="Zoom out cluster canvas"
              className="inline-flex h-[32px] w-[32px] items-center justify-center border border-[var(--border-hairline)] bg-[var(--lab-surface)] text-[var(--lab-text)] hover:border-[var(--lab-k8s-blue)] disabled:opacity-35"
            >
              <ZoomOut className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
            <span className="min-w-[38px] text-center font-mono text-[10px] tabular-nums text-[var(--lab-text-secondary)]">
              {Math.round(zoom * 100)}%
            </span>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(1.3, Number((z + 0.1).toFixed(2))))}
              disabled={zoom >= 1.3}
              aria-label="Zoom in cluster canvas"
              className="inline-flex h-[32px] w-[32px] items-center justify-center border border-[var(--border-hairline)] bg-[var(--lab-surface)] text-[var(--lab-text)] hover:border-[var(--lab-k8s-blue)] disabled:opacity-35"
            >
              <ZoomIn className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => setZoom(1)}
              className="min-h-[32px] border border-[var(--border-hairline)] bg-[var(--lab-surface)] px-2 font-mono text-[10px] text-[var(--lab-text-secondary)] hover:border-[var(--lab-k8s-blue)] hover:text-[var(--lab-text)]"
            >
              Fit
            </button>
            <button
              type="button"
              onClick={() => setZoom(1)}
              aria-label="Reset cluster canvas view"
              title="Reset view"
              className="inline-flex h-[32px] w-[32px] items-center justify-center border border-[var(--border-hairline)] bg-[var(--lab-surface)] text-[var(--lab-text-secondary)] hover:border-[var(--lab-k8s-blue)] hover:text-[var(--lab-text)]"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
            {onToggleExpand && (
              <button
                type="button"
                onClick={onToggleExpand}
                aria-pressed={isExpanded}
                aria-label={isExpanded ? 'Collapse cluster canvas' : 'Expand cluster canvas'}
                className="hidden min-h-[32px] items-center gap-1 border border-[var(--border-hairline)] bg-[var(--lab-surface)] px-2 font-mono text-[10px] text-[var(--lab-text)] hover:border-[var(--lab-k8s-blue)] lg:inline-flex"
              >
                {isExpanded ? (
                  <>
                    <Minimize2 className="h-3 w-3" aria-hidden="true" />
                    <span>Panels</span>
                  </>
                ) : (
                  <>
                    <Maximize2 className="h-3 w-3" aria-hidden="true" />
                    <span>Expand</span>
                  </>
                )}
              </button>
            )}
          </div>
        )}
      </div>

      <div className={zoom !== 1 ? 'overflow-x-auto pb-1' : 'min-w-0'}>
        <div
          className="flex min-w-0 flex-col gap-2.5"
          style={
            zoom !== 1
              ? {
                  width: `${Math.round(zoom * 100)}%`,
                  minWidth: zoom < 1 ? '100%' : undefined,
                  transformOrigin: 'top left',
                }
              : undefined
          }
        >

      {/* Service entry point */}
      <div className="flex flex-col items-center">
        <button
          type="button"
          onClick={() => onSelectResource({ kind: 'Service', id: state.serviceName })}
          aria-pressed={isServiceSelected}
          className="flex min-h-[48px] w-full max-w-[440px] items-center justify-between gap-3 border px-3.5 py-2 text-left transition-colors"
          style={{
            backgroundColor: isServiceSelected ? 'var(--lab-interactive)' : 'var(--lab-surface)',
            borderColor: isServiceSelected
              ? 'var(--lab-vermilion)'
              : readyPods.length > 0
                ? 'var(--lab-healthy)'
                : 'var(--lab-failure)',
            borderWidth: isServiceSelected ? '2px' : '1px',
          }}
        >
          <div className="flex min-w-0 items-center gap-2">
            <Network
              className="h-4 w-4 shrink-0"
              style={{
                color: readyPods.length > 0 ? 'var(--lab-healthy)' : 'var(--lab-failure)',
              }}
              aria-hidden="true"
            />
            <div className="min-w-0">
              <div className="truncate font-mono text-[12px] font-semibold text-[var(--lab-text)]">
                Service · {state.serviceName}
              </div>
              <div className="truncate font-mono text-[10px] text-[var(--lab-text-secondary)]">
                app={state.deploymentName} · Ready pods only
              </div>
            </div>
          </div>
          <span
            className="shrink-0 font-mono text-[11px] font-semibold tabular-nums"
            style={{
              color: readyPods.length > 0 ? 'var(--lab-healthy)' : 'var(--lab-failure)',
            }}
          >
            {readyPods.length} active
          </span>
        </button>

        {/* Traffic connector: vertical stem in compact stacked mode, 3-branch SVG in full mode */}
        {compact ? (
          <div className="flex flex-col items-center py-0.5" aria-hidden="true">
            <svg viewBox="0 0 24 20" className="h-5 w-6 select-none">
              <line
                x1="12"
                y1="0"
                x2="12"
                y2="16"
                stroke={readyPods.length > 0 ? 'var(--lab-healthy)' : 'var(--border-hairline)'}
                strokeWidth="2"
                strokeDasharray={readyPods.length > 0 ? '4 4' : '2 4'}
                style={
                  readyPods.length > 0 && shouldAnimateTraffic
                    ? { animation: 'lab-traffic-dash 0.9s linear infinite' }
                    : undefined
                }
              />
              <circle
                cx="12"
                cy="17"
                r="2.8"
                fill={readyPods.length > 0 ? 'var(--lab-healthy)' : 'var(--lab-text-secondary)'}
              />
            </svg>
          </div>
        ) : (
          <svg
            viewBox="0 0 600 54"
            className="h-12 w-full select-none sm:h-[54px]"
            aria-hidden="true"
          >
            {state.nodes.map((node, idx) => {
              const nodePods = nodePodsMap.get(node.id) ?? []
              const readyCountOnNode = nodePods.filter((p) => readyPodIds.has(p.id)).length
              const endX = getNodeCenterX(idx)
              const pathD = `M 300 0 C 300 22, ${endX} 22, ${endX} 54`
              const isActive = readyCountOnNode > 0

              return (
                <g key={node.id}>
                  <path
                    d={pathD}
                    fill="none"
                    stroke={isActive ? 'var(--lab-healthy)' : 'var(--border-hairline)'}
                    strokeWidth={isActive ? '2' : '1.25'}
                    strokeDasharray={isActive ? '6 6' : '3 5'}
                    opacity={isActive ? 0.9 : 0.65}
                    style={
                      isActive && shouldAnimateTraffic
                        ? { animation: 'lab-traffic-dash 0.9s linear infinite' }
                        : undefined
                    }
                  />
                  <circle
                    cx={endX}
                    cy="50"
                    r={isActive ? '3.5' : '2.5'}
                    fill={isActive ? 'var(--lab-healthy)' : 'var(--lab-text-secondary)'}
                  />
                  <rect
                    x={endX - 28}
                    y="23"
                    width="56"
                    height="17"
                    rx="3"
                    fill="var(--lab-canvas)"
                    stroke={isActive ? 'var(--lab-healthy)' : 'var(--border-hairline)'}
                    strokeWidth="0.75"
                  />
                  <text
                    x={endX}
                    y="35"
                    textAnchor="middle"
                    fontFamily="IBM Plex Mono, monospace"
                    fontSize="9.5"
                    fill={isActive ? 'var(--lab-healthy)' : 'var(--lab-text-secondary)'}
                  >
                    {readyCountOnNode} ready
                  </text>
                </g>
              )
            })}
          </svg>
        )}
      </div>

      {/* Worker Nodes Grid */}
      <div
        className={`grid min-w-0 gap-2.5 ${
          compact ? 'grid-cols-1' : 'grid-cols-1 md:grid-cols-3'
        }`}
      >
        {state.nodes.map((node) => (
          <WorkerNode
            key={node.id}
            node={node}
            pods={nodePodsMap.get(node.id) ?? []}
            selectedPodId={selectedPodId}
            selectedNode={selectedResource?.kind === 'Node' && selectedResource.id === node.id}
            onSelectNode={handleSelectNode}
            onSelectPod={handleSelectPod}
            onDeletePod={onDeletePod}
            compact={compact}
            reducedMotion={reducedMotion}
          />
        ))}
      </div>

      {/* Unscheduled / Pending queue */}
      {pendingPods.length > 0 && (
        <div
          className="border border-dashed border-[var(--lab-warning)] bg-[var(--lab-surface)] p-2.5"
          role="region"
          aria-label="Unscheduled pending pods queue"
        >
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2 font-mono text-[11px]">
            <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--lab-warning)]">
              <Clock className="h-3.5 w-3.5" aria-hidden="true" />
              Pending Queue ({pendingPods.length})
            </span>
            <span className="text-[10px] text-[var(--lab-text-secondary)]">
              {metrics.remainingCapacity === 0
                ? 'Insufficient cluster capacity — scale down or add node slots'
                : 'Awaiting next scheduler tick'}
            </span>
          </div>
          <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
            {pendingPods.map((pod) => (
              <Pod
                key={pod.id}
                pod={pod}
                selected={selectedPodId === pod.id}
                onSelect={handleSelectPod}
                onDelete={onDeletePod}
                compact={compact}
                reducedMotion={reducedMotion}
              />
            ))}
          </div>
        </div>
      )}
        </div>
      </div>

      {/* Compact legend for non-color accessibility */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-hairline)] pt-2 font-mono text-[10px] text-[var(--lab-text-secondary)]">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className="inline-flex items-center gap-1">
            <span aria-hidden="true" style={{ color: 'var(--lab-k8s-blue)' }}>●</span> v1
          </span>
          <span className="inline-flex items-center gap-1">
            <span aria-hidden="true" style={{ color: 'var(--lab-vermilion)' }}>▲</span> v2
          </span>
          <span className="inline-flex items-center gap-1">
            <span aria-hidden="true" style={{ color: 'var(--lab-v3)' }}>◆</span> v3
          </span>
          <span className="text-[var(--border-hairline)]">|</span>
          <span>Solid: Running</span>
          <span>Dotted: Pending</span>
          <span>Dashed: Starting / Terminating / Unready</span>
        </div>
        <span>Simulated · Not a live cluster</span>
      </div>
    </div>
  )
}
