import {
  DEFAULT_NODE_CAPACITY,
  DEFAULT_REPLICAS,
  MAX_EVENTS,
  MAX_NODE_CAPACITY,
  MAX_REPLICAS,
  MIN_NODE_CAPACITY,
  MIN_REPLICAS,
  type ClusterEvent,
  type ClusterMetrics,
  type ClusterState,
  type PodPhase,
  type PodState,
  type PodVersion,
  type ReplicaSetState,
  type SelectedResourceRef,
  type SimAction,
  type WorkerNodeState,
} from '../shared/simulationTypes.ts'

const VERSION_IMAGE_MAP: Record<PodVersion, string> = {
  v1: 'ghcr.io/mayur-lab/web-app:v1',
  v2: 'ghcr.io/mayur-lab/web-app:v2',
  v3: 'ghcr.io/mayur-lab/web-app:v3',
}

function formatTickTimestamp(tick: number): string {
  const totalSeconds = tick * 2
  const hh = String(Math.floor(totalSeconds / 3600) % 24).padStart(2, '0')
  const mm = String(Math.floor((totalSeconds % 3600) / 60)).padStart(2, '0')
  const ss = String(totalSeconds % 60).padStart(2, '0')
  return `T+${hh}:${mm}:${ss}`
}

function appendEvent(
  state: ClusterState,
  type: ClusterEvent['type'],
  reason: string,
  object: string,
  message: string,
): ClusterState {
  const nextCounter = state.eventCounter + 1
  const event: ClusterEvent = {
    id: `evt-${nextCounter}`,
    tick: state.tick,
    timestamp: formatTickTimestamp(state.tick),
    type,
    reason,
    object,
    message,
  }
  const nextEvents =
    state.events.length >= MAX_EVENTS
      ? [...state.events.slice(state.events.length - MAX_EVENTS + 1), event]
      : [...state.events, event]

  return {
    ...state,
    eventCounter: nextCounter,
    events: nextEvents,
  }
}

function makePodName(rsName: string, counter: number): string {
  return `${rsName}-${String(counter).padStart(3, '0')}`
}

function countPodsOnNode(pods: readonly PodState[], nodeId: string): number {
  let count = 0
  for (const pod of pods) {
    if (pod.nodeId === nodeId) count += 1
  }
  return count
}

function findLeastLoadedNode(
  nodes: readonly WorkerNodeState[],
  pods: readonly PodState[],
): WorkerNodeState | null {
  let bestNode: WorkerNodeState | null = null
  let bestLoad = Number.POSITIVE_INFINITY
  for (const node of nodes) {
    if (!node.ready) continue
    const load = countPodsOnNode(pods, node.id)
    if (load < node.capacity && load < bestLoad) {
      bestLoad = load
      bestNode = node
    }
  }
  return bestNode
}

function isPodServiceEligible(pod: PodState, nodes: readonly WorkerNodeState[]): boolean {
  if (pod.waitingReason) return false
  if (pod.phase !== 'Running' || !pod.ready || pod.readinessFailed) return false
  if (pod.nodeId === null) return false
  const node = nodes.find((n) => n.id === pod.nodeId)
  return Boolean(node && node.ready)
}

export function getReadyServicePods(state: ClusterState): PodState[] {
  return state.pods.filter((pod) => isPodServiceEligible(pod, state.nodes))
}

export function findPodByIdOrName(state: ClusterState, ref: string): PodState | undefined {
  const needle = ref.trim()
  if (!needle) return undefined
  return state.pods.find((pod) => pod.id === needle || pod.name === needle)
}

export function getClusterMetrics(state: ClusterState): ClusterMetrics {
  let current = 0
  let updated = 0
  let pending = 0
  let terminating = 0
  let ready = 0
  let totalCapacity = 0
  let usedCapacity = 0

  const readyNodeIds = new Set<string>()
  for (const node of state.nodes) {
    if (node.ready) {
      totalCapacity += node.capacity
      readyNodeIds.add(node.id)
    }
  }

  for (const pod of state.pods) {
    if (pod.nodeId !== null && readyNodeIds.has(pod.nodeId)) {
      usedCapacity += 1
    }
    if (pod.phase === 'Terminating') {
      terminating += 1
      continue
    }
    current += 1
    if (pod.phase === 'Pending') pending += 1
    if (pod.version === state.targetVersion) updated += 1
    if (isPodServiceEligible(pod, state.nodes)) ready += 1
  }

  const available = ready
  const unavailable = Math.max(0, state.desiredReplicas - available)
  const remainingCapacity = Math.max(0, totalCapacity - usedCapacity)

  return {
    desired: state.desiredReplicas,
    current,
    ready,
    updated,
    available,
    pending,
    unavailable,
    terminating,
    totalCapacity,
    usedCapacity,
    remainingCapacity,
  }
}

export function createInitialClusterState(): ClusterState {
  const nodes: WorkerNodeState[] = [
    { id: 'node-1', name: 'node-1', capacity: DEFAULT_NODE_CAPACITY, ready: true, zone: 'zone-a' },
    { id: 'node-2', name: 'node-2', capacity: DEFAULT_NODE_CAPACITY, ready: true, zone: 'zone-b' },
    { id: 'node-3', name: 'node-3', capacity: DEFAULT_NODE_CAPACITY, ready: true, zone: 'zone-c' },
  ]

  const rsId = 'rs-1'
  const rsName = 'web-app-v1-rs1'
  const replicaSets: ReplicaSetState[] = [
    {
      id: rsId,
      name: rsName,
      version: 'v1',
      desiredReplicas: DEFAULT_REPLICAS,
      createdAtTick: 0,
      isActive: true,
    },
  ]

  const pods: PodState[] = [
    {
      id: 'pod-1',
      name: makePodName(rsName, 1),
      version: 'v1',
      replicaSetId: rsId,
      nodeId: 'node-1',
      phase: 'Running',
      ready: true,
      readinessFailed: false,
      ageTicks: 10,
      restarts: 0,
      phaseTicks: 10,
    },
    {
      id: 'pod-2',
      name: makePodName(rsName, 2),
      version: 'v1',
      replicaSetId: rsId,
      nodeId: 'node-2',
      phase: 'Running',
      ready: true,
      readinessFailed: false,
      ageTicks: 10,
      restarts: 0,
      phaseTicks: 10,
    },
    {
      id: 'pod-3',
      name: makePodName(rsName, 3),
      version: 'v1',
      replicaSetId: rsId,
      nodeId: 'node-3',
      phase: 'Running',
      ready: true,
      readinessFailed: false,
      ageTicks: 10,
      restarts: 0,
      phaseTicks: 10,
    },
  ]

  const events: ClusterEvent[] = [
    {
      id: 'evt-1',
      tick: 0,
      timestamp: formatTickTimestamp(0),
      type: 'Normal',
      reason: 'ClusterReady',
      object: 'cluster/mayur-lab',
      message: 'Initialized simulated cluster mayur-lab with 3 worker nodes (capacity 15 pods).',
    },
    {
      id: 'evt-2',
      tick: 0,
      timestamp: formatTickTimestamp(0),
      type: 'Normal',
      reason: 'DeploymentAvailable',
      object: 'deployment/web-app',
      message: 'Deployment web-app has minimum availability (3/3 v1 replicas ready behind web-service).',
    },
  ]

  return {
    clusterName: 'mayur-lab',
    namespace: 'demo',
    deploymentName: 'web-app',
    serviceName: 'web-service',
    tick: 0,
    speed: 1,
    paused: false,
    nodes,
    desiredReplicas: DEFAULT_REPLICAS,
    activeVersion: 'v1',
    targetVersion: 'v1',
    previousVersion: null,
    maxSurge: 1,
    maxUnavailable: 1,
    rolloutStatus: 'idle',
    failNextRolloutReadiness: false,
    revision: 1,
    rolloutHistory: [
      {
        revision: 1,
        version: 'v1',
        note: 'Initial deployment',
        atTick: 0,
      },
    ],
    replicaSets,
    pods,
    events,
    selectedResource: { kind: 'Deployment', id: 'web-app' },
    lastChangedYamlFields: [],
    podCounter: DEFAULT_REPLICAS,
    eventCounter: events.length,
    rsCounter: 1,
  }
}

