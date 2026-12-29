import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
  type Dispatch,
  type ReactNode,
} from 'react'
import type { LabLiveSummary, LabToolId, LabView } from '../../../types/portfolio'
import {
  clusterReducer,
  createInitialClusterState,
  generateYaml,
  getClusterMetrics,
} from '../kubernetes/simulationEngine.ts'
import {
  buildPipelineSharedEvent,
  createInitialPipelineState,
  pipelineReducer,
  type PipelineAction,
} from '../pipeline/pipelineEngine.ts'
import {
  computeMetricPoint,
  createInitialMonitoringState,
  evaluateAlerts,
  monitoringReducer,
  type MonitoringAction,
} from '../monitoring/monitoringEngine.ts'
import {
  createInitialChallengeBaseline,
  evaluateChallenge,
  type ChallengeBaseline,
  type ChallengeEvaluationResult,
} from '../challenges/challengeEvaluator.ts'
import {
  CHALLENGE_REGISTRY,
  getChallengeById,
  migrateLegacyChallengeIds,
} from '../challenges/challengeRegistry.ts'
import {
  loadLabEnvelope,
  mergeLabEnvelope,
  resetAllLabStorage,
  resetClusterStorage,
  resetK8sChallengesStorage,
  resetLearningProgressStorage,
  validateLabEnvelope,
} from './persistence.ts'
import { COST_PRESETS } from '../aws-cost/pricingData.ts'
import {
  DEFAULT_SHARED_INFRA_CONFIG,
  FROM_COMMIT_TO_RECOVERY_STEPS,
  type ChallengeDefinition,
  type InfraArchId,
  type JourneyPanelId,
  type JourneyProgressEnvelope,
  type JourneyState,
  type JourneyStepStatus,
  type LabEventType,
  type MonitoringScenarioId,
  type MonitoringState,
  type PipelineStageId,
  type PipelineState,
  type SharedInfraConfig,
  type SharedLabEvent,
} from './labTypes.ts'
import {
  computeJourneySummary,
  evaluateJourneyStep,
  type JourneySummary,
} from './journeyEngine.ts'
import { buildTimelineFromSources } from './timelineEngine.ts'
import {
  DEFAULT_DEMO_STATE,
  buildDemoStateAtScene,
  createBrowserDemoClock,
  createDemoRunner,
  getDemoSceneTool,
  type DemoClock,
  type DemoPlaybackStatus,
  type DemoRunner,
  type DemoState,
  type DemoTerminalFeedEntry,
} from './demoController.ts'
import { isLabToolId } from './labRegistry.ts'
import {
  ALL_INCIDENT_IDS,
  LAB_STORAGE_KEY,
  createDefaultIncidentAttempts,
  type ClusterMetrics,
  type ClusterState,
  type DbConnectivityIncidentState,
  type IncidentAttemptState,
  type IncidentId,
  type PodVersion,
  type SelectedResourceRef,
  type SimAction,
  type SimSpeed,
  type TimelineEvent,
} from './simulationTypes.ts'

const MAX_SHARED_EVENTS = 200
const MAX_RECENT_TOOLS = 6

const SPEED_INTERVAL_MS: Record<SimSpeed, number> = {
  0.5: 2200,
  1: 1100,
  2: 550,
}

const DEFAULT_JOURNEY_STATE: JourneyState = {
  active: false,
  mode: 'recruiter',
  step: 1,
  dismissed: false,
  stepStatuses: {},
}

export type { DemoPlaybackStatus, DemoState, DemoTerminalFeedEntry }

export type ShareSummarySource =
  | 'journey'
  | 'demo'
  | 'challenge'
  | 'aws-cost'
  | 'architecture'
  | 'lab'

export interface ShareSummaryInput {
  source: ShareSummarySource | string
  scenarioLabel: string
  architectureId?: InfraArchId
  region?: SharedInfraConfig['region']
  monthlyCostUsd?: number
  currency?: 'USD' | 'INR'
  pricingNote?: string
  pipelineStatus?: string
  releaseVersion?: PodVersion
  readyReplicas?: number
  desiredReplicas?: number
  activeAlerts?: number
  incidentOutcome?: string
  ttrSec?: number
  completedChallengeCount?: number
  [key: string]: unknown
}

export interface JourneyPanelRequest {
  step: number
  panel: JourneyPanelId
  nonce: number
}

const DEFAULT_DB_CONNECTIVITY_STATE: DbConnectivityIncidentState = {
  routePrivateToIsolated: true,
  allowedPort: null,
  sourceSg: 'sg-stale-bastion',
  appHealthStatus: 'timeout',
}

