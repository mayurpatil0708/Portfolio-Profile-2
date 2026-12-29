import { useEffect, useMemo, useState } from 'react'
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Database,
  Filter,
  Lightbulb,
  Play,
  RotateCcw,
  ShieldAlert,
  Wrench,
} from 'lucide-react'
import type { LabView } from '../../../types/portfolio'
import { useCluster, useLabMeta, useMonitoring } from '../shared/SimulationProvider'
import type { DbConnectivityIncidentState, TimelineEvent } from '../shared/simulationTypes'

type TimelineSeverity = TimelineEvent['severity']
type IncidentAttemptPhase = 'not-started' | 'active' | 'recovering' | 'resolved'

type IncidentId =
  | 'crashloop'
  | 'imagepull'
  | 'high-cpu'
  | 'readiness-probe'
  | 'db-connectivity'
  | 'failed-deploy'

interface IncidentAttemptState {
  phase: IncidentAttemptPhase
  observedFailure: boolean
  correctiveActionTaken: boolean
  startedAtTick: number | null
  resolvedAtTick: number | null
  recoveryNote?: string
}

interface IncidentSpec {
  id: IncidentId
  title: string
  difficulty: 'Beginner' | 'Intermediate' | 'Advanced'
  estimatedMinutes: number
  goal: string
  evidence: string[]
  hints: string[]
  toolTarget: LabView
  summary: string
}

const DEFAULT_ATTEMPT: IncidentAttemptState = {
  phase: 'not-started',
  observedFailure: false,
  correctiveActionTaken: false,
  startedAtTick: null,
  resolvedAtTick: null,
}

const INCIDENT_SCENARIOS: readonly IncidentSpec[] = [
  {
    id: 'crashloop',
    title: 'CrashLoopBackOff',
    difficulty: 'Intermediate',
    estimatedMinutes: 5,
    goal: 'Correlate restart counts and previous logs, then restore sustained pod readiness.',
    evidence: [
      'Restart count > 0',
      'Warning BackOff event',
      'Previous container log (`kubectl logs <pod> --previous`)',
    ],
    hints: [
      'Open Terminal and run `kubectl get pods`, then `kubectl logs <pod-name> --previous` to inspect the missing CONFIG_MODE error.',
      'Patch pod configuration with `CONFIG_MODE=production` and confirm all desired replicas stay Ready.',
    ],
    toolTarget: 'terminal',
    summary:
      'Resolved CrashLoopBackOff after observing container crash, patching CONFIG_MODE, and verifying sustained Ready replicas.',
  },
  {
    id: 'imagepull',
    title: 'ImagePullBackOff',
    difficulty: 'Beginner',
    estimatedMinutes: 4,
    goal: 'Spot an invalid image tag pull event and roll out a verified image reference.',
    evidence: ['Failed to pull image event', 'ErrImagePull / ImagePullBackOff status'],
    hints: [
      'Run `kubectl describe pod <pod-name>` in Terminal to verify the invalid image reference.',
      'Update deployment image to the verified `mayur/netflix-app:v2` reference and confirm Ready pods.',
    ],
    toolTarget: 'kubernetes',
    summary:
      'Replaced invalid image reference with `mayur/netflix-app:v2` and confirmed healthy pod readiness.',
  },
  {
    id: 'high-cpu',
    title: 'High CPU saturation',
    difficulty: 'Intermediate',
    estimatedMinutes: 5,
    goal: 'Triage a simulated high-CPU alert using Monitoring + `kubectl top pods`, then stabilize load.',
    evidence: [
      'Monitoring CPU chart > 75%',
      '`high-cpu` alert firing',
      'Simulated `kubectl top pods` output',
    ],
    hints: [
      'Open Terminal and run `kubectl top pods` to inspect simulated per-pod CPU utilization.',
      'Scale desired replicas up or normalize the load scenario so the `high-cpu` alert resolves.',
    ],
    toolTarget: 'monitoring',
    summary:
      'Lowered simulated CPU pressure by restoring balanced capacity and verifying `high-cpu` alert resolution.',
  },
  {
    id: 'readiness-probe',
    title: 'Failed readiness probe',
    difficulty: 'Intermediate',
    estimatedMinutes: 5,
    goal: 'Confirm unhealthy pods leave Service endpoints and restore passing probes.',
    evidence: ['Readiness probe failed event', 'Service endpoint list drops unready pod'],
    hints: [
      'Inspect `kubectl get endpoints` or Kubernetes Playground to confirm the unready pod was removed from traffic.',
      'Recover the failed readiness probe and verify `ready === desired`.',
    ],
    toolTarget: 'kubernetes',
    summary:
      'Repaired the failing readiness probe so Service endpoints restored full pod rotation.',
  },
  {
    id: 'db-connectivity',
    title: 'Database connectivity (VPC / SG)',
    difficulty: 'Intermediate',
    estimatedMinutes: 5,
    goal: 'Restore least-privilege App Tier → RDS MySQL TCP 3306 connectivity without opening public access.',
    evidence: ['App health timeout to RDS :3306', 'Stale SG source rule (`sg-stale-bastion`)'],
    hints: [
      'Reject `0.0.0.0/0` (public internet) and `sg-web-tier` (wrong tier).',
      'Allow TCP port `3306` strictly from `sg-app-tier` while keeping isolated DB routing intact.',
    ],
    toolTarget: 'challenges',
    summary:
      'Restored strictly least-privilege `sg-app-tier` → RDS MySQL TCP 3306 connectivity.',
  },
  {
    id: 'failed-deploy',
    title: 'Failed deployment rollout',
    difficulty: 'Advanced',
    estimatedMinutes: 6,
    goal: 'Inspect rollout revision history, detect unavailable replicas, and roll back cleanly.',
    evidence: ['Revision history (`kubectl rollout history`)', 'Unavailable replicas > 0', 'Stalled rollout status'],
    hints: [
      'Run `kubectl rollout status` and `kubectl rollout history` in Terminal to locate the failed revision.',
      'Trigger Roll back to restore the previous healthy revision and verify Ready === Desired.',
    ],
    toolTarget: 'pipeline',
    summary:
      'Rolled back the stalled deployment revision and verified sustained Ready replicas.',
  },
]

