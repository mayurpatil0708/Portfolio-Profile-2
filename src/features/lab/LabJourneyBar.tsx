import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Compass,
  ExternalLink,
  GitCommit,
  RotateCcw,
  Share2,
  Terminal as TerminalIcon,
  X,
} from 'lucide-react'
import type { LabView } from '../../types/portfolio'
import { getLabToolById } from './shared/labRegistry'
import {
  FROM_COMMIT_TO_RECOVERY_STEPS,
  type JourneyState,
  type JourneyStepStatus,
} from './shared/labTypes'
import { type JourneySummary } from './shared/journeyEngine'
import { useOptionalLabMeta } from './shared/SimulationProvider'

const DEVSECOPS_COMMIT_URL =
  'https://github.com/mayurpatil0708/devsecops-netflix/tree/1456f357eb4365960b82e7daefbe50775656fe4d'
const THREE_TIER_COMMIT_URL =
  'https://github.com/mayurpatil0708/Production-Grade-3-Tier-Web-Application-on-AWS-with-Full-CI-CD-Automation/tree/cd9af31fed647460a76e28ce7a2f5fb79549de29'

export interface LabJourneyBarProps {
  journey: JourneyState
  onSelectStep: (step: number) => void
  onChangeMode: (mode: 'recruiter' | 'engineer') => void
  onOpenTool: (view: LabView) => void
  onExit: () => void
  onRestart: () => void
  reducedMotion: boolean
}

function getStatusBadgeLabel(status: JourneyStepStatus): {
  label: string
  className: string
} {
  switch (status) {
    case 'completed':
      return {
        label: 'Verified',
        className:
          'border-[var(--lab-healthy)]/50 bg-[color-mix(in_srgb,var(--lab-healthy)_14%,transparent)] text-[var(--lab-healthy)]',
      }
    case 'skipped':
      return {
        label: 'Skipped',
        className:
          'border-[var(--lab-warning)]/50 bg-[color-mix(in_srgb,var(--lab-warning)_14%,transparent)] text-[var(--lab-warning)]',
      }
    case 'previewed':
      return {
        label: 'Previewed',
        className:
          'border-[var(--lab-secondary,var(--lab-v3))]/50 bg-[color-mix(in_srgb,var(--lab-secondary,var(--lab-v3))_14%,transparent)] text-[var(--lab-secondary,var(--lab-v3))]',
      }
    default:
      return {
        label: 'Pending',
        className: 'border-[var(--lab-border)] bg-[var(--lab-surface)] text-[var(--lab-text-muted)]',
      }
  }
}

export interface JourneySummaryModalProps {
  open: boolean
  summary: JourneySummary
  mode: 'recruiter' | 'engineer'
  onClose: () => void
  onResumeStep: (step: number) => void
  onReplay: () => void
  onOpenEngineerMode: () => void
  onShare?: () => void
  onExit: () => void
}

