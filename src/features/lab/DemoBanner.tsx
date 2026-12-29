import { useEffect, useMemo, useRef } from 'react'
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ExternalLink,
  Pause,
  Play,
  RotateCcw,
  Share2,
  Terminal as TerminalIcon,
  X,
} from 'lucide-react'
import type { LabView } from '../../types/portfolio'
import { FROM_COMMIT_TO_RECOVERY_STEPS } from './shared/labTypes'
import { DEMO_TOTAL_DURATION_SEC, formatDemoTime } from './shared/demoController'
import { useCluster, useLabMeta, useMonitoring, usePipeline } from './shared/SimulationProvider'

const DEVSECOPS_COMMIT_URL =
  'https://github.com/mayurpatil0708/devsecops-netflix/tree/1456f357eb4365960b82e7daefbe50775656fe4d'

export interface DemoBannerProps {
  onOpenTool: (view: LabView) => void
  onOpenCaseStudy: (slug: 'devsecops-on-eks' | 'three-tier-aws') => void
  onStartEngineerMode: () => void
  reducedMotion: boolean
}

export function DemoBanner({
  onOpenTool,
  onOpenCaseStudy,
  onStartEngineerMode,
  reducedMotion,
}: DemoBannerProps) {
  const { state: cluster, metrics } = useCluster()
  const { pipeline } = usePipeline()
  const { monitoring } = useMonitoring()
  const {
    demoState,
    demoSummaryOpen,
    demoTerminalFeed,
    sharedEvents,
    startDemo,
    pauseDemo,
    resumeDemo,
    nextDemoScene,
    prevDemoScene,
    seekDemoScene,
    retryDemoScene,
    openDemoSummary,
    closeDemoSummary,
    exitDemo,
    openShareSummary,
  } = useLabMeta()

  const closeSummaryRef = useRef<HTMLButtonElement>(null)
  const usedSeekRef = useRef(false)

  useEffect(() => {
    if (!demoState.active && demoState.status === 'idle') {
      usedSeekRef.current = false
    }
  }, [demoState.active, demoState.status])

  useEffect(() => {
    if (!demoSummaryOpen) return
    const timer = window.setTimeout(() => closeSummaryRef.current?.focus(), 0)
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        closeDemoSummary()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.clearTimeout(timer)
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [demoSummaryOpen, closeDemoSummary])

  const activeAlerts = useMemo(
    () => monitoring.alerts.filter((a) => !a.resolved).length,
    [monitoring.alerts],
  )

  const recordedFacts = useMemo(() => {
    const sawFailure = sharedEvents.some((e) => e.type === 'PIPELINE_FAILED')
    const sawFix =
      pipeline.appliedFixes.includes('fix-quality-gate') ||
      sharedEvents.some((e) => e.type === 'PIPELINE_RETRIED')
    const sawDeploy =
      pipeline.deployedFromCurrentRun ||
      sharedEvents.some((e) => e.type === 'DEPLOYMENT_REQUESTED' || e.type === 'DEPLOYMENT_COMPLETED')
    const sawAlert =
      monitoring.alerts.length > 0 ||
      sharedEvents.some((e) => e.type === 'READINESS_FAILED' || e.type === 'METRIC_THRESHOLD_EXCEEDED')
    const sawRecovery =
      (monitoring.alerts.length > 0 && monitoring.alerts.every((a) => a.resolved)) ||
      sharedEvents.some((e) => e.type === 'ALERT_RESOLVED')
    const healthyCluster =
      metrics.desired > 0 && metrics.ready === metrics.desired && metrics.unavailable === 0

    let runOutcome: 'full-observed' | 'seek-snapshot' | 'timeout' | 'partial' = 'partial'
    if (demoState.status === 'timeout') {
      runOutcome = 'timeout'
    } else if (
      usedSeekRef.current &&
      pipeline.runStatus === 'passed' &&
      healthyCluster &&
      activeAlerts === 0
    ) {
      runOutcome = 'seek-snapshot'
    } else if (
      demoState.status === 'completed' &&
      sawFailure &&
      sawFix &&
      sawDeploy &&
      sawAlert &&
      sawRecovery &&
      healthyCluster &&
      activeAlerts === 0 &&
      pipeline.runStatus === 'passed'
    ) {
      runOutcome = 'full-observed'
    }

    return {
      sawFailure,
      sawFix,
      sawDeploy,
      sawAlert,
      sawRecovery,
      healthyCluster,
      runOutcome,
    }
  }, [sharedEvents, pipeline.appliedFixes, pipeline.deployedFromCurrentRun, pipeline.runStatus, monitoring.alerts, metrics.desired, metrics.ready, metrics.unavailable, activeAlerts, demoState.status])

  if (!demoState.active && demoState.status === 'idle') {
    return null
  }

  const sceneIdx = Math.max(
    0,
    Math.min(FROM_COMMIT_TO_RECOVERY_STEPS.length - 1, demoState.currentSceneIndex),
  )
  const scene = FROM_COMMIT_TO_RECOVERY_STEPS[sceneIdx]!
  const progressPct = Math.min(
    100,
    Math.max(0, Math.round((demoState.elapsedSimSec / DEMO_TOTAL_DURATION_SEC) * 100)),
  )
  const isPlaying = demoState.status === 'playing'
  const isReady = demoState.status === 'ready'
  const isCompleted = demoState.status === 'completed'
  const isTimeout = demoState.status === 'timeout'

  const handlePrimaryToggle = () => {
    if (isPlaying) {
      pauseDemo()
    } else if (isReady) {
      startDemo(reducedMotion)
    } else if (isCompleted) {
      usedSeekRef.current = false
      seekDemoScene(0, !reducedMotion, reducedMotion)
    } else {
      resumeDemo(reducedMotion)
    }
  }

  const handleShare = () => {
    openShareSummary({
      source: 'demo',
      scenarioLabel: 'Automated 90-second deployment demo',
      pipelineStatus: pipeline.runStatus,
      releaseVersion: cluster.activeVersion,
      readyReplicas: metrics.ready,
      desiredReplicas: metrics.desired,
      activeAlerts,
      incidentOutcome:
        recordedFacts.runOutcome === 'full-observed'
          ? 'Observed failure, remediation, and recovery'
          : recordedFacts.runOutcome === 'seek-snapshot'
            ? 'Snapshot preview (seeked, not uninterrupted playback)'
            : recordedFacts.runOutcome === 'timeout'
              ? 'Timed out before full recovery'
              : 'Partial run — not all recovery events observed',
    })
  }

  return (
    <>
      <section
        aria-label="Automated 90-second deployment demo"
        data-demo-status={demoState.status}
        data-demo-scene={scene.step}
        className="border-b border-[var(--lab-border)] bg-[var(--lab-surface)]"
      >
        <div className="mx-auto w-full max-w-[1360px] px-4 py-2.5 sm:px-6 lg:px-7">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex min-w-0 flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--lab-k8s-blue)]/40 bg-[color-mix(in_srgb,var(--lab-k8s-blue)_12%,transparent)] px-2.5 py-0.5 font-mono text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--lab-k8s-blue)]">
                Simulated 90s demo
              </span>
              <span className="font-mono text-[12px] font-semibold text-[var(--lab-text)]">
                Scene {scene.step}/{FROM_COMMIT_TO_RECOVERY_STEPS.length}: {scene.title}
              </span>
              <span className="font-mono text-[11.5px] tabular-nums text-[var(--lab-text-muted)]">
                {formatDemoTime(demoState.elapsedSimSec)} / {formatDemoTime(DEMO_TOTAL_DURATION_SEC)}
              </span>
              {reducedMotion ? (
                <span className="rounded border border-[var(--lab-border)] bg-[var(--lab-raised)] px-1.5 py-0.5 font-mono text-[10.5px] text-[var(--lab-text-muted)]">
                  Step-by-step mode
                </span>
              ) : null}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={handlePrimaryToggle}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-md bg-[var(--lab-k8s-blue)] px-3 font-sans text-[12.5px] font-semibold text-[#080D16] transition-opacity hover:opacity-90"
              >
                {isPlaying ? (
                  <>
                    <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Pause</span>
                  </>
                ) : isReady ? (
                  <>
                    <Play className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Start demo</span>
                  </>
                ) : isCompleted ? (
                  <>
                    <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Replay</span>
                  </>
                ) : (
                  <>
                    <Play className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Resume</span>
                  </>
                )}
              </button>

              {isTimeout ? (
                <button
                  type="button"
                  onClick={() => retryDemoScene(reducedMotion)}
                  className="inline-flex min-h-[38px] items-center gap-1 rounded-md border border-[var(--lab-warning)] bg-[var(--lab-raised)] px-2.5 font-mono text-[11.5px] text-[var(--lab-warning)]"
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Retry scene</span>
                </button>
              ) : null}

              <button
                type="button"
                onClick={() => {
                  usedSeekRef.current = true
                  prevDemoScene(reducedMotion)
                }}
                disabled={sceneIdx === 0}
                aria-label="Previous demo scene"
                className="inline-flex min-h-[38px] min-w-[38px] items-center justify-center rounded-md border border-[var(--lab-border)] bg-[var(--lab-raised)] text-[var(--lab-text)] disabled:opacity-40"
              >
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={() => {
                  if (sceneIdx !== FROM_COMMIT_TO_RECOVERY_STEPS.length - 1) {
                    usedSeekRef.current = true
                  }
                  nextDemoScene(reducedMotion)
                }}
                aria-label={
                  sceneIdx === FROM_COMMIT_TO_RECOVERY_STEPS.length - 1
                    ? 'Open demo summary'
                    : 'Next demo scene'
                }
                className="inline-flex min-h-[38px] items-center gap-1 rounded-md border border-[var(--lab-border)] bg-[var(--lab-raised)] px-2.5 font-mono text-[11.5px] text-[var(--lab-text)]"
              >
                <span>
                  {sceneIdx === FROM_COMMIT_TO_RECOVERY_STEPS.length - 1 ? 'Summary' : 'Next'}
                </span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={() => {
                  usedSeekRef.current = false
                  seekDemoScene(0, false, reducedMotion)
                }}
                aria-label="Restart demo"
                className="inline-flex min-h-[38px] min-w-[38px] items-center justify-center rounded-md border border-[var(--lab-border)] bg-[var(--lab-raised)] text-[var(--lab-text-secondary)] hover:text-[var(--lab-text)]"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={exitDemo}
                aria-label="Exit demo and restore workspace"
                className="inline-flex min-h-[38px] items-center gap-1 rounded-md border border-[var(--lab-border)] bg-[var(--lab-raised)] px-2.5 font-mono text-[11.5px] text-[var(--lab-text-secondary)] hover:border-[var(--lab-error)] hover:text-[var(--lab-error)]"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Exit</span>
              </button>
            </div>
          </div>

          <p className="mt-1.5 font-sans text-[13px] leading-[1.45] text-[var(--lab-text-secondary)]">
            {isTimeout && demoState.errorReason
              ? demoState.errorReason
              : scene.recruiterSummary}
          </p>

          {/* Progress track + clickable scene dots */}
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <div
              role="progressbar"
              aria-label="Demo playback progress"
              aria-valuemin={0}
              aria-valuemax={DEMO_TOTAL_DURATION_SEC}
              aria-valuenow={Math.round(demoState.elapsedSimSec)}
              className="h-1.5 min-w-[140px] flex-1 overflow-hidden rounded-full bg-[var(--lab-raised)]"
            >
              <div
                className="h-full rounded-full bg-[var(--lab-k8s-blue)] transition-all duration-300"
                style={{ width: `${progressPct}%` }}
              />
            </div>

            <div className="flex items-center gap-1" role="group" aria-label="Jump to demo scene">
              {FROM_COMMIT_TO_RECOVERY_STEPS.map((s, idx) => {
                const active = idx === sceneIdx
                const done = idx < sceneIdx || isCompleted
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => {
                      usedSeekRef.current = true
                      seekDemoScene(idx, false, reducedMotion)
                    }}
                    aria-label={`Jump to scene ${s.step}: ${s.title}`}
                    aria-current={active ? 'step' : undefined}
                    className={`flex h-6 w-6 items-center justify-center rounded-full border font-mono text-[10px] transition-colors ${
                      active
                        ? 'border-[var(--lab-k8s-blue)] bg-[var(--lab-k8s-blue)] font-semibold text-[#080D16]'
                        : done
                          ? 'border-[var(--lab-healthy)]/60 bg-[color-mix(in_srgb,var(--lab-healthy)_15%,transparent)] text-[var(--lab-healthy)]'
                          : 'border-[var(--lab-border)] bg-[var(--lab-raised)] text-[var(--lab-text-muted)]'
                    }`}
                  >
                    {s.step}
                  </button>
                )
              })}
            </div>
          </div>

          {demoTerminalFeed.length > 0 && sceneIdx >= 6 ? (
            <div className="mt-2 flex flex-wrap items-center gap-2 rounded border border-[var(--lab-border)] bg-[var(--lab-canvas)] px-2.5 py-1.5 font-mono text-[11px] text-[var(--lab-text-secondary)]">
              <TerminalIcon className="h-3.5 w-3.5 shrink-0 text-[var(--lab-k8s-blue)]" aria-hidden="true" />
              <span className="text-[var(--lab-text-muted)]">Demo commands:</span>
              {demoTerminalFeed.slice(-3).map((entry) => (
                <code
                  key={entry.id}
                  className="rounded bg-[var(--lab-raised)] px-1.5 py-0.5 text-[var(--lab-text)]"
                >
                  {entry.command}
                </code>
              ))}
            </div>
          ) : null}

          {isCompleted && !demoSummaryOpen ? (
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded border border-[var(--lab-healthy)]/40 bg-[color-mix(in_srgb,var(--lab-healthy)_10%,transparent)] px-3 py-2 text-[12.5px]">
              <span className="inline-flex items-center gap-1.5 font-medium text-[var(--lab-healthy)]">
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                Simulation complete — browser-local workspace restored when you exit.
              </span>
              <button
                type="button"
                onClick={openDemoSummary}
                className="rounded border border-[var(--lab-healthy)]/50 bg-[var(--lab-surface)] px-2.5 py-1 font-mono text-[11.5px] font-medium text-[var(--lab-text)] hover:border-[var(--lab-healthy)]"
              >
                View summary
              </button>
            </div>
          ) : null}
        </div>
      </section>

      {demoSummaryOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="demo-summary-heading"
        >
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-[var(--lab-border)] bg-[var(--lab-surface)] p-5 text-[var(--lab-text)] shadow-2xl sm:p-6">
            <div className="flex items-start justify-between gap-3 border-b border-[var(--lab-border)] pb-3">
              <div>
                <div className="font-mono text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--lab-k8s-blue)]">
                  Browser-local simulation · Not a production deploy
                </div>
                <h2
                  id="demo-summary-heading"
                  className="mt-1 font-display text-[22px] font-bold tracking-[-0.02em]"
                >
                  90-second deployment demo summary
                </h2>
              </div>
              <button
                ref={closeSummaryRef}
                type="button"
                onClick={closeDemoSummary}
                aria-label="Close demo summary"
                className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-md border border-[var(--lab-border)] bg-[var(--lab-raised)] text-[var(--lab-text)]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="rounded-lg border border-[var(--lab-border)] bg-[var(--lab-canvas)] p-3">
                <div className="font-mono text-[10.5px] uppercase text-[var(--lab-text-muted)]">
                  Pipeline
                </div>
                <div className="mt-1 font-mono text-[14px] font-semibold capitalize text-[var(--lab-healthy)]">
                  {pipeline.runStatus}
                </div>
              </div>
              <div className="rounded-lg border border-[var(--lab-border)] bg-[var(--lab-canvas)] p-3">
                <div className="font-mono text-[10.5px] uppercase text-[var(--lab-text-muted)]">
                  Version
                </div>
                <div className="mt-1 font-mono text-[14px] font-semibold text-[var(--lab-text)]">
                  {cluster.activeVersion}
                </div>
              </div>
              <div className="rounded-lg border border-[var(--lab-border)] bg-[var(--lab-canvas)] p-3">
                <div className="font-mono text-[10.5px] uppercase text-[var(--lab-text-muted)]">
                  Replicas
                </div>
                <div className="mt-1 font-mono text-[14px] font-semibold tabular-nums text-[var(--lab-text)]">
                  {metrics.ready}/{metrics.desired} ready
                </div>
              </div>
              <div className="rounded-lg border border-[var(--lab-border)] bg-[var(--lab-canvas)] p-3">
                <div className="font-mono text-[10.5px] uppercase text-[var(--lab-text-muted)]">
                  Open alerts
                </div>
                <div
                  className={`mt-1 font-mono text-[14px] font-semibold tabular-nums ${
                    activeAlerts === 0 ? 'text-[var(--lab-healthy)]' : 'text-[var(--lab-warning)]'
                  }`}
                >
                  {activeAlerts}
                </div>
              </div>
            </div>

            <div
              data-demo-outcome={recordedFacts.runOutcome}
              className="mt-4 space-y-2 rounded-lg border border-[var(--lab-border)] bg-[var(--lab-canvas)] p-3.5 text-[13.5px] leading-[1.55] text-[var(--lab-text-secondary)]"
            >
              <div className="font-mono text-[11.5px] font-semibold uppercase tracking-[0.06em] text-[var(--lab-text)]">
                {recordedFacts.runOutcome === 'full-observed'
                  ? 'Outcome: Full uninterrupted simulation observed'
                  : recordedFacts.runOutcome === 'seek-snapshot'
                    ? 'Outcome: Seeked snapshot preview (not an uninterrupted run)'
                    : recordedFacts.runOutcome === 'timeout'
                      ? 'Outcome: Incomplete — scene timed out'
                      : 'Outcome: Partial simulation run'}
              </div>
              <p>
                {recordedFacts.runOutcome === 'full-observed'
                  ? 'All real engine events fired in sequence: the enforcing quality gate failed and blocked promotion, fix-quality-gate unlocked the v2 rollout, a readiness alert triggered, and recovery restored healthy pods.'
                  : recordedFacts.runOutcome === 'seek-snapshot'
                    ? 'You jumped directly to this scene via replay/seek controls. The displayed state comes from the deterministic simulation snapshot rather than uninterrupted 90-second playback.'
                    : recordedFacts.runOutcome === 'timeout'
                      ? demoState.errorReason ??
                        'Playback timed out before the scene predicate completed. Retry the scene or restart from Scene 1.'
                      : 'Not every stage completed yet. Use Replay or Hands-on Engineer mode to step through any unobserved failure, fix, alert, or recovery transition.'}
              </p>
              <ul className="grid grid-cols-1 gap-1 pt-1 font-mono text-[11.5px] sm:grid-cols-2">
                <li className={recordedFacts.sawFailure ? 'text-[var(--lab-healthy)]' : 'text-[var(--lab-text-muted)]'}>
                  {recordedFacts.sawFailure ? '✓' : '○'} Quality-gate failure observed
                </li>
                <li className={recordedFacts.sawFix ? 'text-[var(--lab-healthy)]' : 'text-[var(--lab-text-muted)]'}>
                  {recordedFacts.sawFix ? '✓' : '○'} Corrective fix applied
                </li>
                <li className={recordedFacts.sawDeploy ? 'text-[var(--lab-healthy)]' : 'text-[var(--lab-text-muted)]'}>
                  {recordedFacts.sawDeploy ? '✓' : '○'} Deployment promoted to cluster
                </li>
                <li className={recordedFacts.sawAlert && recordedFacts.sawRecovery ? 'text-[var(--lab-healthy)]' : 'text-[var(--lab-text-muted)]'}>
                  {recordedFacts.sawAlert && recordedFacts.sawRecovery ? '✓' : '○'} Alert fired &amp; resolved
                </li>
              </ul>
            </div>

            {isTimeout ? (
              <div className="mt-3 flex items-start gap-2 rounded-lg border border-[var(--lab-warning)]/40 bg-[color-mix(in_srgb,var(--lab-warning)_10%,transparent)] p-3 text-[13px] text-[var(--lab-warning)]">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{demoState.errorReason ?? 'A scene timed out waiting for completion.'}</span>
              </div>
            ) : null}

            <div className="mt-5 flex flex-wrap items-center gap-2.5 border-t border-[var(--lab-border)] pt-4">
              <button
                type="button"
                onClick={onStartEngineerMode}
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-md bg-[var(--lab-k8s-blue)] px-4 font-sans text-[13.5px] font-semibold text-[#080D16]"
              >
                Try hands-on Engineer mode
              </button>
              <button
                type="button"
                onClick={handleShare}
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-md border border-[var(--lab-border)] bg-[var(--lab-raised)] px-3.5 font-sans text-[13px] font-medium text-[var(--lab-text)]"
              >
                <Share2 className="h-4 w-4" aria-hidden="true" />
                Share summary
              </button>
              <button
                type="button"
                onClick={() => {
                  closeDemoSummary()
                  onOpenCaseStudy('devsecops-on-eks')
                }}
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-md border border-[var(--lab-border)] bg-[var(--lab-surface)] px-3.5 font-sans text-[13px] font-medium text-[var(--lab-text)]"
              >
                DevSecOps case study
              </button>
              <a
                href={DEVSECOPS_COMMIT_URL}
                target="_blank"
                rel="noreferrer"
                className="inline-flex min-h-[42px] items-center gap-1 rounded-md border border-[var(--lab-border)] bg-[var(--lab-surface)] px-3.5 font-mono text-[12px] text-[var(--lab-text-secondary)] hover:text-[var(--lab-text)]"
              >
                Source repo
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              </a>
              <button
                type="button"
                onClick={() => {
                  closeDemoSummary()
                  seekDemoScene(0, !reducedMotion, reducedMotion)
                }}
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-md border border-[var(--lab-border)] bg-[var(--lab-surface)] px-3.5 font-sans text-[13px] text-[var(--lab-text)]"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                Replay
              </button>
              <button
                type="button"
                onClick={() => {
                  closeDemoSummary()
                  onOpenTool('challenges')
                }}
                className="inline-flex min-h-[42px] items-center rounded-md border border-[var(--lab-border)] bg-[var(--lab-surface)] px-3.5 font-sans text-[13px] text-[var(--lab-text)]"
              >
                Challenges
              </button>
              <button
                type="button"
                onClick={exitDemo}
                className="ml-auto inline-flex min-h-[42px] items-center gap-1 rounded-md border border-[var(--lab-error)]/50 bg-[var(--lab-surface)] px-3.5 font-sans text-[13px] font-medium text-[var(--lab-error)]"
              >
                Exit &amp; restore
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  )
}
