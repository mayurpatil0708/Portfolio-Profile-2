import { useState } from 'react'
import { CheckCircle2, ChevronDown, ChevronUp, Circle, Lightbulb, RotateCcw, SkipForward } from 'lucide-react'
import type { ExecutionSummary } from './commandRegistry'

export interface TerminalChallenge {
  id: string
  step: number
  title: string
  prompt: string
  hint: string
  example: string
  check: (summary: ExecutionSummary) => boolean
}

export const TERMINAL_CHALLENGES: TerminalChallenge[] = [
  {
    id: 'term-pwd',
    step: 1,
    title: 'Locate yourself',
    prompt: 'Print your current working directory inside the virtual filesystem.',
    hint: 'Use the classic Linux command that prints working directory.',
    example: 'pwd',
    check: (s) => s.exitCode === 0 && s.segments.some((seg) => seg.command === 'pwd'),
  },
  {
    id: 'term-projects',
    step: 2,
    title: 'Discover projects',
    prompt: 'Inspect the projects directory to find the two public architectures.',
    hint: 'List or enter `projects` (`ls projects` or `cd projects`).',
    example: 'ls projects',
    check: (s) =>
      s.exitCode === 0 &&
      s.segments.some(
        (seg) =>
          (seg.command === 'ls' || seg.command === 'cd' || seg.command === 'tree') &&
          seg.positionals.some((p) => p.includes('projects')),
      ),
  },
  {
    id: 'term-skills',
    step: 3,
    title: 'Read skills manifest',
    prompt: 'Print the verified skills YAML manifest.',
    hint: 'Read `skills.yaml` using `cat` or run the `skills` shortcut.',
    example: 'cat skills.yaml',
    check: (s) =>
      s.exitCode === 0 &&
      s.segments.some(
        (seg) =>
          seg.command === 'skills' ||
          (seg.command === 'cat' && seg.positionals.some((p) => p.endsWith('skills.yaml'))),
      ),
  },
  {
    id: 'term-grep-aws',
    step: 4,
    title: 'Filter AWS skills',
    prompt: 'Use `grep` (directly or via pipe `|`) to filter AWS entries.',
    hint: 'Combine `cat skills.yaml` with `| grep AWS` or run `grep AWS skills.yaml`.',
    example: 'cat skills.yaml | grep AWS',
    check: (s) =>
      s.exitCode === 0 &&
      s.segments.some(
        (seg) =>
          seg.command === 'grep' &&
          seg.positionals.some((p) => p.toLowerCase().includes('aws')),
      ),
  },
  {
    id: 'term-kubectl-get',
    step: 5,
    title: 'Inspect cluster state',
    prompt: 'Query pods, nodes, services, or deployments in the simulated cluster.',
    hint: 'Try `kubectl get pods` or `kubectl get nodes`.',
    example: 'kubectl get pods',
    check: (s) =>
      s.exitCode === 0 &&
      s.segments.some(
        (seg) =>
          seg.command === 'kubectl' && seg.positionals[0]?.toLowerCase() === 'get',
      ),
  },
  {
    id: 'term-scale',
    step: 6,
    title: 'Scale deployment',
    prompt: 'Scale `deployment web-app` using `kubectl scale` (e.g., to 6 replicas).',
    hint: 'Pass `--replicas=6` to `kubectl scale deployment web-app`.',
    example: 'kubectl scale deployment web-app --replicas=6',
    check: (s) =>
      s.exitCode === 0 &&
      s.segments.some(
        (seg) =>
          seg.command === 'kubectl' && seg.positionals[0]?.toLowerCase() === 'scale',
      ),
  },
  {
    id: 'term-rollout-status',
    step: 7,
    title: 'Check rollout status',
    prompt: 'Verify the rollout status of `deployment/web-app`.',
    hint: 'Run `kubectl rollout status deployment/web-app`.',
    example: 'kubectl rollout status deployment/web-app',
    check: (s) =>
      s.exitCode === 0 &&
      s.segments.some(
        (seg) =>
          seg.command === 'kubectl' &&
          seg.positionals[0]?.toLowerCase() === 'rollout' &&
          seg.positionals[1]?.toLowerCase() === 'status',
      ),
  },
  {
    id: 'term-delete-pod',
    step: 8,
    title: 'Delete pod & watch recovery',
    prompt: 'Delete one simulated pod and observe the controller schedule a replacement.',
    hint: 'Copy a pod name from `kubectl get pods`, then run `kubectl delete pod <name>`.',
    example: 'kubectl get pods',
    check: (s) =>
      s.exitCode === 0 &&
      s.segments.some(
        (seg) =>
          seg.command === 'kubectl' && seg.positionals[0]?.toLowerCase() === 'delete',
      ),
  },
]

export function evaluateCompletedChallenges(
  summary: ExecutionSummary,
  currentCompleted: string[],
): string[] {
  if (summary.empty) return currentCompleted
  const next = new Set(currentCompleted)
  let changed = false
  for (const ch of TERMINAL_CHALLENGES) {
    if (!next.has(ch.id) && ch.check(summary)) {
      next.add(ch.id)
      changed = true
    }
  }
  return changed ? Array.from(next) : currentCompleted
}

export interface TerminalChallengesProps {
  completedIds: string[]
  onSkipChallenge: (id: string) => void
  onRestartChallenges: () => void
  onInsertExample: (example: string) => void
}

