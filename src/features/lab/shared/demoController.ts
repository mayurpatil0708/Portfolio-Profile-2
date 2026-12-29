import type { LabToolId, LabView } from '../../../types/portfolio.ts'
import {
  clusterReducer,
  createInitialClusterState,
  getClusterMetrics,
} from '../kubernetes/simulationEngine.ts'
import {
  computeMetricPoint,
  createInitialMonitoringState,
  evaluateAlerts,
  monitoringReducer,
} from '../monitoring/monitoringEngine.ts'
import {
  createInitialPipelineState,
  pipelineReducer,
} from '../pipeline/pipelineEngine.ts'
import {
  FROM_COMMIT_TO_RECOVERY_STEPS,
  type JourneyStepDef,
  type LabEventType,
  type MonitoringScenarioId,
  type MonitoringState,
  type PipelineState,
  type SharedLabEvent,
} from './labTypes.ts'
import type { ClusterMetrics, ClusterState } from './simulationTypes.ts'

export type DemoPlaybackStatus =
  | 'idle'
  | 'ready'
  | 'playing'
  | 'paused'
  | 'completed'
  | 'timeout'

export interface DemoClock {
  nowMs: () => number
  schedule: (cb: () => void, ms: number) => number
  clear: (id: number) => void
}

export interface DemoTerminalFeedEntry {
  id: string
  command: string
}

export interface DemoState {
  active: boolean
  status: DemoPlaybackStatus
  currentSceneIndex: number
  elapsedSimSec: number
  errorReason?: string
}

export const DEMO_TOTAL_DURATION_SEC = 90
export const DEMO_MAX_SCENE_WAIT_MS = 12_000
export const DEFAULT_DEMO_STATE: DemoState = {
  active: false,
  status: 'idle',
  currentSceneIndex: 0,
  elapsedSimSec: 0,
}

export function createBrowserDemoClock(): DemoClock {
  const scheduleFn =
    typeof window !== 'undefined' ? window.setTimeout.bind(window) : globalThis.setTimeout
  const clearFn =
    typeof window !== 'undefined' ? window.clearTimeout.bind(window) : globalThis.clearTimeout
  return {
    nowMs: () => Date.now(),
    schedule: (cb, ms) => Number(scheduleFn(cb, ms)),
    clear: (id) => clearFn(id),
  }
}

export interface ManualDemoClock extends DemoClock {
  advanceByMs: (ms: number) => void
  pendingCount: () => number
}

export function createManualDemoClock(initialMs = 0): ManualDemoClock {
  let currentMs = initialMs
  let nextId = 1
  const timers = new Map<number, { runAtMs: number; cb: () => void }>()

  return {
    nowMs: () => currentMs,
    schedule: (cb, ms) => {
      const id = nextId++
      timers.set(id, { runAtMs: currentMs + Math.max(0, ms), cb })
      return id
    },
    clear: (id) => {
      timers.delete(id)
    },
    advanceByMs: (ms) => {
      const targetMs = currentMs + Math.max(0, ms)
      while (true) {
        let nextTimer: [number, { runAtMs: number; cb: () => void }] | null = null
        for (const entry of timers.entries()) {
          if (entry[1].runAtMs <= targetMs) {
            if (
              nextTimer === null ||
              entry[1].runAtMs < nextTimer[1].runAtMs ||
              (entry[1].runAtMs === nextTimer[1].runAtMs && entry[0] < nextTimer[0])
            ) {
              nextTimer = entry
            }
          }
        }
        if (!nextTimer) break
        const [id, item] = nextTimer
        timers.delete(id)
        currentMs = item.runAtMs
        item.cb()
      }
      currentMs = targetMs
    },
    pendingCount: () => timers.size,
  }
}

export function formatDemoTime(sec: number): string {
  const clamped = Math.max(0, Math.min(DEMO_TOTAL_DURATION_SEC, Math.floor(sec)))
  const mins = Math.floor(clamped / 60)
  const rem = clamped % 60
  return `${mins}:${String(rem).padStart(2, '0')}`
}

export function getDemoSceneDef(sceneIndex: number): JourneyStepDef {
  const clamped = Math.max(0, Math.min(FROM_COMMIT_TO_RECOVERY_STEPS.length - 1, sceneIndex))
  return FROM_COMMIT_TO_RECOVERY_STEPS[clamped]!
}