function getActiveReplicaSet(state: ClusterState): ReplicaSetState | undefined {
  return state.replicaSets.find((rs) => rs.isActive) ?? state.replicaSets[state.replicaSets.length - 1]
}

function createPendingPod(state: ClusterState, rs: ReplicaSetState): { state: ClusterState; pod: PodState } {
  const nextCounter = state.podCounter + 1
  const pod: PodState = {
    id: `pod-${nextCounter}`,
    name: makePodName(rs.name, nextCounter),
    version: rs.version,
    replicaSetId: rs.id,
    nodeId: null,
    phase: 'Pending',
    ready: false,
    readinessFailed: false,
    ageTicks: 0,
    restarts: 0,
    phaseTicks: 0,
  }
  return {
    state: {
      ...state,
      podCounter: nextCounter,
      pods: [...state.pods, pod],
    },
    pod,
  }
}

function pickTerminationCandidate(pods: readonly PodState[]): PodState | undefined {
  if (pods.length === 0) return undefined
  const priority = (pod: PodState): number => {
    if (pod.phase === 'Pending') return 0
    if (pod.phase === 'Unavailable') return 1
    if (pod.phase === 'Starting') return 2
    if (pod.phase === 'Running' && !pod.ready) return 3
    return 4
  }
  return [...pods].sort((a, b) => {
    const pDiff = priority(a) - priority(b)
    if (pDiff !== 0) return pDiff
    return a.ageTicks - b.ageTicks
  })[0]
}

function terminatePod(state: ClusterState, podId: string, reason: string, message: string): ClusterState {
  const nextPods = state.pods.map((pod) =>
    pod.id === podId
      ? {
          ...pod,
          phase: 'Terminating' as const,
          ready: false,
          phaseTicks: 0,
        }
      : pod,
  )
  const target = state.pods.find((p) => p.id === podId)
  const objectRef = target ? `pod/${target.name}` : `pod/${podId}`
  return appendEvent({ ...state, pods: nextPods }, 'Normal', reason, objectRef, message)
}

function reconcileReplicaSetExact(state: ClusterState, rsId: string, desired: number): ClusterState {
  let next = state
  const rs = next.replicaSets.find((item) => item.id === rsId)
  if (!rs) return next

  const livePods = next.pods.filter((pod) => pod.replicaSetId === rsId && pod.phase !== 'Terminating')
  if (livePods.length < desired) {
    const missing = desired - livePods.length
    for (let i = 0; i < missing; i += 1) {
      const created = createPendingPod(next, rs)
      next = appendEvent(
        created.state,
        'Normal',
        'SuccessfulCreate',
        `replicaset/${rs.name}`,
        `Created pod ${created.pod.name} (${rs.version}) — desired ${desired}, current ${livePods.length + i + 1}.`,
      )
    }
  } else if (livePods.length > desired) {
    let remaining = livePods.length - desired
    while (remaining > 0) {
      const pool = next.pods.filter((pod) => pod.replicaSetId === rsId && pod.phase !== 'Terminating')
      const candidate = pickTerminationCandidate(pool)
      if (!candidate) break
      next = terminatePod(
        next,
        candidate.id,
        'SuccessfulDelete',
        `Terminating pod ${candidate.name} to match ReplicaSet desired count (${desired}).`,
      )
      remaining -= 1
    }
  }
  return next
}

function reconcileRollingUpdate(state: ClusterState): ClusterState {
  let next = state
  const newRs = getActiveReplicaSet(next)
  if (!newRs) return next

  const targetDesired = next.desiredReplicas
  const maxTotal = targetDesired + next.maxSurge
  const minAvailable = Math.max(0, targetDesired - next.maxUnavailable)

  // Scale up new RS within maxSurge limit first (unless maxSurge is 0)
  const getCounts = (cur: ClusterState) => {
    let totalLive = 0
    let newLive = 0
    let oldLive = 0
    let totalReady = 0
    let readyNew = 0
    for (const pod of cur.pods) {
      if (pod.phase === 'Terminating') continue
      totalLive += 1
      if (pod.replicaSetId === newRs.id) {
        newLive += 1
        if (isPodServiceEligible(pod, cur.nodes)) {
          readyNew += 1
          totalReady += 1
        }
      } else {
        oldLive += 1
        if (isPodServiceEligible(pod, cur.nodes)) {
          totalReady += 1
        }
      }
    }
    return { totalLive, newLive, oldLive, totalReady, readyNew }
  }

  const syncRsDesired = (cur: ClusterState, rsId: string, desired: number): ClusterState => ({
    ...cur,
    replicaSets: cur.replicaSets.map((item) => (item.id === rsId ? { ...item, desiredReplicas: desired } : item)),
  })

  // Step 1: Ensure any desired pods already committed to newRs exist (e.g. if a user deleted a newRs pod mid-rollout)
  next = reconcileReplicaSetExact(next, newRs.id, next.replicaSets.find((r) => r.id === newRs.id)?.desiredReplicas ?? 0)

  // Step 2: Scale up newRs up to maxTotal
  let counts = getCounts(next)
  let newRsDesired = next.replicaSets.find((r) => r.id === newRs.id)?.desiredReplicas ?? 0
  while (newRsDesired < targetDesired && counts.totalLive < maxTotal) {
    newRsDesired += 1
    next = syncRsDesired(next, newRs.id, newRsDesired)
    const freshNewRs = next.replicaSets.find((r) => r.id === newRs.id)!
    const created = createPendingPod(next, freshNewRs)
    next = appendEvent(
      created.state,
      'Normal',
      'ScalingReplicaSet',
      `deployment/${next.deploymentName}`,
      `Scaled up new ReplicaSet ${freshNewRs.name} to ${newRsDesired}; created ${created.pod.name} (maxSurge=${next.maxSurge}).`,
    )
    counts = getCounts(next)
  }

  // Step 3: Scale down old ReplicaSets while respecting maxUnavailable
  let progress = true
  while (progress) {
    progress = false
    counts = getCounts(next)
    if (counts.oldLive <= 0) break

    const oldPods = next.pods.filter((p) => p.replicaSetId !== newRs.id && p.phase !== 'Terminating')
    // Prefer terminating unready old pods first (doesn't reduce totalReady)
    const unreadyOld = oldPods.find((p) => !isPodServiceEligible(p, next.nodes))
    if (unreadyOld) {
      const oldRs = next.replicaSets.find((r) => r.id === unreadyOld.replicaSetId)
      if (oldRs) {
        next = syncRsDesired(next, oldRs.id, Math.max(0, oldRs.desiredReplicas - 1))
      }
      next = terminatePod(
        next,
        unreadyOld.id,
        'ScalingReplicaSet',
        `Terminating old unready pod ${unreadyOld.name} (${unreadyOld.version}) during rolling update.`,
      )
      progress = true
      continue
    }

    if (counts.totalReady - 1 >= minAvailable || targetDesired === 0) {
      const candidate = pickTerminationCandidate(oldPods)
      if (candidate) {
        const oldRs = next.replicaSets.find((r) => r.id === candidate.replicaSetId)
        if (oldRs) {
          next = syncRsDesired(next, oldRs.id, Math.max(0, oldRs.desiredReplicas - 1))
        }
        next = terminatePod(
          next,
          candidate.id,
          'ScalingReplicaSet',
          `Scaled down old ReplicaSet; terminating ${candidate.name} (${candidate.version}, minAvailable=${minAvailable}).`,
        )
        progress = true
      }
    }
  }

  // Step 4: If maxSurge === 0 freed capacity by terminating old pods, bring up newRs immediately
  counts = getCounts(next)
  newRsDesired = next.replicaSets.find((r) => r.id === newRs.id)?.desiredReplicas ?? 0
  while (newRsDesired < targetDesired && counts.totalLive < maxTotal) {
    newRsDesired += 1
    next = syncRsDesired(next, newRs.id, newRsDesired)
    const freshNewRs = next.replicaSets.find((r) => r.id === newRs.id)!
    const created = createPendingPod(next, freshNewRs)
    next = appendEvent(
      created.state,
      'Normal',
      'ScalingReplicaSet',
      `deployment/${next.deploymentName}`,
      `Scaled up new ReplicaSet ${freshNewRs.name} to ${newRsDesired}; created ${created.pod.name}.`,
    )
    counts = getCounts(next)
  }

  // Step 5: Check rollout completion
  counts = getCounts(next)
  if (counts.oldLive === 0 && counts.readyNew === targetDesired && counts.newLive === targetDesired) {
    const updatedHistory = next.rolloutHistory.map((entry) =>
      entry.revision === next.revision && !entry.note.toLowerCase().includes('rollback')
        ? { ...entry, note: `Completed rollout to ${next.targetVersion}` }
        : entry,
    )
    next = appendEvent(
      {
        ...next,
        activeVersion: next.targetVersion,
        rolloutStatus: 'complete',
        rolloutHistory: updatedHistory,
      },
      'Normal',
      'RolloutComplete',
      `deployment/${next.deploymentName}`,
      `Deployment ${next.deploymentName} successfully rolled out to ${next.targetVersion} (${counts.readyNew}/${targetDesired} ready).`,
    )
  }

  return next
}

