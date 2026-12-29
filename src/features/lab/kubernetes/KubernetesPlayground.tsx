import { useEffect, useMemo, useRef, useState } from 'react'
import {
  Activity,
  BarChart3,
  BookOpen,
  ChevronRight,
  FastForward,
  Minus,
  PanelRightClose,
  PanelRightOpen,
  Pause,
  Play,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  Terminal,
  Undo2,
  X,
} from 'lucide-react'
import { useMediaQuery } from '../../../hooks/useMediaQuery.ts'
import { useSimulation } from '../shared/SimulationProvider.tsx'
import {
  DEFAULT_REPLICAS,
  MAX_REPLICAS,
  MIN_REPLICAS,
  type PodVersion,
} from '../shared/simulationTypes.ts'
import { ClusterCanvas } from './ClusterCanvas.tsx'
import { DeploymentControls } from './DeploymentControls.tsx'
import { EventTimeline } from './EventTimeline.tsx'
import { KubernetesChallenges } from './KubernetesChallenges.tsx'
import { ReplicaControls } from './ReplicaControls.tsx'
import { ResourceInspector } from './ResourceInspector.tsx'
import { generateYaml, getTopMetrics } from './simulationEngine.ts'
import { YamlViewer } from './YamlViewer.tsx'

export type KubernetesPendingAction =
  | 'start-k8s-tour'
  | 'simulate-pod-recovery'
  | 'simulate-rolling-update'
  | 'reset-k8s'

export type KubernetesCrossTool = 'terminal' | 'monitoring' | 'pipeline' | 'challenges'

export interface KubernetesPlaygroundProps {
  reducedMotion: boolean
  pendingAction?: KubernetesPendingAction
  onConsumePendingAction?: () => void
  onOpenTool?: (tool: KubernetesCrossTool) => void
}

type WorkbenchTab = 'events' | 'inspector' | 'yaml' | 'history' | 'metrics' | 'learning'

interface TourStep {
  title: string
  body: string
}

const TOUR_STEPS: TourStep[] = [
  {
    title: '1. Worker Nodes & Desired Replicas',
    body: 'Adjust desired replicas (0–12). The scheduler places Pending pods on the least-loaded ready node with free capacity — lower node capacity to explore FailedScheduling.',
  },
  {
    title: '2. Service Ready Endpoints Only',
    body: 'web-service routes animated traffic only to pods that are Running and Ready (1/1). Pending, Starting, Terminating, Unavailable, and failed-readiness pods are excluded immediately.',
  },
  {
    title: '3. Rolling Updates & Stalled Readiness',
    body: 'Start a rolling update to v2 or v3 and tune maxSurge / maxUnavailable. Simulate failed rollout readiness to see healthy previous pods remain active until recovered or rolled back.',
  },
  {
    title: '4. Inspect YAML, Logs, Metrics & Self-Healing',
    body: 'Select any resource to inspect illustrative YAML, simulated pod logs, and deterministic top metrics. Deleting a pod triggers ReplicaSet self-healing on the next tick.',
  },
]

const ROLLOUT_TONE: Record<string, string> = {
  idle: 'var(--lab-healthy)',
  rolling: 'var(--lab-warning)',
  paused: 'var(--lab-warning)',
  stalled: 'var(--lab-failure)',
  complete: 'var(--lab-healthy)',
}

