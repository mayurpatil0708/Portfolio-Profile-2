import { useMemo, useState } from 'react'
import { Check, Copy, ExternalLink, HeartPulse, Trash2 } from 'lucide-react'
import type {
  ClusterMetrics,
  ClusterState,
  ResourceKind,
  SelectedResourceRef,
} from '../shared/simulationTypes.ts'
import {
  findPodByIdOrName,
  generateYaml,
  getPodLogs,
  getReadyServicePods,
} from './simulationEngine.ts'
import { YamlViewer } from './YamlViewer.tsx'

export interface ResourceInspectorProps {
  state: ClusterState
  metrics: ClusterMetrics
  selectedResource: SelectedResourceRef | null
  onSelectResource: (resource: SelectedResourceRef) => void
  onDeletePod: (podIdOrName: string) => void
  onTogglePodReadiness: (podIdOrName: string, failed: boolean) => void
  embedded?: boolean
}

type InspectorTab = 'overview' | 'yaml' | 'events'

const DOC_LINKS: Record<ResourceKind, { label: string; href: string }> = {
  Deployment: {
    label: 'Kubernetes Docs: Deployments',
    href: 'https://kubernetes.io/docs/concepts/workloads/controllers/deployment/',
  },
  ReplicaSet: {
    label: 'Kubernetes Docs: ReplicaSets',
    href: 'https://kubernetes.io/docs/concepts/workloads/controllers/replicaset/',
  },
  Pod: {
    label: 'Kubernetes Docs: Pods',
    href: 'https://kubernetes.io/docs/concepts/workloads/pods/',
  },
  Service: {
    label: 'Kubernetes Docs: Services',
    href: 'https://kubernetes.io/docs/concepts/services-networking/service/',
  },
  Node: {
    label: 'Kubernetes Docs: Nodes',
    href: 'https://kubernetes.io/docs/concepts/architecture/nodes/',
  },
}

