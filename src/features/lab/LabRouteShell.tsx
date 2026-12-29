import { Suspense, lazy, useCallback, useEffect, useMemo, useState } from 'react'
import { ArrowUpRight, LogOut, RotateCcw, ShieldCheck } from 'lucide-react'
import type {
  LabActionType,
  LabRouteShellProps,
  LabToolId,
  LabView,
} from '../../types/portfolio'
import { getChallengeById } from './challenges/challengeRegistry'
import { FROM_COMMIT_TO_RECOVERY_STEPS } from './shared/labTypes'
import { LabInvalidRoute } from './LabInvalidRoute'
import { LabJourneyBar } from './LabJourneyBar'
import { LabLayout } from './LabLayout'
import type { KubernetesPendingAction } from './kubernetes/KubernetesPlayground'
import { getLabToolById, isLabToolId } from './shared/labRegistry'
import { DemoBanner } from './DemoBanner'
import { ShareSummaryModal } from './ShareSummaryModal'
import { parseShareSummary, type ShareSummaryV1 } from './shared/summaryShare'
import {
  SimulationProvider,
  useCluster,
  useLabMeta,
  useMonitoring,
  usePipeline,
} from './shared/SimulationProvider'
import type { ClusterBridge } from './terminal/kubectlAdapter'
import type { NavigationTarget } from './terminal/commandRegistry'

// Feature-level lazy code splitting: every Lab tool compiles into its own async chunk
const LazyLabHome = lazy(() =>
  import('./LabHome').then((m) => ({ default: m.LabHome })),
)
const LazyKubernetesPlayground = lazy(() =>
  import('./kubernetes/KubernetesPlayground').then((m) => ({
    default: m.KubernetesPlayground,
  })),
)
const LazyClusterCanvas = lazy(() =>
  import('./kubernetes/ClusterCanvas').then((m) => ({ default: m.ClusterCanvas })),
)
const LazyLinuxTerminal = lazy(() =>
  import('./terminal/LinuxTerminal').then((m) => ({ default: m.LinuxTerminal })),
)
const LazyPipelineSimulator = lazy(() =>
  import('./pipeline/PipelineSimulator').then((m) => ({ default: m.PipelineSimulator })),
)
const LazyMonitoringDashboard = lazy(() =>
  import('./monitoring/MonitoringDashboard').then((m) => ({
    default: m.MonitoringDashboard,
  })),
)
const LazyAwsCostEstimator = lazy(() =>
  import('./aws-cost/AwsCostEstimator').then((m) => ({ default: m.AwsCostEstimator })),
)
const LazyArchitectureStudio = lazy(() =>
  import('./architecture/ArchitectureStudio').then((m) => ({
    default: m.ArchitectureStudio,
  })),
)
const LazyChallengeCenter = lazy(() =>
  import('./challenges/ChallengeCenter').then((m) => ({ default: m.ChallengeCenter })),
)
const LazyTechnologyExplorer = lazy(() =>
  import('./technology/TechnologyExplorer').then((m) => ({
    default: m.TechnologyExplorer,
  })),
)

function ToolLoadingState({ label }: { label: string }) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex min-h-[320px] items-center justify-center rounded-xl border border-[var(--lab-border)] bg-[var(--lab-surface)] px-6 py-12"
    >
      <div className="inline-flex items-center gap-3 font-mono text-[13px] text-[var(--lab-text-secondary)]">
        <span
          aria-hidden="true"
          className="h-2.5 w-2.5 animate-pulse rounded-full bg-[var(--lab-vermilion)]"
        />
        <span>{label}</span>
      </div>
    </div>
  )
}

function RouteLoadingState({ label }: { label: string }) {
  return (
    <main
      id="lab-main-content"
      tabIndex={-1}
      className="min-h-[70vh] bg-[var(--lab-canvas)] px-4 py-12 text-[var(--lab-text)] outline-none sm:px-6 lg:px-7"
    >
      <div className="mx-auto max-w-[1360px]">
        <ToolLoadingState label={label} />
      </div>
    </main>
  )
}

