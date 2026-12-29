import { useEffect, useId, useMemo, useRef, useState } from 'react'
import {
  AlertCircle,
  ArrowRight,
  DollarSign,
  ExternalLink,
  Pause,
  Play,
  RotateCcw,
  ShieldCheck,
} from 'lucide-react'
import type { InfraArchId, SharedInfraConfig } from '../shared/labTypes.ts'
import {
  ARCHITECTURE_MODELS,
  FAILURE_SCENARIOS,
  TRADEOFF_CATEGORIES,
  getArchitectureModelById,
  type ArchEdge,
  type ArchFailureResponse,
  type ArchNode,
  type ArchitectureModel,
  type FailureScenarioId,
} from './architectureModels.ts'
import { TerraformVisualizer } from './TerraformVisualizer.tsx'

export interface ArchitectureStudioProps {
  initialConfig?: SharedInfraConfig
  initialTab?: 'compare' | 'terraform'
  onOpenInCostEstimator: (config: SharedInfraConfig) => void
  onCompareEvaluated?: (
    archA: InfraArchId,
    archB: InfraArchId,
    failureScenario: string,
  ) => void
  onOpenCaseStudy?: (slug: 'devsecops-on-eks' | 'three-tier-aws') => void
  reducedMotion: boolean
}

type MobileTabId = 'arch-a' | 'arch-b' | 'compare' | 'failure'

function nodeCenter(node: ArchNode): { x: number; y: number } {
  return { x: node.x + node.w / 2, y: node.y + node.h / 2 }
}

function edgeEndpoints(from: ArchNode, to: ArchNode): { x1: number; y1: number; x2: number; y2: number } {
  const c1 = nodeCenter(from)
  const c2 = nodeCenter(to)
  const dx = c2.x - c1.x
  const dy = c2.y - c1.y

  let x1 = c1.x
  let y1 = c1.y
  let x2 = c2.x
  let y2 = c2.y

  if (Math.abs(dy) >= Math.abs(dx)) {
    if (dy > 0) {
      y1 = from.y + from.h
      y2 = to.y
    } else {
      y1 = from.y
      y2 = to.y + to.h
    }
  } else {
    if (dx > 0) {
      x1 = from.x + from.w
      x2 = to.x
    } else {
      x1 = from.x
      x2 = to.x + to.w
    }
  }

  return { x1, y1, x2, y2 }
}

function getEdgeStroke(
  edge: ArchEdge,
  simActive: boolean,
  response: ArchFailureResponse,
): { color: string; width: number; animated: boolean } {
  if (simActive && response.affectedEdgeIds.includes(edge.id)) {
    return { color: 'var(--lab-failure)', width: 2.2, animated: false }
  }
  if (simActive && response.reroutedEdgeIds.includes(edge.id)) {
    return { color: 'var(--lab-healthy)', width: 2.2, animated: true }
  }
  switch (edge.kind) {
    case 'traffic':
      return { color: 'var(--lab-vermilion)', width: 1.7, animated: false }
    case 'data':
      return { color: 'var(--lab-k8s-blue)', width: 1.5, animated: false }
    case 'replication':
      return { color: 'var(--lab-healthy)', width: 1.4, animated: false }
    case 'telemetry':
      return { color: 'var(--lab-v3)', width: 1.3, animated: false }
    case 'control':
    default:
      return { color: 'var(--lab-text-muted)', width: 1.3, animated: false }
  }
}

function impactBadgeClasses(level: ArchFailureResponse['impactLevel']): string {
  switch (level) {
    case 'contained':
      return 'border-[var(--lab-healthy)] bg-[color-mix(in_srgb,var(--lab-healthy)_14%,transparent)] text-[var(--lab-healthy)]'
    case 'degraded':
      return 'border-[var(--lab-warning)] bg-[color-mix(in_srgb,var(--lab-warning)_14%,transparent)] text-[var(--lab-warning)]'
    case 'outage':
      return 'border-[var(--lab-failure)] bg-[color-mix(in_srgb,var(--lab-failure)_14%,transparent)] text-[var(--lab-failure)]'
  }
}

interface TopologyCanvasProps {
  model: ArchitectureModel
  sideLabel: 'A' | 'B'
  scenarioId: FailureScenarioId
  simStep: number
  selectedNodeId: string | null
  onSelectNode: (node: ArchNode) => void
  onOpenInCostEstimator: (config: SharedInfraConfig) => void
  onOpenCaseStudy?: (slug: 'devsecops-on-eks' | 'three-tier-aws') => void
  reducedMotion: boolean
}