function handleTick(state: ClusterState): ClusterState {
  let next: ClusterState = {
    ...state,
    tick: state.tick + 1,
  }

  const activeTargetRs = getActiveReplicaSet(next)
  const removedPodIds = new Set<string>()
  const queuedEvents: Array<{
    type: ClusterEvent['type']
    reason: string
    object: string
    message: string
  }> = []
  let triggeredStall = false

  // Work on a mutable copy of pods for deterministic sequential scheduling on this tick
  const nextPods: PodState[] = []
  // Pre-seed pods already occupying nodes so scheduling accounts for all current pods
  const workingPods = next.pods.map((p) => ({ ...p }))

  for (const pod of workingPods) {
    if (pod.phase === 'Terminating') {
      const nextPhaseTicks = pod.phaseTicks + 1
      if (nextPhaseTicks >= 2) {
        removedPodIds.add(pod.id)
        queuedEvents.push({
          type: 'Normal',
          reason: 'Killing',
          object: `pod/${pod.name}`,
          message: `Removed terminated pod ${pod.name} and released node capacity${pod.nodeId ? ` on ${pod.nodeId}` : ''}.`,
        })
        continue
      }
      pod.ageTicks += 1
      pod.phaseTicks = nextPhaseTicks
      nextPods.push(pod)
      continue
    }

    pod.ageTicks += 1

    if (pod.waitingReason === 'CrashLoopBackOff' || pod.waitingReason === 'ImagePullBackOff') {
      pod.ready = false
      pod.phaseTicks += 1
      nextPods.push(pod)
      continue
    }

    if (pod.phase === 'Pending') {
      const node = findLeastLoadedNode(next.nodes, workingPods.filter((p) => !removedPodIds.has(p.id)))
      if (node) {
        pod.nodeId = node.id
        pod.phase = 'Starting'
        pod.ready = false
        pod.phaseTicks = 0
        queuedEvents.push({
          type: 'Normal',
          reason: 'Scheduled',
          object: `pod/${pod.name}`,
          message: `Scheduled ${pod.name} (${pod.version}) to ${node.name} (${node.zone}).`,
        })
      } else {
        pod.phaseTicks += 1
        if (pod.phaseTicks === 1 || pod.phaseTicks % 3 === 0) {
          queuedEvents.push({
            type: 'Warning',
            reason: 'FailedScheduling',
            object: `pod/${pod.name}`,
            message: `Insufficient capacity on all ready worker nodes to schedule ${pod.name}.`,
          })
        }
      }
      nextPods.push(pod)
      continue
    }

    if (pod.phase === 'Starting') {
      pod.phaseTicks += 1
      const shouldFailRolloutPod =
        next.failNextRolloutReadiness &&
        next.rolloutStatus === 'rolling' &&
        activeTargetRs !== undefined &&
        pod.replicaSetId === activeTargetRs.id &&
        pod.version === next.targetVersion

      if (shouldFailRolloutPod) {
        pod.phase = 'Unavailable'
        pod.ready = false
        pod.readinessFailed = true
        pod.phaseTicks = 0
        triggeredStall = true
        queuedEvents.push({
          type: 'Warning',
          reason: 'Unhealthy',
          object: `pod/${pod.name}`,
          message: `Readiness probe failed for rollout pod ${pod.name} (${pod.version}); excluded from ${next.serviceName}.`,
        })
      } else if (pod.readinessFailed) {
        pod.phase = 'Running'
        pod.ready = false
        pod.phaseTicks = 0
        queuedEvents.push({
          type: 'Warning',
          reason: 'Unhealthy',
          object: `pod/${pod.name}`,
          message: `Pod ${pod.name} started but readiness probe failed; not eligible for ${next.serviceName}.`,
        })
      } else {
        pod.phase = 'Running'
        pod.ready = true
        pod.phaseTicks = 0
        queuedEvents.push({
          type: 'Normal',
          reason: 'Ready',
          object: `pod/${pod.name}`,
          message: `Pod ${pod.name} (${pod.version}) is Running and Ready — added to ${next.serviceName} endpoints.`,
        })
      }
      nextPods.push(pod)
      continue
    }

    // Running or Unavailable stay in current state until explicit action
    pod.phaseTicks += 1
    nextPods.push(pod)
  }

  next = { ...next, pods: nextPods }

  if (next.selectedResource?.kind === 'Pod' && removedPodIds.has(next.selectedResource.id)) {
    next = {
      ...next,
      selectedResource: { kind: 'Deployment', id: next.deploymentName },
    }
  }

  for (const ev of queuedEvents) {
    next = appendEvent(next, ev.type, ev.reason, ev.object, ev.message)
  }

  if (triggeredStall) {
    next = appendEvent(
      {
        ...next,
        rolloutStatus: 'stalled',
      },
      'Warning',
      'ProgressDeadlineExceeded',
      `deployment/${next.deploymentName}`,
      `Rollout to ${next.targetVersion} stalled because a new pod failed readiness. Existing healthy pods remain active.`,
    )
  }

  // Reconcile pods per rollout state
  if (next.rolloutStatus === 'rolling') {
    next = reconcileRollingUpdate(next)
  } else {
    // Keep every ReplicaSet at its desiredReplicas (self-healing deleted pods even when paused/stalled)
    for (const rs of next.replicaSets) {
      if (next.rolloutStatus === 'idle' || next.rolloutStatus === 'complete') {
        const expected = activeTargetRs && rs.id === activeTargetRs.id ? next.desiredReplicas : 0
        next = reconcileReplicaSetExact(next, rs.id, expected)
      } else {
        next = reconcileReplicaSetExact(next, rs.id, rs.desiredReplicas)
      }
    }
  }

  return next
}

