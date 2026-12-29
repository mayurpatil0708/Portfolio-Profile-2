import { useEffect, useMemo, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Circle,
  Clock,
  Eye,
  EyeOff,
  Lightbulb,
  LogOut,
  Play,
  RotateCcw,
  Search,
  Wrench,
  X,
} from 'lucide-react'
import type { LabToolId, LabView } from '../../../types/portfolio'
import type {
  ChallengeCategory,
  ChallengeDefinition,
  ChallengeDifficulty,
} from '../shared/labTypes'
import { getLabToolById } from '../shared/labRegistry'
import { LAB_DURATION, LAB_EASE, getLabTransition } from '../LabMotion'
import {
  CHALLENGE_CATEGORIES,
  CHALLENGE_DIFFICULTIES,
  CHALLENGE_REGISTRY,
  getChallengeById,
} from './challengeRegistry'
import type { ChallengeEvaluationResult } from './challengeEvaluator'
import { IncidentTimelinePanel } from './IncidentTimelinePanel'

export interface ChallengeCenterProps {
  completedIds: string[]
  activeChallengeId: string | null
  activeChecklist?: ChallengeEvaluationResult | null
  onStartChallenge: (challenge: ChallengeDefinition) => void
  onExitChallenge: () => void
  onResetChallenge: (challenge: ChallengeDefinition) => void
  onResetAllProgress: () => void
  onOpenTool: (view: LabView) => void
  reducedMotion: boolean
}

type StatusFilter = 'all' | 'incomplete' | 'completed'

function getCategoryMeta(id: ChallengeCategory) {
  return CHALLENGE_CATEGORIES.find((c) => c.id === id) ?? CHALLENGE_CATEGORIES[0]
}

function getDifficultyMeta(id: ChallengeDifficulty) {
  return CHALLENGE_DIFFICULTIES.find((d) => d.id === id) ?? CHALLENGE_DIFFICULTIES[0]
}