function TopologyCanvas({
  model,
  sideLabel,
  scenarioId,
  simStep,
  selectedNodeId,
  onSelectNode,
  onOpenInCostEstimator,
  onOpenCaseStudy,
  reducedMotion,
}: TopologyCanvasProps) {
  const markerPrefix = useId().replace(/:/g, '')
  const hatchId = `${markerPrefix}-hatch`
  const nodeMap = useMemo(() => new Map(model.nodes.map((n) => [n.id, n])), [model.nodes])
  const response = model.failureResponses[scenarioId]
  const simActive = simStep > 0

  return (
    <article className="flex h-full flex-col rounded-lg border border-[var(--lab-border)] bg-[var(--lab-surface)]">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--lab-border)] p-4">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex h-5 w-5 items-center justify-center rounded border border-[var(--lab-border)] bg-[var(--lab-raised)] font-mono text-[11px] font-semibold text-[var(--lab-text)]">
              {sideLabel}
            </span>
            <h3 className="font-display text-[18px] font-semibold tracking-[-0.02em] text-[var(--lab-text)]">
              {model.name}
            </h3>
            <span
              className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 font-mono text-[10.5px] font-medium uppercase tracking-[0.05em] ${
                model.badge === 'Verified project'
                  ? 'border-[var(--lab-healthy)] bg-[color-mix(in_srgb,var(--lab-healthy)_12%,transparent)] text-[var(--lab-healthy)]'
                  : 'border-[var(--lab-border)] bg-[var(--lab-raised)] text-[var(--lab-text-secondary)]'
              }`}
            >
              {model.badge === 'Verified project' && (
                <ShieldCheck className="h-3 w-3" aria-hidden="true" />
              )}
              {model.badge}
            </span>
            {model.vpcCidr && (
              <span className="rounded border border-[var(--lab-border)] bg-[var(--lab-raised)] px-1.5 py-0.5 font-mono text-[10.5px] text-[var(--lab-text-secondary)]">
                {model.vpcCidr}
              </span>
            )}
          </div>
          <p className="font-sans text-[12.5px] leading-[1.45] text-[var(--lab-text-secondary)]">
            {model.summary}
          </p>
        </div>
      </div>

      {/* Interactive SVG Topology */}
      <div className="relative flex-1 bg-[color-mix(in_srgb,var(--lab-canvas)_70%,var(--lab-surface))] p-3">
        <svg
          role="img"
          aria-label={`${model.name} topology diagram`}
          viewBox={`0 0 ${model.viewBox.width} ${model.viewBox.height}`}
          className="h-auto w-full select-none"
        >
          <defs>
            <pattern
              id={hatchId}
              width="8"
              height="8"
              patternTransform="rotate(45 0 0)"
              patternUnits="userSpaceOnUse"
            >
              <line
                x1="0"
                y1="0"
                x2="0"
                y2="8"
                stroke="var(--lab-border)"
                strokeWidth="1.5"
              />
            </pattern>
            <marker
              id={`${markerPrefix}-arrow-default`}
              viewBox="0 0 8 8"
              refX="7"
              refY="4"
              markerWidth="6"
              markerHeight="6"
              orient="auto-start-reverse"
            >
              <path d="M 0 1 L 7 4 L 0 7 z" fill="var(--lab-text-muted)" />
            </marker>
            <marker
              id={`${markerPrefix}-arrow-traffic`}
              viewBox="0 0 8 8"
              refX="7"
              refY="4"
              markerWidth="6"
              markerHeight="6"
              orient="auto-start-reverse"
            >
              <path d="M 0 1 L 7 4 L 0 7 z" fill="var(--lab-vermilion)" />
            </marker>
            <marker
              id={`${markerPrefix}-arrow-data`}
              viewBox="0 0 8 8"
              refX="7"
              refY="4"
              markerWidth="6"
              markerHeight="6"
              orient="auto-start-reverse"
            >
              <path d="M 0 1 L 7 4 L 0 7 z" fill="var(--lab-k8s-blue)" />
            </marker>
            <marker
              id={`${markerPrefix}-arrow-healthy`}
              viewBox="0 0 8 8"
              refX="7"
              refY="4"
              markerWidth="6"
              markerHeight="6"
              orient="auto-start-reverse"
            >
              <path d="M 0 1 L 7 4 L 0 7 z" fill="var(--lab-healthy)" />
            </marker>
            <marker
              id={`${markerPrefix}-arrow-failure`}
              viewBox="0 0 8 8"
              refX="7"
              refY="4"
              markerWidth="6"
              markerHeight="6"
              orient="auto-start-reverse"
            >
              <path d="M 0 1 L 7 4 L 0 7 z" fill="var(--lab-failure)" />
            </marker>
          </defs>

          {/* Zone / AZ Bands */}
          {model.azBands.map((band) => {
            const isIsolated = band.kind === 'isolated'
            const isDashed = band.kind === 'private' || band.kind === 'az' || band.kind === 'out-of-band'
            return (
              <g key={band.id}>
                <rect
                  x={band.x}
                  y={band.y}
                  width={band.w}
                  height={band.h}
                  rx={6}
                  fill={isIsolated ? `url(#${hatchId})` : 'var(--lab-surface)'}
                  fillOpacity={isIsolated ? 0.55 : 0.65}
                  stroke={isIsolated ? 'var(--lab-k8s-blue)' : 'var(--lab-border)'}
                  strokeWidth={isIsolated ? 1.5 : 1}
                  strokeDasharray={isDashed ? '5 4' : undefined}
                />
                {isIsolated && (
                  <rect
                    x={band.x + 3}
                    y={band.y + 3}
                    width={band.w - 6}
                    height={band.h - 6}
                    rx={4}
                    fill="none"
                    stroke="var(--lab-k8s-blue)"
                    strokeWidth={0.8}
                    opacity={0.6}
                  />
                )}
                <text
                  x={band.x + 10}
                  y={band.y + 15}
                  fill={isIsolated ? 'var(--lab-k8s-blue)' : 'var(--lab-text-muted)'}
                  fontSize="9.5"
                  fontWeight="600"
                  fontFamily="var(--font-mono)"
                  letterSpacing="0.06em"
                >
                  {band.label}
                </text>
                {band.sublabel && (
                  <text
                    x={band.x + band.w - 10}
                    y={band.y + 15}
                    textAnchor="end"
                    fill="var(--lab-text-muted)"
                    fontSize="8.8"
                    fontFamily="var(--font-mono)"
                  >
                    {band.sublabel}
                  </text>
                )}
              </g>
            )
          })}

          {/* Edges */}
          {model.edges.map((edge) => {
            const from = nodeMap.get(edge.from)
            const to = nodeMap.get(edge.to)
            if (!from || !to) return null
            const { x1, y1, x2, y2 } = edgeEndpoints(from, to)
            const style = getEdgeStroke(edge, simActive, response)
            const markerId =
              simActive && response.affectedEdgeIds.includes(edge.id)
                ? `${markerPrefix}-arrow-failure`
                : simActive && response.reroutedEdgeIds.includes(edge.id)
                  ? `${markerPrefix}-arrow-healthy`
                  : edge.kind === 'traffic'
                    ? `${markerPrefix}-arrow-traffic`
                    : edge.kind === 'data'
                      ? `${markerPrefix}-arrow-data`
                      : `${markerPrefix}-arrow-default`

            const midX = (x1 + x2) / 2
            const midY = (y1 + y2) / 2
            const dash =
              style.animated && !reducedMotion
                ? '6 4'
                : edge.dashed
                  ? '4 3'
                  : undefined

            return (
              <g key={edge.id}>
                <line
                  x1={x1}
                  y1={y1}
                  x2={x2}
                  y2={y2}
                  stroke={style.color}
                  strokeWidth={style.width}
                  strokeDasharray={dash}
                  markerEnd={`url(#${markerId})`}
                  opacity={
                    simActive &&
                    !response.affectedEdgeIds.includes(edge.id) &&
                    !response.reroutedEdgeIds.includes(edge.id)
                      ? 0.35
                      : 0.92
                  }
                >
                  {style.animated && !reducedMotion && (
                    <animate
                      attributeName="stroke-dashoffset"
                      from="20"
                      to="0"
                      dur="0.9s"
                      repeatCount="indefinite"
                    />
                  )}
                </line>
                {edge.label && (
                  <g>
                    <rect
                      x={midX - 20}
                      y={midY - 7}
                      width={40}
                      height={14}
                      rx={3}
                      fill="var(--lab-canvas)"
                      opacity={0.92}
                    />
                    <text
                      x={midX}
                      y={midY + 3.5}
                      textAnchor="middle"
                      fill="var(--lab-text-muted)"
                      fontSize="8.8"
                      fontFamily="var(--font-mono)"
                    >
                      {edge.label}
                    </text>
                  </g>
                )}
              </g>
            )
          })}

          {/* Interactive Resource Nodes */}
          {model.nodes.map((node) => {
            const isSelected = selectedNodeId === node.id
            const isAffected = simActive && response.affectedNodeIds.includes(node.id)
            const isDegraded = simActive && response.degradedNodeIds.includes(node.id)
            const isRerouted = simActive && response.reroutedNodeIds.includes(node.id)

            const stroke = isAffected
              ? 'var(--lab-failure)'
              : isDegraded
                ? 'var(--lab-warning)'
                : isRerouted
                  ? 'var(--lab-healthy)'
                  : isSelected
                    ? 'var(--lab-accent)'
                    : 'var(--lab-border)'

            const fill = isAffected
              ? 'color-mix(in srgb, var(--lab-failure) 16%, var(--lab-raised))'
              : isDegraded
                ? 'color-mix(in srgb, var(--lab-warning) 14%, var(--lab-raised))'
                : isRerouted
                  ? 'color-mix(in srgb, var(--lab-healthy) 13%, var(--lab-raised))'
                  : 'var(--lab-raised)'

            const statusChip = isAffected
              ? { text: 'FAIL', color: 'var(--lab-failure)' }
              : isDegraded
                ? { text: 'DEGR', color: 'var(--lab-warning)' }
                : isRerouted
                  ? { text: 'SAFE', color: 'var(--lab-healthy)' }
                  : null

            return (
              <g
                key={node.id}
                role="button"
                tabIndex={0}
                aria-label={`Inspect ${node.label} in ${model.name}`}
                aria-pressed={isSelected}
                onClick={() => onSelectNode(node)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault()
                    onSelectNode(node)
                  }
                }}
                style={{ cursor: 'pointer', outline: 'none' }}
              >
                <rect
                  x={node.x}
                  y={node.y}
                  width={node.w}
                  height={node.h}
                  rx={5}
                  fill={fill}
                  stroke={stroke}
                  strokeWidth={isSelected || isAffected || isDegraded || isRerouted ? 2 : 1.2}
                />
                <text
                  x={node.x + node.w / 2}
                  y={node.y + Math.min(20, node.h * 0.43)}
                  textAnchor="middle"
                  fill="var(--lab-text)"
                  fontSize="10.8"
                  fontWeight="600"
                  fontFamily="var(--font-sans)"
                >
                  {node.label}
                </text>
                <text
                  x={node.x + node.w / 2}
                  y={node.y + Math.min(35, node.h * 0.75)}
                  textAnchor="middle"
                  fill="var(--lab-text-secondary)"
                  fontSize="8.8"
                  fontFamily="var(--font-mono)"
                >
                  {node.sublabel}
                </text>
                {statusChip && (
                  <g>
                    <rect
                      x={node.x + node.w - 38}
                      y={node.y - 7}
                      width={34}
                      height={14}
                      rx={3}
                      fill={statusChip.color}
                    />
                    <text
                      x={node.x + node.w - 21}
                      y={node.y + 3}
                      textAnchor="middle"
                      fill="#090A0B"
                      fontSize="8.2"
                      fontWeight="700"
                      fontFamily="var(--font-mono)"
                    >
                      {statusChip.text}
                    </text>
                  </g>
                )}
              </g>
            )
          })}
        </svg>
      </div>

      {/* Footer note & Cost Estimator Handoff */}
      <div className="space-y-3 border-t border-[var(--lab-border)] p-4">
        <p className="font-mono text-[11px] leading-[1.45] text-[var(--lab-text-muted)]">
          {model.sourceNote}
          {model.estimatorNote ? ` · ${model.estimatorNote}` : ''}
        </p>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onOpenInCostEstimator({ ...model.defaultCostConfig })}
            className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-md border border-[var(--lab-accent)] bg-[color-mix(in_srgb,var(--lab-accent)_12%,var(--lab-raised))] px-3.5 font-mono text-[12px] font-medium text-[var(--lab-text)] transition-colors hover:bg-[color-mix(in_srgb,var(--lab-accent)_20%,var(--lab-raised))]"
          >
            <DollarSign className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Open in Cost Estimator</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>

          {model.relatedProjectSlug && onOpenCaseStudy && (
            <button
              type="button"
              onClick={() => onOpenCaseStudy(model.relatedProjectSlug!)}
              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-md border border-[var(--lab-border)] bg-[var(--lab-raised)] px-3 font-mono text-[12px] text-[var(--lab-text-secondary)] transition-colors hover:border-[var(--lab-text-muted)] hover:text-[var(--lab-text)]"
            >
              <span>Case study</span>
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>
    </article>
  )
}