export function ResourceInspector({
  state,
  metrics,
  selectedResource,
  onSelectResource,
  onDeletePod,
  onTogglePodReadiness,
  embedded = false,
}: ResourceInspectorProps) {
  const [tab, setTab] = useState<InspectorTab>('overview')
  const [copiedName, setCopiedName] = useState(false)

  const activeRef: SelectedResourceRef = selectedResource ?? {
    kind: 'Deployment',
    id: state.deploymentName,
  }

  const yaml = useMemo(() => generateYaml(state, activeRef), [state, activeRef])
  const readyPods = useMemo(() => getReadyServicePods(state), [state])

  const selectedPod = activeRef.kind === 'Pod' ? findPodByIdOrName(state, activeRef.id) : undefined
  const selectedNode =
    activeRef.kind === 'Node'
      ? state.nodes.find((n) => n.id === activeRef.id || n.name === activeRef.id)
      : undefined
  const selectedRs =
    activeRef.kind === 'ReplicaSet'
      ? state.replicaSets.find((r) => r.id === activeRef.id || r.name === activeRef.id)
      : undefined

  const resourceEvents = useMemo(() => {
    const matchKey =
      activeRef.kind === 'Pod' && selectedPod
        ? selectedPod.name
        : activeRef.kind === 'ReplicaSet' && selectedRs
          ? selectedRs.name
          : activeRef.kind === 'Node' && selectedNode
            ? selectedNode.name
            : activeRef.id
    return [...state.events]
      .filter((ev) =>
        activeRef.kind === 'Deployment'
          ? true
          : ev.object.includes(matchKey) || ev.message.includes(matchKey),
      )
      .reverse()
      .slice(0, 30)
  }, [state.events, activeRef, selectedPod, selectedRs, selectedNode])

  const docLink = DOC_LINKS[activeRef.kind]
  const displayName = selectedPod?.name ?? selectedRs?.name ?? activeRef.id
  const filename = `${activeRef.kind.toLowerCase()}-${displayName}.yaml`

  const podLogs = useMemo(() => {
    if (!selectedPod) return []
    return getPodLogs(state, selectedPod.id, { tail: 6 }) ?? []
  }, [state, selectedPod])

  const handleCopyName = async () => {
    try {
      await navigator.clipboard.writeText(displayName)
      setCopiedName(true)
      window.setTimeout(() => setCopiedName(false), 1400)
    } catch {
      setCopiedName(false)
    }
  }

  return (
    <aside
      aria-label="Kubernetes resource inspector"
      className={
        embedded
          ? 'flex min-w-0 flex-col bg-[var(--lab-surface)]'
          : 'flex min-w-0 flex-col border border-[var(--border-hairline)] bg-[var(--lab-surface)]'
      }
    >
      {/* Inspector Header */}
      <div className="flex items-start justify-between gap-2 border-b border-[var(--border-hairline)] px-3.5 py-2.5">
        <div className="min-w-0">
          <div className="font-mono text-[10px] uppercase tracking-[0.06em] text-[var(--lab-text-secondary)]">
            Inspector · {activeRef.kind}
          </div>
          <div className="mt-0.5 truncate font-mono text-[12.5px] font-semibold text-[var(--lab-text)]">
            {displayName}
          </div>
        </div>
        <button
          type="button"
          onClick={handleCopyName}
          aria-label={`Copy resource name ${displayName}`}
          title={`Copy ${displayName}`}
          className="inline-flex h-[32px] shrink-0 items-center gap-1 border border-[var(--border-hairline)] bg-[var(--lab-raised)] px-2 font-mono text-[10px] text-[var(--lab-text-secondary)] hover:border-[var(--lab-k8s-blue)] hover:text-[var(--lab-text)]"
        >
          {copiedName ? (
            <>
              <Check className="h-3 w-3 text-[var(--lab-healthy)]" aria-hidden="true" />
              <span>Copied</span>
            </>
          ) : (
            <>
              <Copy className="h-3 w-3" aria-hidden="true" />
              <span>Copy</span>
            </>
          )}
        </button>
      </div>

      {/* Tabs */}
      <div
        className="grid grid-cols-3 border-b border-[var(--border-hairline)]"
        role="tablist"
        aria-label="Inspector sections"
      >
        {(['overview', 'yaml', 'events'] as InspectorTab[]).map((t) => {
          const isActive = tab === t
          return (
            <button
              key={t}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setTab(t)}
              className="min-h-[44px] border-b-2 font-mono text-[11px] font-medium capitalize transition-colors"
              style={{
                borderBottomColor: isActive ? 'var(--lab-vermilion)' : 'transparent',
                color: isActive ? 'var(--lab-text)' : 'var(--lab-text-secondary)',
                backgroundColor: isActive ? 'var(--lab-raised)' : 'transparent',
              }}
            >
              {t === 'yaml' ? 'YAML' : t}
            </button>
          )
        })}
      </div>

      {/* Body */}
      <div className="flex flex-1 flex-col gap-3 p-3.5">
        {tab === 'overview' && (
          <>
            {activeRef.kind === 'Pod' && selectedPod && (
              <div className="flex flex-col gap-3">
                <dl className="grid grid-cols-2 gap-2 font-mono text-[11px]">
                  <div className="border border-[var(--border-hairline)] bg-[var(--lab-canvas)] p-2">
                    <dt className="text-[9.5px] uppercase text-[var(--lab-text-secondary)]">Phase</dt>
                    <dd className="mt-0.5 font-semibold text-[var(--lab-text)]">{selectedPod.phase}</dd>
                  </div>
                  <div className="border border-[var(--border-hairline)] bg-[var(--lab-canvas)] p-2">
                    <dt className="text-[9.5px] uppercase text-[var(--lab-text-secondary)]">Ready</dt>
                    <dd
                      className="mt-0.5 font-semibold"
                      style={{
                        color:
                          selectedPod.ready && selectedPod.phase === 'Running'
                            ? 'var(--lab-healthy)'
                            : 'var(--lab-warning)',
                      }}
                    >
                      {selectedPod.ready && selectedPod.phase === 'Running' ? 'True (1/1)' : 'False (0/1)'}
                    </dd>
                  </div>
                  <div className="border border-[var(--border-hairline)] bg-[var(--lab-canvas)] p-2">
                    <dt className="text-[9.5px] uppercase text-[var(--lab-text-secondary)]">Version</dt>
                    <dd className="mt-0.5 font-semibold text-[var(--lab-text)]">{selectedPod.version}</dd>
                  </div>
                  <div className="border border-[var(--border-hairline)] bg-[var(--lab-canvas)] p-2">
                    <dt className="text-[9.5px] uppercase text-[var(--lab-text-secondary)]">Node</dt>
                    <dd className="mt-0.5 font-semibold text-[var(--lab-text)]">
                      {selectedPod.nodeId ?? 'Pending'}
                    </dd>
                  </div>
                  <div className="border border-[var(--border-hairline)] bg-[var(--lab-canvas)] p-2">
                    <dt className="text-[9.5px] uppercase text-[var(--lab-text-secondary)]">Restarts</dt>
                    <dd className="mt-0.5 font-semibold tabular-nums text-[var(--lab-text)]">
                      {selectedPod.restarts}
                    </dd>
                  </div>
                  <div className="border border-[var(--border-hairline)] bg-[var(--lab-canvas)] p-2">
                    <dt className="text-[9.5px] uppercase text-[var(--lab-text-secondary)]">Age (ticks)</dt>
                    <dd className="mt-0.5 font-semibold tabular-nums text-[var(--lab-text)]">
                      {selectedPod.ageTicks}
                    </dd>
                  </div>
                </dl>

                <div className="flex flex-col gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      onTogglePodReadiness(selectedPod.id, !selectedPod.readinessFailed)
                    }
                    disabled={selectedPod.phase === 'Terminating'}
                    className="inline-flex min-h-[44px] items-center justify-center gap-1.5 border border-[var(--border-hairline)] bg-[var(--lab-raised)] px-3 font-mono text-[11px] text-[var(--lab-text)] transition-colors hover:border-[var(--lab-warning)] disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <HeartPulse className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>
                      {selectedPod.readinessFailed
                        ? 'Recover readiness probe'
                        : 'Fail readiness probe'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onDeletePod(selectedPod.id)}
                    disabled={selectedPod.phase === 'Terminating'}
                    className="inline-flex min-h-[44px] items-center justify-center gap-1.5 border border-[var(--lab-failure)] bg-[var(--lab-raised)] px-3 font-mono text-[11px] font-semibold text-[var(--lab-failure)] transition-colors hover:bg-[var(--lab-interactive)] disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>
                      {selectedPod.phase === 'Terminating'
                        ? 'Terminating…'
                        : 'Delete simulated pod'}
                    </span>
                  </button>
                </div>

                <p className="font-sans text-[11.5px] leading-relaxed text-[var(--lab-text-secondary)]">
                  Failing readiness keeps the pod Running with 0 restarts while removing it from{' '}
                  <code className="font-mono text-[var(--lab-text)]">{state.serviceName}</code>{' '}
                  endpoints. Deleting terminates the pod so the ReplicaSet creates a replacement.
                </p>

                {podLogs.length > 0 && (
                  <details className="border border-[var(--border-hairline)] bg-[var(--lab-canvas)]">
                    <summary className="cursor-pointer px-2.5 font-mono text-[10.5px] font-semibold text-[var(--lab-text)]">
                      Simulated Pod Logs ({podLogs.length} lines)
                    </summary>
                    <pre className="max-h-[140px] overflow-auto border-t border-[var(--border-hairline)] p-2 font-mono text-[10px] leading-relaxed text-[var(--lab-text-secondary)] whitespace-pre-wrap break-words">
                      {podLogs.join('\n')}
                    </pre>
                  </details>
                )}
              </div>
            )}

            {activeRef.kind === 'Service' && (
              <div className="flex flex-col gap-2.5">
                <p className="font-sans text-[12px] leading-relaxed text-[var(--lab-text-secondary)]">
                  Routes traffic only to pods matching <code className="font-mono text-[var(--lab-text)]">app={state.deploymentName}</code> that report{' '}
                  <strong className="text-[var(--lab-text)]">Running &amp; Ready</strong>.
                </p>
                <div className="border border-[var(--border-hairline)] bg-[var(--lab-canvas)] p-2.5">
                  <div className="mb-1.5 font-mono text-[10px] uppercase text-[var(--lab-text-secondary)]">
                    Active Endpoints ({readyPods.length})
                  </div>
                  {readyPods.length === 0 ? (
                    <div className="font-mono text-[11px] text-[var(--lab-failure)]">
                      No ready endpoints — service unavailable
                    </div>
                  ) : (
                    <ul className="space-y-1 font-mono text-[11px]">
                      {readyPods.map((pod) => (
                        <li key={pod.id}>
                          <button
                            type="button"
                            onClick={() => onSelectResource({ kind: 'Pod', id: pod.id })}
                            className="text-left text-[var(--lab-healthy)] underline decoration-[var(--border-hairline)] underline-offset-2 hover:text-[var(--lab-text)]"
                          >
                            {pod.name} ({pod.version} · {pod.nodeId})
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            )}

            {activeRef.kind === 'Node' && selectedNode && (
              <dl className="grid grid-cols-2 gap-2 font-mono text-[11px]">
                <div className="border border-[var(--border-hairline)] bg-[var(--lab-canvas)] p-2">
                  <dt className="text-[9.5px] uppercase text-[var(--lab-text-secondary)]">Status</dt>
                  <dd className="mt-0.5 font-semibold text-[var(--lab-healthy)]">
                    {selectedNode.ready ? 'Ready' : 'NotReady'}
                  </dd>
                </div>
                <div className="border border-[var(--border-hairline)] bg-[var(--lab-canvas)] p-2">
                  <dt className="text-[9.5px] uppercase text-[var(--lab-text-secondary)]">Zone</dt>
                  <dd className="mt-0.5 font-semibold text-[var(--lab-text)]">{selectedNode.zone}</dd>
                </div>
                <div className="border border-[var(--border-hairline)] bg-[var(--lab-canvas)] p-2">
                  <dt className="text-[9.5px] uppercase text-[var(--lab-text-secondary)]">Capacity</dt>
                  <dd className="mt-0.5 font-semibold tabular-nums text-[var(--lab-text)]">
                    {selectedNode.capacity} pods
                  </dd>
                </div>
                <div className="border border-[var(--border-hairline)] bg-[var(--lab-canvas)] p-2">
                  <dt className="text-[9.5px] uppercase text-[var(--lab-text-secondary)]">Allocated</dt>
                  <dd className="mt-0.5 font-semibold tabular-nums text-[var(--lab-text)]">
                    {state.pods.filter((p) => p.nodeId === selectedNode.id).length} pods
                  </dd>
                </div>
              </dl>
            )}

            {activeRef.kind === 'ReplicaSet' && selectedRs && (
              <dl className="grid grid-cols-2 gap-2 font-mono text-[11px]">
                <div className="border border-[var(--border-hairline)] bg-[var(--lab-canvas)] p-2">
                  <dt className="text-[9.5px] uppercase text-[var(--lab-text-secondary)]">Version</dt>
                  <dd className="mt-0.5 font-semibold text-[var(--lab-text)]">{selectedRs.version}</dd>
                </div>
                <div className="border border-[var(--border-hairline)] bg-[var(--lab-canvas)] p-2">
                  <dt className="text-[9.5px] uppercase text-[var(--lab-text-secondary)]">Desired</dt>
                  <dd className="mt-0.5 font-semibold tabular-nums text-[var(--lab-text)]">
                    {selectedRs.desiredReplicas}
                  </dd>
                </div>
                <div className="border border-[var(--border-hairline)] bg-[var(--lab-canvas)] p-2">
                  <dt className="text-[9.5px] uppercase text-[var(--lab-text-secondary)]">Active</dt>
                  <dd className="mt-0.5 font-semibold text-[var(--lab-text)]">
                    {selectedRs.isActive ? 'Yes' : 'Scaled/Old'}
                  </dd>
                </div>
                <div className="border border-[var(--border-hairline)] bg-[var(--lab-canvas)] p-2">
                  <dt className="text-[9.5px] uppercase text-[var(--lab-text-secondary)]">Created</dt>
                  <dd className="mt-0.5 font-semibold tabular-nums text-[var(--lab-text)]">
                    Tick #{selectedRs.createdAtTick}
                  </dd>
                </div>
              </dl>
            )}

            {activeRef.kind === 'Deployment' && (
              <div className="flex flex-col gap-3">
                <dl className="grid grid-cols-2 gap-2 font-mono text-[11px]">
                  <div className="border border-[var(--border-hairline)] bg-[var(--lab-canvas)] p-2">
                    <dt className="text-[9.5px] uppercase text-[var(--lab-text-secondary)]">Desired</dt>
                    <dd className="mt-0.5 font-semibold tabular-nums text-[var(--lab-text)]">
                      {metrics.desired}
                    </dd>
                  </div>
                  <div className="border border-[var(--border-hairline)] bg-[var(--lab-canvas)] p-2">
                    <dt className="text-[9.5px] uppercase text-[var(--lab-text-secondary)]">Ready</dt>
                    <dd className="mt-0.5 font-semibold tabular-nums text-[var(--lab-healthy)]">
                      {metrics.ready}
                    </dd>
                  </div>
                  <div className="border border-[var(--border-hairline)] bg-[var(--lab-canvas)] p-2">
                    <dt className="text-[9.5px] uppercase text-[var(--lab-text-secondary)]">Updated</dt>
                    <dd className="mt-0.5 font-semibold tabular-nums text-[var(--lab-text)]">
                      {metrics.updated}
                    </dd>
                  </div>
                  <div className="border border-[var(--border-hairline)] bg-[var(--lab-canvas)] p-2">
                    <dt className="text-[9.5px] uppercase text-[var(--lab-text-secondary)]">Unavail</dt>
                    <dd
                      className="mt-0.5 font-semibold tabular-nums"
                      style={{
                        color: metrics.unavailable > 0 ? 'var(--lab-warning)' : 'var(--lab-text)',
                      }}
                    >
                      {metrics.unavailable}
                    </dd>
                  </div>
                </dl>

                <div>
                  <div className="mb-1.5 font-mono text-[10px] uppercase tracking-[0.05em] text-[var(--lab-text-secondary)]">
                    Quick Inspect
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        onSelectResource({ kind: 'Service', id: state.serviceName })
                      }
                      className="min-h-[36px] border border-[var(--border-hairline)] bg-[var(--lab-raised)] px-2.5 font-mono text-[10.5px] text-[var(--lab-text)] hover:border-[var(--lab-healthy)]"
                    >
                      svc/{state.serviceName}
                    </button>
                    {state.replicaSets.map((rs) => (
                      <button
                        key={rs.id}
                        type="button"
                        onClick={() => onSelectResource({ kind: 'ReplicaSet', id: rs.id })}
                        className="min-h-[36px] border border-[var(--border-hairline)] bg-[var(--lab-raised)] px-2.5 font-mono text-[10.5px] text-[var(--lab-text)] hover:border-[var(--lab-k8s-blue)]"
                      >
                        {rs.name} ({rs.desiredReplicas})
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            <a
              href={docLink.href}
              target="_blank"
              rel="noreferrer"
              className="mt-auto inline-flex min-h-[36px] items-center gap-1.5 border-t border-[var(--border-hairline)] pt-2.5 font-mono text-[10.5px] text-[var(--lab-k8s-blue)] underline decoration-[var(--border-hairline)] underline-offset-4 hover:text-[var(--lab-text)]"
            >
              <span>{docLink.label}</span>
              <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
            </a>
          </>
        )}

        {tab === 'yaml' && (
          <YamlViewer
            yaml={yaml}
            filename={filename}
            changedFields={activeRef.kind === 'Deployment' ? state.lastChangedYamlFields : []}
          />
        )}

        {tab === 'events' && (
          <div className="max-h-[360px] space-y-1.5 overflow-y-auto font-mono text-[10.5px]">
            {resourceEvents.length === 0 ? (
              <p className="py-4 text-center text-[var(--lab-text-secondary)]">
                No events recorded for this resource yet.
              </p>
            ) : (
              resourceEvents.map((ev) => (
                <div
                  key={ev.id}
                  className="border-b border-[var(--border-hairline)] pb-1.5 last:border-b-0"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className="font-semibold"
                      style={{
                        color:
                          ev.type === 'Warning' ? 'var(--lab-warning)' : 'var(--lab-healthy)',
                      }}
                    >
                      {ev.reason}
                    </span>
                    <span className="tabular-nums text-[var(--lab-text-secondary)]">
                      {ev.timestamp}
                    </span>
                  </div>
                  <p className="mt-0.5 text-[var(--lab-text-secondary)]">{ev.message}</p>
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </aside>
  )
}