function createInitialAttempts(): Record<IncidentId, IncidentAttemptState> {
  return {
    crashloop: { ...DEFAULT_ATTEMPT },
    imagepull: { ...DEFAULT_ATTEMPT },
    'high-cpu': { ...DEFAULT_ATTEMPT },
    'readiness-probe': { ...DEFAULT_ATTEMPT },
    'db-connectivity': { ...DEFAULT_ATTEMPT },
    'failed-deploy': { ...DEFAULT_ATTEMPT },
  }
}

export interface IncidentTimelinePanelProps {
  onOpenTool: (view: LabView) => void
}

function getPhaseBadge(phase: IncidentAttemptPhase): {
  label: string
  className: string
} {
  switch (phase) {
    case 'resolved':
      return {
        label: 'Resolved',
        className:
          'border-[var(--lab-healthy)]/50 bg-[color-mix(in_srgb,var(--lab-healthy)_14%,transparent)] text-[var(--lab-healthy)]',
      }
    case 'recovering':
      return {
        label: 'Recovering',
        className:
          'border-[var(--lab-k8s-blue)]/50 bg-[color-mix(in_srgb,var(--lab-k8s-blue)_14%,transparent)] text-[var(--lab-k8s-blue)]',
      }
    case 'active':
      return {
        label: 'Active',
        className:
          'border-[var(--lab-error)]/50 bg-[color-mix(in_srgb,var(--lab-error)_14%,transparent)] text-[var(--lab-error)]',
      }
    default:
      return {
        label: 'Not started',
        className: 'border-[var(--lab-border)] bg-[var(--lab-surface)] text-[var(--lab-text-muted)]',
      }
  }
}

