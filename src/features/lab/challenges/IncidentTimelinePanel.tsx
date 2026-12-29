import { useMemo, useState } from 'react'
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Database,
  Filter,
  Lightbulb,
  RotateCcw,
  ShieldAlert,
  Wrench,
} from 'lucide-react'
import type { LabView } from '../../../types/portfolio'
import { useCluster, useLabMeta, useMonitoring } from '../shared/SimulationProvider'
import type { DbConnectivityIncidentState, TimelineEvent } from '../shared/simulationTypes'

type TimelineSeverity = TimelineEvent['severity']

type IncidentId =
  | 'crashloop'
  | 'imagepull'
  | 'high-cpu'
  | 'readiness-probe'
  | 'db-connectivity'
  | 'failed-deploy'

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

const INCIDENT_SCENARIOS: readonly IncidentSpec[] = [
  {
    id: 'crashloop',
    title: 'CrashLoopBackOff',
    difficulty: 'Intermediate',
    estimatedMinutes: 5,
    goal: 'Correlate restart counts and previous logs, then restore sustained pod readiness.',
    evidence: ['Restart count > 0', 'Warning BackOff event', 'Previous container exit log'],
    hints: [
      'Inspect pod events and previous logs with `kubectl logs --previous` in Terminal.',
      'Inject/observe pod failure in Kubernetes Playground, then fix readiness/recovery and confirm Ready pods.',
    ],
    toolTarget: 'kubernetes',
    summary: 'Resolved CrashLoopBackOff by correcting failing container config and verifying Ready replicas.',
  },
  {
    id: 'imagepull',
    title: 'ImagePullBackOff',
    difficulty: 'Beginner',
    estimatedMinutes: 4,
    goal: 'Spot an invalid image tag pull event and roll out a verified image reference.',
    evidence: ['Failed to pull image event', 'ErrImagePull / ImagePullBackOff status'],
    hints: [
      'Check `kubectl describe pod` for the invalid image reference.',
      'Roll back or update to a valid version tag (`v2`) in Kubernetes Playground or Pipeline.',
    ],
    toolTarget: 'kubernetes',
    summary: 'Replaced invalid image reference with a verified image tag and confirmed healthy rollout.',
  },
  {
    id: 'high-cpu',
    title: 'High CPU saturation',
    difficulty: 'Intermediate',
    estimatedMinutes: 5,
    goal: 'Triage a simulated high-CPU alert using Monitoring + `kubectl top pods`, then stabilize load.',
    evidence: ['Monitoring CPU chart > 75%', 'high-cpu alert', 'Simulated `kubectl top pods` output'],
    hints: [
      'Trigger `Resource pressure` or `Traffic spike` in Monitoring Dashboard.',
      'Scale desired replicas up or return scenario to `normal` so per-pod CPU stabilizes.',
    ],
    toolTarget: 'monitoring',
    summary: 'Lowered per-pod CPU utilization by restoring balanced capacity and verifying alert resolution.',
  },
  {
    id: 'readiness-probe',
    title: 'Failed readiness probe',
    difficulty: 'Intermediate',
    estimatedMinutes: 5,
    goal: 'Confirm unhealthy pods leave Service endpoints and restore passing probes.',
    evidence: ['Readiness probe failed event', 'Endpoint list drops unready pod IP'],
    hints: [
      'Use Kubernetes Playground to inspect Service endpoints during failed readiness.',
      'Run the readiness recovery action and verify all desired replicas return Ready.',
    ],
    toolTarget: 'kubernetes',
    summary: 'Repaired readiness probe state so Service endpoints restored full traffic rotation.',
  },
  {
    id: 'db-connectivity',
    title: 'Database connectivity (VPC / SG)',
    difficulty: 'Intermediate',
    estimatedMinutes: 5,
    goal: 'Restore least-privilege App Tier → RDS MySQL TCP 3306 connectivity without opening public access.',
    evidence: ['App health timeout to RDS :3306', 'Stale SG source rule (`sg-stale-bastion`)'],
    hints: [
      'Avoid `0.0.0.0/0` (public internet) and `sg-web-tier` (wrong tier).',
      'Allow TCP port `3306` strictly from `sg-app-tier` while keeping isolated DB routing intact.',
    ],
    toolTarget: 'challenges',
    summary: 'Restored strictly least-privilege sg-app-tier → RDS MySQL TCP 3306 connectivity.',
  },
  {
    id: 'failed-deploy',
    title: 'Failed deployment rollout',
    difficulty: 'Advanced',
    estimatedMinutes: 6,
    goal: 'Inspect rollout revision history, detect unavailable replicas, and roll back cleanly.',
    evidence: ['Revision history in deployment', 'Unavailable replicas > 0', 'Stalled rollout status'],
    hints: [
      'Check `kubectl rollout history` and `kubectl rollout status` in Terminal.',
      'Trigger `Roll back` to the previous healthy revision and verify Ready === Desired.',
    ],
    toolTarget: 'pipeline',
    summary: 'Rolled back the stalled deployment revision and verified healthy Ready replica count.',
  },
]

