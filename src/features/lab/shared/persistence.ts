import {
  LAB_STORAGE_KEY,
  MAX_EVENTS,
  MAX_NODE_CAPACITY,
  MAX_REPLICAS,
  type ClusterEvent,
  type ClusterState,
  type PersistedLabEnvelope,
  type PodPhase,
  type PodState,
  type PodVersion,
  type ReplicaSetState,
  type ResourceKind,
  type RolloutHistoryEntry,
  type RolloutStatus,
  type SelectedResourceRef,
  type SimSpeed,
  type TimelineEvent,
  type WorkerNodeState,
} from './simulationTypes.ts'
import type { JourneyStepStatus } from './labTypes.ts'

const POD_VERSIONS = new Set<string>(['v1', 'v2', 'v3'])
const POD_PHASES = new Set<string>(['Pending', 'Starting', 'Running', 'Terminating', 'Unavailable'])
const WAITING_REASONS = new Set<string>(['CrashLoopBackOff', 'ImagePullBackOff'])
const JOURNEY_STEP_STATUSES = new Set<string>(['pending', 'previewed', 'skipped', 'completed'])
const TIMELINE_SEVERITIES = new Set<string>(['info', 'warning', 'critical', 'resolved'])
const TIMELINE_PHASES = new Set<string>(['detection', 'diagnosis', 'action', 'recovery', 'info'])
const ROLLOUT_STATUSES = new Set<string>(['idle', 'rolling', 'paused', 'stalled', 'complete'])
const RESOURCE_KINDS = new Set<string>(['Deployment', 'ReplicaSet', 'Pod', 'Service', 'Node'])
const SIM_SPEEDS = new Set<number>([0.5, 1, 2])
const LAB_TOOL_IDS = new Set<string>([
  'kubernetes',
  'terminal',
  'pipeline',
  'monitoring',
  'aws-cost',
  'architecture',
  'challenges',
  'technology',
])
const LAST_LABS = new Set<string>([
  'home',
  'kubernetes',
  'terminal',
  'pipeline',
  'monitoring',
  'aws-cost',
  'architecture',
  'challenges',
  'technology',
])

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isFiniteInt(value: unknown, min: number, max?: number): value is number {
  if (typeof value !== 'number' || !Number.isInteger(value) || !Number.isFinite(value)) return false
  if (value < min) return false
  if (max !== undefined && value > max) return false
  return true
}

function isPodVersion(value: unknown): value is PodVersion {
  return typeof value === 'string' && POD_VERSIONS.has(value)
}

function isPodPhase(value: unknown): value is PodPhase {
  return typeof value === 'string' && POD_PHASES.has(value)
}

function isRolloutStatus(value: unknown): value is RolloutStatus {
  return typeof value === 'string' && ROLLOUT_STATUSES.has(value)
}

function isResourceKind(value: unknown): value is ResourceKind {
  return typeof value === 'string' && RESOURCE_KINDS.has(value)
}

function isSimSpeed(value: unknown): value is SimSpeed {
  return typeof value === 'number' && SIM_SPEEDS.has(value)
}

function isValidNode(value: unknown): value is WorkerNodeState {
  if (!isRecord(value)) return false
  return (
    typeof value.id === 'string' &&
    value.id.length > 0 &&
    typeof value.name === 'string' &&
    value.name.length > 0 &&
    isFiniteInt(value.capacity, 0, MAX_NODE_CAPACITY) &&
    typeof value.ready === 'boolean' &&
    typeof value.zone === 'string'
  )
}

function isValidReplicaSet(value: unknown): value is ReplicaSetState {
  if (!isRecord(value)) return false
  return (
    typeof value.id === 'string' &&
    value.id.length > 0 &&
    typeof value.name === 'string' &&
    value.name.length > 0 &&
    isPodVersion(value.version) &&
    isFiniteInt(value.desiredReplicas, 0, MAX_REPLICAS + 20) &&
    isFiniteInt(value.createdAtTick, 0) &&
    typeof value.isActive === 'boolean'
  )
}

function isValidEnvVars(value: unknown): value is Record<string, string> {
  if (!isRecord(value)) return false
  const entries = Object.entries(value)
  if (entries.length > 16) return false
  for (const [k, v] of entries) {
    if (typeof k !== 'string' || k.length === 0 || k.length > 64) return false
    if (typeof v !== 'string' || v.length > 256) return false
  }
  return true
}

