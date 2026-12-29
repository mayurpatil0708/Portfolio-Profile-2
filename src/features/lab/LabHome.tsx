import { useEffect, useMemo, useState, type MouseEvent } from 'react'
import {
  Activity,
  ArrowRight,
  ChevronDown,
  Compass,
  History,
  Play,
  RotateCcw,
  Search,
  ShieldCheck,
  Star,
} from 'lucide-react'
import type { LabHomeProps, LabToolId } from '../../types/portfolio'
import { CHALLENGE_REGISTRY } from './challenges/challengeRegistry'
import {
  LAB_TOOL_CATEGORIES,
  LAB_TOOL_REGISTRY,
  getLabRoute,
  getLabToolById,
} from './shared/labRegistry'
import { useOptionalLabMeta } from './shared/SimulationProvider'
import { LabJourneyBar } from './LabJourneyBar'
import { LabLayout } from './LabLayout'
import { LabToolIcon } from './LabNavigation'

const LAB_STORAGE_KEY = 'mayur-lab-state-v1'
const VALID_TOOL_IDS = new Set<LabToolId>(LAB_TOOL_REGISTRY.map((t) => t.id))

function readStoredLastOpenedTool(): LabToolId | null {
  if (typeof window === 'undefined') return null
  try {
    const raw = window.localStorage.getItem(LAB_STORAGE_KEY)
    if (!raw) return null
    const parsed: unknown = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null
    const record = parsed as Record<string, unknown>
    if (record.schemaVersion !== 1 && record.schemaVersion !== 2) return null
    const candidate =
      typeof record.lastOpenedTool === 'string'
        ? record.lastOpenedTool
        : typeof record.lastOpenedLab === 'string'
          ? record.lastOpenedLab
          : null
    if (candidate && VALID_TOOL_IDS.has(candidate as LabToolId)) {
      return candidate as LabToolId
    }
    return null
  } catch {
    return null
  }
}

function isPlainLeftClick(e: MouseEvent<HTMLAnchorElement>): boolean {
  return !(e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0)
}