export interface IncidentTimelinePanelProps {
  onOpenTool: (view: LabView) => void
}

export function IncidentTimelinePanel({ onOpenTool }: IncidentTimelinePanelProps) {
  const { metrics, state: cluster, dispatch: dispatchCluster } = useCluster()
  const { monitoring } = useMonitoring()
  const { timelineEvents, dbConnectivityIncident, updateDbConnectivityIncident } = useLabMeta()

  const [selectedId, setSelectedId] = useState<IncidentId>('db-connectivity')
  const [hintsShown, setHintsShown] = useState<Record<string, number>>({})
  const [severityFilter, setSeverityFilter] = useState<'all' | TimelineSeverity>('all')
  const [resetNotice, setResetNotice] = useState<string | null>(null)

  const activeIncident = useMemo(
    () => INCIDENT_SCENARIOS.find((i) => i.id === selectedId) ?? INCIDENT_SCENARIOS[0]!,
    [selectedId],
  )

  const getStatus = (id: IncidentId): 'healthy' | 'failing' => {
    switch (id) {
      case 'db-connectivity':
        return dbConnectivityIncident.appHealthStatus === 'connected' ? 'healthy' : 'failing'
      case 'high-cpu':
        return monitoring.alerts.some((a) => a.condition === 'high-cpu' && !a.resolved)
          ? 'failing'
          : 'healthy'
      case 'readiness-probe':
        return cluster.pods.some((p) => p.readinessFailed) ? 'failing' : 'healthy'
      case 'crashloop':
        return cluster.pods.some((p) => p.waitingReason === 'CrashLoopBackOff')
          ? 'failing'
          : 'healthy'
      case 'imagepull':
        return cluster.pods.some((p) => p.waitingReason === 'ImagePullBackOff')
          ? 'failing'
          : 'healthy'
      case 'failed-deploy':
        return cluster.rolloutStatus === 'stalled' || metrics.unavailable > 0 ? 'failing' : 'healthy'
    }
  }

  const filteredTimeline = useMemo(() => {
    const list =
      severityFilter === 'all'
        ? timelineEvents
        : timelineEvents.filter((ev) => ev.severity === severityFilter)
    return list.slice(0, 40)
  }, [timelineEvents, severityFilter])

  const shownHintCount = hintsShown[activeIncident.id] ?? 0
  const status = getStatus(activeIncident.id)

  const handleResetDbIncident = () => {
    updateDbConnectivityIncident({
      routePrivateToIsolated: true,
      sourceSg: 'sg-stale-bastion',
      allowedPort: null,
    })
    setResetNotice('Database connectivity scenario reset to timeout state.')
    window.setTimeout(() => setResetNotice(null), 2500)
  }

  return (
    <div className="space-y-5">
      {/* 6 Incident Response Scenarios */}
      <section
        aria-label="Incident response scenarios"
        className="rounded-lg border border-[var(--lab-border)] bg-[var(--lab-surface)] p-4 sm:p-5"
      >
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-[18px] font-bold tracking-[-0.015em] text-[var(--lab-text)]">
              Incident Response Scenarios (6)
            </h2>
            <p className="font-sans text-[13px] text-[var(--lab-text-secondary)]">
              Deterministic browser-local triage exercises reusing shared cluster, monitoring, and
              VPC security-group state. No live databases or host commands are executed.
            </p>
          </div>
        </div>

        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {INCIDENT_SCENARIOS.map((inc) => {
            const selected = inc.id === selectedId
            const incStatus = getStatus(inc.id)
            return (
              <button
                key={inc.id}
                type="button"
                onClick={() => setSelectedId(inc.id)}
                aria-pressed={selected}
                className={`flex flex-col items-start gap-1.5 rounded-lg border p-3 text-left transition-colors ${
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
                    className={`rounded-full px-2 py-0.5 font-mono text-[10px] font-semibold uppercase ${
                      incStatus === 'healthy'
                        ? 'bg-[color-mix(in_srgb,var(--lab-healthy)_16%,transparent)] text-[var(--lab-healthy)]'
                        : 'bg-[color-mix(in_srgb,var(--lab-error)_16%,transparent)] text-[var(--lab-error)]'
                    }`}
                  >
                    {incStatus === 'healthy' ? 'Ready' : 'Active'}
                  </span>
                </div>
                <div className="font-mono text-[11px] text-[var(--lab-text-muted)]">
                  {inc.difficulty} · ~{inc.estimatedMinutes} min
                </div>
              </button>
            )
          })}
        </div>

        {/* Active Incident Detail & Interactive Controls */}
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
              className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 font-mono text-[11px] font-semibold ${
                status === 'healthy'
                  ? 'border-[var(--lab-healthy)]/50 text-[var(--lab-healthy)]'
                  : 'border-[var(--lab-error)]/50 text-[var(--lab-error)]'
              }`}
            >
              {status === 'healthy' ? (
                <>
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Validated healthy
                </>
              ) : (
                <>
                  <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                  Needs remediation
                </>
              )}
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
                  <label className="space-y-1 text-[11.5px] font-mono text-[var(--lab-text-secondary)]">
                    <span>Source SG / CIDR</span>
                    <select
                      aria-label="Database ingress source security group"
                      value={dbConnectivityIncident.sourceSg ?? ''}
                      onChange={(e) =>
                        updateDbConnectivityIncident({
                          sourceSg: (e.target.value ||
                            null) as DbConnectivityIncidentState['sourceSg'],
                        })
                      }
                      className="min-h-[40px] w-full rounded border border-[var(--lab-border)] bg-[var(--lab-raised)] px-2 font-mono text-[12px] text-[var(--lab-text)]"
                    >
                      <option value="sg-stale-bastion">sg-stale-bastion (broken)</option>
                      <option value="0.0.0.0/0">0.0.0.0/0 (public - unsafe)</option>
                      <option value="sg-web-tier">sg-web-tier (wrong tier)</option>
                      <option value="sg-app-tier">sg-app-tier (App Tier)</option>
                    </select>
                  </label>
                  <label className="space-y-1 text-[11.5px] font-mono text-[var(--lab-text-secondary)]">
                    <span>TCP Port</span>
                    <select
                      aria-label="Database ingress port"
                      value={dbConnectivityIncident.allowedPort ?? ''}
                      onChange={(e) =>
                        updateDbConnectivityIncident({
                          allowedPort: e.target.value ? Number(e.target.value) : null,
                        })
                      }
                      className="min-h-[40px] w-full rounded border border-[var(--lab-border)] bg-[var(--lab-raised)] px-2 font-mono text-[12px] text-[var(--lab-text)]"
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
                    onClick={handleResetDbIncident}
                    className="inline-flex min-h-[34px] items-center gap-1 rounded border border-[var(--lab-border)] bg-[var(--lab-raised)] px-2.5 font-mono text-[11px] text-[var(--lab-text-secondary)]"
                  >
                    <RotateCcw className="h-3 w-3" aria-hidden="true" />
                    Reset scenario
                  </button>
                </div>
                {resetNotice ? (
                  <p role="status" className="font-mono text-[11px] text-[var(--lab-healthy)]">
                    {resetNotice}
                  </p>
                ) : null}
              </div>
            ) : (
              <div className="flex flex-col justify-between gap-3 rounded-md border border-[var(--lab-border)] bg-[var(--lab-surface)] p-3">
                <p className="font-sans text-[13px] text-[var(--lab-text-secondary)]">
                  Seed or open the linked tool to inspect diagnostic evidence and remediate the
                  live simulated state.
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  {activeIncident.id === 'crashloop' ? (
                    <>
                      <button
                        type="button"
                        onClick={() =>
                          dispatchCluster({ type: 'SEED_INCIDENT_POD', incident: 'crashloop' })
                        }
                        className="inline-flex min-h-[38px] items-center rounded-md border border-[var(--lab-warning)]/60 bg-[var(--lab-raised)] px-3 font-mono text-[11.5px] text-[var(--lab-warning)]"
                      >
                        Seed CrashLoopBackOff
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          dispatchCluster({
                            type: 'PATCH_POD_CONFIG',
                            envVars: { CONFIG_MODE: 'production' },
                          })
                        }
                        className="inline-flex min-h-[38px] items-center rounded-md border border-[var(--lab-healthy)]/60 bg-[var(--lab-raised)] px-3 font-mono text-[11.5px] text-[var(--lab-healthy)]"
                      >
                        Patch config
                      </button>
                    </>
                  ) : null}
                  {activeIncident.id === 'imagepull' ? (
                    <>
                      <button
                        type="button"
                        onClick={() =>
                          dispatchCluster({
                            type: 'SEED_INCIDENT_POD',
                            incident: 'imagepull',
                            imageTag: 'mayur/netflix-app:missing-tag',
                          })
                        }
                        className="inline-flex min-h-[38px] items-center rounded-md border border-[var(--lab-warning)]/60 bg-[var(--lab-raised)] px-3 font-mono text-[11.5px] text-[var(--lab-warning)]"
                      >
                        Seed ImagePullBackOff
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          dispatchCluster({
                            type: 'SET_DEPLOYMENT_IMAGE',
                            imageTag: 'mayur/netflix-app:v2',
                            version: 'v2',
                          })
                        }
                        className="inline-flex min-h-[38px] items-center rounded-md border border-[var(--lab-healthy)]/60 bg-[var(--lab-raised)] px-3 font-mono text-[11.5px] text-[var(--lab-healthy)]"
                      >
                        Set valid image v2
                      </button>
                    </>
                  ) : null}
                  <button
                    type="button"
                    onClick={() => onOpenTool(activeIncident.toolTarget)}
                    className="inline-flex min-h-[38px] w-fit items-center gap-1.5 rounded-md bg-[var(--lab-k8s-blue)] px-3.5 font-sans text-[13px] font-semibold text-[#080D16]"
                  >
                    <Wrench className="h-3.5 w-3.5" aria-hidden="true" />
                    Open {activeIncident.toolTarget}
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Progressive hints & summary */}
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
                className="inline-flex min-h-[36px] items-center gap-1 rounded border border-[var(--lab-border)] bg-[var(--lab-surface)] px-3 font-mono text-[11.5px] text-[var(--lab-warning)]"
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

          {status === 'healthy' ? (
            <p className="mt-2 font-mono text-[11.5px] text-[var(--lab-healthy)]">
              Post-incident summary: {activeIncident.summary}
            </p>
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

          <div className="inline-flex items-center gap-1.5">
            <Filter className="h-3.5 w-3.5 text-[var(--lab-text-muted)]" aria-hidden="true" />
            {(['all', 'info', 'warning', 'critical', 'resolved'] as const).map((sev) => (
              <button
                key={sev}
                type="button"
                onClick={() => setSeverityFilter(sev)}
                aria-pressed={severityFilter === sev}
                className={`min-h-[32px] rounded px-2 font-mono text-[11px] capitalize ${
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
            No timeline events match this filter yet. Run a pipeline, scale replicas, or update the
            DB security-group rule above to record simulated events.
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
                  className="shrink-0 rounded border border-[var(--lab-border)] bg-[var(--lab-canvas)] px-2.5 py-1 font-mono text-[11px] text-[var(--lab-k8s-blue)] hover:border-[var(--lab-k8s-blue)]"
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
