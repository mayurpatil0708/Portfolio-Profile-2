import { useEffect, useState } from 'react'
import { motion, useScroll, useSpring } from 'framer-motion'
import { usePrefersReducedMotion } from '../hooks/useMotionPreferences'
import type { SignalSpineProps } from '../types/portfolio'

export interface NarrativeStageSpec {
  id: string
  index: string
  label: string
  selector: string
  hash?: string
}

export const NARRATIVE_STAGES: NarrativeStageSpec[] = [
  { id: '01', index: '01', label: 'Introduction', selector: '#top', hash: '#top' },
  { id: '02', index: '02', label: 'Source code', selector: '#work', hash: '#work' },
  {
    id: '03',
    index: '03',
    label: 'Infrastructure provisioning',
    selector: '[data-narrative-stage="03"]',
  },
  {
    id: '04',
    index: '04',
    label: 'Security verification',
    selector: '[data-narrative-stage="04"]',
  },
  {
    id: '05',
    index: '05',
    label: 'Container deployment',
    selector: '[data-narrative-stage="05"]',
  },
  {
    id: '06',
    index: '06',
    label: 'Cloud architecture',
    selector: '#cloud-architecture',
    hash: '#cloud-architecture',
  },
  {
    id: '07',
    index: '07',
    label: 'Reliability and monitoring',
    selector: '#constellation',
    hash: '#constellation',
  },
  {
    id: '08',
    index: '08',
    label: 'Engineering background',
    selector: '#about',
    hash: '#about',
  },
  { id: '09', index: '09', label: 'Contact', selector: '#contact', hash: '#contact' },
]

export function SignalSpine({ activeStageId, onNavigateSection }: SignalSpineProps) {
  const reducedMotion = usePrefersReducedMotion()
  const [observedStage, setObservedStage] = useState<string>('01')
  const { scrollYProgress } = useScroll()
  const smoothProgress = useSpring(scrollYProgress, {
    stiffness: 180,
    damping: 30,
    restDelta: 0.001,
  })

  const currentStage = activeStageId || observedStage

  useEffect(() => {
    if (activeStageId) return

    const elements: Array<{ id: string; el: Element }> = []
    for (const stage of NARRATIVE_STAGES) {
      const el = document.querySelector(stage.selector)
      if (el) elements.push({ id: stage.id, el })
    }

    if (elements.length === 0 || typeof IntersectionObserver === 'undefined') return

    const ratios = new Map<string, number>()

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const match = elements.find((item) => item.el === entry.target)
          if (!match) continue
          ratios.set(match.id, entry.isIntersecting ? entry.intersectionRatio : 0)
        }

        // Pick the visible stage with highest intersection ratio, breaking ties by earliest order
        let bestId: string | null = null
        let bestRatio = 0
        for (const item of elements) {
          const ratio = ratios.get(item.id) ?? 0
          if (ratio > bestRatio) {
            bestRatio = ratio
            bestId = item.id
          }
        }

        if (bestId) {
          setObservedStage(bestId)
        }
      },
      {
        rootMargin: '-18% 0px -38% 0px',
        threshold: [0.05, 0.25, 0.5, 0.75],
      },
    )

    for (const item of elements) {
      observer.observe(item.el)
    }

    return () => observer.disconnect()
  }, [activeStageId])

  const handleStageClick = (stage: NarrativeStageSpec) => {
    if (stage.hash) {
      onNavigateSection(stage.hash)
      return
    }
    const target = document.querySelector(stage.selector)
    if (target) {
      target.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth', block: 'center' })
    } else {
      onNavigateSection('#work')
    }
  }

  return (
    <aside
      aria-label="Continuous narrative signal spine"
      className="pointer-events-none fixed left-2 top-1/2 z-40 hidden -translate-y-1/2 min-[1560px]:flex 2xl:left-4"
    >
      <div className="pointer-events-auto relative flex flex-col items-start py-1">
        {/* Continuous vertical 1px structural rail + illuminated vermilion signal */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute bottom-5 left-[21px] top-5 w-[1.5px] bg-[var(--border-hairline)]"
        >
          {reducedMotion ? (
            <div className="h-full w-full bg-[var(--accent-signal)] opacity-85" />
          ) : (
            <motion.div
              className="h-full w-full origin-top bg-[var(--accent-signal)] shadow-[0_0_8px_var(--accent-signal)]"
              style={{ scaleY: smoothProgress }}
            />
          )}
        </div>

        <ol className="relative m-0 flex list-none flex-col gap-0.5 p-0">
          {NARRATIVE_STAGES.map((stage) => {
            const isActive = currentStage === stage.id
            return (
              <li key={stage.id}>
                <button
                  type="button"
                  onClick={() => handleStageClick(stage)}
                  aria-current={isActive ? 'step' : undefined}
                  aria-label={`Stage ${stage.index}: ${stage.label}`}
                  className="group relative flex min-h-[44px] items-center rounded-r-md text-left transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-signal)]"
                >
                  <span className="relative flex h-11 w-11 items-center justify-center">
                    <span
                      className={`h-2.5 w-2.5 rounded-full border transition-all duration-150 ${
                        isActive
                          ? 'scale-125 border-[var(--accent-signal)] bg-[var(--accent-signal)] shadow-[0_0_10px_var(--accent-signal)]'
                          : 'border-[var(--border-hairline)] bg-[var(--bg-surface)] group-hover:border-[var(--accent-signal)]'
                      }`}
                    />
                  </span>

                  <span
                    className="pointer-events-none absolute left-11 inline-flex items-center gap-1.5 rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)]/95 px-2.5 py-1 font-mono text-[11px] text-[var(--text-primary)] opacity-0 shadow-md backdrop-blur-sm whitespace-nowrap transition-opacity duration-150 group-hover:opacity-100 group-focus-visible:opacity-100"
                  >
                    <span className="font-semibold text-[var(--accent-signal-ink)]">{stage.index}</span>
                    <span>{stage.label}</span>
                  </span>
                </button>
              </li>
            )
          })}
        </ol>
      </div>
    </aside>
  )
}