function isValidPod(value: unknown): value is PodState {
  if (!isRecord(value)) return false
  if (
    value.waitingReason !== undefined &&
    (typeof value.waitingReason !== 'string' || !WAITING_REASONS.has(value.waitingReason))
  ) {
    return false
  }
  if (
    value.imageTag !== undefined &&
    (typeof value.imageTag !== 'string' || value.imageTag.length > 128)
  ) {
    return false
  }
  if (value.envVars !== undefined && !isValidEnvVars(value.envVars)) {
    return false
  }
  return (
    typeof value.id === 'string' &&
    value.id.length > 0 &&
    typeof value.name === 'string' &&
    value.name.length > 0 &&
    isPodVersion(value.version) &&
    typeof value.replicaSetId === 'string' &&
    (value.nodeId === null || typeof value.nodeId === 'string') &&
    isPodPhase(value.phase) &&
    typeof value.ready === 'boolean' &&
    typeof value.readinessFailed === 'boolean' &&
    isFiniteInt(value.ageTicks, 0) &&
    isFiniteInt(value.restarts, 0) &&
    isFiniteInt(value.phaseTicks, 0)
  )
}

function isValidEvent(value: unknown): value is ClusterEvent {
  if (!isRecord(value)) return false
  return (
    typeof value.id === 'string' &&
    isFiniteInt(value.tick, 0) &&
    typeof value.timestamp === 'string' &&
    (value.type === 'Normal' || value.type === 'Warning') &&
    typeof value.reason === 'string' &&
    typeof value.object === 'string' &&
    typeof value.message === 'string'
  )
}

function isValidHistoryEntry(value: unknown): value is RolloutHistoryEntry {
  if (!isRecord(value)) return false
  return (
    isFiniteInt(value.revision, 1) &&
    isPodVersion(value.version) &&
    typeof value.note === 'string' &&
    isFiniteInt(value.atTick, 0)
  )
}

function isValidSelectedResource(value: unknown): value is SelectedResourceRef | null {
  if (value === null) return true
  if (!isRecord(value)) return false
  return isResourceKind(value.kind) && typeof value.id === 'string' && value.id.length > 0
}

export function isValidClusterState(value: unknown): value is ClusterState {
  if (!isRecord(value)) return false
  if (
    value.clusterName !== 'mayur-lab' ||
    value.namespace !== 'demo' ||
    value.deploymentName !== 'web-app' ||
    value.serviceName !== 'web-service'
  ) {
    return false
  }
  if (
    !isFiniteInt(value.tick, 0) ||
    !isSimSpeed(value.speed) ||
    typeof value.paused !== 'boolean' ||
    !Array.isArray(value.nodes) ||
    value.nodes.length === 0 ||
    !value.nodes.every(isValidNode) ||
    !isFiniteInt(value.desiredReplicas, 0, MAX_REPLICAS) ||
    !isPodVersion(value.activeVersion) ||
    !isPodVersion(value.targetVersion) ||
    !(value.previousVersion === null || isPodVersion(value.previousVersion)) ||
    !isFiniteInt(value.maxSurge, 0, MAX_REPLICAS) ||
    !isFiniteInt(value.maxUnavailable, 0, MAX_REPLICAS) ||
    (value.maxSurge === 0 && value.maxUnavailable === 0) ||
    !isRolloutStatus(value.rolloutStatus) ||
    typeof value.failNextRolloutReadiness !== 'boolean' ||
    !isFiniteInt(value.revision, 1) ||
    !Array.isArray(value.rolloutHistory) ||
    !value.rolloutHistory.every(isValidHistoryEntry) ||
    !Array.isArray(value.replicaSets) ||
    value.replicaSets.length === 0 ||
    !value.replicaSets.every(isValidReplicaSet) ||
    !Array.isArray(value.pods) ||
    !value.pods.every(isValidPod) ||
    !Array.isArray(value.events) ||
    !value.events.every(isValidEvent) ||
    !isValidSelectedResource(value.selectedResource) ||
    !Array.isArray(value.lastChangedYamlFields) ||
    !value.lastChangedYamlFields.every((item) => typeof item === 'string') ||
    !isFiniteInt(value.podCounter, 0) ||
    !isFiniteInt(value.eventCounter, 0) ||
    !isFiniteInt(value.rsCounter, 1)
  ) {
    return false
  }

  // Ensure unique pod IDs and names
  const podIds = new Set<string>()
  const podNames = new Set<string>()
  for (const pod of value.pods as PodState[]) {
    if (podIds.has(pod.id) || podNames.has(pod.name)) return false
    podIds.add(pod.id)
    podNames.add(pod.name)
  }

  return true
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === 'string')
}

function isValidVfsOverrides(
  value: unknown,
): value is Record<string, { type: 'dir' | 'file'; content?: string }> {
  if (!isRecord(value)) return false
  for (const entry of Object.values(value)) {
    if (!isRecord(entry)) return false
    if (entry.type !== 'dir' && entry.type !== 'file') return false
    if (entry.content !== undefined && typeof entry.content !== 'string') return false
  }
  return true
}

