export type PodVersion = 'v1' | 'v2' | 'v3'
export type PodPhase = 'Pending' | 'Starting' | 'Running' | 'Terminating' | 'Unavailable'
export type RolloutStatus = 'idle' | 'rolling' | 'paused' | 'stalled' | 'complete'
export type ResourceKind = 'Deployment' | 'ReplicaSet' | 'Pod' | 'Service' | 'Node'
export type SimSpeed = 0.5 | 1 | 2

export interface WorkerNodeState {
  id: string
  name: string
  capacity: number
  ready: boolean
  zone: string
}

export interface ReplicaSetState {
  id: string
  name: string
  version: PodVersion
  desiredReplicas: number
  createdAtTick: number
  isActive: boolean
}

export interface PodState {
  id: string
  name: string
  version: PodVersion
  replicaSetId: string
  nodeId: string | null
  phase: PodPhase
  ready: boolean
  readinessFailed: boolean
  ageTicks: number
  restarts: number
  phaseTicks: number
  waitingReason?: 'CrashLoopBackOff' | 'ImagePullBackOff'
  imageTag?: string
  envVars?: Record<string, string>
}

export interface ClusterEvent {
  id: string
  tick: number
  timestamp: string
  type: 'Normal' | 'Warning'
  reason: string
  object: string
  message: string
}

export interface RolloutHistoryEntry {
  revision: number
  version: PodVersion
  note: string
  atTick: number
}

export interface SelectedResourceRef {
  kind: ResourceKind
  id: string
}

export interface ClusterState {
  clusterName: 'mayur-lab'
  namespace: 'demo'
  deploymentName: 'web-app'
  serviceName: 'web-service'
  tick: number
  speed: SimSpeed
  paused: boolean
  nodes: WorkerNodeState[]
  desiredReplicas: number
  activeVersion: PodVersion
  targetVersion: PodVersion
  previousVersion: PodVersion | null
  maxSurge: number
  maxUnavailable: number
  rolloutStatus: RolloutStatus
  failNextRolloutReadiness: boolean
  revision: number
  rolloutHistory: RolloutHistoryEntry[]
  replicaSets: ReplicaSetState[]
  pods: PodState[]
  events: ClusterEvent[]
  selectedResource: SelectedResourceRef | null
  lastChangedYamlFields: string[]
  podCounter: number
  eventCounter: number
  rsCounter: number
}

export type SimAction =
  | { type: 'TICK' }
  | { type: 'SET_REPLICAS'; replicas: number }
  | { type: 'STEP_REPLICAS'; delta: number }
  | { type: 'ADJUST_NODE_CAPACITY'; nodeId: string; capacity: number }
  | { type: 'DELETE_POD'; podIdOrName: string }
  | { type: 'FAIL_POD_READINESS'; podIdOrName: string; failed: boolean }
  | {
      type: 'START_ROLLOUT'
      version: PodVersion
      maxSurge?: number
      maxUnavailable?: number
      failReadiness?: boolean
    }
  | { type: 'PAUSE_ROLLOUT' }
  | { type: 'RESUME_ROLLOUT' }
  | { type: 'ROLLBACK' }
  | { type: 'RECOVER_STALLED_ROLLOUT' }
  | { type: 'SET_SPEED'; speed: SimSpeed }
  | { type: 'SET_PAUSED'; paused: boolean }
  | { type: 'SELECT_RESOURCE'; resource: SelectedResourceRef | null }
  | { type: 'CLEAR_EVENTS' }
  | { type: 'RESET_CLUSTER' }
  | { type: 'HYDRATE_STATE'; state: ClusterState }
  | { type: 'SEED_INCIDENT_POD'; incident: 'crashloop' | 'imagepull'; imageTag?: string }
  | { type: 'PATCH_POD_CONFIG'; podIdOrName?: string; envVars: Record<string, string> }
  | { type: 'SET_DEPLOYMENT_IMAGE'; imageTag: string; version?: PodVersion }

