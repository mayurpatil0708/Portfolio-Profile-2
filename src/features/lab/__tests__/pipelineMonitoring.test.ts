import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  clusterReducer,
  createInitialClusterState,
  getClusterMetrics,
} from '../kubernetes/simulationEngine.ts'
import {
  ALERT_THRESHOLDS,
  MAX_MONITORING_POINTS,
  computeMetricPoint,
  createInitialMonitoringState,
  evaluateAlerts,
  exportMonitoringCsv,
  exportMonitoringJson,
  monitoringReducer,
} from '../monitoring/monitoringEngine.ts'
import {
  MAX_PIPELINE_HISTORY,
  PIPELINE_FIX_META,
  PIPELINE_SCENARIO_META,
  buildPipelineSharedEvent,
  canDeployPipeline,
  createInitialPipelineState,
  pipelineReducer,
} from '../pipeline/pipelineEngine.ts'
import type { PipelineScenarioId, PipelineState } from '../shared/labTypes.ts'
import type { ClusterState } from '../shared/simulationTypes.ts'

function tickPipelineUntilSettled(state: PipelineState, maxTicks = 60): PipelineState {
  let next = state
  for (let i = 0; i < maxTicks && next.runStatus === 'running'; i += 1) {
    next = pipelineReducer(next, { type: 'TICK_PIPELINE', simTime: i + 1 })
  }
  return next
}

function tickClusterN(state: ClusterState, count: number): ClusterState {
  let next = state
  for (let i = 0; i < count; i += 1) {
    next = clusterReducer(next, { type: 'TICK' })
  }
  return next
}