function sanitizeStepStatuses(raw: unknown): Record<string, JourneyStepStatus> | undefined {
  if (!isRecord(raw)) return undefined
  const out: Record<string, JourneyStepStatus> = {}
  for (const [k, v] of Object.entries(raw)) {
    if (typeof k === 'string' && k.length > 0 && k.length <= 40 && typeof v === 'string' && JOURNEY_STEP_STATUSES.has(v)) {
      out[k] = v as JourneyStepStatus
    }
  }
  return out
}

function isValidTimelineEvent(value: unknown): value is TimelineEvent {
  if (!isRecord(value)) return false
  if (
    typeof value.id !== 'string' ||
    value.id.length === 0 ||
    typeof value.simTime !== 'number' ||
    !Number.isFinite(value.simTime) ||
    value.simTime < 0 ||
    typeof value.source !== 'string' ||
    (value.source !== 'system' && !LAB_TOOL_IDS.has(value.source)) ||
    typeof value.severity !== 'string' ||
    !TIMELINE_SEVERITIES.has(value.severity) ||
    typeof value.phase !== 'string' ||
    !TIMELINE_PHASES.has(value.phase) ||
    typeof value.title !== 'string' ||
    typeof value.explanation !== 'string' ||
    typeof value.tool !== 'string' ||
    !LAB_TOOL_IDS.has(value.tool)
  ) {
    return false
  }
  if (value.rootEventId !== undefined && typeof value.rootEventId !== 'string') return false
  if (value.incidentId !== undefined && typeof value.incidentId !== 'string') return false
  return true
}

export function validateLabEnvelope(raw: unknown): PersistedLabEnvelope | null {
  if (!isRecord(raw) || (raw.schemaVersion !== 1 && raw.schemaVersion !== 2)) return null
  const envelope: PersistedLabEnvelope = { schemaVersion: 2 }

  if (typeof raw.lastOpenedLab === 'string' && LAST_LABS.has(raw.lastOpenedLab)) {
    envelope.lastOpenedLab = raw.lastOpenedLab as PersistedLabEnvelope['lastOpenedLab']
  }

  if (isValidClusterState(raw.cluster)) {
    envelope.cluster = {
      ...raw.cluster,
      events: raw.cluster.events.slice(-MAX_EVENTS),
    }
  }

  if (isStringArray(raw.completedK8sChallenges)) {
    envelope.completedK8sChallenges = Array.from(new Set(raw.completedK8sChallenges))
  }

  if (isStringArray(raw.completedTerminalChallenges)) {
    envelope.completedTerminalChallenges = Array.from(new Set(raw.completedTerminalChallenges))
  }

  if (isStringArray(raw.completedChallengeIds)) {
    envelope.completedChallengeIds = Array.from(new Set(raw.completedChallengeIds))
  }

  if (isStringArray(raw.terminalHistory)) {
    envelope.terminalHistory = raw.terminalHistory.slice(-200)
  }

  if (
    typeof raw.terminalFontSize === 'number' &&
    Number.isFinite(raw.terminalFontSize) &&
    raw.terminalFontSize >= 10 &&
    raw.terminalFontSize <= 22
  ) {
    envelope.terminalFontSize = raw.terminalFontSize
  }

  if (isValidVfsOverrides(raw.vfsOverrides)) {
    envelope.vfsOverrides = raw.vfsOverrides
  }

  if (isStringArray(raw.favoriteTools)) {
    envelope.favoriteTools = Array.from(new Set(raw.favoriteTools.filter((t) => LAST_LABS.has(t))))
  }

  if (isStringArray(raw.recentTools)) {
    envelope.recentTools = raw.recentTools.filter((t) => LAST_LABS.has(t) && t !== 'home').slice(0, 6)
  }

  if (typeof raw.sidebarCollapsed === 'boolean') {
    envelope.sidebarCollapsed = raw.sidebarCollapsed
  }

  if (isRecord(raw.lastToolActivity)) {
    const cleanActivity: Record<string, string> = {}
    for (const [k, v] of Object.entries(raw.lastToolActivity)) {
      if (LAST_LABS.has(k) && typeof v === 'string') cleanActivity[k] = v.slice(0, 120)
    }
    envelope.lastToolActivity = cleanActivity
  }

  if (Array.isArray(raw.sharedEvents)) {
    envelope.sharedEvents = raw.sharedEvents.slice(-200) as PersistedLabEnvelope['sharedEvents']
  }

  if (isRecord(raw.pipelineState)) {
    envelope.pipelineState = raw.pipelineState as unknown as PersistedLabEnvelope['pipelineState']
  }

  if (typeof raw.monitoringScenario === 'string') {
    envelope.monitoringScenario = raw.monitoringScenario as PersistedLabEnvelope['monitoringScenario']
  }

  if (isRecord(raw.infraConfig)) {
    envelope.infraConfig = raw.infraConfig as unknown as PersistedLabEnvelope['infraConfig']
  }

  if (
    isRecord(raw.journeyState) &&
    typeof raw.journeyState.active === 'boolean' &&
    (raw.journeyState.mode === 'recruiter' || raw.journeyState.mode === 'engineer') &&
    isFiniteInt(raw.journeyState.step, 1, 9)
  ) {
    const stepStatuses = sanitizeStepStatuses(raw.journeyState.stepStatuses)
    envelope.journeyState = {
      active: raw.journeyState.active,
      mode: raw.journeyState.mode,
      step: raw.journeyState.step,
      dismissed: Boolean(raw.journeyState.dismissed),
      ...(stepStatuses ? { stepStatuses } : {}),
    }
  }

  if (
    isRecord(raw.journeyProgress) &&
    (raw.journeyProgress.mode === 'recruiter' || raw.journeyProgress.mode === 'engineer') &&
    isFiniteInt(raw.journeyProgress.currentStep, 1, 9)
  ) {
    const stepStatuses = sanitizeStepStatuses(raw.journeyProgress.stepStatuses) ?? {}
    envelope.journeyProgress = {
      mode: raw.journeyProgress.mode,
      currentStep: raw.journeyProgress.currentStep,
      stepStatuses,
      ...(typeof raw.journeyProgress.updatedAt === 'number' &&
      Number.isFinite(raw.journeyProgress.updatedAt)
        ? { updatedAt: raw.journeyProgress.updatedAt }
        : {}),
    }
  }

  if (Array.isArray(raw.incidentHistory)) {
    const validEvents = raw.incidentHistory.filter(isValidTimelineEvent)
    envelope.incidentHistory = validEvents.slice(-200)
  }

  return envelope
}

