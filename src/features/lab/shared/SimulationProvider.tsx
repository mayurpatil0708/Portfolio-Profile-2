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
} from './persistence.ts'
import {
  DEFAULT_SHARED_INFRA_CONFIG,
  type ChallengeDefinition,
  type InfraArchId,
  type JourneyState,
  type LabEventType,
  type MonitoringScenarioId,
  type MonitoringState,
  type PipelineStageId,
  type PipelineState,
  type SharedInfraConfig,
  type SharedLabEvent,
} from './labTypes.ts'
import { isLabToolId } from './labRegistry.ts'
import type {
  ClusterMetrics,
  ClusterState,
  PodVersion,
  SelectedResourceRef,
  SimAction,
  SimSpeed,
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
  startJourney: (mode?: 'recruiter' | 'engineer') => void
  setJourneyStep: (step: number) => void
  setJourneyMode: (mode: 'recruiter' | 'engineer') => void
  exitJourney: () => void
  restartJourney: () => void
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
  markChallengeComplete: (id: string) => void
  resetChallenges: () => void
  lastOpenedLab: LabView
  setLastOpenedLab: (lab: LabView) => void
  resetAllLab: () => void
  guidedTourOpen: boolean
  setGuidedTourOpen: (open: boolean) => void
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
  const [journey, setJourney] = useState<JourneyState>(
    () => loadLabEnvelope()?.journeyState ?? DEFAULT_JOURNEY_STATE,
  )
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
  const activeChallengeIdRef = useRef(activeChallengeId)
  activeChallengeIdRef.current = activeChallengeId
  const savedWorkspaceRef = useRef<WorkspaceSnapshot | null>(null)
  const sharedEventSeqRef = useRef(sharedEvents.length + 1)
  const lastPipelineRunStatusRef = useRef(pipeline.runStatus)
  const lastRolloutStatusRef = useRef(cluster.rolloutStatus)
  const lastPodCountRef = useRef(cluster.pods.length)

  // Pause simulation intervals when document is hidden
  useEffect(() => {
    if (typeof document === 'undefined') return
    const onVisibilityChange = () => setIsDocumentHidden(document.hidden)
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

  // Wrap cluster dispatch to emit shared events & update challenge baseline flags
  const dispatchCluster: Dispatch<SimAction> = useCallback(
    (action: SimAction) => {
      rawDispatchCluster(action)
      if (action.type === 'SET_REPLICAS') {
        recordToolActivity('kubernetes', `Scaled desired replicas to ${action.replicas}`)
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
        recordToolActivity('kubernetes', 'Rolled back web-app deployment')
      }
    },
    [pushSharedEvent, recordToolActivity],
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
    [pushSharedEvent, recordToolActivity],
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

  // Cluster tick loop — pauses when hidden or idle on non-runtime tools unless rolling
  const clusterTickNeeded =
    activeView === 'home' ||
    activeView === 'kubernetes' ||
    activeView === 'terminal' ||
    activeView === 'monitoring' ||
    activeView === 'pipeline' ||
    activeChallengeId !== null ||
    cluster.rolloutStatus === 'rolling'

  useEffect(() => {
    if (cluster.paused || isDocumentHidden || !clusterTickNeeded) return
    const intervalMs = SPEED_INTERVAL_MS[cluster.speed] ?? SPEED_INTERVAL_MS[1]
    const id = window.setInterval(() => {
      rawDispatchCluster({ type: 'TICK' })
    }, intervalMs)
    return () => window.clearInterval(id)
  }, [cluster.paused, cluster.speed, isDocumentHidden, clusterTickNeeded])

  // Pipeline tick loop — ONLY active while pipeline is actively running!
  useEffect(() => {
    if (pipeline.runStatus !== 'running' || isDocumentHidden) return
    const id = window.setInterval(() => {
      rawDispatchPipeline({ type: 'TICK_PIPELINE', simTime: clusterRef.current.tick })
    }, 650)
    return () => window.clearInterval(id)
  }, [pipeline.runStatus, isDocumentHidden])

  // Monitoring tick loop — runs on monitoring route or active challenge/home
  const monitoringTickNeeded =
    activeView === 'monitoring' ||
    (activeView === 'home' && !monitoring.paused) ||
    activeChallengeId !== null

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

  // Debounced persistence (skip writing temporary challenge session state over saved workspace!)
  useEffect(() => {
    if (activeChallengeId !== null) return
    const timer = window.setTimeout(() => {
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
        completedChallengeIds,
      })
    }, 240)
    return () => window.clearTimeout(timer)
  }, [
    activeChallengeId,
    cluster,
    pipeline,
    monitoring.scenario,
    infraConfig,
    sharedEvents,
    lastToolActivity,
    favoriteTools,
    recentTools,
    journey,
    completedChallengeIds,
  ])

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

  // Journey Controls ("From Commit to Recovery")
  const startJourney = useCallback((mode: 'recruiter' | 'engineer' = 'recruiter') => {
    setJourney({ active: true, mode, step: 1, dismissed: false })
  }, [])

  const setJourneyStep = useCallback((step: number) => {
    setJourney((prev) => ({ ...prev, step: Math.max(1, Math.min(9, step)) }))
  }, [])

  const setJourneyMode = useCallback((mode: 'recruiter' | 'engineer') => {
    setJourney((prev) => ({ ...prev, mode }))
  }, [])

  const exitJourney = useCallback(() => {
    setJourney((prev) => ({ ...prev, active: false, dismissed: true }))
  }, [])

  const restartJourney = useCallback(() => {
    setJourney((prev) => ({ ...prev, active: true, step: 1, dismissed: false }))
  }, [])

  // Isolated Challenge Session Controls
  const applyChallengeInitialState = useCallback((challenge: ChallengeDefinition) => {
    const freshCluster = createInitialClusterState()
    const freshPipeline = createInitialPipelineState()
    const freshMonitoring = makeSeedMonitoringPoints(freshCluster, 'normal')
    let nextCluster = freshCluster
    let nextPipeline = freshPipeline
    let nextMonitoring = freshMonitoring
    let nextInfra = { ...DEFAULT_SHARED_INFRA_CONFIG }

    if (challenge.id === 'ch-10-k8s-capacity-pending') {
      nextCluster = {
        ...freshCluster,
        nodes: freshCluster.nodes.map((n) => ({ ...n, capacity: 2 })),
        desiredReplicas: 4,
      }
    } else if (challenge.id === 'ch-12-pipeline-quality-gate') {
      nextPipeline = pipelineReducer(freshPipeline, {
        type: 'SET_SCENARIO',
        scenario: 'quality-gate-failure',
      })
    } else if (challenge.id === 'ch-13-pipeline-dependency-fix') {
      nextPipeline = pipelineReducer(freshPipeline, {
        type: 'SET_SCENARIO',
        scenario: 'dependency-policy-failure',
      })
    } else if (challenge.id === 'ch-14-monitoring-traffic-spike') {
      nextMonitoring = { ...freshMonitoring, scenario: 'traffic-spike' }
    } else if (challenge.id === 'ch-15-monitoring-ack-vs-resolve') {
      nextMonitoring = makeSeedMonitoringPoints(freshCluster, 'traffic-spike')
    } else if (challenge.id === 'ch-16-cost-budget-optimization') {
      nextInfra = {
        ...DEFAULT_SHARED_INFRA_CONFIG,
        ec2Count: 6,
        natGatewayCount: 2,
        rdsMultiAz: true,
        rdsInstanceType: 'db.r6g.large',
        sourceLabel: 'Oversized HA Draft',
      }
    } else if (challenge.id === 'ch-17-k8s-stalled-rollout') {
      nextCluster = clusterReducer(freshCluster, {
        type: 'START_ROLLOUT',
        version: 'v2',
        failReadiness: true,
      })
    } else if (challenge.id === 'ch-18-k8s-rollback') {
      const rolled = clusterReducer(freshCluster, {
        type: 'START_ROLLOUT',
        version: 'v2',
        failReadiness: true,
      })
      nextCluster = clusterReducer(rolled, { type: 'TICK' })
    }

    rawDispatchCluster({ type: 'HYDRATE_STATE', state: nextCluster })
    rawDispatchPipeline({ type: 'HYDRATE_PIPELINE', state: nextPipeline })
    rawDispatchMonitoring({ type: 'HYDRATE_MONITORING', state: nextMonitoring })
    setInfraConfigState(nextInfra)

    setChallengeBaseline(
      createInitialChallengeBaseline({
        sessionStarted: true,
        startedAtTick: nextCluster.tick,
        initialReplicas: nextCluster.desiredReplicas,
        initialNodeCapacity: nextCluster.nodes[0]?.capacity ?? 5,
        initialVersion: nextCluster.activeVersion,
        initialEventCount: nextCluster.events.length,
        initialSharedEventCount: sharedEvents.length,
        sawStalledRollout: nextCluster.rolloutStatus === 'stalled',
        sawReadinessFailure: nextCluster.pods.some((p) => p.readinessFailed),
        sawFailure:
          challenge.id === 'ch-17-k8s-stalled-rollout' ||
          challenge.id === 'ch-18-k8s-rollback',
        sawTrafficSpike: nextMonitoring.scenario === 'traffic-spike',
      }),
    )
  }, [sharedEvents.length])

  const startChallengeSession = useCallback(
    (challenge: ChallengeDefinition) => {
      if (!savedWorkspaceRef.current) {
        savedWorkspaceRef.current = {
          cluster: clusterRef.current,
          pipeline: pipelineRef.current,
          monitoring: monitoringRef.current,
          infraConfig: infraConfigRef.current,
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
    mergeLabEnvelope({ completedChallengeIds: [] })
  }, [])

  const resetLearningProgress = useCallback(() => {
    setCompletedChallengeIds([])
    setJourney(DEFAULT_JOURNEY_STATE)
    resetLearningProgressStorage()
    mergeLabEnvelope({ completedChallengeIds: [], journeyState: DEFAULT_JOURNEY_STATE })
  }, [])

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
    mergeLabEnvelope({
      cluster: freshCluster,
      pipelineState: createInitialPipelineState(),
      monitoringScenario: 'normal',
      infraConfig: DEFAULT_SHARED_INFRA_CONFIG,
      sharedEvents: [],
    })
  }, [])

  const resetAllLab = useCallback(() => {
    savedWorkspaceRef.current = null
    setActiveChallengeId(null)
    setChallengeBaseline(createInitialChallengeBaseline())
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
    setLastOpenedToolState(null)
    setLastToolActivity({})
    setRecentTools([])
    setFavoriteTools([])
    setJourney(DEFAULT_JOURNEY_STATE)
    setCompletedChallengeIds([])
    setGuidedTourOpen(false)
  }, [])

  const getYaml = useCallback(
    (resource?: SelectedResourceRef | null) =>
      generateYaml(clusterRef.current, resource ?? clusterRef.current.selectedResource),
    [],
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
      startJourney,
      setJourneyStep,
      setJourneyMode,
      exitJourney,
      restartJourney,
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

export function useSimulation(): SimulationContextValue {
  const cluster = useCluster()
  const meta = useLabMeta()
  return useMemo(
    () => ({
      ...cluster,
      completedChallenges: meta.completedChallenges,
      markChallengeComplete: meta.markChallengeComplete,
      resetChallenges: meta.resetChallenges,
      lastOpenedLab: meta.lastOpenedTool ?? 'home',
      setLastOpenedLab: meta.setLastOpenedLab,
      resetAllLab: meta.resetAllLab,
      guidedTourOpen: meta.guidedTourOpen,
      setGuidedTourOpen: meta.setGuidedTourOpen,
    }),
    [cluster, meta],
  )
}

// Re-export type for convenience
export type { LabEventType }
