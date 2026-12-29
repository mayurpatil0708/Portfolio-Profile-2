import { useEffect, useRef, useState, type MouseEvent } from 'react'
import { motion } from 'framer-motion'
import {
  Activity,
  ArrowRight,
  Boxes,
  CheckCircle2,
  Compass,
  GitBranch,
  Play,
  RotateCcw,
} from 'lucide-react'
import type { LabPreviewProps, LabView } from '../../types/portfolio'
import { LAB_DURATION, LAB_EASE, getLabTransition } from './LabMotion'

interface PreviewStage {
  id: 'source' | 'pipeline' | 'cluster' | 'monitoring'
  label: string
  idleDetail: string
  activeDetail: string
  passedDetail: string
  view: LabView
  href: string
  Icon: typeof GitBranch
}

const PREVIEW_STAGES: readonly PreviewStage[] = [
  {
    id: 'source',
    label: 'Source',
    idleDetail: 'branch: main',
    activeDetail: 'commit pushed',
    passedDetail: 'sha verified',
    view: 'pipeline',
    href: '/lab/pipeline',
    Icon: GitBranch,
  },
  {
    id: 'pipeline',
    label: 'Pipeline',
    idleDetail: '10 stages ready',
    activeDetail: 'gates running',
    passedDetail: 'image built',
    view: 'pipeline',
    href: '/lab/pipeline',
    Icon: CheckCircle2,
  },
  {
    id: 'cluster',
    label: 'Cluster',
    idleDetail: '3/3 pods · v1',
    activeDetail: 'rolling to v2',
    passedDetail: '3/3 pods · v2',
    view: 'kubernetes',
    href: '/lab/kubernetes',
    Icon: Boxes,
  },
  {
    id: 'monitoring',
    label: 'Monitoring',
    idleDetail: '0 active alerts',
    activeDetail: 'checking latency',
    passedDetail: 'service healthy',
    view: 'monitoring',
    href: '/lab/monitoring',
    Icon: Activity,
  },
] as const

function isPlainLeftClick(e: MouseEvent<HTMLAnchorElement>): boolean {
  return !(e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0)
}