function ChallengeDetailBody({
  challenge,
  isCompleted,
  isActive,
  activeChecklist,
  revealedHints,
  showSolution,
  onRevealNextHint,
  onToggleSolution,
  onStartChallenge,
  onExitChallenge,
  onResetChallenge,
  onOpenTool,
}: {
  challenge: ChallengeDefinition
  isCompleted: boolean
  isActive: boolean
  activeChecklist?: ChallengeEvaluationResult | null
  revealedHints: number
  showSolution: boolean
  onRevealNextHint: () => void
  onToggleSolution: () => void
  onStartChallenge: (challenge: ChallengeDefinition) => void
  onExitChallenge: () => void
  onResetChallenge: (challenge: ChallengeDefinition) => void
  onOpenTool: (view: LabView) => void
}) {
  const catMeta = getCategoryMeta(challenge.category)
  const diffMeta = getDifficultyMeta(challenge.difficulty)
  const startToolMeta = getLabToolById(challenge.startTool)
  const totalHints = challenge.hints.length
  const hasMoreHints = revealedHints < totalHints

  const checklistItems =
    isActive && activeChecklist
      ? activeChecklist.checklist
      : [
          { label: 'Start isolated challenge session', done: isActive || isCompleted },
          { label: challenge.expectedOutcome, done: isCompleted },
        ]

  const checklistPassed = isCompleted || Boolean(isActive && activeChecklist?.passed)
  const checklistStatusText = isActive && activeChecklist
    ? activeChecklist.reason
    : isCompleted
      ? 'Completed and validated in this browser.'
      : 'Start this challenge to evaluate live simulation state and command history.'

  return (
    <div className="flex flex-col gap-5">
      {/* Header Metadata */}
      <div className="border-b border-[var(--lab-border)] pb-4">
        <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] uppercase tracking-[0.06em]">
          <span className="border border-[var(--lab-border)] bg-[var(--lab-raised)] px-2 py-0.5 font-semibold text-[var(--lab-text)]">
            #{challenge.number}
          </span>
          <span
            className="inline-flex items-center gap-1.5 border border-[var(--lab-border)] bg-[var(--lab-canvas)] px-2 py-0.5 text-[var(--lab-text-secondary)]"
          >
            <span
              className="h-1.5 w-1.5 shrink-0"
              style={{ backgroundColor: catMeta.accentVar }}
              aria-hidden="true"
            />
            {catMeta.label}
          </span>
          <span
            className="border border-[var(--lab-border)] bg-[var(--lab-canvas)] px-2 py-0.5"
            style={{ color: diffMeta.accentVar }}
          >
            {diffMeta.label}
          </span>
          <span className="inline-flex items-center gap-1 text-[var(--lab-text-muted)]">
            <Clock className="h-3 w-3" aria-hidden="true" />
            {challenge.estimatedMinutes} min
          </span>
          {isCompleted && (
            <span className="ml-auto inline-flex items-center gap-1 font-semibold text-[var(--lab-healthy)]">
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
              Completed
            </span>
          )}
          {!isCompleted && isActive && (
            <span className="ml-auto font-semibold text-[var(--lab-k8s-blue)]">
              Active session
            </span>
          )}
        </div>

        <h3 className="mt-3 font-display text-[21px] font-bold leading-tight tracking-[-0.02em] text-[var(--lab-text)]">
          {challenge.title}
        </h3>
        <p className="mt-1.5 font-sans text-[13.5px] leading-relaxed text-[var(--lab-text-secondary)]">
          {challenge.learningObjective}
        </p>
      </div>

      {/* Primary Actions */}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => onStartChallenge(challenge)}
          className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 border border-[var(--lab-vermilion)] bg-[var(--lab-vermilion)] px-4 font-sans text-[13.5px] font-semibold text-[var(--accent-on-signal)] transition-opacity hover:opacity-90"
        >
          <Play className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{isActive ? `Continue in ${startToolMeta.shortName}` : 'Start Challenge'}</span>
        </button>

        {isActive && (
          <>
            <button
              type="button"
              onClick={() => onResetChallenge(challenge)}
              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 border border-[var(--lab-border)] bg-[var(--lab-raised)] px-3 font-mono text-[11.5px] text-[var(--lab-text)] transition-colors hover:border-[var(--lab-text-secondary)] hover:bg-[var(--lab-interactive)]"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Restart</span>
            </button>
            <button
              type="button"
              onClick={onExitChallenge}
              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 border border-[var(--lab-border)] bg-[var(--lab-canvas)] px-3 font-mono text-[11.5px] text-[var(--lab-text-secondary)] transition-colors hover:border-[var(--lab-failure)] hover:text-[var(--lab-failure)]"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Exit</span>
            </button>
          </>
        )}
      </div>

      {/* Scenario & Expected Outcome */}
      <div className="space-y-3 border border-[var(--lab-border)] bg-[var(--lab-canvas)] p-3.5">
        <div>
          <h4 className="font-mono text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--lab-text-muted)]">
            Scenario
          </h4>
          <p className="mt-1 font-sans text-[13.5px] leading-relaxed text-[var(--lab-text)]">
            {challenge.scenario}
          </p>
        </div>

        <div className="border-t border-[var(--lab-border)] pt-3">
          <h4 className="font-mono text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--lab-text-muted)]">
            Expected outcome
          </h4>
          <p className="mt-1 font-sans text-[13px] leading-relaxed text-[var(--lab-text-secondary)]">
            {challenge.expectedOutcome}
          </p>
        </div>
      </div>

      {/* Observable Symptoms */}
      <div>
        <h4 className="font-mono text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--lab-text-muted)]">
          Observable symptoms
        </h4>
        <ul className="mt-2 space-y-1.5">
          {challenge.symptoms.map((symptom, idx) => (
            <li
              key={idx}
              className="flex items-start gap-2 font-sans text-[13px] leading-snug text-[var(--lab-text-secondary)]"
            >
              <span
                className="mt-1.5 h-1.5 w-1.5 shrink-0 bg-[var(--lab-warning)]"
                aria-hidden="true"
              />
              <span>{symptom}</span>
            </li>
          ))}
        </ul>
      </div>

      {/* Validation Checklist */}
      <div
        className="border p-3.5"
        style={{
          borderColor: checklistPassed ? 'var(--lab-healthy)' : 'var(--lab-border)',
          backgroundColor: 'var(--lab-canvas)',
        }}
      >
        <div className="flex items-center justify-between gap-2">
          <h4 className="font-mono text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--lab-text)]">
            Validation checklist
          </h4>
          <span
            className="font-mono text-[11px] tabular-nums"
            style={{ color: checklistPassed ? 'var(--lab-healthy)' : 'var(--lab-text-muted)' }}
          >
            {checklistItems.filter((item) => item.done).length}/{checklistItems.length}
          </span>
        </div>

        <ul className="mt-2.5 space-y-2">
          {checklistItems.map((item, idx) => (
            <li key={idx} className="flex items-start gap-2 text-[13px] leading-snug">
              {item.done ? (
                <CheckCircle2
                  className="mt-0.5 h-4 w-4 shrink-0 text-[var(--lab-healthy)]"
                  aria-hidden="true"
                />
              ) : (
                <Circle
                  className="mt-0.5 h-4 w-4 shrink-0 text-[var(--lab-text-muted)]"
                  aria-hidden="true"
                />
              )}
              <span className={item.done ? 'text-[var(--lab-text)]' : 'text-[var(--lab-text-secondary)]'}>
                {item.label}
              </span>
            </li>
          ))}
        </ul>

        <p className="mt-3 border-t border-[var(--lab-border)] pt-2.5 font-mono text-[11px] text-[var(--lab-text-muted)]">
          {checklistStatusText}
        </p>
      </div>

      {/* Required Tools Shortcuts */}
      <div>
        <h4 className="flex items-center gap-1.5 font-mono text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--lab-text-muted)]">
          <Wrench className="h-3 w-3" aria-hidden="true" />
          Required tools
        </h4>
        <div className="mt-2 flex flex-wrap gap-2">
          {challenge.requiredTools.map((toolId: LabToolId) => {
            const toolMeta = getLabToolById(toolId)
            return (
              <button
                key={toolId}
                type="button"
                onClick={() => onOpenTool(toolId)}
                className="inline-flex min-h-[44px] items-center gap-1.5 border border-[var(--lab-border)] bg-[var(--lab-raised)] px-3 font-mono text-[11.5px] text-[var(--lab-text)] transition-colors hover:border-[var(--lab-k8s-blue)] hover:bg-[var(--lab-interactive)]"
              >
                <span>{toolMeta.shortName}</span>
                <ArrowRight className="h-3 w-3 text-[var(--lab-text-muted)]" aria-hidden="true" />
              </button>
            )
          })}
        </div>
      </div>

      {/* Progressive Hints */}
      <div className="border-t border-[var(--lab-border)] pt-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--lab-text)]">
            <Lightbulb className="h-3.5 w-3.5 text-[var(--lab-warning)]" aria-hidden="true" />
            Progressive hints ({revealedHints}/{totalHints})
          </span>
          {hasMoreHints && (
            <button
              type="button"
              onClick={onRevealNextHint}
              className="inline-flex min-h-[44px] items-center gap-1.5 border border-[var(--lab-border)] bg-[var(--lab-raised)] px-3 font-mono text-[11.5px] text-[var(--lab-warning)] transition-colors hover:border-[var(--lab-warning)] hover:bg-[var(--lab-interactive)]"
            >
              Reveal next hint
            </button>
          )}
        </div>

        {revealedHints > 0 ? (
          <ol className="mt-3 space-y-2">
            {challenge.hints.slice(0, revealedHints).map((hint, idx) => (
              <li
                key={idx}
                className="border border-[var(--lab-border)] bg-[var(--lab-raised)] px-3 py-2 font-sans text-[13px] leading-snug text-[var(--lab-text)]"
              >
                <span className="mr-1.5 font-mono text-[11px] font-semibold text-[var(--lab-warning)]">
                  Hint {idx + 1}:
                </span>
                {hint}
              </li>
            ))}
          </ol>
        ) : (
          <p className="mt-2 font-sans text-[12.5px] text-[var(--lab-text-muted)]">
            Hints unlock one step at a time if you get stuck.
          </p>
        )}
      </div>

      {/* Solution Explanation */}
      <div className="border-t border-[var(--lab-border)] pt-4">
        <button
          type="button"
          onClick={onToggleSolution}
          aria-expanded={showSolution}
          className="inline-flex min-h-[44px] w-full items-center justify-between gap-2 border border-[var(--lab-border)] bg-[var(--lab-canvas)] px-3.5 font-mono text-[11.5px] font-medium text-[var(--lab-text)] transition-colors hover:border-[var(--lab-text-secondary)] hover:bg-[var(--lab-raised)]"
        >
          <span className="inline-flex items-center gap-2">
            <BookOpen className="h-3.5 w-3.5 text-[var(--lab-text-secondary)]" aria-hidden="true" />
            <span>Explain solution</span>
          </span>
          {showSolution ? (
            <EyeOff className="h-3.5 w-3.5 text-[var(--lab-text-muted)]" aria-hidden="true" />
          ) : (
            <Eye className="h-3.5 w-3.5 text-[var(--lab-text-muted)]" aria-hidden="true" />
          )}
        </button>

        {showSolution && (
          <div className="mt-2.5 border border-[var(--lab-border)] bg-[var(--lab-raised)] p-3.5 font-sans text-[13.5px] leading-relaxed text-[var(--lab-text-secondary)]">
            {challenge.solutionExplanation}
          </div>
        )}
      </div>
    </div>
  )
}

