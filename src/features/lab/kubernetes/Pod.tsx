import { motion } from 'framer-motion'
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Loader2,
  Trash2,
  XCircle,
} from 'lucide-react'
import type { PodState, PodVersion } from '../shared/simulationTypes.ts'

export interface PodProps {
  pod: PodState
  selected: boolean
  onSelect: (pod: PodState) => void
  onDelete?: (pod: PodState) => void
  compact?: boolean
  reducedMotion?: boolean
}

const VERSION_STYLES: Record<
  PodVersion,
  {
    color: string
    shapeLabel: string
    tag: string
  }
> = {
  v1: {
    color: 'var(--lab-k8s-blue)',
    shapeLabel: '●',
    tag: 'v1',
  },
  v2: {
    color: 'var(--lab-vermilion)',
    shapeLabel: '▲',
    tag: 'v2',
  },
  v3: {
    color: 'var(--lab-v3)',
    shapeLabel: '◆',
    tag: 'v3',
  },
}

function getPodStatusMeta(pod: PodState): {
  label: string
  tone: string
  borderStyle: 'solid' | 'dashed' | 'dotted'
  Icon: typeof CheckCircle2
  spin: boolean
} {
  if (pod.phase === 'Terminating') {
    return {
      label: 'Terminating',
      tone: 'var(--lab-failure)',
      borderStyle: 'dashed',
      Icon: Trash2,
      spin: false,
    }
  }
  if (pod.phase === 'Unavailable') {
    return {
      label: 'Unavailable',
      tone: 'var(--lab-failure)',
      borderStyle: 'solid',
      Icon: XCircle,
      spin: false,
    }
  }
  if (pod.phase === 'Pending') {
    return {
      label: 'Pending',
      tone: 'var(--lab-warning)',
      borderStyle: 'dotted',
      Icon: Clock,
      spin: false,
    }
  }
  if (pod.phase === 'Starting') {
    return {
      label: 'Starting',
      tone: 'var(--lab-warning)',
      borderStyle: 'dashed',
      Icon: Loader2,
      spin: true,
    }
  }
  if (!pod.ready || pod.readinessFailed) {
    return {
      label: 'Unready',
      tone: 'var(--lab-warning)',
      borderStyle: 'dashed',
      Icon: AlertTriangle,
      spin: false,
    }
  }
  return {
    label: 'Running',
    tone: 'var(--lab-healthy)',
    borderStyle: 'solid',
    Icon: CheckCircle2,
    spin: false,
  }
}

export function Pod({
  pod,
  selected,
  onSelect,
  onDelete,
  compact = false,
  reducedMotion = false,
}: PodProps) {
  const versionStyle = VERSION_STYLES[pod.version]
  const status = getPodStatusMeta(pod)
  const StatusIcon = status.Icon
  const shortSuffix = pod.name.split('-').slice(-1)[0] ?? pod.id
  const readyFraction = pod.ready && pod.phase === 'Running' ? '1/1' : '0/1'

  return (
    <motion.div
      layout={!reducedMotion}
      initial={reducedMotion ? false : { opacity: 0, scale: 0.9, y: -6 }}
      animate={{
        opacity: pod.phase === 'Terminating' ? 0.56 : 1,
        scale: pod.phase === 'Terminating' ? 0.95 : 1,
        y: 0,
      }}
      exit={reducedMotion ? undefined : { opacity: 0, scale: 0.85 }}
      transition={
        reducedMotion
          ? { duration: 0 }
          : { type: 'spring', stiffness: 420, damping: 30, mass: 0.8 }
      }
      data-pod-id={pod.id}
      data-pod-phase={pod.phase}
      data-pod-ready={String(pod.ready)}
      className="relative min-w-0"
    >
      <button
        type="button"
        onClick={() => onSelect(pod)}
        aria-pressed={selected}
        aria-label={`Pod ${pod.name}, version ${pod.version}, status ${status.label}, ready ${readyFraction}${pod.nodeId ? `, on ${pod.nodeId}` : ', unscheduled'}`}
        className={`group flex w-full min-w-0 flex-col justify-between overflow-hidden text-left transition-colors duration-150 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--lab-vermilion)] ${
          compact ? 'min-h-[44px] px-2 py-1.5' : 'min-h-[56px] px-2.5 py-2'
        }`}
        style={{
          backgroundColor: selected ? 'var(--lab-interactive)' : 'var(--lab-raised)',
          borderWidth: selected ? '2px' : '1px',
          borderStyle: status.borderStyle,
          borderColor: selected ? versionStyle.color : status.tone,
          boxShadow: `inset 3px 0 0 ${versionStyle.color}`,
        }}
      >
        <div className="flex w-full min-w-0 items-center justify-between gap-1">
          <span className="inline-flex min-w-0 items-center gap-1 font-mono text-[10px] font-semibold tracking-[0.02em] text-[var(--lab-text)]">
            <span aria-hidden="true" style={{ color: versionStyle.color }}>
              {versionStyle.shapeLabel}
            </span>
            <span className="shrink-0">{versionStyle.tag}</span>
            <span className="truncate text-[var(--lab-text-secondary)]">#{shortSuffix}</span>
          </span>
          <span
            className="shrink-0 font-mono text-[10px] font-medium tabular-nums"
            style={{ color: status.tone }}
          >
            {readyFraction}
          </span>
        </div>

        <div className="mt-1 flex w-full min-w-0 items-center justify-between gap-1">
          <span
            className="inline-flex min-w-0 items-center gap-1 font-mono text-[9.5px] font-medium leading-none"
            style={{ color: status.tone }}
          >
            <StatusIcon
              className={`h-3 w-3 shrink-0 ${status.spin && !reducedMotion ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            <span className="truncate">{status.label}</span>
          </span>
          {!compact && pod.readinessFailed && pod.phase === 'Running' && (
            <span className="font-mono text-[9.5px] uppercase tracking-[0.04em] text-[var(--lab-warning)]">
              probe!
            </span>
          )}
        </div>
      </button>

      {onDelete && !compact && pod.phase !== 'Terminating' && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation()
            onDelete(pod)
          }}
          aria-label={`Delete simulated pod ${pod.name}`}
          title={`Delete pod ${pod.name}`}
          className="absolute -right-1.5 -top-1.5 hidden h-6 w-6 items-center justify-center border border-[var(--border-hairline)] bg-[var(--lab-surface)] text-[var(--lab-text-secondary)] transition-colors hover:border-[var(--lab-failure)] hover:text-[var(--lab-failure)] group-hover:flex focus-visible:flex"
          style={{ minWidth: '24px', minHeight: '24px' }}
        >
          <Trash2 className="h-3 w-3" aria-hidden="true" />
        </button>
      )}
    </motion.div>
  )
}
