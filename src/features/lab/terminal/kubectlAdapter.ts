/**
 * Canonical bridge contract mirroring `src/features/lab/shared/simulationTypes.ts`
 * so `LinuxTerminal` plugs straight into `SimulationProvider` without circular
 * imports or tight coupling between the terminal and Kubernetes workspaces.
 */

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

export interface ClusterBridge {
  state: ClusterState
  dispatch: (action: SimAction) => void
  generateYaml?: (resource: SelectedResourceRef | null) => string
}

export interface VfsOverride {
  type: 'dir' | 'file'
  content?: string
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
  vfsOverrides?: Record<string, VfsOverride>
  [key: string]: unknown
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export function sanitizeVfsOverrides(raw: unknown): Record<string, VfsOverride> {
  if (!isRecord(raw)) return {}
  const result: Record<string, VfsOverride> = {}
  for (const [key, entry] of Object.entries(raw)) {
    if (!key.startsWith('/home/mayur/') || !isRecord(entry)) continue
    if (entry.type === 'dir') {
      result[key] = { type: 'dir' }
    } else if (entry.type === 'file') {
      result[key] = {
        type: 'file',
        content: typeof entry.content === 'string' ? entry.content.slice(0, 8192) : '',
      }
    }
  }
  return result
}

export function readTerminalPersistedState(): PersistedLabEnvelope {
  if (typeof window === 'undefined') return { schemaVersion: 2 }
  try {
    const raw = window.localStorage.getItem(LAB_STORAGE_KEY)
    if (!raw) return { schemaVersion: 2 }
    const parsed: unknown = JSON.parse(raw)
    if (!isRecord(parsed) || (parsed.schemaVersion !== 1 && parsed.schemaVersion !== 2)) {
      return { schemaVersion: 2 }
    }
    const envelope: PersistedLabEnvelope = {
      ...(parsed as unknown as PersistedLabEnvelope),
      schemaVersion: parsed.schemaVersion === 2 ? 2 : 1,
    }
    envelope.completedTerminalChallenges = Array.isArray(parsed.completedTerminalChallenges)
      ? parsed.completedTerminalChallenges.filter((item): item is string => typeof item === 'string')
      : []
    envelope.terminalHistory = Array.isArray(parsed.terminalHistory)
      ? parsed.terminalHistory
          .filter((item): item is string => typeof item === 'string')
          .slice(-100)
      : []
    envelope.terminalFontSize =
      typeof parsed.terminalFontSize === 'number' &&
      Number.isFinite(parsed.terminalFontSize) &&
      parsed.terminalFontSize >= 11 &&
      parsed.terminalFontSize <= 18
        ? parsed.terminalFontSize
        : 13
    envelope.vfsOverrides = sanitizeVfsOverrides(parsed.vfsOverrides)
    return envelope
  } catch {
    return { schemaVersion: 2 }
  }
}

export function mergeTerminalPersistedState(patch: Partial<PersistedLabEnvelope>): void {
  if (typeof window === 'undefined') return
  try {
    const existing = readTerminalPersistedState()
    const next: PersistedLabEnvelope = {
      ...existing,
      ...patch,
      schemaVersion: existing.schemaVersion === 2 || patch.schemaVersion === 2 ? 2 : 1,
    }
    window.localStorage.setItem(LAB_STORAGE_KEY, JSON.stringify(next))
  } catch {
    // Ignore storage quota or private browsing errors
  }
}
