import { useEffect, useState } from 'react'
import { ArrowLeft, ArrowRight, Compass, Pause, Play, X } from 'lucide-react'
import type { GuidedTourStep } from '../types/portfolio'

interface GuidedTourBarProps {
  projectTitle: string
  steps: GuidedTourStep[]
  currentStep: number
  reducedMotion: boolean
  onSelectStep: (stepNumber: number) => void
  onExitTour: () => void
}

const AUTO_ADVANCE_MS = 6500

export function GuidedTourBar({
  projectTitle,
  steps,
  currentStep,
  reducedMotion,
  onSelectStep,
  onExitTour,
}: GuidedTourBarProps) {
  const totalSteps = steps.length
  const safeStep = Math.min(Math.max(1, currentStep), Math.max(1, totalSteps))
  const activeStep = steps.find((s) => s.stepNumber === safeStep) ?? steps[0]

  const [autoAdvance, setAutoAdvance] = useState<boolean>(() => !reducedMotion)

  useEffect(() => {
    if (reducedMotion) {
      setAutoAdvance(false)
    }
  }, [reducedMotion])

  // Auto-advance timer when active
  useEffect(() => {
    if (!autoAdvance || reducedMotion || totalSteps === 0) return
    if (safeStep >= totalSteps) {
      setAutoAdvance(false)
      return
    }
    const timer = window.setTimeout(() => {
      onSelectStep(safeStep + 1)
    }, AUTO_ADVANCE_MS)
    return () => window.clearTimeout(timer)
  }, [autoAdvance, reducedMotion, safeStep, totalSteps, onSelectStep])

  // Keyboard navigation while tour is active
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return
      }
      // Do not hijack keys when a modal dialog (e.g. Command Palette or Expanded 3D modal) is open
      if (document.querySelector('[role="dialog"][aria-modal="true"]')) {
        return
      }

      if (e.key === 'ArrowLeft') {
        e.preventDefault()
        setAutoAdvance(false)
        if (safeStep > 1) onSelectStep(safeStep - 1)
      } else if (e.key === 'ArrowRight') {
        e.preventDefault()
        setAutoAdvance(false)
        if (safeStep < totalSteps) onSelectStep(safeStep + 1)
      } else if (e.key === ' ') {
        const tag = target?.tagName
        if (tag === 'BUTTON' || tag === 'A' || tag === 'SUMMARY') return
        e.preventDefault()
        if (!reducedMotion) {
          setAutoAdvance((prev) => !prev)
        }
      } else if (e.key === 'Escape') {
        e.preventDefault()
        onExitTour()
      }
    }

    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [safeStep, totalSteps, reducedMotion, onSelectStep, onExitTour])

  if (!activeStep) return null

  const progressPct = Math.round((safeStep / totalSteps) * 100)

  const handleManualStep = (nextStep: number) => {
    setAutoAdvance(false)
    onSelectStep(nextStep)
  }

  return (
    <section
      aria-label={`${projectTitle} guided tour`}
      className="mb-8 border border-[var(--border-hairline)] border-l-4 border-l-[var(--accent-signal)] bg-[var(--bg-surface)] p-4 sm:p-5"
    >
      {/* Top Row: Identity, Progress & Exit */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="inline-flex items-center gap-1.5 bg-[var(--accent-signal)] px-2.5 py-0.5 font-mono text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--accent-on-signal)]">
            <Compass className="h-3.5 w-3.5" aria-hidden="true" />
            Guided Tour
          </span>
          <span className="font-mono text-[12px] font-medium text-[var(--text-primary)]">
            Step {safeStep} of {totalSteps}
          </span>
          <span className="hidden font-mono text-[11px] text-[var(--text-secondary)] sm:inline">
            · {activeStep.scrollTarget === 'note' ? 'Engineering note' : 'System diagram'}
            {activeStep.awsMode ? ` · ${activeStep.awsMode}` : ''}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              if (reducedMotion) return
              if (safeStep >= totalSteps && !autoAdvance) {
                onSelectStep(1)
                setAutoAdvance(true)
              } else {
                setAutoAdvance((prev) => !prev)
              }
            }}
            disabled={reducedMotion}
            aria-pressed={autoAdvance}
            title={
              reducedMotion
                ? 'Auto-advance disabled under reduced motion'
                : autoAdvance
                  ? 'Pause auto-advance (Space)'
                  : 'Resume auto-advance (Space)'
            }
            className="inline-flex min-h-[44px] items-center gap-1.5 border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-3.5 font-sans text-[13px] font-medium text-[var(--text-primary)] transition-colors duration-150 hover:border-[var(--accent-signal)] disabled:cursor-not-allowed disabled:opacity-55"
          >
            {autoAdvance ? (
              <>
                <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                Pause
              </>
            ) : (
              <>
                <Play className="h-3.5 w-3.5" aria-hidden="true" />
                Resume
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onExitTour}
            className="inline-flex min-h-[44px] items-center gap-1.5 border border-[var(--border-hairline)] bg-[var(--bg-primary)] px-3.5 font-sans text-[13px] font-medium text-[var(--text-primary)] transition-colors duration-150 hover:border-[var(--accent-signal)] hover:text-[var(--accent-signal)]"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
            Exit tour
          </button>
        </div>
      </div>

      {/* Progress Bar */}
      <div
        className="mt-3 h-1.5 w-full overflow-hidden bg-[var(--bg-elevated)]"
        role="progressbar"
        aria-valuemin={1}
        aria-valuemax={totalSteps}
        aria-valuenow={safeStep}
        aria-label={`Guided tour progress: step ${safeStep} of ${totalSteps}`}
      >
        <div
          className="h-full bg-[var(--accent-signal)] transition-[width] duration-300"
          style={{ width: `${progressPct}%` }}
        />
      </div>

      {/* Active Step Copy */}
      <div className="mt-4" role="status" aria-live="polite">
        <h2 className="font-display text-[20px] font-bold leading-snug tracking-[-0.015em] text-[var(--text-primary)] sm:text-[22px]">
          0{activeStep.stepNumber}. {activeStep.title}
        </h2>
        <p className="mt-1.5 max-w-[74ch] font-sans text-[14.5px] leading-[1.58] text-[var(--text-secondary)]">
          {activeStep.summary}
        </p>
      </div>

      {/* Step Selector Buttons (1-7) & Prev/Next Controls */}
      <div className="mt-4 flex flex-col gap-3 border-t border-[var(--border-hairline)] pt-3.5 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Tour steps">
          {steps.map((step) => {
            const isCurrent = step.stepNumber === safeStep
            return (
              <button
                key={step.stepNumber}
                type="button"
                onClick={() => handleManualStep(step.stepNumber)}
                aria-current={isCurrent ? 'step' : undefined}
                aria-label={`Step ${step.stepNumber}: ${step.title}`}
                className={`inline-flex min-h-[44px] min-w-[44px] items-center justify-center border px-2.5 font-mono text-[12.5px] font-medium transition-colors duration-150 ${
                  isCurrent
                    ? 'border-[var(--accent-signal)] bg-[var(--accent-signal)] text-[var(--accent-on-signal)]'
                    : step.stepNumber < safeStep
                      ? 'border-[var(--accent-steel)] bg-[var(--bg-elevated)] text-[var(--text-primary)] hover:border-[var(--accent-signal)]'
                      : 'border-[var(--border-hairline)] bg-[var(--bg-primary)] text-[var(--text-secondary)] hover:border-[var(--text-primary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {step.stepNumber}
              </button>
            )
          })}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="font-mono text-[11px] text-[var(--text-secondary)]">
            Keys: <kbd className="border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-1.5 py-0.5">←</kbd>{' '}
            <kbd className="border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-1.5 py-0.5">→</kbd> step ·{' '}
            <kbd className="border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-1.5 py-0.5">Space</kbd> pause ·{' '}
            <kbd className="border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-1.5 py-0.5">Esc</kbd> exit
          </span>

          <div className="inline-flex items-center border border-[var(--border-hairline)] bg-[var(--bg-elevated)]">
            <button
              type="button"
              disabled={safeStep <= 1}
              onClick={() => handleManualStep(safeStep - 1)}
              className="inline-flex min-h-[44px] items-center gap-1.5 px-3.5 font-sans text-[13.5px] font-medium text-[var(--text-primary)] transition-colors duration-150 hover:bg-[var(--bg-surface)] disabled:cursor-not-allowed disabled:opacity-45"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              Previous
            </button>
            <span className="h-6 w-[1px] bg-[var(--border-hairline)]" aria-hidden="true" />
            {safeStep < totalSteps ? (
              <button
                type="button"
                onClick={() => handleManualStep(safeStep + 1)}
                className="inline-flex min-h-[44px] items-center gap-1.5 px-3.5 font-sans text-[13.5px] font-medium text-[var(--text-primary)] transition-colors duration-150 hover:bg-[var(--bg-surface)]"
              >
                Next
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            ) : (
              <button
                type="button"
                onClick={onExitTour}
                className="inline-flex min-h-[44px] items-center gap-1.5 bg-[var(--accent-signal)] px-3.5 font-sans text-[13.5px] font-medium text-[var(--accent-on-signal)] transition-opacity duration-150 hover:opacity-90"
              >
                Finish tour
              </button>
            )}
          </div>
        </div>
      </div>
    </section>
  )
}
