import {
  FROM_COMMIT_TO_RECOVERY_STEPS,
  type JourneyStepDef,
  type JourneyStepId,
  type JourneyStepStatus,
  type MonitoringState,
  type PipelineState,
  type SharedLabEvent,
} from './labTypes.ts'
import type { ClusterMetrics, ClusterState, PodVersion, TimelineEvent } from './simulationTypes.ts'
import { buildTimelineFromSources, computeIncidentTtrSec } from './timelineEngine.ts'

export interface JourneyEvalContext {
  pipeline: PipelineState
  cluster: ClusterState
  metrics: ClusterMetrics
  monitoring: MonitoringState
  sharedEvents: readonly SharedLabEvent[]
  stepStatuses?: Readonly<Record<string, JourneyStepStatus>>
  priorStatus?: JourneyStepStatus
  isRevisiting?: boolean
  isAdvancingPast?: boolean
}

export interface JourneyStepEvaluation {
  completed: boolean
  status: JourneyStepStatus
  reason: string
}

export interface JourneySummary {
  completedSteps: number
  totalActionableSteps: number
  isPartial: boolean
  nextIncompleteStep: number | null
  nextIncompleteStepId: JourneyStepId | null
  nextIncompleteStepTitle: string | null
  stagesPassed: number
  totalStages: number
  failedGateName: string | null
  fixedGateName: string | null
  deployedImageTag: string
  deployedVersion: PodVersion
  readyReplicas: number
  desiredReplicas: number
  alertsTriggered: number
  alertsResolved: number
  simulatedTtrSec: number | null
  stepStatuses: Record<string, JourneyStepStatus>
}

function resolveStepDef(stepId: JourneyStepId | number): JourneyStepDef | undefined {
  if (typeof stepId === 'number') {
    return FROM_COMMIT_TO_RECOVERY_STEPS.find((s) => s.step === stepId)
  }
  return FROM_COMMIT_TO_RECOVERY_STEPS.find((s) => s.id === stepId)
}