function applySetReplicas(state: ClusterState, replicas: number): ClusterState {
  if (!Number.isInteger(replicas) || replicas < MIN_REPLICAS || replicas > MAX_REPLICAS) {
    return appendEvent(
      state,
      'Warning',
      'InvalidReplicaCount',
      `deployment/${state.deploymentName}`,
      `Rejected replica count "${String(replicas)}". Expected an integer between ${MIN_REPLICAS} and ${MAX_REPLICAS}.`,
    )
  }

  if (
    state.rolloutStatus === 'rolling' ||
    state.rolloutStatus === 'paused' ||
    state.rolloutStatus === 'stalled'
  ) {
    return appendEvent(
      state,
      'Warning',
      'ScalingBlockedDuringRollout',
      `deployment/${state.deploymentName}`,
      `Cannot change desired replicas while rollout is ${state.rolloutStatus}. Resume/complete, roll back, or reset first.`,
    )
  }

  const activeRs = getActiveReplicaSet(state)
  if (!activeRs) return state

  const previousDesired = state.desiredReplicas
  if (previousDesired === replicas) return state

  let next: ClusterState = {
    ...state,
    desiredReplicas: replicas,
    replicaSets: state.replicaSets.map((rs) =>
      rs.id === activeRs.id ? { ...rs, desiredReplicas: replicas } : rs,
    ),
    lastChangedYamlFields: ['spec.replicas'],
  }
  next = appendEvent(
    next,
    'Normal',
    'ScalingReplicaSet',
    `deployment/${state.deploymentName}`,
    `Scaled ${activeRs.name} from ${previousDesired} to ${replicas} desired replica${replicas === 1 ? '' : 's'}.`,
  )
  return reconcileReplicaSetExact(next, activeRs.id, replicas)
}