export function IncidentTimelinePanel({ onOpenTool }: IncidentTimelinePanelProps) {
  const { metrics, state: cluster, dispatch: dispatchCluster } = useCluster()
  const { monitoring, dispatchMonitoring } = useMonitoring()
  const { timelineEvents, dbConnectivityIncident, updateDbConnectivityIncident } = useLabMeta()

  const [selectedId, setSelectedId] = useState<IncidentId>('db-connectivity')
  const [attempts, setAttempts] = useState<Record<IncidentId, IncidentAttemptState>>(
    createInitialAttempts,
  )
  const [hintsShown, setHintsShown] = useState<Record<string, number>>({})
  const [severityFilter, setSeverityFilter] = useState<'all' | TimelineSeverity>('all')
  const [statusNotice, setStatusNotice] = useState<string | null>(null)

  const activeIncident = useMemo(
    () => INCIDENT_SCENARIOS.find((i) => i.id === selectedId) ?? INCIDENT_SCENARIOS[0]!,
    [selectedId],
  )

  const isConditionFailing = (id: IncidentId): boolean => {
    switch (id) {
      case 'db-connectivity':
        return dbConnectivityIncident.appHealthStatus !== 'connected'
      case 'high-cpu':
        return monitoring.alerts.some((a) => a.condition === 'high-cpu' && !a.resolved)
      case 'readiness-probe':
        return cluster.pods.some((p) => p.readinessFailed)
      case 'crashloop':
        return cluster.pods.some((p) => p.waitingReason === 'CrashLoopBackOff')
      case 'imagepull':
        return cluster.pods.some((p) => p.waitingReason === 'ImagePullBackOff')
      case 'failed-deploy':
        return cluster.rolloutStatus === 'stalled' || metrics.unavailable > 0
    }
  }

  const isConditionHealthy = (id: IncidentId): boolean => {
    switch (id) {
      case 'db-connectivity':
        return dbConnectivityIncident.appHealthStatus === 'connected'
      case 'high-cpu':
        return (
          !monitoring.alerts.some((a) => a.condition === 'high-cpu' && !a.resolved) &&
          metrics.desired > 0 &&
          metrics.ready === metrics.desired
        )
      case 'readiness-probe':
        return (
          !cluster.pods.some((p) => p.readinessFailed) &&
          metrics.desired > 0 &&
          metrics.ready === metrics.desired
        )
      case 'crashloop':
        return (
          !cluster.pods.some((p) => p.waitingReason === 'CrashLoopBackOff') &&
          metrics.desired > 0 &&
          metrics.ready === metrics.desired
        )
      case 'imagepull':
        return (
          !cluster.pods.some((p) => p.waitingReason === 'ImagePullBackOff') &&
          metrics.desired > 0 &&
          metrics.ready === metrics.desired
        )
      case 'failed-deploy':
        return (
          cluster.rolloutStatus !== 'stalled' &&
          metrics.unavailable === 0 &&
          metrics.desired > 0 &&
          metrics.ready === metrics.desired
        )
    }
  }

  // Reconcile per-attempt state strictly: ONLY transition to `resolved` when failure was
  // genuinely observed AND a relevant corrective action ran AND sustained health is verified.
  useEffect(() => {
    const ids: IncidentId[] = [
      'crashloop',
      'imagepull',
      'high-cpu',
      'readiness-probe',
      'db-connectivity',
      'failed-deploy',
    ]
    setAttempts((prev) => {
      let changed = false
      const next = { ...prev }
      for (const id of ids) {
        const cur = prev[id]
        const failing = isConditionFailing(id)
        const healthy = isConditionHealthy(id)

        if (failing && !cur.observedFailure && cur.phase === 'active') {
          next[id] = {
            ...cur,
            observedFailure: true,
            startedAtTick: cur.startedAtTick ?? cluster.tick,
          }
          changed = true
        } else if (failing && cur.phase === 'recovering') {
          next[id] = { ...cur, phase: 'active', observedFailure: true }
          changed = true
        } else if (
          cur.observedFailure &&
          cur.correctiveActionTaken &&
          !failing &&
          healthy &&
          cur.phase !== 'resolved'
        ) {
          next[id] = {
            ...cur,
            phase: 'resolved',
            resolvedAtTick: cluster.tick,
            recoveryNote: `Verified recovery after observed failure and remediation (sim tick ${cur.startedAtTick ?? cluster.tick} → ${cluster.tick}).`,
          }
          changed = true
        } else if (
          cur.observedFailure &&
          cur.correctiveActionTaken &&
          !failing &&
          !healthy &&
          cur.phase === 'active'
        ) {
          next[id] = { ...cur, phase: 'recovering' }
          changed = true
        }
      }
      return changed ? next : prev
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cluster.pods, cluster.rolloutStatus, cluster.tick, metrics.ready, metrics.desired, metrics.unavailable, monitoring.alerts, dbConnectivityIncident.appHealthStatus])

  // Advance simulated cluster ticks while an incident attempt is actively recovering
  // so restarted/rolled-back pods progress genuinely through Starting -> Running/Ready.
  const hasRecoveringAttempt = Object.values(attempts).some((a) => a.phase === 'recovering')
  useEffect(() => {
    if (!hasRecoveringAttempt) return
    const timer = window.setInterval(() => {
      dispatchCluster({ type: 'TICK' })
    }, 350)
    return () => window.clearInterval(timer)
  }, [hasRecoveringAttempt, dispatchCluster])

  const announce = (msg: string) => {
    setStatusNotice(msg)
    window.setTimeout(() => setStatusNotice(null), 3200)
  }

  const startIncidentAttempt = (id: IncidentId) => {
    setSelectedId(id)
    setAttempts((prev) => ({
      ...prev,
      [id]: {
        phase: 'active',
        observedFailure: true,
        correctiveActionTaken: false,
        startedAtTick: cluster.tick,
        resolvedAtTick: null,
      },
    }))

    switch (id) {
      case 'crashloop':
        dispatchCluster({ type: 'SEED_INCIDENT_POD', incident: 'crashloop' })
        announce('CrashLoopBackOff seeded. Run `kubectl logs <pod> --previous` in Terminal, then patch CONFIG_MODE.')
        break
      case 'imagepull':
        dispatchCluster({
          type: 'SEED_INCIDENT_POD',
          incident: 'imagepull',
          imageTag: 'mayur/netflix-app:missing-tag',
        })
        announce('ImagePullBackOff seeded with invalid image tag.')
        break
      case 'high-cpu':
        dispatchMonitoring({ type: 'SET_SCENARIO', scenario: 'resource-pressure' })
        dispatchMonitoring({
          type: 'TICK_MONITORING',
          clusterState: cluster,
          metrics,
          simTime: cluster.tick + 1,
        })
        announce('Resource pressure scenario triggered in Monitoring.')
        break
      case 'readiness-probe': {
        const target = cluster.pods.find((p) => p.ready) ?? cluster.pods[0]
        if (target) {
          dispatchCluster({
            type: 'FAIL_POD_READINESS',
            podIdOrName: target.id,
            failed: true,
          })
          announce(`Failed readiness probe on ${target.name}.`)
        }
        break
      }
      case 'db-connectivity':
        updateDbConnectivityIncident({
          routePrivateToIsolated: true,
          sourceSg: 'sg-stale-bastion',
          allowedPort: null,
        })
        announce('DB connectivity incident started (timeout on stale SG rule).')
        break
      case 'failed-deploy':
        dispatchCluster({
          type: 'START_ROLLOUT',
          version: 'v2',
          maxSurge: cluster.maxSurge,
          maxUnavailable: cluster.maxUnavailable,
          failReadiness: true,
        })
        dispatchCluster({ type: 'TICK' })
        dispatchCluster({ type: 'TICK' })
        announce('Started failing v2 deployment rollout.')
        break
    }
  }

  const markCorrectiveAction = (id: IncidentId) => {
    setAttempts((prev) => {
      const cur = prev[id]
      if (!cur.observedFailure) {
        return prev
      }
      return {
        ...prev,
        [id]: {
          ...cur,
          phase: 'recovering',
          correctiveActionTaken: true,
        },
      }
    })
  }

  const resetIncidentAttempt = (id: IncidentId) => {
    setAttempts((prev) => ({
      ...prev,
      [id]: { ...DEFAULT_ATTEMPT },
    }))
    if (id === 'db-connectivity') {
      updateDbConnectivityIncident({
        routePrivateToIsolated: true,
        sourceSg: 'sg-stale-bastion',
        allowedPort: null,
      })
    }
    announce(`${INCIDENT_SCENARIOS.find((s) => s.id === id)?.title ?? 'Incident'} attempt reset to Not started.`)
  }

  const activeAttempt = attempts[activeIncident.id]
  const activeBadge = getPhaseBadge(activeAttempt.phase)
  const shownHintCount = hintsShown[activeIncident.id] ?? 0
  const simDuration =
    activeAttempt.startedAtTick !== null && activeAttempt.resolvedAtTick !== null
      ? Math.max(1, activeAttempt.resolvedAtTick - activeAttempt.startedAtTick)
      : null

  const filteredTimeline = useMemo(() => {
    const list =
      severityFilter === 'all'
        ? timelineEvents
        : timelineEvents.filter((ev) => ev.severity === severityFilter)
    return list.slice(0, 40)
  }, [timelineEvents, severityFilter])

  return (
    <div className="space-y-5">
      <section
        aria-label="Incident response scenarios"
        className="rounded-lg border border-[var(--lab-border)] bg-[var(--lab-surface)] p-4 sm:p-5"
      >
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-[18px] font-bold tracking-[-0.015em] text-[var(--lab-text)]">
              Incident Response Scenarios ({INCIDENT_SCENARIOS.length})
            </h2>
            <p className="font-sans text-[13px] text-[var(--lab-text-secondary)]">
              Start an incident to observe the failure, apply the right remediation, and earn
              verified recovery. A healthy default cluster never grants success.
            </p>
          </div>
          <span className="font-mono text-[11.5px] tabular-nums text-[var(--lab-text-muted)]">
            {Object.values(attempts).filter((a) => a.phase === 'resolved').length}/
            {INCIDENT_SCENARIOS.length} resolved this session
          </span>
        </div>

        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {INCIDENT_SCENARIOS.map((inc) => {
            const selected = inc.id === selectedId
            const badge = getPhaseBadge(attempts[inc.id].phase)
            return (
              <button
                key={inc.id}
                type="button"
                onClick={() => setSelectedId(inc.id)}
                aria-pressed={selected}
                data-incident-phase={attempts[inc.id].phase}
                className={`flex min-h-[72px] flex-col items-start gap-1.5 rounded-lg border p-3 text-left transition-colors ${
                  selected
                    ? 'border-[var(--lab-k8s-blue)] bg-[var(--lab-raised)]'
                    : 'border-[var(--lab-border)] bg-[var(--lab-canvas)] hover:border-[var(--lab-text-muted)]'
                }`}
              >
                <div className="flex w-full items-center justify-between gap-2">
                  <span className="font-sans text-[13.5px] font-semibold text-[var(--lab-text)]">
                    {inc.title}
                  </span>
                  <span
                    className={`rounded-full border px-2 py-0.5 font-mono text-[10.5px] font-semibold ${badge.className}`}
                  >
                    {badge.label}
                  </span>
                </div>
                <div className="font-mono text-[11.5px] text-[var(--lab-text-muted)]">
                  {inc.difficulty} · ~{inc.estimatedMinutes} min
                </div>
              </button>
            )
          })}
        </div>

        {/* Active Incident Detail */}
        <div className="mt-4 rounded-lg border border-[var(--lab-border)] bg-[var(--lab-canvas)] p-4">
          <div className="flex flex-wrap items-start justify-between gap-2 border-b border-[var(--lab-border)] pb-3">
            <div>
              <h3 className="font-display text-[17px] font-semibold text-[var(--lab-text)]">
                {activeIncident.title}
              </h3>
              <p className="mt-1 font-sans text-[13px] text-[var(--lab-text-secondary)]">
                {activeIncident.goal}
              </p>
            </div>
            <span
              data-testid="active-incident-phase"
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-mono text-[11.5px] font-semibold ${activeBadge.className}`}
            >
              {activeAttempt.phase === 'resolved' ? (
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
              ) : activeAttempt.phase === 'active' ? (
                <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
              ) : null}
              {activeBadge.label}
            </span>
          </div>

          <div className="mt-3 grid gap-4 md:grid-cols-2">
            <div>
              <div className="font-mono text-[11px] uppercase tracking-[0.05em] text-[var(--lab-text-muted)]">
                Diagnostic evidence
              </div>
              <ul className="mt-1.5 space-y-1 font-mono text-[12px] text-[var(--lab-text-secondary)]">
                {activeIncident.evidence.map((ev) => (
                  <li key={ev}>• {ev}</li>
                ))}
              </ul>
            </div>

            {activeIncident.id === 'db-connectivity' ? (
              <div className="space-y-3 rounded-md border border-[var(--lab-border)] bg-[var(--lab-surface)] p-3">
                <div className="flex items-center gap-2 font-mono text-[11.5px] font-semibold text-[var(--lab-k8s-blue)]">
                  <Database className="h-4 w-4" aria-hidden="true" />
                  <span>RDS MySQL Security Group Rule (simulated)</span>
                </div>
                <div className="grid gap-2 sm:grid-cols-2">
                  <label className="space-y-1 font-mono text-[11.5px] text-[var(--lab-text-secondary)]">
                    <span>Source SG / CIDR</span>
                    <select
                      aria-label="Database ingress source security group"
                      value={dbConnectivityIncident.sourceSg ?? ''}
                      onChange={(e) => {
                        const val = (e.target.value || null) as DbConnectivityIncidentState['sourceSg']
                        if (attempts['db-connectivity'].phase === 'not-started') {
                          setAttempts((prev) => ({
                            ...prev,
                            'db-connectivity': {
                              phase: 'active',
                              observedFailure: true,
                              correctiveActionTaken: val === 'sg-app-tier',
                              startedAtTick: cluster.tick,
                              resolvedAtTick: null,
                            },
                          }))
                        } else if (val === 'sg-app-tier') {
                          markCorrectiveAction('db-connectivity')
                        }
                        updateDbConnectivityIncident({ sourceSg: val })
                      }}
                      className="min-h-[44px] w-full rounded border border-[var(--lab-border)] bg-[var(--lab-raised)] px-2 font-mono text-[12px] text-[var(--lab-text)]"
                    >
                      <option value="sg-stale-bastion">sg-stale-bastion (broken)</option>
                      <option value="0.0.0.0/0">0.0.0.0/0 (public - unsafe)</option>
                      <option value="sg-web-tier">sg-web-tier (wrong tier)</option>
                      <option value="sg-app-tier">sg-app-tier (App Tier)</option>
                    </select>
                  </label>
                  <label className="space-y-1 font-mono text-[11.5px] text-[var(--lab-text-secondary)]">
                    <span>TCP Port</span>
                    <select
                      aria-label="Database ingress port"
                      value={dbConnectivityIncident.allowedPort ?? ''}
                      onChange={(e) => {
                        const port = e.target.value ? Number(e.target.value) : null
                        if (port === 3306 && attempts['db-connectivity'].observedFailure) {
                          markCorrectiveAction('db-connectivity')
                        }
                        updateDbConnectivityIncident({ allowedPort: port })
                      }}
                      className="min-h-[44px] w-full rounded border border-[var(--lab-border)] bg-[var(--lab-raised)] px-2 font-mono text-[12px] text-[var(--lab-text)]"
                    >
                      <option value="">None</option>
                      <option value="80">80 (HTTP)</option>
                      <option value="5432">5432 (Postgres)</option>
                      <option value="3306">3306 (MySQL)</option>
                    </select>
                  </label>
                </div>
                {dbConnectivityIncident.lastRejectedRule ? (
                  <p className="flex items-start gap-1.5 font-mono text-[11.5px] text-[var(--lab-error)]">
                    <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>{dbConnectivityIncident.lastRejectedRule}</span>
                  </p>
                ) : null}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span
                    className={`font-mono text-[12px] font-semibold ${
                      dbConnectivityIncident.appHealthStatus === 'connected'
                        ? 'text-[var(--lab-healthy)]'
                        : 'text-[var(--lab-warning)]'
                    }`}
                  >
                    App → DB status: {dbConnectivityIncident.appHealthStatus}
                  </span>
                  <button
                    type="button"
                    onClick={() => resetIncidentAttempt('db-connectivity')}
                    className="inline-flex min-h-[38px] items-center gap-1 rounded border border-[var(--lab-border)] bg-[var(--lab-raised)] px-2.5 font-mono text-[11.5px] text-[var(--lab-text-secondary)]"
                  >
                    <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                    Reset scenario
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex flex-col justify-between gap-3 rounded-md border border-[var(--lab-border)] bg-[var(--lab-surface)] p-3">
                <p className="font-sans text-[13px] text-[var(--lab-text-secondary)]">
                  Step 1: Start the incident to inject the real simulated failure. Step 2: Apply
                  the fix or diagnose in the linked tool.
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => startIncidentAttempt(activeIncident.id)}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-md border border-[var(--lab-warning)]/60 bg-[var(--lab-raised)] px-3 font-mono text-[11.5px] text-[var(--lab-warning)]"
                  >
                    <Play className="h-3.5 w-3.5" aria-hidden="true" />
                    Start incident
                  </button>

                  {activeIncident.id === 'crashloop' && activeAttempt.observedFailure ? (
                    <button
                      type="button"
                      onClick={() => {
                        markCorrectiveAction('crashloop')
                        dispatchCluster({
                          type: 'PATCH_POD_CONFIG',
                          envVars: { CONFIG_MODE: 'production' },
                        })
                      }}
                      className="inline-flex min-h-[40px] items-center rounded-md border border-[var(--lab-healthy)]/60 bg-[var(--lab-raised)] px-3 font-mono text-[11.5px] text-[var(--lab-healthy)]"
                    >
                      Patch config
                    </button>
                  ) : null}

                  {activeIncident.id === 'imagepull' && activeAttempt.observedFailure ? (
                    <button
                      type="button"
                      onClick={() => {
                        markCorrectiveAction('imagepull')
                        dispatchCluster({
                          type: 'SET_DEPLOYMENT_IMAGE',
                          imageTag: 'mayur/netflix-app:v2',
                          version: 'v2',
                        })
                      }}
                      className="inline-flex min-h-[40px] items-center rounded-md border border-[var(--lab-healthy)]/60 bg-[var(--lab-raised)] px-3 font-mono text-[11.5px] text-[var(--lab-healthy)]"
                    >
                      Set valid image v2
                    </button>
                  ) : null}

                  {activeIncident.id === 'high-cpu' && activeAttempt.observedFailure ? (
                    <button
                      type="button"
                      onClick={() => {
                        markCorrectiveAction('high-cpu')
                        dispatchMonitoring({ type: 'SET_SCENARIO', scenario: 'normal' })
                        dispatchMonitoring({
                          type: 'TICK_MONITORING',
                          clusterState: cluster,
                          metrics,
                          simTime: cluster.tick + 2,
                        })
                      }}
                      className="inline-flex min-h-[40px] items-center rounded-md border border-[var(--lab-healthy)]/60 bg-[var(--lab-raised)] px-3 font-mono text-[11.5px] text-[var(--lab-healthy)]"
                    >
                      Stabilize load
                    </button>
                  ) : null}

                  {activeIncident.id === 'readiness-probe' && activeAttempt.observedFailure ? (
                    <button
                      type="button"
                      onClick={() => {
                        markCorrectiveAction('readiness-probe')
                        for (const p of cluster.pods) {
                          if (p.readinessFailed) {
                            dispatchCluster({
                              type: 'FAIL_POD_READINESS',
                              podIdOrName: p.id,
                              failed: false,
                            })
                          }
                        }
                      }}
                      className="inline-flex min-h-[40px] items-center rounded-md border border-[var(--lab-healthy)]/60 bg-[var(--lab-raised)] px-3 font-mono text-[11.5px] text-[var(--lab-healthy)]"
                    >
                      Repair readiness probe
                    </button>
                  ) : null}

                  {activeIncident.id === 'failed-deploy' && activeAttempt.observedFailure ? (
                    <button
                      type="button"
                      onClick={() => {
                        markCorrectiveAction('failed-deploy')
                        dispatchCluster({ type: 'ROLLBACK' })
                      }}
                      className="inline-flex min-h-[40px] items-center rounded-md border border-[var(--lab-healthy)]/60 bg-[var(--lab-raised)] px-3 font-mono text-[11.5px] text-[var(--lab-healthy)]"
                    >
                      Roll back revision
                    </button>
                  ) : null}

                  <button
                    type="button"
                    onClick={() => onOpenTool(activeIncident.toolTarget)}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-md bg-[var(--lab-k8s-blue)] px-3.5 font-sans text-[13px] font-semibold text-[#080D16]"
                  >
                    <Wrench className="h-3.5 w-3.5" aria-hidden="true" />
                    Open {activeIncident.toolTarget}
                  </button>

                  {activeAttempt.phase !== 'not-started' ? (
                    <button
                      type="button"
                      onClick={() => resetIncidentAttempt(activeIncident.id)}
                      className="inline-flex min-h-[40px] items-center gap-1 rounded border border-[var(--lab-border)] bg-[var(--lab-surface)] px-2.5 font-mono text-[11.5px] text-[var(--lab-text-secondary)]"
                    >
                      <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                      Reset
                    </button>
                  ) : null}
                </div>
              </div>
            )}
          </div>

          {statusNotice ? (
            <p role="status" className="mt-3 font-mono text-[11.5px] text-[var(--lab-k8s-blue)]">
              {statusNotice}
            </p>
          ) : null}

          <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-[var(--lab-border)] pt-3">
            {shownHintCount < activeIncident.hints.length ? (
              <button
                type="button"
                onClick={() =>
                  setHintsShown((prev) => ({
                    ...prev,
                    [activeIncident.id]: (prev[activeIncident.id] ?? 0) + 1,
                  }))
                }
                className="inline-flex min-h-[38px] items-center gap-1 rounded border border-[var(--lab-border)] bg-[var(--lab-surface)] px-3 font-mono text-[11.5px] text-[var(--lab-warning)]"
              >
                <Lightbulb className="h-3.5 w-3.5" aria-hidden="true" />
                Show hint ({shownHintCount}/{activeIncident.hints.length})
              </button>
            ) : null}
            {shownHintCount > 0 ? (
              <span className="font-sans text-[12.5px] text-[var(--lab-text-secondary)]">
                {activeIncident.hints[shownHintCount - 1]}
              </span>
            ) : null}
          </div>

          {/* Post-incident summary is ONLY shown after observed failure + remediation + sustained recovery */}
          {activeAttempt.phase === 'resolved' &&
          activeAttempt.observedFailure &&
          activeAttempt.correctiveActionTaken ? (
            <div className="mt-3 rounded border border-[var(--lab-healthy)]/40 bg-[color-mix(in_srgb,var(--lab-healthy)_10%,transparent)] px-3 py-2 font-mono text-[12px] text-[var(--lab-healthy)]">
              Post-incident summary: {activeIncident.summary}
              {simDuration !== null ? ` · Simulated recovery: ${simDuration} tick(s).` : ''}
            </div>
          ) : null}
        </div>
      </section>

      {/* Shared Activity Timeline */}
      <section
        aria-label="Shared lab activity timeline"
        className="rounded-lg border border-[var(--lab-border)] bg-[var(--lab-surface)] p-4 sm:p-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--lab-border)] pb-3">
          <div className="flex items-center gap-2">
            <Activity className="h-4 w-4 text-[var(--lab-k8s-blue)]" aria-hidden="true" />
            <h2 className="font-display text-[17px] font-bold text-[var(--lab-text)]">
              Shared Activity Timeline
            </h2>
            <span className="rounded-full border border-[var(--lab-border)] bg-[var(--lab-raised)] px-2 py-0.5 font-mono text-[10.5px] tabular-nums text-[var(--lab-text-muted)]">
              {filteredTimeline.length}
            </span>
          </div>

          <div className="inline-flex flex-wrap items-center gap-1.5">
            <Filter className="h-3.5 w-3.5 text-[var(--lab-text-muted)]" aria-hidden="true" />
            {(['all', 'info', 'warning', 'critical', 'resolved'] as const).map((sev) => (
              <button
                key={sev}
                type="button"
                onClick={() => setSeverityFilter(sev)}
                aria-pressed={severityFilter === sev}
                className={`min-h-[34px] rounded px-2.5 font-mono text-[11px] capitalize ${
                  severityFilter === sev
                    ? 'bg-[var(--lab-k8s-blue)] font-semibold text-[#080D16]'
                    : 'border border-[var(--lab-border)] bg-[var(--lab-canvas)] text-[var(--lab-text-secondary)]'
                }`}
              >
                {sev}
              </button>
            ))}
          </div>
        </div>

        {filteredTimeline.length === 0 ? (
          <p className="py-6 text-center font-sans text-[13px] text-[var(--lab-text-muted)]">
            No timeline events match this filter yet. Start an incident above or run a pipeline to
            record simulated events.
          </p>
        ) : (
          <ol className="mt-3 max-h-72 divide-y divide-[var(--lab-border)] overflow-y-auto">
            {filteredTimeline.map((ev) => (
              <li
                key={ev.id}
                className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-[12.5px]"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2 font-mono text-[11px]">
                    <span className="tabular-nums text-[var(--lab-text-muted)]">
                      t+{ev.simTime}s
                    </span>
                    <span
                      className={`rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase ${
                        ev.severity === 'resolved'
                          ? 'bg-[color-mix(in_srgb,var(--lab-healthy)_15%,transparent)] text-[var(--lab-healthy)]'
                          : ev.severity === 'critical'
                            ? 'bg-[color-mix(in_srgb,var(--lab-error)_15%,transparent)] text-[var(--lab-error)]'
                            : ev.severity === 'warning'
                              ? 'bg-[color-mix(in_srgb,var(--lab-warning)_15%,transparent)] text-[var(--lab-warning)]'
                              : 'bg-[var(--lab-raised)] text-[var(--lab-k8s-blue)]'
                      }`}
                    >
                      {ev.severity}
                    </span>
                    <span className="text-[var(--lab-text-secondary)]">{ev.source}</span>
                  </div>
                  <p className="mt-0.5 font-sans text-[13px] font-medium text-[var(--lab-text)]">
                    {ev.title}
                  </p>
                  <p className="font-sans text-[12px] text-[var(--lab-text-secondary)]">
                    {ev.explanation}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onOpenTool(ev.tool)}
                  className="min-h-[36px] shrink-0 rounded border border-[var(--lab-border)] bg-[var(--lab-canvas)] px-2.5 py-1 font-mono text-[11px] text-[var(--lab-k8s-blue)] hover:border-[var(--lab-k8s-blue)]"
                >
                  Inspect →
                </button>
              </li>
            ))}
          </ol>
        )}
      </section>
    </div>
  )
}
