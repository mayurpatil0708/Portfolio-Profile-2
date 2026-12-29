import type { LabToolId } from '../../../types/portfolio.ts'
import type { MonitoringAlert, SharedLabEvent } from './labTypes.ts'
import type { TimelineEvent } from './simulationTypes.ts'

export const MAX_TIMELINE_EVENTS = 200
export const TIMELINE_DEDUP_WINDOW_TICKS = 3

const EVENT_TITLE_MAP: Record<SharedLabEvent['type'], string> = {
  PIPELINE_STARTED: 'Pipeline execution started',
  PIPELINE_STAGE_COMPLETED: 'Pipeline passed',
  PIPELINE_FAILED: 'Pipeline gate failed',
  PIPELINE_RETRIED: 'Pipeline stage retried',
  DEPLOYMENT_REQUESTED: 'Deployment promoted',
  DEPLOYMENT_STARTED: 'Rollout started',
  DEPLOYMENT_COMPLETED: 'Rollout completed',
  DEPLOYMENT_STALLED: 'Rollout stalled',
  DEPLOYMENT_ROLLED_BACK: 'Deployment rolled back',
  POD_CREATED: 'Pod created',
  POD_READY: 'Pod became Ready',
  POD_TERMINATED: 'Pod terminated',
  CAPACITY_EXHAUSTED: 'Node capacity exhausted',
  READINESS_FAILED: 'Readiness probe failed',
  METRIC_THRESHOLD_EXCEEDED: 'Metric threshold exceeded',
  ALERT_RESOLVED: 'Alert auto-resolved',
  CHALLENGE_COMPLETED: 'Challenge completed',
}

function getSeverityForSharedEvent(event: SharedLabEvent): TimelineEvent['severity'] {
  switch (event.type) {
    case 'PIPELINE_FAILED':
    case 'DEPLOYMENT_STALLED':
    case 'CAPACITY_EXHAUSTED':
    case 'READINESS_FAILED':
      return 'critical'
    case 'POD_TERMINATED':
    case 'METRIC_THRESHOLD_EXCEEDED':
      return 'warning'
    case 'ALERT_RESOLVED':
    case 'CHALLENGE_COMPLETED':
    case 'DEPLOYMENT_COMPLETED':
    case 'DEPLOYMENT_ROLLED_BACK':
    case 'POD_READY':
      return 'resolved'
    default:
      return 'info'
  }
}

function getPhaseForSharedEvent(event: SharedLabEvent): TimelineEvent['phase'] {
  switch (event.type) {
    case 'PIPELINE_FAILED':
    case 'DEPLOYMENT_STALLED':
    case 'CAPACITY_EXHAUSTED':
    case 'READINESS_FAILED':
    case 'METRIC_THRESHOLD_EXCEEDED':
      return 'detection'
    case 'PIPELINE_RETRIED':
    case 'DEPLOYMENT_REQUESTED':
    case 'DEPLOYMENT_STARTED':
    case 'DEPLOYMENT_ROLLED_BACK':
      return 'action'
    case 'ALERT_RESOLVED':
    case 'DEPLOYMENT_COMPLETED':
    case 'POD_READY':
      return 'recovery'
    default:
      return 'info'
  }
}

function resolveToolId(source: SharedLabEvent['source']): LabToolId {
  return source === 'system' ? 'kubernetes' : source
}

export function sharedEventToTimelineEvent(event: SharedLabEvent): TimelineEvent {
  const tool = resolveToolId(event.source)
  const baseTitle = EVENT_TITLE_MAP[event.type] ?? event.type
  return {
    id: `tl-${event.id}`,
    simTime: Number.isFinite(event.simTime) ? Math.max(0, event.simTime) : 0,
    source: event.source,
    severity: getSeverityForSharedEvent(event),
    phase: getPhaseForSharedEvent(event),
    title: event.resource ? `${baseTitle} (${event.resource})` : baseTitle,
    explanation: event.description,
    tool,
    ...(event.correlationId ? { rootEventId: event.correlationId } : {}),
  }
}

function getDedupeSignature(ev: TimelineEvent): string {
  return `${ev.source}|${ev.severity}|${ev.phase}|${ev.title}|${ev.tool}`
}