export function getDemoSceneTool(sceneIndex: number): LabView {
  // Scene 4 (deploy) executes deployPipelineToCluster and transitions to kubernetes;
  // Scene 8 (summary) keeps the current terminal/summary context or home without blanking.
  if (sceneIndex === 4) return 'kubernetes'
  if (sceneIndex === 8) return 'terminal'
  return getDemoSceneDef(sceneIndex).tool
}

export interface DemoEvalContext {
  pipeline: PipelineState
  cluster: ClusterState
  metrics: ClusterMetrics
  monitoring: MonitoringState
}

export function evaluateDemoScenePredicate(
  sceneIndex: number,
  ctx: DemoEvalContext,
): boolean {
  const { pipeline, cluster, metrics, monitoring } = ctx
  switch (sceneIndex) {
    case 0: // 0-7s Commit
      return (
        pipeline.branch === 'release/v2' &&
        pipeline.releaseVersion === 'v2' &&
        pipeline.scenario === 'quality-gate-failure'
      )

    case 1: {
      // 7-17s Checks
      const sourcePassed = pipeline.stages.find((s) => s.id === 'source')?.status === 'passed'
      const buildPassed = pipeline.stages.find((s) => s.id === 'build')?.status === 'passed'
      const unitPassed = pipeline.stages.find((s) => s.id === 'unit-tests')?.status === 'passed'
      return sourcePassed && buildPassed && unitPassed
    }

    case 2: {
      // 17-27s Failure
      const qualityStage = pipeline.stages.find((s) => s.id === 'quality-checks')
      return (
        pipeline.runStatus === 'failed' &&
        qualityStage?.status === 'failed' &&
        pipeline.stages.slice(4).every((s) => s.status === 'blocked')
      )
    }

    case 3: // 27-38s Fix
      return (
        pipeline.appliedFixes.includes('fix-quality-gate') &&
        pipeline.runStatus === 'passed'
      )

    case 4: // 38-49s Deploy
      return (
        pipeline.deployedFromCurrentRun === true &&
        (cluster.targetVersion === 'v2' || cluster.activeVersion === 'v2')
      )

    case 5: // 49-60s Rollout
      return (
        cluster.activeVersion === 'v2' &&
        metrics.desired > 0 &&
        metrics.ready === metrics.desired &&
        metrics.pending === 0
      )

    case 6: // 60-70s Alert
      return monitoring.alerts.some((a) => !a.resolved)

    case 7: // 70-82s Diagnose & recover
      return (
        metrics.desired > 0 &&
        metrics.ready === metrics.desired &&
        metrics.unavailable === 0 &&
        cluster.rolloutStatus !== 'stalled' &&
        monitoring.alerts.length > 0 &&
        monitoring.alerts.every((a) => a.resolved)
      )

    case 8: // 82-90s Summary
      return (
        pipeline.runStatus === 'passed' &&
        cluster.activeVersion === 'v2' &&
        metrics.ready === metrics.desired &&
        monitoring.alerts.every((a) => a.resolved)
      )

    default:
      return false
  }
}