export interface DbConnectivityIncidentState {
  routePrivateToIsolated: boolean
  allowedPort: number | null
  sourceSg: 'sg-app-tier' | 'sg-web-tier' | '0.0.0.0/0' | 'sg-stale-bastion' | null
  appHealthStatus: 'timeout' | 'connected'
  lastRejectedRule?: string
}

export type IncidentId =
  | 'crashloop'
  | 'imagepull'
  | 'high-cpu'
  | 'readiness-probe'
  | 'db-connectivity'
  | 'failed-deploy'

export type IncidentAttemptPhase = 'not-started' | 'active' | 'recovering' | 'resolved'

export interface IncidentAttemptState {
  attemptId: string | null
  phase: IncidentAttemptPhase
  observedFailure: boolean
  correctiveActionTaken: boolean
  startedAtTick: number | null
  resolvedAtTick: number | null
  recoveryNote?: string
}

export const ALL_INCIDENT_IDS: readonly IncidentId[] = [
  'crashloop',
  'imagepull',
  'high-cpu',
  'readiness-probe',
  'db-connectivity',
  'failed-deploy',
] as const

export function createDefaultIncidentAttempts(): Record<IncidentId, IncidentAttemptState> {
  const base = (): IncidentAttemptState => ({
    attemptId: null,
    phase: 'not-started',
    observedFailure: false,
    correctiveActionTaken: false,
    startedAtTick: null,
    resolvedAtTick: null,
  })
  return {
    crashloop: base(),
    imagepull: base(),
    'high-cpu': base(),
    'readiness-probe': base(),
    'db-connectivity': base(),
    'failed-deploy': base(),
  }
}

export interface TimelineEvent {
  id: string
  simTime: number
  source: import('../../../types/portfolio.ts').LabToolId | 'system'
  severity: 'info' | 'warning' | 'critical' | 'resolved'
  phase: 'detection' | 'diagnosis' | 'action' | 'recovery' | 'info'
  title: string
  explanation: string
  tool: import('../../../types/portfolio.ts').LabToolId
  rootEventId?: string
  incidentId?: string
}

export interface ClusterMetrics {
  desired: number
  current: number
  ready: number
  updated: number
  available: number
  pending: number
  unavailable: number
  terminating: number
  totalCapacity: number
  usedCapacity: number
  remainingCapacity: number
}

export const LAB_STORAGE_KEY = 'mayur-lab-state-v1'

export interface PersistedLabEnvelope {
  schemaVersion: 1 | 2
  lastOpenedLab?:
    | 'home'
    | 'kubernetes'
    | 'terminal'
    | 'pipeline'
    | 'monitoring'
    | 'aws-cost'
    | 'architecture'
    | 'challenges'
    | 'technology'
  cluster?: ClusterState
  completedK8sChallenges?: string[]
  completedTerminalChallenges?: string[]
  completedChallengeIds?: string[]
  terminalHistory?: string[]
  terminalFontSize?: number
  vfsOverrides?: Record<string, { type: 'dir' | 'file'; content?: string }>
  favoriteTools?: string[]
  recentTools?: string[]
  sidebarCollapsed?: boolean
  lastToolActivity?: Record<string, string>
  sharedEvents?: import('./labTypes.ts').SharedLabEvent[]
  pipelineState?: import('./labTypes.ts').PipelineState
  monitoringScenario?: import('./labTypes.ts').MonitoringScenarioId
  infraConfig?: import('./labTypes.ts').SharedInfraConfig
  journeyState?: import('./labTypes.ts').JourneyState
  journeyProgress?: import('./labTypes.ts').JourneyProgressEnvelope
  incidentHistory?: TimelineEvent[]
}

export const MIN_REPLICAS = 0
export const MAX_REPLICAS = 12
export const DEFAULT_REPLICAS = 3
export const DEFAULT_NODE_CAPACITY = 5
export const MIN_NODE_CAPACITY = 0
export const MAX_NODE_CAPACITY = 12
export const MAX_EVENTS = 150
export const POD_VERSIONS: readonly PodVersion[] = ['v1', 'v2', 'v3']
export const SIM_SPEEDS: readonly SimSpeed[] = [0.5, 1, 2]