export function clusterReducer(state: ClusterState, action: SimAction): ClusterState {
  switch (action.type) {
    case 'TICK':
      return handleTick(state)

    case 'SET_REPLICAS':
      return applySetReplicas(state, action.replicas)

    case 'STEP_REPLICAS': {
      if (!Number.isInteger(action.delta)) {
        return applySetReplicas(state, Number.NaN)
      }
      const nextDesired = Math.min(
        MAX_REPLICAS,
        Math.max(MIN_REPLICAS, state.desiredReplicas + action.delta),
      )
      return applySetReplicas(state, nextDesired)
    }

    case 'ADJUST_NODE_CAPACITY': {
      const { nodeId, capacity } = action
      const node = state.nodes.find((n) => n.id === nodeId)
      if (!node) {
        return appendEvent(
          state,
          'Warning',
          'NodeNotFound',
          `node/${nodeId}`,
          `Worker node ${nodeId} does not exist in cluster ${state.clusterName}.`,
        )
      }
      if (!Number.isInteger(capacity) || capacity < MIN_NODE_CAPACITY || capacity > MAX_NODE_CAPACITY) {
        return appendEvent(
          state,
          'Warning',
          'InvalidNodeCapacity',
          `node/${node.name}`,
          `Node capacity must be an integer between ${MIN_NODE_CAPACITY} and ${MAX_NODE_CAPACITY}.`,
        )
      }
      const next: ClusterState = {
        ...state,
        nodes: state.nodes.map((n) => (n.id === nodeId ? { ...n, capacity } : n)),
      }
      return appendEvent(
        next,
        'Normal',
        'NodeCapacityUpdated',
        `node/${node.name}`,
        `Adjusted ${node.name} pod capacity from ${node.capacity} to ${capacity}.`,
      )
    }

    case 'DELETE_POD': {
      const target = findPodByIdOrName(state, action.podIdOrName)
      if (!target) {
        return appendEvent(
          state,
          'Warning',
          'NotFound',
          `pod/${action.podIdOrName}`,
          `Pod "${action.podIdOrName}" was not found in namespace ${state.namespace}.`,
        )
      }
      if (target.phase === 'Terminating') {
        return state
      }
      const liveAfterDelete = state.pods.filter((p) => p.id !== target.id && p.phase !== 'Terminating').length
      return terminatePod(
        state,
        target.id,
        'Deleted',
        `Pod ${target.name} marked Terminating and removed from ${state.serviceName} endpoints (desired ${state.desiredReplicas}, current ${liveAfterDelete}). Replacement queued for next tick.`,
      )
    }

    case 'FAIL_POD_READINESS': {
      const target = findPodByIdOrName(state, action.podIdOrName)
      if (!target) {
        return appendEvent(
          state,
          'Warning',
          'NotFound',
          `pod/${action.podIdOrName}`,
          `Pod "${action.podIdOrName}" was not found in namespace ${state.namespace}.`,
        )
      }
      if (target.phase === 'Terminating') {
        return state
      }
      const nextPods = state.pods.map((pod) => {
        if (pod.id !== target.id) return pod
        if (action.failed) {
          return {
            ...pod,
            readinessFailed: true,
            ready: false,
            phase: pod.phase === 'Unavailable' ? ('Unavailable' as const) : pod.phase,
          }
        }
        return {
          ...pod,
          readinessFailed: false,
          phase: pod.phase === 'Unavailable' ? ('Running' as const) : pod.phase,
          ready: pod.phase === 'Running' || pod.phase === 'Unavailable',
        }
      })
      const updatedTarget = nextPods.find((p) => p.id === target.id)
      const rejoined = Boolean(updatedTarget && updatedTarget.phase === 'Running' && updatedTarget.ready)
      return appendEvent(
        { ...state, pods: nextPods },
        action.failed ? 'Warning' : 'Normal',
        action.failed ? 'Unhealthy' : 'ReadinessRecovered',
        `pod/${target.name}`,
        action.failed
          ? `Readiness probe failed on ${target.name} (0 restarts). Pod stays ${target.phase} but was removed from ${state.serviceName} endpoints.`
          : rejoined
            ? `Readiness probe passing again on ${target.name}. Pod rejoined ${state.serviceName} endpoints.`
            : `Readiness probe failure flag cleared on ${target.name} (current phase: ${updatedTarget?.phase ?? target.phase}).`,
      )
    }

    case 'START_ROLLOUT': {
      const maxSurge = action.maxSurge ?? state.maxSurge
      const maxUnavailable = action.maxUnavailable ?? state.maxUnavailable
      const failReadiness = Boolean(action.failReadiness)

      if (
        !Number.isInteger(maxSurge) ||
        maxSurge < 0 ||
        !Number.isInteger(maxUnavailable) ||
        maxUnavailable < 0 ||
        (maxSurge === 0 && maxUnavailable === 0)
      ) {
        return appendEvent(
          state,
          'Warning',
          'InvalidStrategy',
          `deployment/${state.deploymentName}`,
          'Invalid rolling update strategy: maxSurge and maxUnavailable must be non-negative integers and cannot both be 0.',
        )
      }

      if (
        action.version === state.activeVersion &&
        state.rolloutStatus !== 'rolling' &&
        state.rolloutStatus !== 'paused' &&
        state.rolloutStatus !== 'stalled' &&
        !failReadiness
      ) {
        return appendEvent(
          state,
          'Normal',
          'AlreadyOnVersion',
          `deployment/${state.deploymentName}`,
          `Deployment ${state.deploymentName} is already running ${action.version}. Choose a different version to roll out.`,
        )
      }

      const nextRsCounter = state.rsCounter + 1
      const nextRevision = state.revision + 1
      const newRsId = `rs-${nextRsCounter}`
      const newRsName = `${state.deploymentName}-${action.version}-rs${nextRsCounter}`
      const newRs: ReplicaSetState = {
        id: newRsId,
        name: newRsName,
        version: action.version,
        desiredReplicas: 0,
        createdAtTick: state.tick,
        isActive: true,
      }

      const updatedReplicaSets = state.replicaSets.map((rs) => {
        const liveCount = state.pods.filter((p) => p.replicaSetId === rs.id && p.phase !== 'Terminating').length
        return {
          ...rs,
          isActive: false,
          desiredReplicas: liveCount,
        }
      })

      const nextPrevVersion =
        action.version !== state.activeVersion ? state.activeVersion : state.previousVersion

      let next: ClusterState = {
        ...state,
        previousVersion: nextPrevVersion,
        targetVersion: action.version,
        maxSurge,
        maxUnavailable,
        failNextRolloutReadiness: failReadiness,
        rolloutStatus: state.desiredReplicas === 0 ? 'complete' : 'rolling',
        activeVersion: state.desiredReplicas === 0 ? action.version : state.activeVersion,
        revision: nextRevision,
        rsCounter: nextRsCounter,
        replicaSets: [...updatedReplicaSets, newRs],
        rolloutHistory: [
          ...state.rolloutHistory,
          {
            revision: nextRevision,
            version: action.version,
            note: failReadiness
              ? `Rollout to ${action.version} (simulated readiness failure)`
              : `Rolling update to ${action.version} (surge ${maxSurge}, unavail ${maxUnavailable})`,
            atTick: state.tick,
          },
        ],
        lastChangedYamlFields: [
          'spec.template.spec.containers[0].image',
          'spec.strategy.rollingUpdate.maxSurge',
          'spec.strategy.rollingUpdate.maxUnavailable',
        ],
      }

      next = appendEvent(
        next,
        'Normal',
        'RolloutStarted',
        `deployment/${state.deploymentName}`,
        `Started revision ${nextRevision} rolling update toward ${action.version} (maxSurge=${maxSurge}, maxUnavailable=${maxUnavailable}${failReadiness ? ', readiness failure enabled' : ''}).`,
      )

      if (state.desiredReplicas === 0) {
        return next
      }

      return reconcileRollingUpdate(next)
    }

    case 'PAUSE_ROLLOUT': {
      if (state.rolloutStatus !== 'rolling') {
        return appendEvent(
          state,
          'Normal',
          'RolloutPauseIgnored',
          `deployment/${state.deploymentName}`,
          `No active rolling update to pause (current status: ${state.rolloutStatus}).`,
        )
      }
      return appendEvent(
        { ...state, rolloutStatus: 'paused' },
        'Normal',
        'RolloutPaused',
        `deployment/${state.deploymentName}`,
        `Paused rolling update toward ${state.targetVersion} at revision ${state.revision}.`,
      )
    }

    case 'RESUME_ROLLOUT': {
      if (state.rolloutStatus === 'stalled') {
        return appendEvent(
          state,
          'Warning',
          'RolloutStillStalled',
          `deployment/${state.deploymentName}`,
          `Cannot resume while rollout is stalled on failed readiness. Recover readiness or roll back to ${state.activeVersion}.`,
        )
      }
      if (state.rolloutStatus !== 'paused') {
        return appendEvent(
          state,
          'Normal',
          'RolloutResumeIgnored',
          `deployment/${state.deploymentName}`,
          `Rollout is not paused (current status: ${state.rolloutStatus}).`,
        )
      }
      return appendEvent(
        { ...state, rolloutStatus: 'rolling' },
        'Normal',
        'RolloutResumed',
        `deployment/${state.deploymentName}`,
        `Resumed rolling update toward ${state.targetVersion}.`,
      )
    }

    case 'RECOVER_STALLED_ROLLOUT': {
      const activeRs = getActiveReplicaSet(state)
      let recoveredCount = 0
      const nextPods = state.pods.map((pod) => {
        if (
          activeRs &&
          pod.replicaSetId === activeRs.id &&
          pod.phase !== 'Terminating' &&
          (pod.readinessFailed || pod.phase === 'Unavailable')
        ) {
          recoveredCount += 1
          return {
            ...pod,
            readinessFailed: false,
            phase: 'Running' as const,
            ready: true,
            phaseTicks: 0,
          }
        }
        return pod
      })

      if (recoveredCount === 0 && !state.failNextRolloutReadiness && state.rolloutStatus !== 'stalled') {
        return state
      }

      let next: ClusterState = {
        ...state,
        pods: nextPods,
        failNextRolloutReadiness: false,
        rolloutStatus: state.rolloutStatus === 'stalled' ? 'rolling' : state.rolloutStatus,
      }

      next = appendEvent(
        next,
        'Normal',
        'ReadinessRecovered',
        `deployment/${state.deploymentName}`,
        `Cleared simulated readiness failure (${recoveredCount} pod${recoveredCount === 1 ? '' : 's'} recovered) and resumed rollout to ${state.targetVersion}.`,
      )

      if (next.rolloutStatus === 'rolling') {
        return reconcileRollingUpdate(next)
      }
      return next
    }

    case 'ROLLBACK': {
      const isInFlightDifferent =
        (state.rolloutStatus === 'rolling' ||
          state.rolloutStatus === 'paused' ||
          state.rolloutStatus === 'stalled') &&
        state.targetVersion !== state.activeVersion

      const rollbackTarget: PodVersion | null = isInFlightDifferent
        ? state.activeVersion
        : state.previousVersion

      if (!rollbackTarget) {
        return appendEvent(
          state,
          'Warning',
          'RollbackUnavailable',
          `deployment/${state.deploymentName}`,
          'No previous revision is available to roll back to.',
        )
      }

      const fromVersion = state.targetVersion
      const nextRevision = state.revision + 1
      let nextRsCounter = state.rsCounter

      // Find most recent RS matching rollbackTarget, or create a new one
      const existingCandidates = state.replicaSets.filter((rs) => rs.version === rollbackTarget)
      let rollbackRs = existingCandidates[existingCandidates.length - 1]
      let updatedReplicaSets: ReplicaSetState[]

      if (rollbackRs) {
        updatedReplicaSets = state.replicaSets.map((rs) => ({
          ...rs,
          isActive: rs.id === rollbackRs!.id,
          desiredReplicas: rs.id === rollbackRs!.id ? state.desiredReplicas : 0,
        }))
      } else {
        nextRsCounter += 1
        rollbackRs = {
          id: `rs-${nextRsCounter}`,
          name: `${state.deploymentName}-${rollbackTarget}-rs${nextRsCounter}`,
          version: rollbackTarget,
          desiredReplicas: state.desiredReplicas,
          createdAtTick: state.tick,
          isActive: true,
        }
        updatedReplicaSets = [
          ...state.replicaSets.map((rs) => ({ ...rs, isActive: false, desiredReplicas: 0 })),
          rollbackRs,
        ]
      }

      let next: ClusterState = {
        ...state,
        activeVersion: rollbackTarget,
        targetVersion: rollbackTarget,
        previousVersion: fromVersion !== rollbackTarget ? fromVersion : state.previousVersion,
        failNextRolloutReadiness: false,
        rolloutStatus: 'rolling',
        revision: nextRevision,
        rsCounter: nextRsCounter,
        replicaSets: updatedReplicaSets,
        rolloutHistory: [
          ...state.rolloutHistory,
          {
            revision: nextRevision,
            version: rollbackTarget,
            note: `Rollback from ${fromVersion} to ${rollbackTarget}`,
            atTick: state.tick,
          },
        ],
        lastChangedYamlFields: ['spec.template.spec.containers[0].image'],
      }

      next = appendEvent(
        next,
        'Normal',
        'RollbackTriggered',
        `deployment/${state.deploymentName}`,
        `Rolling back ${state.deploymentName} from ${fromVersion} to ${rollbackTarget} (revision ${nextRevision}).`,
      )

      // Terminate non-rollback pods immediately and reconcile rollback RS back to desired
      for (const rs of next.replicaSets) {
        if (rs.id !== rollbackRs.id) {
          next = reconcileReplicaSetExact(next, rs.id, 0)
        }
      }
      next = reconcileReplicaSetExact(next, rollbackRs.id, state.desiredReplicas)

      const readyRollbackCount = next.pods.filter(
        (p) => p.replicaSetId === rollbackRs!.id && isPodServiceEligible(p, next.nodes),
      ).length
      if (readyRollbackCount === state.desiredReplicas) {
        next = appendEvent(
          { ...next, rolloutStatus: 'complete' },
          'Normal',
          'RolloutComplete',
          `deployment/${next.deploymentName}`,
          `Rollback complete: ${readyRollbackCount}/${state.desiredReplicas} ${rollbackTarget} replicas ready.`,
        )
      }

      return next
    }

    case 'SEED_INCIDENT_POD': {
      const activeRs = getActiveReplicaSet(state)
      if (!activeRs) return state
      const livePods = state.pods.filter((p) => p.phase !== 'Terminating')
      let next = state
      let targetPod = livePods[0]
      if (!targetPod) {
        const created = createPendingPod(next, activeRs)
        next = created.state
        targetPod = created.pod
      }
      const fallbackNode = next.nodes.find((n) => n.ready)?.id ?? null
      const badImageTag = action.imageTag?.trim() || 'mayur-lab/web-app:v99-typo'

      const updatedPods = next.pods.map((pod) => {
        if (pod.id !== targetPod!.id) return pod
        if (action.incident === 'crashloop') {
          return {
            ...pod,
            nodeId: pod.nodeId ?? fallbackNode,
            phase: 'Unavailable' as const,
            ready: false,
            readinessFailed: false,
            waitingReason: 'CrashLoopBackOff' as const,
            restarts: Math.max(4, pod.restarts),
            envVars: {},
            imageTag: pod.imageTag ?? VERSION_IMAGE_MAP[pod.version],
            phaseTicks: 0,
          }
        }
        return {
          ...pod,
          nodeId: pod.nodeId ?? fallbackNode,
          phase: 'Pending' as const,
          ready: false,
          readinessFailed: false,
          waitingReason: 'ImagePullBackOff' as const,
          imageTag: badImageTag,
          restarts: 0,
          phaseTicks: 0,
        }
      })

      next = {
        ...next,
        pods: updatedPods,
        selectedResource: { kind: 'Pod', id: targetPod.id },
      }

      if (action.incident === 'crashloop') {
        return appendEvent(
          next,
          'Warning',
          'BackOff',
          `pod/${targetPod.name}`,
          `Back-off restarting failed container ${next.deploymentName} in pod ${targetPod.name} (Error: missing CONFIG_MODE env var).`,
        )
      }
      return appendEvent(
        next,
        'Warning',
        'Failed',
        `pod/${targetPod.name}`,
        `ErrImagePull: failed to pull image "${badImageTag}" — manifest unknown (ImagePullBackOff).`,
      )
    }

    case 'PATCH_POD_CONFIG': {
      const sanitizedEnv: Record<string, string> = {}
      for (const [k, v] of Object.entries(action.envVars).slice(0, 16)) {
        const key = k.trim()
        if (key.length > 0 && key.length <= 64) {
          sanitizedEnv[key] = String(v).slice(0, 256)
        }
      }
      const ref = action.podIdOrName?.trim()
      const matchAll = !ref || ref === 'all'
      const matchedPod = matchAll ? undefined : findPodByRefOrPrefix(state, ref)
      if (!matchAll && !matchedPod) {
        return appendEvent(
          state,
          'Warning',
          'NotFound',
          `pod/${ref}`,
          `Pod "${ref}" was not found in namespace ${state.namespace}.`,
        )
      }

      const fallbackNode = state.nodes.find((n) => n.ready)?.id ?? null
      let clearedCrashLoopCount = 0
      const nextPods = state.pods.map((pod) => {
        if (pod.phase === 'Terminating') return pod
        if (!matchAll && pod.id !== matchedPod!.id) return pod
        const mergedEnv = { ...(pod.envVars ?? {}), ...sanitizedEnv }
        const hasConfigMode =
          typeof mergedEnv.CONFIG_MODE === 'string' && mergedEnv.CONFIG_MODE.trim().length > 0
        if (pod.waitingReason === 'CrashLoopBackOff' && hasConfigMode) {
          clearedCrashLoopCount += 1
          const { waitingReason: _drop, ...rest } = pod
          return {
            ...rest,
            envVars: mergedEnv,
            nodeId: pod.nodeId ?? fallbackNode,
            phase: 'Starting' as const,
            ready: false,
            readinessFailed: false,
            phaseTicks: 0,
          }
        }
        return {
          ...pod,
          envVars: mergedEnv,
        }
      })

      const envSummary = Object.entries(sanitizedEnv)
        .map(([k, v]) => `${k}=${v}`)
        .join(', ')
      const targetObj = matchedPod ? `pod/${matchedPod.name}` : `deployment/${state.deploymentName}`
      const next: ClusterState = {
        ...state,
        pods: nextPods,
        lastChangedYamlFields: ['spec.template.spec.containers[0].env'],
      }
      return appendEvent(
        next,
        'Normal',
        'ConfigPatched',
        targetObj,
        clearedCrashLoopCount > 0
          ? `Patched env (${envSummary}) on ${targetObj}; cleared CrashLoopBackOff on ${clearedCrashLoopCount} pod(s) and restarted container.`
          : `Patched env (${envSummary}) on ${targetObj}.`,
      )
    }

    case 'SET_DEPLOYMENT_IMAGE': {
      const tag = action.imageTag.trim().slice(0, 128)
      const lowerTag = tag.toLowerCase()
      const hasBadSegment =
        !tag ||
        /\s/.test(tag) ||
        !tag.includes(':') ||
        lowerTag.includes('typo') ||
        lowerTag.includes('v99') ||
        lowerTag.includes('invalid') ||
        lowerTag.includes('missing') ||
        lowerTag.endsWith(':')

      if (hasBadSegment) {
        return appendEvent(
          state,
          'Warning',
          'ErrImagePull',
          `deployment/${state.deploymentName}`,
          `Failed to pull image "${tag}": ErrImagePull (invalid or missing registry tag; try ghcr.io/mayur-lab/web-app:v2).`,
        )
      }

      const inferredVersion: PodVersion =
        action.version ??
        (lowerTag.endsWith(':v3')
          ? 'v3'
          : lowerTag.endsWith(':v2')
            ? 'v2'
            : lowerTag.endsWith(':v1')
              ? 'v1'
              : state.targetVersion)

      const activeRs = getActiveReplicaSet(state)
      const fallbackNode = state.nodes.find((n) => n.ready)?.id ?? null
      const nextRevision = state.revision + 1
      let restartedImagePullCount = 0

      const nextPods = state.pods.map((pod) => {
        if (pod.phase === 'Terminating') return pod
        if (pod.waitingReason === 'ImagePullBackOff') {
          restartedImagePullCount += 1
          const { waitingReason: _drop, ...rest } = pod
          return {
            ...rest,
            version: inferredVersion,
            imageTag: tag,
            nodeId: pod.nodeId ?? fallbackNode,
            phase: 'Starting' as const,
            ready: false,
            readinessFailed: false,
            phaseTicks: 0,
          }
        }
        return {
          ...pod,
          version: inferredVersion,
          imageTag: tag,
        }
      })

      const updatedReplicaSets = state.replicaSets.map((rs) =>
        activeRs && rs.id === activeRs.id
          ? { ...rs, version: inferredVersion, desiredReplicas: state.desiredReplicas }
          : { ...rs, isActive: false, desiredReplicas: 0 },
      )

      const hasStartingOrPending = nextPods.some(
        (p) => p.phase === 'Starting' || p.phase === 'Pending',
      )
      const prevVersion =
        inferredVersion !== state.activeVersion ? state.activeVersion : state.previousVersion

      const next: ClusterState = {
        ...state,
        activeVersion: inferredVersion,
        targetVersion: inferredVersion,
        previousVersion: prevVersion,
        revision: nextRevision,
        rolloutStatus: hasStartingOrPending ? 'rolling' : 'complete',
        failNextRolloutReadiness: false,
        replicaSets: updatedReplicaSets,
        pods: nextPods,
        rolloutHistory: [
          ...state.rolloutHistory,
          {
            revision: nextRevision,
            version: inferredVersion,
            note: `Updated image to ${tag}`,
            atTick: state.tick,
          },
        ],
        lastChangedYamlFields: ['spec.template.spec.containers[0].image'],
      }

      return appendEvent(
        next,
        'Normal',
        'ImageUpdated',
        `deployment/${state.deploymentName}`,
        restartedImagePullCount > 0
          ? `Updated deployment/${state.deploymentName} image to ${tag}; cleared ImagePullBackOff on ${restartedImagePullCount} pod(s).`
          : `Updated deployment/${state.deploymentName} image to ${tag}.`,
      )
    }

    case 'SET_SPEED':
      return { ...state, speed: action.speed }

    case 'SET_PAUSED':
      return { ...state, paused: action.paused }

    case 'SELECT_RESOURCE':
      return { ...state, selectedResource: action.resource }

    case 'CLEAR_EVENTS':
      return { ...state, events: [] }

    case 'RESET_CLUSTER':
      return createInitialClusterState()

    case 'HYDRATE_STATE':
      return action.state

    default:
      return state
  }
}