export function hasCorruptLabStorage(): boolean {
  if (typeof window === 'undefined') return false
  try {
    const raw = window.localStorage.getItem(LAB_STORAGE_KEY)
    if (!raw) return false
    const parsed: unknown = JSON.parse(raw)
    return validateLabEnvelope(parsed) === null
  } catch {
    return true
  }
}

export function loadLabEnvelope(): PersistedLabEnvelope | null {
  if (typeof window === 'undefined') return null
  try {
    const raw = window.localStorage.getItem(LAB_STORAGE_KEY)
    if (!raw) return null
    const parsed: unknown = JSON.parse(raw)
    return validateLabEnvelope(parsed)
  } catch {
    return null
  }
}

export interface LabStorageWriteOptions {
  forceOverwriteOnReset?: boolean
}

export function saveLabEnvelope(
  envelope: PersistedLabEnvelope,
  options?: LabStorageWriteOptions,
): boolean {
  if (typeof window === 'undefined') return false
  try {
    if (!options?.forceOverwriteOnReset && hasCorruptLabStorage()) {
      return false
    }
    const sanitized = validateLabEnvelope(envelope)
    if (!sanitized) return false
    window.localStorage.setItem(LAB_STORAGE_KEY, JSON.stringify(sanitized))
    return true
  } catch {
    return false
  }
}

export function mergeLabEnvelope(
  patch: Partial<Omit<PersistedLabEnvelope, 'schemaVersion'>>,
  options?: LabStorageWriteOptions,
): PersistedLabEnvelope {
  if (!options?.forceOverwriteOnReset && hasCorruptLabStorage()) {
    return {
      ...patch,
      schemaVersion: 2,
    }
  }
  const existing = loadLabEnvelope() ?? { schemaVersion: 2 as const }
  const merged: PersistedLabEnvelope = {
    ...existing,
    ...patch,
    schemaVersion: 2,
  }
  saveLabEnvelope(merged, options)
  return merged
}

export function resetClusterStorage(): void {
  const existing = loadLabEnvelope()
  if (!existing) return
  const next: PersistedLabEnvelope = { ...existing, schemaVersion: 2 }
  delete next.cluster
  saveLabEnvelope(next)
}

export function resetK8sChallengesStorage(): void {
  const existing = loadLabEnvelope()
  if (!existing) return
  const next: PersistedLabEnvelope = { ...existing, schemaVersion: 2 }
  delete next.completedK8sChallenges
  saveLabEnvelope(next)
}

export function resetLearningProgressStorage(): void {
  const existing = loadLabEnvelope()
  if (!existing) return
  const next: PersistedLabEnvelope = { ...existing, schemaVersion: 2 }
  delete next.completedK8sChallenges
  delete next.completedTerminalChallenges
  delete next.completedChallengeIds
  saveLabEnvelope(next)
}

export function resetAllLabStorage(): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.removeItem(LAB_STORAGE_KEY)
  } catch {
    // Ignore storage removal errors
  }
}