export function LabHome({
  onOpenView,
  onBackHome,
  reducedMotion,
  liveSummary,
  lastOpenedTool,
  lastToolActivity,
  recentTools = [],
  favorites,
  onToggleFavorite,
  onResetSharedLab,
  onStartJourney,
  journeyActive = false,
  journeyStep = 1,
  onResumeJourney,
}: LabHomeProps) {
  const meta = useOptionalLabMeta()
  const [searchQuery, setSearchQuery] = useState('')
  const [storedLastTool, setStoredLastTool] = useState<LabToolId | null>(() =>
    readStoredLastOpenedTool(),
  )
  const [localFavorites, setLocalFavorites] = useState<LabToolId[]>([])

  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === LAB_STORAGE_KEY || e.key === null) {
        setStoredLastTool(readStoredLastOpenedTool())
      }
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [])

  const effectiveLastTool =
    lastOpenedTool !== undefined ? lastOpenedTool : storedLastTool
  const effectiveFavorites = favorites ?? localFavorites
  const favoriteSet = useMemo(() => new Set<LabToolId>(effectiveFavorites), [effectiveFavorites])
  const recentSet = useMemo(() => new Set<LabToolId>(recentTools), [recentTools])

  const handleFavoriteClick = (toolId: LabToolId) => {
    if (onToggleFavorite) {
      onToggleFavorite(toolId)
      return
    }
    setLocalFavorites((prev) =>
      prev.includes(toolId) ? prev.filter((id) => id !== toolId) : [...prev, toolId],
    )
  }

  const trimmedQuery = searchQuery.trim().toLowerCase()
  const matchesQuery = (tool: (typeof LAB_TOOL_REGISTRY)[number]) => {
    if (!trimmedQuery) return true
    return (
      tool.name.toLowerCase().includes(trimmedQuery) ||
      tool.shortName.toLowerCase().includes(trimmedQuery) ||
      tool.description.toLowerCase().includes(trimmedQuery) ||
      tool.keywords.some((kw) => kw.toLowerCase().includes(trimmedQuery))
    )
  }

  const summary = liveSummary ?? {
    activeVersion: 'v1' as const,
    readyReplicas: 3,
    desiredReplicas: 3,
    rolloutStatus: 'idle',
    latestPipelineStatus: 'ready',
    activeAlerts: 0,
    completedChallenges: 0,
    totalChallenges: CHALLENGE_REGISTRY.length,
  }

  const lastToolMeta = effectiveLastTool ? getLabToolById(effectiveLastTool) : null
  const lastActivity =
    effectiveLastTool && lastToolActivity?.[effectiveLastTool]
      ? lastToolActivity[effectiveLastTool]
      : null

  const flowNodes: Array<{
    id: string
    label: string
    status: string
    href: string
    view: LabToolId
    tone: string
  }> = [
    {
      id: 'source',
      label: 'Source',
      status: summary.latestPipelineRelease ?? 'main',
      href: '/lab/pipeline',
      view: 'pipeline',
      tone: 'var(--lab-text-secondary)',
    },
    {
      id: 'pipeline',
      label: 'Pipeline',
      status: summary.latestPipelineStatus,
      href: '/lab/pipeline',
      view: 'pipeline',
      tone:
        summary.latestPipelineStatus === 'failed'
          ? 'var(--lab-failure)'
          : summary.latestPipelineStatus === 'passed'
            ? 'var(--lab-healthy)'
            : 'var(--lab-vermilion)',
    },
    {
      id: 'kubernetes',
      label: 'Kubernetes',
      status: `${summary.readyReplicas}/${summary.desiredReplicas} · ${summary.activeVersion}`,
      href: '/lab/kubernetes',
      view: 'kubernetes',
      tone:
        summary.readyReplicas < summary.desiredReplicas
          ? 'var(--lab-warning)'
          : 'var(--lab-k8s-blue)',
    },
    {
      id: 'monitoring',
      label: 'Monitoring',
      status:
        summary.activeAlerts > 0
          ? `${summary.activeAlerts} alert${summary.activeAlerts === 1 ? '' : 's'}`
          : '0 alerts',
      href: '/lab/monitoring',
      view: 'monitoring',
      tone: summary.activeAlerts > 0 ? 'var(--lab-failure)' : 'var(--lab-healthy)',
    },
  ]

  const totalMatches = LAB_TOOL_REGISTRY.filter(matchesQuery).length
  const showJourneyBanner = Boolean(
    meta && meta.journey.active && !meta.journey.dismissed && !meta.demoState.active,
  )

  return (
    <LabLayout
      activeView="home"
      title="Engineering Lab"
      subtitle="Explore cloud infrastructure, deployment pipelines and Linux systems through interactive simulations."
      contextSummary={`${summary.readyReplicas}/${summary.desiredReplicas} ready · ${summary.completedChallenges}/${summary.totalChallenges} challenges`}
      onSelectView={(view, action) => onOpenView(view, action)}
      onBackHome={onBackHome}
      reducedMotion={reducedMotion}
      headerBanner={
        showJourneyBanner && meta ? (
          <LabJourneyBar
            journey={meta.journey}
            onSelectStep={meta.setJourneyStep}
            onChangeMode={meta.setJourneyMode}
            onOpenTool={(next) => onOpenView(next)}
            onExit={meta.exitJourney}
            onRestart={() => meta.restartJourney()}
            reducedMotion={reducedMotion}
          />
        ) : undefined
      }
    >
      {/* Signature Guided Deployment Launch Strip (above-the-fold at 390x844) */}
      <section
        aria-label="Guided deployment walkthrough"
        className="mb-4 flex flex-col justify-between gap-3 rounded-lg border border-[var(--lab-border)] bg-[var(--lab-surface)] px-4 py-4 sm:px-5 lg:flex-row lg:items-center"
      >
        <div className="min-w-0">
          <p className="inline-flex items-center gap-1.5 font-mono text-[10.5px] font-semibold uppercase tracking-[0.08em] text-[var(--lab-primary,var(--lab-vermilion))]">
            <Compass className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            Guided Walkthrough · 9 scenes
          </p>
          <h2 className="mt-0.5 font-display text-[18px] font-bold tracking-[-0.02em] text-[var(--lab-text)] sm:text-[20px]">
            Try a deployment — From Commit to Recovery
          </h2>
          <p className="mt-0.5 font-sans text-[13.5px] text-[var(--lab-text-secondary)]">
            Follow a release through a failed quality gate, live rollout, alert spike, terminal triage, and recovery.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 lg:shrink-0">
          {journeyActive && onResumeJourney && (
            <button
              type="button"
              onClick={onResumeJourney}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md border border-[var(--lab-healthy)] bg-[var(--lab-raised)] px-3.5 font-sans text-[13.5px] font-medium text-[var(--lab-text)] transition-colors hover:bg-[var(--lab-interactive)]"
            >
              Resume step {journeyStep}/9
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              if (onStartJourney) onStartJourney('recruiter')
              else onOpenView('pipeline', 'start-journey')
            }}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md bg-[var(--lab-primary,var(--lab-vermilion))] px-4 font-sans text-[13.5px] font-semibold text-[var(--lab-on-primary,var(--accent-on-signal))] transition-opacity hover:opacity-90"
          >
            Recruiter view (short)
            <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => {
              if (onStartJourney) onStartJourney('engineer')
              else onOpenView('pipeline', 'start-journey')
            }}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md border border-[var(--lab-border)] bg-[var(--lab-raised)] px-4 font-sans text-[13.5px] font-medium text-[var(--lab-text)] transition-colors hover:border-[var(--lab-accent)]"
          >
            Engineer view (deep)
          </button>
          <a
            href="/lab/pipeline?demo=recruiter"
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md border border-[var(--lab-border)] bg-[var(--lab-canvas)] px-3.5 font-sans text-[13px] font-medium text-[var(--lab-text-secondary)] transition-colors hover:border-[var(--lab-primary,var(--lab-vermilion))] hover:text-[var(--lab-text)]"
          >
            <Play className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Watch 90-second demo</span>
          </a>
        </div>
      </section>

      {/* Featured Asymmetric Area: Live Connected Flow (7 cols) + Continue Exploring (5 cols) */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* LEFT: Compact Connected Live Flow Preview */}
        <section
          aria-labelledby="lab-live-flow-heading"
          className="flex min-w-0 flex-col justify-between rounded-lg border border-[var(--lab-border)] bg-[var(--lab-surface)] p-4 sm:p-5 lg:col-span-7"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="font-mono text-[10.5px] font-semibold uppercase tracking-[0.08em] text-[var(--lab-accent)]">
                Connected Workspace
              </p>
              <h2
                id="lab-live-flow-heading"
                className="mt-0.5 font-display text-[19px] font-bold tracking-[-0.02em] text-[var(--lab-text)] sm:text-[21px]"
              >
                Shared live simulation state
              </h2>
            </div>

            <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--lab-border)] bg-[var(--lab-raised)] px-2.5 py-1 font-mono text-[11px] text-[var(--lab-text-secondary)]">
              <Activity className="h-3.5 w-3.5 text-[var(--lab-healthy)]" aria-hidden="true" />
              {summary.rolloutStatus === 'idle' ? 'Steady state' : `Rollout: ${summary.rolloutStatus}`}
            </span>
          </div>

          {/* Live 4-node connected strip */}
          <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4 sm:gap-2.5">
            {flowNodes.map((node, idx) => (
              <div key={node.id} className="relative flex min-w-0 items-center">
                <a
                  href={node.href}
                  onClick={(e) => {
                    if (!isPlainLeftClick(e)) return
                    e.preventDefault()
                    onOpenView(node.view)
                  }}
                  className="flex min-h-[72px] w-full min-w-0 flex-col justify-between rounded-md border border-[var(--lab-border)] bg-[var(--lab-canvas)] p-3 transition-colors duration-150 hover:border-[var(--lab-accent)]"
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="font-mono text-[10px] uppercase tracking-[0.06em] text-[var(--lab-text-muted)]">
                      0{idx + 1}
                    </span>
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{ backgroundColor: node.tone }}
                      aria-hidden="true"
                    />
                  </div>
                  <div className="min-w-0">
                    <p className="truncate font-sans text-[13.5px] font-semibold text-[var(--lab-text)]">
                      {node.label}
                    </p>
                    <p className="truncate font-mono text-[11px] text-[var(--lab-text-secondary)]">
                      {node.status}
                    </p>
                  </div>
                </a>
                {idx < flowNodes.length - 1 && (
                  <ArrowRight
                    className="pointer-events-none absolute -right-2 z-10 hidden h-3.5 w-3.5 text-[var(--lab-text-muted)] sm:block"
                    aria-hidden="true"
                  />
                )}
              </div>
            ))}
          </div>

          {/* Compact telemetry summary metrics */}
          <div className="mt-4 grid grid-cols-3 gap-2 border-t border-[var(--lab-border)] pt-3.5">
            <div>
              <p className="font-mono text-[10.5px] uppercase tracking-[0.06em] text-[var(--lab-text-muted)]">
                Replicas
              </p>
              <p className="font-mono text-[15px] font-semibold tabular-nums text-[var(--lab-text)]">
                {summary.readyReplicas}/{summary.desiredReplicas}
              </p>
            </div>
            <div>
              <p className="font-mono text-[10.5px] uppercase tracking-[0.06em] text-[var(--lab-text-muted)]">
                Alerts
              </p>
              <p
                className={`font-mono text-[15px] font-semibold tabular-nums ${
                  summary.activeAlerts > 0 ? 'text-[var(--lab-failure)]' : 'text-[var(--lab-healthy)]'
                }`}
              >
                {summary.activeAlerts}
              </p>
            </div>
            <div>
              <p className="font-mono text-[10.5px] uppercase tracking-[0.06em] text-[var(--lab-text-muted)]">
                Challenges
              </p>
              <p className="font-mono text-[15px] font-semibold tabular-nums text-[var(--lab-text)]">
                {summary.completedChallenges}/{summary.totalChallenges}
              </p>
            </div>
          </div>
        </section>

        {/* RIGHT: Continue Exploring Card */}
        <section
          aria-labelledby="lab-continue-heading"
          className="flex min-w-0 flex-col justify-between rounded-lg border border-[var(--lab-border)] bg-[var(--lab-surface)] p-4 sm:p-5 lg:col-span-5"
        >
          <div>
            <div className="flex items-center justify-between gap-2">
              <p className="inline-flex items-center gap-1.5 font-mono text-[10.5px] font-semibold uppercase tracking-[0.08em] text-[var(--lab-text-muted)]">
                <History className="h-3.5 w-3.5 text-[var(--lab-vermilion)]" aria-hidden="true" />
                Continue exploring
              </p>
              {onResetSharedLab && (
                <button
                  type="button"
                  onClick={onResetSharedLab}
                  aria-label="Reset shared lab state"
                  className="inline-flex min-h-[44px] items-center gap-1 rounded px-2.5 font-mono text-[11px] text-[var(--lab-text-secondary)] transition-colors hover:bg-[var(--lab-raised)] hover:text-[var(--lab-failure)]"
                >
                  <RotateCcw className="h-3 w-3" aria-hidden="true" />
                  <span>Reset state</span>
                </button>
              )}
            </div>

            {lastToolMeta ? (
              <div className="mt-3">
                <div className="flex items-start gap-3">
                  <span
                    style={{ color: lastToolMeta.accentVar }}
                    className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-md border border-[var(--lab-border)] bg-[var(--lab-raised)]"
                  >
                    <LabToolIcon iconKey={lastToolMeta.iconKey} className="h-5 w-5" />
                  </span>
                  <div className="min-w-0">
                    <h2
                      id="lab-continue-heading"
                      className="font-display text-[19px] font-bold tracking-[-0.02em] text-[var(--lab-text)]"
                    >
                      {lastToolMeta.name}
                    </h2>
                    <p className="mt-1 font-sans text-[13.5px] leading-[1.5] text-[var(--lab-text-secondary)]">
                      {lastActivity ?? lastToolMeta.description}
                    </p>
                  </div>
                </div>
              </div>
            ) : (
              <div className="mt-3">
                <h2
                  id="lab-continue-heading"
                  className="font-display text-[19px] font-bold tracking-[-0.02em] text-[var(--lab-text)]"
                >
                  Start your first simulation
                </h2>
                <p className="mt-1 font-sans text-[13.5px] leading-[1.55] text-[var(--lab-text-secondary)]">
                  Begin in the CI/CD Pipeline Simulator or jump straight into the Kubernetes Playground — your browser remembers the last tool you visited.
                </p>
              </div>
            )}
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-2.5 border-t border-[var(--lab-border)] pt-3.5">
            {lastToolMeta ? (
              <a
                href={getLabRoute(lastToolMeta.id)}
                data-continue-session={lastToolMeta.id}
                onClick={(e) => {
                  if (!isPlainLeftClick(e)) return
                  e.preventDefault()
                  onOpenView(lastToolMeta.id)
                }}
                className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-md bg-[var(--lab-primary,var(--lab-vermilion))] px-4 font-sans text-[13.5px] font-semibold text-[var(--lab-on-primary,var(--accent-on-signal))] transition-opacity hover:opacity-90"
              >
                Resume {lastToolMeta.shortName}
                <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
              </a>
            ) : (
              <>
                <a
                  href="/lab/pipeline"
                  onClick={(e) => {
                    if (!isPlainLeftClick(e)) return
                    e.preventDefault()
                    onOpenView('pipeline')
                  }}
                  className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-md bg-[var(--lab-primary,var(--lab-vermilion))] px-4 font-sans text-[13.5px] font-semibold text-[var(--lab-on-primary,var(--accent-on-signal))] transition-opacity hover:opacity-90"
                >
                  Open Pipeline
                  <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
                </a>
                <a
                  href="/lab/kubernetes"
                  onClick={(e) => {
                    if (!isPlainLeftClick(e)) return
                    e.preventDefault()
                    onOpenView('kubernetes')
                  }}
                  className="inline-flex min-h-[44px] items-center justify-center whitespace-nowrap rounded-md border border-[var(--lab-border)] bg-[var(--lab-raised)] px-3.5 font-sans text-[13.5px] font-medium text-[var(--lab-text)] transition-colors hover:border-[var(--lab-accent)]"
                >
                  Kubernetes
                </a>
              </>
            )}
          </div>
        </section>
      </div>

      {/* Search & 4 Grouped Tool Sections */}
      <section aria-labelledby="lab-tools-catalog-heading" className="mt-8">
        <div className="mb-5 flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
          <div>
            <h2
              id="lab-tools-catalog-heading"
              className="font-display text-[21px] font-bold tracking-[-0.02em] text-[var(--lab-text)]"
            >
              Explore all 8 tools
            </h2>
            <p className="mt-0.5 font-sans text-[13.5px] text-[var(--lab-text-secondary)]">
              Grouped by workflow stage. Star your most-used tools for quick sidebar access.
            </p>
          </div>

          <div className="relative w-full sm:w-[290px]">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--lab-text-muted)]"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter tools by name or topic..."
              aria-label="Filter Engineering Lab tools"
              className="h-11 w-full rounded-md border border-[var(--lab-border)] bg-[var(--lab-surface)] pl-9 pr-3 font-sans text-[13.5px] text-[var(--lab-text)] placeholder:text-[var(--lab-text-muted)] focus:border-[var(--lab-vermilion)] focus:outline-none"
            />
          </div>
        </div>

        {totalMatches === 0 ? (
          <div className="rounded-lg border border-[var(--lab-border)] bg-[var(--lab-surface)] p-8 text-center">
            <p className="font-sans text-[14.5px] text-[var(--lab-text-secondary)]">
              No tools match &ldquo;{searchQuery.trim()}&rdquo;.
            </p>
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="mt-3 inline-flex min-h-[44px] items-center rounded-md border border-[var(--lab-border)] bg-[var(--lab-raised)] px-4 font-sans text-[13.5px] font-medium text-[var(--lab-text)] hover:border-[var(--lab-vermilion)]"
            >
              Clear search
            </button>
          </div>
        ) : (
          <div className="space-y-6">
            {LAB_TOOL_CATEGORIES.map((category) => {
              const tools = LAB_TOOL_REGISTRY.filter(
                (tool) => tool.category === category.id && matchesQuery(tool),
              )
              if (tools.length === 0) return null
              return (
                <div key={category.id}>
                  <div className="mb-2.5 flex flex-wrap items-baseline justify-between gap-2 border-b border-[var(--lab-border)] pb-1.5">
                    <h3 className="font-mono text-[11.5px] font-semibold uppercase tracking-[0.08em] text-[var(--lab-text)]">
                      {category.label}
                    </h3>
                    <span className="font-sans text-[12.5px] text-[var(--lab-text-muted)]">
                      {category.summary}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                    {tools.map((tool) => {
                      const isFav = favoriteSet.has(tool.id)
                      const isRecent = recentSet.has(tool.id)
                      return (
                        <article
                          key={tool.id}
                          className="group flex min-w-0 flex-col justify-between rounded-lg border border-[var(--lab-border)] bg-[var(--lab-surface)] p-4 transition-colors duration-150 hover:border-[var(--lab-accent)]"
                        >
                          <div>
                            <div className="flex items-start justify-between gap-2">
                              <div className="flex min-w-0 items-center gap-2.5">
                                <span
                                  style={{ color: tool.accentVar }}
                                  className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-[var(--lab-border)] bg-[var(--lab-raised)]"
                                >
                                  <LabToolIcon iconKey={tool.iconKey} className="h-4 w-4" />
                                </span>
                                <div className="min-w-0">
                                  <div className="flex items-center gap-2">
                                    <h4 className="truncate font-display text-[17px] font-bold tracking-[-0.02em] text-[var(--lab-text)]">
                                      {tool.name}
                                    </h4>
                                    {isRecent && (
                                      <span className="shrink-0 rounded-full border border-[var(--lab-border)] bg-[var(--lab-raised)] px-2 py-0.5 font-mono text-[10px] text-[var(--lab-text-secondary)]">
                                        Recent
                                      </span>
                                    )}
                                  </div>
                                </div>
                              </div>

                              <button
                                type="button"
                                onClick={() => handleFavoriteClick(tool.id)}
                                aria-label={
                                  isFav
                                    ? `Remove ${tool.name} from favorites`
                                    : `Add ${tool.name} to favorites`
                                }
                                aria-pressed={isFav}
                                className="inline-flex h-11 min-w-[44px] shrink-0 items-center justify-center rounded-md text-[var(--lab-text-muted)] transition-colors hover:bg-[var(--lab-raised)] hover:text-[var(--lab-warning)]"
                              >
                                <Star
                                  className={`h-4 w-4 ${
                                    isFav ? 'fill-[var(--lab-warning)] text-[var(--lab-warning)]' : ''
                                  }`}
                                  aria-hidden="true"
                                />
                              </button>
                            </div>

                            <p className="mt-2.5 font-sans text-[13.5px] leading-[1.55] text-[var(--lab-text-secondary)]">
                              {tool.description}
                            </p>

                            <div className="mt-3 flex flex-wrap gap-1.5">
                              {tool.capabilities.map((cap) => (
                                <span
                                  key={cap}
                                  className="rounded border border-[var(--lab-border)] bg-[var(--lab-canvas)] px-2 py-0.5 font-mono text-[10.5px] text-[var(--lab-text-secondary)]"
                                >
                                  {cap}
                                </span>
                              ))}
                            </div>
                          </div>

                          <div className="mt-4 flex items-center justify-between gap-2 border-t border-[var(--lab-border)] pt-3">
                            <span className="truncate font-mono text-[11px] text-[var(--lab-text-muted)]">
                              {tool.relatedProjectLabel ? `From: ${tool.relatedProjectLabel}` : tool.route}
                            </span>

                            <a
                              href={getLabRoute(tool.id)}
                              onClick={(e) => {
                                if (!isPlainLeftClick(e)) return
                                e.preventDefault()
                                onOpenView(tool.id)
                              }}
                              className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-md bg-[var(--lab-raised)] px-3.5 font-sans text-[13px] font-medium text-[var(--lab-text)] transition-colors hover:bg-[var(--lab-primary,var(--lab-vermilion))] hover:text-[var(--lab-on-primary,var(--accent-on-signal))]"
                            >
                              Open
                              <ArrowRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                            </a>
                          </div>
                        </article>
                      )
                    })}
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </section>

      {/* Accessible "How it works" disclosure */}
      <details className="group mt-7 rounded-lg border border-[var(--lab-border)] bg-[var(--lab-surface)]">
        <summary className="cursor-pointer list-none justify-between gap-4 px-5 py-3 font-sans text-[14.5px] font-semibold text-[var(--lab-text)] transition-colors duration-150 hover:text-[var(--lab-vermilion)] [&::-webkit-details-marker]:hidden">
          <span className="inline-flex items-center gap-2.5">
            <ShieldCheck className="h-4 w-4 shrink-0 text-[var(--lab-healthy)]" aria-hidden="true" />
            How these simulations work
          </span>
          <ChevronDown
            className="h-4 w-4 shrink-0 text-[var(--lab-text-secondary)] transition-transform duration-200 group-open:rotate-180"
            aria-hidden="true"
          />
        </summary>

        <div className="border-t border-[var(--lab-border)] px-5 py-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="space-y-1">
              <h3 className="font-mono text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--lab-text)]">
                Educational models
              </h3>
              <p className="font-sans text-[13px] leading-[1.55] text-[var(--lab-text-secondary)]">
                Deterministic browser-side logic demonstrates pipelines, scheduling, telemetry alerts, and cost trade-offs.
              </p>
            </div>
            <div className="space-y-1">
              <h3 className="font-mono text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--lab-text)]">
                Browser-local state
              </h3>
              <p className="font-sans text-[13px] leading-[1.55] text-[var(--lab-text-secondary)]">
                State persists only in your browser&apos;s <code className="font-mono text-[11.5px]">localStorage</code> with zero backend dependency.
              </p>
            </div>
            <div className="space-y-1">
              <h3 className="font-mono text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--lab-text)]">
                No cloud account
              </h3>
              <p className="font-sans text-[13px] leading-[1.55] text-[var(--lab-text-secondary)]">
                No sign-in, tokens, or real AWS billing — cost figures use an illustrative sample rate ledger.
              </p>
            </div>
            <div className="space-y-1">
              <h3 className="font-mono text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--lab-text)]">
                Safe to experiment
              </h3>
              <p className="font-sans text-[13px] leading-[1.55] text-[var(--lab-text-secondary)]">
                Delete pods, inject pipeline failures, or test shell commands freely without affecting any real resource.
              </p>
            </div>
          </div>
        </div>
      </details>
    </LabLayout>
  )
}