function getRelatedToolForView(view: LabToolId): { view: LabToolId; label: string } {
  switch (view) {
    case 'pipeline':
      return { view: 'kubernetes', label: 'Kubernetes' }
    case 'kubernetes':
      return { view: 'monitoring', label: 'Monitoring' }
    case 'terminal':
      return { view: 'kubernetes', label: 'Cluster UI' }
    case 'monitoring':
      return { view: 'kubernetes', label: 'Kubernetes' }
    case 'architecture':
      return { view: 'aws-cost', label: 'Cost Estimator' }
    case 'aws-cost':
      return { view: 'architecture', label: 'Compare Arch' }
    case 'challenges':
      return { view: 'pipeline', label: 'Pipeline' }
    case 'technology':
      return { view: 'challenges', label: 'Challenges' }
  }
}

function LabRouteShellInner({
  view,
  invalidPath,
  demoMode,
  initialTab,
  initialArchId: _initialArchId,
  pendingAction,
  onConsumePendingAction,
  onSelectView,
  onBackHome,
  onNavigateHome,
  onOpenCaseStudy,
  onSetTheme,
  onCycleTheme,
  resolvedTheme,
  onSetMotionMode,
  onOpenCommandPalette,
  reducedMotion,
}: LabRouteShellProps) {
  const { state: cluster, dispatch: dispatchCluster, metrics, getYaml, resetCluster } = useCluster()
  const {
    pipeline,
    dispatchPipeline,
    deployPipelineToCluster,
    rollbackFromPipeline,
    resetPipeline,
  } = usePipeline()
  const {
    monitoring,
    dispatchMonitoring,
    triggerClusterScenario,
    resetMonitoring,
  } = useMonitoring()
  const labMeta = useLabMeta()
  const {
    lastOpenedTool,
    lastToolActivity,
    recentTools,
    favoriteTools,
    recordToolOpened,
    toggleFavoriteTool,
    infraConfig,
    setInfraConfig,
    resetInfraConfig,
    journey,
    startJourney,
    setJourneyStep,
    setJourneyMode,
    exitJourney,
    restartJourney,
    completedChallengeIds,
    activeChallengeId,
    activeChallengeEvaluation,
    startChallengeSession,
    exitChallengeSession,
    resetChallengeSession,
    recordChallengeCommand,
    recordChallengeArchCompare,
    recordChallengeCostEvaluated,
    resetLearningProgress,
    resetSharedEnvironment,
    liveSummary,
  } = labMeta
  const demoMeta = (
    labMeta as typeof labMeta & {
      demoState?: { active?: boolean; status?: string }
      demo?: { active?: boolean; status?: string }
    }
  )
  const isDemoActive = Boolean(
    demoMeta.demoState?.active ||
      (demoMeta.demoState?.status && demoMeta.demoState.status !== 'idle') ||
      demoMeta.demo?.active ||
      (demoMeta.demo?.status && demoMeta.demo.status !== 'idle'),
  )

  const [focusMode, setFocusMode] = useState(false)
  const [importedShare, setImportedShare] = useState<{
    open: boolean
    summary: ShareSummaryV1 | null
    error: string | null
  }>({ open: false, summary: null, error: null })

  const {
    prepareDemo,
    shareSummaryOpen,
    shareSummaryInput,
    closeShareSummary,
    setDemoNavigateHandler,
  } = labMeta

  // Bind navigation handler for automated 90s demo
  useEffect(() => {
    setDemoNavigateHandler((nextView) => onSelectView(nextView))
    return () => setDemoNavigateHandler(null)
  }, [setDemoNavigateHandler, onSelectView])

  // Prepare isolated demo session when URL requests ?demo=recruiter (never auto-starts)
  useEffect(() => {
    if (demoMode === 'recruiter' && !invalidPath && !isDemoActive) {
      prepareDemo('recruiter', false, {
        onNavigateTool: (nextView) => onSelectView(nextView),
        reducedMotion,
      })
    }
  }, [demoMode, invalidPath, isDemoActive, prepareDemo, onSelectView, reducedMotion])

  // Safely parse read-only shared summary URL fragments (#summary=v1:...) without mutating state
  useEffect(() => {
    if (typeof window === 'undefined') return
    const checkHash = () => {
      const hash = window.location.hash
      if (!hash || !hash.includes('summary=')) return
      const parsed = parseShareSummary(hash)
      if (parsed.status === 'valid') {
        setImportedShare({ open: true, summary: parsed.summary, error: null })
      } else if (parsed.status === 'error') {
        setImportedShare({ open: true, summary: null, error: parsed.reason })
      }
    }
    checkHash()
    window.addEventListener('hashchange', checkHash)
    return () => window.removeEventListener('hashchange', checkHash)
  }, [])

  // Only record individual tool visits — visiting /lab overview NEVER overwrites lastOpenedTool
  useEffect(() => {
    if (!invalidPath && isLabToolId(view)) {
      recordToolOpened(view)
    }
  }, [view, invalidPath, recordToolOpened])

  // Exit focus mode on route change
  useEffect(() => {
    setFocusMode(false)
  }, [view])

  // Consume cross-tool / command-palette pending actions
  useEffect(() => {
    if (!pendingAction || invalidPath) return
    if (pendingAction === 'start-journey') {
      startJourney('recruiter')
      onConsumePendingAction?.()
    } else if (pendingAction === 'run-pipeline' && view === 'pipeline') {
      dispatchPipeline({ type: 'RUN_PIPELINE' })
      onConsumePendingAction?.()
    } else if (pendingAction === 'open-incident-monitoring' && view === 'monitoring') {
      dispatchMonitoring({ type: 'SET_SCENARIO', scenario: 'traffic-spike' })
      onConsumePendingAction?.()
    }
  }, [
    pendingAction,
    invalidPath,
    view,
    startJourney,
    dispatchPipeline,
    dispatchMonitoring,
    onConsumePendingAction,
  ])

  const clusterBridge: ClusterBridge = useMemo(
    () => ({
      state: cluster,
      dispatch: (action) => dispatchCluster(action),
      generateYaml: (resource) => getYaml(resource),
    }),
    [cluster, dispatchCluster, getYaml],
  )

  const handleTerminalNavigate = useCallback(
    (target: NavigationTarget) => {
      switch (target) {
        case 'home':
          onNavigateHome('#top')
          break
        case 'projects':
          onNavigateHome('#work')
          break
        case 'education':
          onNavigateHome('#education')
          break
        case 'contact':
          onNavigateHome('#contact')
          break
        case 'eks':
          onOpenCaseStudy('devsecops-on-eks', { node: 'source' })
          break
        case 'aws':
          onOpenCaseStudy('three-tier-aws', { node: 'ingress' })
          break
        case 'kubernetes':
          onSelectView('kubernetes')
          break
        case 'pipeline':
          onSelectView('pipeline')
          break
        case 'monitoring':
          onSelectView('monitoring')
          break
        case 'architecture':
          onSelectView('architecture')
          break
        case 'cost':
          onSelectView('aws-cost')
          break
        case 'challenges':
          onSelectView('challenges')
          break
        case 'technology':
          onSelectView('technology')
          break
        case 'lab':
          onSelectView('home')
          break
        case 'github':
          window.open('https://github.com/mayurpatil0708', '_blank', 'noopener,noreferrer')
          break
      }
    },
    [onNavigateHome, onOpenCaseStudy, onSelectView],
  )

  const handleToggleMotion = useCallback(() => {
    onSetMotionMode(reducedMotion ? 'full' : 'reduced')
  }, [onSetMotionMode, reducedMotion])

  const handleSelectLabView = useCallback(
    (next: LabView, action?: LabActionType) => {
      onSelectView(next, action)
    },
    [onSelectView],
  )

  const activeChallengeDef = activeChallengeId ? getChallengeById(activeChallengeId) : undefined

  const headerBanner = useMemo(() => {
    // Never stack LabJourneyBar simultaneously with an active Demo bar
    const showJourney = journey.active && !journey.dismissed && !isDemoActive
    if (!isDemoActive && !showJourney && !activeChallengeDef) return undefined

    return (
      <div className="divide-y divide-[var(--lab-border)]">
        {isDemoActive ? (
          <DemoBanner
            onOpenTool={(next) => handleSelectLabView(next)}
            onOpenCaseStudy={(slug) => onOpenCaseStudy(slug)}
            onStartEngineerMode={() => {
              labMeta.exitDemo()
              startJourney('engineer')
              handleSelectLabView('pipeline')
            }}
            reducedMotion={reducedMotion}
          />
        ) : null}

        {activeChallengeDef ? (
          <div
            role="region"
            aria-label="Active isolated challenge session"
            className="mx-auto flex w-full max-w-[1360px] flex-wrap items-center justify-between gap-2 px-4 py-2 text-[12.5px] sm:px-6 lg:px-7"
          >
            <div className="flex min-w-0 items-center gap-2">
              <ShieldCheck className="h-4 w-4 shrink-0 text-[var(--lab-healthy)]" aria-hidden="true" />
              <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--lab-healthy)]">
                Isolated Challenge Session
              </span>
              <span className="truncate font-sans font-medium text-[var(--lab-text)]">
                {activeChallengeDef.title}
              </span>
              {activeChallengeEvaluation?.passed ? (
                <span className="rounded-full bg-[color-mix(in_srgb,var(--lab-healthy)_18%,transparent)] px-2 py-0.5 font-mono text-[10.5px] font-semibold text-[var(--lab-healthy)]">
                  Completed
                </span>
              ) : null}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onSelectView('challenges')}
                className="inline-flex min-h-[32px] items-center rounded border border-[var(--lab-border)] bg-[var(--lab-surface)] px-2.5 font-mono text-[11px] text-[var(--lab-text)] hover:border-[var(--lab-k8s-blue)]"
              >
                View Checklist
              </button>
              <button
                type="button"
                onClick={exitChallengeSession}
                className="inline-flex min-h-[32px] items-center gap-1 rounded border border-[var(--lab-border)] bg-[var(--lab-surface)] px-2.5 font-mono text-[11px] text-[var(--lab-text-secondary)] hover:border-[var(--lab-vermilion)] hover:text-[var(--lab-text)]"
              >
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Exit & Restore Workspace</span>
              </button>
            </div>
          </div>
        ) : null}

        {showJourney ? (
          <LabJourneyBar
            journey={journey}
            onSelectStep={setJourneyStep}
            onChangeMode={setJourneyMode}
            onOpenTool={handleSelectLabView}
            onExit={exitJourney}
            onRestart={restartJourney}
            reducedMotion={reducedMotion}
          />
        ) : null}
      </div>
    )
  }, [
    journey,
    isDemoActive,
    activeChallengeDef,
    activeChallengeEvaluation?.passed,
    onSelectView,
    onOpenCaseStudy,
    labMeta,
    startJourney,
    exitChallengeSession,
    setJourneyStep,
    setJourneyMode,
    handleSelectLabView,
    exitJourney,
    restartJourney,
    reducedMotion,
  ])

  if (invalidPath) {
    return (
      <LabInvalidRoute
        invalidPath={invalidPath}
        onSelectView={handleSelectLabView}
        onBackHome={onBackHome}
        onOpenCommandPalette={onOpenCommandPalette}
        onToggleTheme={onCycleTheme}
        resolvedTheme={resolvedTheme}
        onToggleMotion={handleToggleMotion}
        reducedMotion={reducedMotion}
      />
    )
  }

  const shareModals = (
    <>
      <ShareSummaryModal
        open={shareSummaryOpen}
        mode="export"
        input={shareSummaryInput}
        basePath={
          view === 'aws-cost'
            ? '/lab/aws-cost'
            : view === 'architecture'
              ? '/lab/architecture'
              : '/lab'
        }
        onClose={closeShareSummary}
      />

      <ShareSummaryModal
        open={importedShare.open}
        mode="imported"
        importedSummary={importedShare.summary}
        importError={importedShare.error}
        onClose={() => {
          setImportedShare({ open: false, summary: null, error: null })
          if (typeof window !== 'undefined' && window.location.hash.includes('summary=')) {
            window.history.replaceState(
              null,
              '',
              `${window.location.pathname}${window.location.search}`,
            )
          }
        }}
        onTryScenario={(targetView) => {
          if (typeof window !== 'undefined' && window.location.hash.includes('summary=')) {
            window.history.replaceState(
              null,
              '',
              `${window.location.pathname}${window.location.search}`,
            )
          }
          handleSelectLabView(targetView)
        }}
      />
    </>
  )

  if (view === 'home') {
    return (
      <>
        <Suspense fallback={<RouteLoadingState label="Loading Engineering Lab overview..." />}>
          <LazyLabHome
            onOpenView={handleSelectLabView}
            onBackHome={onBackHome}
            reducedMotion={reducedMotion}
            liveSummary={liveSummary}
            lastOpenedTool={lastOpenedTool}
            lastToolActivity={lastToolActivity}
            recentTools={recentTools}
            favorites={favoriteTools}
            onToggleFavorite={toggleFavoriteTool}
            onResetSharedLab={resetSharedEnvironment}
            onStartJourney={(mode) => {
              startJourney(mode)
              handleSelectLabView('pipeline')
            }}
            journeyActive={journey.active && !journey.dismissed}
            journeyStep={journey.step}
            onResumeJourney={() => {
              const targetStep = journey.step
              const stepDef = FROM_COMMIT_TO_RECOVERY_STEPS.find((s) => s.step === targetStep)
              startJourney(journey.mode)
              setJourneyStep(targetStep)
              handleSelectLabView(stepDef?.tool ?? 'pipeline')
            }}
          />
        </Suspense>
        {shareModals}
      </>
    )
  }

  const toolMeta = getLabToolById(view)
  const related = getRelatedToolForView(view)

  const handleResetCurrentTool = () => {
    switch (view) {
      case 'kubernetes':
        resetCluster()
        break
      case 'pipeline':
        resetPipeline()
        break
      case 'monitoring':
        resetMonitoring()
        break
      case 'aws-cost':
        resetInfraConfig()
        break
      case 'challenges':
        resetLearningProgress()
        break
      default:
        resetSharedEnvironment()
        break
    }
  }

  const contextSummary =
    view === 'kubernetes' || view === 'terminal' || view === 'monitoring'
      ? `${metrics.ready}/${metrics.desired} ready · ${cluster.activeVersion}`
      : view === 'pipeline'
        ? `${pipeline.runStatus} · ${pipeline.releaseVersion}`
        : view === 'challenges'
          ? `${completedChallengeIds.length}/${liveSummary.totalChallenges} done`
          : view === 'aws-cost'
            ? `${infraConfig.region} · sample USD`
            : undefined

  const renderToolContent = () => {
    switch (view) {
      case 'kubernetes': {
        const k8sPending: KubernetesPendingAction | undefined =
          pendingAction === 'start-k8s-tour' ||
          pendingAction === 'simulate-pod-recovery' ||
          pendingAction === 'simulate-rolling-update' ||
          pendingAction === 'reset-k8s'
            ? pendingAction
            : undefined

        return (
          <Suspense fallback={<ToolLoadingState label="Loading Kubernetes Playground..." />}>
            <LazyKubernetesPlayground
              reducedMotion={reducedMotion}
              pendingAction={k8sPending}
              onConsumePendingAction={onConsumePendingAction}
              onOpenTool={(tool) => handleSelectLabView(tool)}
            />
          </Suspense>
        )
      }

      case 'terminal': {
        const focusHelp = pendingAction === 'explore-linux-commands'
        return (
          <Suspense fallback={<ToolLoadingState label="Loading Linux Terminal..." />}>
            <LazyLinuxTerminal
              clusterBridge={clusterBridge}
              onNavigate={handleTerminalNavigate}
              onSetTheme={onSetTheme}
              onSetMotionMode={onSetMotionMode}
              reducedMotion={reducedMotion}
              initialFocusHelp={focusHelp}
              onCommandExecuted={(cmd, code) => recordChallengeCommand(cmd, code)}
              renderClusterPanel={() => (
                <div className="flex h-full flex-col gap-3 rounded-lg border border-[var(--lab-border)] bg-[var(--lab-surface)] p-3 sm:p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--lab-border)] pb-2.5">
                    <div>
                      <div className="font-mono text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--lab-k8s-blue)]">
                        Live Shared Cluster · {cluster.clusterName}
                      </div>
                      <p className="font-mono text-[11px] text-[var(--lab-text-secondary)]">
                        {metrics.ready}/{metrics.desired} Ready · {cluster.activeVersion}
                        {cluster.rolloutStatus !== 'idle' ? ` · ${cluster.rolloutStatus}` : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={resetCluster}
                        aria-label="Reset shared cluster simulation"
                        className="inline-flex min-h-[38px] items-center gap-1 rounded-md border border-[var(--lab-border)] bg-[var(--lab-raised)] px-2.5 font-mono text-[11px] text-[var(--lab-text-secondary)] transition-colors hover:border-[var(--lab-vermilion)] hover:text-[var(--lab-text)]"
                      >
                        <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Reset</span>
                      </button>
                      <a
                        href="/lab/kubernetes"
                        onClick={(e) => {
                          if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return
                          e.preventDefault()
                          handleSelectLabView('kubernetes')
                        }}
                        className="inline-flex min-h-[38px] items-center gap-1 rounded-md border border-[var(--lab-border)] bg-[var(--lab-interactive)] px-2.5 font-sans text-[12px] font-medium text-[var(--lab-text)] transition-colors hover:border-[var(--lab-k8s-blue)]"
                      >
                        <span>Full UI</span>
                        <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </a>
                    </div>
                  </div>
                  <Suspense fallback={<ToolLoadingState label="Loading cluster diagram..." />}>
                    <LazyClusterCanvas
                      state={cluster}
                      metrics={metrics}
                      selectedResource={cluster.selectedResource}
                      onSelectResource={(resource) =>
                        dispatchCluster({ type: 'SELECT_RESOURCE', resource })
                      }
                      onDeletePod={(pod) =>
                        dispatchCluster({ type: 'DELETE_POD', podIdOrName: pod.name })
                      }
                      compact
                      reducedMotion={reducedMotion}
                    />
                  </Suspense>
                </div>
              )}
            />
          </Suspense>
        )
      }

      case 'pipeline':
        return (
          <Suspense fallback={<ToolLoadingState label="Loading CI/CD Pipeline Simulator..." />}>
            <LazyPipelineSimulator
              state={pipeline}
              dispatch={dispatchPipeline}
              clusterReadySummary={{
                ready: metrics.ready,
                desired: metrics.desired,
                version: cluster.activeVersion,
                rolloutStatus: cluster.rolloutStatus,
              }}
              onDeployToKubernetes={deployPipelineToCluster}
              onRollbackKubernetes={rollbackFromPipeline}
              onOpenTool={handleSelectLabView}
              reducedMotion={reducedMotion}
            />
          </Suspense>
        )

      case 'monitoring':
        return (
          <Suspense fallback={<ToolLoadingState label="Loading Monitoring Dashboard..." />}>
            <LazyMonitoringDashboard
              state={monitoring}
              dispatch={dispatchMonitoring}
              clusterState={cluster}
              metrics={metrics}
              onOpenTool={handleSelectLabView}
              onTriggerClusterScenario={triggerClusterScenario}
              reducedMotion={reducedMotion}
            />
          </Suspense>
        )

      case 'aws-cost':
        return (
          <Suspense fallback={<ToolLoadingState label="Loading AWS Cost Estimator..." />}>
            <LazyAwsCostEstimator
              config={infraConfig}
              onChangeConfig={(next) => setInfraConfig(next, true)}
              onOpenArchitecture={() => handleSelectLabView('architecture')}
              onEstimateEvaluated={(usd) => recordChallengeCostEvaluated(usd)}
              onShareEstimate={(monthlyUsd) =>
                labMeta.openShareSummary({
                  source: 'aws-cost',
                  scenarioLabel: `AWS Cost Estimate (${infraConfig.region})`,
                  architectureId: infraConfig.sourceArchitectureId,
                  region: infraConfig.region,
                  monthlyCostUsd: monthlyUsd,
                  currency: 'USD',
                  pricingNote:
                    'Illustrative sample AWS pricing ledger — not a live AWS billing quote.',
                })
              }
              reducedMotion={reducedMotion}
            />
          </Suspense>
        )

      case 'architecture':
        return (
          <Suspense fallback={<ToolLoadingState label="Loading Architecture Comparison Studio..." />}>
            <LazyArchitectureStudio
              initialConfig={infraConfig}
              initialTab={initialTab === 'terraform' ? 'terraform' : 'compare'}
              onOpenInCostEstimator={(config) => {
                setInfraConfig(config, false)
                handleSelectLabView('aws-cost')
              }}
              onCompareEvaluated={recordChallengeArchCompare}
              onOpenCaseStudy={(slug) => onOpenCaseStudy(slug)}
              reducedMotion={reducedMotion}
            />
          </Suspense>
        )

      case 'challenges':
        return (
          <Suspense fallback={<ToolLoadingState label="Loading DevOps Challenge Center..." />}>
            <LazyChallengeCenter
              completedIds={completedChallengeIds}
              activeChallengeId={activeChallengeId}
              activeChecklist={activeChallengeEvaluation}
              onStartChallenge={(ch) => {
                startChallengeSession(ch)
                handleSelectLabView(ch.startTool)
              }}
              onExitChallenge={exitChallengeSession}
              onResetChallenge={resetChallengeSession}
              onResetAllProgress={resetLearningProgress}
              onOpenTool={handleSelectLabView}
              reducedMotion={reducedMotion}
            />
          </Suspense>
        )

      case 'technology':
        return (
          <Suspense fallback={<ToolLoadingState label="Loading Technology Explorer..." />}>
            <LazyTechnologyExplorer
              onOpenCaseStudy={(slug, node) => onOpenCaseStudy(slug, { node })}
              onOpenLabTool={handleSelectLabView}
              reducedMotion={reducedMotion}
            />
          </Suspense>
        )
    }
  }

  return (
    <>
      <LabLayout
        activeView={view}
        title={toolMeta.name}
        subtitle={toolMeta.description}
        contextSummary={contextSummary}
        onSelectView={handleSelectLabView}
        onBackHome={onBackHome}
        onOpenCommandPalette={onOpenCommandPalette}
        onToggleTheme={onCycleTheme}
        resolvedTheme={resolvedTheme}
        onToggleMotion={handleToggleMotion}
        reducedMotion={reducedMotion}
        onResetTool={
          view === 'technology' ? undefined : handleResetCurrentTool
        }
        resetLabel={view === 'challenges' ? 'Clear Progress' : 'Reset'}
        relatedView={related.view}
        relatedLabel={related.label}
        focusMode={focusMode}
        onToggleFocusMode={() => setFocusMode((prev) => !prev)}
        headerBanner={headerBanner}
      >
        {renderToolContent()}
      </LabLayout>

      {shareModals}
    </>
  )
}

export function LabRouteShell(props: LabRouteShellProps) {
  return (
    <div className="lab-workspace">
      <SimulationProvider activeView={props.view}>
        <LabRouteShellInner {...props} />
      </SimulationProvider>
    </div>
  )
}

export default LabRouteShell