describe('pipelineEngine', () => {
  it('defines the exact 10 stages with verified vs educational origins', () => {
    const state = createInitialPipelineState()
    assert.equal(state.stages.length, 10)
    assert.deepEqual(
      state.stages.map((s) => [s.name, s.origin]),
      [
        ['01 Source', 'project-verified'],
        ['02 Build', 'educational-stage'],
        ['03 Unit Tests', 'educational-stage'],
        ['04 Quality Checks', 'project-verified'],
        ['05 Dependency Checks', 'project-verified'],
        ['06 Container Build', 'project-verified'],
        ['07 Image Validation', 'project-verified'],
        ['08 Registry', 'project-verified'],
        ['09 Deployment', 'project-verified'],
        ['10 Verification', 'educational-stage'],
      ],
    )
    assert.equal(canDeployPipeline(state), false)
  })

  it('completes a clean success run and unlocks deploy gate', () => {
    let state = createInitialPipelineState()
    state = pipelineReducer(state, { type: 'SET_BRANCH', branch: 'main' })
    state = pipelineReducer(state, { type: 'SET_VERSION', version: 'v2' })
    state = pipelineReducer(state, { type: 'RUN_PIPELINE' })
    assert.equal(state.runStatus, 'running')
    assert.equal(canDeployPipeline(state), false)

    state = tickPipelineUntilSettled(state)
    assert.equal(state.runStatus, 'passed')
    assert.equal(state.stages.every((s) => s.status === 'passed'), true)
    assert.equal(canDeployPipeline(state), true)
    assert.equal(state.history.length, 1)
    assert.equal(state.history[0].status, 'passed')
    assert.equal(state.history[0].deployedToK8s, false)
  })

  it('blocks downstream stages on failure and keeps failing on retry without fix', () => {
    const failureScenarios: Array<Exclude<PipelineScenarioId, 'success' | 'rollback'>> = [
      'unit-test-failure',
      'quality-gate-failure',
      'dependency-policy-failure',
      'container-build-failure',
      'registry-failure',
      'readiness-failure',
    ]

    for (const scenario of failureScenarios) {
      const meta = PIPELINE_SCENARIO_META[scenario]
      assert.ok(meta.failingStageId)
      assert.ok(meta.requiredFixId)

      let state = createInitialPipelineState()
      state = pipelineReducer(state, { type: 'SET_SCENARIO', scenario })
      state = pipelineReducer(state, { type: 'RUN_PIPELINE' })
      state = tickPipelineUntilSettled(state)

      assert.equal(state.runStatus, 'failed', `${scenario} should fail`)
      assert.equal(canDeployPipeline(state), false, `${scenario} must block deploy gate`)

      const failedIdx = state.stages.findIndex((s) => s.id === meta.failingStageId)
      assert.equal(state.stages[failedIdx].status, 'failed')
      assert.equal(state.stages[failedIdx].requiredFix, meta.requiredFixId)
      for (let i = failedIdx + 1; i < state.stages.length; i += 1) {
        assert.equal(
          state.stages[i].status,
          'blocked',
          `${scenario}: downstream stage ${state.stages[i].name} should be blocked`,
        )
      }

      // Retrying WITHOUT applying the required fix MUST fail again
      state = pipelineReducer(state, { type: 'RETRY_FAILED_STAGE' })
      assert.equal(state.stages[failedIdx].status, 'retrying')
      state = tickPipelineUntilSettled(state)
      assert.equal(state.runStatus, 'failed', `${scenario} retry without fix must stay failed`)
      assert.equal(state.stages[failedIdx].status, 'failed')
      assert.equal(canDeployPipeline(state), false)
    }
  })

  it('allows retry to pass after applying the corrective fix', () => {
    let state = createInitialPipelineState()
    state = pipelineReducer(state, { type: 'SET_SCENARIO', scenario: 'quality-gate-failure' })
    state = pipelineReducer(state, { type: 'RUN_PIPELINE' })
    state = tickPipelineUntilSettled(state)
    assert.equal(state.runStatus, 'failed')
    assert.equal(canDeployPipeline(state), false)

    const fixId = PIPELINE_SCENARIO_META['quality-gate-failure'].requiredFixId!
    assert.ok(PIPELINE_FIX_META[fixId])

    state = pipelineReducer(state, { type: 'APPLY_FIX', fixId })
    state = pipelineReducer(state, { type: 'RETRY_FAILED_STAGE' })
    state = tickPipelineUntilSettled(state)

    assert.equal(state.runStatus, 'passed')
    assert.equal(state.stages.every((s) => s.status === 'passed'), true)
    assert.equal(canDeployPipeline(state), true)
    assert.equal(state.history.at(-1)?.status, 'passed')
  })

  it('supports pause, resume, and cancel run cleanly', () => {
    let state = createInitialPipelineState()
    state = pipelineReducer(state, { type: 'RUN_PIPELINE' })
    state = pipelineReducer(state, { type: 'PAUSE_PIPELINE' })
    assert.equal(state.runStatus, 'paused')

    const elapsedBefore = state.totalElapsedSec
    state = pipelineReducer(state, { type: 'TICK_PIPELINE', simTime: 10 })
    assert.equal(state.totalElapsedSec, elapsedBefore)

    state = pipelineReducer(state, { type: 'RESUME_PIPELINE' })
    assert.equal(state.runStatus, 'running')

    state = pipelineReducer(state, { type: 'TICK_PIPELINE', simTime: 11 })
    state = pipelineReducer(state, { type: 'CANCEL_PIPELINE' })
    assert.equal(state.runStatus, 'cancelled')
    assert.equal(canDeployPipeline(state), false)
    assert.equal(state.stages.some((s) => s.status === 'cancelled'), true)
    assert.equal(state.history.at(-1)?.status, 'cancelled')
  })

  it('blocks MARK_DEPLOYED when failed and marks deployedToK8s when passed', () => {
    let failed = createInitialPipelineState()
    failed = pipelineReducer(failed, { type: 'SET_SCENARIO', scenario: 'unit-test-failure' })
    failed = pipelineReducer(failed, { type: 'RUN_PIPELINE' })
    failed = tickPipelineUntilSettled(failed)
    failed = pipelineReducer(failed, { type: 'MARK_DEPLOYED', simTime: 30 })
    assert.equal(failed.deployedFromCurrentRun, false)
    assert.equal(failed.history[0].deployedToK8s, false)

    let passed = createInitialPipelineState()
    passed = pipelineReducer(passed, { type: 'RUN_PIPELINE' })
    passed = tickPipelineUntilSettled(passed)
    passed = pipelineReducer(passed, { type: 'MARK_DEPLOYED', simTime: 35 })
    assert.equal(passed.deployedFromCurrentRun, true)
    assert.equal(passed.history[0].deployedToK8s, true)
  })

  it('supports rollback scenario skipping rebuild stages and unlocking handoff', () => {
    let state = createInitialPipelineState()
    state = pipelineReducer(state, { type: 'SET_SCENARIO', scenario: 'rollback' })
    state = pipelineReducer(state, { type: 'RUN_PIPELINE' })
    state = tickPipelineUntilSettled(state)

    assert.equal(state.runStatus, 'passed')
    assert.equal(canDeployPipeline(state), true)
    assert.equal(
      state.stages.filter((s) => s.status === 'skipped').length,
      6,
      'build through image-validation should be skipped during rollback',
    )
    assert.equal(state.stages.find((s) => s.id === 'deployment')?.status, 'passed')
    assert.equal(state.stages.find((s) => s.id === 'verification')?.status, 'passed')
  })

  it('bounds run history to 20 records and builds SharedLabEvent objects', () => {
    let state = createInitialPipelineState()
    for (let i = 0; i < MAX_PIPELINE_HISTORY + 5; i += 1) {
      state = pipelineReducer(state, { type: 'RUN_PIPELINE' })
      state = tickPipelineUntilSettled(state)
    }
    assert.equal(state.history.length, MAX_PIPELINE_HISTORY)

    const evt = buildPipelineSharedEvent(state, 'PIPELINE_STAGE_COMPLETED', 42, 'Pipeline passed')
    assert.equal(evt.source, 'pipeline')
    assert.equal(evt.type, 'PIPELINE_STAGE_COMPLETED')
    assert.equal(evt.simTime, 42)
    assert.equal(evt.correlationId, state.currentRunId)
    assert.equal(evt.payload?.imageTag, state.imageTag)
  })
})