interface FailurePanelProps {
  model: ArchitectureModel
  scenarioId: FailureScenarioId
  simStep: number
}

function FailurePanel({ model, scenarioId, simStep }: FailurePanelProps) {
  const response = model.failureResponses[scenarioId]
  return (
    <div className="space-y-3 rounded-lg border border-[var(--lab-border)] bg-[var(--lab-surface)] p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="font-display text-[15.5px] font-semibold text-[var(--lab-text)]">
          {model.shortName}
        </h4>
        <span
          className={`rounded border px-2 py-0.5 font-mono text-[10.5px] font-medium uppercase tracking-[0.06em] ${impactBadgeClasses(
            response.impactLevel,
          )}`}
        >
          {response.impactLevel}
        </span>
      </div>
      <p className="font-sans text-[13.5px] font-medium text-[var(--lab-text)]">
        {response.headline}
      </p>

      <ol className="space-y-1.5">
        {response.steps.map((step, index) => {
          const stepNumber = index + 1
          const active = simStep >= stepNumber
          const isCurrent = simStep === stepNumber
          return (
            <li
              key={index}
              className={`rounded-md border px-3 py-2 font-sans text-[12.5px] leading-[1.45] transition-colors ${
                isCurrent
                  ? 'border-[var(--lab-vermilion)] bg-[color-mix(in_srgb,var(--lab-vermilion)_11%,var(--lab-raised))] text-[var(--lab-text)]'
                  : active
                    ? 'border-[var(--lab-border)] bg-[var(--lab-raised)] text-[var(--lab-text)]'
                    : 'border-transparent bg-[var(--lab-canvas)] text-[var(--lab-text-muted)]'
              }`}
            >
              <span className="mr-2 font-mono text-[11px] font-semibold text-[var(--lab-text-muted)]">
                0{stepNumber}
              </span>
              {step}
            </li>
          )
        })}
      </ol>

      <dl className="grid gap-2 border-t border-[var(--lab-border)] pt-3 font-sans text-[12.5px]">
        <div>
          <dt className="font-mono text-[10.5px] uppercase tracking-[0.06em] text-[var(--lab-text-muted)]">
            User impact
          </dt>
          <dd className="text-[var(--lab-text-secondary)]">{response.userImpact}</dd>
        </div>
        <div>
          <dt className="font-mono text-[10.5px] uppercase tracking-[0.06em] text-[var(--lab-text-muted)]">
            Recovery behavior
          </dt>
          <dd className="text-[var(--lab-text-secondary)]">{response.recoveryBehavior}</dd>
        </div>
        <div>
          <dt className="font-mono text-[10.5px] uppercase tracking-[0.06em] text-[var(--lab-text-muted)]">
            Mitigation
          </dt>
          <dd className="text-[var(--lab-text-secondary)]">{response.mitigation}</dd>
        </div>
      </dl>
    </div>
  )
}