export function TerminalChallenges({
  completedIds,
  onSkipChallenge,
  onRestartChallenges,
  onInsertExample,
}: TerminalChallengesProps) {
  const [expanded, setExpanded] = useState(false)
  const [showHintId, setShowHintId] = useState<string | null>(null)

  const completedSet = new Set(completedIds)
  const completedCount = TERMINAL_CHALLENGES.filter((c) => completedSet.has(c.id)).length
  const nextChallenge =
    TERMINAL_CHALLENGES.find((c) => !completedSet.has(c.id)) ?? null
  const allDone = completedCount === TERMINAL_CHALLENGES.length

  return (
    <section
      aria-label="Guided terminal exercises"
      className="border-t border-[var(--border-hairline)] bg-[var(--lab-surface)] text-[var(--lab-text)] shrink-0"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2">
        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          aria-expanded={expanded}
          className="inline-flex items-center gap-2.5 min-h-[38px] text-left font-mono text-xs hover:text-[var(--lab-vermilion)] transition-colors"
        >
          <span className="uppercase tracking-wider font-semibold">Exercises</span>
          <span className="px-2 py-0.5 rounded bg-[var(--lab-raised)] border border-[var(--border-hairline)] text-[11px] text-[var(--lab-text-secondary)]">
            {completedCount}/{TERMINAL_CHALLENGES.length}
          </span>
          {!expanded && nextChallenge && (
            <span className="hidden sm:inline text-[var(--lab-text-secondary)] truncate max-w-[300px]">
              Next: {nextChallenge.step}. {nextChallenge.title}
            </span>
          )}
          {!expanded && allDone && (
            <span className="text-[var(--lab-healthy)]">All exercises complete</span>
          )}
          {expanded ? (
            <ChevronDown className="w-4 h-4 text-[var(--lab-text-secondary)]" aria-hidden="true" />
          ) : (
            <ChevronUp className="w-4 h-4 text-[var(--lab-text-secondary)]" aria-hidden="true" />
          )}
        </button>

        <div className="flex items-center gap-1.5">
          {nextChallenge && !expanded && (
            <button
              type="button"
              onClick={() => onInsertExample(nextChallenge.example)}
              className="px-2.5 min-h-[34px] rounded bg-[var(--lab-raised)] border border-[var(--border-hairline)] text-[11px] font-mono text-[var(--lab-k8s-blue)] hover:bg-[var(--lab-interactive)] transition-colors"
            >
              Insert: {nextChallenge.example}
            </button>
          )}
          <button
            type="button"
            onClick={onRestartChallenges}
            aria-label="Restart terminal exercises"
            title="Restart exercises"
            className="inline-flex items-center gap-1 px-2.5 min-h-[34px] rounded text-[11px] font-mono text-[var(--lab-text-secondary)] hover:bg-[var(--lab-interactive)] hover:text-[var(--lab-text)] transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Restart</span>
          </button>
        </div>
      </div>

      {expanded && (
        <div className="border-t border-[var(--border-hairline)] px-4 py-3 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 max-h-[300px] overflow-y-auto">
          {TERMINAL_CHALLENGES.map((ch) => {
            const done = completedSet.has(ch.id)
            const hintOpen = showHintId === ch.id
            return (
              <div
                key={ch.id}
                className={`p-3 rounded border transition-colors ${
                  done
                    ? 'bg-[var(--lab-raised)] border-[var(--lab-healthy)]/35'
                    : 'bg-[var(--lab-canvas)] border-[var(--border-hairline)]'
                }`}
              >
                <div className="flex items-start gap-2">
                  {done ? (
                    <CheckCircle2
                      className="w-4 h-4 text-[var(--lab-healthy)] shrink-0 mt-0.5"
                      aria-hidden="true"
                    />
                  ) : (
                    <Circle
                      className="w-4 h-4 text-[var(--lab-text-secondary)] shrink-0 mt-0.5"
                      aria-hidden="true"
                    />
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-mono font-semibold text-[var(--lab-text)]">
                      {ch.step}. {ch.title}
                    </p>
                    <p className="text-[11px] text-[var(--lab-text-secondary)] mt-1 leading-relaxed">
                      {ch.prompt}
                    </p>
                  </div>
                </div>

                {hintOpen && (
                  <p className="mt-2 px-2 py-1.5 rounded bg-[var(--lab-raised)] text-[11px] text-[var(--lab-warning)] font-mono">
                    {ch.hint}
                  </p>
                )}

                <div className="flex flex-wrap items-center gap-1.5 mt-2.5">
                  <button
                    type="button"
                    onClick={() => onInsertExample(ch.example)}
                    className="px-2 min-h-[30px] rounded bg-[var(--lab-raised)] border border-[var(--border-hairline)] text-[10px] font-mono text-[var(--lab-k8s-blue)] hover:bg-[var(--lab-interactive)] transition-colors"
                  >
                    Try example
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowHintId(hintOpen ? null : ch.id)}
                    aria-expanded={hintOpen}
                    className="inline-flex items-center gap-1 px-2 min-h-[30px] rounded text-[10px] font-mono text-[var(--lab-text-secondary)] hover:bg-[var(--lab-interactive)] hover:text-[var(--lab-text)] transition-colors"
                  >
                    <Lightbulb className="w-3 h-3" aria-hidden="true" />
                    Hint
                  </button>
                  {!done && (
                    <button
                      type="button"
                      onClick={() => onSkipChallenge(ch.id)}
                      className="inline-flex items-center gap-1 px-2 min-h-[30px] rounded text-[10px] font-mono text-[var(--lab-text-secondary)] hover:bg-[var(--lab-interactive)] hover:text-[var(--lab-text)] transition-colors ml-auto"
                    >
                      <SkipForward className="w-3 h-3" aria-hidden="true" />
                      Skip
                    </button>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      )}
    </section>
  )
}