function checkStepPredicate(
  id: JourneyStepId,
  ctx: JourneyEvalContext,
): { passed: boolean; passReason: string; pendingReason: string } {
  const { pipeline, cluster, metrics, monitoring, sharedEvents } = ctx
  const qualityStage = pipeline.stages.find((s) => s.id === 'quality-checks')

  switch (id) {
    case 'commit': {
      const ok =
        pipeline.branch === 'release/v2' &&
        pipeline.releaseVersion === 'v2' &&
        pipeline.scenario === 'quality-gate-failure'
      return {
        passed: ok,
        passReason: 'Armed release/v2 with release v2 and Quality Gate Failure scenario.',
        pendingReason: 'Select branch release/v2, version v2, and Quality Gate Failure.',
      }
    }

    case 'checks': {
      const sourceOk = pipeline.stages.find((s) => s.id === 'source')?.status === 'passed'
      const buildOk = pipeline.stages.find((s) => s.id === 'build')?.status === 'passed'
      const unitOk = pipeline.stages.find((s) => s.id === 'unit-tests')?.status === 'passed'
      const reachedQuality =
        qualityStage !== undefined &&
        qualityStage.status !== 'idle' &&
        qualityStage.status !== 'waiting'
      const ok = sourceOk && buildOk && unitOk && reachedQuality
      return {
        passed: ok,
        passReason: 'Stages 01 Source, 02 Build, and 03 Unit Tests passed into Quality Checks.',
        pendingReason: 'Run the pipeline so stages 01–03 pass and reach Quality Checks.',
      }
    }

    case 'failure': {
      const failedNow =
        pipeline.runStatus === 'failed' && qualityStage?.status === 'failed'
      const failedInHistory = pipeline.history.some(
        (h) => h.failedStageId === 'quality-checks',
      )
      const failedAndFixed =
        pipeline.scenario === 'quality-gate-failure' &&
        pipeline.appliedFixes.includes('fix-quality-gate') &&
        pipeline.runStatus === 'passed'
      const failedEvent = sharedEvents.some((ev) => ev.type === 'PIPELINE_FAILED')
      const ok = failedNow || failedInHistory || failedAndFixed || failedEvent
      return {
        passed: ok,
        passReason: 'SonarQube Quality Gate blocked release at stage 04 (stages 05–10 halted).',
        pendingReason: 'Allow stage 04 Quality Checks to fail and block downstream stages.',
      }
    }

    case 'fix': {
      const ok =
        pipeline.appliedFixes.includes('fix-quality-gate') &&
        pipeline.runStatus === 'passed'
      return {
        passed: ok,
        passReason: 'Applied fix-quality-gate, retried stage 04, and passed all 10 stages.',
        pendingReason: 'Apply fix-quality-gate and retry stage 04 until the pipeline passes.',
      }
    }

    case 'deploy': {
      const ok =
        pipeline.deployedFromCurrentRun === true ||
        sharedEvents.some((ev) => ev.type === 'DEPLOYMENT_REQUESTED') ||
        (pipeline.runStatus === 'passed' &&
          cluster.revision > 1 &&
          (cluster.targetVersion === 'v2' || cluster.activeVersion === 'v2'))
      return {
        passed: ok,
        passReason: `Promoted ${pipeline.imageTag} to mayur-lab / demo.`,
        pendingReason: 'Deploy the passing pipeline artifact to Kubernetes Playground.',
      }
    }

    case 'rollout': {
      const ok =
        cluster.activeVersion === 'v2' &&
        metrics.desired > 0 &&
        metrics.ready === metrics.desired &&
        metrics.pending === 0
      return {
        passed: ok,
        passReason: `Deployment web-app active on v2 (${metrics.ready}/${metrics.desired} Ready).`,
        pendingReason: 'Wait for v2 rollout to reach all Ready replicas with 0 Pending.',
      }
    }

    case 'alert': {
      const hasAlert = monitoring.alerts.length > 0
      const hasAlertEvent = sharedEvents.some(
        (ev) =>
          ev.type === 'READINESS_FAILED' ||
          ev.type === 'METRIC_THRESHOLD_EXCEEDED' ||
          ev.type === 'ALERT_RESOLVED',
      )
      const ok = hasAlert || hasAlertEvent
      return {
        passed: ok,
        passReason: 'Monitoring surfaced incident alert(s) for the degraded service.',
        pendingReason: 'Trigger readiness-failure (or traffic-spike) so Monitoring raises an alert.',
      }
    }

    case 'recover': {
      const sawIncident =
        monitoring.alerts.length > 0 ||
        sharedEvents.some(
          (ev) =>
            ev.type === 'READINESS_FAILED' ||
            ev.type === 'DEPLOYMENT_STALLED' ||
            ev.type === 'DEPLOYMENT_ROLLED_BACK' ||
            ev.type === 'ALERT_RESOLVED' ||
            ev.type === 'POD_TERMINATED',
        ) ||
        cluster.events.some(
          (ev) =>
            ev.reason === 'Unhealthy' ||
            ev.reason === 'ReadinessRecovered' ||
            ev.reason === 'ProgressDeadlineExceeded' ||
            ev.reason === 'RollbackTriggered',
        )
      const clusterHealthy =
        metrics.desired > 0 &&
        metrics.ready === metrics.desired &&
        metrics.unavailable === 0 &&
        cluster.rolloutStatus !== 'stalled'
      const alertsResolved = monitoring.alerts.every((a) => a.resolved)
      const ok = sawIncident && clusterHealthy && alertsResolved
      return {
        passed: ok,
        passReason: 'Cluster pods restored to Ready and all Monitoring alerts resolved.',
        pendingReason: 'Recover pod readiness/rollout until ready === desired and alerts resolve.',
      }
    }

    case 'summary': {
      const actionable = FROM_COMMIT_TO_RECOVERY_STEPS.slice(0, 8)
      const allDone = ctx.stepStatuses
        ? actionable.every((s) => ctx.stepStatuses?.[s.id] === 'completed')
        : actionable.every((s) => checkStepPredicate(s.id, ctx).passed)
      return {
        passed: allDone,
        passReason: 'All 8 delivery & recovery steps verified in this session.',
        pendingReason: 'Complete all prior steps (1–8) for a full summary.',
      }
    }
  }
}

export function evaluateJourneyStep(
  stepId: JourneyStepId | number,
  ctx: JourneyEvalContext,
): JourneyStepEvaluation {
  const stepDef = resolveStepDef(stepId)
  if (!stepDef) {
    return {
      completed: false,
      status: 'pending',
      reason: `Unknown journey step: ${String(stepId)}`,
    }
  }

  const { passed, passReason, pendingReason } = checkStepPredicate(stepDef.id, ctx)

  if (passed) {
    return {
      completed: true,
      status: 'completed',
      reason: passReason,
    }
  }

  if (ctx.priorStatus === 'completed' || ctx.stepStatuses?.[stepDef.id] === 'completed') {
    return {
      completed: true,
      status: 'completed',
      reason: passReason,
    }
  }

  if (ctx.isRevisiting) {
    return {
      completed: false,
      status: 'previewed',
      reason: `Previewed step ${stepDef.step} (${stepDef.scene}) — ${pendingReason}`,
    }
  }

  if (ctx.isAdvancingPast) {
    return {
      completed: false,
      status: 'skipped',
      reason: `Skipped step ${stepDef.step} (${stepDef.scene}) — ${pendingReason}`,
    }
  }

  return {
    completed: false,
    status: 'pending',
    reason: pendingReason,
  }
}

