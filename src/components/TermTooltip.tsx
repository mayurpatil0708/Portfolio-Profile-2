import { useEffect, useId, useRef, useState } from 'react'
import { Info } from 'lucide-react'

export const GLOSSARY_TERMS: Record<string, { label: string; definition: string }> = {
  'quality gate': {
    label: 'Quality Gate',
    definition:
      'Automated pass/fail policy check (such as SonarQube webhook gating) that stops a CI/CD release before container packaging if rules fail.',
  },
  asg: {
    label: 'ASG',
    definition:
      'AWS Auto Scaling Group — maintains desired EC2 capacity across Availability Zones and replaces unhealthy instances automatically.',
  },
  'nat gateway': {
    label: 'NAT Gateway',
    definition:
      'Managed AWS gateway allowing private-subnet instances to make outbound internet requests while blocking unsolicited inbound connections.',
  },
  'multi-az': {
    label: 'Multi-AZ',
    definition:
      'Distributing compute or database tiers across two or more isolated AWS Availability Zones so traffic survives a single-zone failure.',
  },
  'readiness probe': {
    label: 'Readiness Probe',
    definition:
      'Kubernetes health check deciding whether a pod can receive Service traffic; failing pods stay alive for inspection without serving requests.',
  },
  crashloopbackoff: {
    label: 'CrashLoopBackOff',
    definition:
      'Kubernetes waiting state when a container repeatedly starts, exits with a non-zero error, and pauses between exponential restart retries.',
  },
  imagepullbackoff: {
    label: 'ImagePullBackOff',
    definition:
      'Kubernetes waiting state when the node cannot fetch the configured container image tag from a registry due to a bad tag or access failure.',
  },
  ttr: {
    label: 'TTR',
    definition:
      'Time to Recovery — simulated duration from initial incident detection until healthy readiness and alert resolution are restored.',
  },
}

export interface TermTooltipProps {
  term: string
  label?: string
  definition?: string
  className?: string
}

export function TermTooltip({ term, label, definition, className = '' }: TermTooltipProps) {
  const entry = GLOSSARY_TERMS[term.trim().toLowerCase()]
  const displayLabel = label ?? entry?.label ?? term
  const resolvedDefinition = definition ?? entry?.definition ?? ''

  const [open, setOpen] = useState(false)
  const [pinned, setPinned] = useState(false)
  const [align, setAlign] = useState<'center' | 'left' | 'right'>('center')

  const tooltipId = useId()
  const containerRef = useRef<HTMLSpanElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)

  const updateAlignment = () => {
    if (typeof window === 'undefined' || !containerRef.current) return
    const rect = containerRef.current.getBoundingClientRect()
    const viewportW = window.innerWidth
    if (rect.left < 130) {
      setAlign('left')
    } else if (viewportW - rect.right < 130) {
      setAlign('right')
    } else {
      setAlign('center')
    }
  }

  useEffect(() => {
    if (!open) return

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        setOpen(false)
        setPinned(false)
        triggerRef.current?.focus({ preventScroll: true })
      }
    }

    const onPointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false)
        setPinned(false)
      }
    }

    window.addEventListener('keydown', onKeyDown)
    document.addEventListener('mousedown', onPointerDown)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      document.removeEventListener('mousedown', onPointerDown)
    }
  }, [open])

  if (!resolvedDefinition) {
    return <span className={className}>{displayLabel}</span>
  }

  const alignClass =
    align === 'left'
      ? 'left-0'
      : align === 'right'
        ? 'right-0'
        : 'left-1/2 -translate-x-1/2'

  return (
    <span
      ref={containerRef}
      className={`relative inline-flex items-baseline ${className}`.trim()}
      onMouseEnter={() => {
        updateAlignment()
        setOpen(true)
      }}
      onMouseLeave={() => {
        if (!pinned) setOpen(false)
      }}
    >
      <button
        ref={triggerRef}
        type="button"
        onClick={() => {
          updateAlignment()
          setPinned((prev) => {
            const next = !prev
            setOpen(next)
            return next
          })
        }}
        onFocus={() => {
          updateAlignment()
          setOpen(true)
        }}
        onBlur={(e) => {
          if (!containerRef.current?.contains(e.relatedTarget as Node | null)) {
            setPinned(false)
            setOpen(false)
          }
        }}
        aria-expanded={open}
        aria-describedby={open ? tooltipId : undefined}
        className="inline-flex min-h-[28px] cursor-help items-center gap-1 border-b border-dotted border-[var(--accent-signal-ink)]/70 font-medium text-inherit transition-colors duration-150 hover:border-[var(--accent-signal-ink)] hover:text-[var(--accent-signal-ink)] focus-visible:rounded-sm"
      >
        <span>{displayLabel}</span>
        <Info className="h-3 w-3 shrink-0 opacity-75" aria-hidden="true" />
      </button>

      {open && (
        <span
          id={tooltipId}
          role="tooltip"
          className={`absolute bottom-full z-40 mb-2 w-[min(17rem,calc(100vw-2rem))] rounded-md border border-[var(--lab-border,var(--border-hairline))] bg-[var(--lab-surface,var(--bg-surface))] p-2.5 text-left font-sans text-[12px] font-normal leading-[1.45] text-[var(--lab-text,var(--text-primary))] shadow-xl ${alignClass}`}
        >
          <span className="block font-mono text-[10.5px] font-semibold uppercase tracking-[0.06em] text-[var(--accent-signal-ink)]">
            {displayLabel}
          </span>
          <span className="mt-1 block text-[var(--lab-text-secondary,var(--text-secondary))]">
            {resolvedDefinition}
          </span>
        </span>
      )}
    </span>
  )
}