export function KubernetesPlayground({
  reducedMotion,
  pendingAction,
  onConsumePendingAction,
  onOpenTool,
}: KubernetesPlaygroundProps) {
  const isDesktop = useMediaQuery('(min-width: 1024px)')
  const isXl = useMediaQuery('(min-width: 1280px)')

  const {
    state,
    dispatch,
    metrics,
    completedChallenges,
    markChallengeComplete,
    resetChallenges,
    resetCluster,
    setLastOpenedLab,
    guidedTourOpen,
    setGuidedTourOpen,
  } = useSimulation()

  const [inspectorOpen, setInspectorOpen] = useState(true)
  const [canvasExpanded, setCanvasExpanded] = useState(false)
  const [tourStep, setTourStep] = useState(0)
  const [activeTab, setActiveTab] = useState<WorkbenchTab>('events')
  const sawStalledRef = useRef(false)

  useEffect(() => {
    setLastOpenedLab('kubernetes')
  }, [setLastOpenedLab])

  // Keep challenge auto-completion running even when Learning tab is not mounted
  useEffect(() => {
    if (
      state.desiredReplicas === 6 &&
      metrics.ready === 6 &&
      !completedChallenges.includes('k8s-scale-6')
    ) {
      markChallengeComplete('k8s-scale-6')
    }
    const sawDelete = state.events.some((ev) => ev.reason === 'Deleted')
    if (
      sawDelete &&
      state.desiredReplicas > 0 &&
      metrics.ready === state.desiredReplicas &&
      !completedChallenges.includes('k8s-delete-recover')
    ) {
      markChallengeComplete('k8s-delete-recover')
    }
    if (
      state.rolloutStatus === 'complete' &&
      state.activeVersion === 'v2' &&
      metrics.ready === state.desiredReplicas &&
      state.desiredReplicas > 0 &&
      !completedChallenges.includes('k8s-rollout-v2')
    ) {
      markChallengeComplete('k8s-rollout-v2')
    }
    if (
      state.rolloutStatus === 'stalled' ||
      state.events.some((ev) => ev.reason === 'ProgressDeadlineExceeded')
    ) {
      sawStalledRef.current = true
    }
    const sawRecovered = state.events.some(
      (ev) => ev.reason === 'ReadinessRecovered' && ev.object.startsWith('deployment/'),
    )
    if (
      sawStalledRef.current &&
      sawRecovered &&
      state.rolloutStatus !== 'stalled' &&
      !completedChallenges.includes('k8s-recover-stalled')
    ) {
      markChallengeComplete('k8s-recover-stalled')
    }
    const sawRollback = state.rolloutHistory.some((entry) =>
      entry.note.toLowerCase().includes('rollback'),
    )
    if (sawRollback && !completedChallenges.includes('k8s-rollback')) {
      markChallengeComplete('k8s-rollback')
    }
  }, [state, metrics, completedChallenges, markChallengeComplete])

  useEffect(() => {
    if (!pendingAction) return
    if (pendingAction === 'start-k8s-tour') {
      setTourStep(0)
      setGuidedTourOpen(true)
    } else if (pendingAction === 'simulate-pod-recovery') {
      const target =
        state.pods.find((p) => p.phase === 'Running' && p.ready) ?? state.pods[0]
      if (target) {
        dispatch({ type: 'SELECT_RESOURCE', resource: { kind: 'Pod', id: target.id } })
        dispatch({ type: 'DELETE_POD', podIdOrName: target.id })
      }
    } else if (pendingAction === 'simulate-rolling-update') {
      const nextVersion: PodVersion =
        state.activeVersion === 'v1' ? 'v2' : state.activeVersion === 'v2' ? 'v3' : 'v1'
      dispatch({
        type: 'START_ROLLOUT',
        version: nextVersion,
        maxSurge: state.maxSurge,
        maxUnavailable: state.maxUnavailable,
        failReadiness: false,
      })
    } else if (pendingAction === 'reset-k8s') {
      sawStalledRef.current = false
      resetCluster()
    }
    onConsumePendingAction?.()
  }, [
    pendingAction,
    onConsumePendingAction,
    dispatch,
    resetCluster,
    setGuidedTourOpen,
    state.activeVersion,
    state.maxSurge,
    state.maxUnavailable,
    state.pods,
  ])

  const showRightInspector = isXl && inspectorOpen && !canvasExpanded
  const showInspectorTab = !showRightInspector

  const resolvedActiveTab: WorkbenchTab =
    activeTab === 'inspector' && !showInspectorTab ? 'events' : activeTab

  const availableTabs: Array<{ id: WorkbenchTab; label: string }> = useMemo(() => {
    const base: Array<{ id: WorkbenchTab; label: string }> = [
      { id: 'events', label: `Events (${state.events.length})` },
    ]
    if (showInspectorTab) {
      base.push({ id: 'inspector', label: 'Inspector' })
    }
    base.push(
      { id: 'yaml', label: 'YAML' },
      { id: 'history', label: `History (${state.rolloutHistory.length})` },
      { id: 'metrics', label: 'Metrics' },
      { id: 'learning', label: `Learning (${completedChallenges.length}/5)` },
    )
    return base
  }, [showInspectorTab, state.events.length, state.rolloutHistory.length, completedChallenges.length])

  const selectedRef = state.selectedResource ?? {
    kind: 'Deployment' as const,
    id: state.deploymentName,
  }
  const selectedYaml = useMemo(() => generateYaml(state, selectedRef), [state, selectedRef])
  const topMetrics = useMemo(() => getTopMetrics(state), [state])

  const isRolloutBlocking =
    state.rolloutStatus === 'rolling' ||
    state.rolloutStatus === 'paused' ||
    state.rolloutStatus === 'stalled'

  const canRollback =
    (isRolloutBlocking && state.targetVersion !== state.activeVersion) ||
    state.previousVersion !== null

  const nextVersion: PodVersion =
    state.activeVersion === 'v1' ? 'v2' : state.activeVersion === 'v2' ? 'v3' : 'v1'

  const handleResetCluster = () => {
    sawStalledRef.current = false
    resetCluster()
  }

  const gridClassName = canvasExpanded
    ? 'grid grid-cols-1 gap-3 items-start'
    : showRightInspector
      ? 'grid grid-cols-1 gap-3 items-start xl:grid-cols-[246px_minmax(0,1fr)_278px]'
      : 'grid grid-cols-1 gap-3 items-start lg:grid-cols-[246px_minmax(0,1fr)]'

  const tabbedWorkbench = (
    <section
      aria-label="Kubernetes workspace details"
      className="min-w-0 border border-[var(--border-hairline)] bg-[var(--lab-surface)]"
    >
      <div
        className="flex flex-wrap border-b border-[var(--border-hairline)] bg-[var(--lab-raised)]"
        role="tablist"
        aria-label="Kubernetes detail panels"
      >
        {availableTabs.map((item) => {
          const isActive = resolvedActiveTab === item.id
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setActiveTab(item.id)}
              className="min-h-[44px] border-b-2 px-3 font-mono text-[10.5px] font-medium transition-colors"
              style={{
                borderBottomColor: isActive ? 'var(--lab-vermilion)' : 'transparent',
                color: isActive ? 'var(--lab-text)' : 'var(--lab-text-secondary)',
                backgroundColor: isActive ? 'var(--lab-surface)' : 'transparent',
              }}
            >
              {item.label}
            </button>
          )
        })}
      </div>

      <div className="min-w-0">
        {resolvedActiveTab === 'events' && (
          <EventTimeline
            embedded
            events={state.events}
            onClear={() => dispatch({ type: 'CLEAR_EVENTS' })}
          />
        )}

        {resolvedActiveTab === 'inspector' && (
          <ResourceInspector
            embedded
            state={state}
            metrics={metrics}
            selectedResource={state.selectedResource}
            onSelectResource={(resource) => dispatch({ type: 'SELECT_RESOURCE', resource })}
            onDeletePod={(podIdOrName) => dispatch({ type: 'DELETE_POD', podIdOrName })}
            onTogglePodReadiness={(podIdOrName, failed) =>
              dispatch({ type: 'FAIL_POD_READINESS', podIdOrName, failed })
            }
          />
        )}

        {resolvedActiveTab === 'yaml' && (
          <div className="p-3">
            <div className="mb-2 flex items-center justify-between gap-2 font-mono text-[10.5px] text-[var(--lab-text-secondary)]">
              <span>
                Manifest: <strong className="text-[var(--lab-text)]">{selectedRef.kind}/{selectedRef.id}</strong>
              </span>
              <span>Simulated YAML</span>
            </div>
            <YamlViewer
              yaml={selectedYaml}
              filename={`${selectedRef.kind.toLowerCase()}-${selectedRef.id}.yaml`}
              changedFields={selectedRef.kind === 'Deployment' ? state.lastChangedYamlFields : []}
            />
          </div>
        )}

        {resolvedActiveTab === 'history' && (
          <div className="grid grid-cols-1 gap-3 p-3 md:grid-cols-2">
            <div>
              <h3 className="mb-2 font-mono text-[10.5px] font-semibold uppercase tracking-[0.05em] text-[var(--lab-text-secondary)]">
                Rollout Revisions
              </h3>
              <ol className="max-h-[220px] space-y-1.5 overflow-y-auto font-mono text-[11px]">
                {[...state.rolloutHistory].reverse().map((entry) => (
                  <li
                    key={entry.revision}
                    className="flex items-start justify-between gap-2 border border-[var(--border-hairline)] bg-[var(--lab-canvas)] px-2.5 py-2"
                  >
                    <div className="min-w-0">
                      <div className="font-semibold text-[var(--lab-text)]">
                        Revision {entry.revision} · {entry.version}
                      </div>
                      <div className="text-[10px] text-[var(--lab-text-secondary)]">
                        {entry.note}
                      </div>
                    </div>
                    <span className="shrink-0 tabular-nums text-[10px] text-[var(--lab-text-secondary)]">
                      t{entry.atTick}
                    </span>
                  </li>
                ))}
              </ol>
            </div>

            <div>
              <h3 className="mb-2 font-mono text-[10.5px] font-semibold uppercase tracking-[0.05em] text-[var(--lab-text-secondary)]">
                ReplicaSets ({state.replicaSets.length})
              </h3>
              <ul className="max-h-[220px] space-y-1.5 overflow-y-auto font-mono text-[11px]">
                {[...state.replicaSets].reverse().map((rs) => {
                  const live = state.pods.filter(
                    (p) => p.replicaSetId === rs.id && p.phase !== 'Terminating',
                  ).length
                  return (
                    <li key={rs.id}>
                      <button
                        type="button"
                        onClick={() => dispatch({ type: 'SELECT_RESOURCE', resource: { kind: 'ReplicaSet', id: rs.id } })}
                        className="flex w-full items-center justify-between gap-2 border border-[var(--border-hairline)] bg-[var(--lab-canvas)] px-2.5 py-2 text-left hover:border-[var(--lab-k8s-blue)]"
                      >
                        <div className="min-w-0">
                          <div className="truncate font-semibold text-[var(--lab-text)]">{rs.name}</div>
                          <div className="text-[10px] text-[var(--lab-text-secondary)]">
                            {rs.version} · {rs.isActive ? 'active' : 'previous'} · created t{rs.createdAtTick}
                          </div>
                        </div>
                        <span className="shrink-0 tabular-nums text-[10.5px] text-[var(--lab-text)]">
                          {live}/{rs.desiredReplicas}
                        </span>
                      </button>
                    </li>
                  )
                })}
              </ul>
            </div>
          </div>
        )}

        {resolvedActiveTab === 'metrics' && (
          <div className="flex flex-col gap-3 p-3">
            <p className="font-mono text-[10px] text-[var(--lab-text-secondary)]">
              {topMetrics.note}
            </p>
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              <div className="overflow-x-auto border border-[var(--border-hairline)] bg-[var(--lab-canvas)]">
                <table className="w-full font-mono text-[10.5px]">
                  <thead>
                    <tr className="border-b border-[var(--border-hairline)] text-left text-[var(--lab-text-secondary)]">
                      <th className="px-2.5 py-1.5">Node</th>
                      <th className="px-2 py-1.5 text-right">CPU</th>
                      <th className="px-2 py-1.5 text-right">Mem</th>
                      <th className="px-2 py-1.5 text-right">Pods</th>
                    </tr>
                  </thead>
                  <tbody>
                    {topMetrics.nodes.map((n) => (
                      <tr key={n.id} className="border-b border-[var(--border-hairline)] last:border-b-0">
                        <td className="px-2.5 py-1.5 font-semibold text-[var(--lab-text)]">{n.name}</td>
                        <td className="px-2 py-1.5 text-right tabular-nums text-[var(--lab-text)]">
                          {n.cpuMillicores}m ({n.cpuPercent}%)
                        </td>
                        <td className="px-2 py-1.5 text-right tabular-nums text-[var(--lab-text)]">
                          {n.memoryMi}Mi ({n.memoryPercent}%)
                        </td>
                        <td className="px-2 py-1.5 text-right tabular-nums text-[var(--lab-text-secondary)]">
                          {n.podCount}/{n.podCapacity}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="max-h-[190px] overflow-auto border border-[var(--border-hairline)] bg-[var(--lab-canvas)]">
                <table className="w-full font-mono text-[10.5px]">
                  <thead>
                    <tr className="border-b border-[var(--border-hairline)] text-left text-[var(--lab-text-secondary)]">
                      <th className="px-2.5 py-1.5">Pod</th>
                      <th className="px-2 py-1.5">Phase</th>
                      <th className="px-2 py-1.5 text-right">CPU</th>
                      <th className="px-2 py-1.5 text-right">Mem</th>
                    </tr>
                  </thead>
                  <tbody>
                    {topMetrics.pods.map((p) => (
                      <tr key={p.id} className="border-b border-[var(--border-hairline)] last:border-b-0">
                        <td className="max-w-[140px] truncate px-2.5 py-1.5 text-[var(--lab-text)]">
                          {p.name}
                        </td>
                        <td className="px-2 py-1.5 text-[var(--lab-text-secondary)]">{p.phase}</td>
                        <td className="px-2 py-1.5 text-right tabular-nums text-[var(--lab-text)]">
                          {p.cpuMillicores}m
                        </td>
                        <td className="px-2 py-1.5 text-right tabular-nums text-[var(--lab-text)]">
                          {p.memoryMi}Mi
                        </td>
                      </tr>
                    ))}
                    {topMetrics.pods.length === 0 && (
                      <tr>
                        <td colSpan={4} className="px-2.5 py-3 text-center text-[var(--lab-text-secondary)]">
                          No pods scheduled (0 replicas).
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {resolvedActiveTab === 'learning' && (
          <div className="p-2.5">
            <KubernetesChallenges
              state={state}
              metrics={metrics}
              completedChallenges={completedChallenges}
              onMarkComplete={markChallengeComplete}
              onResetChallenges={() => {
                sawStalledRef.current = false
                resetChallenges()
              }}
            />
          </div>
        )}
      </div>
    </section>
  )

  return (
    <div className="flex min-w-0 flex-col gap-3">
      {/* Compact Status Summary & Global Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border border-[var(--border-hairline)] bg-[var(--lab-surface)] px-3 py-2">
        <div className="flex flex-wrap items-center gap-1.5 font-mono text-[10.5px] tabular-nums">
          <span className="border border-[var(--border-hairline)] bg-[var(--lab-canvas)] px-2 py-1 text-[var(--lab-text)]">
            Ready{' '}
            <strong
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
            </strong>
          </span>
          <span className="border border-[var(--border-hairline)] bg-[var(--lab-canvas)] px-2 py-1 font-semibold text-[var(--lab-text)]">
            {state.activeVersion}
          </span>
          <span
            className="border border-[var(--border-hairline)] bg-[var(--lab-canvas)] px-2 py-1 font-medium capitalize"
            style={{ color: ROLLOUT_TONE[state.rolloutStatus] ?? 'var(--lab-text)' }}
          >
            {state.rolloutStatus}
          </span>
          {metrics.pending > 0 && (
            <span className="border border-[var(--lab-warning)] bg-[var(--lab-canvas)] px-2 py-1 font-semibold text-[var(--lab-warning)]">
              {metrics.pending} pending
            </span>
          )}
          <span className="hidden border border-[var(--border-hairline)] bg-[var(--lab-canvas)] px-2 py-1 text-[var(--lab-text-secondary)] sm:inline">
            Sim t#{state.tick}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => dispatch({ type: 'SET_PAUSED', paused: !state.paused })}
            aria-pressed={state.paused}
            className="inline-flex min-h-[38px] items-center gap-1 border border-[var(--border-hairline)] bg-[var(--lab-raised)] px-2.5 font-mono text-[10.5px] text-[var(--lab-text)] hover:border-[var(--lab-k8s-blue)]"
          >
            {state.paused ? (
              <>
                <Play className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Play</span>
              </>
            ) : (
              <>
                <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Pause</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => dispatch({ type: 'TICK' })}
            className="inline-flex min-h-[38px] items-center border border-[var(--border-hairline)] bg-[var(--lab-raised)] px-2.5 font-mono text-[10.5px] text-[var(--lab-text)] hover:border-[var(--lab-k8s-blue)]"
          >
            Step +1
          </button>

          <button
            type="button"
            onClick={handleResetCluster}
            className="inline-flex min-h-[38px] items-center gap-1 border border-[var(--border-hairline)] bg-[var(--lab-raised)] px-2.5 font-mono text-[10.5px] text-[var(--lab-text-secondary)] hover:border-[var(--lab-failure)] hover:text-[var(--lab-failure)]"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Reset</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setTourStep(0)
              setGuidedTourOpen(!guidedTourOpen)
            }}
            aria-pressed={guidedTourOpen}
            className="inline-flex min-h-[38px] items-center gap-1 border border-[var(--border-hairline)] bg-[var(--lab-raised)] px-2.5 font-mono text-[10.5px] text-[var(--lab-text)] hover:border-[var(--lab-vermilion)]"
          >
            <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{guidedTourOpen ? 'Hide Tour' : 'Tour'}</span>
          </button>

          {onOpenTool && (
            <>
              <button
                type="button"
                onClick={() => onOpenTool('terminal')}
                className="hidden min-h-[38px] items-center gap-1 border border-[var(--border-hairline)] bg-[var(--lab-canvas)] px-2.5 font-mono text-[10.5px] text-[var(--lab-text-secondary)] hover:border-[var(--lab-k8s-blue)] hover:text-[var(--lab-text)] sm:inline-flex"
              >
                <Terminal className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Terminal</span>
              </button>
              <button
                type="button"
                onClick={() => onOpenTool('monitoring')}
                className="hidden min-h-[38px] items-center gap-1 border border-[var(--border-hairline)] bg-[var(--lab-canvas)] px-2.5 font-mono text-[10.5px] text-[var(--lab-text-secondary)] hover:border-[var(--lab-healthy)] hover:text-[var(--lab-text)] md:inline-flex"
              >
                <BarChart3 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Monitoring</span>
              </button>
              <button
                type="button"
                onClick={() => onOpenTool('pipeline')}
                className="hidden min-h-[38px] items-center gap-1 border border-[var(--border-hairline)] bg-[var(--lab-canvas)] px-2.5 font-mono text-[10.5px] text-[var(--lab-text-secondary)] hover:border-[var(--lab-vermilion)] hover:text-[var(--lab-text)] lg:inline-flex"
              >
                <Activity className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Pipeline</span>
              </button>
            </>
          )}

          {isXl && !canvasExpanded && (
            <button
              type="button"
              onClick={() => setInspectorOpen((v) => !v)}
              aria-pressed={inspectorOpen}
              className="inline-flex min-h-[38px] items-center gap-1 border border-[var(--border-hairline)] bg-[var(--lab-raised)] px-2.5 font-mono text-[10.5px] text-[var(--lab-text)] hover:border-[var(--lab-k8s-blue)]"
            >
              {inspectorOpen ? (
                <>
                  <PanelRightClose className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Inspector</span>
                </>
              ) : (
                <>
                  <PanelRightOpen className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Inspector</span>
                </>
              )}
            </button>
          )}
        </div>
      </div>

      {/* Optional Guided Tour Bar */}
      {guidedTourOpen && (
        <div
          role="region"
          aria-label="Kubernetes Playground guided tour"
          className="flex flex-wrap items-center justify-between gap-3 border border-[var(--lab-vermilion)] bg-[var(--lab-raised)] px-4 py-3"
        >
          <div className="min-w-0 flex-1">
            <div className="font-mono text-[10px] font-semibold uppercase tracking-[0.06em] text-[var(--lab-vermilion)]">
              Guided Tour · Step {tourStep + 1} of {TOUR_STEPS.length}
            </div>
            <div className="mt-0.5 font-sans text-[13.5px] font-semibold text-[var(--lab-text)]">
              {TOUR_STEPS[tourStep]!.title}
            </div>
            <p className="mt-1 max-w-[72ch] font-sans text-[12.5px] leading-relaxed text-[var(--lab-text-secondary)]">
              {TOUR_STEPS[tourStep]!.body}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={tourStep === 0}
              onClick={() => setTourStep((s) => Math.max(0, s - 1))}
              className="min-h-[40px] border border-[var(--border-hairline)] bg-[var(--lab-surface)] px-3 font-mono text-[11px] text-[var(--lab-text)] disabled:opacity-40"
            >
              Back
            </button>
            {tourStep < TOUR_STEPS.length - 1 ? (
              <button
                type="button"
                onClick={() => setTourStep((s) => Math.min(TOUR_STEPS.length - 1, s + 1))}
                className="inline-flex min-h-[40px] items-center gap-1 bg-[var(--lab-vermilion)] px-3 font-mono text-[11px] font-semibold text-[var(--accent-on-signal)]"
              >
                <span>Next</span>
                <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setGuidedTourOpen(false)}
                className="min-h-[40px] bg-[var(--lab-healthy)] px-3 font-mono text-[11px] font-semibold text-[var(--accent-on-signal)]"
              >
                Done
              </button>
            )}
            <button
              type="button"
              onClick={() => setGuidedTourOpen(false)}
              aria-label="Close guided tour"
              className="inline-flex h-[40px] w-[40px] items-center justify-center border border-[var(--border-hairline)] bg-[var(--lab-surface)] text-[var(--lab-text-secondary)] hover:text-[var(--lab-text)]"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

      {isDesktop ? (
        /* Desktop 3-column non-stretched workbench (zero trailing void) */
        <div className={gridClassName}>
          {!canvasExpanded && (
            <div className="flex min-w-0 flex-col gap-3 self-start">
              <ReplicaControls
                state={state}
                metrics={metrics}
                onSetReplicas={(replicas) => dispatch({ type: 'SET_REPLICAS', replicas })}
                onStepReplicas={(delta) => dispatch({ type: 'STEP_REPLICAS', delta })}
                onAdjustNodeCapacity={(nodeId, capacity) =>
                  dispatch({ type: 'ADJUST_NODE_CAPACITY', nodeId, capacity })
                }
              />
              <DeploymentControls
                state={state}
                onStartRollout={({ version, maxSurge, maxUnavailable, failReadiness }) =>
                  dispatch({
                    type: 'START_ROLLOUT',
                    version,
                    maxSurge,
                    maxUnavailable,
                    failReadiness,
                  })
                }
                onPauseRollout={() => dispatch({ type: 'PAUSE_ROLLOUT' })}
                onResumeRollout={() => dispatch({ type: 'RESUME_ROLLOUT' })}
                onRollback={() => dispatch({ type: 'ROLLBACK' })}
                onRecoverStalled={() => dispatch({ type: 'RECOVER_STALLED_ROLLOUT' })}
                onResetCluster={handleResetCluster}
                onSetSpeed={(speed) => dispatch({ type: 'SET_SPEED', speed })}
                onSetPaused={(paused) => dispatch({ type: 'SET_PAUSED', paused })}
                onStepTick={() => dispatch({ type: 'TICK' })}
              />
            </div>
          )}

          {/* Center: Cluster Canvas + Tabbed Details directly underneath */}
          <div className="flex min-w-0 flex-col gap-3 self-start">
            <ClusterCanvas
              state={state}
              metrics={metrics}
              selectedResource={state.selectedResource}
              onSelectResource={(resource) => dispatch({ type: 'SELECT_RESOURCE', resource })}
              onDeletePod={(pod) => dispatch({ type: 'DELETE_POD', podIdOrName: pod.id })}
              reducedMotion={reducedMotion}
              isExpanded={canvasExpanded}
              onToggleExpand={() => setCanvasExpanded((v) => !v)}
            />
            {tabbedWorkbench}
          </div>

          {showRightInspector && (
            <div className="min-w-0 self-start">
              <ResourceInspector
                state={state}
                metrics={metrics}
                selectedResource={state.selectedResource}
                onSelectResource={(resource) => dispatch({ type: 'SELECT_RESOURCE', resource })}
                onDeletePod={(podIdOrName) => dispatch({ type: 'DELETE_POD', podIdOrName })}
                onTogglePodReadiness={(podIdOrName, failed) =>
                  dispatch({ type: 'FAIL_POD_READINESS', podIdOrName, failed })
                }
              />
            </div>
          )}
        </div>
      ) : (
        /* Mobile-first compact order (<2,200px default height at 390px) */
        <div className="flex min-w-0 flex-col gap-3">
          {/* 1. Cluster Canvas near top */}
          <ClusterCanvas
            state={state}
            metrics={metrics}
            selectedResource={state.selectedResource}
            onSelectResource={(resource) => dispatch({ type: 'SELECT_RESOURCE', resource })}
            onDeletePod={(pod) => dispatch({ type: 'DELETE_POD', podIdOrName: pod.id })}
            reducedMotion={reducedMotion}
          />

          {/* 2. Essential Replica Scaling & Quick Rollout */}
          <section
            aria-label="Essential replica scaling"
            className="flex flex-col gap-2.5 border border-[var(--border-hairline)] bg-[var(--lab-surface)] p-3"
          >
            <div className="flex items-center justify-between gap-2 font-mono text-[11px]">
              <span className="font-semibold uppercase tracking-[0.06em] text-[var(--lab-text)]">
                Replica Scaling
              </span>
              <span className="tabular-nums text-[var(--lab-text-secondary)]">
                {metrics.ready}/{state.desiredReplicas} ready
              </span>
            </div>

            {isRolloutBlocking && (
              <p className="border-l-2 border-[var(--lab-warning)] bg-[var(--lab-raised)] px-2 py-1.5 font-sans text-[11.5px] text-[var(--lab-text)]">
                Disabled while rollout is <strong>{state.rolloutStatus}</strong>.
              </p>
            )}

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => dispatch({ type: 'STEP_REPLICAS', delta: -1 })}
                disabled={isRolloutBlocking || state.desiredReplicas <= MIN_REPLICAS}
                aria-label="Decrease desired replicas"
                className="inline-flex h-[44px] w-[44px] shrink-0 items-center justify-center border border-[var(--border-hairline)] bg-[var(--lab-raised)] text-[var(--lab-text)] disabled:opacity-40"
              >
                <Minus className="h-4 w-4" aria-hidden="true" />
              </button>

              <span
                className="flex h-[44px] flex-1 items-center justify-center border border-[var(--border-hairline)] bg-[var(--lab-canvas)] font-mono text-[15px] font-semibold tabular-nums text-[var(--lab-text)]"
                aria-live="polite"
              >
                {state.desiredReplicas}
              </span>

              <button
                type="button"
                onClick={() => dispatch({ type: 'STEP_REPLICAS', delta: 1 })}
                disabled={isRolloutBlocking || state.desiredReplicas >= MAX_REPLICAS}
                aria-label="Increase desired replicas"
                className="inline-flex h-[44px] w-[44px] shrink-0 items-center justify-center border border-[var(--border-hairline)] bg-[var(--lab-raised)] text-[var(--lab-text)] disabled:opacity-40"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <input
              type="range"
              min={MIN_REPLICAS}
              max={MAX_REPLICAS}
              step={1}
              disabled={isRolloutBlocking}
              value={state.desiredReplicas}
              onChange={(e) => dispatch({ type: 'SET_REPLICAS', replicas: Number(e.target.value) })}
              aria-label="Desired replicas slider"
              className="h-7 w-full accent-[var(--lab-vermilion)] disabled:opacity-40"
            />

            <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
              <button
                type="button"
                onClick={() => dispatch({ type: 'SET_REPLICAS', replicas: 0 })}
                disabled={isRolloutBlocking || state.desiredReplicas === 0}
                className="min-h-[44px] border border-[var(--border-hairline)] bg-[var(--lab-raised)] px-2 font-mono text-[10.5px] text-[var(--lab-text)] disabled:opacity-40"
              >
                Scale to 0
              </button>
              <button
                type="button"
                onClick={() => dispatch({ type: 'SET_REPLICAS', replicas: DEFAULT_REPLICAS })}
                disabled={isRolloutBlocking || state.desiredReplicas === DEFAULT_REPLICAS}
                className="min-h-[44px] border border-[var(--border-hairline)] bg-[var(--lab-raised)] px-2 font-mono text-[10.5px] text-[var(--lab-text)] disabled:opacity-40"
              >
                Restore (3)
              </button>
              <button
                type="button"
                onClick={() =>
                  dispatch({
                    type: 'START_ROLLOUT',
                    version: nextVersion,
                    maxSurge: state.maxSurge,
                    maxUnavailable: state.maxUnavailable,
                    failReadiness: false,
                  })
                }
                className="inline-flex min-h-[44px] items-center justify-center gap-1 bg-[var(--lab-vermilion)] px-2 font-mono text-[10.5px] font-semibold text-[var(--accent-on-signal)]"
              >
                <FastForward className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Rollout {nextVersion}</span>
              </button>
              <button
                type="button"
                onClick={() => dispatch({ type: 'ROLLBACK' })}
                disabled={!canRollback}
                className="inline-flex min-h-[44px] items-center justify-center gap-1 border border-[var(--border-hairline)] bg-[var(--lab-raised)] px-2 font-mono text-[10.5px] text-[var(--lab-text)] disabled:opacity-40"
              >
                <Undo2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Rollback</span>
              </button>
            </div>
          </section>

          {/* 3. Tabbed Panels (Events default, Inspector / YAML / History / Metrics / Learning) */}
          {tabbedWorkbench}

          {/* 4. Collapsed Advanced Settings Drawer */}
          <details className="border border-[var(--border-hairline)] bg-[var(--lab-surface)]">
            <summary className="cursor-pointer justify-between px-3.5 font-mono text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--lab-text)]">
              <span className="inline-flex items-center gap-2">
                <SlidersHorizontal className="h-3.5 w-3.5 text-[var(--lab-k8s-blue)]" aria-hidden="true" />
                <span>Advanced Settings (Capacity, Strategy, Clock)</span>
              </span>
            </summary>
            <div className="flex flex-col gap-3 border-t border-[var(--border-hairline)] p-3">
              <ReplicaControls
                state={state}
                metrics={metrics}
                onSetReplicas={(replicas) => dispatch({ type: 'SET_REPLICAS', replicas })}
                onStepReplicas={(delta) => dispatch({ type: 'STEP_REPLICAS', delta })}
                onAdjustNodeCapacity={(nodeId, capacity) =>
                  dispatch({ type: 'ADJUST_NODE_CAPACITY', nodeId, capacity })
                }
              />
              <DeploymentControls
                state={state}
                onStartRollout={({ version, maxSurge, maxUnavailable, failReadiness }) =>
                  dispatch({
                    type: 'START_ROLLOUT',
                    version,
                    maxSurge,
                    maxUnavailable,
                    failReadiness,
                  })
                }
                onPauseRollout={() => dispatch({ type: 'PAUSE_ROLLOUT' })}
                onResumeRollout={() => dispatch({ type: 'RESUME_ROLLOUT' })}
                onRollback={() => dispatch({ type: 'ROLLBACK' })}
                onRecoverStalled={() => dispatch({ type: 'RECOVER_STALLED_ROLLOUT' })}
                onResetCluster={handleResetCluster}
                onSetSpeed={(speed) => dispatch({ type: 'SET_SPEED', speed })}
                onSetPaused={(paused) => dispatch({ type: 'SET_PAUSED', paused })}
                onStepTick={() => dispatch({ type: 'TICK' })}
              />
            </div>
          </details>
        </div>
      )}
    </div>
  )
}