export interface JourneySummaryContext {
  pipeline: PipelineState
  cluster: ClusterState
  metrics: ClusterMetrics
  monitoring: MonitoringState
  sharedEvents: readonly SharedLabEvent[]
  stepStatuses?: Readonly<Record<string, JourneyStepStatus>>
  timelineEvents?: readonly TimelineEvent[]
}

export function computeJourneySummary(ctx: JourneySummaryContext): JourneySummary {
  const { pipeline, cluster, metrics, monitoring, sharedEvents } = ctx
  const actionableSteps = FROM_COMMIT_TO_RECOVERY_STEPS.slice(0, 8)
  const resolvedStatuses: Record<string, JourneyStepStatus> = {}

  for (const step of FROM_COMMIT_TO_RECOVERY_STEPS) {
    const existing = ctx.stepStatuses?.[step.id]
    if (existing === 'completed') {
      resolvedStatuses[step.id] = 'completed'
    } else if (step.id !== 'summary') {
      const liveEval = evaluateJourneyStep(step.id, {
        pipeline,
        cluster,
        metrics,
        monitoring,
        sharedEvents,
        stepStatuses: ctx.stepStatuses,
      })
      resolvedStatuses[step.id] = liveEval.completed
        ? 'completed'
        : existing ?? 'pending'
    } else {
      const allPriorDone = actionableSteps.every(
        (s) => resolvedStatuses[s.id] === 'completed',
      )
      resolvedStatuses[step.id] = allPriorDone ? 'completed' : existing ?? 'pending'
    }
  }

  const completedSteps = actionableSteps.filter(
    (s) => resolvedStatuses[s.id] === 'completed',
  ).length
  const nextIncomplete = actionableSteps.find(
    (s) => resolvedStatuses[s.id] !== 'completed',
  )

  const stagesPassed = pipeline.stages.filter((s) => s.status === 'passed').length
  const totalStages = pipeline.stages.length

  const failedHistoryEntry = pipeline.history.find((h) => h.failedStageId)
  const failedStage =
    pipeline.stages.find((s) => s.status === 'failed') ??
    (failedHistoryEntry?.failedStageId
      ? pipeline.stages.find((s) => s.id === failedHistoryEntry.failedStageId)
      : undefined)

  const failedGateName =
    failedStage?.id === 'quality-checks' ||
    pipeline.appliedFixes.includes('fix-quality-gate')
      ? 'SonarQube Quality Gate (04 Quality Checks)'
      : failedStage
        ? failedStage.name
        : null

  const fixedGateName = pipeline.appliedFixes.includes('fix-quality-gate')
    ? 'SonarQube Quality Gate (fix-quality-gate)'
    : pipeline.appliedFixes.length > 0
      ? pipeline.appliedFixes.join(', ')
      : null

  const timeline =
    ctx.timelineEvents && ctx.timelineEvents.length > 0
      ? ctx.timelineEvents
      : buildTimelineFromSources({
          sharedEvents,
          alerts: monitoring.alerts,
        })

  const simulatedTtrSec = computeIncidentTtrSec(timeline, monitoring.alerts)

  return {
    completedSteps,
    totalActionableSteps: actionableSteps.length,
    isPartial: completedSteps < actionableSteps.length,
    nextIncompleteStep: nextIncomplete ? nextIncomplete.step : null,
    nextIncompleteStepId: nextIncomplete ? nextIncomplete.id : null,
    nextIncompleteStepTitle: nextIncomplete ? nextIncomplete.title : null,
    stagesPassed,
    totalStages,
    failedGateName,
    fixedGateName,
    deployedImageTag: pipeline.imageTag,
    deployedVersion: cluster.activeVersion,
    readyReplicas: metrics.ready,
    desiredReplicas: metrics.desired,
    alertsTriggered: monitoring.alerts.length,
    alertsResolved: monitoring.alerts.filter((a) => a.resolved).length,
    simulatedTtrSec,
    stepStatuses: resolvedStatuses,
  }
}
