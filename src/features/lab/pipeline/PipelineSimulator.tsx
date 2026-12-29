import { useEffect, useMemo, useState } from 'react'
import {
  AlertTriangle,
  ArrowRight,
  Ban,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronRight,
  Clock,
  Copy,
  GitBranch,
  History,
  Loader2,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RefreshCw,
  Rocket,
  RotateCcw,
  Search,
  ShieldCheck,
  SkipForward,
  Square,
  Wrench,
  X,
  XCircle,
} from 'lucide-react'
import type { LabView } from '../../../types/portfolio.ts'
import type {
  PipelineRunRecord,
  PipelineScenarioId,
  PipelineStageId,
  PipelineStageState,
  PipelineStageStatus,
  PipelineState,
} from '../shared/labTypes.ts'
import type { PodVersion, RolloutStatus } from '../shared/simulationTypes.ts'
import {
  PIPELINE_FIX_META,
  PIPELINE_SCENARIO_META,
  canDeployPipeline,
  type PipelineAction,
} from './pipelineEngine.ts'

export interface PipelineSimulatorProps {
  state: PipelineState
  dispatch: (a: PipelineAction) => void
  clusterReadySummary: {
    ready: number
    desired: number
    version: PodVersion
    rolloutStatus: RolloutStatus
  }
  onDeployToKubernetes: (config: {
    version: PodVersion
    imageTag: string
    failReadiness: boolean
  }) => void
  onRollbackKubernetes: () => void
  onOpenTool: (view: LabView) => void
  reducedMotion: boolean
}

type InspectorTab = 'overview' | 'logs' | 'inputs' | 'outputs' | 'explanation'

const BRANCH_OPTIONS: readonly PipelineState['branch'][] = [
  'main',
  'release/v2',
  'hotfix/readiness',
]
const VERSION_OPTIONS: readonly PodVersion[] = ['v1', 'v2', 'v3']
const SCENARIO_OPTIONS: readonly PipelineScenarioId[] = [
  'success',
  'unit-test-failure',
  'quality-gate-failure',
  'dependency-policy-failure',
  'container-build-failure',
  'registry-failure',
  'readiness-failure',
  'rollback',
]

function getStatusMeta(status: PipelineStageStatus | PipelineState['runStatus']): {
  label: string
  borderClass: string
  textClass: string
  bgClass: string
} {
  switch (status) {
    case 'passed':
      return {
        label: 'Passed',
        borderClass: 'border-[var(--lab-healthy)]',
        textClass: 'text-[var(--lab-healthy)]',
        bgClass: 'bg-[var(--lab-healthy)]/10',
      }
    case 'running':
      return {
        label: 'Running',
        borderClass: 'border-[var(--lab-k8s-blue)]',
        textClass: 'text-[var(--lab-k8s-blue)]',
        bgClass: 'bg-[var(--lab-k8s-blue)]/10',
      }
    case 'retrying':
      return {
        label: 'Retrying',
        borderClass: 'border-[var(--lab-v3)]',
        textClass: 'text-[var(--lab-v3)]',
        bgClass: 'bg-[var(--lab-v3)]/10',
      }
    case 'failed':
      return {
        label: 'Failed',
        borderClass: 'border-[var(--lab-failure)]',
        textClass: 'text-[var(--lab-failure)]',
        bgClass: 'bg-[var(--lab-failure)]/10',
      }
    case 'blocked':
      return {
        label: 'Blocked',
        borderClass: 'border-[var(--lab-warning)]',
        textClass: 'text-[var(--lab-warning)]',
        bgClass: 'bg-[var(--lab-warning)]/10',
      }
    case 'cancelled':
      return {
        label: 'Cancelled',
        borderClass: 'border-[var(--lab-border)]',
        textClass: 'text-[var(--lab-text-secondary)]',
        bgClass: 'bg-[var(--lab-raised)]',
      }
    case 'skipped':
      return {
        label: 'Skipped',
        borderClass: 'border-[var(--lab-border)]',
        textClass: 'text-[var(--lab-text-muted)]',
        bgClass: 'bg-[var(--lab-raised)]',
      }
    case 'waiting':
      return {
        label: 'Waiting',
        borderClass: 'border-[var(--lab-border)]',
        textClass: 'text-[var(--lab-text-secondary)]',
        bgClass: 'bg-[var(--lab-surface)]',
      }
    case 'paused':
      return {
        label: 'Paused',
        borderClass: 'border-[var(--lab-warning)]',
        textClass: 'text-[var(--lab-warning)]',
        bgClass: 'bg-[var(--lab-warning)]/10',
      }
    default:
      return {
        label: 'Idle',
        borderClass: 'border-[var(--lab-border)]',
        textClass: 'text-[var(--lab-text-muted)]',
        bgClass: 'bg-[var(--lab-surface)]',
      }
  }
}

function StatusIcon({
  status,
  reducedMotion,
  className = 'h-3.5 w-3.5',
}: {
  status: PipelineStageStatus | PipelineState['runStatus']
  reducedMotion: boolean
  className?: string
}) {
  switch (status) {
    case 'passed':
      return <CheckCircle2 className={className} aria-hidden="true" />
    case 'running':
      return (
        <Loader2
          className={`${className} ${reducedMotion ? '' : 'animate-spin'}`}
          aria-hidden="true"
        />
      )
    case 'retrying':
      return (
        <RefreshCw
          className={`${className} ${reducedMotion ? '' : 'animate-spin'}`}
          aria-hidden="true"
        />
      )
    case 'failed':
      return <XCircle className={className} aria-hidden="true" />
    case 'blocked':
      return <Ban className={className} aria-hidden="true" />
    case 'cancelled':
      return <Square className={className} aria-hidden="true" />
    case 'skipped':
      return <SkipForward className={className} aria-hidden="true" />
    case 'paused':
      return <Pause className={className} aria-hidden="true" />
    case 'waiting':
      return <Clock className={className} aria-hidden="true" />
    default:
      return <Clock className={className} aria-hidden="true" />
  }
}