describe('monitoringEngine', () => {
  it('computes deterministic telemetry with zero random jitter', () => {
    const cluster = createInitialClusterState()
    const metrics = getClusterMetrics(cluster)
    const a = computeMetricPoint(cluster, metrics, 'normal', 10)
    const b = computeMetricPoint(cluster, metrics, 'normal', 10)
    assert.deepEqual(a, b)
  })

  it('raises CPU, RPS, and latency during traffic spike and lowers per-pod CPU when scaled', () => {
    const cluster3 = createInitialClusterState()
    const metrics3 = getClusterMetrics(cluster3)
    const normal = computeMetricPoint(cluster3, metrics3, 'normal', 5)
    const spike3 = computeMetricPoint(cluster3, metrics3, 'traffic-spike', 5)

    assert.ok(spike3.rps > normal.rps * 2.5, 'traffic spike should dramatically raise RPS')
    assert.ok(spike3.cpuPct > normal.cpuPct + 30, 'traffic spike should raise CPU')
    assert.ok(spike3.latencyMs > normal.latencyMs + 100, 'traffic spike should raise latency')

    let cluster6 = clusterReducer(cluster3, { type: 'SET_REPLICAS', replicas: 6 })
    cluster6 = tickClusterN(cluster6, 2)
    const metrics6 = getClusterMetrics(cluster6)
    assert.equal(metrics6.ready, 6)

    const spike6 = computeMetricPoint(cluster6, metrics6, 'traffic-spike', 5)
    assert.ok(
      spike6.cpuPct < spike3.cpuPct - 20,
      `scaling 3 -> 6 ready replicas should lower per-pod CPU (${spike3.cpuPct} -> ${spike6.cpuPct})`,
    )
  })

  it('triggers alerts, keeps acknowledged alerts firing, and auto-resolves only on recovery', () => {
    const cluster3 = createInitialClusterState()
    const metrics3 = getClusterMetrics(cluster3)

    let state = createInitialMonitoringState()
    state = monitoringReducer(state, { type: 'SET_SCENARIO', scenario: 'traffic-spike' })
    state = monitoringReducer(state, {
      type: 'TICK_MONITORING',
      clusterState: cluster3,
      metrics: metrics3,
      simTime: 1,
    })

    const cpuAlert = state.alerts.find((a) => a.condition === 'high-cpu')
    assert.ok(cpuAlert, 'high-cpu alert must trigger under traffic spike on 3 pods')
    assert.ok(state.points[0].cpuPct >= ALERT_THRESHOLDS.cpuWarningPct)
    assert.equal(cpuAlert.acknowledged, false)
    assert.equal(cpuAlert.resolved, false)

    // Acknowledge must NOT resolve!
    state = monitoringReducer(state, { type: 'ACKNOWLEDGE_ALERT', alertId: cpuAlert.id })
    const afterAck = state.alerts.find((a) => a.id === cpuAlert.id)!
    assert.equal(afterAck.acknowledged, true)
    assert.equal(afterAck.resolved, false)

    // While condition persists, next tick must keep it unresolved and acknowledged
    state = monitoringReducer(state, {
      type: 'TICK_MONITORING',
      clusterState: cluster3,
      metrics: metrics3,
      simTime: 2,
    })
    const stillFiring = state.alerts.find((a) => a.id === cpuAlert.id)!
    assert.equal(stillFiring.acknowledged, true)
    assert.equal(stillFiring.resolved, false)

    // Scale cluster up to 6 ready replicas -> CPU drops -> alerts auto-resolve
    let cluster6 = clusterReducer(cluster3, { type: 'SET_REPLICAS', replicas: 6 })
    cluster6 = tickClusterN(cluster6, 2)
    const metrics6 = getClusterMetrics(cluster6)

    state = monitoringReducer(state, {
      type: 'TICK_MONITORING',
      clusterState: cluster6,
      metrics: metrics6,
      simTime: 3,
    })
    const recovered = state.alerts.find((a) => a.id === cpuAlert.id)!
    assert.equal(recovered.acknowledged, true, 'acknowledged flag should remain preserved')
    assert.equal(recovered.resolved, true, 'alert should auto-resolve once CPU recovers')
    assert.equal(recovered.resolvedAtTick, 3)
  })

  it('handles zero ready replicas and zero desired replicas without NaN', () => {
    let zeroDesired = clusterReducer(createInitialClusterState(), { type: 'SET_REPLICAS', replicas: 0 })
    zeroDesired = tickClusterN(zeroDesired, 2)
    const zeroPoint = computeMetricPoint(zeroDesired, getClusterMetrics(zeroDesired), 'normal', 4)
    assert.equal(Number.isFinite(zeroPoint.cpuPct), true)
    assert.equal(zeroPoint.errorRatePct, 0)

    const stalledBase = createInitialClusterState()
    const stalledMetrics = { ...getClusterMetrics(stalledBase), ready: 0, desired: 3, unavailable: 3 }
    const outagePoint = computeMetricPoint(stalledBase, stalledMetrics, 'normal', 5)
    assert.equal(outagePoint.errorRatePct, 100)
    const alerts = evaluateAlerts(outagePoint, stalledBase, [])
    assert.equal(alerts.find((a) => a.condition === 'unavailable-replicas')?.severity, 'critical')
  })

  it('bounds point history to MAX_MONITORING_POINTS (120) and exports non-empty JSON/CSV', () => {
    const cluster = createInitialClusterState()
    const metrics = getClusterMetrics(cluster)
    let state = createInitialMonitoringState()

    for (let t = 1; t <= MAX_MONITORING_POINTS + 30; t += 1) {
      state = monitoringReducer(state, {
        type: 'TICK_MONITORING',
        clusterState: cluster,
        metrics,
        simTime: t,
        marker: t === 140 ? 'Deploy v2' : undefined,
      })
    }

    assert.equal(state.points.length, MAX_MONITORING_POINTS)
    assert.equal(state.points[0].simTime, 31)
    assert.equal(state.points.at(-1)?.simTime, 150)

    const jsonStr = exportMonitoringJson(state)
    assert.ok(jsonStr.length > 0)
    const parsed = JSON.parse(jsonStr) as { simulated: boolean; sampleCount: number; points: unknown[] }
    assert.equal(parsed.simulated, true)
    assert.equal(parsed.sampleCount, MAX_MONITORING_POINTS)
    assert.equal(parsed.points.length, MAX_MONITORING_POINTS)

    const csvStr = exportMonitoringCsv(state)
    assert.ok(csvStr.length > 0)
    const csvLines = csvStr.trim().split('\n')
    assert.equal(csvLines.length, MAX_MONITORING_POINTS + 1)
    assert.ok(csvLines[0].startsWith('simTime,cpuPct,memoryPct,rps'))
    assert.ok(csvStr.includes('Deploy v2'))
  })
})