export function seedDemoMonitoringPoints(
  cluster: ClusterState,
  scenario: MonitoringScenarioId,
): MonitoringState {
  const base = createInitialMonitoringState()
  const metrics = getClusterMetrics(cluster)
  const points = []
  let alerts = base.alerts
  for (let i = 5; i >= 0; i -= 1) {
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

export function buildDemoStateAtScene(sceneIndex: number): {
  cluster: ClusterState
  pipeline: PipelineState
  monitoring: MonitoringState
  sharedEvents: SharedLabEvent[]
  terminalCommands: string[]
  targetView: LabView
} {
  let cluster = createInitialClusterState()
  let pipeline = createInitialPipelineState()
  let monitoring = seedDemoMonitoringPoints(cluster, 'normal')
  const sharedEvents: SharedLabEvent[] = []
  const terminalCommands: string[] = []
  let evtSeq = 1
  const addEvt = (
    source: LabToolId,
    type: LabEventType,
    resource: string,
    description: string,
    simTime = cluster.tick,
  ) => {
    sharedEvents.push({
      id: `demo-evt-${evtSeq++}`,
      simTime,
      source,
      type,
      resource,
      description,
    })
  }

  // Scene 0: Commit
  pipeline = pipelineReducer(pipeline, { type: 'SET_BRANCH', branch: 'release/v2' })
  pipeline = pipelineReducer(pipeline, { type: 'SET_VERSION', version: 'v2' })
  pipeline = pipelineReducer(pipeline, {
    type: 'SET_SCENARIO',
    scenario: 'quality-gate-failure',
  })

  if (sceneIndex >= 1) {
    // Scene 1: Checks (01-03 pass)
    pipeline = pipelineReducer(pipeline, { type: 'RUN_PIPELINE' })
    addEvt(
      'pipeline',
      'PIPELINE_STARTED',
      `${pipeline.pipelineName}@${pipeline.branch}`,
      `Started ${pipeline.scenario} pipeline run for ${pipeline.releaseVersion}`,
    )
    for (let i = 0; i < 5 && pipeline.runStatus === 'running'; i += 1) {
      pipeline = pipelineReducer(pipeline, {
        type: 'TICK_PIPELINE',
        simTime: cluster.tick + i,
      })
    }
  }

  if (sceneIndex >= 2) {
    // Scene 2: Failure (SonarQube stage 04 fails, 05-10 blocked)
    for (let i = 0; i < 10 && pipeline.runStatus === 'running'; i += 1) {
      pipeline = pipelineReducer(pipeline, {
        type: 'TICK_PIPELINE',
        simTime: cluster.tick + 5 + i,
      })
    }
    if (pipeline.runStatus === 'failed') {
      addEvt(
        'pipeline',
        'PIPELINE_FAILED',
        `${pipeline.pipelineName}/quality-checks`,
        'SonarQube Quality Gate (/sonarqube-webhook/) blocked pipeline at stage 04',
      )
    }
  }

  if (sceneIndex >= 3) {
    // Scene 3: Fix & pass
    pipeline = pipelineReducer(pipeline, {
      type: 'APPLY_FIX',
      fixId: 'fix-quality-gate',
    })
    pipeline = pipelineReducer(pipeline, { type: 'RETRY_FAILED_STAGE' })
    addEvt(
      'pipeline',
      'PIPELINE_RETRIED',
      pipeline.pipelineName,
      'Applied fix-quality-gate and retried stage 04',
    )
    for (let i = 0; i < 40 && pipeline.runStatus === 'running'; i += 1) {
      pipeline = pipelineReducer(pipeline, {
        type: 'TICK_PIPELINE',
        simTime: cluster.tick + 10 + i,
      })
    }
    if (pipeline.runStatus === 'passed') {
      addEvt(
        'pipeline',
        'PIPELINE_STAGE_COMPLETED',
        pipeline.pipelineName,
        `Pipeline passed for ${pipeline.releaseVersion} (${pipeline.imageTag})`,
      )
    }
  }

  if (sceneIndex >= 4) {
    // Scene 4: Deploy to K8s
    pipeline = pipelineReducer(pipeline, {
      type: 'MARK_DEPLOYED',
      simTime: cluster.tick,
    })
    cluster = clusterReducer(cluster, {
      type: 'START_ROLLOUT',
      version: 'v2',
      maxSurge: cluster.maxSurge,
      maxUnavailable: cluster.maxUnavailable,
      failReadiness: false,
    })
    monitoring = monitoringReducer(monitoring, {
      type: 'TICK_MONITORING',
      clusterState: cluster,
      metrics: getClusterMetrics(cluster),
      simTime: cluster.tick,
      marker: 'deploy:v2',
    })
    addEvt(
      'pipeline',
      'DEPLOYMENT_REQUESTED',
      'web-app:v2',
      `Promoted ${pipeline.imageTag} from CI/CD Pipeline to mayur-lab / demo`,
    )
  }

  if (sceneIndex >= 5) {
    // Scene 5: Rollout completes
    for (let i = 0; i < 24 && cluster.rolloutStatus !== 'complete'; i += 1) {
      cluster = clusterReducer(cluster, { type: 'TICK' })
    }
    monitoring = monitoringReducer(monitoring, {
      type: 'TICK_MONITORING',
      clusterState: cluster,
      metrics: getClusterMetrics(cluster),
      simTime: cluster.tick,
    })
    addEvt(
      'kubernetes',
      'DEPLOYMENT_COMPLETED',
      'web-app:v2',
      `Deployment web-app rollout to ${cluster.activeVersion} completed`,
    )
  }

  let unhealthyPodName = cluster.pods[0]?.name ?? 'web-app'
  if (sceneIndex >= 6) {
    // Scene 6: Alert (readiness-failure)
    monitoring = monitoringReducer(monitoring, {
      type: 'SET_SCENARIO',
      scenario: 'readiness-failure',
    })
    const target =
      cluster.pods.find((p) => p.phase === 'Running' && p.ready) ?? cluster.pods[0]
    if (target) {
      unhealthyPodName = target.name
      cluster = clusterReducer(cluster, {
        type: 'FAIL_POD_READINESS',
        podIdOrName: target.id,
        failed: true,
      })
      addEvt(
        'kubernetes',
        'READINESS_FAILED',
        target.name,
        `Readiness probe failed on ${target.name}`,
        cluster.tick + 1,
      )
    }
    for (let i = 1; i <= 2; i += 1) {
      monitoring = monitoringReducer(monitoring, {
        type: 'TICK_MONITORING',
        clusterState: cluster,
        metrics: getClusterMetrics(cluster),
        simTime: cluster.tick + i,
      })
    }
    addEvt(
      'monitoring',
      'METRIC_THRESHOLD_EXCEEDED',
      'service/web-service',
      'Readiness failure triggered active unavailability and error-rate alerts',
      cluster.tick + 1,
    )
  }

  if (sceneIndex >= 7) {
    // Scene 7: Diagnose via kubectl & recover
    terminalCommands.push(
      'kubectl get pods',
      `kubectl logs ${unhealthyPodName}`,
      'kubectl top pods',
    )
    for (const pod of cluster.pods) {
      if (pod.readinessFailed || pod.phase === 'Unavailable') {
        cluster = clusterReducer(cluster, {
          type: 'FAIL_POD_READINESS',
          podIdOrName: pod.id,
          failed: false,
        })
      }
    }
    if (cluster.rolloutStatus === 'stalled') {
      cluster = clusterReducer(cluster, { type: 'RECOVER_STALLED_ROLLOUT' })
    }
    monitoring = monitoringReducer(monitoring, {
      type: 'SET_SCENARIO',
      scenario: 'normal',
    })
    cluster = clusterReducer(cluster, { type: 'TICK' })
    const resolveTick = cluster.tick + 3
    monitoring = monitoringReducer(monitoring, {
      type: 'TICK_MONITORING',
      clusterState: cluster,
      metrics: getClusterMetrics(cluster),
      simTime: resolveTick,
      marker: 'recovered',
    })
    addEvt(
      'kubernetes',
      'POD_READY',
      'deployment/web-app',
      'Recovered pod readiness probes; all endpoints Ready',
      resolveTick,
    )
    addEvt(
      'monitoring',
      'ALERT_RESOLVED',
      'service/web-service',
      'All Monitoring alerts auto-resolved after recovery',
      resolveTick,
    )
  }

  return {
    cluster,
    pipeline,
    monitoring,
    sharedEvents,
    terminalCommands,
    targetView: getDemoSceneTool(sceneIndex),
  }
}

export interface DemoRunnerCallbacks {
  getEvalContext: () => DemoEvalContext
  onDispatchScene: (sceneIndex: number) => void
  onTickSceneEngine: (sceneIndex: number, elapsedSimSec: number) => void
  onStateChange: (state: DemoState) => void
  onComplete: () => void
  maxSceneWaitMs?: number
}

export interface DemoRunner {
  getState: () => DemoState
  prepare: (autoStart: boolean, reducedMotion?: boolean) => void
  start: (reducedMotion?: boolean) => void
  pause: () => void
  resume: (reducedMotion?: boolean) => void
  seek: (sceneIndex: number, resumeAfterSeek?: boolean, reducedMotion?: boolean) => void
  retryScene: (reducedMotion?: boolean) => void
  exit: () => void
  dispose: () => void
}

export function createDemoRunner(
  clock: DemoClock,
  callbacks: DemoRunnerCallbacks,
): DemoRunner {
  const maxWaitMs = callbacks.maxSceneWaitMs ?? DEMO_MAX_SCENE_WAIT_MS
  let state: DemoState = { ...DEFAULT_DEMO_STATE }
  let runToken = 0
  let tickTimerId: number | null = null
  let sceneDispatched = false
  let sceneEnteredMs = 0

  const clearPendingTick = () => {
    if (tickTimerId !== null) {
      clock.clear(tickTimerId)
      tickTimerId = null
    }
  }

  const emitState = (next: DemoState) => {
    state = next
    callbacks.onStateChange(state)
  }

  const scheduleNextSecond = (expectedToken: number) => {
    clearPendingTick()
    tickTimerId = clock.schedule(() => {
      if (expectedToken !== runToken || state.status !== 'playing') return

      const sceneDef = getDemoSceneDef(state.currentSceneIndex)
      const [, endSec] = sceneDef.demoWindowSec

      if (!sceneDispatched) {
        sceneDispatched = true
        sceneEnteredMs = clock.nowMs()
        callbacks.onDispatchScene(state.currentSceneIndex)
      }

      const nextElapsed = state.elapsedSimSec + 1
      callbacks.onTickSceneEngine(state.currentSceneIndex, nextElapsed)

      const verified = evaluateDemoScenePredicate(
        state.currentSceneIndex,
        callbacks.getEvalContext(),
      )

      if (!verified && clock.nowMs() - sceneEnteredMs >= maxWaitMs) {
        clearPendingTick()
        emitState({
          ...state,
          status: 'timeout',
          errorReason: `Timed out waiting for Scene ${state.currentSceneIndex + 1} (${sceneDef.scene}) verification.`,
        })
        return
      }

      // Advance to next scene ONLY once predicate is verified AND window endSec is reached
      if (verified && nextElapsed >= endSec) {
        if (state.currentSceneIndex >= FROM_COMMIT_TO_RECOVERY_STEPS.length - 1) {
          clearPendingTick()
          emitState({
            ...state,
            status: 'completed',
            elapsedSimSec: DEMO_TOTAL_DURATION_SEC,
            errorReason: undefined,
          })
          callbacks.onComplete()
          return
        }

        const nextScene = state.currentSceneIndex + 1
        sceneDispatched = true
        sceneEnteredMs = clock.nowMs()
        emitState({
          ...state,
          currentSceneIndex: nextScene,
          elapsedSimSec: nextElapsed,
          errorReason: undefined,
        })
        callbacks.onDispatchScene(nextScene)
        scheduleNextSecond(expectedToken)
        return
      }

      emitState({
        ...state,
        elapsedSimSec: Math.min(DEMO_TOTAL_DURATION_SEC, nextElapsed),
        errorReason: undefined,
      })
      scheduleNextSecond(expectedToken)
    }, 1000)
  }

  const startLoop = (reducedMotion = false) => {
    runToken += 1
    const token = runToken
    clearPendingTick()
    if (!sceneDispatched) {
      sceneDispatched = true
      sceneEnteredMs = clock.nowMs()
      callbacks.onDispatchScene(state.currentSceneIndex)
    }
    if (reducedMotion) {
      emitState({
        ...state,
        active: true,
        status: 'paused',
        errorReason: undefined,
      })
      return
    }
    emitState({
      ...state,
      active: true,
      status: 'playing',
      errorReason: undefined,
    })
    scheduleNextSecond(token)
  }

  return {
    getState: () => state,
    prepare: (autoStart, reducedMotion = false) => {
      runToken += 1
      clearPendingTick()
      sceneDispatched = false
      sceneEnteredMs = clock.nowMs()
      emitState({
        active: true,
        status: 'ready',
        currentSceneIndex: 0,
        elapsedSimSec: 0,
        errorReason: undefined,
      })
      if (autoStart) {
        startLoop(reducedMotion)
      }
    },
    start: (reducedMotion = false) => {
      if (!state.active) {
        emitState({
          active: true,
          status: 'ready',
          currentSceneIndex: 0,
          elapsedSimSec: 0,
          errorReason: undefined,
        })
      }
      startLoop(reducedMotion)
    },
    pause: () => {
      runToken += 1
      clearPendingTick()
      if (state.status === 'playing') {
        emitState({ ...state, status: 'paused' })
      }
    },
    resume: (reducedMotion = false) => {
      if (state.status === 'ready' || state.status === 'paused' || state.status === 'timeout') {
        sceneEnteredMs = clock.nowMs()
        startLoop(reducedMotion)
      }
    },
    seek: (sceneIndex, resumeAfterSeek = false, reducedMotion = false) => {
      const clamped = Math.max(0, Math.min(FROM_COMMIT_TO_RECOVERY_STEPS.length - 1, sceneIndex))
      const sceneDef = getDemoSceneDef(clamped)
      runToken += 1
      clearPendingTick()
      sceneDispatched = true
      sceneEnteredMs = clock.nowMs()
      emitState({
        active: true,
        status: resumeAfterSeek && !reducedMotion ? 'playing' : 'paused',
        currentSceneIndex: clamped,
        elapsedSimSec: sceneDef.demoWindowSec[0],
        errorReason: undefined,
      })
      if (resumeAfterSeek && !reducedMotion) {
        scheduleNextSecond(runToken)
      }
    },
    retryScene: (reducedMotion = false) => {
      sceneDispatched = false
      sceneEnteredMs = clock.nowMs()
      startLoop(reducedMotion)
    },
    exit: () => {
      runToken += 1
      clearPendingTick()
      sceneDispatched = false
      emitState({ ...DEFAULT_DEMO_STATE })
    },
    dispose: () => {
      runToken += 1
      clearPendingTick()
    },
  }
}