function OriginBadge({ origin }: { origin: PipelineStageState['origin'] }) {
  if (origin === 'project-verified') {
    return (
      <span className="inline-flex items-center gap-1 rounded border border-[var(--lab-k8s-blue)]/40 bg-[var(--lab-k8s-blue)]/10 px-1.5 py-0.5 font-mono text-[10px] font-medium uppercase tracking-[0.04em] text-[var(--lab-k8s-blue)]">
        <ShieldCheck className="h-2.5 w-2.5" aria-hidden="true" />
        Verified
      </span>
    )
  }
  return (
    <span className="inline-flex items-center gap-1 rounded border border-[var(--lab-warning)]/40 bg-[var(--lab-warning)]/10 px-1.5 py-0.5 font-mono text-[10px] font-medium uppercase tracking-[0.04em] text-[var(--lab-warning)]">
      <BookOpen className="h-2.5 w-2.5" aria-hidden="true" />
      Educational
    </span>
  )
}

function StageConnector({
  active,
  passed,
  failed,
  reducedMotion,
}: {
  active: boolean
  passed: boolean
  failed: boolean
  reducedMotion: boolean
}) {
  const strokeColor = failed
    ? 'var(--lab-failure)'
    : passed
      ? 'var(--lab-healthy)'
      : active
        ? 'var(--lab-k8s-blue)'
        : 'var(--lab-border)'

  return (
    <svg
      width="22"
      height="24"
      viewBox="0 0 22 24"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
    >
      <line
        x1="0"
        y1="12"
        x2="16"
        y2="12"
        stroke={strokeColor}
        strokeWidth="2"
        strokeDasharray={active && !reducedMotion ? '4 3' : undefined}
      >
        {active && !reducedMotion && (
          <animate
            attributeName="stroke-dashoffset"
            from="14"
            to="0"
            dur="0.7s"
            repeatCount="indefinite"
          />
        )}
      </line>
      <path d="M13 7L19 12L13 17" stroke={strokeColor} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

export function PipelineSimulator({
  state,
  dispatch,
  clusterReadySummary,
  onDeployToKubernetes,
  onRollbackKubernetes,
  onOpenTool,
  reducedMotion,
}: PipelineSimulatorProps) {
  const [selectedStageId, setSelectedStageId] = useState<PipelineStageId>('source')
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>('overview')
  const [logQuery, setLogQuery] = useState('')
  const [logsExpanded, setLogsExpanded] = useState(false)
  const [copiedLogs, setCopiedLogs] = useState(false)
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false)
  const [deployModalOpen, setDeployModalOpen] = useState(false)
  const [compareLeftId, setCompareLeftId] = useState<string>('')
  const [compareRightId, setCompareRightId] = useState<string>('')

  // Drive deterministic simulated execution while running
  useEffect(() => {
    if (state.runStatus !== 'running') return
    const timer = window.setInterval(() => {
      dispatch({ type: 'TICK_PIPELINE' })
    }, 550)
    return () => window.clearInterval(timer)
  }, [state.runStatus, dispatch])

  // Auto-follow active or failed stage
  useEffect(() => {
    if (state.runStatus === 'running' || state.runStatus === 'failed') {
      const target = state.stages[state.activeStageIndex]
      if (target) {
        setSelectedStageId(target.id)
        if (state.runStatus === 'failed') {
          setInspectorTab('logs')
        }
      }
    }
  }, [state.activeStageIndex, state.runStatus, state.stages])

  // Close dialogs on Escape
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (deployModalOpen) setDeployModalOpen(false)
        else if (mobileDrawerOpen) setMobileDrawerOpen(false)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [deployModalOpen, mobileDrawerOpen])

  const selectedStage = useMemo(
    () => state.stages.find((s) => s.id === selectedStageId) ?? state.stages[0],
    [state.stages, selectedStageId],
  )

  const filteredLogs = useMemo(() => {
    const q = logQuery.trim().toLowerCase()
    if (!q) return selectedStage.logs
    return selectedStage.logs.filter((line) => line.toLowerCase().includes(q))
  }, [selectedStage.logs, logQuery])

  const deployable = canDeployPipeline(state)
  const scenarioMeta = PIPELINE_SCENARIO_META[state.scenario]
  const runStatusMeta = getStatusMeta(state.runStatus)

  const reversedHistory = useMemo(() => [...state.history].reverse(), [state.history])
  const compareLeft: PipelineRunRecord | undefined = useMemo(
    () => state.history.find((r) => r.runId === compareLeftId) ?? reversedHistory[1],
    [state.history, compareLeftId, reversedHistory],
  )
  const compareRight: PipelineRunRecord | undefined = useMemo(
    () => state.history.find((r) => r.runId === compareRightId) ?? reversedHistory[0],
    [state.history, compareRightId, reversedHistory],
  )

  const handleSelectStage = (stageId: PipelineStageId, openMobileDrawer = false) => {
    setSelectedStageId(stageId)
    const clicked = state.stages.find((s) => s.id === stageId)
    if (clicked?.status === 'failed') {
      setInspectorTab('logs')
    }
    if (openMobileDrawer) {
      setMobileDrawerOpen(true)
    }
  }

  const handleCopyLogs = async () => {
    const text = filteredLogs.join('\n')
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text)
      }
      setCopiedLogs(true)
      window.setTimeout(() => setCopiedLogs(false), 1600)
    } catch {
      setCopiedLogs(false)
    }
  }

  const handleConfirmDeploy = () => {
    setDeployModalOpen(false)
    if (state.scenario === 'rollback') {
      onRollbackKubernetes()
      dispatch({ type: 'MARK_DEPLOYED' })
      return
    }
    const failReadiness =
      state.scenario === 'readiness-failure' && !state.appliedFixes.includes('fix-readiness-probe')
    onDeployToKubernetes({
      version: state.releaseVersion,
      imageTag: state.imageTag,
      failReadiness,
    })
    dispatch({ type: 'MARK_DEPLOYED' })
  }

  const row1 = state.stages.slice(0, 5)
  const row2 = state.stages.slice(5, 10)

  const stageFixId = selectedStage.requiredFix
  const stageFixApplied = stageFixId ? state.appliedFixes.includes(stageFixId) : false
  const stageFixMeta = stageFixId ? PIPELINE_FIX_META[stageFixId] : undefined

  const renderInspectorContent = (isDrawer = false) => {
    const meta = getStatusMeta(selectedStage.status)
    return (
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-start justify-between gap-2 border-b border-[var(--lab-border)] pb-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="font-display text-base font-semibold text-[var(--lab-text)]">
                {selectedStage.name}
              </h3>
              <OriginBadge origin={selectedStage.origin} />
            </div>
            <div className="mt-1.5 flex flex-wrap items-center gap-2 font-mono text-[11px]">
              <span
                className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 uppercase tracking-[0.04em] ${meta.borderClass} ${meta.textClass} ${meta.bgClass}`}
              >
                <StatusIcon status={selectedStage.status} reducedMotion={reducedMotion} className="h-3 w-3" />
                {meta.label}
              </span>
              <span className="tabular-nums text-[var(--lab-text-muted)]">
                {selectedStage.elapsedSec}s / {selectedStage.durationSec}s simulated
              </span>
            </div>
          </div>
          {isDrawer && (
            <button
              type="button"
              onClick={() => setMobileDrawerOpen(false)}
              aria-label="Close stage inspector drawer"
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-md border border-[var(--lab-border)] bg-[var(--lab-raised)] text-[var(--lab-text-secondary)] hover:text-[var(--lab-text)]"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </div>

        {/* Remediation banner when stage failed */}
        {selectedStage.status === 'failed' && stageFixMeta && (
          <div
            role="alert"
            className="rounded-lg border border-[var(--lab-failure)]/60 bg-[var(--lab-failure)]/10 p-3"
          >
            <div className="flex items-start gap-2">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[var(--lab-failure)]" aria-hidden="true" />
              <div className="min-w-0 flex-1 space-y-2">
                <p className="font-sans text-[13px] font-semibold text-[var(--lab-text)]">
                  {selectedStage.failureReason}
                </p>
                <p className="font-sans text-[12px] text-[var(--lab-text-secondary)]">
                  Clicking <strong>Retry stage</strong> without applying the fix below will fail again deterministically.
                </p>
                <pre className="overflow-x-auto rounded border border-[var(--lab-border)] bg-[var(--lab-canvas)] p-2 font-mono text-[11px] leading-relaxed text-[var(--lab-text)]">
                  {stageFixMeta.diffSnippet}
                </pre>
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    disabled={stageFixApplied}
                    onClick={() => dispatch({ type: 'APPLY_FIX', fixId: stageFixMeta.id })}
                    className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-md border px-3 font-sans text-[12px] font-medium transition-colors ${
                      stageFixApplied
                        ? 'border-[var(--lab-healthy)]/60 bg-[var(--lab-healthy)]/15 text-[var(--lab-healthy)]'
                        : 'border-[var(--lab-vermilion)] bg-[var(--lab-vermilion)] text-[var(--accent-on-signal)] hover:opacity-90'
                    }`}
                  >
                    {stageFixApplied ? (
                      <>
                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                        Fix applied
                      </>
                    ) : (
                      <>
                        <Wrench className="h-3.5 w-3.5" aria-hidden="true" />
                        Apply fix: {stageFixMeta.label}
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => dispatch({ type: 'RETRY_FAILED_STAGE' })}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md border border-[var(--lab-k8s-blue)] bg-[var(--lab-interactive)] px-3 font-sans text-[12px] font-medium text-[var(--lab-text)] transition-colors hover:bg-[var(--lab-k8s-blue)]/15"
                  >
                    <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                    Retry stage
                  </button>
                  {selectedStage.id === 'verification' && state.scenario === 'readiness-failure' && !stageFixApplied && (
                    <button
                      type="button"
                      onClick={() => {
                        onDeployToKubernetes({
                          version: state.releaseVersion,
                          imageTag: state.imageTag,
                          failReadiness: true,
                        })
                        onOpenTool('kubernetes')
                      }}
                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md border border-[var(--lab-warning)] bg-[var(--lab-warning)]/10 px-3 font-sans text-[12px] font-medium text-[var(--lab-warning)] transition-colors hover:bg-[var(--lab-warning)]/20"
                    >
                      <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                      Test failing rollout in K8s
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Inspector tabs */}
        <div
          role="tablist"
          aria-label="Stage inspector sections"
          className="flex flex-wrap gap-1 border-b border-[var(--lab-border)] pb-2"
        >
          {(
            [
              ['overview', 'Overview'],
              ['logs', `Logs (${selectedStage.logs.length})`],
              ['inputs', 'Inputs'],
              ['outputs', 'Outputs'],
              ['explanation', 'Explanation'],
            ] as const
          ).map(([id, label]) => {
            const active = inspectorTab === id
            return (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setInspectorTab(id)}
                className={`min-h-[36px] rounded-md px-2.5 font-mono text-[11px] font-medium transition-colors ${
                  active
                    ? 'border border-[var(--lab-k8s-blue)]/60 bg-[var(--lab-k8s-blue)]/15 text-[var(--lab-text)]'
                    : 'border border-transparent text-[var(--lab-text-secondary)] hover:bg-[var(--lab-raised)] hover:text-[var(--lab-text)]'
                }`}
              >
                {label}
              </button>
            )
          })}
        </div>

        {/* Tab panels */}
        {inspectorTab === 'overview' && (
          <div className="space-y-3 text-[13px]">
            <p className="text-[var(--lab-text-secondary)]">{selectedStage.explanation}</p>
            <div className="grid grid-cols-2 gap-2 font-mono text-[11px]">
              <div className="rounded-md border border-[var(--lab-border)] bg-[var(--lab-canvas)] p-2.5">
                <div className="text-[var(--lab-text-muted)]">Origin</div>
                <div className="mt-0.5 text-[var(--lab-text)]">
                  {selectedStage.origin === 'project-verified'
                    ? 'Verified EKS project stage'
                    : 'Educational lab stage'}
                </div>
              </div>
              <div className="rounded-md border border-[var(--lab-border)] bg-[var(--lab-canvas)] p-2.5">
                <div className="text-[var(--lab-text-muted)]">Artifact tag (sim)</div>
                <div className="mt-0.5 break-all text-[var(--lab-text)]">{state.imageTag}</div>
              </div>
            </div>
            {stageFixMeta && selectedStage.status !== 'failed' && (
              <div className="rounded-md border border-[var(--lab-border)] bg-[var(--lab-raised)] p-2.5 text-[12px] text-[var(--lab-text-secondary)]">
                <span className="font-semibold text-[var(--lab-text)]">Fix status:</span>{' '}
                {stageFixApplied ? `Applied (${stageFixMeta.label})` : `Available (${stageFixMeta.label})`}
              </div>
            )}
          </div>
        )}

        {inspectorTab === 'logs' && (
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative min-w-[160px] flex-1">
                <Search
                  className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--lab-text-muted)]"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={logQuery}
                  onChange={(e) => setLogQuery(e.target.value)}
                  placeholder="Filter simulated logs..."
                  aria-label="Filter stage logs"
                  className="min-h-[38px] w-full rounded-md border border-[var(--lab-border)] bg-[var(--lab-canvas)] pl-8 pr-2.5 font-mono text-[11px] text-[var(--lab-text)] placeholder:text-[var(--lab-text-muted)] focus:border-[var(--lab-k8s-blue)] focus:outline-none"
                />
              </div>
              <button
                type="button"
                onClick={handleCopyLogs}
                disabled={filteredLogs.length === 0}
                className="inline-flex min-h-[38px] items-center gap-1 rounded-md border border-[var(--lab-border)] bg-[var(--lab-raised)] px-2.5 font-mono text-[11px] text-[var(--lab-text-secondary)] hover:text-[var(--lab-text)] disabled:opacity-50"
              >
                {copiedLogs ? <Check className="h-3.5 w-3.5 text-[var(--lab-healthy)]" /> : <Copy className="h-3.5 w-3.5" />}
                {copiedLogs ? 'Copied' : 'Copy'}
              </button>
              <button
                type="button"
                onClick={() => setLogsExpanded((prev) => !prev)}
                aria-label={logsExpanded ? 'Collapse log viewer' : 'Expand log viewer'}
                className="inline-flex min-h-[38px] items-center gap-1 rounded-md border border-[var(--lab-border)] bg-[var(--lab-raised)] px-2.5 font-mono text-[11px] text-[var(--lab-text-secondary)] hover:text-[var(--lab-text)]"
              >
                {logsExpanded ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
                {logsExpanded ? 'Compact' : 'Expand'}
              </button>
            </div>
            <div
              className={`overflow-auto rounded-md border border-[var(--lab-border)] bg-[var(--lab-canvas)] p-3 font-mono text-[11px] leading-relaxed ${
                logsExpanded ? 'max-h-[420px]' : 'max-h-[220px]'
              }`}
              tabIndex={0}
              aria-label="Simulated stage logs"
            >
              {filteredLogs.length === 0 ? (
                <p className="text-[var(--lab-text-muted)]">
                  {selectedStage.logs.length === 0
                    ? 'No simulated log lines yet. Run the pipeline to stream stage output.'
                    : 'No log lines match your filter.'}
                </p>
              ) : (
                filteredLogs.map((line, i) => {
                  const isError = /ERROR|FAIL|CRITICAL|401|404|blocked/i.test(line)
                  const isGood = /OK|PASSED|Verified fix|green|ready/i.test(line)
                  return (
                    <div
                      key={`${selectedStage.id}-log-${i}`}
                      className={`whitespace-pre-wrap break-words ${
                        isError
                          ? 'text-[var(--lab-failure)]'
                          : isGood
                            ? 'text-[var(--lab-healthy)]'
                            : 'text-[var(--lab-text-secondary)]'
                      }`}
                    >
                      {line}
                    </div>
                  )
                })
              )}
            </div>
            <p className="font-mono text-[10px] text-[var(--lab-text-muted)]">
              All logs and durations are simulated locally for educational demonstration.
            </p>
          </div>
        )}

        {inspectorTab === 'inputs' && (
          <ul className="space-y-1.5 font-mono text-[12px] text-[var(--lab-text-secondary)]">
            {selectedStage.inputs.map((item) => (
              <li
                key={item}
                className="flex items-start gap-2 rounded-md border border-[var(--lab-border)] bg-[var(--lab-canvas)] px-2.5 py-2"
              >
                <ChevronRight className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--lab-k8s-blue)]" aria-hidden="true" />
                <span className="break-all text-[var(--lab-text)]">{item}</span>
              </li>
            ))}
          </ul>
        )}

        {inspectorTab === 'outputs' && (
          <ul className="space-y-1.5 font-mono text-[12px] text-[var(--lab-text-secondary)]">
            {selectedStage.outputs.map((item) => (
              <li
                key={item}
                className="flex items-start gap-2 rounded-md border border-[var(--lab-border)] bg-[var(--lab-canvas)] px-2.5 py-2"
              >
                <ArrowRight className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--lab-healthy)]" aria-hidden="true" />
                <span className="break-all text-[var(--lab-text)]">{item}</span>
              </li>
            ))}
          </ul>
        )}

        {inspectorTab === 'explanation' && (
          <div className="space-y-2.5 text-[13px] leading-relaxed text-[var(--lab-text-secondary)]">
            <p>{selectedStage.explanation}</p>
            {stageFixMeta && (
              <div className="rounded-md border border-[var(--lab-border)] bg-[var(--lab-raised)] p-3">
                <div className="font-mono text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--lab-text)]">
                  Remediation concept
                </div>
                <p className="mt-1 text-[12px]">{stageFixMeta.explanation}</p>
              </div>
            )}
          </div>
        )}
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-4">
      {/* Top Toolbar */}
      <section
        aria-label="Pipeline controls"
        className="rounded-xl border border-[var(--lab-border)] bg-[var(--lab-surface)] p-3 sm:p-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--lab-border)] pb-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="inline-flex items-center gap-1.5 font-mono text-[12px] font-semibold text-[var(--lab-text)]">
              <GitBranch className="h-4 w-4 text-[var(--lab-vermilion)]" aria-hidden="true" />
              {state.pipelineName}
            </span>
            <span
              className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-mono text-[11px] uppercase tracking-[0.05em] ${runStatusMeta.borderClass} ${runStatusMeta.textClass} ${runStatusMeta.bgClass}`}
            >
              <StatusIcon status={state.runStatus} reducedMotion={reducedMotion} className="h-3 w-3" />
              {runStatusMeta.label}
            </span>
            <span className="rounded border border-[var(--lab-border)] bg-[var(--lab-raised)] px-2 py-0.5 font-mono text-[10px] uppercase tracking-[0.05em] text-[var(--lab-text-muted)]">
              Simulated CI/CD
            </span>
            <span className="font-mono text-[11px] tabular-nums text-[var(--lab-text-secondary)]">
              {state.totalElapsedSec}s sim
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {deployable && (
              <button
                type="button"
                onClick={() => setDeployModalOpen(true)}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md border border-[var(--lab-healthy)] bg-[var(--lab-healthy)] px-3.5 font-sans text-[13px] font-semibold text-[#06130E] transition-opacity hover:opacity-90"
              >
                <Rocket className="h-4 w-4" aria-hidden="true" />
                {state.scenario === 'rollback'
                  ? 'Rollback in Playground'
                  : state.deployedFromCurrentRun
                    ? 'Re-deploy to Playground'
                    : 'Deploy to Playground'}
              </button>
            )}
            <button
              type="button"
              onClick={() => dispatch({ type: 'RUN_PIPELINE' })}
              disabled={state.runStatus === 'running' || state.runStatus === 'paused'}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md border border-[var(--lab-vermilion)] bg-[var(--lab-vermilion)] px-3.5 font-sans text-[13px] font-semibold text-[var(--accent-on-signal)] transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-45"
            >
              <Play className="h-4 w-4" aria-hidden="true" />
              Run pipeline
            </button>
            {state.runStatus === 'running' && (
              <button
                type="button"
                onClick={() => dispatch({ type: 'PAUSE_PIPELINE' })}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md border border-[var(--lab-border)] bg-[var(--lab-raised)] px-3 font-sans text-[12px] font-medium text-[var(--lab-text)] hover:border-[var(--lab-warning)]"
              >
                <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                Pause
              </button>
            )}
            {state.runStatus === 'paused' && (
              <button
                type="button"
                onClick={() => dispatch({ type: 'RESUME_PIPELINE' })}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md border border-[var(--lab-k8s-blue)] bg-[var(--lab-interactive)] px-3 font-sans text-[12px] font-medium text-[var(--lab-text)]"
              >
                <Play className="h-3.5 w-3.5" aria-hidden="true" />
                Resume
              </button>
            )}
            {(state.runStatus === 'running' || state.runStatus === 'paused') && (
              <button
                type="button"
                onClick={() => dispatch({ type: 'CANCEL_PIPELINE' })}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md border border-[var(--lab-failure)]/60 bg-[var(--lab-failure)]/10 px-3 font-sans text-[12px] font-medium text-[var(--lab-failure)]"
              >
                <Square className="h-3.5 w-3.5" aria-hidden="true" />
                Cancel
              </button>
            )}
            <button
              type="button"
              onClick={() => dispatch({ type: 'RESET_PIPELINE' })}
              aria-label="Reset pipeline simulator"
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md border border-[var(--lab-border)] bg-[var(--lab-raised)] px-3 font-sans text-[12px] font-medium text-[var(--lab-text-secondary)] hover:border-[var(--lab-text-muted)] hover:text-[var(--lab-text)]"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              Reset
            </button>
          </div>
        </div>

        {/* Selectors row */}
        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <label className="flex flex-col gap-1">
            <span className="font-mono text-[10px] uppercase tracking-[0.06em] text-[var(--lab-text-muted)]">
              Branch
            </span>
            <select
              value={state.branch}
              onChange={(e) =>
                dispatch({ type: 'SET_BRANCH', branch: e.target.value as PipelineState['branch'] })
              }
              disabled={state.runStatus === 'running'}
              className="min-h-[44px] rounded-md border border-[var(--lab-border)] bg-[var(--lab-canvas)] px-2.5 font-mono text-[12px] text-[var(--lab-text)] focus:border-[var(--lab-k8s-blue)] focus:outline-none disabled:opacity-60"
            >
              {BRANCH_OPTIONS.map((b) => (
                <option key={b} value={b}>
                  {b}
                </option>
              ))}
            </select>
          </label>

          <label className="flex flex-col gap-1">
            <span className="font-mono text-[10px] uppercase tracking-[0.06em] text-[var(--lab-text-muted)]">
              Release Version
            </span>
            <select
              value={state.releaseVersion}
              onChange={(e) =>
                dispatch({ type: 'SET_VERSION', version: e.target.value as PodVersion })
              }
              disabled={state.runStatus === 'running'}
              className="min-h-[44px] rounded-md border border-[var(--lab-border)] bg-[var(--lab-canvas)] px-2.5 font-mono text-[12px] text-[var(--lab-text)] focus:border-[var(--lab-k8s-blue)] focus:outline-none disabled:opacity-60"
            >
              {VERSION_OPTIONS.map((v) => (
                <option key={v} value={v}>
                  {v}
                </option>
              ))}
            </select>
          </label>

          <label className="flex flex-col gap-1">
            <span className="font-mono text-[10px] uppercase tracking-[0.06em] text-[var(--lab-text-muted)]">
              Educational Scenario
            </span>
            <select
              value={state.scenario}
              onChange={(e) =>
                dispatch({
                  type: 'SET_SCENARIO',
                  scenario: e.target.value as PipelineScenarioId,
                })
              }
              disabled={state.runStatus === 'running'}
              className="min-h-[44px] rounded-md border border-[var(--lab-border)] bg-[var(--lab-canvas)] px-2.5 font-mono text-[12px] text-[var(--lab-text)] focus:border-[var(--lab-k8s-blue)] focus:outline-none disabled:opacity-60"
            >
              {SCENARIO_OPTIONS.map((id) => (
                <option key={id} value={id}>
                  {PIPELINE_SCENARIO_META[id].label}
                </option>
              ))}
            </select>
          </label>
        </div>

        {/* Scenario & shared cluster summary bar */}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--lab-border)] bg-[var(--lab-canvas)] px-3 py-2 text-[12px]">
          <div className="min-w-0">
            <span className="font-medium text-[var(--lab-text)]">{scenarioMeta.label}:</span>{' '}
            <span className="text-[var(--lab-text-secondary)]">{scenarioMeta.description}</span>
          </div>
          <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] text-[var(--lab-text-secondary)]">
            <span>sha:{state.revisionSha}</span>
            <span className="text-[var(--lab-border)]">|</span>
            <span>
              K8s: {clusterReadySummary.ready}/{clusterReadySummary.desired} ready ({clusterReadySummary.version} · {clusterReadySummary.rolloutStatus})
            </span>
          </div>
        </div>

        {state.deployedFromCurrentRun && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--lab-healthy)]/50 bg-[var(--lab-healthy)]/10 px-3 py-2 text-[12px] text-[var(--lab-text)]">
            <span className="inline-flex items-center gap-1.5 font-medium">
              <CheckCircle2 className="h-4 w-4 text-[var(--lab-healthy)]" aria-hidden="true" />
              {state.scenario === 'rollback'
                ? 'Rollback triggered in shared Kubernetes cluster (mayur-lab / demo / web-app).'
                : `Promoted ${state.imageTag} to shared Kubernetes cluster (mayur-lab / demo / web-app).`}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onOpenTool('kubernetes')}
                className="inline-flex min-h-[36px] items-center gap-1 rounded-md border border-[var(--lab-healthy)]/60 bg-[var(--lab-surface)] px-2.5 font-mono text-[11px] text-[var(--lab-text)] hover:border-[var(--lab-k8s-blue)]"
              >
                Open Kubernetes
              </button>
              <button
                type="button"
                onClick={() => onOpenTool('monitoring')}
                className="inline-flex min-h-[36px] items-center gap-1 rounded-md border border-[var(--lab-border)] bg-[var(--lab-surface)] px-2.5 font-mono text-[11px] text-[var(--lab-text-secondary)] hover:text-[var(--lab-text)]"
              >
                Open Monitoring
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Main Graph + Inspector Workspace */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_400px]">
        {/* Pipeline Graph Card */}
        <section
          aria-label="10-stage pipeline execution graph"
          className="rounded-xl border border-[var(--lab-border)] bg-[var(--lab-surface)] p-3 sm:p-4"
        >
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-sm font-semibold text-[var(--lab-text)]">
                10-Stage Delivery Graph
              </h2>
              <p className="font-mono text-[11px] text-[var(--lab-text-muted)]">
                Verified EKS stages vs. educational stages · click any stage to inspect logs and fixes
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <OriginBadge origin="project-verified" />
              <OriginBadge origin="educational-stage" />
            </div>
          </div>

          {/* Desktop 2x5 connected graph */}
          <div className="hidden md:flex md:flex-col md:gap-4">
            {[row1, row2].map((row, rowIdx) => (
              <div key={`row-${rowIdx}`} className="flex flex-col gap-2">
                <div className="flex items-stretch gap-1">
                  {row.map((stage, i) => {
                    const meta = getStatusMeta(stage.status)
                    const selected = stage.id === selectedStage.id
                    const nextStage = row[i + 1]
                    return (
                      <div key={stage.id} className="flex min-w-0 flex-1 items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleSelectStage(stage.id)}
                          aria-pressed={selected}
                          className={`flex h-full min-h-[112px] w-full min-w-0 flex-col justify-between rounded-lg border p-2.5 text-left transition-colors ${meta.borderClass} ${meta.bgClass} ${
                            selected
                              ? 'ring-2 ring-[var(--lab-k8s-blue)] ring-offset-1 ring-offset-[var(--lab-surface)]'
                              : 'hover:bg-[var(--lab-interactive)]'
                          }`}
                        >
                          <div className="flex w-full items-center justify-between gap-1">
                            <span
                              className={`inline-flex items-center gap-1 font-mono text-[10px] font-semibold uppercase tracking-[0.04em] ${meta.textClass}`}
                            >
                              <StatusIcon status={stage.status} reducedMotion={reducedMotion} className="h-3 w-3 shrink-0" />
                              {meta.label}
                            </span>
                            <span className="font-mono text-[10px] tabular-nums text-[var(--lab-text-muted)]">
                              {stage.elapsedSec}/{stage.durationSec}s
                            </span>
                          </div>
                          <div className="my-1.5 font-sans text-[12px] font-semibold leading-snug text-[var(--lab-text)]">
                            {stage.name}
                          </div>
                          <div className="flex items-center justify-between gap-1">
                            <OriginBadge origin={stage.origin} />
                          </div>
                        </button>
                        {nextStage && (
                          <StageConnector
                            active={nextStage.status === 'running' || nextStage.status === 'retrying'}
                            passed={stage.status === 'passed' || stage.status === 'skipped'}
                            failed={stage.status === 'failed' || nextStage.status === 'blocked'}
                            reducedMotion={reducedMotion}
                          />
                        )}
                      </div>
                    )
                  })}
                </div>
                {rowIdx === 0 && (
                  <div className="flex items-center justify-end pr-6 font-mono text-[10px] text-[var(--lab-text-muted)]">
                    <span className="inline-flex items-center gap-1.5">
                      <span>Stage 05 hands off to Stage 06 Container Build</span>
                      <ArrowRight className="h-3 w-3 rotate-90 text-[var(--lab-k8s-blue)]" aria-hidden="true" />
                    </span>
                  </div>
                )}
              </div>
            ))}
          </div>

          {/* Mobile clean vertical sequence */}
          <div className="flex flex-col md:hidden">
            {state.stages.map((stage, idx) => {
              const meta = getStatusMeta(stage.status)
              const selected = stage.id === selectedStage.id
              return (
                <div key={stage.id} className="flex flex-col">
                  <button
                    type="button"
                    onClick={() => handleSelectStage(stage.id, true)}
                    aria-pressed={selected}
                    className={`flex min-h-[56px] w-full items-center justify-between gap-3 rounded-lg border px-3 py-2.5 text-left transition-colors ${meta.borderClass} ${meta.bgClass} ${
                      selected ? 'ring-2 ring-[var(--lab-k8s-blue)]' : ''
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-sans text-[13px] font-semibold text-[var(--lab-text)]">
                          {stage.name}
                        </span>
                        <OriginBadge origin={stage.origin} />
                      </div>
                      <div className={`mt-1 inline-flex items-center gap-1 font-mono text-[11px] uppercase ${meta.textClass}`}>
                        <StatusIcon status={stage.status} reducedMotion={reducedMotion} className="h-3 w-3" />
                        {meta.label} · {stage.elapsedSec}/{stage.durationSec}s sim
                      </div>
                    </div>
                    <ChevronRight className="h-4 w-4 shrink-0 text-[var(--lab-text-muted)]" aria-hidden="true" />
                  </button>
                  {idx < state.stages.length - 1 && (
                    <div className="ml-5 h-3 w-0.5 bg-[var(--lab-border)]" aria-hidden="true" />
                  )}
                </div>
              )
            })}
          </div>
        </section>

        {/* Desktop Stage Inspector */}
        <aside
          aria-label="Stage inspector"
          className="hidden rounded-xl border border-[var(--lab-border)] bg-[var(--lab-surface)] p-4 md:block"
        >
          {renderInspectorContent(false)}
        </aside>
      </div>

      {/* Run History & Comparison */}
      <section
        aria-label="Pipeline run history and comparison"
        className="rounded-xl border border-[var(--lab-border)] bg-[var(--lab-surface)] p-3 sm:p-4"
      >
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="inline-flex items-center gap-1.5 font-display text-sm font-semibold text-[var(--lab-text)]">
            <History className="h-4 w-4 text-[var(--lab-k8s-blue)]" aria-hidden="true" />
            Run History ({state.history.length}/20)
          </h2>
          <span className="font-mono text-[11px] text-[var(--lab-text-muted)]">
            Durations and SHAs are simulated
          </span>
        </div>

        {state.history.length === 0 ? (
          <p className="rounded-lg border border-dashed border-[var(--lab-border)] bg-[var(--lab-canvas)] px-3 py-4 text-center font-mono text-[12px] text-[var(--lab-text-muted)]">
            Complete, fail, or cancel a run to build simulated history and run-to-run comparisons.
          </p>
        ) : (
          <div className="flex flex-col gap-3">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[600px] border-collapse font-mono text-[11px]">
                <thead>
                  <tr className="border-b border-[var(--lab-border)] text-left uppercase tracking-[0.05em] text-[var(--lab-text-muted)]">
                    <th className="py-2 pr-3 font-medium">Run</th>
                    <th className="py-2 pr-3 font-medium">Branch</th>
                    <th className="py-2 pr-3 font-medium">Version</th>
                    <th className="py-2 pr-3 font-medium">Scenario</th>
                    <th className="py-2 pr-3 font-medium">Status</th>
                    <th className="py-2 pr-3 font-medium">Duration</th>
                    <th className="py-2 font-medium">K8s</th>
                  </tr>
                </thead>
                <tbody>
                  {reversedHistory.map((run) => {
                    const m = getStatusMeta(run.status)
                    return (
                      <tr key={run.runId} className="border-b border-[var(--lab-border)]/60 text-[var(--lab-text-secondary)]">
                        <td className="py-2 pr-3 font-semibold text-[var(--lab-text)]">{run.runId}</td>
                        <td className="py-2 pr-3">{run.branch}</td>
                        <td className="py-2 pr-3">{run.releaseVersion}</td>
                        <td className="py-2 pr-3">{PIPELINE_SCENARIO_META[run.scenario].shortLabel}</td>
                        <td className="py-2 pr-3">
                          <span className={`inline-flex items-center gap-1 uppercase ${m.textClass}`}>
                            <StatusIcon status={run.status} reducedMotion={reducedMotion} className="h-3 w-3" />
                            {m.label}
                          </span>
                        </td>
                        <td className="py-2 pr-3 tabular-nums">{run.totalDurationSec}s sim</td>
                        <td className="py-2">
                          {run.deployedToK8s ? (
                            <span className="text-[var(--lab-healthy)]">Deployed</span>
                          ) : (
                            <span className="text-[var(--lab-text-muted)]">—</span>
                          )}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>

            {state.history.length >= 2 && compareLeft && compareRight && (
              <div className="rounded-lg border border-[var(--lab-border)] bg-[var(--lab-canvas)] p-3">
                <div className="mb-2 flex flex-wrap items-center gap-2 font-mono text-[11px]">
                  <span className="font-semibold uppercase tracking-[0.05em] text-[var(--lab-text)]">
                    Compare runs:
                  </span>
                  <select
                    aria-label="Baseline run for comparison"
                    value={compareLeft.runId}
                    onChange={(e) => setCompareLeftId(e.target.value)}
                    className="min-h-[34px] rounded border border-[var(--lab-border)] bg-[var(--lab-surface)] px-2 text-[var(--lab-text)]"
                  >
                    {reversedHistory.map((r) => (
                      <option key={`l-${r.runId}`} value={r.runId}>
                        {r.runId} ({r.status})
                      </option>
                    ))}
                  </select>
                  <span className="text-[var(--lab-text-muted)]">vs.</span>
                  <select
                    aria-label="Target run for comparison"
                    value={compareRight.runId}
                    onChange={(e) => setCompareRightId(e.target.value)}
                    className="min-h-[34px] rounded border border-[var(--lab-border)] bg-[var(--lab-surface)] px-2 text-[var(--lab-text)]"
                  >
                    {reversedHistory.map((r) => (
                      <option key={`r-${r.runId}`} value={r.runId}>
                        {r.runId} ({r.status})
                      </option>
                    ))}
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-2 font-mono text-[11px] sm:grid-cols-4">
                  <div className="rounded border border-[var(--lab-border)] bg-[var(--lab-surface)] p-2">
                    <div className="text-[var(--lab-text-muted)]">Status</div>
                    <div className="mt-0.5 text-[var(--lab-text)]">
                      {compareLeft.status} → {compareRight.status}
                    </div>
                  </div>
                  <div className="rounded border border-[var(--lab-border)] bg-[var(--lab-surface)] p-2">
                    <div className="text-[var(--lab-text-muted)]">Duration delta</div>
                    <div className="mt-0.5 tabular-nums text-[var(--lab-text)]">
                      {compareRight.totalDurationSec - compareLeft.totalDurationSec >= 0 ? '+' : ''}
                      {compareRight.totalDurationSec - compareLeft.totalDurationSec}s sim
                    </div>
                  </div>
                  <div className="rounded border border-[var(--lab-border)] bg-[var(--lab-surface)] p-2">
                    <div className="text-[var(--lab-text-muted)]">Version</div>
                    <div className="mt-0.5 text-[var(--lab-text)]">
                      {compareLeft.releaseVersion} → {compareRight.releaseVersion}
                    </div>
                  </div>
                  <div className="rounded border border-[var(--lab-border)] bg-[var(--lab-surface)] p-2">
                    <div className="text-[var(--lab-text-muted)]">Failed stage</div>
                    <div className="mt-0.5 text-[var(--lab-text)]">
                      {compareLeft.failedStageId ?? 'none'} → {compareRight.failedStageId ?? 'none'}
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </section>

      {/* Mobile Stage Inspector Drawer */}
      {mobileDrawerOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end bg-black/60 md:hidden"
          onClick={() => setMobileDrawerOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`${selectedStage.name} inspector`}
            className="max-h-[82vh] w-full overflow-y-auto rounded-t-2xl border-t border-[var(--lab-border)] bg-[var(--lab-surface)] p-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {renderInspectorContent(true)}
          </div>
        </div>
      )}

      {/* Deploy Confirmation Modal */}
      {deployModalOpen && deployable && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4"
          onClick={() => setDeployModalOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Confirm simulated deployment"
            className="w-full max-w-md rounded-xl border border-[var(--lab-border)] bg-[var(--lab-surface)] p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-2">
              <h2 className="font-display text-lg font-semibold text-[var(--lab-text)]">
                {state.scenario === 'rollback'
                  ? 'Confirm Rollback to Playground'
                  : 'Confirm Deploy to Playground'}
              </h2>
              <button
                type="button"
                onClick={() => setDeployModalOpen(false)}
                aria-label="Close confirmation dialog"
                className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded border border-[var(--lab-border)] text-[var(--lab-text-secondary)] hover:text-[var(--lab-text)]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <p className="mt-2 text-[13px] text-[var(--lab-text-secondary)]">
              {state.scenario === 'rollback'
                ? 'This will trigger a simulated `kubectl rollout undo` on the shared Kubernetes cluster.'
                : 'This will trigger a simulated rolling update on the shared Kubernetes cluster.'}
            </p>

            <dl className="mt-3 space-y-2 rounded-lg border border-[var(--lab-border)] bg-[var(--lab-canvas)] p-3 font-mono text-[12px]">
              <div className="flex justify-between gap-2">
                <dt className="text-[var(--lab-text-muted)]">Target</dt>
                <dd className="text-[var(--lab-text)]">mayur-lab / demo / web-app</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-[var(--lab-text-muted)]">Version</dt>
                <dd className="text-[var(--lab-text)]">
                  {clusterReadySummary.version} →{' '}
                  {state.scenario === 'rollback' ? 'previous revision' : state.releaseVersion}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-[var(--lab-text-muted)]">Image tag (sim)</dt>
                <dd className="break-all text-right text-[var(--lab-text)]">{state.imageTag}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-[var(--lab-text-muted)]">Current pods</dt>
                <dd className="text-[var(--lab-text)]">
                  {clusterReadySummary.ready}/{clusterReadySummary.desired} ready
                </dd>
              </div>
            </dl>

            <div className="mt-4 flex flex-wrap justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeployModalOpen(false)}
                className="inline-flex min-h-[44px] items-center rounded-md border border-[var(--lab-border)] bg-[var(--lab-raised)] px-4 font-sans text-[13px] font-medium text-[var(--lab-text-secondary)] hover:text-[var(--lab-text)]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDeploy}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md border border-[var(--lab-healthy)] bg-[var(--lab-healthy)] px-4 font-sans text-[13px] font-semibold text-[#06130E] hover:opacity-90"
              >
                <Rocket className="h-4 w-4" aria-hidden="true" />
                {state.scenario === 'rollback' ? 'Trigger rollback' : 'Confirm deploy'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default PipelineSimulator
