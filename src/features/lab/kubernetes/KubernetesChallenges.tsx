import { useEffect, useRef } from 'react'
import { CheckCircle2, Circle, RotateCcw } from 'lucide-react'
import type { ClusterMetrics, ClusterState } from '../shared/simulationTypes.ts'

export interface KubernetesChallengesProps {
  state: ClusterState
  metrics: ClusterMetrics
  completedChallenges: string[]
  onMarkComplete: (id: string) => void
  onResetChallenges: () => void
}

interface ChallengeSpec {
  id: string
  title: string
  hint: string
}

const CHALLENGES: ChallengeSpec[] = [
  {
    id: 'k8s-scale-6',
    title: 'Scale deployment from 3 to 6 replicas',
    hint: 'Set desired replicas to 6 and wait until all 6 pods reach Running (1/1).',
  },
  {
    id: 'k8s-delete-recover',
    title: 'Delete a pod and observe replacement',
    hint: 'Select any pod (or click its trash button), delete it, and watch ReplicaSet self-healing restore ready count.',
  },
  {
    id: 'k8s-rollout-v2',
    title: 'Complete a rolling update to v2',
    hint: 'Select v2 and click Start rollout to v2 until all replicas serve v2.',
  },
  {
    id: 'k8s-recover-stalled',
    title: 'Inspect and recover a stalled rollout',
    hint: 'Enable "Simulate failed rollout readiness", start a rollout until it stalls, then click Recover readiness.',
  },
  {
    id: 'k8s-rollback',
    title: 'Roll back to a working version',
    hint: 'After rolling out (or stalling), click Rollback to restore the previous revision.',
  },
]

export function KubernetesChallenges({
  state,
  metrics,
  completedChallenges,
  onMarkComplete,
  onResetChallenges,
}: KubernetesChallengesProps) {
  const sawStalledRef = useRef(false)

  useEffect(() => {
    if (
      state.desiredReplicas === 6 &&
      metrics.ready === 6 &&
      !completedChallenges.includes('k8s-scale-6')
    ) {
      onMarkComplete('k8s-scale-6')
    }

    const sawDelete = state.events.some((ev) => ev.reason === 'Deleted')
    if (
      sawDelete &&
      state.desiredReplicas > 0 &&
      metrics.ready === state.desiredReplicas &&
      !completedChallenges.includes('k8s-delete-recover')
    ) {
      onMarkComplete('k8s-delete-recover')
    }

    if (
      state.rolloutStatus === 'complete' &&
      state.activeVersion === 'v2' &&
      metrics.ready === state.desiredReplicas &&
      state.desiredReplicas > 0 &&
      !completedChallenges.includes('k8s-rollout-v2')
    ) {
      onMarkComplete('k8s-rollout-v2')
    }

    if (
      state.rolloutStatus === 'stalled' ||
      state.events.some((ev) => ev.reason === 'ProgressDeadlineExceeded')
    ) {
      sawStalledRef.current = true
    }
    const sawRecovered = state.events.some(
      (ev) => ev.reason === 'ReadinessRecovered' && ev.object.startsWith('deployment/'),
    )
    if (
      sawStalledRef.current &&
      sawRecovered &&
      state.rolloutStatus !== 'stalled' &&
      !completedChallenges.includes('k8s-recover-stalled')
    ) {
      onMarkComplete('k8s-recover-stalled')
    }

    const sawRollback = state.rolloutHistory.some((entry) =>
      entry.note.toLowerCase().includes('rollback'),
    )
    if (sawRollback && !completedChallenges.includes('k8s-rollback')) {
      onMarkComplete('k8s-rollback')
    }
  }, [state, metrics, completedChallenges, onMarkComplete])

  const doneCount = CHALLENGES.filter((c) => completedChallenges.includes(c.id)).length

  return (
    <section
      aria-label="Kubernetes guided challenges"
      className="border border-[var(--border-hairline)] bg-[var(--lab-surface)] p-3.5"
    >
      <div className="mb-2.5 flex items-center justify-between gap-2">
        <div>
          <h2 className="font-mono text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--lab-text)]">
            Guided Scenarios
          </h2>
          <p className="font-mono text-[10px] tabular-nums text-[var(--lab-text-secondary)]">
            {doneCount}/{CHALLENGES.length} completed · saved locally
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            sawStalledRef.current = false
            onResetChallenges()
          }}
          className="inline-flex min-h-[36px] items-center gap-1 border border-[var(--border-hairline)] px-2 font-mono text-[10px] text-[var(--lab-text-secondary)] hover:border-[var(--lab-vermilion)] hover:text-[var(--lab-text)]"
        >
          <RotateCcw className="h-3 w-3" aria-hidden="true" />
          <span>Reset</span>
        </button>
      </div>

      <ol className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-5">
        {CHALLENGES.map((challenge) => {
          const done = completedChallenges.includes(challenge.id)
          return (
            <li
              key={challenge.id}
              className="flex flex-col gap-1 border p-2.5"
              style={{
                backgroundColor: done ? 'var(--lab-raised)' : 'var(--lab-canvas)',
                borderColor: done ? 'var(--lab-healthy)' : 'var(--border-hairline)',
              }}
            >
              <div className="flex items-start gap-1.5">
                {done ? (
                  <CheckCircle2
                    className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--lab-healthy)]"
                    aria-hidden="true"
                  />
                ) : (
                  <Circle
                    className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--lab-text-secondary)]"
                    aria-hidden="true"
                  />
                )}
                <span className="font-sans text-[12px] font-semibold leading-snug text-[var(--lab-text)]">
                  {challenge.title}
                </span>
              </div>
              <p className="font-sans text-[11px] leading-snug text-[var(--lab-text-secondary)]">
                {challenge.hint}
              </p>
            </li>
          )
        })}
      </ol>
    </section>
  )
}