function isIncidentConditionFailing(
  id: IncidentId,
  cluster: ClusterState,
  metrics: ClusterMetrics,
  monitoring: MonitoringState,
  dbConnectivity: DbConnectivityIncidentState,
): boolean {
  switch (id) {
    case 'db-connectivity':
      return dbConnectivity.appHealthStatus !== 'connected'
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

function isIncidentConditionHealthy(
  id: IncidentId,
  cluster: ClusterState,
  metrics: ClusterMetrics,
  monitoring: MonitoringState,
  dbConnectivity: DbConnectivityIncidentState,
): boolean {
  switch (id) {
    case 'db-connectivity':
      return dbConnectivity.appHealthStatus === 'connected'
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

function isValidImageTagForRecovery(imageTag: string): boolean {
  const tag = imageTag.trim().toLowerCase()
  return Boolean(
    tag &&
      !/\s/.test(tag) &&
      tag.includes(':') &&
      !tag.endsWith(':') &&
      !tag.includes('typo') &&
      !tag.includes('v99') &&
      !tag.includes('invalid') &&
      !tag.includes('missing'),
  )
}

export interface ClusterContextValue {
  state: ClusterState
  dispatch: Dispatch<SimAction>
  metrics: ClusterMetrics
  getYaml: (resource?: SelectedResourceRef | null) => string
  resetCluster: () => void
}

export interface PipelineContextValue {
  pipeline: PipelineState
  dispatchPipeline: Dispatch<PipelineAction>
  deployPipelineToCluster: (config: {
    version: PodVersion
    imageTag: string
    failReadiness: boolean
  }) => void
  rollbackFromPipeline: () => void
  resetPipeline: () => void
}

export interface MonitoringContextValue {
  monitoring: MonitoringState
  dispatchMonitoring: Dispatch<MonitoringAction>
  triggerClusterScenario: (scenario: MonitoringScenarioId) => void
  resetMonitoring: () => void
}

export interface LabMetaContextValue {
  lastOpenedTool: LabToolId | null
  lastToolActivity: Record<string, string>
  recentTools: LabToolId[]
  favoriteTools: LabToolId[]
  recordToolOpened: (tool: LabToolId) => void
  setLastOpenedLab: (lab: LabView) => void
  recordToolActivity: (tool: LabToolId, message: string) => void
  toggleFavoriteTool: (tool: LabToolId) => void
  sharedEvents: SharedLabEvent[]
  pushSharedEvent: (
    event: Omit<SharedLabEvent, 'id' | 'simTime'> & { simTime?: number },
  ) => void
  infraConfig: SharedInfraConfig
  setInfraConfig: (config: SharedInfraConfig, markEdited?: boolean) => void
  resetInfraConfig: () => void
  journey: JourneyState
  stepStatuses: Record<string, JourneyStepStatus>
  activeJourneyPanelRequest: JourneyPanelRequest | null
  clearJourneyPanelRequest: () => void
  journeySummaryOpen: boolean
  journeySummary: JourneySummary
  openJourneySummary: () => void
  closeJourneySummary: () => void
  finishJourney: () => void
  startJourney: (mode?: 'recruiter' | 'engineer') => void
  navigateJourneyStep: (step: number, onOpenTool?: (view: LabView) => void) => void
  setJourneyStep: (step: number) => void
  setJourneyMode: (mode: 'recruiter' | 'engineer') => void
  exitJourney: () => void
  restartJourney: (modeOverride?: 'recruiter' | 'engineer') => void
  timelineEvents: TimelineEvent[]
  demoState: DemoState
  demoSummaryOpen: boolean
  openDemoSummary: () => void
  closeDemoSummary: () => void
  prepareDemo: (
    mode: 'recruiter',
    autoStart: boolean,
    options?: {
      onNavigateTool?: (view: LabView) => void
      reducedMotion?: boolean
      clock?: DemoClock
    },
  ) => void
  startDemo: (reducedMotion?: boolean) => void
  pauseDemo: () => void
  resumeDemo: (reducedMotion?: boolean) => void
  nextDemoScene: (reducedMotion?: boolean) => void
  prevDemoScene: (reducedMotion?: boolean) => void
  seekDemoScene: (sceneIndex: number, resumeAfterSeek?: boolean, reducedMotion?: boolean) => void
  retryDemoScene: (reducedMotion?: boolean) => void
  pauseDemoForManualAction: () => void
  setDemoNavigateHandler: (handler: ((view: LabView) => void) | null) => void
  exitDemo: () => void
  demoTerminalFeed: DemoTerminalFeedEntry[]
  pushDemoTerminalCommand: (command: string) => void
  clearDemoTerminalFeed: () => void
  openShareSummary: (input?: ShareSummaryInput) => void
  clearShareSummaryRequest: () => void
  shareSummaryRequest: ShareSummaryInput | null
  shareSummaryOpen: boolean
  shareSummaryInput: ShareSummaryInput | null
  closeShareSummary: () => void
  dbConnectivityIncident: DbConnectivityIncidentState
  updateDbConnectivityIncident: (patch: Partial<DbConnectivityIncidentState>) => void
  incidentAttempts: Record<IncidentId, IncidentAttemptState>
  selectedIncidentId: IncidentId
  setSelectedIncidentId: (id: IncidentId) => void
  incidentHintsShown: Record<string, number>
  revealIncidentHint: (id: IncidentId) => void
  startIncidentAttempt: (id: IncidentId) => void
  resetIncidentAttempt: (id: IncidentId) => void
  completedChallengeIds: string[]
  completedChallenges: string[]
  activeChallengeId: string | null
  activeChallengeEvaluation: ChallengeEvaluationResult | null
  startChallengeSession: (challenge: ChallengeDefinition) => void
  exitChallengeSession: () => void
  resetChallengeSession: (challenge: ChallengeDefinition) => void
  markChallengeComplete: (id: string) => void
  recordChallengeCommand: (command: string, exitCode?: number) => void
  recordChallengeArchCompare: (
    archA: InfraArchId,
    archB: InfraArchId,
    failureScenario: string,
  ) => void
  recordChallengeCostEvaluated: (monthlyUsd: number) => void
  recordChallengePipelineInspected: (stageId: PipelineStageId) => void
  resetChallenges: () => void
  resetLearningProgress: () => void
  resetSharedEnvironment: () => void
  resetAllLab: () => void
  guidedTourOpen: boolean
  setGuidedTourOpen: (open: boolean) => void
  liveSummary: LabLiveSummary
}

export interface SimulationContextValue extends ClusterContextValue {
  completedChallenges: string[]
  completedChallengeIds: string[]
  markChallengeComplete: (id: string) => void
  resetChallenges: () => void
  lastOpenedLab: LabView
  setLastOpenedLab: (lab: LabView) => void
  resetAllLab: () => void
  guidedTourOpen: boolean
  setGuidedTourOpen: (open: boolean) => void
  demoState: DemoState
  demoTerminalFeed: DemoTerminalFeedEntry[]
  pushDemoTerminalCommand: (command: string) => void
  prepareDemo: LabMetaContextValue['prepareDemo']
  startDemo: LabMetaContextValue['startDemo']
  pauseDemo: LabMetaContextValue['pauseDemo']
  resumeDemo: LabMetaContextValue['resumeDemo']
  nextDemoScene: LabMetaContextValue['nextDemoScene']
  prevDemoScene: LabMetaContextValue['prevDemoScene']
  seekDemoScene: LabMetaContextValue['seekDemoScene']
  retryDemoScene: LabMetaContextValue['retryDemoScene']
  exitDemo: LabMetaContextValue['exitDemo']
  pauseDemoForManualAction: LabMetaContextValue['pauseDemoForManualAction']
  dbConnectivityIncident: DbConnectivityIncidentState
  updateDbConnectivityIncident: (patch: Partial<DbConnectivityIncidentState>) => void
  openShareSummary: (input?: ShareSummaryInput) => void
  clearShareSummaryRequest: () => void
  shareSummaryRequest: ShareSummaryInput | null
}

const ClusterContext = createContext<ClusterContextValue | null>(null)
const PipelineContext = createContext<PipelineContextValue | null>(null)
const MonitoringContext = createContext<MonitoringContextValue | null>(null)
const LabMetaContext = createContext<LabMetaContextValue | null>(null)

interface WorkspaceSnapshot {
  cluster: ClusterState
  pipeline: PipelineState
  monitoring: MonitoringState
  infraConfig: SharedInfraConfig
  sharedEvents: SharedLabEvent[]
  dbConnectivityIncident: DbConnectivityIncidentState
  incidentAttempts: Record<IncidentId, IncidentAttemptState>
}

function runRecruiterStateForStep(targetStep: number): {
  cluster: ClusterState
  pipeline: PipelineState
  monitoring: MonitoringState
  sharedEvents: SharedLabEvent[]
} {
  let nextCluster = createInitialClusterState()
  let nextPipeline = createInitialPipelineState()
  let nextMonitoring = makeSeedMonitoringPoints(nextCluster, 'normal')
  const events: SharedLabEvent[] = []
  let evtSeq = 1
  const addEvt = (
    source: LabToolId,
    type: LabEventType,
    resource: string,
    description: string,
    simTime = nextCluster.tick,
  ) => {
    events.push({
      id: `jrn-evt-${evtSeq++}`,
      simTime,
      source,
      type,
      resource,
      description,
    })
  }

  // Step 1: Arm release/v2, v2, quality-gate-failure
  nextPipeline = pipelineReducer(nextPipeline, { type: 'SET_BRANCH', branch: 'release/v2' })
  nextPipeline = pipelineReducer(nextPipeline, { type: 'SET_VERSION', version: 'v2' })
  nextPipeline = pipelineReducer(nextPipeline, {
    type: 'SET_SCENARIO',
    scenario: 'quality-gate-failure',
  })

  if (targetStep >= 2) {
    // Step 2: Run pipeline through stages 01-03 into stage 04 quality-checks
    nextPipeline = pipelineReducer(nextPipeline, { type: 'RUN_PIPELINE' })
    addEvt(
      'pipeline',
      'PIPELINE_STARTED',
      `${nextPipeline.pipelineName}@${nextPipeline.branch}`,
      `Started ${nextPipeline.scenario} pipeline run for ${nextPipeline.releaseVersion}`,
    )
    for (let i = 0; i < 5 && nextPipeline.runStatus === 'running'; i += 1) {
      nextPipeline = pipelineReducer(nextPipeline, {
        type: 'TICK_PIPELINE',
        simTime: nextCluster.tick + i,
      })
    }
  }

  if (targetStep >= 3) {
    // Step 3: Enforcing SonarQube Quality Gate fails on stage 04
    for (let i = 0; i < 10 && nextPipeline.runStatus === 'running'; i += 1) {
      nextPipeline = pipelineReducer(nextPipeline, {
        type: 'TICK_PIPELINE',
        simTime: nextCluster.tick + 5 + i,
      })
    }
    if (nextPipeline.runStatus === 'failed') {
      addEvt(
        'pipeline',
        'PIPELINE_FAILED',
        `${nextPipeline.pipelineName}/quality-checks`,
        'SonarQube Quality Gate (/sonarqube-webhook/) blocked pipeline at stage 04; stages 05–10 blocked',
      )
    }
  }

  if (targetStep >= 4) {
    // Step 4: Apply fix-quality-gate, retry stage 04, and pass all 10 stages
    nextPipeline = pipelineReducer(nextPipeline, {
      type: 'APPLY_FIX',
      fixId: 'fix-quality-gate',
    })
    nextPipeline = pipelineReducer(nextPipeline, { type: 'RETRY_FAILED_STAGE' })
    addEvt(
      'pipeline',
      'PIPELINE_RETRIED',
      nextPipeline.pipelineName,
      'Applied fix-quality-gate and retried stage 04 Quality Checks',
    )
    for (let i = 0; i < 40 && nextPipeline.runStatus === 'running'; i += 1) {
      nextPipeline = pipelineReducer(nextPipeline, {
        type: 'TICK_PIPELINE',
        simTime: nextCluster.tick + 10 + i,
      })
    }
    if (nextPipeline.runStatus === 'passed') {
      addEvt(
        'pipeline',
        'PIPELINE_STAGE_COMPLETED',
        nextPipeline.pipelineName,
        `Pipeline passed for ${nextPipeline.releaseVersion} (${nextPipeline.imageTag})`,
      )
    }
  }

  if (targetStep >= 5) {
    // Step 5: Promote verified v2 artifact to Kubernetes
    nextPipeline = pipelineReducer(nextPipeline, {
      type: 'MARK_DEPLOYED',
      simTime: nextCluster.tick,
    })
    nextCluster = clusterReducer(nextCluster, {
      type: 'START_ROLLOUT',
      version: 'v2',
      maxSurge: nextCluster.maxSurge,
      maxUnavailable: nextCluster.maxUnavailable,
      failReadiness: false,
    })
    nextMonitoring = monitoringReducer(nextMonitoring, {
      type: 'TICK_MONITORING',
      clusterState: nextCluster,
      metrics: getClusterMetrics(nextCluster),
      simTime: nextCluster.tick,
      marker: 'deploy:v2',
    })
    addEvt(
      'pipeline',
      'DEPLOYMENT_REQUESTED',
      'web-app:v2',
      `Promoted ${nextPipeline.imageTag} from CI/CD Pipeline to mayur-lab / demo`,
    )
    addEvt(
      'kubernetes',
      'DEPLOYMENT_STARTED',
      'web-app:v2',
      'Started rolling update toward v2 in mayur-lab',
    )
  }

  if (targetStep >= 6) {
    // Step 6: Observe v2 rollout complete in mayur-lab
    for (let i = 0; i < 24 && nextCluster.rolloutStatus !== 'complete'; i += 1) {
      nextCluster = clusterReducer(nextCluster, { type: 'TICK' })
    }
    nextMonitoring = monitoringReducer(nextMonitoring, {
      type: 'TICK_MONITORING',
      clusterState: nextCluster,
      metrics: getClusterMetrics(nextCluster),
      simTime: nextCluster.tick,
    })
    addEvt(
      'kubernetes',
      'DEPLOYMENT_COMPLETED',
      'web-app:v2',
      `Deployment web-app rollout to ${nextCluster.activeVersion} completed`,
    )
  }

  if (targetStep >= 7) {
    // Step 7: Trigger simulated readiness failure so Monitoring raises an active alert
    nextMonitoring = monitoringReducer(nextMonitoring, {
      type: 'SET_SCENARIO',
      scenario: 'readiness-failure',
    })
    const targetPod =
      nextCluster.pods.find((p) => p.phase === 'Running' && p.ready) ?? nextCluster.pods[0]
    if (targetPod) {
      nextCluster = clusterReducer(nextCluster, {
        type: 'FAIL_POD_READINESS',
        podIdOrName: targetPod.id,
        failed: true,
      })
      addEvt(
        'kubernetes',
        'READINESS_FAILED',
        targetPod.name,
        `Readiness probe failed on ${targetPod.name}`,
        nextCluster.tick + 1,
      )
    }
    for (let i = 1; i <= 2; i += 1) {
      nextMonitoring = monitoringReducer(nextMonitoring, {
        type: 'TICK_MONITORING',
        clusterState: nextCluster,
        metrics: getClusterMetrics(nextCluster),
        simTime: nextCluster.tick + i,
      })
    }
    addEvt(
      'monitoring',
      'METRIC_THRESHOLD_EXCEEDED',
      'service/web-service',
      'Readiness failure triggered active unavailability and error-rate alert(s)',
      nextCluster.tick + 1,
    )
  }

  if (targetStep >= 8) {
    // Step 8: Recover pod readiness and verify alerts auto-resolve
    for (const pod of nextCluster.pods) {
      if (pod.readinessFailed || pod.phase === 'Unavailable') {
        nextCluster = clusterReducer(nextCluster, {
          type: 'FAIL_POD_READINESS',
          podIdOrName: pod.id,
          failed: false,
        })
      }
    }
    if (nextCluster.rolloutStatus === 'stalled') {
      nextCluster = clusterReducer(nextCluster, { type: 'RECOVER_STALLED_ROLLOUT' })
    }
    nextMonitoring = monitoringReducer(nextMonitoring, {
      type: 'SET_SCENARIO',
      scenario: 'normal',
    })
    nextCluster = clusterReducer(nextCluster, { type: 'TICK' })
    const resolveTick = nextCluster.tick + 3
    nextMonitoring = monitoringReducer(nextMonitoring, {
      type: 'TICK_MONITORING',
      clusterState: nextCluster,
      metrics: getClusterMetrics(nextCluster),
      simTime: resolveTick,
      marker: 'recovered',
    })
    addEvt(
      'kubernetes',
      'POD_READY',
      'deployment/web-app',
      'Recovered pod readiness probes via simulated kubectl recovery',
      resolveTick,
    )
    addEvt(
      'monitoring',
      'ALERT_RESOLVED',
      'service/web-service',
      'All Monitoring alerts auto-resolved after cluster recovery',
      resolveTick,
    )
  }

  return {
    cluster: nextCluster,
    pipeline: nextPipeline,
    monitoring: nextMonitoring,
    sharedEvents: events,
  }
}

function getInitialClusterState(): ClusterState {
  const saved = loadLabEnvelope()
  return saved?.cluster ?? createInitialClusterState()
}

function getInitialPipelineState(): PipelineState {
  const saved = loadLabEnvelope()
  const p = saved?.pipelineState
  if (p && typeof p === 'object' && Array.isArray(p.stages) && p.stages.length === 10) {
    // Pause any in-flight run across reload so state never unexpectedly auto-advances on load
    return p.runStatus === 'running' ? { ...p, runStatus: 'paused' } : p
  }
  return createInitialPipelineState()
}

function getInitialMonitoringState(): MonitoringState {
  const saved = loadLabEnvelope()
  const base = createInitialMonitoringState()
  if (saved?.monitoringScenario) {
    return { ...base, scenario: saved.monitoringScenario }
  }
  return base
}

function getInitialInfraConfig(): SharedInfraConfig {
  const saved = loadLabEnvelope()
  if (saved?.infraConfig && typeof saved.infraConfig === 'object') {
    return { ...DEFAULT_SHARED_INFRA_CONFIG, ...saved.infraConfig }
  }
  return DEFAULT_SHARED_INFRA_CONFIG
}

function getInitialCompletedChallenges(): string[] {
  const saved = loadLabEnvelope()
  const existingUnified = saved?.completedChallengeIds ?? []
  const legacyK8s = saved?.completedK8sChallenges ?? []
  const legacyTerm = saved?.completedTerminalChallenges ?? []
  const migrated = migrateLegacyChallengeIds([...legacyK8s, ...legacyTerm])
  const validIds = new Set(CHALLENGE_REGISTRY.map((c) => c.id))
  return Array.from(new Set([...existingUnified, ...migrated])).filter((id) =>
    validIds.has(id),
  )
}

function getInitialLastOpenedTool(): LabToolId | null {
  const saved = loadLabEnvelope()
  if (saved?.lastOpenedLab && isLabToolId(saved.lastOpenedLab)) {
    return saved.lastOpenedLab
  }
  const firstRecent = saved?.recentTools?.find((t): t is LabToolId => isLabToolId(t))
  return firstRecent ?? null
}

function makeSeedMonitoringPoints(
  cluster: ClusterState,
  scenario: MonitoringScenarioId,
): MonitoringState {
  const base = createInitialMonitoringState()
  const metrics = getClusterMetrics(cluster)
  const points = []
  let alerts = base.alerts
  for (let i = 5; i >= 0; i--) {
    const simTime = Math.max(0, cluster.tick - i)
    const pt = computeMetricPoint(cluster, metrics, scenario, simTime)
    points.push(pt)
    alerts = evaluateAlerts(pt, cluster, alerts)
  }
  return {
    ...base,
    scenario,
    points,
    alerts,
  }
}

export function SimulationProvider({
  activeView = 'home',
  children,
}: {
  activeView?: LabView
  children: ReactNode
}) {
  const [cluster, rawDispatchCluster] = useReducer(
    clusterReducer,
    undefined,
    getInitialClusterState,
  )
  const [pipeline, rawDispatchPipeline] = useReducer(
    pipelineReducer,
    undefined,
    getInitialPipelineState,
  )
  const [monitoring, rawDispatchMonitoring] = useReducer(
    monitoringReducer,
    undefined,
    () => {
      const init = getInitialMonitoringState()
      return makeSeedMonitoringPoints(getInitialClusterState(), init.scenario)
    },
  )

  const [infraConfig, setInfraConfigState] = useState<SharedInfraConfig>(getInitialInfraConfig)
  const [sharedEvents, setSharedEvents] = useState<SharedLabEvent[]>(() => {
    const saved = loadLabEnvelope()
    return saved?.sharedEvents ?? []
  })
  const [lastOpenedTool, setLastOpenedToolState] = useState<LabToolId | null>(
    getInitialLastOpenedTool,
  )
  const [lastToolActivity, setLastToolActivity] = useState<Record<string, string>>(
    () => loadLabEnvelope()?.lastToolActivity ?? {},
  )
  const [recentTools, setRecentTools] = useState<LabToolId[]>(() => {
    const saved = loadLabEnvelope()?.recentTools ?? []
    return saved.filter((t): t is LabToolId => isLabToolId(t)).slice(0, MAX_RECENT_TOOLS)
  })
  const [favoriteTools, setFavoriteTools] = useState<LabToolId[]>(() => {
    const saved = loadLabEnvelope()?.favoriteTools ?? []
    return saved.filter((t): t is LabToolId => isLabToolId(t))
  })
  const [journey, setJourney] = useState<JourneyState>(() => {
    const saved = loadLabEnvelope()
    const base = saved?.journeyState ?? DEFAULT_JOURNEY_STATE
    if (saved?.journeyProgress) {
      return {
        ...base,
        mode: saved.journeyProgress.mode,
        step: saved.journeyProgress.currentStep,
        stepStatuses: saved.journeyProgress.stepStatuses,
      }
    }
    return base
  })
  const [activeJourneyPanelRequest, setActiveJourneyPanelRequest] =
    useState<JourneyPanelRequest | null>(null)
  const [journeySummaryOpen, setJourneySummaryOpen] = useState(false)
  const [demoState, setDemoState] = useState<DemoState>(DEFAULT_DEMO_STATE)
  const [demoSummaryOpen, setDemoSummaryOpen] = useState(false)
  const [demoTerminalFeed, setDemoTerminalFeed] = useState<DemoTerminalFeedEntry[]>([])
  const [shareSummaryRequest, setShareSummaryRequest] = useState<ShareSummaryInput | null>(null)
  const [shareSummaryOpen, setShareSummaryOpen] = useState(false)
  const [shareSummaryInput, setShareSummaryInput] = useState<ShareSummaryInput | null>(null)
  const [dbConnectivityIncident, setDbConnectivityIncident] =
    useState<DbConnectivityIncidentState>(DEFAULT_DB_CONNECTIVITY_STATE)
  const [incidentAttempts, setIncidentAttempts] = useState<
    Record<IncidentId, IncidentAttemptState>
  >(createDefaultIncidentAttempts)
  const [selectedIncidentId, setSelectedIncidentId] = useState<IncidentId>('db-connectivity')
  const [incidentHintsShown, setIncidentHintsShown] = useState<Record<string, number>>({})
  const [completedChallengeIds, setCompletedChallengeIds] = useState<string[]>(
    getInitialCompletedChallenges,
  )
  const [activeChallengeId, setActiveChallengeId] = useState<string | null>(null)
  const [challengeBaseline, setChallengeBaseline] = useState<ChallengeBaseline>(() =>
    createInitialChallengeBaseline(),
  )
  const [guidedTourOpen, setGuidedTourOpen] = useState(false)
  const [isDocumentHidden, setIsDocumentHidden] = useState<boolean>(() =>
    typeof document === 'undefined' ? false : document.hidden,
  )

  const clusterRef = useRef(cluster)
  clusterRef.current = cluster
  const pipelineRef = useRef(pipeline)
  pipelineRef.current = pipeline
  const monitoringRef = useRef(monitoring)
  monitoringRef.current = monitoring
  const infraConfigRef = useRef(infraConfig)
  infraConfigRef.current = infraConfig
  const sharedEventsRef = useRef(sharedEvents)
  sharedEventsRef.current = sharedEvents
  const journeyRef = useRef(journey)
  journeyRef.current = journey
  const demoStateRef = useRef(demoState)
  demoStateRef.current = demoState
  const dbConnectivityRef = useRef(dbConnectivityIncident)
  dbConnectivityRef.current = dbConnectivityIncident
  const incidentAttemptsRef = useRef(incidentAttempts)
  incidentAttemptsRef.current = incidentAttempts
  const incidentAttemptSeqRef = useRef(1)
  const activeChallengeIdRef = useRef(activeChallengeId)
  activeChallengeIdRef.current = activeChallengeId
  const savedWorkspaceRef = useRef<WorkspaceSnapshot | null>(null)
  const savedJourneyWorkspaceRef = useRef<WorkspaceSnapshot | null>(null)
  const savedDemoWorkspaceRef = useRef<WorkspaceSnapshot | null>(null)
  const demoRunnerRef = useRef<DemoRunner | null>(null)
  const demoClockRef = useRef<DemoClock>(createBrowserDemoClock())
  const demoNavCallbackRef = useRef<((view: LabView) => void) | null>(null)
  const demoLastNavViewRef = useRef<LabView | null>(null)
  const demoTerminalSeqRef = useRef(1)
  const demoScene7RecoveredRef = useRef(false)
  const isDemoDispatchRef = useRef(false)
  const journeyTimersRef = useRef<number[]>([])
  const panelRequestSeqRef = useRef(1)
  const sharedEventSeqRef = useRef(sharedEvents.length + 1)
  const lastPipelineRunStatusRef = useRef(pipeline.runStatus)
  const lastRolloutStatusRef = useRef(cluster.rolloutStatus)
  const lastPodCountRef = useRef(cluster.pods.length)

  // Pause simulation intervals and active demo playback when document becomes hidden
  useEffect(() => {
    if (typeof document === 'undefined') return
    const onVisibilityChange = () => {
      const hidden = document.hidden
      setIsDocumentHidden(hidden)
      if (hidden && demoStateRef.current.status === 'playing') {
        demoRunnerRef.current?.pause()
      }
    }
    document.addEventListener('visibilitychange', onVisibilityChange)
    return () => document.removeEventListener('visibilitychange', onVisibilityChange)
  }, [])

  const pushSharedEvent = useCallback(
    (event: Omit<SharedLabEvent, 'id' | 'simTime'> & { simTime?: number }) => {
      const id = `evt-${sharedEventSeqRef.current++}`
      const full: SharedLabEvent = {
        ...event,
        id,
        simTime: event.simTime ?? clusterRef.current.tick,
      }
      setSharedEvents((prev) => [...prev, full].slice(-MAX_SHARED_EVENTS))
      if (activeChallengeIdRef.current) {
        setChallengeBaseline((prev) => ({
          ...prev,
          eventsDuringSession: [...prev.eventsDuringSession, full].slice(-120),
        }))
      }
    },
    [],
  )

  const recordToolActivity = useCallback((tool: LabToolId, message: string) => {
    const trimmed = message.slice(0, 120)
    setLastToolActivity((prev) => {
      if (prev[tool] === trimmed) return prev
      return { ...prev, [tool]: trimmed }
    })
  }, [])

  const markIncidentCorrectiveAction = useCallback((id: IncidentId) => {
    setIncidentAttempts((prev) => {
      const cur = prev[id]
      if (!cur.observedFailure || cur.phase === 'resolved') return prev
      if (cur.correctiveActionTaken && cur.phase === 'recovering') return prev
      return {
        ...prev,
        [id]: {
          ...cur,
          phase: 'recovering',
          correctiveActionTaken: true,
        },
      }
    })
  }, [])

  // Wrap cluster dispatch to emit shared events & update challenge/incident lifecycle flags
  const dispatchCluster: Dispatch<SimAction> = useCallback(
    (action: SimAction) => {
      const prevDesired = clusterRef.current.desiredReplicas
      rawDispatchCluster(action)
      if (action.type === 'SET_REPLICAS') {
        recordToolActivity('kubernetes', `Scaled desired replicas to ${action.replicas}`)
        if (!isDemoDispatchRef.current && action.replicas > prevDesired) {
          markIncidentCorrectiveAction('high-cpu')
        }
      } else if (action.type === 'STEP_REPLICAS') {
        if (!isDemoDispatchRef.current && action.delta > 0) {
          markIncidentCorrectiveAction('high-cpu')
        }
      } else if (action.type === 'PATCH_POD_CONFIG') {
        const configMode = action.envVars?.CONFIG_MODE
        if (
          !isDemoDispatchRef.current &&
          typeof configMode === 'string' &&
          configMode.trim().length > 0
        ) {
          markIncidentCorrectiveAction('crashloop')
        }
        recordToolActivity('kubernetes', 'Patched pod environment config')
      } else if (action.type === 'SET_DEPLOYMENT_IMAGE') {
        if (!isDemoDispatchRef.current && isValidImageTagForRecovery(action.imageTag)) {
          markIncidentCorrectiveAction('imagepull')
        }
        recordToolActivity('kubernetes', `Updated deployment image to ${action.imageTag}`)
      } else if (action.type === 'RECOVER_STALLED_ROLLOUT') {
        if (!isDemoDispatchRef.current) {
          markIncidentCorrectiveAction('failed-deploy')
          markIncidentCorrectiveAction('readiness-probe')
        }
        recordToolActivity('kubernetes', 'Recovered stalled rollout')
      } else if (action.type === 'DELETE_POD') {
        pushSharedEvent({
          source: 'kubernetes',
          type: 'POD_TERMINATED',
          resource: action.podIdOrName,
          description: `Pod ${action.podIdOrName} deleted — ReplicaSet reconciliation queued`,
        })
        if (activeChallengeIdRef.current) {
          setChallengeBaseline((prev) => ({
            ...prev,
            sawFailure: true,
            sawUnavailablePod: true,
          }))
        }
        recordToolActivity('kubernetes', `Deleted pod ${action.podIdOrName}`)
      } else if (action.type === 'FAIL_POD_READINESS') {
        if (action.failed) {
          pushSharedEvent({
            source: 'kubernetes',
            type: 'READINESS_FAILED',
            resource: action.podIdOrName,
            description: `Readiness probe failed on ${action.podIdOrName}`,
          })
          if (activeChallengeIdRef.current) {
            setChallengeBaseline((prev) => ({
              ...prev,
              sawFailure: true,
              sawReadinessFailure: true,
            }))
          }
          recordToolActivity('kubernetes', `Readiness failed on ${action.podIdOrName}`)
        } else {
          if (!isDemoDispatchRef.current) {
            markIncidentCorrectiveAction('readiness-probe')
          }
          recordToolActivity('kubernetes', `Restored readiness on ${action.podIdOrName}`)
        }
      } else if (action.type === 'START_ROLLOUT') {
        pushSharedEvent({
          source: 'kubernetes',
          type: 'DEPLOYMENT_STARTED',
          resource: `web-app:${action.version}`,
          description: `Rollout started toward ${action.version}${action.failReadiness ? ' (readiness fault enabled)' : ''}`,
        })
        if (activeChallengeIdRef.current) {
          setChallengeBaseline((prev) => ({
            ...prev,
            sawRollout: true,
            ...(action.failReadiness ? { sawFailure: true, sawStalledRollout: true } : {}),
          }))
        }
        recordToolActivity('kubernetes', `Rolling out web-app ${action.version}`)
      } else if (action.type === 'ROLLBACK') {
        pushSharedEvent({
          source: 'kubernetes',
          type: 'DEPLOYMENT_ROLLED_BACK',
          resource: 'deployment/web-app',
          description: 'Rolled back deployment web-app to previous healthy revision',
        })
        if (activeChallengeIdRef.current) {
          setChallengeBaseline((prev) => ({ ...prev, sawRollback: true }))
        }
        if (!isDemoDispatchRef.current) {
          markIncidentCorrectiveAction('failed-deploy')
        }
        recordToolActivity('kubernetes', 'Rolled back web-app deployment')
      }
    },
    [pushSharedEvent, recordToolActivity, markIncidentCorrectiveAction],
  )

  // Wrap pipeline dispatch to track shared events & activity
  const dispatchPipeline: Dispatch<PipelineAction> = useCallback(
    (action: PipelineAction) => {
      rawDispatchPipeline(action)
      if (action.type === 'RUN_PIPELINE') {
        const p = pipelineRef.current
        pushSharedEvent({
          source: 'pipeline',
          type: 'PIPELINE_STARTED',
          resource: `${p.pipelineName}@${p.branch}`,
          description: `Started ${p.scenario} pipeline run for ${p.releaseVersion}`,
        })
        recordToolActivity('pipeline', `Running ${p.scenario} (${p.releaseVersion})`)
      } else if (action.type === 'RETRY_FAILED_STAGE') {
        pushSharedEvent({
          source: 'pipeline',
          type: 'PIPELINE_RETRIED',
          resource: pipelineRef.current.pipelineName,
          description: 'Retried failed pipeline stage',
        })
      }
    },
    [pushSharedEvent, recordToolActivity],
  )

  // Observe pipeline terminal transitions
  useEffect(() => {
    const prev = lastPipelineRunStatusRef.current
    lastPipelineRunStatusRef.current = pipeline.runStatus
    if (prev !== pipeline.runStatus) {
      if (pipeline.runStatus === 'passed') {
        pushSharedEvent(
          buildPipelineSharedEvent(
            pipeline,
            'PIPELINE_STAGE_COMPLETED',
            clusterRef.current.tick,
            `Pipeline passed for ${pipeline.releaseVersion} (${pipeline.imageTag})`,
          ),
        )
        recordToolActivity('pipeline', `Passed ${pipeline.releaseVersion} (${pipeline.imageTag})`)
        if (activeChallengeIdRef.current) {
          setChallengeBaseline((b) => ({ ...b, sawPipelinePassed: true }))
        }
      } else if (pipeline.runStatus === 'failed') {
        pushSharedEvent(
          buildPipelineSharedEvent(
            pipeline,
            'PIPELINE_FAILED',
            clusterRef.current.tick,
            `Pipeline failed on ${pipeline.scenario} (${pipeline.releaseVersion})`,
          ),
        )
        recordToolActivity('pipeline', `Failed ${pipeline.scenario} (${pipeline.releaseVersion})`)
        if (activeChallengeIdRef.current) {
          setChallengeBaseline((b) => ({
            ...b,
            sawFailure: true,
            sawPipelineFailure: true,
          }))
        }
      }
    }
  }, [pipeline, pushSharedEvent, recordToolActivity])

  // Observe cluster state transitions for shared events, monitoring markers, and challenge baseline
  useEffect(() => {
    const metrics = getClusterMetrics(cluster)
    const prevRollout = lastRolloutStatusRef.current
    lastRolloutStatusRef.current = cluster.rolloutStatus

    if (prevRollout !== cluster.rolloutStatus) {
      if (cluster.rolloutStatus === 'stalled') {
        pushSharedEvent({
          source: 'kubernetes',
          type: 'DEPLOYMENT_STALLED',
          resource: `web-app:${cluster.targetVersion}`,
          description: `Rollout stalled — ${cluster.targetVersion} pod failed readiness check`,
        })
        if (activeChallengeIdRef.current) {
          setChallengeBaseline((b) => ({
            ...b,
            sawFailure: true,
            sawStalledRollout: true,
            sawReadinessFailure: true,
          }))
        }
      } else if (cluster.rolloutStatus === 'complete' && prevRollout === 'rolling') {
        pushSharedEvent({
          source: 'kubernetes',
          type: 'DEPLOYMENT_COMPLETED',
          resource: `web-app:${cluster.activeVersion}`,
          description: `Deployment web-app rollout to ${cluster.activeVersion} completed`,
        })
      }
    }

    if (activeChallengeIdRef.current) {
      const hasPending = metrics.pending > 0
      const hasUnavail = metrics.unavailable > 0
      const hasReadinessFail = cluster.pods.some((p) => p.readinessFailed)
      if (hasPending || hasUnavail || hasReadinessFail || cluster.rolloutStatus === 'stalled') {
        setChallengeBaseline((b) => ({
          ...b,
          sawPendingPod: b.sawPendingPod || hasPending,
          sawUnavailablePod: b.sawUnavailablePod || hasUnavail,
          sawReadinessFailure: b.sawReadinessFailure || hasReadinessFail,
          sawStalledRollout: b.sawStalledRollout || cluster.rolloutStatus === 'stalled',
          sawFailure: b.sawFailure || hasUnavail || hasReadinessFail || cluster.rolloutStatus === 'stalled',
        }))
      }
    }

    if (cluster.pods.length > lastPodCountRef.current && metrics.ready === metrics.desired) {
      lastPodCountRef.current = cluster.pods.length
    } else {
      lastPodCountRef.current = cluster.pods.length
    }
  }, [cluster, pushSharedEvent])

  // Wrap monitoring dispatch to track alert acks & scenario switches
  const dispatchMonitoring: Dispatch<MonitoringAction> = useCallback(
    (action: MonitoringAction) => {
      rawDispatchMonitoring(action)
      if (action.type === 'SET_SCENARIO') {
        recordToolActivity('monitoring', `Scenario: ${action.scenario}`)
        if (activeChallengeIdRef.current && action.scenario === 'traffic-spike') {
          setChallengeBaseline((b) => ({ ...b, sawTrafficSpike: true }))
        }
        if (!isDemoDispatchRef.current && action.scenario === 'normal') {
          markIncidentCorrectiveAction('high-cpu')
        }
      } else if (action.type === 'ACKNOWLEDGE_ALERT') {
        pushSharedEvent({
          source: 'monitoring',
          type: 'METRIC_THRESHOLD_EXCEEDED',
          resource: action.alertId,
          payload: { acknowledged: true },
          description: `Alert ${action.alertId} acknowledged (condition remains active until recovered)`,
        })
        if (activeChallengeIdRef.current) {
          setChallengeBaseline((b) => ({ ...b, acknowledgedAlert: true }))
        }
      }
    },
    [pushSharedEvent, recordToolActivity, markIncidentCorrectiveAction],
  )

  // Observe monitoring metrics & alert thresholds for challenge anti-cheat flags
  useEffect(() => {
    const latest = monitoring.points[monitoring.points.length - 1]
    if (!latest) return
    if (activeChallengeIdRef.current) {
      const highCpu = latest.cpuPct >= 80
      const highLat = latest.latencyMs >= 250
      const isSpike = monitoring.scenario === 'traffic-spike'
      if (highCpu || highLat || isSpike) {
        setChallengeBaseline((b) => ({
          ...b,
          sawHighCpu: b.sawHighCpu || highCpu,
          sawHighLatency: b.sawHighLatency || highLat,
          sawTrafficSpike: b.sawTrafficSpike || isSpike,
        }))
      }
    }
  }, [monitoring.points, monitoring.scenario])

  // Cluster tick loop — pauses when hidden, idle, or while DemoRunner controls demo pacing
  const clusterTickNeeded =
    !demoState.active &&
    (activeView === 'home' ||
      activeView === 'kubernetes' ||
      activeView === 'terminal' ||
      activeView === 'monitoring' ||
      activeView === 'pipeline' ||
      activeChallengeId !== null ||
      cluster.rolloutStatus === 'rolling')

  useEffect(() => {
    if (cluster.paused || isDocumentHidden || !clusterTickNeeded) return
    const intervalMs = SPEED_INTERVAL_MS[cluster.speed] ?? SPEED_INTERVAL_MS[1]
    const id = window.setInterval(() => {
      rawDispatchCluster({ type: 'TICK' })
    }, intervalMs)
    return () => window.clearInterval(id)
  }, [cluster.paused, cluster.speed, isDocumentHidden, clusterTickNeeded])

  // Pipeline tick loop — ONLY active while pipeline is actively running outside DemoRunner!
  useEffect(() => {
    if (demoState.active || pipeline.runStatus !== 'running' || isDocumentHidden) return
    const id = window.setInterval(() => {
      rawDispatchPipeline({ type: 'TICK_PIPELINE', simTime: clusterRef.current.tick })
    }, 650)
    return () => window.clearInterval(id)
  }, [demoState.active, pipeline.runStatus, isDocumentHidden])

  // Monitoring tick loop — runs on monitoring route or active challenge/home outside DemoRunner
  const monitoringTickNeeded =
    !demoState.active &&
    (activeView === 'monitoring' ||
      (activeView === 'home' && !monitoring.paused) ||
      activeChallengeId !== null)

  useEffect(() => {
    if (monitoring.paused || isDocumentHidden || !monitoringTickNeeded) return
    const id = window.setInterval(() => {
      const c = clusterRef.current
      rawDispatchMonitoring({
        type: 'TICK_MONITORING',
        clusterState: c,
        metrics: getClusterMetrics(c),
        simTime: c.tick,
        marker: c.rolloutStatus === 'rolling' ? `rollout:${c.targetVersion}` : undefined,
      })
    }, 1400)
    return () => window.clearInterval(id)
  }, [monitoring.paused, isDocumentHidden, monitoringTickNeeded])

  // Clean up any journey or demo timers on unmount
  useEffect(() => {
    return () => {
      demoRunnerRef.current?.dispose()
      demoRunnerRef.current = null
      for (const id of journeyTimersRef.current) {
        window.clearTimeout(id)
      }
      journeyTimersRef.current = []
    }
  }, [])

  const timelineEvents = useMemo(
    () =>
      buildTimelineFromSources({
        sharedEvents,
        alerts: monitoring.alerts,
      }),
    [sharedEvents, monitoring.alerts],
  )

  // Debounced persistence (skip writing temporary challenge/journey/demo workspace over saved workspace!)
  useEffect(() => {
    if (activeChallengeId !== null || demoState.active) return
    const timer = window.setTimeout(() => {
      const journeyProgress: JourneyProgressEnvelope = {
        mode: journey.mode,
        currentStep: journey.step,
        stepStatuses: journey.stepStatuses ?? {},
        updatedAt: Date.now(),
      }
      if (journey.active) {
        mergeLabEnvelope({
          lastToolActivity,
          favoriteTools,
          recentTools,
          journeyState: journey,
          journeyProgress,
          completedChallengeIds,
        })
        return
      }
      mergeLabEnvelope({
        cluster,
        pipelineState: pipeline,
        monitoringScenario: monitoring.scenario,
        infraConfig,
        sharedEvents,
        lastToolActivity,
        favoriteTools,
        recentTools,
        journeyState: journey,
        journeyProgress,
        incidentHistory: timelineEvents,
        completedChallengeIds,
      })
    }, 240)
    return () => window.clearTimeout(timer)
  }, [
    activeChallengeId,
    demoState.active,
    cluster,
    pipeline,
    monitoring.scenario,
    infraConfig,
    sharedEvents,
    timelineEvents,
    lastToolActivity,
    favoriteTools,
    recentTools,
    journey,
    completedChallengeIds,
  ])

  // Cross-tab storage sync for mayur-lab-state-v1
  useEffect(() => {
    if (typeof window === 'undefined') return
    const onStorage = (e: StorageEvent) => {
      if (e.key !== LAB_STORAGE_KEY && e.key !== null) return
      if (!e.newValue) return
      let parsed: unknown
      try {
        parsed = JSON.parse(e.newValue)
      } catch {
        return
      }
      const incoming = validateLabEnvelope(parsed)
      if (!incoming) return

      const validIds = new Set(CHALLENGE_REGISTRY.map((c) => c.id))
      const incomingCompleted = (incoming.completedChallengeIds ?? []).filter((id) =>
        validIds.has(id),
      )

      const isIsolatedSession =
        activeChallengeIdRef.current !== null ||
        journeyRef.current.active ||
        demoStateRef.current.active

      // Always merge completedChallengeIds cleanly without discarding in-progress isolated work
      if (incomingCompleted.length > 0) {
        setCompletedChallengeIds((prev) => {
          const merged = Array.from(new Set([...prev, ...incomingCompleted]))
          return merged.length === prev.length ? prev : merged
        })
      }

      if (isIsolatedSession) return

      if (incoming.cluster) {
        rawDispatchCluster({ type: 'HYDRATE_STATE', state: incoming.cluster })
      }
      if (incoming.pipelineState && Array.isArray(incoming.pipelineState.stages) && incoming.pipelineState.stages.length === 10) {
        const nextPipe =
          incoming.pipelineState.runStatus === 'running'
            ? { ...incoming.pipelineState, runStatus: 'paused' as const }
            : incoming.pipelineState
        rawDispatchPipeline({ type: 'HYDRATE_PIPELINE', state: nextPipe })
      }
      if (incoming.monitoringScenario) {
        rawDispatchMonitoring({
          type: 'HYDRATE_MONITORING',
          state: makeSeedMonitoringPoints(
            incoming.cluster ?? clusterRef.current,
            incoming.monitoringScenario,
          ),
        })
      }
      if (incoming.infraConfig) {
        setInfraConfigState({ ...DEFAULT_SHARED_INFRA_CONFIG, ...incoming.infraConfig })
      }
      if (incoming.sharedEvents) {
        setSharedEvents(incoming.sharedEvents)
      }
      if (incoming.favoriteTools) {
        setFavoriteTools(incoming.favoriteTools.filter((t): t is LabToolId => isLabToolId(t)))
      }
      if (incoming.recentTools) {
        setRecentTools(
          incoming.recentTools
            .filter((t): t is LabToolId => isLabToolId(t))
            .slice(0, MAX_RECENT_TOOLS),
        )
      }
      if (incoming.lastToolActivity) {
        setLastToolActivity(incoming.lastToolActivity)
      }
      if (incoming.journeyState) {
        setJourney({
          ...incoming.journeyState,
          ...(incoming.journeyProgress
            ? {
                mode: incoming.journeyProgress.mode,
                step: incoming.journeyProgress.currentStep,
                stepStatuses: incoming.journeyProgress.stepStatuses,
              }
            : {}),
        })
      }
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [])

  // Pipeline -> Kubernetes Deployment Bridge
  const deployPipelineToCluster = useCallback(
    ({
      version,
      imageTag,
      failReadiness,
    }: {
      version: PodVersion
      imageTag: string
      failReadiness: boolean
    }) => {
      rawDispatchPipeline({ type: 'MARK_DEPLOYED', simTime: clusterRef.current.tick })
      rawDispatchCluster({
        type: 'START_ROLLOUT',
        version,
        maxSurge: clusterRef.current.maxSurge,
        maxUnavailable: clusterRef.current.maxUnavailable,
        failReadiness,
      })
      rawDispatchMonitoring({
        type: 'TICK_MONITORING',
        clusterState: clusterRef.current,
        metrics: getClusterMetrics(clusterRef.current),
        simTime: clusterRef.current.tick,
        marker: `deploy:${version}`,
      })
      pushSharedEvent({
        source: 'pipeline',
        type: 'DEPLOYMENT_REQUESTED',
        resource: `web-app:${version}`,
        description: `Promoted ${imageTag} from CI/CD Pipeline to mayur-lab / demo`,
      })
      recordToolActivity('pipeline', `Deployed ${version} to Kubernetes`)
      recordToolActivity('kubernetes', `Receiving rollout ${version} from Pipeline`)
      if (activeChallengeIdRef.current) {
        setChallengeBaseline((b) => ({
          ...b,
          sawDeploymentToK8s: true,
          sawRollout: true,
          ...(failReadiness ? { sawFailure: true, sawStalledRollout: true } : {}),
        }))
      }
    },
    [pushSharedEvent, recordToolActivity],
  )

  const rollbackFromPipeline = useCallback(() => {
    rawDispatchCluster({ type: 'ROLLBACK' })
    rawDispatchMonitoring({
      type: 'TICK_MONITORING',
      clusterState: clusterRef.current,
      metrics: getClusterMetrics(clusterRef.current),
      simTime: clusterRef.current.tick,
      marker: 'rollback',
    })
    pushSharedEvent({
      source: 'pipeline',
      type: 'DEPLOYMENT_ROLLED_BACK',
      resource: 'deployment/web-app',
      description: 'Triggered rollback on web-app from Pipeline view',
    })
    if (activeChallengeIdRef.current) {
      setChallengeBaseline((b) => ({ ...b, sawRollback: true }))
    }
  }, [pushSharedEvent])

  const triggerClusterScenario = useCallback(
    (scenario: MonitoringScenarioId) => {
      rawDispatchMonitoring({ type: 'SET_SCENARIO', scenario })
      if (scenario === 'pod-unavailable') {
        const target =
          clusterRef.current.pods.find((p) => p.phase === 'Running' && p.ready) ??
          clusterRef.current.pods[0]
        if (target) dispatchCluster({ type: 'DELETE_POD', podIdOrName: target.id })
      } else if (scenario === 'readiness-failure') {
        const target =
          clusterRef.current.pods.find((p) => p.phase === 'Running' && p.ready) ??
          clusterRef.current.pods[0]
        if (target)
          dispatchCluster({ type: 'FAIL_POD_READINESS', podIdOrName: target.id, failed: true })
      } else if (scenario === 'capacity-exhausted') {
        dispatchCluster({ type: 'SET_REPLICAS', replicas: 12 })
      } else if (scenario === 'deployment-regression') {
        const nextVer: PodVersion = clusterRef.current.activeVersion === 'v1' ? 'v2' : 'v1'
        dispatchCluster({
          type: 'START_ROLLOUT',
          version: nextVer,
          failReadiness: true,
        })
      }
      recordToolActivity('monitoring', `Triggered ${scenario} scenario`)
    },
    [dispatchCluster, recordToolActivity],
  )

  const recordToolOpened = useCallback((tool: LabToolId) => {
    setLastOpenedToolState(tool)
    setRecentTools((prev) => [tool, ...prev.filter((id) => id !== tool)].slice(0, MAX_RECENT_TOOLS))
    mergeLabEnvelope({ lastOpenedLab: tool })
  }, [])

  // Visiting /lab home never overwrites lastOpenedTool!
  const setLastOpenedLab = useCallback(
    (lab: LabView) => {
      if (lab === 'home') return
      recordToolOpened(lab)
    },
    [recordToolOpened],
  )

  const toggleFavoriteTool = useCallback((tool: LabToolId) => {
    setFavoriteTools((prev) =>
      prev.includes(tool) ? prev.filter((id) => id !== tool) : [...prev, tool],
    )
  }, [])

  const setInfraConfig = useCallback(
    (config: SharedInfraConfig, markEdited = true) => {
      setInfraConfigState(config)
      recordToolActivity('aws-cost', `Modeled ${config.region} · ${config.sourceLabel ?? 'custom'}`)
      if (activeChallengeIdRef.current && markEdited) {
        setChallengeBaseline((b) => ({ ...b, costEdited: true }))
      }
    },
    [recordToolActivity],
  )

  const clearJourneyTimers = useCallback(() => {
    for (const id of journeyTimersRef.current) {
      window.clearTimeout(id)
    }
    journeyTimersRef.current = []
  }, [])

  const clearJourneyPanelRequest = useCallback(() => {
    setActiveJourneyPanelRequest(null)
  }, [])

  const pushDemoTerminalCommand = useCallback((command: string) => {
    const trimmed = command.trim()
    if (!trimmed) return
    const id = `demo-cmd-${demoTerminalSeqRef.current++}`
    setDemoTerminalFeed((prev) => [...prev, { id, command: trimmed }])
  }, [])

  const clearDemoTerminalFeed = useCallback(() => {
    setDemoTerminalFeed([])
  }, [])

  const setDemoNavigateHandler = useCallback(
    (handler: ((view: LabView) => void) | null) => {
      demoNavCallbackRef.current = handler
    },
    [],
  )

  const navigateDemoToolIfNeeded = useCallback((nextView: LabView) => {
    if (demoLastNavViewRef.current === nextView) return
    demoLastNavViewRef.current = nextView
    demoNavCallbackRef.current?.(nextView)
  }, [])

  const pauseDemoForManualAction = useCallback(() => {
    if (isDemoDispatchRef.current) return
    if (demoStateRef.current.status === 'playing') {
      demoRunnerRef.current?.pause()
    }
  }, [])

  const captureDemoWorkspaceIfNeeded = useCallback(() => {
    if (!savedDemoWorkspaceRef.current) {
      savedDemoWorkspaceRef.current = {
        cluster: clusterRef.current,
        pipeline: pipelineRef.current,
        monitoring: monitoringRef.current,
        infraConfig: infraConfigRef.current,
        sharedEvents: sharedEventsRef.current,
        dbConnectivityIncident: dbConnectivityRef.current,
        incidentAttempts: incidentAttemptsRef.current,
      }
    }
  }, [])

  const restoreDemoWorkspaceIfNeeded = useCallback(() => {
    const snap = savedDemoWorkspaceRef.current
    savedDemoWorkspaceRef.current = null
    if (snap) {
      isDemoDispatchRef.current = true
      try {
        rawDispatchCluster({ type: 'HYDRATE_STATE', state: snap.cluster })
        rawDispatchPipeline({ type: 'HYDRATE_PIPELINE', state: snap.pipeline })
        rawDispatchMonitoring({ type: 'HYDRATE_MONITORING', state: snap.monitoring })
        setInfraConfigState(snap.infraConfig)
        setSharedEvents(snap.sharedEvents)
        setDbConnectivityIncident(snap.dbConnectivityIncident)
        setIncidentAttempts(snap.incidentAttempts)
      } finally {
        isDemoDispatchRef.current = false
      }
    }
  }, [])

  const dispatchDemoSceneAction = useCallback(
    (sceneIndex: number) => {
      isDemoDispatchRef.current = true
      try {
        const targetView = getDemoSceneTool(sceneIndex)
        navigateDemoToolIfNeeded(targetView)

        switch (sceneIndex) {
          case 0: {
            // 0-7s Commit: clean isolated demo baseline
            const freshCluster = createInitialClusterState()
            let freshPipe = createInitialPipelineState()
            freshPipe = pipelineReducer(freshPipe, { type: 'SET_BRANCH', branch: 'release/v2' })
            freshPipe = pipelineReducer(freshPipe, { type: 'SET_VERSION', version: 'v2' })
            freshPipe = pipelineReducer(freshPipe, {
              type: 'SET_SCENARIO',
              scenario: 'quality-gate-failure',
            })
            const freshMon = makeSeedMonitoringPoints(freshCluster, 'normal')
            clusterRef.current = freshCluster
            pipelineRef.current = freshPipe
            monitoringRef.current = freshMon
            rawDispatchCluster({ type: 'HYDRATE_STATE', state: freshCluster })
            rawDispatchPipeline({ type: 'HYDRATE_PIPELINE', state: freshPipe })
            rawDispatchMonitoring({ type: 'HYDRATE_MONITORING', state: freshMon })
            setSharedEvents([])
            setDemoTerminalFeed([])
            demoScene7RecoveredRef.current = false
            setActiveJourneyPanelRequest(null)
            break
          }

          case 1: {
            // 7-17s Checks: RUN_PIPELINE through 01-03
            const nextPipe = pipelineReducer(pipelineRef.current, { type: 'RUN_PIPELINE' })
            pipelineRef.current = nextPipe
            rawDispatchPipeline({ type: 'HYDRATE_PIPELINE', state: nextPipe })
            pushSharedEvent({
              source: 'pipeline',
              type: 'PIPELINE_STARTED',
              resource: `${nextPipe.pipelineName}@${nextPipe.branch}`,
              description: `Started ${nextPipe.scenario} pipeline run for ${nextPipe.releaseVersion}`,
            })
            break
          }

          case 2: {
            // 17-27s Failure: stage 04 fails on SonarQube webhook
            setActiveJourneyPanelRequest({
              step: 3,
              panel: 'logs',
              nonce: panelRequestSeqRef.current++,
            })
            break
          }

          case 3: {
            // 27-38s Fix: apply fix-quality-gate and retry stage 04
            let nextPipe = pipelineReducer(pipelineRef.current, {
              type: 'APPLY_FIX',
              fixId: 'fix-quality-gate',
            })
            nextPipe = pipelineReducer(nextPipe, { type: 'RETRY_FAILED_STAGE' })
            pipelineRef.current = nextPipe
            rawDispatchPipeline({ type: 'HYDRATE_PIPELINE', state: nextPipe })
            pushSharedEvent({
              source: 'pipeline',
              type: 'PIPELINE_RETRIED',
              resource: nextPipe.pipelineName,
              description: 'Applied fix-quality-gate and retried stage 04 Quality Checks',
            })
            setActiveJourneyPanelRequest({
              step: 4,
              panel: 'inspector',
              nonce: panelRequestSeqRef.current++,
            })
            break
          }

          case 4: {
            // 38-49s Deploy: promote v2 to K8s & transition to /lab/kubernetes
            const p = pipelineRef.current
            const nextPipe = pipelineReducer(p, {
              type: 'MARK_DEPLOYED',
              simTime: clusterRef.current.tick,
            })
            const nextCluster = clusterReducer(clusterRef.current, {
              type: 'START_ROLLOUT',
              version: 'v2',
              maxSurge: clusterRef.current.maxSurge,
              maxUnavailable: clusterRef.current.maxUnavailable,
              failReadiness: false,
            })
            const nextMon = monitoringReducer(monitoringRef.current, {
              type: 'TICK_MONITORING',
              clusterState: nextCluster,
              metrics: getClusterMetrics(nextCluster),
              simTime: nextCluster.tick,
              marker: 'deploy:v2',
            })
            pipelineRef.current = nextPipe
            clusterRef.current = nextCluster
            monitoringRef.current = nextMon
            rawDispatchPipeline({ type: 'HYDRATE_PIPELINE', state: nextPipe })
            rawDispatchCluster({ type: 'HYDRATE_STATE', state: nextCluster })
            rawDispatchMonitoring({ type: 'HYDRATE_MONITORING', state: nextMon })
            pushSharedEvent({
              source: 'pipeline',
              type: 'DEPLOYMENT_REQUESTED',
              resource: 'web-app:v2',
              description: `Promoted ${nextPipe.imageTag} from CI/CD Pipeline to mayur-lab / demo`,
            })
            break
          }

          case 5: {
            // 49-60s Rollout: tick cluster until v2 rollout completes
            setActiveJourneyPanelRequest({
              step: 6,
              panel: 'events',
              nonce: panelRequestSeqRef.current++,
            })
            break
          }

          case 6: {
            // 60-70s Alert: trigger readiness-failure in Monitoring
            let nextCluster = clusterRef.current
            const targetPod =
              nextCluster.pods.find((p) => p.phase === 'Running' && p.ready) ??
              nextCluster.pods[0]
            if (targetPod) {
              nextCluster = clusterReducer(nextCluster, {
                type: 'FAIL_POD_READINESS',
                podIdOrName: targetPod.id,
                failed: true,
              })
            }
            let nextMon = monitoringReducer(monitoringRef.current, {
              type: 'SET_SCENARIO',
              scenario: 'readiness-failure',
            })
            nextMon = monitoringReducer(nextMon, {
              type: 'TICK_MONITORING',
              clusterState: nextCluster,
              metrics: getClusterMetrics(nextCluster),
              simTime: nextCluster.tick + 1,
            })
            clusterRef.current = nextCluster
            monitoringRef.current = nextMon
            rawDispatchCluster({ type: 'HYDRATE_STATE', state: nextCluster })
            rawDispatchMonitoring({ type: 'HYDRATE_MONITORING', state: nextMon })
            if (targetPod) {
              pushSharedEvent({
                source: 'kubernetes',
                type: 'READINESS_FAILED',
                resource: targetPod.name,
                description: `Readiness probe failed on ${targetPod.name}`,
              })
            }
            setActiveJourneyPanelRequest({
              step: 7,
              panel: 'alerts',
              nonce: panelRequestSeqRef.current++,
            })
            break
          }

          case 7: {
            // 70-82s Diagnose & recover: push kubectl inspection commands into terminal feed
            demoScene7RecoveredRef.current = false
            const unhealthy =
              clusterRef.current.pods.find((p) => p.readinessFailed || !p.ready) ??
              clusterRef.current.pods[0]
            const podRef = unhealthy?.name ?? 'web-app'
            pushDemoTerminalCommand('kubectl get pods')
            pushDemoTerminalCommand(`kubectl logs ${podRef}`)
            pushDemoTerminalCommand('kubectl top pods')
            setActiveJourneyPanelRequest({
              step: 8,
              panel: 'terminal',
              nonce: panelRequestSeqRef.current++,
            })
            break
          }

          case 8: {
            // 82-90s Summary: open Scene 9 Summary modal
            setDemoSummaryOpen(true)
            setActiveJourneyPanelRequest({
              step: 9,
              panel: 'summary',
              nonce: panelRequestSeqRef.current++,
            })
            break
          }
        }
      } finally {
        isDemoDispatchRef.current = false
      }
    },
    [navigateDemoToolIfNeeded, pushDemoTerminalCommand, pushSharedEvent],
  )

  const tickDemoSceneEngine = useCallback(
    (sceneIndex: number, elapsedSimSec: number) => {
      isDemoDispatchRef.current = true
      try {
        if (sceneIndex === 1) {
          // Checks: tick 2 steps/sec until stages 01-03 pass (stop before stage 04 fails)
          let nextPipe = pipelineRef.current
          for (let i = 0; i < 2; i += 1) {
            const qStage = nextPipe.stages.find((s) => s.id === 'quality-checks')
            const unitStage = nextPipe.stages.find((s) => s.id === 'unit-tests')
            if (unitStage?.status === 'passed' && qStage?.status === 'running') break
            if (nextPipe.runStatus === 'running') {
              nextPipe = pipelineReducer(nextPipe, {
                type: 'TICK_PIPELINE',
                simTime: clusterRef.current.tick,
              })
            }
          }
          if (nextPipe !== pipelineRef.current) {
            pipelineRef.current = nextPipe
            rawDispatchPipeline({ type: 'HYDRATE_PIPELINE', state: nextPipe })
          }
        } else if (sceneIndex === 2) {
          // Failure: tick until quality-checks fails
          let nextPipe = pipelineRef.current
          for (let i = 0; i < 2 && nextPipe.runStatus === 'running'; i += 1) {
            nextPipe = pipelineReducer(nextPipe, {
              type: 'TICK_PIPELINE',
              simTime: clusterRef.current.tick,
            })
          }
          if (nextPipe !== pipelineRef.current) {
            pipelineRef.current = nextPipe
            rawDispatchPipeline({ type: 'HYDRATE_PIPELINE', state: nextPipe })
          }
        } else if (sceneIndex === 3) {
          // Fix: tick 2 steps/sec until all 10 stages pass
          let nextPipe = pipelineRef.current
          for (let i = 0; i < 2 && nextPipe.runStatus === 'running'; i += 1) {
            nextPipe = pipelineReducer(nextPipe, {
              type: 'TICK_PIPELINE',
              simTime: clusterRef.current.tick,
            })
          }
          if (nextPipe !== pipelineRef.current) {
            pipelineRef.current = nextPipe
            rawDispatchPipeline({ type: 'HYDRATE_PIPELINE', state: nextPipe })
          }
        } else if (sceneIndex === 5) {
          // Rollout: tick cluster until v2 rollout completes
          let nextCluster = clusterRef.current
          if (nextCluster.rolloutStatus === 'rolling') {
            nextCluster = clusterReducer(nextCluster, { type: 'TICK' })
            nextCluster = clusterReducer(nextCluster, { type: 'TICK' })
            clusterRef.current = nextCluster
            rawDispatchCluster({ type: 'HYDRATE_STATE', state: nextCluster })
            const nextMon = monitoringReducer(monitoringRef.current, {
              type: 'TICK_MONITORING',
              clusterState: nextCluster,
              metrics: getClusterMetrics(nextCluster),
              simTime: nextCluster.tick,
            })
            monitoringRef.current = nextMon
            rawDispatchMonitoring({ type: 'HYDRATE_MONITORING', state: nextMon })
          }
        } else if (sceneIndex === 6) {
          // Alert: tick monitoring if unresolved alert not yet raised
          if (!monitoringRef.current.alerts.some((a) => !a.resolved)) {
            const nextMon = monitoringReducer(monitoringRef.current, {
              type: 'TICK_MONITORING',
              clusterState: clusterRef.current,
              metrics: getClusterMetrics(clusterRef.current),
              simTime: clusterRef.current.tick + 1,
            })
            monitoringRef.current = nextMon
            rawDispatchMonitoring({ type: 'HYDRATE_MONITORING', state: nextMon })
          }
        } else if (sceneIndex === 7) {
          // Diagnose & recover: after 3s of terminal inspection (73s+), execute real recovery
          if (elapsedSimSec >= 73 && !demoScene7RecoveredRef.current) {
            demoScene7RecoveredRef.current = true
            let nextCluster = clusterRef.current
            for (const pod of nextCluster.pods) {
              if (pod.readinessFailed || pod.phase === 'Unavailable') {
                nextCluster = clusterReducer(nextCluster, {
                  type: 'FAIL_POD_READINESS',
                  podIdOrName: pod.id,
                  failed: false,
                })
              }
            }
            if (nextCluster.rolloutStatus === 'stalled') {
              nextCluster = clusterReducer(nextCluster, { type: 'RECOVER_STALLED_ROLLOUT' })
            }
            nextCluster = clusterReducer(nextCluster, { type: 'TICK' })
            let nextMon = monitoringReducer(monitoringRef.current, {
              type: 'SET_SCENARIO',
              scenario: 'normal',
            })
            nextMon = monitoringReducer(nextMon, {
              type: 'TICK_MONITORING',
              clusterState: nextCluster,
              metrics: getClusterMetrics(nextCluster),
              simTime: nextCluster.tick + 3,
              marker: 'recovered',
            })
            clusterRef.current = nextCluster
            monitoringRef.current = nextMon
            rawDispatchCluster({ type: 'HYDRATE_STATE', state: nextCluster })
            rawDispatchMonitoring({ type: 'HYDRATE_MONITORING', state: nextMon })
            pushSharedEvent({
              source: 'kubernetes',
              type: 'POD_READY',
              resource: 'deployment/web-app',
              description: 'Recovered pod readiness probes; alerts auto-resolved',
            })
          }
        }
      } finally {
        isDemoDispatchRef.current = false
      }
    },
    [pushSharedEvent],
  )

  const getOrCreateDemoRunner = useCallback(
    (customClock?: DemoClock): DemoRunner => {
      if (customClock) {
        demoRunnerRef.current?.dispose()
        demoRunnerRef.current = null
        demoClockRef.current = customClock
      }
      if (!demoRunnerRef.current) {
        const runner = createDemoRunner(demoClockRef.current, {
          getEvalContext: () => ({
            pipeline: pipelineRef.current,
            cluster: clusterRef.current,
            metrics: getClusterMetrics(clusterRef.current),
            monitoring: monitoringRef.current,
          }),
          onDispatchScene: dispatchDemoSceneAction,
          onTickSceneEngine: tickDemoSceneEngine,
          onStateChange: (next) => {
            demoStateRef.current = next
            setDemoState(next)
          },
          onComplete: () => {
            setDemoSummaryOpen(true)
          },
        })
        demoRunnerRef.current = runner
        if (typeof window !== 'undefined') {
          ;(
            window as unknown as Record<string, unknown>
          ).__labDemoClock = demoClockRef.current
          ;(
            window as unknown as Record<string, unknown>
          ).__labDemoRunner = runner
        }
      }
      return demoRunnerRef.current
    },
    [dispatchDemoSceneAction, tickDemoSceneEngine],
  )

  const prepareDemo = useCallback(
    (
      _mode: 'recruiter',
      autoStart: boolean,
      options?: {
        onNavigateTool?: (view: LabView) => void
        reducedMotion?: boolean
        clock?: DemoClock
      },
    ) => {
      // Mutual exclusion: exit active LabJourneyBar before starting/preparing demo
      clearJourneyTimers()
      setJourneySummaryOpen(false)
      setJourney((prev) =>
        prev.active || !prev.dismissed ? { ...prev, active: false, dismissed: true } : prev,
      )

      if (options?.onNavigateTool) {
        demoNavCallbackRef.current = options.onNavigateTool
      }
      demoLastNavViewRef.current = null
      captureDemoWorkspaceIfNeeded()
      setDemoSummaryOpen(false)
      dispatchDemoSceneAction(0)

      const runner = getOrCreateDemoRunner(options?.clock)
      runner.prepare(autoStart, Boolean(options?.reducedMotion))
    },
    [
      captureDemoWorkspaceIfNeeded,
      clearJourneyTimers,
      dispatchDemoSceneAction,
      getOrCreateDemoRunner,
    ],
  )

  const startDemo = useCallback(
    (reducedMotion = false) => {
      captureDemoWorkspaceIfNeeded()
      setDemoSummaryOpen(false)
      getOrCreateDemoRunner().start(reducedMotion)
    },
    [captureDemoWorkspaceIfNeeded, getOrCreateDemoRunner],
  )

  const pauseDemo = useCallback(() => {
    demoRunnerRef.current?.pause()
  }, [])

  const resumeDemo = useCallback((reducedMotion = false) => {
    demoRunnerRef.current?.resume(reducedMotion)
  }, [])

  const seekDemoScene = useCallback(
    (sceneIndex: number, resumeAfterSeek = false, reducedMotion = false) => {
      const clamped = Math.max(
        0,
        Math.min(FROM_COMMIT_TO_RECOVERY_STEPS.length - 1, sceneIndex),
      )
      captureDemoWorkspaceIfNeeded()
      const built = buildDemoStateAtScene(clamped)
      isDemoDispatchRef.current = true
      try {
        clusterRef.current = built.cluster
        pipelineRef.current = built.pipeline
        monitoringRef.current = built.monitoring
        rawDispatchCluster({ type: 'HYDRATE_STATE', state: built.cluster })
        rawDispatchPipeline({ type: 'HYDRATE_PIPELINE', state: built.pipeline })
        rawDispatchMonitoring({ type: 'HYDRATE_MONITORING', state: built.monitoring })
        setSharedEvents(built.sharedEvents)
        setDemoTerminalFeed([])
        for (const cmd of built.terminalCommands) {
          pushDemoTerminalCommand(cmd)
        }
        demoScene7RecoveredRef.current = clamped >= 7
      } finally {
        isDemoDispatchRef.current = false
      }
      navigateDemoToolIfNeeded(built.targetView)
      setDemoSummaryOpen(clamped === 8)
      getOrCreateDemoRunner().seek(clamped, resumeAfterSeek, reducedMotion)
    },
    [
      captureDemoWorkspaceIfNeeded,
      getOrCreateDemoRunner,
      navigateDemoToolIfNeeded,
      pushDemoTerminalCommand,
    ],
  )

  const nextDemoScene = useCallback(
    (reducedMotion = false) => {
      const cur = demoStateRef.current.currentSceneIndex
      if (cur < FROM_COMMIT_TO_RECOVERY_STEPS.length - 1) {
        const wasPlaying = demoStateRef.current.status === 'playing'
        seekDemoScene(cur + 1, wasPlaying && !reducedMotion, reducedMotion)
      } else {
        setDemoSummaryOpen(true)
      }
    },
    [seekDemoScene],
  )

  const prevDemoScene = useCallback(
    (reducedMotion = false) => {
      const cur = demoStateRef.current.currentSceneIndex
      if (cur > 0) {
        const wasPlaying = demoStateRef.current.status === 'playing'
        seekDemoScene(cur - 1, wasPlaying && !reducedMotion, reducedMotion)
      }
    },
    [seekDemoScene],
  )

  const retryDemoScene = useCallback(
    (reducedMotion = false) => {
      const cur = demoStateRef.current.currentSceneIndex
      seekDemoScene(cur, !reducedMotion, reducedMotion)
    },
    [seekDemoScene],
  )

  const openDemoSummary = useCallback(() => {
    setDemoSummaryOpen(true)
  }, [])

  const closeDemoSummary = useCallback(() => {
    setDemoSummaryOpen(false)
  }, [])

  const exitDemo = useCallback(() => {
    demoRunnerRef.current?.exit()
    demoLastNavViewRef.current = null
    demoScene7RecoveredRef.current = false
    setDemoSummaryOpen(false)
    setActiveJourneyPanelRequest(null)
    setDemoState(DEFAULT_DEMO_STATE)
    setDemoTerminalFeed([])
    restoreDemoWorkspaceIfNeeded()
  }, [restoreDemoWorkspaceIfNeeded])

  const openShareSummary = useCallback((input?: ShareSummaryInput) => {
    const resolved: ShareSummaryInput = input ?? {
      source: 'lab',
      scenarioLabel: 'Engineering Lab Snapshot',
      pipelineStatus: pipelineRef.current.runStatus,
      releaseVersion: clusterRef.current.activeVersion,
      readyReplicas: getClusterMetrics(clusterRef.current).ready,
      desiredReplicas: getClusterMetrics(clusterRef.current).desired,
      activeAlerts: monitoringRef.current.alerts.filter((a) => !a.resolved).length,
      completedChallengeCount: completedChallengeIds.length,
    }
    setShareSummaryRequest(resolved)
    setShareSummaryInput(resolved)
    setShareSummaryOpen(true)
  }, [completedChallengeIds.length])

  const clearShareSummaryRequest = useCallback(() => {
    setShareSummaryRequest(null)
  }, [])

  const closeShareSummary = useCallback(() => {
    setShareSummaryOpen(false)
  }, [])

  const applyDbConnectivityIncidentPatch = useCallback(
    (patch: Partial<DbConnectivityIncidentState>, options?: { fromSeedOrReset?: boolean }) => {
      const prev = dbConnectivityRef.current
      const merged: DbConnectivityIncidentState = {
        ...prev,
        ...patch,
      }

      const recordDbAttemptTransition = (isValidFix: boolean) => {
        if (options?.fromSeedOrReset || isDemoDispatchRef.current) return
        setIncidentAttempts((attemptsPrev) => {
          const cur = attemptsPrev['db-connectivity']
          if (cur.phase === 'resolved') return attemptsPrev
          if (cur.phase === 'not-started') {
            return {
              ...attemptsPrev,
              'db-connectivity': {
                attemptId: `inc-${incidentAttemptSeqRef.current++}`,
                phase: isValidFix ? 'recovering' : 'active',
                observedFailure: true,
                correctiveActionTaken: isValidFix,
                startedAtTick: clusterRef.current.tick,
                resolvedAtTick: null,
              },
            }
          }
          if (isValidFix && cur.observedFailure) {
            return {
              ...attemptsPrev,
              'db-connectivity': {
                ...cur,
                phase: 'recovering',
                correctiveActionTaken: true,
              },
            }
          }
          return attemptsPrev
        })
      }

      if (merged.sourceSg === '0.0.0.0/0') {
        const next: DbConnectivityIncidentState = {
          ...merged,
          appHealthStatus: 'timeout',
          lastRejectedRule:
            'Rejected 0.0.0.0/0: opening RDS MySQL 3306 to the public internet violates least-privilege VPC isolation.',
        }
        dbConnectivityRef.current = next
        setDbConnectivityIncident(next)
        recordDbAttemptTransition(false)
        return
      }

      if (merged.sourceSg === 'sg-web-tier') {
        const next: DbConnectivityIncidentState = {
          ...merged,
          appHealthStatus: 'timeout',
          lastRejectedRule:
            'Rejected sg-web-tier: only the App Tier security group (sg-app-tier) should reach the isolated DB tier.',
        }
        dbConnectivityRef.current = next
        setDbConnectivityIncident(next)
        recordDbAttemptTransition(false)
        return
      }

      if (
        merged.routePrivateToIsolated &&
        merged.sourceSg === 'sg-app-tier' &&
        merged.allowedPort === 3306
      ) {
        const next: DbConnectivityIncidentState = {
          ...merged,
          appHealthStatus: 'connected',
          lastRejectedRule: undefined,
        }
        dbConnectivityRef.current = next
        setDbConnectivityIncident(next)
        recordDbAttemptTransition(true)
        if (prev.appHealthStatus !== 'connected') {
          pushSharedEvent({
            source: 'challenges',
            type: 'ALERT_RESOLVED',
            resource: 'rds/three-tier-db',
            description:
              'Remediated VPC DB connectivity: allowed TCP 3306 strictly from sg-app-tier.',
          })
        }
        return
      }

      const next: DbConnectivityIncidentState = {
        ...merged,
        appHealthStatus: 'timeout',
        lastRejectedRule: undefined,
      }
      dbConnectivityRef.current = next
      setDbConnectivityIncident(next)
      recordDbAttemptTransition(
        Boolean(patch.sourceSg === 'sg-app-tier' || (patch.allowedPort === 3306 && merged.sourceSg === 'sg-app-tier')),
      )
    },
    [pushSharedEvent],
  )

  const updateDbConnectivityIncident = useCallback(
    (patch: Partial<DbConnectivityIncidentState>) => {
      applyDbConnectivityIncidentPatch(patch)
    },
    [applyDbConnectivityIncidentPatch],
  )

  const revealIncidentHint = useCallback((id: IncidentId) => {
    setIncidentHintsShown((prev) => ({
      ...prev,
      [id]: (prev[id] ?? 0) + 1,
    }))
  }, [])

  const startIncidentAttempt = useCallback(
    (id: IncidentId) => {
      const c = clusterRef.current
      const m = getClusterMetrics(c)
      setSelectedIncidentId(id)
      const attemptId = `inc-${incidentAttemptSeqRef.current++}`
      setIncidentAttempts((prev) => ({
        ...prev,
        [id]: {
          attemptId,
          phase: 'active',
          observedFailure: true,
          correctiveActionTaken: false,
          startedAtTick: c.tick,
          resolvedAtTick: null,
        },
      }))

      switch (id) {
        case 'crashloop':
          dispatchCluster({ type: 'SEED_INCIDENT_POD', incident: 'crashloop' })
          break
        case 'imagepull':
          dispatchCluster({
            type: 'SEED_INCIDENT_POD',
            incident: 'imagepull',
            imageTag: 'mayur/netflix-app:missing-tag',
          })
          break
        case 'high-cpu':
          dispatchMonitoring({ type: 'SET_SCENARIO', scenario: 'resource-pressure' })
          rawDispatchMonitoring({
            type: 'TICK_MONITORING',
            clusterState: c,
            metrics: m,
            simTime: c.tick + 1,
          })
          break
        case 'readiness-probe': {
          const target = c.pods.find((p) => p.ready) ?? c.pods[0]
          if (target) {
            dispatchCluster({
              type: 'FAIL_POD_READINESS',
              podIdOrName: target.id,
              failed: true,
            })
          }
          break
        }
        case 'db-connectivity':
          applyDbConnectivityIncidentPatch(
            {
              routePrivateToIsolated: true,
              sourceSg: 'sg-stale-bastion',
              allowedPort: null,
            },
            { fromSeedOrReset: true },
          )
          break
        case 'failed-deploy':
          dispatchCluster({
            type: 'START_ROLLOUT',
            version: 'v2',
            maxSurge: c.maxSurge,
            maxUnavailable: c.maxUnavailable,
            failReadiness: true,
          })
          rawDispatchCluster({ type: 'TICK' })
          rawDispatchCluster({ type: 'TICK' })
          break
      }
    },
    [dispatchCluster, dispatchMonitoring, applyDbConnectivityIncidentPatch],
  )

  const resetIncidentAttempt = useCallback(
    (id: IncidentId) => {
      setIncidentAttempts((prev) => ({
        ...prev,
        [id]: createDefaultIncidentAttempts()[id],
      }))
      if (id === 'db-connectivity') {
        applyDbConnectivityIncidentPatch(
          {
            routePrivateToIsolated: true,
            sourceSg: 'sg-stale-bastion',
            allowedPort: null,
          },
          { fromSeedOrReset: true },
        )
      }
    },
    [applyDbConnectivityIncidentPatch],
  )

  const captureJourneyWorkspaceIfNeeded = useCallback(() => {
    if (!savedJourneyWorkspaceRef.current) {
      savedJourneyWorkspaceRef.current = {
        cluster: clusterRef.current,
        pipeline: pipelineRef.current,
        monitoring: monitoringRef.current,
        infraConfig: infraConfigRef.current,
        sharedEvents: sharedEventsRef.current,
        dbConnectivityIncident: dbConnectivityRef.current,
        incidentAttempts: incidentAttemptsRef.current,
      }
    }
  }, [])

  const restoreJourneyWorkspaceIfNeeded = useCallback(() => {
    const snap = savedJourneyWorkspaceRef.current
    savedJourneyWorkspaceRef.current = null
    if (snap) {
      rawDispatchCluster({ type: 'HYDRATE_STATE', state: snap.cluster })
      rawDispatchPipeline({ type: 'HYDRATE_PIPELINE', state: snap.pipeline })
      rawDispatchMonitoring({ type: 'HYDRATE_MONITORING', state: snap.monitoring })
      setInfraConfigState(snap.infraConfig)
      setSharedEvents(snap.sharedEvents)
      setDbConnectivityIncident(snap.dbConnectivityIncident)
      setIncidentAttempts(snap.incidentAttempts)
    }
  }, [])

  const applyRecruiterStep = useCallback((targetStep: number, preservePrior = true) => {
    const computed = runRecruiterStateForStep(targetStep)
    rawDispatchCluster({ type: 'HYDRATE_STATE', state: computed.cluster })
    rawDispatchPipeline({ type: 'HYDRATE_PIPELINE', state: computed.pipeline })
    rawDispatchMonitoring({ type: 'HYDRATE_MONITORING', state: computed.monitoring })
    setSharedEvents(computed.sharedEvents)

    const metricsNow = getClusterMetrics(computed.cluster)
    const priorStatuses = preservePrior ? (journeyRef.current.stepStatuses ?? {}) : {}
    const nextStatuses: Record<string, JourneyStepStatus> = {}
    for (const def of FROM_COMMIT_TO_RECOVERY_STEPS) {
      if (def.step <= targetStep && def.id !== 'summary') {
        const evalRes = evaluateJourneyStep(def.id, {
          pipeline: computed.pipeline,
          cluster: computed.cluster,
          metrics: metricsNow,
          monitoring: computed.monitoring,
          sharedEvents: computed.sharedEvents,
          priorStatus: priorStatuses[def.id],
        })
        nextStatuses[def.id] =
          evalRes.completed || priorStatuses[def.id] === 'completed'
            ? 'completed'
            : 'previewed'
      } else if (def.id === 'summary' && targetStep === 9) {
        const allEightDone = FROM_COMMIT_TO_RECOVERY_STEPS.slice(0, 8).every(
          (s) => nextStatuses[s.id] === 'completed',
        )
        nextStatuses.summary = allEightDone ? 'completed' : 'pending'
      } else {
        nextStatuses[def.id] = 'pending'
      }
    }
    return nextStatuses
  }, [])

  // Journey Controls ("From Commit to Recovery")
  const startJourney = useCallback(
    (mode: 'recruiter' | 'engineer' = 'recruiter') => {
      clearJourneyTimers()
      if (demoStateRef.current.active) {
        exitDemo()
      }
      captureJourneyWorkspaceIfNeeded()
      setJourneySummaryOpen(false)

      if (mode === 'recruiter') {
        const initialStatuses = applyRecruiterStep(1, false)
        setJourney({
          active: true,
          mode,
          step: 1,
          dismissed: false,
          stepStatuses: initialStatuses,
        })
      } else {
        const freshCluster = createInitialClusterState()
        const freshPipeline = createInitialPipelineState()
        const freshMonitoring = makeSeedMonitoringPoints(freshCluster, 'normal')
        rawDispatchCluster({ type: 'HYDRATE_STATE', state: freshCluster })
        rawDispatchPipeline({ type: 'HYDRATE_PIPELINE', state: freshPipeline })
        rawDispatchMonitoring({ type: 'HYDRATE_MONITORING', state: freshMonitoring })
        setSharedEvents([])
        setJourney({
          active: true,
          mode,
          step: 1,
          dismissed: false,
          stepStatuses: {},
        })
      }

      const firstStep = FROM_COMMIT_TO_RECOVERY_STEPS[0]
      if (firstStep.panel) {
        setActiveJourneyPanelRequest({
          step: firstStep.step,
          panel: firstStep.panel,
          nonce: panelRequestSeqRef.current++,
        })
      } else {
        setActiveJourneyPanelRequest(null)
      }
    },
    [applyRecruiterStep, captureJourneyWorkspaceIfNeeded, clearJourneyTimers, exitDemo],
  )

  const navigateJourneyStep = useCallback(
    (rawStep: number, onOpenTool?: (view: LabView) => void) => {
      const clampedStep = Math.max(
        1,
        Math.min(FROM_COMMIT_TO_RECOVERY_STEPS.length, rawStep),
      )
      const targetDef =
        FROM_COMMIT_TO_RECOVERY_STEPS.find((s) => s.step === clampedStep) ??
        FROM_COMMIT_TO_RECOVERY_STEPS[0]

      const prevJourney = journeyRef.current
      if (prevJourney.mode === 'recruiter') {
        const nextStatuses = applyRecruiterStep(clampedStep)
        setJourney({
          ...prevJourney,
          active: true,
          dismissed: false,
          step: clampedStep,
          stepStatuses: nextStatuses,
        })
      } else {
        const currentMetrics = getClusterMetrics(clusterRef.current)
        const nextStatuses: Record<string, JourneyStepStatus> = {
          ...(prevJourney.stepStatuses ?? {}),
        }
        const prevStep = prevJourney.step
        if (clampedStep > prevStep) {
          for (const s of FROM_COMMIT_TO_RECOVERY_STEPS) {
            if (s.step >= prevStep && s.step < clampedStep && s.id !== 'summary') {
              const evalRes = evaluateJourneyStep(s.id, {
                pipeline: pipelineRef.current,
                cluster: clusterRef.current,
                metrics: currentMetrics,
                monitoring: monitoringRef.current,
                sharedEvents: sharedEventsRef.current,
                stepStatuses: nextStatuses,
                priorStatus: nextStatuses[s.id],
                isAdvancingPast: true,
              })
              nextStatuses[s.id] = evalRes.status
            }
          }
        } else if (clampedStep < prevStep) {
          const evalRes = evaluateJourneyStep(targetDef.id, {
            pipeline: pipelineRef.current,
            cluster: clusterRef.current,
            metrics: currentMetrics,
            monitoring: monitoringRef.current,
            sharedEvents: sharedEventsRef.current,
            stepStatuses: nextStatuses,
            priorStatus: nextStatuses[targetDef.id],
            isRevisiting: true,
          })
          nextStatuses[targetDef.id] = evalRes.status
        }

        const liveTargetEval = evaluateJourneyStep(targetDef.id, {
          pipeline: pipelineRef.current,
          cluster: clusterRef.current,
          metrics: currentMetrics,
          monitoring: monitoringRef.current,
          sharedEvents: sharedEventsRef.current,
          stepStatuses: nextStatuses,
          priorStatus: nextStatuses[targetDef.id],
        })
        if (liveTargetEval.completed) {
          nextStatuses[targetDef.id] = 'completed'
        }

        setJourney({
          ...prevJourney,
          active: true,
          dismissed: false,
          step: clampedStep,
          stepStatuses: nextStatuses,
        })
      }

      if (targetDef.panel) {
        setActiveJourneyPanelRequest({
          step: targetDef.step,
          panel: targetDef.panel,
          nonce: panelRequestSeqRef.current++,
        })
      } else {
        setActiveJourneyPanelRequest(null)
      }

      onOpenTool?.(targetDef.tool)
    },
    [applyRecruiterStep],
  )

  const setJourneyStep = useCallback(
    (step: number) => {
      navigateJourneyStep(step)
    },
    [navigateJourneyStep],
  )

  const setJourneyMode = useCallback(
    (mode: 'recruiter' | 'engineer') => {
      const currentStep = journeyRef.current.step
      if (mode === 'recruiter') {
        const nextStatuses = applyRecruiterStep(currentStep)
        setJourney((prev) => ({
          ...prev,
          mode,
          stepStatuses: nextStatuses,
        }))
      } else {
        setJourney((prev) => ({ ...prev, mode }))
      }
    },
    [applyRecruiterStep],
  )

  const exitJourney = useCallback(() => {
    clearJourneyTimers()
    setJourneySummaryOpen(false)
    setActiveJourneyPanelRequest(null)
    restoreJourneyWorkspaceIfNeeded()
    setJourney((prev) => ({ ...prev, active: false, dismissed: true }))
  }, [clearJourneyTimers, restoreJourneyWorkspaceIfNeeded])

  const restartJourney = useCallback(
    (modeOverride?: 'recruiter' | 'engineer') => {
      clearJourneyTimers()
      const mode = modeOverride ?? journeyRef.current.mode
      captureJourneyWorkspaceIfNeeded()
      setJourneySummaryOpen(false)

      if (mode === 'recruiter') {
        const nextStatuses = applyRecruiterStep(1, false)
        setJourney({
          active: true,
          mode,
          step: 1,
          dismissed: false,
          stepStatuses: nextStatuses,
        })
      } else {
        const freshCluster = createInitialClusterState()
        const freshPipeline = createInitialPipelineState()
        const freshMonitoring = makeSeedMonitoringPoints(freshCluster, 'normal')
        rawDispatchCluster({ type: 'HYDRATE_STATE', state: freshCluster })
        rawDispatchPipeline({ type: 'HYDRATE_PIPELINE', state: freshPipeline })
        rawDispatchMonitoring({ type: 'HYDRATE_MONITORING', state: freshMonitoring })
        setSharedEvents([])
        setJourney({
          active: true,
          mode,
          step: 1,
          dismissed: false,
          stepStatuses: {},
        })
      }
      setActiveJourneyPanelRequest(null)
    },
    [applyRecruiterStep, captureJourneyWorkspaceIfNeeded, clearJourneyTimers],
  )

  const openJourneySummary = useCallback(() => {
    setJourneySummaryOpen(true)
  }, [])

  const closeJourneySummary = useCallback(() => {
    setJourneySummaryOpen(false)
  }, [])

  const finishJourney = useCallback(() => {
    setJourneySummaryOpen(true)
  }, [])

  // Live Engineer-mode predicate promotion for the active journey step
  useEffect(() => {
    if (!journey.active || journey.dismissed || journey.mode !== 'engineer') return
    const currentDef = FROM_COMMIT_TO_RECOVERY_STEPS.find((s) => s.step === journey.step)
    if (!currentDef || currentDef.id === 'summary') return
    const currentMetrics = getClusterMetrics(cluster)
    const evalRes = evaluateJourneyStep(currentDef.id, {
      pipeline,
      cluster,
      metrics: currentMetrics,
      monitoring,
      sharedEvents,
      stepStatuses: journey.stepStatuses,
      priorStatus: journey.stepStatuses?.[currentDef.id],
    })
    if (evalRes.completed && journey.stepStatuses?.[currentDef.id] !== 'completed') {
      setJourney((prev) => ({
        ...prev,
        stepStatuses: {
          ...(prev.stepStatuses ?? {}),
          [currentDef.id]: 'completed',
        },
      }))
    }
  }, [
    journey.active,
    journey.dismissed,
    journey.mode,
    journey.step,
    journey.stepStatuses,
    cluster,
    pipeline,
    monitoring,
    sharedEvents,
  ])

  // Isolated Challenge Session Controls (driven declaratively from challenge.initialSetup)
  const applyChallengeInitialState = useCallback((challenge: ChallengeDefinition) => {
    const freshCluster = createInitialClusterState()
    const freshPipeline = createInitialPipelineState()
    const setup = challenge.initialSetup
    let nextCluster = freshCluster
    let nextPipeline = freshPipeline
    let nextInfra = { ...DEFAULT_SHARED_INFRA_CONFIG }

    if (setup.nodeCapacity !== undefined) {
      nextCluster = {
        ...nextCluster,
        nodes: nextCluster.nodes.map((n) => ({ ...n, capacity: setup.nodeCapacity! })),
      }
    }

    if (setup.replicas !== undefined) {
      nextCluster = clusterReducer(nextCluster, {
        type: 'SET_REPLICAS',
        replicas: setup.replicas,
      })
    }

    if (setup.rolloutVersion) {
      nextCluster = clusterReducer(nextCluster, {
        type: 'START_ROLLOUT',
        version: setup.rolloutVersion,
        failReadiness: Boolean(setup.rolloutFailReadiness),
      })
      nextCluster = clusterReducer(nextCluster, { type: 'TICK' })
      if (setup.rolloutFailReadiness) {
        nextCluster = clusterReducer(nextCluster, { type: 'TICK' })
      }
    }

    if (setup.deleteOnePod) {
      const target =
        nextCluster.pods.find((p) => p.phase === 'Running' && p.ready) ?? nextCluster.pods[0]
      if (target) {
        nextCluster = clusterReducer(nextCluster, {
          type: 'DELETE_POD',
          podIdOrName: target.id,
        })
      }
    }

    if (setup.failOneReadiness) {
      const target =
        nextCluster.pods.find((p) => p.phase === 'Running' && p.ready) ?? nextCluster.pods[0]
      if (target) {
        nextCluster = clusterReducer(nextCluster, {
          type: 'FAIL_POD_READINESS',
          podIdOrName: target.id,
          failed: true,
        })
      }
    }

    if (setup.incidentPod) {
      nextCluster = clusterReducer(nextCluster, {
        type: 'SEED_INCIDENT_POD',
        incident: setup.incidentPod,
        imageTag: setup.imageTag,
      })
    }

    if (setup.pipelineScenario) {
      nextPipeline = pipelineReducer(nextPipeline, {
        type: 'SET_SCENARIO',
        scenario: setup.pipelineScenario,
      })
    }

    const nextMonitoring = makeSeedMonitoringPoints(
      nextCluster,
      setup.monitoringScenario ?? 'normal',
    )

    if (setup.infraPresetId) {
      const preset = COST_PRESETS.find((p) => p.id === setup.infraPresetId)
      if (preset) {
        nextInfra = { ...preset.config }
      } else {
        nextInfra = {
          ...DEFAULT_SHARED_INFRA_CONFIG,
          sourceArchitectureId: setup.infraPresetId,
        }
      }
    }

    rawDispatchCluster({ type: 'HYDRATE_STATE', state: nextCluster })
    rawDispatchPipeline({ type: 'HYDRATE_PIPELINE', state: nextPipeline })
    rawDispatchMonitoring({ type: 'HYDRATE_MONITORING', state: nextMonitoring })
    setInfraConfigState(nextInfra)

    const hasPending = getClusterMetrics(nextCluster).pending > 0
    const hasReadinessFail = nextCluster.pods.some((p) => p.readinessFailed)
    const hasUnavailable = getClusterMetrics(nextCluster).unavailable > 0
    const hasIncidentPod = Boolean(setup.incidentPod)

    setChallengeBaseline(
      createInitialChallengeBaseline({
        sessionStarted: true,
        startedAtTick: nextCluster.tick,
        initialReplicas: nextCluster.desiredReplicas,
        initialNodeCapacity: nextCluster.nodes[0]?.capacity ?? 5,
        initialVersion: nextCluster.activeVersion,
        initialEventCount: nextCluster.events.length,
        initialSharedEventCount: sharedEventsRef.current.length,
        sawPendingPod: hasPending,
        sawUnavailablePod: hasUnavailable || Boolean(setup.deleteOnePod),
        sawStalledRollout: nextCluster.rolloutStatus === 'stalled',
        sawReadinessFailure: hasReadinessFail,
        sawFailure:
          nextCluster.rolloutStatus === 'stalled' ||
          hasReadinessFail ||
          hasUnavailable ||
          hasIncidentPod ||
          Boolean(setup.deleteOnePod),
        sawTrafficSpike: nextMonitoring.scenario === 'traffic-spike',
      }),
    )
  }, [])

  const startChallengeSession = useCallback(
    (challenge: ChallengeDefinition) => {
      if (!savedWorkspaceRef.current) {
        savedWorkspaceRef.current = {
          cluster: clusterRef.current,
          pipeline: pipelineRef.current,
          monitoring: monitoringRef.current,
          infraConfig: infraConfigRef.current,
          sharedEvents: sharedEventsRef.current,
          dbConnectivityIncident: dbConnectivityRef.current,
          incidentAttempts: incidentAttemptsRef.current,
        }
      }
      setActiveChallengeId(challenge.id)
      applyChallengeInitialState(challenge)
    },
    [applyChallengeInitialState],
  )

  const exitChallengeSession = useCallback(() => {
    const snap = savedWorkspaceRef.current
    savedWorkspaceRef.current = null
    setActiveChallengeId(null)
    setChallengeBaseline(createInitialChallengeBaseline())
    if (snap) {
      rawDispatchCluster({ type: 'HYDRATE_STATE', state: snap.cluster })
      rawDispatchPipeline({ type: 'HYDRATE_PIPELINE', state: snap.pipeline })
      rawDispatchMonitoring({ type: 'HYDRATE_MONITORING', state: snap.monitoring })
      setInfraConfigState(snap.infraConfig)
      setSharedEvents(snap.sharedEvents)
      setDbConnectivityIncident(snap.dbConnectivityIncident)
      setIncidentAttempts(snap.incidentAttempts)
    }
  }, [])

  const resetChallengeSession = useCallback(
    (challenge: ChallengeDefinition) => {
      applyChallengeInitialState(challenge)
    },
    [applyChallengeInitialState],
  )

  const markChallengeComplete = useCallback(
    (id: string) => {
      setCompletedChallengeIds((prev) => {
        if (prev.includes(id)) return prev
        const next = [...prev, id]
        mergeLabEnvelope({ completedChallengeIds: next })
        return next
      })
      pushSharedEvent({
        source: 'challenges',
        type: 'CHALLENGE_COMPLETED',
        resource: id,
        description: `Completed challenge ${id}`,
      })
    },
    [pushSharedEvent],
  )

  const recordChallengeCommand = useCallback((command: string) => {
    if (!activeChallengeIdRef.current) return
    setChallengeBaseline((b) => ({
      ...b,
      commandsExecutedDuringSession: [...b.commandsExecutedDuringSession, command].slice(-60),
    }))
  }, [])

  const recordChallengeArchCompare = useCallback(
    (archA: InfraArchId, archB: InfraArchId, _failureScenario: string) => {
      if (!activeChallengeIdRef.current) return
      setChallengeBaseline((b) => ({
        ...b,
        comparedArchitectures: true,
        selectedArchPair: [archA, archB],
        inspectedSpoF: true,
      }))
    },
    [],
  )

  const recordChallengeCostEvaluated = useCallback((monthlyUsd: number) => {
    if (!activeChallengeIdRef.current) return
    setChallengeBaseline((b) => ({
      ...b,
      initialMonthlyUsd: b.initialMonthlyUsd ?? monthlyUsd,
      costEdited: b.costEdited || (b.initialMonthlyUsd !== undefined && Math.abs(monthlyUsd - b.initialMonthlyUsd) > 0.01),
    }))
  }, [])

  const recordChallengePipelineInspected = useCallback((stageId: PipelineStageId) => {
    if (!activeChallengeIdRef.current) return
    setChallengeBaseline((b) => ({ ...b, inspectedPipelineStageId: stageId }))
  }, [])

  const metrics = useMemo(() => getClusterMetrics(cluster), [cluster])

  // Reconcile per-incident attempts across ALL lab routes so progress persists when leaving Challenges
  // and resolves only when observedFailure + correctiveActionTaken + verified recovery hold.
  useEffect(() => {
    if (demoState.active) return
    setIncidentAttempts((prev) => {
      let changed = false
      const next = { ...prev }
      for (const id of ALL_INCIDENT_IDS) {
        const cur = prev[id]
        if (cur.phase === 'not-started') continue
        const failing = isIncidentConditionFailing(id, cluster, metrics, monitoring, dbConnectivityIncident)
        const healthy = isIncidentConditionHealthy(id, cluster, metrics, monitoring, dbConnectivityIncident)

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
  }, [
    demoState.active,
    cluster,
    metrics,
    monitoring,
    dbConnectivityIncident,
  ])

  // Advance simulated ticks while ANY incident attempt is actively recovering (even off /lab/challenges)
  const hasRecoveringIncidentAttempt = useMemo(
    () => ALL_INCIDENT_IDS.some((id) => incidentAttempts[id].phase === 'recovering'),
    [incidentAttempts],
  )
  const isHighCpuRecovering = incidentAttempts['high-cpu'].phase === 'recovering'
  useEffect(() => {
    if (!hasRecoveringIncidentAttempt || isDocumentHidden || demoState.active) return
    const timer = window.setInterval(() => {
      rawDispatchCluster({ type: 'TICK' })
      if (isHighCpuRecovering) {
        const c = clusterRef.current
        rawDispatchMonitoring({
          type: 'TICK_MONITORING',
          clusterState: c,
          metrics: getClusterMetrics(c),
          simTime: c.tick + 1,
        })
      }
    }, 350)
    return () => window.clearInterval(timer)
  }, [hasRecoveringIncidentAttempt, isHighCpuRecovering, isDocumentHidden, demoState.active])

  const activeChallengeEvaluation = useMemo<ChallengeEvaluationResult | null>(() => {
    if (!activeChallengeId) return null
    const def = getChallengeById(activeChallengeId)
    if (!def) return null
    return evaluateChallenge(activeChallengeId, {
      challengeId: activeChallengeId,
      baseline: challengeBaseline,
      cluster,
      metrics,
      pipeline,
      monitoring,
      infraConfig,
    })
  }, [activeChallengeId, challengeBaseline, cluster, metrics, pipeline, monitoring, infraConfig])

  // Auto-mark active challenge completed once evaluator passes
  useEffect(() => {
    if (activeChallengeId && activeChallengeEvaluation?.passed) {
      markChallengeComplete(activeChallengeId)
    }
  }, [activeChallengeId, activeChallengeEvaluation?.passed, markChallengeComplete])

  // Scoped Resets
  const resetCluster = useCallback(() => {
    resetClusterStorage()
    rawDispatchCluster({ type: 'RESET_CLUSTER' })
    recordToolActivity('kubernetes', 'Reset mayur-lab to 3 ready v1 pods')
  }, [recordToolActivity])

  const resetPipeline = useCallback(() => {
    rawDispatchPipeline({ type: 'RESET_PIPELINE' })
    recordToolActivity('pipeline', 'Reset pipeline simulator')
  }, [recordToolActivity])

  const resetMonitoring = useCallback(() => {
    rawDispatchMonitoring({
      type: 'HYDRATE_MONITORING',
      state: makeSeedMonitoringPoints(clusterRef.current, 'normal'),
    })
    recordToolActivity('monitoring', 'Reset monitoring dashboard')
  }, [recordToolActivity])

  const resetInfraConfig = useCallback(() => {
    setInfraConfigState(DEFAULT_SHARED_INFRA_CONFIG)
    recordToolActivity('aws-cost', 'Reset AWS cost config to default')
  }, [recordToolActivity])

  const resetChallenges = useCallback(() => {
    setCompletedChallengeIds([])
    resetK8sChallengesStorage()
    mergeLabEnvelope({ completedChallengeIds: [] }, { forceOverwriteOnReset: true })
  }, [])

  const resetLearningProgress = useCallback(() => {
    clearJourneyTimers()
    savedJourneyWorkspaceRef.current = null
    setJourneySummaryOpen(false)
    setActiveJourneyPanelRequest(null)
    setCompletedChallengeIds([])
    setJourney(DEFAULT_JOURNEY_STATE)
    resetLearningProgressStorage()
    mergeLabEnvelope(
      {
        completedChallengeIds: [],
        journeyState: DEFAULT_JOURNEY_STATE,
        journeyProgress: {
          mode: DEFAULT_JOURNEY_STATE.mode,
          currentStep: 1,
          stepStatuses: {},
          updatedAt: Date.now(),
        },
      },
      { forceOverwriteOnReset: true },
    )
  }, [clearJourneyTimers])

  const resetSharedEnvironment = useCallback(() => {
    const freshCluster = createInitialClusterState()
    rawDispatchCluster({ type: 'HYDRATE_STATE', state: freshCluster })
    rawDispatchPipeline({ type: 'RESET_PIPELINE' })
    rawDispatchMonitoring({
      type: 'HYDRATE_MONITORING',
      state: makeSeedMonitoringPoints(freshCluster, 'normal'),
    })
    setInfraConfigState(DEFAULT_SHARED_INFRA_CONFIG)
    setSharedEvents([])
    setDbConnectivityIncident(DEFAULT_DB_CONNECTIVITY_STATE)
    setIncidentAttempts(createDefaultIncidentAttempts())
    setIncidentHintsShown({})
    mergeLabEnvelope(
      {
        cluster: freshCluster,
        pipelineState: createInitialPipelineState(),
        monitoringScenario: 'normal',
        infraConfig: DEFAULT_SHARED_INFRA_CONFIG,
        sharedEvents: [],
        incidentHistory: [],
      },
      { forceOverwriteOnReset: true },
    )
  }, [])

  const resetAllLab = useCallback(() => {
    clearJourneyTimers()
    savedWorkspaceRef.current = null
    savedJourneyWorkspaceRef.current = null
    setActiveChallengeId(null)
    setChallengeBaseline(createInitialChallengeBaseline())
    setJourneySummaryOpen(false)
    setActiveJourneyPanelRequest(null)
    setDemoState(DEFAULT_DEMO_STATE)
    setDemoTerminalFeed([])
    setShareSummaryOpen(false)
    setShareSummaryInput(null)
    resetAllLabStorage()
    const freshCluster = createInitialClusterState()
    rawDispatchCluster({ type: 'HYDRATE_STATE', state: freshCluster })
    rawDispatchPipeline({ type: 'RESET_PIPELINE' })
    rawDispatchMonitoring({
      type: 'HYDRATE_MONITORING',
      state: makeSeedMonitoringPoints(freshCluster, 'normal'),
    })
    setInfraConfigState(DEFAULT_SHARED_INFRA_CONFIG)
    setSharedEvents([])
    setDbConnectivityIncident(DEFAULT_DB_CONNECTIVITY_STATE)
    setIncidentAttempts(createDefaultIncidentAttempts())
    setIncidentHintsShown({})
    setSelectedIncidentId('db-connectivity')
    setLastOpenedToolState(null)
    setLastToolActivity({})
    setRecentTools([])
    setFavoriteTools([])
    setJourney(DEFAULT_JOURNEY_STATE)
    setCompletedChallengeIds([])
    setGuidedTourOpen(false)
  }, [clearJourneyTimers])

  const getYaml = useCallback(
    (resource?: SelectedResourceRef | null) =>
      generateYaml(clusterRef.current, resource ?? clusterRef.current.selectedResource),
    [],
  )

  const stepStatuses = useMemo<Record<string, JourneyStepStatus>>(
    () => journey.stepStatuses ?? {},
    [journey.stepStatuses],
  )

  const journeySummary = useMemo<JourneySummary>(
    () =>
      computeJourneySummary({
        pipeline,
        cluster,
        metrics,
        monitoring,
        sharedEvents,
        stepStatuses,
        timelineEvents,
      }),
    [pipeline, cluster, metrics, monitoring, sharedEvents, stepStatuses, timelineEvents],
  )

  const liveSummary = useMemo<LabLiveSummary>(() => {
    const activeAlerts = monitoring.alerts.filter((a) => !a.resolved).length
    return {
      readyReplicas: metrics.ready,
      desiredReplicas: metrics.desired,
      activeVersion: cluster.activeVersion,
      rolloutStatus: cluster.rolloutStatus,
      latestPipelineStatus: pipeline.runStatus,
      latestPipelineRelease: pipeline.imageTag,
      activeAlerts,
      completedChallenges: completedChallengeIds.length,
      totalChallenges: CHALLENGE_REGISTRY.length,
    }
  }, [
    metrics.ready,
    metrics.desired,
    cluster.activeVersion,
    cluster.rolloutStatus,
    pipeline.runStatus,
    pipeline.imageTag,
    monitoring.alerts,
    completedChallengeIds.length,
  ])

  const clusterCtx = useMemo<ClusterContextValue>(
    () => ({
      state: cluster,
      dispatch: dispatchCluster,
      metrics,
      getYaml,
      resetCluster,
    }),
    [cluster, dispatchCluster, metrics, getYaml, resetCluster],
  )

  const pipelineCtx = useMemo<PipelineContextValue>(
    () => ({
      pipeline,
      dispatchPipeline,
      deployPipelineToCluster,
      rollbackFromPipeline,
      resetPipeline,
    }),
    [pipeline, dispatchPipeline, deployPipelineToCluster, rollbackFromPipeline, resetPipeline],
  )

  const monitoringCtx = useMemo<MonitoringContextValue>(
    () => ({
      monitoring,
      dispatchMonitoring,
      triggerClusterScenario,
      resetMonitoring,
    }),
    [monitoring, dispatchMonitoring, triggerClusterScenario, resetMonitoring],
  )

  const labMetaCtx = useMemo<LabMetaContextValue>(
    () => ({
      lastOpenedTool,
      lastToolActivity,
      recentTools,
      favoriteTools,
      recordToolOpened,
      setLastOpenedLab,
      recordToolActivity,
      toggleFavoriteTool,
      sharedEvents,
      pushSharedEvent,
      infraConfig,
      setInfraConfig,
      resetInfraConfig,
      journey,
      stepStatuses,
      activeJourneyPanelRequest,
      clearJourneyPanelRequest,
      journeySummaryOpen,
      journeySummary,
      openJourneySummary,
      closeJourneySummary,
      finishJourney,
      startJourney,
      navigateJourneyStep,
      setJourneyStep,
      setJourneyMode,
      exitJourney,
      restartJourney,
      timelineEvents,
      demoState,
      demoSummaryOpen,
      openDemoSummary,
      closeDemoSummary,
      prepareDemo,
      startDemo,
      pauseDemo,
      resumeDemo,
      nextDemoScene,
      prevDemoScene,
      seekDemoScene,
      retryDemoScene,
      pauseDemoForManualAction,
      setDemoNavigateHandler,
      exitDemo,
      demoTerminalFeed,
      pushDemoTerminalCommand,
      clearDemoTerminalFeed,
      openShareSummary,
      clearShareSummaryRequest,
      shareSummaryRequest,
      shareSummaryOpen,
      shareSummaryInput,
      closeShareSummary,
      dbConnectivityIncident,
      updateDbConnectivityIncident,
      incidentAttempts,
      selectedIncidentId,
      setSelectedIncidentId,
      incidentHintsShown,
      revealIncidentHint,
      startIncidentAttempt,
      resetIncidentAttempt,
      completedChallengeIds,
      completedChallenges: completedChallengeIds,
      activeChallengeId,
      activeChallengeEvaluation,
      startChallengeSession,
      exitChallengeSession,
      resetChallengeSession,
      markChallengeComplete,
      recordChallengeCommand,
      recordChallengeArchCompare,
      recordChallengeCostEvaluated,
      recordChallengePipelineInspected,
      resetChallenges,
      resetLearningProgress,
      resetSharedEnvironment,
      resetAllLab,
      guidedTourOpen,
      setGuidedTourOpen,
      liveSummary,
    }),
    [
      lastOpenedTool,
      lastToolActivity,
      recentTools,
      favoriteTools,
      recordToolOpened,
      setLastOpenedLab,
      recordToolActivity,
      toggleFavoriteTool,
      sharedEvents,
      pushSharedEvent,
      infraConfig,
      setInfraConfig,
      resetInfraConfig,
      journey,
      stepStatuses,
      activeJourneyPanelRequest,
      clearJourneyPanelRequest,
      journeySummaryOpen,
      journeySummary,
      openJourneySummary,
      closeJourneySummary,
      finishJourney,
      startJourney,
      navigateJourneyStep,
      setJourneyStep,
      setJourneyMode,
      exitJourney,
      restartJourney,
      timelineEvents,
      demoState,
      demoSummaryOpen,
      openDemoSummary,
      closeDemoSummary,
      prepareDemo,
      startDemo,
      pauseDemo,
      resumeDemo,
      nextDemoScene,
      prevDemoScene,
      seekDemoScene,
      retryDemoScene,
      pauseDemoForManualAction,
      setDemoNavigateHandler,
      exitDemo,
      demoTerminalFeed,
      pushDemoTerminalCommand,
      clearDemoTerminalFeed,
      openShareSummary,
      clearShareSummaryRequest,
      shareSummaryRequest,
      shareSummaryOpen,
      shareSummaryInput,
      closeShareSummary,
      dbConnectivityIncident,
      updateDbConnectivityIncident,
      incidentAttempts,
      selectedIncidentId,
      incidentHintsShown,
      revealIncidentHint,
      startIncidentAttempt,
      resetIncidentAttempt,
      completedChallengeIds,
      activeChallengeId,
      activeChallengeEvaluation,
      startChallengeSession,
      exitChallengeSession,
      resetChallengeSession,
      markChallengeComplete,
      recordChallengeCommand,
      recordChallengeArchCompare,
      recordChallengeCostEvaluated,
      recordChallengePipelineInspected,
      resetChallenges,
      resetLearningProgress,
      resetSharedEnvironment,
      resetAllLab,
      guidedTourOpen,
      liveSummary,
    ],
  )

  return (
    <LabMetaContext.Provider value={labMetaCtx}>
      <ClusterContext.Provider value={clusterCtx}>
        <PipelineContext.Provider value={pipelineCtx}>
          <MonitoringContext.Provider value={monitoringCtx}>
            {children}
          </MonitoringContext.Provider>
        </PipelineContext.Provider>
      </ClusterContext.Provider>
    </LabMetaContext.Provider>
  )
}

export function useCluster(): ClusterContextValue {
  const ctx = useContext(ClusterContext)
  if (!ctx) throw new Error('useCluster must be used inside a SimulationProvider')
  return ctx
}

export function usePipeline(): PipelineContextValue {
  const ctx = useContext(PipelineContext)
  if (!ctx) throw new Error('usePipeline must be used inside a SimulationProvider')
  return ctx
}

export function useMonitoring(): MonitoringContextValue {
  const ctx = useContext(MonitoringContext)
  if (!ctx) throw new Error('useMonitoring must be used inside a SimulationProvider')
  return ctx
}

export function useLabMeta(): LabMetaContextValue {
  const ctx = useContext(LabMetaContext)
  if (!ctx) throw new Error('useLabMeta must be used inside a SimulationProvider')
  return ctx
}

export function useOptionalLabMeta(): LabMetaContextValue | null {
  return useContext(LabMetaContext)
}

export function useSimulation(): SimulationContextValue {
  const cluster = useCluster()
  const meta = useLabMeta()
  return useMemo(
    () => ({
      ...cluster,
      completedChallenges: meta.completedChallenges,
      completedChallengeIds: meta.completedChallengeIds,
      markChallengeComplete: meta.markChallengeComplete,
      resetChallenges: meta.resetChallenges,
      lastOpenedLab: meta.lastOpenedTool ?? 'home',
      setLastOpenedLab: meta.setLastOpenedLab,
      resetAllLab: meta.resetAllLab,
      guidedTourOpen: meta.guidedTourOpen,
      setGuidedTourOpen: meta.setGuidedTourOpen,
      demoState: meta.demoState,
      demoTerminalFeed: meta.demoTerminalFeed,
      pushDemoTerminalCommand: meta.pushDemoTerminalCommand,
      prepareDemo: meta.prepareDemo,
      startDemo: meta.startDemo,
      pauseDemo: meta.pauseDemo,
      resumeDemo: meta.resumeDemo,
      nextDemoScene: meta.nextDemoScene,
      prevDemoScene: meta.prevDemoScene,
      seekDemoScene: meta.seekDemoScene,
      retryDemoScene: meta.retryDemoScene,
      exitDemo: meta.exitDemo,
      pauseDemoForManualAction: meta.pauseDemoForManualAction,
      dbConnectivityIncident: meta.dbConnectivityIncident,
      updateDbConnectivityIncident: meta.updateDbConnectivityIncident,
      openShareSummary: meta.openShareSummary,
      clearShareSummaryRequest: meta.clearShareSummaryRequest,
      shareSummaryRequest: meta.shareSummaryRequest,
    }),
    [cluster, meta],
  )
}

// Re-export type for convenience
export type { LabEventType }
