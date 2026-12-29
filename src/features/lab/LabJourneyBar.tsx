import {
  ArrowLeft,
  ArrowRight,
  Compass,
  ExternalLink,
  RotateCcw,
  X,
} from 'lucide-react'
import type { LabView } from '../../types/portfolio'
import { getLabToolById } from './shared/labRegistry'
import { FROM_COMMIT_TO_RECOVERY_STEPS, type JourneyState } from './shared/labTypes'

export interface LabJourneyBarProps {
  journey: JourneyState
  onSelectStep: (step: number) => void
  onChangeMode: (mode: 'recruiter' | 'engineer') => void
  onOpenTool: (view: LabView) => void
  onExit: () => void
  onRestart: () => void
  reducedMotion: boolean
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
  if (!journey.active || journey.dismissed) return null

  const total = FROM_COMMIT_TO_RECOVERY_STEPS.length
  const clampedStep = Math.max(1, Math.min(total, journey.step))
  const current =
    FROM_COMMIT_TO_RECOVERY_STEPS.find((s) => s.step === clampedStep) ??
    FROM_COMMIT_TO_RECOVERY_STEPS[0]
  const toolLabel =
    current.tool === 'home' ? 'Lab Overview' : getLabToolById(current.tool).shortName

  const goPrev = () => {
    if (clampedStep > 1) onSelectStep(clampedStep - 1)
  }
  const goNext = () => {
    if (clampedStep < total) onSelectStep(clampedStep + 1)
  }

  return (
    <section
      aria-label="Guided deployment journey: From Commit to Recovery"
      data-journey-step={clampedStep}
      data-journey-mode={journey.mode}
      className="mx-auto w-full max-w-[1360px] px-4 py-2.5 sm:px-6 lg:px-7"
    >
      <div className="flex flex-col gap-2.5 md:flex-row md:items-center md:justify-between">
        {/* Left: Journey Meta + Current Step Copy */}
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 font-mono text-[10.5px] font-semibold uppercase tracking-[0.08em] text-[var(--lab-vermilion)]">
              <Compass className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              From Commit to Recovery
            </span>
            <span className="rounded-full border border-[var(--lab-border)] bg-[var(--lab-surface)] px-2 py-0.5 font-mono text-[10.5px] text-[var(--lab-text)]">
              {clampedStep}/{total} · {current.scene}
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
                    className={`min-h-[28px] rounded px-2 font-mono text-[10.5px] font-medium capitalize transition-colors ${
                      active
                        ? 'bg-[var(--lab-vermilion)] text-[var(--accent-on-signal)]'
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
              Next action: {current.actionHint}
            </p>
          )}
        </div>

        {/* Right: Step ticks (desktop) + Prev / Open Tool / Next / Restart / Exit */}
        <div className="flex flex-wrap items-center gap-1.5 md:shrink-0">
          <div
            role="group"
            aria-label="Jump to journey step"
            className="mr-1 hidden items-center gap-1 xl:flex"
          >
            {FROM_COMMIT_TO_RECOVERY_STEPS.map((s) => {
              const isCurrent = s.step === clampedStep
              const isPast = s.step < clampedStep
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => onSelectStep(s.step)}
                  aria-label={`Step ${s.step}: ${s.scene} — ${s.title}`}
                  aria-current={isCurrent ? 'step' : undefined}
                  title={`${s.step}. ${s.scene}`}
                  className={`h-2.5 rounded-full ${
                    reducedMotion ? '' : 'transition-all duration-150'
                  } ${
                    isCurrent
                      ? 'w-5 bg-[var(--lab-vermilion)]'
                      : isPast
                        ? 'w-2.5 bg-[var(--lab-healthy)]'
                        : 'w-2.5 bg-[var(--lab-border)] hover:bg-[var(--lab-text-secondary)]'
                  }`}
                />
              )
            })}
          </div>

          <button
            type="button"
            onClick={goPrev}
            disabled={clampedStep <= 1}
            aria-label="Previous journey step"
            className="inline-flex min-h-[38px] items-center gap-1 rounded-md border border-[var(--lab-border)] bg-[var(--lab-surface)] px-2.5 font-sans text-[12px] font-medium text-[var(--lab-text)] transition-colors hover:border-[var(--lab-vermilion)] disabled:cursor-not-allowed disabled:opacity-40"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Prev</span>
          </button>

          <button
            type="button"
            onClick={() => onOpenTool(current.tool)}
            className="inline-flex min-h-[38px] items-center gap-1 rounded-md border border-[var(--lab-accent)] bg-[var(--lab-surface)] px-2.5 font-sans text-[12px] font-medium text-[var(--lab-text)] transition-colors hover:bg-[var(--lab-interactive)]"
          >
            <span>Open {toolLabel}</span>
            <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={goNext}
            disabled={clampedStep >= total}
            aria-label="Next journey step"
            className="inline-flex min-h-[38px] items-center gap-1 rounded-md bg-[var(--lab-text)] px-2.5 font-sans text-[12px] font-medium text-[var(--lab-canvas)] transition-colors hover:bg-[var(--lab-vermilion)] hover:text-[var(--accent-on-signal)] disabled:cursor-not-allowed disabled:opacity-40"
          >
            <span>{clampedStep >= total ? 'Complete' : 'Next'}</span>
            {clampedStep < total && <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />}
          </button>

          <button
            type="button"
            onClick={onRestart}
            aria-label="Restart guided journey"
            title="Restart journey"
            className="inline-flex h-[38px] w-[38px] items-center justify-center rounded-md border border-[var(--lab-border)] bg-[var(--lab-surface)] text-[var(--lab-text-secondary)] transition-colors hover:border-[var(--lab-vermilion)] hover:text-[var(--lab-text)]"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={onExit}
            aria-label="Exit guided journey"
            title="Exit journey"
            className="inline-flex h-[38px] w-[38px] items-center justify-center rounded-md border border-[var(--lab-border)] bg-[var(--lab-surface)] text-[var(--lab-text-secondary)] transition-colors hover:border-[var(--lab-failure)] hover:text-[var(--lab-failure)]"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>
    </section>
  )
}