export function normalizeTimelineEvents(
  events: readonly TimelineEvent[],
  dedupWindowTicks = TIMELINE_DEDUP_WINDOW_TICKS,
): TimelineEvent[] {
  const indexed = events
    .filter(
      (ev) =>
        ev &&
        typeof ev.id === 'string' &&
        ev.id.length > 0 &&
        typeof ev.simTime === 'number' &&
        Number.isFinite(ev.simTime),
    )
    .map((ev, order) => ({ ev, order }))

  indexed.sort((a, b) => {
    if (a.ev.simTime !== b.ev.simTime) return a.ev.simTime - b.ev.simTime
    return a.order - b.order
  })

  const seenById = new Set<string>()
  const lastSeenBySignature = new Map<string, TimelineEvent>()
  const deduped: TimelineEvent[] = []

  for (const { ev } of indexed) {
    if (seenById.has(ev.id)) continue
    seenById.add(ev.id)

    const sig = getDedupeSignature(ev)
    const prev = lastSeenBySignature.get(sig)
    if (prev && Math.abs(ev.simTime - prev.simTime) <= dedupWindowTicks) {
      continue
    }

    lastSeenBySignature.set(sig, ev)
    deduped.push(ev)
  }

  return deduped.slice(-MAX_TIMELINE_EVENTS)
}

export function appendTimelineEvent(
  existing: readonly TimelineEvent[],
  nextEvent: TimelineEvent,
  dedupWindowTicks = TIMELINE_DEDUP_WINDOW_TICKS,
): TimelineEvent[] {
  return normalizeTimelineEvents([...existing, nextEvent], dedupWindowTicks)
}

export function alertToTimelineEvents(alert: MonitoringAlert): TimelineEvent[] {
  const out: TimelineEvent[] = [
    {
      id: `tl-alert-detect-${alert.id}`,
      simTime: alert.firstSeenTick,
      source: 'monitoring',
      severity: alert.severity === 'critical' ? 'critical' : 'warning',
      phase: 'detection',
      title: `Alert firing: ${alert.condition} (${alert.resource})`,
      explanation: `${alert.explanation} Current: ${alert.currentValueLabel} (threshold ${alert.thresholdLabel}).`,
      tool: alert.targetTool,
      incidentId: alert.id,
    },
  ]

  if (alert.resolved && alert.resolvedAtTick !== undefined) {
    out.push({
      id: `tl-alert-resolve-${alert.id}`,
      simTime: alert.resolvedAtTick,
      source: 'monitoring',
      severity: 'resolved',
      phase: 'recovery',
      title: `Alert resolved: ${alert.condition} (${alert.resource})`,
      explanation: `Condition cleared and alert auto-resolved at simTime ${alert.resolvedAtTick}.`,
      tool: alert.targetTool,
      rootEventId: `tl-alert-detect-${alert.id}`,
      incidentId: alert.id,
    })
  }

  return out
}

export function buildTimelineFromSources({
  sharedEvents = [],
  alerts = [],
  existingHistory = [],
  dedupWindowTicks = TIMELINE_DEDUP_WINDOW_TICKS,
}: {
  sharedEvents?: readonly SharedLabEvent[]
  alerts?: readonly MonitoringAlert[]
  existingHistory?: readonly TimelineEvent[]
  dedupWindowTicks?: number
}): TimelineEvent[] {
  const convertedShared = sharedEvents.map(sharedEventToTimelineEvent)
  const convertedAlerts = alerts.flatMap(alertToTimelineEvents)
  return normalizeTimelineEvents(
    [...existingHistory, ...convertedShared, ...convertedAlerts],
    dedupWindowTicks,
  )
}

export function computeIncidentTtrSec(
  events: readonly TimelineEvent[],
  fallbackAlerts: readonly MonitoringAlert[] = [],
): number | null {
  const normalized = normalizeTimelineEvents(events, 0)
  const detections = normalized.filter(
    (ev) => ev.phase === 'detection' || ev.severity === 'critical' || ev.severity === 'warning',
  )
  const recoveries = normalized.filter(
    (ev) => ev.phase === 'recovery' || ev.severity === 'resolved',
  )

  if (detections.length > 0 && recoveries.length > 0) {
    const firstDetectTick = detections[0]!.simTime
    const matchingRecoveries = recoveries.filter((ev) => ev.simTime >= firstDetectTick)
    if (matchingRecoveries.length > 0) {
      const lastRecoveryTick = matchingRecoveries[matchingRecoveries.length - 1]!.simTime
      return Math.max(0, Math.round((lastRecoveryTick - firstDetectTick) * 2))
    }
  }

  const resolvedAlerts = fallbackAlerts.filter(
    (alert) => alert.resolved && typeof alert.resolvedAtTick === 'number',
  )
  if (resolvedAlerts.length > 0) {
    const firstSeen = Math.min(...resolvedAlerts.map((a) => a.firstSeenTick))
    const lastResolved = Math.max(
      ...resolvedAlerts.map((a) => a.resolvedAtTick ?? a.firstSeenTick),
    )
    if (lastResolved >= firstSeen) {
      return Math.max(0, Math.round((lastResolved - firstSeen) * 2))
    }
  }

  return null
}