export function generateYaml(state: ClusterState, resource: SelectedResourceRef | null): string {
  const metrics = getClusterMetrics(state)
  const target: SelectedResourceRef = resource ?? { kind: 'Deployment', id: state.deploymentName }
  const header = '# Illustrative browser-local simulation manifest (no live cluster attached)\n'

  if (target.kind === 'Service') {
    const endpoints = getReadyServicePods(state).map((p) => p.name)
    const endpointLines =
      endpoints.length > 0
        ? endpoints.map((name) => `    - ${name}`).join('\n')
        : '    # none ready'
    return `${header}apiVersion: v1
kind: Service
metadata:
  name: ${state.serviceName}
  namespace: ${state.namespace}
  labels:
    app: ${state.deploymentName}
spec:
  type: ClusterIP
  selector:
    app: ${state.deploymentName}
  ports:
    - name: http
      port: 80
      targetPort: 8080
status:
  readyEndpoints: ${endpoints.length}
  # Simulated active endpoints:
${endpointLines}
`
  }

  if (target.kind === 'Node') {
    const node = state.nodes.find((n) => n.id === target.id || n.name === target.id) ?? state.nodes[0]
    const allocated = countPodsOnNode(state.pods, node.id)
    return `${header}apiVersion: v1
kind: Node
metadata:
  name: ${node.name}
  labels:
    topology.kubernetes.io/zone: ${node.zone}
    node-role.kubernetes.io/worker: ""
status:
  conditions:
    - type: Ready
      status: "${node.ready ? 'True' : 'False'}"
  allocatable:
    pods: "${node.capacity}"
  # Simulated usage:
  allocatedPods: ${allocated}
  availableSlots: ${Math.max(0, node.capacity - allocated)}
`
  }

  if (target.kind === 'ReplicaSet') {
    const rs =
      state.replicaSets.find((item) => item.id === target.id || item.name === target.id) ??
      getActiveReplicaSet(state)!
    const rsPods = state.pods.filter((p) => p.replicaSetId === rs.id && p.phase !== 'Terminating')
    const rsReady = rsPods.filter((p) => isPodServiceEligible(p, state.nodes)).length
    return `${header}apiVersion: apps/v1
kind: ReplicaSet
metadata:
  name: ${rs.name}
  namespace: ${state.namespace}
  labels:
    app: ${state.deploymentName}
    version: ${rs.version}
  ownerReferences:
    - kind: Deployment
      name: ${state.deploymentName}
spec:
  replicas: ${rs.desiredReplicas}
  selector:
    matchLabels:
      app: ${state.deploymentName}
      version: ${rs.version}
  template:
    metadata:
      labels:
        app: ${state.deploymentName}
        version: ${rs.version}
    spec:
      containers:
        - name: web
          image: ${VERSION_IMAGE_MAP[rs.version]}
status:
  replicas: ${rsPods.length}
  readyReplicas: ${rsReady}
`
  }

  if (target.kind === 'Pod') {
    const pod = findPodByIdOrName(state, target.id)
    if (pod) {
      const envEntries = pod.envVars ? Object.entries(pod.envVars) : []
      const envBlock =
        envEntries.length > 0
          ? `\n      env:\n${envEntries.map(([k, v]) => `        - name: ${k}\n          value: "${v}"`).join('\n')}`
          : ''
      const podConditionReason =
        pod.waitingReason ??
        (pod.readinessFailed ? 'ReadinessProbeFailed' : pod.ready ? 'ContainersReady' : pod.phase)
      return `${header}apiVersion: v1
kind: Pod
metadata:
  name: ${pod.name}
  namespace: ${state.namespace}
  labels:
    app: ${state.deploymentName}
    version: ${pod.version}
spec:
  nodeName: ${pod.nodeId ?? 'unscheduled'}
  containers:
    - name: web
      image: ${pod.imageTag ?? VERSION_IMAGE_MAP[pod.version]}
      ports:
        - containerPort: 8080${envBlock}
      readinessProbe:
        httpGet:
          path: /health
          port: 8080
status:
  phase: ${pod.phase}
  conditions:
    - type: Ready
      status: "${pod.ready ? 'True' : 'False'}"
      reason: ${podConditionReason}
  restartCount: ${pod.restarts}
`
    }
  }

  // Default: Deployment
  return `${header}apiVersion: apps/v1
kind: Deployment
metadata:
  name: ${state.deploymentName}
  namespace: ${state.namespace}
  annotations:
    deployment.kubernetes.io/revision: "${state.revision}"
spec:
  replicas: ${state.desiredReplicas}
  strategy:
    type: RollingUpdate
    rollingUpdate:
      maxSurge: ${state.maxSurge}
      maxUnavailable: ${state.maxUnavailable}
  selector:
    matchLabels:
      app: ${state.deploymentName}
  template:
    metadata:
      labels:
        app: ${state.deploymentName}
        version: ${state.targetVersion}
    spec:
      containers:
        - name: web
          image: ${VERSION_IMAGE_MAP[state.targetVersion]}
          ports:
            - containerPort: 8080
          readinessProbe:
            httpGet:
              path: /health
              port: 8080
status:
  replicas: ${metrics.current}
  updatedReplicas: ${metrics.updated}
  readyReplicas: ${metrics.ready}
  availableReplicas: ${metrics.available}
  unavailableReplicas: ${metrics.unavailable}
  rolloutStatus: ${state.rolloutStatus}
`
}