export function LabPreview({ onOpenLab, reducedMotion }: LabPreviewProps) {
  // -1 = idle, 0..3 = active step, 4 = complete
  const [step, setStep] = useState<number>(-1)
  const timersRef = useRef<number[]>([])

  const clearTimers = () => {
    for (const id of timersRef.current) {
      window.clearTimeout(id)
    }
    timersRef.current = []
  }

  useEffect(() => () => clearTimers(), [])

  const runPreview = () => {
    clearTimers()
    if (reducedMotion) {
      setStep(4)
      return
    }
    setStep(0)
    const offsets = [550, 1250, 1950, 2650]
    offsets.forEach((delay, idx) => {
      const id = window.setTimeout(() => {
        setStep(idx + 1)
      }, delay)
      timersRef.current.push(id)
    })
  }

  const resetPreview = () => {
    clearTimers()
    setStep(-1)
  }

  const isRunning = step >= 0 && step < 4
  const isComplete = step === 4

  return (
    <section
      id="engineering-lab"
      aria-labelledby="engineering-lab-heading"
      className="border-b border-[var(--border-hairline)] bg-[var(--bg-primary)] text-[var(--text-primary)]"
    >
      <div className="atlas-container py-9 md:py-14">
        <div className="lab-workspace rounded-lg border border-[var(--lab-border)] bg-[var(--lab-surface)] p-4 sm:p-6">
          {/* Header Row */}
          <div className="flex flex-col justify-between gap-3 md:flex-row md:items-end">
            <div className="max-w-[60ch]">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-[11px] font-medium uppercase tracking-[0.08em] text-[var(--lab-primary,var(--lab-vermilion))]">
                  Engineering Lab
                </span>
                <span className="font-mono text-[11px] text-[var(--lab-text-muted)]">
                  · 8 browser-local simulations
                </span>
              </div>
              <h2
                id="engineering-lab-heading"
                className="mt-1.5 font-display font-bold tracking-[-0.03em] text-[var(--lab-text)]"
                style={{
                  fontSize: 'clamp(1.65rem, 3.2vw, 2.55rem)',
                  lineHeight: 1.02,
                }}
              >
                From commit to recovery, live in your browser
              </h2>
              <p className="mt-2 font-sans text-[14.5px] leading-[1.55] text-[var(--lab-text-secondary)] sm:text-[15.5px]">
                Run a CI/CD pipeline, roll workloads onto Kubernetes, inspect live telemetry, use a virtual Linux terminal, or model AWS trade-offs.
              </p>
            </div>

            <button
              type="button"
              onClick={isComplete ? resetPreview : runPreview}
              disabled={isRunning}
              className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 self-start whitespace-nowrap rounded-md border border-[var(--lab-border)] bg-[var(--lab-raised)] px-4 font-sans text-[13.5px] font-medium text-[var(--lab-text)] transition-colors hover:border-[var(--lab-vermilion)] hover:text-[var(--lab-vermilion)] disabled:opacity-70 md:self-auto"
            >
              {isComplete ? (
                <>
                  <RotateCcw className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>Reset preview</span>
                </>
              ) : (
                <>
                  <Play className="h-3.5 w-3.5 shrink-0 fill-current" aria-hidden="true" />
                  <span>{isRunning ? 'Deploying v2…' : 'Preview a deployment'}</span>
                </>
              )}
            </button>
          </div>

          {/* Compact 4-stage interactive flow (2x2 on narrow phones, 4-col rail on sm+) */}
          <div className="mt-4 grid grid-cols-2 gap-2 sm:mt-5 sm:grid-cols-4 sm:gap-3">
            {PREVIEW_STAGES.map((stage, idx) => {
              const Icon = stage.Icon
              const active = step === idx
              const passed = step > idx
              const statusText = passed
                ? stage.passedDetail
                : active
                  ? stage.activeDetail
                  : stage.idleDetail
              const borderClass = passed
                ? 'border-[var(--lab-healthy)]'
                : active
                  ? 'border-[var(--lab-vermilion)]'
                  : 'border-[var(--lab-border)]'

              return (
                <div key={stage.id} className="relative flex min-w-0 items-center">
                  <motion.a
                    href={stage.href}
                    onClick={(e) => {
                      if (!isPlainLeftClick(e)) return
                      e.preventDefault()
                      onOpenLab(stage.view)
                    }}
                    animate={
                      reducedMotion
                        ? undefined
                        : { y: active ? -2 : 0 }
                    }
                    transition={getLabTransition(
                      LAB_DURATION.hover,
                      reducedMotion,
                      LAB_EASE.precision,
                    )}
                    className={`flex min-h-[74px] w-full min-w-0 flex-col justify-between rounded-md border bg-[var(--lab-canvas)] p-3 transition-colors duration-150 hover:border-[var(--lab-accent)] sm:min-h-[82px] ${borderClass}`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`inline-flex items-center gap-1.5 font-sans text-[13px] font-semibold ${
                          passed
                            ? 'text-[var(--lab-healthy)]'
                            : active
                              ? 'text-[var(--lab-vermilion)]'
                              : 'text-[var(--lab-text)]'
                        }`}
                      >
                        <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span className="truncate">{stage.label}</span>
                      </span>
                      <span
                        className={`h-2 w-2 shrink-0 rounded-full ${
                          passed
                            ? 'bg-[var(--lab-healthy)]'
                            : active
                              ? 'bg-[var(--lab-vermilion)]'
                              : 'bg-[var(--lab-text-muted)]/40'
                        }`}
                        aria-hidden="true"
                      />
                    </div>
                    <p
                      className="truncate font-mono text-[11px] text-[var(--lab-text-secondary)]"
                      aria-live={active ? 'polite' : undefined}
                    >
                      {statusText}
                    </p>
                  </motion.a>

                  {idx < PREVIEW_STAGES.length - 1 && (
                    <ArrowRight
                      className={`pointer-events-none absolute -right-2.5 z-10 hidden h-3.5 w-3.5 sm:block ${
                        step > idx ? 'text-[var(--lab-healthy)]' : 'text-[var(--lab-text-muted)]'
                      }`}
                      aria-hidden="true"
                    />
                  )}
                </div>
              )
            })}
          </div>

          {/* Action Row */}
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--lab-border)] pt-3.5">
            <p className="font-mono text-[11px] text-[var(--lab-text-muted)]">
              {isComplete
                ? 'Simulated preview complete · release v2 healthy (0 alerts)'
                : 'Educational simulation · No cloud account required'}
            </p>

            <div className="flex flex-wrap items-center gap-2.5">
              <a
                href="/lab/pipeline"
                onClick={(e) => {
                  if (!isPlainLeftClick(e)) return
                  e.preventDefault()
                  onOpenLab('pipeline', 'start-journey')
                }}
                className="inline-flex min-h-[44px] items-center gap-1.5 whitespace-nowrap rounded-md border border-[var(--lab-border)] bg-[var(--lab-raised)] px-3.5 font-sans text-[13.5px] font-medium text-[var(--lab-text)] transition-colors hover:border-[var(--lab-primary,var(--lab-vermilion))] hover:text-[var(--lab-primary,var(--lab-vermilion))]"
              >
                <Compass className="h-4 w-4 shrink-0 text-[var(--lab-primary,var(--lab-vermilion))]" aria-hidden="true" />
                Try a guided deployment
              </a>

              <a
                href="/lab"
                onClick={(e) => {
                  if (!isPlainLeftClick(e)) return
                  e.preventDefault()
                  onOpenLab('home')
                }}
                className="inline-flex min-h-[44px] items-center gap-1.5 whitespace-nowrap rounded-md bg-[var(--lab-primary,var(--lab-vermilion))] px-4 font-sans text-[13.5px] font-semibold text-[var(--lab-on-primary,var(--accent-on-signal))] transition-opacity hover:opacity-90"
              >
                Open Engineering Lab
                <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
              </a>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
