import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  clusterReducer,
  createInitialClusterState,
  findPodByIdOrName,
  generateYaml,
  getClusterMetrics,
  getPodLogs,
  getReadyServicePods,
  getTopMetrics,
} from '../kubernetes/simulationEngine.ts'
import { validateLabEnvelope } from '../shared/persistence.ts'
import { MAX_EVENTS, type ClusterState } from '../shared/simulationTypes.ts'

function tickN(state: ClusterState, count: number): ClusterState {
  let next = state
  for (let i = 0; i < count; i += 1) {
    next = clusterReducer(next, { type: 'TICK' })
  }
  return next
}

function assertUniquePods(state: ClusterState): void {
  const ids = new Set<string>()
  const names = new Set<string>()
  for (const pod of state.pods) {
    assert.equal(ids.has(pod.id), false, `Duplicate pod id detected: ${pod.id}`)
    assert.equal(names.has(pod.name), false, `Duplicate pod name detected: ${pod.name}`)
    ids.add(pod.id)
    names.add(pod.name)
  }
}

describe('Kubernetes simulationEngine', () => {
  it('1. creates expected initial cluster state', () => {
    const state = createInitialClusterState()
    const metrics = getClusterMetrics(state)

    assert.equal(state.clusterName, 'mayur-lab')
    assert.equal(state.namespace, 'demo')
    assert.equal(state.deploymentName, 'web-app')
    assert.equal(state.serviceName, 'web-service')
    assert.equal(state.nodes.length, 3)
    assert.equal(metrics.totalCapacity, 15)
    assert.equal(metrics.desired, 3)
    assert.equal(metrics.current, 3)
    assert.equal(metrics.ready, 3)
    assert.equal(metrics.available, 3)
    assert.equal(state.activeVersion, 'v1')
    assert.equal(state.rolloutStatus, 'idle')
    assert.equal(state.maxSurge, 1)
    assert.equal(state.maxUnavailable, 1)
    assertUniquePods(state)
    assert.equal(getReadyServicePods(state).length, 3)
  })

  it('2. scales replicas from 3 to 6 across nodes evenly', () => {
    let state = createInitialClusterState()
    state = clusterReducer(state, { type: 'SET_REPLICAS', replicas: 6 })
    let metrics = getClusterMetrics(state)
    assert.equal(metrics.desired, 6)
    assert.equal(metrics.current, 6)
    assert.equal(metrics.pending, 3)
    assert.equal(metrics.ready, 3)
    assert.deepEqual(state.lastChangedYamlFields, ['spec.replicas'])

    // Tick 1 schedules all 3 pending pods to Starting
    state = tickN(state, 1)
    metrics = getClusterMetrics(state)
    assert.equal(metrics.pending, 0)
    assert.equal(metrics.ready, 3)

    // Tick 2 promotes them to Running & Ready
    state = tickN(state, 1)
    metrics = getClusterMetrics(state)
    assert.equal(metrics.ready, 6)
    assert.equal(getReadyServicePods(state).length, 6)

    for (const node of state.nodes) {
      assert.equal(state.pods.filter((p) => p.nodeId === node.id).length, 2)
    }
    assertUniquePods(state)
  })

  it('3. scales down from 6 to 1 and releases terminated pod capacity', () => {
    let state = tickN(clusterReducer(createInitialClusterState(), { type: 'SET_REPLICAS', replicas: 6 }), 3)
    state = clusterReducer(state, { type: 'SET_REPLICAS', replicas: 1 })
    const metricsImmediately = getClusterMetrics(state)
    assert.equal(metricsImmediately.desired, 1)
    assert.equal(metricsImmediately.current, 1)
    assert.equal(metricsImmediately.terminating, 5)
    assert.equal(getReadyServicePods(state).length, 1)

    state = tickN(state, 2)
    assert.equal(state.pods.length, 1)
    assert.equal(getClusterMetrics(state).usedCapacity, 1)
    assertUniquePods(state)
  })

  it('4. scales to 0 and immediately removes all Service endpoints', () => {
    let state = createInitialClusterState()
    state = clusterReducer(state, { type: 'SET_REPLICAS', replicas: 0 })
    assert.equal(getReadyServicePods(state).length, 0)
    assert.equal(getClusterMetrics(state).desired, 0)
    assert.equal(getClusterMetrics(state).unavailable, 0)

    state = tickN(state, 2)
    assert.equal(state.pods.length, 0)
    assert.equal(getClusterMetrics(state).current, 0)
  })

  it('5. restores from 0 back to 3 replicas with fresh unique IDs', () => {
    let state = tickN(clusterReducer(createInitialClusterState(), { type: 'SET_REPLICAS', replicas: 0 }), 2)
    state = clusterReducer(state, { type: 'SET_REPLICAS', replicas: 3 })
    state = tickN(state, 2)
    assert.equal(getClusterMetrics(state).ready, 3)
    assert.equal(getReadyServicePods(state).length, 3)
    assertUniquePods(state)
    assert.ok(state.pods.every((p) => Number(p.id.split('-')[1]) > 3))
  })

  it('6. rejects invalid replica counts without mutating desiredReplicas', () => {
    const initial = createInitialClusterState()
    for (const invalid of [-1, 13, 2.5, Number.NaN]) {
      const next = clusterReducer(initial, { type: 'SET_REPLICAS', replicas: invalid })
      assert.equal(next.desiredReplicas, 3)
      assert.equal(next.events[next.events.length - 1]?.type, 'Warning')
      assert.equal(next.events[next.events.length - 1]?.reason, 'InvalidReplicaCount')
    }
  })

  it('7. keeps unscheduled pods Pending with FailedScheduling when capacity is full', () => {
    let state = createInitialClusterState()
    for (const node of state.nodes) {
      state = clusterReducer(state, { type: 'ADJUST_NODE_CAPACITY', nodeId: node.id, capacity: 1 })
    }
    assert.equal(getClusterMetrics(state).totalCapacity, 3)

    state = clusterReducer(state, { type: 'SET_REPLICAS', replicas: 5 })
    state = tickN(state, 3)
    const metrics = getClusterMetrics(state)
    assert.equal(metrics.pending, 2)
    assert.equal(metrics.ready, 3)
    assert.ok(state.events.some((e) => e.reason === 'FailedScheduling' && e.type === 'Warning'))

    // Adding capacity allows pending pods to schedule and become ready
    state = clusterReducer(state, { type: 'ADJUST_NODE_CAPACITY', nodeId: 'node-1', capacity: 3 })
    state = tickN(state, 2)
    assert.equal(getClusterMetrics(state).pending, 0)
    assert.equal(getClusterMetrics(state).ready, 5)
  })

  it('8 & 9. deletes a pod, excludes it immediately, and creates a replacement on next tick', () => {
    let state = createInitialClusterState()
    const victim = state.pods[0]!
    state = clusterReducer(state, { type: 'DELETE_POD', podIdOrName: victim.name })

    const updatedVictim = findPodByIdOrName(state, victim.id)!
    assert.equal(updatedVictim.phase, 'Terminating')
    assert.equal(updatedVictim.ready, false)
    assert.equal(getReadyServicePods(state).some((p) => p.id === victim.id), false)
    assert.equal(getClusterMetrics(state).current, 2)

    // Next tick creates replacement pod
    state = tickN(state, 1)
    assert.equal(getClusterMetrics(state).current, 3)
    assertUniquePods(state)

    // Subsequent ticks finish termination and bring replacement to Running/Ready
    state = tickN(state, 3)
    assert.equal(getClusterMetrics(state).ready, 3)
    assert.equal(findPodByIdOrName(state, victim.id), undefined)
    assertUniquePods(state)
  })

  it('10 & 11. toggles readiness failure without restarting pod and recovers cleanly', () => {
    let state = createInitialClusterState()
    const target = state.pods[0]!
    state = clusterReducer(state, { type: 'FAIL_POD_READINESS', podIdOrName: target.id, failed: true })

    let updated = findPodByIdOrName(state, target.id)!
    assert.equal(updated.phase, 'Running')
    assert.equal(updated.ready, false)
    assert.equal(updated.readinessFailed, true)
    assert.equal(updated.restarts, 0)
    assert.equal(getReadyServicePods(state).length, 2)
    assert.equal(getReadyServicePods(state).some((p) => p.id === target.id), false)

    // Stays failed across ticks until explicitly recovered
    state = tickN(state, 3)
    assert.equal(getReadyServicePods(state).length, 2)

    state = clusterReducer(state, { type: 'FAIL_POD_READINESS', podIdOrName: target.id, failed: false })
    updated = findPodByIdOrName(state, target.id)!
    assert.equal(updated.ready, true)
    assert.equal(updated.readinessFailed, false)
    assert.equal(getReadyServicePods(state).length, 3)
  })

  it('12. completes rolling update v1 -> v2 while honoring surge/unavailable strategies', () => {
    let state = createInitialClusterState()
    state = clusterReducer(state, {
      type: 'START_ROLLOUT',
      version: 'v2',
      maxSurge: 1,
      maxUnavailable: 0,
      failReadiness: false,
    })
    assert.equal(state.rolloutStatus, 'rolling')
    // Zero unavailable: all 3 v1 remain ready while 1 surge v2 pod is created
    assert.equal(getReadyServicePods(state).length, 3)
    assert.equal(state.pods.filter((p) => p.version === 'v2').length, 1)

    for (let i = 0; i < 16 && state.rolloutStatus !== 'complete'; i += 1) {
      state = clusterReducer(state, { type: 'TICK' })
      // With maxUnavailable=0, ready endpoints never dip below 3
      assert.ok(getReadyServicePods(state).length >= 3)
      // With maxSurge=1, live non-terminating pods never exceed 4
      assert.ok(getClusterMetrics(state).current <= 4)
      assertUniquePods(state)
    }

    assert.equal(state.rolloutStatus, 'complete')
    assert.equal(state.activeVersion, 'v2')
    assert.equal(getClusterMetrics(state).ready, 3)
    assert.ok(state.pods.every((p) => p.phase === 'Terminating' || p.version === 'v2'))

    // Also test maxSurge=0, maxUnavailable=1
    state = clusterReducer(state, {
      type: 'START_ROLLOUT',
      version: 'v3',
      maxSurge: 0,
      maxUnavailable: 1,
      failReadiness: false,
    })
    for (let i = 0; i < 20 && state.rolloutStatus !== 'complete'; i += 1) {
      assert.ok(getClusterMetrics(state).current <= 3)
      assert.ok(getReadyServicePods(state).length >= 2)
      state = clusterReducer(state, { type: 'TICK' })
    }
    assert.equal(state.rolloutStatus, 'complete')
    assert.equal(state.activeVersion, 'v3')
  })

  it('13. stalls rollout on failed readiness while preserving old pods and recovers on demand', () => {
    let state = createInitialClusterState()
    state = clusterReducer(state, {
      type: 'START_ROLLOUT',
      version: 'v2',
      maxSurge: 1,
      maxUnavailable: 0,
      failReadiness: true,
    })
    state = tickN(state, 4)
    assert.equal(state.rolloutStatus, 'stalled')
    assert.ok(state.events.some((e) => e.reason === 'ProgressDeadlineExceeded'))
    assert.ok(state.pods.some((p) => p.phase === 'Unavailable' && p.version === 'v2'))
    // All 3 original v1 pods stay Running & Ready
    assert.equal(getReadyServicePods(state).filter((p) => p.version === 'v1').length, 3)
    assert.equal(getReadyServicePods(state).some((p) => p.version === 'v2'), false)

    // Resume alone should refuse while stalled
    const blockedResume = clusterReducer(state, { type: 'RESUME_ROLLOUT' })
    assert.equal(blockedResume.rolloutStatus, 'stalled')

    // Recover readiness clears flag and finishes rollout
    state = clusterReducer(state, { type: 'RECOVER_STALLED_ROLLOUT' })
    assert.equal(state.rolloutStatus, 'rolling')
    state = tickN(state, 12)
    assert.equal(state.rolloutStatus, 'complete')
    assert.equal(state.activeVersion, 'v2')
    assert.equal(getReadyServicePods(state).filter((p) => p.version === 'v2').length, 3)
  })

  it('14. pauses and resumes an active rollout', () => {
    let state = createInitialClusterState()
    state = clusterReducer(state, {
      type: 'START_ROLLOUT',
      version: 'v2',
      maxSurge: 1,
      maxUnavailable: 0,
    })
    state = clusterReducer(state, { type: 'PAUSE_ROLLOUT' })
    assert.equal(state.rolloutStatus, 'paused')
    const pausedTick = tickN(state, 6)
    assert.equal(pausedTick.rolloutStatus, 'paused')
    // Must not retire old v1 pods while paused
    assert.equal(pausedTick.pods.filter((p) => p.version === 'v1' && p.phase !== 'Terminating').length, 3)

    state = clusterReducer(pausedTick, { type: 'RESUME_ROLLOUT' })
    assert.equal(state.rolloutStatus, 'rolling')
    state = tickN(state, 12)
    assert.equal(state.rolloutStatus, 'complete')
    assert.equal(state.activeVersion, 'v2')
  })

  it('15. rolls back both from a stalled rollout and from a completed rollout', () => {
    // From stalled v2 back to v1
    let stalled = createInitialClusterState()
    stalled = clusterReducer(stalled, {
      type: 'START_ROLLOUT',
      version: 'v2',
      maxSurge: 1,
      maxUnavailable: 0,
      failReadiness: true,
    })
    stalled = tickN(stalled, 3)
    assert.equal(stalled.rolloutStatus, 'stalled')

    const rolledBackFromStall = clusterReducer(stalled, { type: 'ROLLBACK' })
    assert.equal(rolledBackFromStall.activeVersion, 'v1')
    assert.equal(rolledBackFromStall.targetVersion, 'v1')
    assert.equal(rolledBackFromStall.rolloutStatus, 'complete')
    assert.equal(getReadyServicePods(rolledBackFromStall).filter((p) => p.version === 'v1').length, 3)
    assert.ok(rolledBackFromStall.rolloutHistory.some((h) => h.note.includes('Rollback')))

    // From completed v2 back to v1
    let completed = createInitialClusterState()
    completed = tickN(
      clusterReducer(completed, { type: 'START_ROLLOUT', version: 'v2', maxSurge: 1, maxUnavailable: 1 }),
      14,
    )
    assert.equal(completed.activeVersion, 'v2')
    completed = clusterReducer(completed, { type: 'ROLLBACK' })
    completed = tickN(completed, 6)
    assert.equal(completed.activeVersion, 'v1')
    assert.equal(getReadyServicePods(completed).filter((p) => p.version === 'v1').length, 3)
  })

  it('16. resets cleanly during an active update', () => {
    let state = createInitialClusterState()
    state = clusterReducer(state, {
      type: 'START_ROLLOUT',
      version: 'v2',
      maxSurge: 1,
      maxUnavailable: 1,
      failReadiness: true,
    })
    state = tickN(state, 3)
    state = clusterReducer(state, { type: 'RESET_CLUSTER' })
    assert.equal(state.tick, 0)
    assert.equal(state.rolloutStatus, 'idle')
    assert.equal(state.failNextRolloutReadiness, false)
    assert.equal(state.activeVersion, 'v1')
    assert.equal(state.pods.length, 3)
    assert.equal(getReadyServicePods(state).length, 3)
    assertUniquePods(state)
  })

  it('17. blocks scaling during active rollout and rejects 0/0 rollout strategy', () => {
    let state = createInitialClusterState()
    const badStrategy = clusterReducer(state, {
      type: 'START_ROLLOUT',
      version: 'v2',
      maxSurge: 0,
      maxUnavailable: 0,
    })
    assert.equal(badStrategy.rolloutStatus, 'idle')
    assert.equal(badStrategy.events[badStrategy.events.length - 1]?.reason, 'InvalidStrategy')

    state = clusterReducer(state, { type: 'START_ROLLOUT', version: 'v2', maxSurge: 1, maxUnavailable: 0 })
    const blockedScale = clusterReducer(state, { type: 'SET_REPLICAS', replicas: 6 })
    assert.equal(blockedScale.desiredReplicas, 3)
    assert.equal(blockedScale.events[blockedScale.events.length - 1]?.reason, 'ScalingBlockedDuringRollout')
  })

  it('18. guarantees zero duplicates, bounded events, strict Service eligibility, YAML output, and safe persistence validation', () => {
    let state = createInitialClusterState()
    for (let i = 0; i < 60; i += 1) {
      if (i % 10 === 0 && state.pods.length > 0) {
        state = clusterReducer(state, { type: 'DELETE_POD', podIdOrName: state.pods[0]!.id })
      }
      state = clusterReducer(state, { type: 'TICK' })
      assertUniquePods(state)
      assert.ok(state.events.length <= MAX_EVENTS)
      for (const ep of getReadyServicePods(state)) {
        assert.equal(ep.phase, 'Running')
        assert.equal(ep.ready, true)
        assert.equal(ep.readinessFailed, false)
      }
    }

    assert.ok(generateYaml(state, { kind: 'Deployment', id: 'web-app' }).includes('kind: Deployment'))
    assert.ok(generateYaml(state, { kind: 'Service', id: 'web-service' }).includes('kind: Service'))
    assert.ok(generateYaml(state, { kind: 'Node', id: 'node-1' }).includes('kind: Node'))
    assert.ok(generateYaml(state, { kind: 'Pod', id: state.pods[0]!.id }).includes('kind: Pod'))
    assert.ok(generateYaml(state, { kind: 'ReplicaSet', id: state.replicaSets[0]!.id }).includes('kind: ReplicaSet'))

    // Persistence validation accepts valid envelope and rejects corrupt/wrong schema/duplicate pods
    assert.ok(validateLabEnvelope({ schemaVersion: 1, cluster: state, lastOpenedLab: 'kubernetes' }))
    assert.equal(validateLabEnvelope({ schemaVersion: 99, cluster: state }), null)
    const duplicatePodsState = { ...state, pods: [state.pods[0]!, state.pods[0]!] }
    assert.equal(validateLabEnvelope({ schemaVersion: 1, cluster: duplicatePodsState })?.cluster, undefined)
  })

  it('19. handles rapid consecutive STEP_REPLICAS increments/decrements without stale counts', () => {
    let state = createInitialClusterState()
    state = clusterReducer(state, { type: 'STEP_REPLICAS', delta: 1 })
    state = clusterReducer(state, { type: 'STEP_REPLICAS', delta: 1 })
    state = clusterReducer(state, { type: 'STEP_REPLICAS', delta: 1 })
    assert.equal(state.desiredReplicas, 6)
    assert.equal(getClusterMetrics(state).current, 6)

    // Clamps cleanly at 0 and 12
    state = clusterReducer(state, { type: 'STEP_REPLICAS', delta: -10 })
    assert.equal(state.desiredReplicas, 0)
    state = clusterReducer(state, { type: 'STEP_REPLICAS', delta: 20 })
    assert.equal(state.desiredReplicas, 12)

    // Blocks during active rollout
    state = clusterReducer(state, { type: 'START_ROLLOUT', version: 'v2', maxSurge: 1, maxUnavailable: 1 })
    const blocked = clusterReducer(state, { type: 'STEP_REPLICAS', delta: -1 })
    assert.equal(blocked.desiredReplicas, 12)
    assert.equal(blocked.events[blocked.events.length - 1]?.reason, 'ScalingBlockedDuringRollout')
  })

  it('20. returns deterministic simulated pod logs for exact/prefix refs and null when missing', () => {
    let state = createInitialClusterState()
    const pod = state.pods[0]!
    const exactLogs = getPodLogs(state, pod.name)
    assert.ok(exactLogs && exactLogs.length >= 4)
    assert.ok(exactLogs[0]!.includes('[SIMULATED]'))
    assert.ok(exactLogs.some((line) => line.includes('200 OK')))

    const prefixLogs = getPodLogs(state, pod.name.slice(0, 12), { tail: 2 })
    assert.ok(prefixLogs && prefixLogs.length === 2)
    assert.equal(getPodLogs(state, 'nonexistent-pod-xyz'), null)

    // Readiness failure changes log output deterministically
    state = clusterReducer(state, { type: 'FAIL_POD_READINESS', podIdOrName: pod.id, failed: true })
    const failedLogs = getPodLogs(state, pod.id)!
    assert.ok(failedLogs.some((line) => line.includes('Readiness probe') && line.includes('failed')))

    // Pending pod shows awaiting capacity warning
    state = clusterReducer(createInitialClusterState(), { type: 'SET_REPLICAS', replicas: 4 })
    const pendingPod = state.pods.find((p) => p.phase === 'Pending')!
    const pendingLogs = getPodLogs(state, pendingPod.name)!
    assert.ok(pendingLogs.some((line) => line.includes('Awaiting worker node')))
  })

  it('21. returns deterministic top metrics consistent with pod phase, readiness, and count', () => {
    let state = createInitialClusterState()
    const snapA = getTopMetrics(state)
    const snapB = getTopMetrics(state)
    assert.deepEqual(snapA, snapB)
    assert.equal(snapA.simulated, true)
    assert.equal(snapA.pods.length, 3)
    assert.equal(snapA.nodes.length, 3)
    assert.ok(snapA.pods.every((p) => p.cpuMillicores > 0 && p.memoryMi > 0))
    assert.ok(snapA.nodes.every((n) => n.cpuPercent > 0 && n.memoryPercent > 0))

    // Pending pod reports 0 CPU and 0 memory
    state = clusterReducer(state, { type: 'SET_REPLICAS', replicas: 4 })
    const pendingSnap = getTopMetrics(state)
    const pendingMetric = pendingSnap.pods.find((p) => p.phase === 'Pending')!
    assert.equal(pendingMetric.cpuMillicores, 0)
    assert.equal(pendingMetric.memoryMi, 0)

    // Scaling ready pods from 3 -> 6 keeps per-pod CPU lower than when only 1 pod carries load
    const oneReadyState = tickN(
      clusterReducer(createInitialClusterState(), { type: 'SET_REPLICAS', replicas: 1 }),
      2,
    )
    const sixReadyState = tickN(
      clusterReducer(createInitialClusterState(), { type: 'SET_REPLICAS', replicas: 6 }),
      2,
    )
    const onePodCpu = getTopMetrics(oneReadyState).pods[0]!.cpuMillicores
    const sixPodAvgCpu =
      getTopMetrics(sixReadyState).pods.reduce((s, p) => s + p.cpuMillicores, 0) / 6
    assert.ok(onePodCpu > sixPodAvgCpu)
  })
})