export function JourneySummaryModal({
  open,
  summary,
  mode,
  onClose,
  onResumeStep,
  onReplay,
  onOpenEngineerMode,
  onShare,
  onExit,
}: JourneySummaryModalProps) {
  const closeBtnRef = useRef<HTMLButtonElement>(null)
  const returnFocusRef = useRef<HTMLElement | null>(null)

  useEffect(() => {
    if (!open) return
    returnFocusRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const raf = window.requestAnimationFrame(() => closeBtnRef.current?.focus())

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        onClose()
      }
    }
    document.addEventListener('keydown', onKeyDown)
    return () => {
      window.cancelAnimationFrame(raf)
      document.removeEventListener('keydown', onKeyDown)
      document.body.style.overflow = prevOverflow
      returnFocusRef.current?.focus()
    }
  }, [open, onClose])

  if (!open) return null

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="journey-summary-title"
      className="fixed inset-0 z-[90] flex items-center justify-center bg-black/65 p-4 backdrop-blur-[2px]"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div className="max-h-[90vh] w-full max-w-[680px] overflow-y-auto rounded-xl border border-[var(--lab-border)] bg-[var(--lab-surface)] p-5 text-[var(--lab-text)] shadow-2xl sm:p-6">
        <div className="flex items-start justify-between gap-3 border-b border-[var(--lab-border)] pb-3.5">
          <div className="min-w-0">
            <p className="inline-flex items-center gap-1.5 font-mono text-[10.5px] font-semibold uppercase tracking-[0.08em] text-[var(--lab-primary,var(--lab-vermilion))]">
              <Compass className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              From Commit to Recovery · {mode === 'recruiter' ? 'Recruiter' : 'Engineer'} Summary
            </p>
            <h2
              id="journey-summary-title"
              className="mt-1 font-display text-[20px] font-bold tracking-[-0.02em] text-[var(--lab-text)] sm:text-[22px]"
            >
              Simulated Delivery &amp; Recovery Outcomes
            </h2>
          </div>

          <button
            ref={closeBtnRef}
            type="button"
            onClick={onClose}
            aria-label="Close journey summary"
            className="inline-flex h-11 min-w-[44px] shrink-0 items-center justify-center rounded-md border border-[var(--lab-border)] bg-[var(--lab-raised)] text-[var(--lab-text)] transition-colors hover:border-[var(--lab-primary,var(--lab-vermilion))]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Educational disclaimer */}
        <p className="mt-3 rounded-md border border-[var(--lab-border)] bg-[var(--lab-canvas)] px-3 py-2 font-mono text-[11px] text-[var(--lab-text-secondary)]">
          Browser-local educational simulation — not a live production deployment.
        </p>

        {/* Honest Partial Summary banner if incomplete */}
        {summary.isPartial && summary.nextIncompleteStep !== null && (
          <div
            role="status"
            className="mt-3 flex flex-col justify-between gap-3 rounded-lg border border-[var(--lab-warning)]/60 bg-[color-mix(in_srgb,var(--lab-warning)_10%,transparent)] p-3.5 sm:flex-row sm:items-center"
          >
            <div className="flex items-start gap-2.5">
              <AlertTriangle
                className="mt-0.5 h-4 w-4 shrink-0 text-[var(--lab-warning)]"
                aria-hidden="true"
              />
              <div>
                <p className="font-sans text-[13.5px] font-semibold text-[var(--lab-text)]">
                  Partial summary ({summary.completedSteps}/{summary.totalActionableSteps} steps verified)
                </p>
                <p className="mt-0.5 font-sans text-[12.5px] text-[var(--lab-text-secondary)]">
                  Next incomplete step: Step {summary.nextIncompleteStep} — {summary.nextIncompleteStepTitle}.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onResumeStep(summary.nextIncompleteStep!)}
              className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 rounded-md bg-[var(--lab-primary,var(--lab-vermilion))] px-3.5 font-sans text-[13px] font-semibold text-[var(--lab-on-primary,var(--accent-on-signal))] transition-opacity hover:opacity-90"
            >
              <span>Resume step {summary.nextIncompleteStep}</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        )}

        {/* Real derived metrics grid */}
        <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          <div className="rounded-lg border border-[var(--lab-border)] bg-[var(--lab-canvas)] p-3">
            <p className="font-mono text-[10.5px] uppercase tracking-[0.06em] text-[var(--lab-text-muted)]">
              CI/CD Pipeline Stages
            </p>
            <p className="mt-1 font-mono text-[16px] font-semibold text-[var(--lab-text)]">
              {summary.stagesPassed}/{summary.totalStages} passed
            </p>
            <p className="mt-0.5 font-sans text-[12px] text-[var(--lab-text-secondary)]">
              {summary.failedGateName
                ? `Caught: ${summary.failedGateName}`
                : 'No failed gate recorded yet'}
            </p>
          </div>

          <div className="rounded-lg border border-[var(--lab-border)] bg-[var(--lab-canvas)] p-3">
            <p className="font-mono text-[10.5px] uppercase tracking-[0.06em] text-[var(--lab-text-muted)]">
              Gate Remediation
            </p>
            <p className="mt-1 font-mono text-[14px] font-semibold text-[var(--lab-text)]">
              {summary.fixedGateName ?? 'Not yet remediated'}
            </p>
            <p className="mt-0.5 truncate font-mono text-[11.5px] text-[var(--lab-text-secondary)]">
              Image: {summary.deployedImageTag}
            </p>
          </div>

          <div className="rounded-lg border border-[var(--lab-border)] bg-[var(--lab-canvas)] p-3">
            <p className="font-mono text-[10.5px] uppercase tracking-[0.06em] text-[var(--lab-text-muted)]">
              Kubernetes Cluster (mayur-lab)
            </p>
            <p className="mt-1 font-mono text-[16px] font-semibold text-[var(--lab-text)]">
              {summary.readyReplicas}/{summary.desiredReplicas} Ready · {summary.deployedVersion}
            </p>
            <p className="mt-0.5 font-sans text-[12px] text-[var(--lab-text-secondary)]">
              Active workload version serving web-service endpoints
            </p>
          </div>

          <div className="rounded-lg border border-[var(--lab-border)] bg-[var(--lab-canvas)] p-3">
            <p className="font-mono text-[10.5px] uppercase tracking-[0.06em] text-[var(--lab-text-muted)]">
              Incident Alerts &amp; Simulated TTR
            </p>
            <p className="mt-1 font-mono text-[16px] font-semibold text-[var(--lab-text)]">
              {summary.alertsResolved}/{summary.alertsTriggered} resolved ·{' '}
              {summary.simulatedTtrSec !== null ? `${summary.simulatedTtrSec}s TTR` : 'TTR pending'}
            </p>
            <p className="mt-0.5 font-sans text-[12px] text-[var(--lab-text-secondary)]">
              Alerts auto-resolve only when pod readiness recovers
            </p>
          </div>
        </div>

        {/* Commit-pinned & Case Study Evidence Links */}
        <div className="mt-4 rounded-lg border border-[var(--lab-border)] bg-[var(--lab-raised)] p-3.5">
          <p className="font-mono text-[10.5px] font-semibold uppercase tracking-[0.08em] text-[var(--lab-text-muted)]">
            Verified Repository &amp; Case-Study Evidence
          </p>
          <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
            <a
              href="/work/devsecops-on-eks"
              className="flex min-h-[44px] items-center justify-between gap-2 rounded-md border border-[var(--lab-border)] bg-[var(--lab-surface)] px-3 py-2 font-sans text-[12.5px] font-medium text-[var(--lab-text)] transition-colors hover:border-[var(--lab-primary,var(--lab-vermilion))]"
            >
              <span>DevSecOps on EKS Case Study</span>
              <ExternalLink className="h-3.5 w-3.5 shrink-0 text-[var(--lab-text-secondary)]" aria-hidden="true" />
            </a>
            <a
              href={DEVSECOPS_COMMIT_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="flex min-h-[44px] items-center justify-between gap-2 rounded-md border border-[var(--lab-border)] bg-[var(--lab-surface)] px-3 py-2 font-mono text-[12px] text-[var(--lab-text)] transition-colors hover:border-[var(--lab-primary,var(--lab-vermilion))]"
            >
              <span className="inline-flex items-center gap-1.5 truncate">
                <GitCommit className="h-3.5 w-3.5 shrink-0 text-[var(--lab-healthy)]" aria-hidden="true" />
                devsecops-netflix @ 1456f35
              </span>
              <ExternalLink className="h-3.5 w-3.5 shrink-0 text-[var(--lab-text-secondary)]" aria-hidden="true" />
            </a>
            <a
              href="/work/three-tier-aws"
              className="flex min-h-[44px] items-center justify-between gap-2 rounded-md border border-[var(--lab-border)] bg-[var(--lab-surface)] px-3 py-2 font-sans text-[12.5px] font-medium text-[var(--lab-text)] transition-colors hover:border-[var(--lab-primary,var(--lab-vermilion))]"
            >
              <span>Three-Tier AWS Case Study</span>
              <ExternalLink className="h-3.5 w-3.5 shrink-0 text-[var(--lab-text-secondary)]" aria-hidden="true" />
            </a>
            <a
              href={THREE_TIER_COMMIT_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="flex min-h-[44px] items-center justify-between gap-2 rounded-md border border-[var(--lab-border)] bg-[var(--lab-surface)] px-3 py-2 font-mono text-[12px] text-[var(--lab-text)] transition-colors hover:border-[var(--lab-primary,var(--lab-vermilion))]"
            >
              <span className="inline-flex items-center gap-1.5 truncate">
                <GitCommit className="h-3.5 w-3.5 shrink-0 text-[var(--lab-healthy)]" aria-hidden="true" />
                three-tier-aws @ cd9af31
              </span>
              <ExternalLink className="h-3.5 w-3.5 shrink-0 text-[var(--lab-text-secondary)]" aria-hidden="true" />
            </a>
          </div>
        </div>

        {/* Actions */}
        <div className="mt-5 flex flex-wrap items-center justify-between gap-2.5 border-t border-[var(--lab-border)] pt-4">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onReplay}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md border border-[var(--lab-border)] bg-[var(--lab-raised)] px-3.5 font-sans text-[13px] font-medium text-[var(--lab-text)] transition-colors hover:border-[var(--lab-primary,var(--lab-vermilion))]"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Replay</span>
            </button>

            <button
              type="button"
              onClick={onOpenEngineerMode}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md bg-[var(--lab-primary,var(--lab-vermilion))] px-3.5 font-sans text-[13px] font-semibold text-[var(--lab-on-primary,var(--accent-on-signal))] transition-opacity hover:opacity-90"
            >
              <TerminalIcon className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Open Engineer Mode</span>
            </button>

            {onShare && (
              <button
                type="button"
                onClick={onShare}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md border border-[var(--lab-border)] bg-[var(--lab-raised)] px-3.5 font-sans text-[13px] font-medium text-[var(--lab-text)] transition-colors hover:border-[var(--lab-accent)]"
              >
                <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Share Summary</span>
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={onExit}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md border border-[var(--lab-border)] bg-[var(--lab-surface)] px-3.5 font-sans text-[13px] font-medium text-[var(--lab-text-secondary)] transition-colors hover:border-[var(--lab-failure)] hover:text-[var(--lab-failure)]"
          >
            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Exit</span>
          </button>
        </div>
      </div>
    </div>
  )
}

export function LabJourneyBar({
  journey,
  onSelectStep,
  onChangeMode,
  onOpenTool,
  onExit,
  onRestart,
  reducedMotion,
}: LabJourneyBarProps) {
  const meta = useOptionalLabMeta()
  const [localSummaryOpen, setLocalSummaryOpen] = useState(false)
  const userNavigatedRef = useRef(false)

  const total = FROM_COMMIT_TO_RECOVERY_STEPS.length
  const clampedStep = Math.max(1, Math.min(total, journey.step))
  const current =
    FROM_COMMIT_TO_RECOVERY_STEPS.find((s) => s.step === clampedStep) ??
    FROM_COMMIT_TO_RECOVERY_STEPS[0]
  const toolLabel =
    current.tool === 'home' ? 'Lab Overview' : getLabToolById(current.tool).shortName

  const stepStatuses = meta?.stepStatuses ?? journey.stepStatuses ?? {}
  const currentStatus: JourneyStepStatus = stepStatuses[current.id] ?? 'pending'
  const statusMeta = getStatusBadgeLabel(currentStatus)

  const summaryOpen = meta ? meta.journeySummaryOpen : localSummaryOpen
  const openSummary = useCallback(() => {
    if (meta) meta.openJourneySummary()
    else setLocalSummaryOpen(true)
  }, [meta])

  const closeSummary = useCallback(() => {
    if (meta) meta.closeJourneySummary()
    else setLocalSummaryOpen(false)
  }, [meta])

  const fallbackSummary = useMemo<JourneySummary>(() => {
    if (meta) return meta.journeySummary
    return {
      completedSteps: Object.values(stepStatuses).filter((s) => s === 'completed').length,
      totalActionableSteps: 8,
      isPartial: true,
      nextIncompleteStep: 1,
      nextIncompleteStepId: 'commit',
      nextIncompleteStepTitle: FROM_COMMIT_TO_RECOVERY_STEPS[0].title,
      stagesPassed: 0,
      totalStages: 10,
      failedGateName: null,
      fixedGateName: null,
      deployedImageTag: 'mayurpatil/web-app:v2',
      deployedVersion: 'v1',
      readyReplicas: 3,
      desiredReplicas: 3,
      alertsTriggered: 0,
      alertsResolved: 0,
      simulatedTtrSec: null,
      stepStatuses,
    }
  }, [meta, stepStatuses])

  // Move focus safely to #lab-scene-heading after user-initiated step transitions
  useEffect(() => {
    if (!userNavigatedRef.current) return
    userNavigatedRef.current = false
    let attempts = 0
    let rafId = 0

    const tryFocusHeading = () => {
      attempts += 1
      const heading = document.getElementById('lab-scene-heading')
      if (heading) {
        heading.focus({ preventScroll: true })
        const rect = heading.getBoundingClientRect()
        if (rect.top < 76 || rect.bottom > window.innerHeight - 64) {
          heading.scrollIntoView({
            block: 'start',
            behavior: reducedMotion ? 'auto' : 'smooth',
          })
        }
        return
      }
      if (attempts < 12) {
        rafId = window.requestAnimationFrame(tryFocusHeading)
      }
    }

    rafId = window.requestAnimationFrame(tryFocusHeading)
    return () => window.cancelAnimationFrame(rafId)
  }, [clampedStep, current.tool, reducedMotion])

  if (!journey.active || journey.dismissed) return null

  const handleSelectStep = (nextStep: number) => {
    const targetStep = Math.max(1, Math.min(total, nextStep))
    const targetDef =
      FROM_COMMIT_TO_RECOVERY_STEPS.find((s) => s.step === targetStep) ??
      FROM_COMMIT_TO_RECOVERY_STEPS[0]
    userNavigatedRef.current = true
    if (meta) {
      meta.navigateJourneyStep(targetStep, onOpenTool)
    } else {
      onSelectStep(targetStep)
      onOpenTool(targetDef.tool)
    }
  }

  const goPrev = () => {
    if (clampedStep > 1) handleSelectStep(clampedStep - 1)
  }

  const goNext = () => {
    if (clampedStep < total) {
      handleSelectStep(clampedStep + 1)
    } else {
      openSummary()
    }
  }

  const handleRestart = (modeOverride?: 'recruiter' | 'engineer') => {
    userNavigatedRef.current = true
    closeSummary()
    if (meta) {
      meta.restartJourney(modeOverride)
    } else {
      if (modeOverride) onChangeMode(modeOverride)
      onRestart()
    }
    onOpenTool(FROM_COMMIT_TO_RECOVERY_STEPS[0].tool)
  }

  const handleShare = meta
    ? () => {
        const s = meta.journeySummary
        meta.openShareSummary({
          source: 'journey',
          scenarioLabel: `From Commit to Recovery (${journey.mode})`,
          pipelineStatus: s.stagesPassed === s.totalStages ? 'passed' : 'partial',
          releaseVersion: s.deployedVersion,
          readyReplicas: s.readyReplicas,
          desiredReplicas: s.desiredReplicas,
          activeAlerts: Math.max(0, s.alertsTriggered - s.alertsResolved),
          incidentOutcome:
            s.alertsResolved > 0 ? 'Alerts resolved' : 'Walkthrough in progress',
          ttrSec: s.simulatedTtrSec ?? undefined,
        })
      }
    : undefined

  return (
    <>
      <section
        aria-label="Guided deployment journey: From Commit to Recovery"
        data-journey-step={clampedStep}
        data-journey-mode={journey.mode}
        className="mx-auto w-full max-w-[1360px] px-4 py-2.5 sm:px-6 lg:px-7"
      >
        <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center lg:justify-between">
          {/* Left: Journey Meta + Current Step Copy */}
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 font-mono text-[10.5px] font-semibold uppercase tracking-[0.08em] text-[var(--lab-primary,var(--lab-vermilion))]">
                <Compass className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                From Commit to Recovery
              </span>
              <span className="rounded-full border border-[var(--lab-border)] bg-[var(--lab-surface)] px-2 py-0.5 font-mono text-[10.5px] text-[var(--lab-text)]">
                {clampedStep}/{total} · {current.scene}
              </span>
              <span
                className={`rounded-full border px-2 py-0.5 font-mono text-[10px] font-medium ${statusMeta.className}`}
              >
                {statusMeta.label}
              </span>

              {/* Recruiter / Engineer mode toggle */}
              <div
                role="group"
                aria-label="Journey explanation depth"
                className="inline-flex items-center rounded-md border border-[var(--lab-border)] bg-[var(--lab-surface)] p-0.5"
              >
                {(['recruiter', 'engineer'] as const).map((mode) => {
                  const active = journey.mode === mode
                  return (
                    <button
                      key={mode}
                      type="button"
                      aria-pressed={active}
                      onClick={() => onChangeMode(mode)}
                      className={`min-h-[32px] rounded px-2.5 font-mono text-[10.5px] font-semibold capitalize transition-colors ${
                        active
                          ? 'bg-[var(--lab-primary,var(--lab-vermilion))] text-[var(--lab-on-primary,var(--accent-on-signal))]'
                          : 'text-[var(--lab-text-secondary)] hover:text-[var(--lab-text)]'
                      }`}
                    >
                      {mode}
                    </button>
                  )
                })}
              </div>
            </div>

            <div className="mt-1 flex flex-col gap-0.5 sm:flex-row sm:items-baseline sm:gap-2">
              <p className="font-sans text-[13.5px] font-semibold text-[var(--lab-text)]">
                {current.title}
              </p>
              <p className="font-sans text-[12.5px] text-[var(--lab-text-secondary)]">
                {journey.mode === 'recruiter' ? current.recruiterSummary : current.engineerDetail}
              </p>
            </div>

            {journey.mode === 'engineer' && (
              <p className="mt-0.5 font-mono text-[11px] text-[var(--lab-text-muted)]">
                Action: {current.actionHint} · Target: {current.expectedStateLabel}
              </p>
            )}
          </div>

          {/* Right: Step dots (>= 44x44 hit targets) + Prev / Open Tool / Next or Finish / Restart / Exit */}
          <div className="flex flex-col gap-1.5 lg:shrink-0 lg:items-end">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={goPrev}
                disabled={clampedStep <= 1}
                aria-label="Previous journey step"
                className="inline-flex min-h-[44px] items-center gap-1 rounded-md border border-[var(--lab-border)] bg-[var(--lab-surface)] px-3 font-sans text-[12.5px] font-medium text-[var(--lab-text)] transition-colors hover:border-[var(--lab-primary,var(--lab-vermilion))] disabled:cursor-not-allowed disabled:opacity-40"
              >
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Prev</span>
              </button>

              <button
                type="button"
                onClick={() => onOpenTool(current.tool)}
                className="inline-flex min-h-[44px] items-center gap-1 rounded-md border border-[var(--lab-accent)] bg-[var(--lab-surface)] px-3 font-sans text-[12.5px] font-medium text-[var(--lab-text)] transition-colors hover:bg-[var(--lab-interactive)]"
              >
                <span>Open {toolLabel}</span>
                <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={goNext}
                aria-label={clampedStep >= total ? 'Finish and view summary' : 'Next journey step'}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md bg-[var(--lab-primary,var(--lab-vermilion))] px-3.5 font-sans text-[12.5px] font-semibold text-[var(--lab-on-primary,var(--accent-on-signal))] transition-opacity hover:opacity-90"
              >
                <span>{clampedStep >= total ? 'Finish and view summary' : 'Next'}</span>
                <ArrowRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={() => handleRestart()}
                aria-label="Restart guided journey"
                title="Restart journey"
                className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-md border border-[var(--lab-border)] bg-[var(--lab-surface)] text-[var(--lab-text-secondary)] transition-colors hover:border-[var(--lab-primary,var(--lab-vermilion))] hover:text-[var(--lab-text)]"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={() => {
                  closeSummary()
                  onExit()
                }}
                aria-label="Exit guided journey"
                title="Exit journey"
                className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-md border border-[var(--lab-border)] bg-[var(--lab-surface)] text-[var(--lab-text-secondary)] transition-colors hover:border-[var(--lab-failure)] hover:text-[var(--lab-failure)]"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>

            {/* Step Jump Rail with >= 44x44px hit targets */}
            <div
              role="group"
              aria-label="Jump to journey step"
              className="hidden items-center xl:flex"
            >
              {FROM_COMMIT_TO_RECOVERY_STEPS.map((s) => {
                const isCurrent = s.step === clampedStep
                const st = stepStatuses[s.id]
                const isDone = st === 'completed'
                const isSkipped = st === 'skipped'
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => handleSelectStep(s.step)}
                    aria-label={`Step ${s.step}: ${s.scene} — ${s.title}`}
                    aria-current={isCurrent ? 'step' : undefined}
                    title={`${s.step}. ${s.scene}`}
                    className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-md transition-colors hover:bg-[var(--lab-surface)]"
                  >
                    <span
                      aria-hidden="true"
                      className={`h-2.5 rounded-full ${
                        reducedMotion ? '' : 'transition-all duration-150'
                      } ${
                        isCurrent
                          ? 'w-5 bg-[var(--lab-primary,var(--lab-vermilion))]'
                          : isDone
                            ? 'w-2.5 bg-[var(--lab-healthy)]'
                            : isSkipped
                              ? 'w-2.5 bg-[var(--lab-warning)]'
                              : 'w-2.5 bg-[var(--lab-border)]'
                      }`}
                    />
                  </button>
                )
              })}
            </div>
          </div>
        </div>
      </section>

      <JourneySummaryModal
        open={summaryOpen}
        summary={fallbackSummary}
        mode={journey.mode}
        onClose={closeSummary}
        onResumeStep={(step) => {
          closeSummary()
          handleSelectStep(step)
        }}
        onReplay={() => handleRestart('recruiter')}
        onOpenEngineerMode={() => handleRestart('engineer')}
        onShare={handleShare}
        onExit={() => {
          closeSummary()
          onExit()
        }}
      />
    </>
  )
}