export function ArchitectureStudio({
  initialConfig,
  initialTab = 'compare',
  onOpenInCostEstimator,
  onCompareEvaluated,
  onOpenCaseStudy,
  reducedMotion,
}: ArchitectureStudioProps) {
  const idPrefix = useId()
  const initialArchA: InfraArchId = initialConfig?.sourceArchitectureId ?? 'three-tier-aws'
  const initialArchB: InfraArchId =
    initialArchA === 'eks-kubernetes' ? 'single-instance' : 'eks-kubernetes'

  const [studioMode, setStudioMode] = useState<'compare' | 'terraform'>(initialTab)
  useEffect(() => {
    setStudioMode(initialTab)
  }, [initialTab])

  const [archAId, setArchAId] = useState<InfraArchId>(initialArchA)
  const [archBId, setArchBId] = useState<InfraArchId>(initialArchB)
  const [scenarioId, setScenarioId] = useState<FailureScenarioId>('az-interruption')
  const [simStep, setSimStep] = useState<number>(0)
  const [isPlaying, setIsPlaying] = useState<boolean>(false)
  const [mobileTab, setMobileTab] = useState<MobileTabId>('arch-a')
  const [selectedNode, setSelectedNode] = useState<{
    archId: InfraArchId
    archName: string
    node: ArchNode
  } | null>(null)
  const lastReportedRef = useRef<string>('')

  const modelA = useMemo(() => getArchitectureModelById(archAId), [archAId])
  const modelB = useMemo(() => getArchitectureModelById(archBId), [archBId])

  const maxSteps = Math.max(
    modelA.failureResponses[scenarioId].steps.length,
    modelB.failureResponses[scenarioId].steps.length,
  )

  useEffect(() => {
    if (!onCompareEvaluated) return
    const key = `${archAId}:${archBId}:${scenarioId}`
    if (lastReportedRef.current === key) return
    lastReportedRef.current = key
    onCompareEvaluated(archAId, archBId, scenarioId)
  }, [archAId, archBId, onCompareEvaluated, scenarioId])

  useEffect(() => {
    if (!isPlaying) return
    if (reducedMotion) {
      setSimStep(maxSteps)
      setIsPlaying(false)
      return
    }
    if (simStep >= maxSteps) {
      setIsPlaying(false)
      return
    }
    const timer = window.setTimeout(() => {
      setSimStep((prev) => Math.min(maxSteps, prev + 1))
    }, 1250)
    return () => window.clearTimeout(timer)
  }, [isPlaying, maxSteps, reducedMotion, simStep])

  const handleSelectScenario = (nextScenario: FailureScenarioId) => {
    setScenarioId(nextScenario)
    if (reducedMotion) {
      setSimStep(maxSteps)
      setIsPlaying(false)
    } else {
      setSimStep(1)
      setIsPlaying(true)
    }
  }

  const handleTogglePlay = () => {
    if (isPlaying) {
      setIsPlaying(false)
      return
    }
    if (reducedMotion) {
      setSimStep(maxSteps)
      setIsPlaying(false)
      return
    }
    if (simStep === 0 || simStep >= maxSteps) {
      setSimStep(1)
    }
    setIsPlaying(true)
  }

  const handleReplay = () => {
    if (reducedMotion) {
      setSimStep(maxSteps)
      setIsPlaying(false)
      return
    }
    setSimStep(1)
    setIsPlaying(true)
  }

  const handleReset = () => {
    setIsPlaying(false)
    setSimStep(0)
  }

  const activeScenarioMeta = FAILURE_SCENARIOS.find((s) => s.id === scenarioId) ?? FAILURE_SCENARIOS[0]

  const comparisonTable = (
    <div className="rounded-lg border border-[var(--lab-border)] bg-[var(--lab-surface)]">
      <div className="border-b border-[var(--lab-border)] px-4 py-3 sm:px-5">
        <h3 className="font-display text-[17px] font-semibold tracking-[-0.015em] text-[var(--lab-text)]">
          Qualitative architecture comparison
        </h3>
        <p className="mt-0.5 font-sans text-[12.5px] text-[var(--lab-text-secondary)]">
          Engineering trade-offs across 9 operational dimensions — no arbitrary numeric scores.
        </p>
      </div>

      {/* Desktop Table */}
      <div className="hidden overflow-x-auto sm:block">
        <table className="w-full min-w-[640px] border-collapse">
          <thead>
            <tr className="border-b border-[var(--lab-border)] bg-[var(--lab-raised)] text-left font-mono text-[11.5px] uppercase tracking-[0.05em] text-[var(--lab-text-muted)]">
              <th className="w-[21%] px-5 py-3 font-medium">Dimension</th>
              <th className="w-[39.5%] px-4 py-3 font-medium text-[var(--lab-text)]">
                A · {modelA.name}
              </th>
              <th className="w-[39.5%] px-4 py-3 font-medium text-[var(--lab-text)]">
                B · {modelB.name}
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--lab-border)] font-sans text-[13px] leading-[1.52]">
            {TRADEOFF_CATEGORIES.map(({ key, label }) => (
              <tr key={key}>
                <th
                  scope="row"
                  className="px-5 py-3.5 text-left align-top font-mono text-[11.5px] font-medium text-[var(--lab-text-secondary)]"
                >
                  {label}
                </th>
                <td className="px-4 py-3.5 align-top text-[var(--lab-text)]">
                  {modelA.tradeoffs[key]}
                </td>
                <td className="px-4 py-3.5 align-top text-[var(--lab-text)]">
                  {modelB.tradeoffs[key]}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Mobile Stacked Cards */}
      <div className="divide-y divide-[var(--lab-border)] sm:hidden">
        {TRADEOFF_CATEGORIES.map(({ key, label }) => (
          <div key={key} className="space-y-2 p-4">
            <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--lab-text-muted)]">
              {label}
            </p>
            <div className="rounded-md border border-[var(--lab-border)] bg-[var(--lab-raised)] p-2.5 text-[12.5px] leading-[1.48] text-[var(--lab-text)]">
              <span className="mr-1.5 font-mono text-[10.5px] font-semibold text-[var(--lab-accent)]">
                A:
              </span>
              {modelA.tradeoffs[key]}
            </div>
            <div className="rounded-md border border-[var(--lab-border)] bg-[var(--lab-raised)] p-2.5 text-[12.5px] leading-[1.48] text-[var(--lab-text)]">
              <span className="mr-1.5 font-mono text-[10.5px] font-semibold text-[var(--lab-vermilion)]">
                B:
              </span>
              {modelB.tradeoffs[key]}
            </div>
          </div>
        ))}
      </div>
    </div>
  )

  const failureSection = (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 rounded-lg border border-[var(--lab-border)] bg-[var(--lab-surface)] p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-[16px] font-semibold text-[var(--lab-text)]">
              Failure scenario simulator: {activeScenarioMeta.label}
            </h3>
            <p className="font-sans text-[12.5px] text-[var(--lab-text-secondary)]">
              {activeScenarioMeta.description}
            </p>
          </div>
          <span className="rounded border border-[var(--lab-border)] bg-[var(--lab-raised)] px-2.5 py-1 font-mono text-[11.5px] tabular-nums text-[var(--lab-text-secondary)]">
            {simStep === 0 ? 'Healthy baseline' : `Step ${simStep} / ${maxSteps}`}
          </span>
        </div>

        {/* Scenario Chips */}
        <div className="flex flex-wrap gap-2" role="group" aria-label="Failure scenarios">
          {FAILURE_SCENARIOS.map((sc) => {
            const active = sc.id === scenarioId
            return (
              <button
                key={sc.id}
                type="button"
                aria-pressed={active}
                onClick={() => handleSelectScenario(sc.id)}
                className={`min-h-[44px] rounded-md border px-3 font-mono text-[12px] transition-colors ${
                  active
                    ? 'border-[var(--lab-vermilion)] bg-[color-mix(in_srgb,var(--lab-vermilion)_14%,var(--lab-raised))] text-[var(--lab-text)]'
                    : 'border-[var(--lab-border)] bg-[var(--lab-raised)] text-[var(--lab-text-secondary)] hover:text-[var(--lab-text)]'
                }`}
              >
                {sc.label}
              </button>
            )
          })}
        </div>

        {/* Playback Controls */}
        <div className="flex flex-wrap items-center gap-2 border-t border-[var(--lab-border)] pt-3">
          <button
            type="button"
            onClick={handleTogglePlay}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md border border-[var(--lab-accent)] bg-[color-mix(in_srgb,var(--lab-accent)_14%,var(--lab-raised))] px-3.5 font-mono text-[12px] font-medium text-[var(--lab-text)] transition-colors"
          >
            {isPlaying ? (
              <>
                <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Pause</span>
              </>
            ) : (
              <>
                <Play className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{simStep > 0 && simStep < maxSteps ? 'Resume' : 'Play'}</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={handleReplay}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md border border-[var(--lab-border)] bg-[var(--lab-raised)] px-3.5 font-mono text-[12px] text-[var(--lab-text)] hover:border-[var(--lab-text-muted)]"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Replay</span>
          </button>

          <button
            type="button"
            onClick={handleReset}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md border border-[var(--lab-border)] bg-[var(--lab-raised)] px-3.5 font-mono text-[12px] text-[var(--lab-text-secondary)] hover:text-[var(--lab-text)]"
          >
            <span>Reset</span>
          </button>

          <div className="ml-auto flex items-center gap-1.5" role="group" aria-label="Simulation step selector">
            {[0, 1, 2, 3].map((step) => (
              <button
                key={step}
                type="button"
                aria-pressed={simStep === step}
                onClick={() => {
                  setIsPlaying(false)
                  setSimStep(Math.min(maxSteps, step))
                }}
                className={`min-h-[44px] min-w-[44px] rounded-md border font-mono text-[11.5px] tabular-nums transition-colors ${
                  simStep === step
                    ? 'border-[var(--lab-vermilion)] bg-[color-mix(in_srgb,var(--lab-vermilion)_12%,var(--lab-raised))] text-[var(--lab-text)]'
                    : 'border-[var(--lab-border)] bg-[var(--lab-raised)] text-[var(--lab-text-muted)] hover:text-[var(--lab-text)]'
                }`}
              >
                {step === 0 ? '0' : `S${step}`}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <FailurePanel model={modelA} scenarioId={scenarioId} simStep={simStep} />
        <FailurePanel model={modelB} scenarioId={scenarioId} simStep={simStep} />
      </div>
    </div>
  )

  const modeSwitcher = (
    <div
      role="tablist"
      aria-label="Architecture studio mode"
      className="flex flex-wrap items-center gap-2 rounded-lg border border-[var(--lab-border)] bg-[var(--lab-surface)] p-1.5"
    >
      <button
        type="button"
        role="tab"
        aria-selected={studioMode === 'compare'}
        onClick={() => setStudioMode('compare')}
        className={`min-h-[40px] rounded-md px-3.5 font-mono text-[12px] font-medium transition-colors ${
          studioMode === 'compare'
            ? 'bg-[var(--lab-k8s-blue)] font-semibold text-[#080D16]'
            : 'text-[var(--lab-text-secondary)] hover:text-[var(--lab-text)]'
        }`}
      >
        Compare Topologies
      </button>
      <button
        type="button"
        role="tab"
        aria-selected={studioMode === 'terraform'}
        onClick={() => setStudioMode('terraform')}
        className={`min-h-[40px] rounded-md px-3.5 font-mono text-[12px] font-medium transition-colors ${
          studioMode === 'terraform'
            ? 'bg-[var(--lab-k8s-blue)] font-semibold text-[#080D16]'
            : 'text-[var(--lab-text-secondary)] hover:text-[var(--lab-text)]'
        }`}
      >
        Terraform Resource Graph
      </button>
    </div>
  )

  if (studioMode === 'terraform') {
    return (
      <section aria-label="Architecture Comparison Studio" className="space-y-4">
        {modeSwitcher}
        <TerraformVisualizer
          onOpenInCostEstimator={(archId) => {
            const target = getArchitectureModelById(archId)
            onOpenInCostEstimator({
              ...target.defaultCostConfig,
              sourceArchitectureId: archId,
            })
          }}
        />
      </section>
    )
  }

  return (
    <section aria-label="Architecture Comparison Studio" className="space-y-6">
      {modeSwitcher}
      {/* Architecture Selectors */}
      <div className="grid gap-3 rounded-lg border border-[var(--lab-border)] bg-[var(--lab-surface)] p-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <label
            htmlFor={`${idPrefix}-arch-a`}
            className="block font-mono text-[11.5px] uppercase tracking-[0.06em] text-[var(--lab-text-secondary)]"
          >
            Architecture A
          </label>
          <select
            id={`${idPrefix}-arch-a`}
            value={archAId}
            onChange={(e) => {
              setArchAId(e.target.value as InfraArchId)
              setSelectedNode(null)
            }}
            className="min-h-[44px] w-full rounded-md border border-[var(--lab-border)] bg-[var(--lab-raised)] px-3 font-mono text-[13px] text-[var(--lab-text)]"
          >
            {ARCHITECTURE_MODELS.map((arch) => (
              <option key={arch.id} value={arch.id}>
                {arch.name} ({arch.badge})
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor={`${idPrefix}-arch-b`}
            className="block font-mono text-[11.5px] uppercase tracking-[0.06em] text-[var(--lab-text-secondary)]"
          >
            Architecture B
          </label>
          <select
            id={`${idPrefix}-arch-b`}
            value={archBId}
            onChange={(e) => {
              setArchBId(e.target.value as InfraArchId)
              setSelectedNode(null)
            }}
            className="min-h-[44px] w-full rounded-md border border-[var(--lab-border)] bg-[var(--lab-raised)] px-3 font-mono text-[13px] text-[var(--lab-text)]"
          >
            {ARCHITECTURE_MODELS.map((arch) => (
              <option key={arch.id} value={arch.id}>
                {arch.name} ({arch.badge})
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Mobile Segmented Tabs */}
      <div
        role="tablist"
        aria-label="Architecture studio views"
        className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:hidden"
      >
        {(
          [
            { id: 'arch-a', label: 'Architecture A' },
            { id: 'arch-b', label: 'Architecture B' },
            { id: 'compare', label: 'Compare' },
            { id: 'failure', label: 'Failure Sim' },
          ] as const
        ).map((tab) => {
          const active = mobileTab === tab.id
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setMobileTab(tab.id)}
              className={`min-h-[44px] rounded-md border px-2 font-mono text-[12px] font-medium transition-colors ${
                active
                  ? 'border-[var(--lab-accent)] bg-[color-mix(in_srgb,var(--lab-accent)_14%,var(--lab-surface))] text-[var(--lab-text)]'
                  : 'border-[var(--lab-border)] bg-[var(--lab-surface)] text-[var(--lab-text-secondary)]'
              }`}
            >
              {tab.label}
            </button>
          )
        })}
      </div>

      {/* Click-to-inspect Resource Detail Strip */}
      <div className="rounded-lg border border-[var(--lab-border)] bg-[var(--lab-raised)] px-4 py-3">
        {selectedNode ? (
          <div className="flex flex-col gap-1.5 sm:flex-row sm:items-start sm:justify-between">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-[11px] uppercase tracking-[0.06em] text-[var(--lab-accent)]">
                  {selectedNode.archName}
                </span>
                <span className="font-sans text-[14px] font-semibold text-[var(--lab-text)]">
                  {selectedNode.node.label}
                </span>
                {selectedNode.node.az && (
                  <span className="rounded border border-[var(--lab-border)] px-1.5 py-0.5 font-mono text-[10.5px] text-[var(--lab-text-secondary)]">
                    {selectedNode.node.az}
                  </span>
                )}
                {selectedNode.node.subnetCidr && (
                  <span className="rounded border border-[var(--lab-border)] px-1.5 py-0.5 font-mono text-[10.5px] text-[var(--lab-text-secondary)]">
                    {selectedNode.node.subnetCidr}
                  </span>
                )}
              </div>
              <p className="font-sans text-[13px] leading-[1.5] text-[var(--lab-text-secondary)]">
                {selectedNode.node.detail}
              </p>
              {selectedNode.node.securityNote && (
                <p className="font-mono text-[11.5px] text-[var(--lab-healthy)]">
                  Security note: {selectedNode.node.securityNote}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={() => setSelectedNode(null)}
              className="min-h-[44px] shrink-0 rounded px-2 font-mono text-[11.5px] text-[var(--lab-text-muted)] hover:text-[var(--lab-text)]"
            >
              Clear
            </button>
          </div>
        ) : (
          <p className="flex items-center gap-2 font-mono text-[12px] text-[var(--lab-text-muted)]">
            <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>
              Click any resource box in Architecture A or B to inspect subnet CIDR, role, and security boundary details.
            </span>
          </p>
        )}
      </div>

      {/* Mobile Tab Panels */}
      <div className="lg:hidden">
        {mobileTab === 'arch-a' && (
          <TopologyCanvas
            model={modelA}
            sideLabel="A"
            scenarioId={scenarioId}
            simStep={simStep}
            selectedNodeId={selectedNode?.archId === modelA.id ? selectedNode.node.id : null}
            onSelectNode={(node) =>
              setSelectedNode({ archId: modelA.id, archName: modelA.shortName, node })
            }
            onOpenInCostEstimator={onOpenInCostEstimator}
            onOpenCaseStudy={onOpenCaseStudy}
            reducedMotion={reducedMotion}
          />
        )}
        {mobileTab === 'arch-b' && (
          <TopologyCanvas
            model={modelB}
            sideLabel="B"
            scenarioId={scenarioId}
            simStep={simStep}
            selectedNodeId={selectedNode?.archId === modelB.id ? selectedNode.node.id : null}
            onSelectNode={(node) =>
              setSelectedNode({ archId: modelB.id, archName: modelB.shortName, node })
            }
            onOpenInCostEstimator={onOpenInCostEstimator}
            onOpenCaseStudy={onOpenCaseStudy}
            reducedMotion={reducedMotion}
          />
        )}
        {mobileTab === 'compare' && comparisonTable}
        {mobileTab === 'failure' && failureSection}
      </div>

      {/* Desktop Side-by-Side Workspace */}
      <div className="hidden space-y-6 lg:block">
        <div className="grid grid-cols-2 gap-4">
          <TopologyCanvas
            model={modelA}
            sideLabel="A"
            scenarioId={scenarioId}
            simStep={simStep}
            selectedNodeId={selectedNode?.archId === modelA.id ? selectedNode.node.id : null}
            onSelectNode={(node) =>
              setSelectedNode({ archId: modelA.id, archName: modelA.shortName, node })
            }
            onOpenInCostEstimator={onOpenInCostEstimator}
            onOpenCaseStudy={onOpenCaseStudy}
            reducedMotion={reducedMotion}
          />
          <TopologyCanvas
            model={modelB}
            sideLabel="B"
            scenarioId={scenarioId}
            simStep={simStep}
            selectedNodeId={selectedNode?.archId === modelB.id ? selectedNode.node.id : null}
            onSelectNode={(node) =>
              setSelectedNode({ archId: modelB.id, archName: modelB.shortName, node })
            }
            onOpenInCostEstimator={onOpenInCostEstimator}
            onOpenCaseStudy={onOpenCaseStudy}
            reducedMotion={reducedMotion}
          />
        </div>

        {/* Edge Legend */}
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 rounded-md border border-[var(--lab-border)] bg-[var(--lab-surface)] px-4 py-2.5 font-mono text-[11px] text-[var(--lab-text-secondary)]">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-0.5 w-4 bg-[var(--lab-vermilion)]" aria-hidden="true" />
            Traffic path
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-0.5 w-4 bg-[var(--lab-k8s-blue)]" aria-hidden="true" />
            Data access
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-0.5 w-4 bg-[var(--lab-healthy)]" aria-hidden="true" />
            Sync replication / rerouted path
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-0.5 w-4 bg-[var(--lab-failure)]" aria-hidden="true" />
            Impacted path
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-0.5 w-4 bg-[var(--lab-v3)]" aria-hidden="true" />
            Telemetry scrape
          </span>
        </div>

        {failureSection}
        {comparisonTable}
      </div>
    </section>
  )
}

export default ArchitectureStudio