export interface PodLogsOptions {
  tail?: number
}

function findPodByRefOrPrefix(state: ClusterState, podNameOrId: string): PodState | undefined {
  const needle = podNameOrId.trim()
  if (!needle) return undefined
  const exact = findPodByIdOrName(state, needle)
  if (exact) return exact
  return state.pods.find((pod) => pod.name.startsWith(needle))
}

export function getPodLogs(
  state: ClusterState,
  podNameOrId: string,
  options: PodLogsOptions = {},
): string[] | null {
  const pod = findPodByRefOrPrefix(state, podNameOrId)
  if (!pod) return null

  const lines: string[] = [
    `[SIMULATED] pod/${pod.name} ns=${state.namespace} version=${pod.version} node=${pod.nodeId ?? 'unscheduled'} restarts=${pod.restarts}`,
    `${formatTickTimestamp(Math.max(0, state.tick - pod.ageTicks))} INFO  boot    Starting ${pod.imageTag ?? VERSION_IMAGE_MAP[pod.version]}`,
    `${formatTickTimestamp(Math.max(0, state.tick - pod.ageTicks))} INFO  config  Loaded illustrative defaults for service=${state.serviceName}`,
  ]

  if (pod.waitingReason === 'CrashLoopBackOff') {
    lines.push(
      `${formatTickTimestamp(state.tick)} ERROR config  Error: missing CONFIG_MODE env var — process exited with code 1`,
      `${formatTickTimestamp(state.tick)} WARN  kubelet Back-off restarting failed container ${state.deploymentName} (CrashLoopBackOff, restarts=${pod.restarts})`,
    )
  } else if (pod.waitingReason === 'ImagePullBackOff') {
    lines.push(
      `${formatTickTimestamp(state.tick)} ERROR image   ErrImagePull: failed to pull "${pod.imageTag ?? 'mayur-lab/web-app:v99-typo'}" — manifest unknown`,
      `${formatTickTimestamp(state.tick)} WARN  kubelet Back-off pulling image "${pod.imageTag ?? 'mayur-lab/web-app:v99-typo'}" (ImagePullBackOff)`,
    )
  } else if (pod.phase === 'Pending') {
    lines.push(
      `${formatTickTimestamp(state.tick)} WARN  sched   Awaiting worker node with available pod capacity (desired=${state.desiredReplicas})`,
    )
  } else if (pod.phase === 'Starting') {
    lines.push(
      `${formatTickTimestamp(state.tick)} INFO  http    Container scheduled on ${pod.nodeId ?? 'node'}; initializing HTTP listener :8080`,
      `${formatTickTimestamp(state.tick)} INFO  probe   Waiting for initial /health readiness probe check`,
    )
  } else if (pod.phase === 'Terminating') {
    lines.push(
      `${formatTickTimestamp(state.tick)} INFO  http    SIGTERM received; removed from ${state.serviceName} endpoints`,
      `${formatTickTimestamp(state.tick)} INFO  http    Draining in-flight connections before container exit`,
    )
  } else if (pod.phase === 'Unavailable') {
    lines.push(
      `${formatTickTimestamp(state.tick)} ERROR probe   Readiness probe HTTP GET /health:8080 failed (503 Service Unavailable)`,
      `${formatTickTimestamp(state.tick)} WARN  svc     Excluded from ${state.serviceName} endpoints; rollout=${state.rolloutStatus}`,
    )
  } else if (pod.readinessFailed || !pod.ready) {
    lines.push(
      `${formatTickTimestamp(state.tick)} INFO  http    Listening on :8080 (process alive, restarts=${pod.restarts})`,
      `${formatTickTimestamp(state.tick)} ERROR probe   Readiness probe HTTP GET /health:8080 failed; dropped from ${state.serviceName} endpoints`,
    )
  } else {
    lines.push(
      `${formatTickTimestamp(state.tick)} INFO  http    Listening on :8080`,
      `${formatTickTimestamp(state.tick)} INFO  probe   Readiness probe HTTP GET /health:8080 -> 200 OK`,
      `${formatTickTimestamp(state.tick)} INFO  svc     Serving traffic via ${state.serviceName} (ready endpoint)`,
    )
  }

  const relatedEvents = state.events.filter(
    (ev) => ev.object === `pod/${pod.name}` || ev.message.includes(pod.name),
  )
  for (const ev of relatedEvents.slice(-5)) {
    const level = ev.type === 'Warning' ? 'WARN ' : 'EVENT'
    lines.push(`${ev.timestamp} ${level} ${ev.reason.padEnd(7, ' ')} ${ev.message}`)
  }

  if (options.tail !== undefined && Number.isInteger(options.tail) && options.tail > 0) {
    return lines.slice(-options.tail)
  }
  return lines
}