export function ChallengeCenter({
  completedIds,
  activeChallengeId,
  activeChecklist,
  onStartChallenge,
  onExitChallenge,
  onResetChallenge,
  onResetAllProgress,
  onOpenTool,
  reducedMotion,
}: ChallengeCenterProps) {
  const [selectedCategory, setSelectedCategory] = useState<ChallengeCategory | 'all'>('all')
  const [selectedDifficulty, setSelectedDifficulty] = useState<ChallengeDifficulty | 'all'>('all')
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all')
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedId, setSelectedId] = useState<string>(
    () => activeChallengeId ?? CHALLENGE_REGISTRY[0].id,
  )
  const [mobileDetailOpen, setMobileDetailOpen] = useState(false)
  const [revealedHintsById, setRevealedHintsById] = useState<Record<string, number>>({})
  const [solutionOpenById, setSolutionOpenById] = useState<Record<string, boolean>>({})
  const [confirmResetAll, setConfirmResetAll] = useState(false)

  const completedSet = useMemo(() => new Set(completedIds), [completedIds])

  useEffect(() => {
    if (activeChallengeId) {
      setSelectedId(activeChallengeId)
    }
  }, [activeChallengeId])

  useEffect(() => {
    if (!mobileDetailOpen) return
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMobileDetailOpen(false)
      }
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  }, [mobileDetailOpen])

  const categoryProgress = useMemo(() => {
    return CHALLENGE_CATEGORIES.map((category) => {
      const items = CHALLENGE_REGISTRY.filter((ch) => ch.category === category.id)
      const done = items.filter((ch) => completedSet.has(ch.id)).length
      const pct = items.length > 0 ? Math.round((done / items.length) * 100) : 0
      return { ...category, total: items.length, done, pct }
    })
  }, [completedSet])

  const totalCompleted = useMemo(
    () => CHALLENGE_REGISTRY.filter((ch) => completedSet.has(ch.id)).length,
    [completedSet],
  )
  const overallPct = Math.round((totalCompleted / CHALLENGE_REGISTRY.length) * 100)

  const filteredChallenges = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return CHALLENGE_REGISTRY.filter((ch) => {
      if (selectedCategory !== 'all' && ch.category !== selectedCategory) return false
      if (selectedDifficulty !== 'all' && ch.difficulty !== selectedDifficulty) return false
      const done = completedSet.has(ch.id)
      if (statusFilter === 'completed' && !done) return false
      if (statusFilter === 'incomplete' && done) return false
      if (q) {
        const haystack = [
          ch.number,
          ch.title,
          ch.category,
          ch.difficulty,
          ch.learningObjective,
          ch.scenario,
          ...ch.requiredTools,
        ]
          .join(' ')
          .toLowerCase()
        if (!haystack.includes(q)) return false
      }
      return true
    })
  }, [selectedCategory, selectedDifficulty, statusFilter, searchQuery, completedSet])

  const selectedChallenge = useMemo(() => {
    return getChallengeById(selectedId) ?? filteredChallenges[0] ?? CHALLENGE_REGISTRY[0]
  }, [selectedId, filteredChallenges])

  const activeChallenge = activeChallengeId ? getChallengeById(activeChallengeId) ?? null : null

  const handleSelectCard = (challenge: ChallengeDefinition) => {
    setSelectedId(challenge.id)
    if (typeof window !== 'undefined' && window.innerWidth < 1280) {
      setMobileDetailOpen(true)
    }
  }

  const handleRevealNextHint = (challengeId: string, maxHints: number) => {
    setRevealedHintsById((prev) => ({
      ...prev,
      [challengeId]: Math.min(maxHints, (prev[challengeId] ?? 0) + 1),
    }))
  }

  const handleToggleSolution = (challengeId: string) => {
    setSolutionOpenById((prev) => ({
      ...prev,
      [challengeId]: !prev[challengeId],
    }))
  }

  const handleResetFilters = () => {
    setSelectedCategory('all')
    setSelectedDifficulty('all')
    setStatusFilter('all')
    setSearchQuery('')
  }

  return (
    <div className="mx-auto flex w-full max-w-[1440px] flex-col gap-6 p-4 text-[var(--lab-text)] sm:p-6">
      {/* Top Overview Bar */}
      <section
        aria-label="Challenge progress overview"
        className="border border-[var(--lab-border)] bg-[var(--lab-surface)] p-4 sm:p-5"
      >
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-[0.1em] text-[var(--lab-text-muted)]">
              State-validated browser simulations · No certifications awarded
            </p>
            <p className="mt-1.5 max-w-2xl font-sans text-[14px] leading-relaxed text-[var(--lab-text-secondary)]">
              20 isolated scenarios across Linux, Kubernetes, CI/CD, Monitoring, Architecture,
              Cost, and Incidents. Each challenge verifies real state transitions rather than button clicks.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="min-w-[170px] border border-[var(--lab-border)] bg-[var(--lab-canvas)] px-3.5 py-2.5">
              <div className="flex items-baseline justify-between gap-2 font-mono text-[11px] uppercase tracking-[0.06em] text-[var(--lab-text-muted)]">
                <span>Validated</span>
                <span className="tabular-nums text-[var(--lab-text)]">
                  {totalCompleted}/{CHALLENGE_REGISTRY.length}
                </span>
              </div>
              <div
                className="mt-2 h-1.5 w-full overflow-hidden bg-[var(--lab-raised)]"
                role="progressbar"
                aria-label="Overall challenge progress"
                aria-valuenow={overallPct}
                aria-valuemin={0}
                aria-valuemax={100}
              >
                <div
                  className="h-full bg-[var(--lab-healthy)] transition-all duration-300"
                  style={{ width: `${overallPct}%` }}
                />
              </div>
            </div>

            {!confirmResetAll ? (
              <button
                type="button"
                onClick={() => setConfirmResetAll(true)}
                className="inline-flex min-h-[44px] items-center gap-1.5 border border-[var(--lab-border)] bg-[var(--lab-canvas)] px-3.5 font-mono text-[11.5px] text-[var(--lab-text-secondary)] transition-colors hover:border-[var(--lab-failure)] hover:text-[var(--lab-failure)]"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Reset progress</span>
              </button>
            ) : (
              <div className="flex items-center gap-2 border border-[var(--lab-failure)] bg-[var(--lab-canvas)] px-2.5 py-1">
                <span className="font-mono text-[11px] text-[var(--lab-failure)]">Clear all?</span>
                <button
                  type="button"
                  onClick={() => {
                    onResetAllProgress()
                    setConfirmResetAll(false)
                  }}
                  className="inline-flex min-h-[36px] items-center border border-[var(--lab-failure)] bg-[var(--lab-failure)] px-2.5 font-mono text-[11px] font-semibold text-[#090A0B]"
                >
                  Confirm
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmResetAll(false)}
                  className="inline-flex min-h-[36px] items-center px-2 font-mono text-[11px] text-[var(--lab-text-secondary)] hover:text-[var(--lab-text)]"
                >
                  Cancel
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Category Progress Strip */}
        <div className="mt-5 grid grid-cols-2 gap-2 border-t border-[var(--lab-border)] pt-4 sm:grid-cols-4 lg:grid-cols-7">
          {categoryProgress.map((cat) => {
            const isSelected = selectedCategory === cat.id
            return (
              <button
                key={cat.id}
                type="button"
                aria-pressed={isSelected}
                onClick={() => setSelectedCategory(isSelected ? 'all' : cat.id)}
                className="flex min-h-[44px] flex-col justify-between gap-2 border p-2.5 text-left transition-colors"
                style={{
                  borderColor: isSelected ? cat.accentVar : 'var(--lab-border)',
                  backgroundColor: isSelected ? 'var(--lab-raised)' : 'var(--lab-canvas)',
                }}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="font-mono text-[11px] font-medium text-[var(--lab-text)]">
                    {cat.shortLabel}
                  </span>
                  <span className="font-mono text-[10.5px] tabular-nums text-[var(--lab-text-muted)]">
                    {cat.done}/{cat.total}
                  </span>
                </div>
                <div className="h-1 w-full bg-[var(--lab-interactive)]">
                  <div
                    className="h-full transition-all duration-300"
                    style={{ width: `${cat.pct}%`, backgroundColor: cat.accentVar }}
                  />
                </div>
              </button>
            )
          })}
        </div>
      </section>

      {/* Active Challenge Banner */}
      {activeChallenge && (
        <section
          aria-label="Active challenge session"
          className="flex flex-col gap-3 border border-[var(--lab-k8s-blue)] bg-[var(--lab-surface)] p-4 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] uppercase tracking-[0.06em]">
              <span className="text-[var(--lab-k8s-blue)]">
                Active · #{activeChallenge.number}
              </span>
              {activeChecklist && (
                <span
                  className="tabular-nums"
                  style={{
                    color: activeChecklist.passed
                      ? 'var(--lab-healthy)'
                      : 'var(--lab-text-secondary)',
                  }}
                >
                  {activeChecklist.checklist.filter((c) => c.done).length}/
                  {activeChecklist.checklist.length} checks met
                </span>
              )}
            </div>
            <p className="mt-0.5 truncate font-display text-[17px] font-bold text-[var(--lab-text)]">
              {activeChallenge.title}
            </p>
            {activeChecklist && (
              <p className="mt-0.5 font-mono text-[11.5px] text-[var(--lab-text-secondary)]">
                {activeChecklist.reason}
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onOpenTool(activeChallenge.startTool)}
              className="inline-flex min-h-[44px] items-center gap-1.5 border border-[var(--lab-vermilion)] bg-[var(--lab-vermilion)] px-3.5 font-sans text-[13px] font-semibold text-[var(--accent-on-signal)]"
            >
              <span>Open {getLabToolById(activeChallenge.startTool).shortName}</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => onResetChallenge(activeChallenge)}
              className="inline-flex min-h-[44px] items-center gap-1.5 border border-[var(--lab-border)] bg-[var(--lab-raised)] px-3 font-mono text-[11.5px] text-[var(--lab-text)] hover:bg-[var(--lab-interactive)]"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Restart</span>
            </button>
            <button
              type="button"
              onClick={onExitChallenge}
              className="inline-flex min-h-[44px] items-center gap-1.5 border border-[var(--lab-border)] bg-[var(--lab-canvas)] px-3 font-mono text-[11.5px] text-[var(--lab-text-secondary)] hover:border-[var(--lab-failure)] hover:text-[var(--lab-failure)]"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Exit</span>
            </button>
          </div>
        </section>
      )}

      {/* Filter Bar */}
      <section
        aria-label="Filter challenges"
        className="flex flex-col gap-3 border border-[var(--lab-border)] bg-[var(--lab-surface)] p-4"
      >
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="relative flex-1 lg:max-w-sm">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--lab-text-muted)]"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search challenges by title, tool, or concept…"
              aria-label="Search challenges"
              className="min-h-[44px] w-full border border-[var(--lab-border)] bg-[var(--lab-canvas)] pl-9 pr-3 font-sans text-[13.5px] text-[var(--lab-text)] placeholder:text-[var(--lab-text-muted)] focus:border-[var(--lab-k8s-blue)] focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Difficulty filter */}
            <div className="flex flex-wrap items-center gap-1" role="group" aria-label="Filter by difficulty">
              <button
                type="button"
                aria-pressed={selectedDifficulty === 'all'}
                onClick={() => setSelectedDifficulty('all')}
                className={`min-h-[44px] border px-3 font-mono text-[11.5px] transition-colors ${
                  selectedDifficulty === 'all'
                    ? 'border-[var(--lab-text)] bg-[var(--lab-interactive)] text-[var(--lab-text)]'
                    : 'border-[var(--lab-border)] bg-[var(--lab-canvas)] text-[var(--lab-text-secondary)] hover:text-[var(--lab-text)]'
                }`}
              >
                All levels
              </button>
              {CHALLENGE_DIFFICULTIES.map((diff) => {
                const active = selectedDifficulty === diff.id
                return (
                  <button
                    key={diff.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setSelectedDifficulty(active ? 'all' : diff.id)}
                    className="min-h-[44px] border px-3 font-mono text-[11.5px] transition-colors"
                    style={{
                      borderColor: active ? diff.accentVar : 'var(--lab-border)',
                      backgroundColor: active ? 'var(--lab-raised)' : 'var(--lab-canvas)',
                      color: active ? diff.accentVar : 'var(--lab-text-secondary)',
                    }}
                  >
                    {diff.label}
                  </button>
                )
              })}
            </div>

            {/* Status filter */}
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
              aria-label="Filter by completion status"
              className="min-h-[44px] border border-[var(--lab-border)] bg-[var(--lab-canvas)] px-3 font-mono text-[11.5px] text-[var(--lab-text)] focus:border-[var(--lab-k8s-blue)] focus:outline-none"
            >
              <option value="all">Status: All</option>
              <option value="incomplete">Status: Incomplete</option>
              <option value="completed">Status: Completed</option>
            </select>
          </div>
        </div>

        {/* Category Filter Pills */}
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter by category">
          <button
            type="button"
            aria-pressed={selectedCategory === 'all'}
            onClick={() => setSelectedCategory('all')}
            className={`min-h-[40px] border px-3 font-mono text-[11.5px] transition-colors ${
              selectedCategory === 'all'
                ? 'border-[var(--lab-vermilion)] bg-[var(--lab-vermilion)] font-semibold text-[var(--accent-on-signal)]'
                : 'border-[var(--lab-border)] bg-[var(--lab-canvas)] text-[var(--lab-text-secondary)] hover:text-[var(--lab-text)]'
            }`}
          >
            All ({CHALLENGE_REGISTRY.length})
          </button>
          {CHALLENGE_CATEGORIES.map((cat) => {
            const active = selectedCategory === cat.id
            return (
              <button
                key={cat.id}
                type="button"
                aria-pressed={active}
                onClick={() => setSelectedCategory(active ? 'all' : cat.id)}
                className="inline-flex min-h-[40px] items-center gap-1.5 border px-3 font-mono text-[11.5px] transition-colors"
                style={{
                  borderColor: active ? cat.accentVar : 'var(--lab-border)',
                  backgroundColor: active ? 'var(--lab-raised)' : 'var(--lab-canvas)',
                  color: active ? 'var(--lab-text)' : 'var(--lab-text-secondary)',
                }}
              >
                <span
                  className="h-1.5 w-1.5 shrink-0"
                  style={{ backgroundColor: cat.accentVar }}
                  aria-hidden="true"
                />
                <span>{cat.label}</span>
              </button>
            )
          })}

          {(selectedCategory !== 'all' ||
            selectedDifficulty !== 'all' ||
            statusFilter !== 'all' ||
            searchQuery.trim() !== '') && (
            <button
              type="button"
              onClick={handleResetFilters}
              className="ml-auto inline-flex min-h-[40px] items-center px-2.5 font-mono text-[11px] text-[var(--lab-text-muted)] underline-offset-4 hover:text-[var(--lab-text)] hover:underline"
            >
              Clear filters
            </button>
          )}
        </div>
      </section>

      {/* Main Grid + Detail Panel */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Challenge Card Grid */}
        <div className="xl:col-span-7">
          {filteredChallenges.length === 0 ? (
            <div className="border border-[var(--lab-border)] bg-[var(--lab-surface)] p-8 text-center">
              <p className="font-sans text-[15px] font-medium text-[var(--lab-text)]">
                No challenges match your current filters.
              </p>
              <button
                type="button"
                onClick={handleResetFilters}
                className="mt-4 inline-flex min-h-[44px] items-center border border-[var(--lab-border)] bg-[var(--lab-raised)] px-4 font-mono text-[12px] text-[var(--lab-text)] hover:bg-[var(--lab-interactive)]"
              >
                Reset filters
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {filteredChallenges.map((challenge) => {
                const isDone = completedSet.has(challenge.id)
                const isActive = activeChallengeId === challenge.id
                const isSelected = selectedChallenge.id === challenge.id
                const catMeta = getCategoryMeta(challenge.category)
                const diffMeta = getDifficultyMeta(challenge.difficulty)

                return (
                  <button
                    key={challenge.id}
                    type="button"
                    onClick={() => handleSelectCard(challenge)}
                    aria-pressed={isSelected}
                    className="flex h-full flex-col justify-between border p-4 text-left transition-colors"
                    style={{
                      backgroundColor: isSelected ? 'var(--lab-raised)' : 'var(--lab-surface)',
                      borderColor: isSelected
                        ? 'var(--lab-k8s-blue)'
                        : isDone
                          ? 'var(--lab-healthy)'
                          : 'var(--lab-border)',
                    }}
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5 font-mono text-[10.5px] uppercase tracking-[0.06em]">
                          <span className="border border-[var(--lab-border)] bg-[var(--lab-canvas)] px-1.5 py-0.5 text-[var(--lab-text)]">
                            {challenge.number}
                          </span>
                          <span className="inline-flex items-center gap-1 text-[var(--lab-text-secondary)]">
                            <span
                              className="h-1.5 w-1.5"
                              style={{ backgroundColor: catMeta.accentVar }}
                              aria-hidden="true"
                            />
                            {catMeta.label}
                          </span>
                          <span style={{ color: diffMeta.accentVar }}>
                            {diffMeta.label}
                          </span>
                        </div>

                        {isDone ? (
                          <CheckCircle2
                            className="h-4 w-4 shrink-0 text-[var(--lab-healthy)]"
                            aria-label="Completed"
                          />
                        ) : isActive ? (
                          <span className="shrink-0 border border-[var(--lab-k8s-blue)] px-1.5 py-0.5 font-mono text-[10px] uppercase text-[var(--lab-k8s-blue)]">
                            Active
                          </span>
                        ) : (
                          <Circle
                            className="h-4 w-4 shrink-0 text-[var(--lab-text-muted)]"
                            aria-hidden="true"
                          />
                        )}
                      </div>

                      <h3 className="mt-2.5 font-display text-[16.5px] font-bold leading-snug tracking-[-0.015em] text-[var(--lab-text)]">
                        {challenge.title}
                      </h3>

                      <p className="mt-1.5 font-sans text-[12.5px] leading-relaxed text-[var(--lab-text-secondary)]">
                        {challenge.learningObjective}
                      </p>
                    </div>

                    <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--lab-border)] pt-2.5">
                      <div className="flex flex-wrap gap-1">
                        {challenge.requiredTools.map((toolId) => (
                          <span
                            key={toolId}
                            className="border border-[var(--lab-border)] bg-[var(--lab-canvas)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--lab-text-muted)]"
                          >
                            {getLabToolById(toolId).shortName}
                          </span>
                        ))}
                      </div>
                      <span className="inline-flex items-center gap-1 font-mono text-[10.5px] tabular-nums text-[var(--lab-text-muted)]">
                        <Clock className="h-3 w-3" aria-hidden="true" />
                        {challenge.estimatedMinutes}m
                      </span>
                    </div>
                  </button>
                )
              })}
            </div>
          )}
        </div>

        {/* Desktop Sticky Detail Inspector */}
        <aside
          aria-label="Selected challenge details"
          className="hidden xl:col-span-5 xl:block"
        >
          <div className="sticky top-4 max-h-[calc(100vh-110px)] overflow-y-auto border border-[var(--lab-border)] bg-[var(--lab-surface)] p-5">
            <ChallengeDetailBody
              challenge={selectedChallenge}
              isCompleted={completedSet.has(selectedChallenge.id)}
              isActive={activeChallengeId === selectedChallenge.id}
              activeChecklist={
                activeChallengeId === selectedChallenge.id ? activeChecklist : null
              }
              revealedHints={revealedHintsById[selectedChallenge.id] ?? 0}
              showSolution={Boolean(solutionOpenById[selectedChallenge.id])}
              onRevealNextHint={() =>
                handleRevealNextHint(selectedChallenge.id, selectedChallenge.hints.length)
              }
              onToggleSolution={() => handleToggleSolution(selectedChallenge.id)}
              onStartChallenge={onStartChallenge}
              onExitChallenge={onExitChallenge}
              onResetChallenge={onResetChallenge}
              onOpenTool={onOpenTool}
            />
          </div>
        </aside>
      </div>

      {/* Incident Response Scenarios (6) & Shared Activity Timeline */}
      <div className="mt-6">
        <IncidentTimelinePanel onOpenTool={onOpenTool} />
      </div>

      {/* Mobile / Tablet Detail Modal Drawer */}
      <AnimatePresence>
        {mobileDetailOpen && (
          <div
            className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-0 sm:items-center sm:p-4 xl:hidden"
            role="dialog"
            aria-modal="true"
            aria-label={`Challenge ${selectedChallenge.number}: ${selectedChallenge.title}`}
            onClick={(e) => {
              if (e.target === e.currentTarget) setMobileDetailOpen(false)
            }}
          >
            <motion.div
              initial={{ opacity: 0, y: 24 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 24 }}
              transition={getLabTransition(LAB_DURATION.panel, reducedMotion, LAB_EASE.precision)}
              className="flex max-h-[90dvh] w-full max-w-2xl flex-col border border-[var(--lab-border)] bg-[var(--lab-surface)]"
            >
              <div className="flex items-center justify-between border-b border-[var(--lab-border)] px-4 py-3">
                <span className="font-mono text-[11px] uppercase tracking-[0.08em] text-[var(--lab-text-muted)]">
                  Challenge Details
                </span>
                <button
                  type="button"
                  onClick={() => setMobileDetailOpen(false)}
                  aria-label="Close challenge details"
                  className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center border border-[var(--lab-border)] bg-[var(--lab-canvas)] text-[var(--lab-text)] hover:bg-[var(--lab-interactive)]"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
              <div className="overflow-y-auto p-4 sm:p-5">
                <ChallengeDetailBody
                  challenge={selectedChallenge}
                  isCompleted={completedSet.has(selectedChallenge.id)}
                  isActive={activeChallengeId === selectedChallenge.id}
                  activeChecklist={
                    activeChallengeId === selectedChallenge.id ? activeChecklist : null
                  }
                  revealedHints={revealedHintsById[selectedChallenge.id] ?? 0}
                  showSolution={Boolean(solutionOpenById[selectedChallenge.id])}
                  onRevealNextHint={() =>
                    handleRevealNextHint(selectedChallenge.id, selectedChallenge.hints.length)
                  }
                  onToggleSolution={() => handleToggleSolution(selectedChallenge.id)}
                  onStartChallenge={(ch) => {
                    setMobileDetailOpen(false)
                    onStartChallenge(ch)
                  }}
                  onExitChallenge={onExitChallenge}
                  onResetChallenge={onResetChallenge}
                  onOpenTool={(view) => {
                    setMobileDetailOpen(false)
                    onOpenTool(view)
                  }}
                />
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  )
}

export default ChallengeCenter