export interface PodTopMetric {
  id: string
  name: string
  version: PodVersion
  nodeId: string | null
  phase: PodPhase
  ready: boolean
  cpuMillicores: number
  memoryMi: number
}

export interface NodeTopMetric {
  id: string
  name: string
  zone: string
  ready: boolean
  cpuMillicores: number
  cpuCapacityMillicores: number
  cpuPercent: number
  memoryMi: number
  memoryCapacityMi: number
  memoryPercent: number
  podCount: number
  podCapacity: number
}

export interface TopMetricsResult {
  simulated: true
  note: string
  tick: number
  pods: PodTopMetric[]
  nodes: NodeTopMetric[]
}

const NODE_CPU_CAPACITY_M = 2000
const NODE_MEM_CAPACITY_MI = 4096
const NODE_CPU_OVERHEAD_M = 180
const NODE_MEM_OVERHEAD_MI = 384

const VERSION_BASE_CPU_M: Record<PodVersion, number> = {
  v1: 42,
  v2: 48,
  v3: 44,
}

const VERSION_BASE_MEM_MI: Record<PodVersion, number> = {
  v1: 112,
  v2: 124,
  v3: 118,
}

export function getTopMetrics(state: ClusterState): TopMetricsResult {
  const readyCount = getReadyServicePods(state).length
  const workloadTarget = Math.max(state.desiredReplicas, 3)
  const loadFactor = Math.max(0.75, Math.min(2.8, workloadTarget / Math.max(1, readyCount)))

  const pods: PodTopMetric[] = state.pods.map((pod, idx) => {
    const wave = Math.round(Math.sin(state.tick * 0.55 + idx * 1.1) * 4)
    let cpuMillicores = 0
    let memoryMi = 0

    if (pod.waitingReason || pod.phase === 'Pending') {
      cpuMillicores = 0
      memoryMi = 0
    } else if (pod.phase === 'Starting') {
      cpuMillicores = 68 + Math.max(0, wave)
      memoryMi = 92 + idx % 5
    } else if (pod.phase === 'Terminating') {
      cpuMillicores = 12
      memoryMi = 40
    } else if (pod.phase === 'Unavailable') {
      cpuMillicores = 18 + Math.abs(wave)
      memoryMi = 64
    } else if (!pod.ready || pod.readinessFailed) {
      cpuMillicores = 26 + Math.abs(wave)
      memoryMi = 78
    } else {
      cpuMillicores = Math.max(12, Math.round(VERSION_BASE_CPU_M[pod.version] * loadFactor + wave))
      memoryMi = VERSION_BASE_MEM_MI[pod.version] + Math.round((loadFactor - 1) * 18) + (idx % 4)
    }

    return {
      id: pod.id,
      name: pod.name,
      version: pod.version,
      nodeId: pod.nodeId,
      phase: pod.phase,
      ready: pod.ready && pod.phase === 'Running' && !pod.readinessFailed,
      cpuMillicores,
      memoryMi,
    }
  })

  const nodes: NodeTopMetric[] = state.nodes.map((node) => {
    const nodePods = pods.filter((p) => p.nodeId === node.id)
    const podCpu = nodePods.reduce((sum, p) => sum + p.cpuMillicores, 0)
    const podMem = nodePods.reduce((sum, p) => sum + p.memoryMi, 0)
    const cpuMillicores = node.ready ? NODE_CPU_OVERHEAD_M + podCpu : 0
    const memoryMi = node.ready ? NODE_MEM_OVERHEAD_MI + podMem : 0
    const cpuPercent = Number(Math.min(100, (cpuMillicores / NODE_CPU_CAPACITY_M) * 100).toFixed(1))
    const memoryPercent = Number(Math.min(100, (memoryMi / NODE_MEM_CAPACITY_MI) * 100).toFixed(1))

    return {
      id: node.id,
      name: node.name,
      zone: node.zone,
      ready: node.ready,
      cpuMillicores,
      cpuCapacityMillicores: NODE_CPU_CAPACITY_M,
      cpuPercent,
      memoryMi,
      memoryCapacityMi: NODE_MEM_CAPACITY_MI,
      memoryPercent,
      podCount: nodePods.length,
      podCapacity: node.capacity,
    }
  })

  return {
    simulated: true,
    note: 'Deterministic simulated metrics derived from pod count, phase, readiness, and version (not live cluster telemetry).',
    tick: state.tick,
    pods,
    nodes,
  }
}
