import type {
  ClusterState,
  ClusterMetrics,
  PodVersion,
} from '../shared/simulationTypes.ts'
import type {
  LabEventType,
  MonitoringAlert,
  MonitoringState,
  PipelineState,
  SharedInfraConfig,
  SharedLabEvent,
} from '../shared/labTypes.ts'
import { getChallengeById } from './challengeRegistry.ts'

export interface ChallengeBaseline {
  sessionStarted: boolean
  startedAtTick: number
  sawFailure: boolean
  sawStalledRollout: boolean
  sawPendingPod: boolean
  sawUnavailablePod: boolean
  sawReadinessFailure: boolean
  sawPipelineFailure: boolean
  sawPipelinePassed: boolean
  sawDeploymentToK8s: boolean
  sawRollout: boolean
  sawRollback: boolean
  sawHighCpu: boolean
  sawHighLatency: boolean
  sawTrafficSpike: boolean
  initialMonthlyUsd?: number
  initialReplicas?: number
  initialNodeCapacity?: number
  initialVersion?: PodVersion
  initialEventCount?: number
  initialSharedEventCount?: number
  commandsExecutedDuringSession: string[]
  eventsDuringSession: SharedLabEvent[]
  comparedArchitectures: boolean
  selectedArchPair?: [string, string]
  inspectedSpoF: boolean
  acknowledgedAlert: boolean
  costEdited: boolean
  inspectedPipelineStageId?: string
  inspectedPodName?: string
}

export interface ChallengeEvalContext {
  challengeId: string
  baseline: ChallengeBaseline
  cluster?: ClusterState
  metrics?: ClusterMetrics
  pipeline?: PipelineState
  monitoring?: MonitoringState
  infraConfig?: SharedInfraConfig
  monthlyCostUsd?: number
}

export interface ChallengeChecklistItem {
  label: string
  done: boolean
}

export interface ChallengeEvaluationResult {
  passed: boolean
  checklist: ChallengeChecklistItem[]
  reason: string
}

export function createInitialChallengeBaseline(
  overrides: Partial<ChallengeBaseline> = {},
): ChallengeBaseline {
  return {
    sessionStarted: false,
    startedAtTick: 0,
    sawFailure: false,
    sawStalledRollout: false,
    sawPendingPod: false,
    sawUnavailablePod: false,
    sawReadinessFailure: false,
    sawPipelineFailure: false,
    sawPipelinePassed: false,
    sawDeploymentToK8s: false,
    sawRollout: false,
    sawRollback: false,
    sawHighCpu: false,
    sawHighLatency: false,
    sawTrafficSpike: false,
    commandsExecutedDuringSession: [],
    eventsDuringSession: [],
    comparedArchitectures: false,
    inspectedSpoF: false,
    acknowledgedAlert: false,
    costEdited: false,
    ...overrides,
  }
}

function normalizeCmd(cmd: string): string {
  return cmd.trim().replace(/\s+/g, ' ').toLowerCase()
}

function hasCmd(ctx: ChallengeEvalContext, predicate: (cmd: string) => boolean): boolean {
  return ctx.baseline.commandsExecutedDuringSession.some((raw) => predicate(normalizeCmd(raw)))
}

function hasCmdSegment(ctx: ChallengeEvalContext, predicate: (segment: string) => boolean): boolean {
  return ctx.baseline.commandsExecutedDuringSession.some((raw) =>
    raw
      .split(/\|+|&&|;/)
      .map((part) => normalizeCmd(part))
      .some((seg) => seg.length > 0 && predicate(seg)),
  )
}

function hasSessionEvent(ctx: ChallengeEvalContext, ...types: LabEventType[]): boolean {
  const allowed = new Set<LabEventType>(types)
  return ctx.baseline.eventsDuringSession.some((ev) => allowed.has(ev.type))
}

function hasClusterEventDuringSession(
  ctx: ChallengeEvalContext,
  predicate: (reason: string, object: string, message: string) => boolean,
): boolean {
  const cluster = ctx.cluster
  if (!cluster) return false
  const { startedAtTick, initialEventCount } = ctx.baseline
  return cluster.events.some((ev, index) => {
    const isNewByTick = ev.tick > startedAtTick
    const isNewByIndex =
      ev.tick === startedAtTick && initialEventCount !== undefined && index >= initialEventCount
    const isUnboundedStart = initialEventCount === undefined && ev.tick >= startedAtTick && startedAtTick > 0
    if (!isNewByTick && !isNewByIndex && !isUnboundedStart) return false
    return predicate(ev.reason, ev.object, ev.message)
  })
}

function isClusterHealthy(ctx: ChallengeEvalContext): boolean {
  const { cluster, metrics } = ctx
  if (!cluster || !metrics) return false
  return (
    cluster.desiredReplicas > 0 &&
    metrics.ready === cluster.desiredReplicas &&
    metrics.pending === 0 &&
    metrics.unavailable === 0 &&
    cluster.rolloutStatus !== 'stalled'
  )
}

function hasNoActiveAlerts(ctx: ChallengeEvalContext): boolean {
  if (!ctx.monitoring) return false
  return ctx.monitoring.alerts.every((alert) => alert.resolved)
}

function hasAlertConditionDuringSession(
  ctx: ChallengeEvalContext,
  ...conditions: MonitoringAlert['condition'][]
): boolean {
  const monitoring = ctx.monitoring
  if (!monitoring) return false
  const allowed = new Set(conditions)
  return monitoring.alerts.some(
    (alert) =>
      allowed.has(alert.condition) &&
      alert.firstSeenTick >= ctx.baseline.startedAtTick,
  )
}

function hasMetricConditionDuringSession(
  ctx: ChallengeEvalContext,
  predicate: (point: MonitoringState['points'][number]) => boolean,
): boolean {
  const monitoring = ctx.monitoring
  if (!monitoring) return false
  return monitoring.points.some(
    (point) => point.simTime >= ctx.baseline.startedAtTick && predicate(point),
  )
}

function sawAnyIncidentFailure(ctx: ChallengeEvalContext): boolean {
  const { baseline } = ctx
  return (
    baseline.sawFailure ||
    baseline.sawReadinessFailure ||
    baseline.sawStalledRollout ||
    baseline.sawPendingPod ||
    baseline.sawUnavailablePod ||
    baseline.sawHighCpu ||
    baseline.sawHighLatency ||
    baseline.sawTrafficSpike ||
    hasSessionEvent(
      ctx,
      'READINESS_FAILED',
      'DEPLOYMENT_STALLED',
      'CAPACITY_EXHAUSTED',
      'POD_TERMINATED',
      'METRIC_THRESHOLD_EXCEEDED',
    ) ||
    hasClusterEventDuringSession(
      ctx,
      (reason) =>
        reason === 'Deleted' ||
        reason === 'Unhealthy' ||
        reason === 'ProgressDeadlineExceeded' ||
        reason === 'FailedScheduling',
    )
  )
}

function buildResult(
  checklist: ChallengeChecklistItem[],
  passReason: string,
  failFallback: string,
): ChallengeEvaluationResult {
  const passed = checklist.length > 0 && checklist.every((item) => item.done)
  if (passed) {
    return { passed: true, checklist, reason: passReason }
  }
  const missing = checklist.find((item) => !item.done)
  return {
    passed: false,
    checklist,
    reason: missing ? `Pending: ${missing.label}` : failFallback,
  }
}

export function evaluateChallenge(
  challengeId: string,
  ctx: ChallengeEvalContext,
): ChallengeEvaluationResult {
  const challenge = getChallengeById(challengeId)
  if (!challenge) {
    return {
      passed: false,
      checklist: [{ label: 'Known challenge definition', done: false }],
      reason: `Unknown challenge ID: ${challengeId}`,
    }
  }

  // Strict anti-cheat gate: pre-existing workspace state must NEVER complete an unstarted challenge.
  if (!ctx.baseline.sessionStarted) {
    return {
      passed: false,
      checklist: [
        { label: 'Start an isolated challenge session', done: false },
        { label: challenge.expectedOutcome, done: false },
      ],
      reason: 'Start this challenge session first to track isolated progress.',
    }
  }

  const b = ctx.baseline

  switch (challengeId) {
    case 'ch-01-virtual-filesystem': {
      const ranPwd = hasCmdSegment(ctx, (s) => s === 'pwd')
      const ranList = hasCmdSegment(
        ctx,
        (s) => s === 'ls' || s.startsWith('ls ') || s === 'tree' || s.startsWith('tree '),
      )
      const ranCd = hasCmdSegment(ctx, (s) => s === 'cd' || s.startsWith('cd '))
      return buildResult(
        [
          { label: 'Print working directory (pwd)', done: ranPwd },
          { label: 'List directory contents (ls or tree)', done: ranList },
          { label: 'Navigate directories (cd)', done: ranCd },
        ],
        'Verified filesystem orientation commands executed during this session.',
        'Run pwd, ls/tree, and cd in the Terminal.',
      )
    }

    case 'ch-02-locate-config': {
      const located = hasCmdSegment(
        ctx,
        (s) =>
          (s.startsWith('ls') || s.startsWith('tree') || s.startsWith('find')) &&
          (s.includes('lab') || s.includes('~') || s === 'ls' || s === 'ls -la' || s === 'tree'),
      )
      const readConfig = hasCmdSegment(
        ctx,
        (s) =>
          s.startsWith('cat ') &&
          (s.includes('.yaml') ||
            s.includes('.yml') ||
            s.includes('.lab_profile') ||
            s.includes('commands.txt') ||
            s.includes('architecture.txt')),
      )
      return buildResult(
        [
          { label: 'Locate configuration files (ls lab or tree)', done: located },
          { label: 'Inspect a virtual config file (cat *.yaml)', done: readConfig },
        ],
        'Configuration file located and inspected.',
        'Locate and read a YAML or config file under /home/mayur/lab/.',
      )
    }

    case 'ch-03-filter-logs': {
      const inspectedSource = hasCmdSegment(
        ctx,
        (s) =>
          s.startsWith('cat ') ||
          s.startsWith('tail ') ||
          s.startsWith('head ') ||
          s.startsWith('grep ') ||
          s.startsWith('kubectl logs '),
      )
      const usedGrep = hasCmdSegment(ctx, (s) => /^grep\s+\S+/.test(s))
      const pipedOrDirect = hasCmd(
        ctx,
        (c) => /\|\s*grep\s+\S+/.test(c) || /^grep\s+\S+\s+\S+/.test(c),
      )
      return buildResult(
        [
          { label: 'Read a log, manifest, or pod output source', done: inspectedSource },
          { label: 'Filter output using grep with a search pattern', done: usedGrep },
          { label: 'Apply grep directly to a file or via pipe (|)', done: pipedOrDirect },
        ],
        'Filtered simulated output using grep.',
        'Pipe a file or kubectl logs into grep <pattern>.',
      )
    }

    case 'ch-04-inspect-pods': {
      const listedPods =
        hasCmd(ctx, (c) => c.includes('kubectl get pod')) ||
        Boolean(ctx.cluster && ctx.metrics && ctx.metrics.current > 0)
      const inspectedDetail =
        Boolean(b.inspectedPodName) ||
        ctx.cluster?.selectedResource?.kind === 'Pod' ||
        ctx.cluster?.selectedResource?.kind === 'Node' ||
        hasCmd(
          ctx,
          (c) =>
            c.includes('kubectl describe') ||
            c.includes('kubectl get node') ||
            c.includes('-o wide'),
        )
      return buildResult(
        [
          { label: 'Query active pods in mayur-lab', done: listedPods },
          { label: 'Inspect a pod or worker node detail view', done: inspectedDetail },
        ],
        'Pods and placement details inspected.',
        'Inspect a pod in Kubernetes Playground or via kubectl.',
      )
    }

    case 'ch-05-scale-deployment': {
      const didScaleDuringSession =
        (b.initialReplicas !== undefined && b.initialReplicas < 6) ||
        hasSessionEvent(ctx, 'POD_CREATED') ||
        hasClusterEventDuringSession(ctx, (reason) => reason === 'Scaled' || reason === 'ScalingReplicaSet') ||
        hasCmd(ctx, (c) => c.includes('kubectl scale'))
      const desiredAtLeastSix = (ctx.cluster?.desiredReplicas ?? 0) >= 6
      const allReady =
        Boolean(ctx.cluster && ctx.metrics) &&
        ctx.cluster!.desiredReplicas >= 6 &&
        ctx.metrics!.ready === ctx.cluster!.desiredReplicas &&
        ctx.metrics!.pending === 0
      return buildResult(
        [
          { label: 'Trigger scaling action during this session', done: didScaleDuringSession },
          { label: 'Set desired replicas to 6 or more', done: desiredAtLeastSix },
          { label: 'All desired replicas Ready with 0 Pending', done: allReady },
        ],
        'Deployment scaled to 6+ healthy replicas.',
        'Scale web-app to >= 6 replicas and wait until all pods are Ready.',
      )
    }

    case 'ch-06-insufficient-capacity': {
      const sawCapacityFailure =
        b.sawPendingPod ||
        b.sawFailure ||
        hasSessionEvent(ctx, 'CAPACITY_EXHAUSTED') ||
        hasClusterEventDuringSession(ctx, (reason) => reason === 'FailedScheduling') ||
        (ctx.metrics?.pending ?? 0) > 0
      const capacityAdjusted =
        Boolean(ctx.cluster && ctx.metrics) &&
        ctx.metrics!.totalCapacity >= ctx.cluster!.desiredReplicas &&
        (b.initialNodeCapacity === undefined ||
          ctx.metrics!.totalCapacity > b.initialNodeCapacity ||
          (b.initialReplicas !== undefined && ctx.cluster!.desiredReplicas < b.initialReplicas))
      const allScheduledReady = isClusterHealthy(ctx)
      return buildResult(
        [
          { label: 'Observe Pending pods / insufficient node capacity', done: sawCapacityFailure },
          { label: 'Expand node capacity or adjust desired count', done: capacityAdjusted },
          { label: 'All desired pods scheduled and Ready (0 Pending)', done: allScheduledReady },
        ],
        'Scheduling bottleneck resolved and all pods are Ready.',
        'Trigger/observe Pending pods, add node capacity, and wait for Ready.',
      )
    }

    case 'ch-07-readiness-recovery': {
      const sawReadinessFault =
        b.sawReadinessFailure ||
        b.sawStalledRollout ||
        b.sawFailure ||
        hasSessionEvent(ctx, 'READINESS_FAILED', 'DEPLOYMENT_STALLED') ||
        hasClusterEventDuringSession(
          ctx,
          (reason) => reason === 'Unhealthy' || reason === 'ProgressDeadlineExceeded',
        ) ||
        ctx.cluster?.rolloutStatus === 'stalled' ||
        Boolean(ctx.cluster?.pods.some((p) => p.readinessFailed))
      const recoveredReadiness =
        hasClusterEventDuringSession(ctx, (reason) => reason === 'ReadinessRecovered') ||
        (sawReadinessFault &&
          Boolean(ctx.cluster) &&
          ctx.cluster!.pods.length > 0 &&
          ctx.cluster!.pods.every((p) => !p.readinessFailed))
      const healthy = isClusterHealthy(ctx)
      return buildResult(
        [
          { label: 'Observe failed readiness check or stalled rollout', done: sawReadinessFault },
          { label: 'Recover readiness probes on affected pods', done: recoveredReadiness },
          { label: 'Restore all desired replicas to Ready', done: healthy },
        ],
        'Readiness probe recovered and service endpoints restored.',
        'Observe a failed readiness check first, then recover until all pods are Ready.',
      )
    }

    case 'ch-08-rollback-deployment': {
      const sawRollout =
        b.sawRollout ||
        b.sawFailure ||
        (ctx.cluster?.revision ?? 1) > 1 ||
        hasSessionEvent(ctx, 'DEPLOYMENT_STARTED', 'DEPLOYMENT_STALLED', 'DEPLOYMENT_COMPLETED')
      const didRollback =
        b.sawRollback ||
        hasSessionEvent(ctx, 'DEPLOYMENT_ROLLED_BACK') ||
        hasClusterEventDuringSession(
          ctx,
          (reason, _obj, msg) =>
            reason.toLowerCase().includes('rollback') || msg.toLowerCase().includes('rolled back'),
        ) ||
        hasCmd(ctx, (c) => c.includes('kubectl rollout undo'))
      const healthy = isClusterHealthy(ctx)
      return buildResult(
        [
          { label: 'Have a rollout revision change to revert from', done: sawRollout },
          { label: 'Execute rollback to previous revision', done: didRollback },
          { label: 'Verify previous revision is Ready across all replicas', done: healthy },
        ],
        'Deployment rolled back and previous version verified healthy.',
        'Roll back deployment/web-app and confirm all replicas are Ready.',
      )
    }

    case 'ch-09-broken-pipeline-stage': {
      const sawFail =
        b.sawPipelineFailure ||
        hasSessionEvent(ctx, 'PIPELINE_FAILED') ||
        ctx.pipeline?.runStatus === 'failed' ||
        Boolean(ctx.pipeline?.stages.some((st) => st.status === 'failed'))
      const inspectedStage = Boolean(b.inspectedPipelineStageId)
      return buildResult(
        [
          { label: 'Run pipeline and observe a failed stage', done: sawFail },
          { label: 'Inspect the failing stage logs in the inspector', done: inspectedStage },
        ],
        'Broken pipeline stage identified and inspected.',
        'Run the failing pipeline and click the red stage to inspect its logs.',
      )
    }

    case 'ch-10-failed-quality-check': {
      const qualityStage = ctx.pipeline?.stages.find((st) => st.id === 'quality-checks')
      const sawQualityFail =
        b.sawPipelineFailure ||
        hasSessionEvent(ctx, 'PIPELINE_FAILED') ||
        qualityStage?.status === 'failed' ||
        (ctx.pipeline?.scenario === 'quality-gate-failure' && ctx.pipeline.runStatus === 'failed')
      const appliedFix = Boolean(ctx.pipeline?.appliedFixes.includes('fix-quality-gate'))
      const passedAfterFix =
        ctx.pipeline?.runStatus === 'passed' && qualityStage?.status === 'passed'
      return buildResult(
        [
          { label: 'Observe a Quality Gate failure', done: sawQualityFail },
          { label: 'Apply the corrective fix (fix-quality-gate)', done: appliedFix },
          { label: 'Retry until Quality Checks and pipeline pass', done: passedAfterFix },
        ],
        'Quality Gate remediated and pipeline run succeeded.',
        'Trigger the Quality Gate failure, apply the fix, and retry until green.',
      )
    }

    case 'ch-11-successful-deployment': {
      const pipelinePassed = b.sawPipelinePassed || ctx.pipeline?.runStatus === 'passed'
      const deployed =
        b.sawDeploymentToK8s ||
        Boolean(ctx.pipeline?.deployedFromCurrentRun) ||
        hasSessionEvent(ctx, 'DEPLOYMENT_REQUESTED', 'DEPLOYMENT_COMPLETED')
      const versionMatches =
        !ctx.pipeline || !ctx.cluster || ctx.cluster.activeVersion === ctx.pipeline.releaseVersion
      const clusterReady = isClusterHealthy(ctx) && versionMatches
      return buildResult(
        [
          { label: 'Complete a green 10-stage pipeline run', done: pipelinePassed },
          { label: 'Promote the artifact to Kubernetes Playground', done: deployed },
          { label: 'Verify target release is Ready on all replicas', done: clusterReady },
        ],
        'Release passed CI/CD and deployed cleanly to Kubernetes.',
        'Run the pipeline green, click Deploy to Playground, and verify Ready pods.',
      )
    }

    case 'ch-12-elevated-cpu': {
      const sawHighCpu =
        b.sawHighCpu ||
        hasAlertConditionDuringSession(ctx, 'high-cpu') ||
        hasMetricConditionDuringSession(ctx, (pt) => pt.cpuPct >= 75)
      const acked =
        b.acknowledgedAlert ||
        Boolean(ctx.monitoring?.alerts.some((a) => a.condition === 'high-cpu' && a.acknowledged))
      const cpuPoints = ctx.monitoring?.points
      const latestCpu = cpuPoints && cpuPoints.length > 0 ? cpuPoints[cpuPoints.length - 1].cpuPct : undefined
      const investigated =
        hasCmd(ctx, (c) => c.includes('kubectl top') || c.includes('kubectl get pod')) ||
        (sawHighCpu && latestCpu !== undefined && latestCpu < 75) ||
        (sawHighCpu && hasSessionEvent(ctx, 'ALERT_RESOLVED'))
      return buildResult(
        [
          { label: 'Observe elevated CPU alert or metric (>= 75%)', done: sawHighCpu },
          { label: 'Acknowledge the high-CPU alert', done: acked },
          { label: 'Investigate pod load (kubectl top) or reduce CPU < 75%', done: investigated },
        ],
        'Elevated CPU triaged, acknowledged, and investigated.',
        'Trigger high CPU, acknowledge the alert, and inspect pod load or scale.',
      )
    }

    case 'ch-13-unavailable-replicas': {
      const sawLoss =
        b.sawUnavailablePod ||
        b.sawFailure ||
        hasSessionEvent(ctx, 'POD_TERMINATED') ||
        hasClusterEventDuringSession(ctx, (reason) => reason === 'Deleted') ||
        hasAlertConditionDuringSession(ctx, 'unavailable-replicas')
      const restored = isClusterHealthy(ctx)
      const alertsResolved = hasNoActiveAlerts(ctx)
      return buildResult(
        [
          { label: 'Observe unavailable replicas or deleted pod', done: sawLoss },
          { label: 'Restore all desired replicas to Ready', done: restored },
          { label: 'Confirm monitoring alerts move to resolved', done: alertsResolved },
        ],
        'Unavailable replicas restored and alerts resolved.',
        'Wait for replica loss alert, restore ready pods, and verify alerts resolve.',
      )
    }

    case 'ch-14-increasing-latency': {
      const sawSpike =
        b.sawHighLatency ||
        hasAlertConditionDuringSession(ctx, 'excessive-latency') ||
        hasMetricConditionDuringSession(ctx, (pt) => pt.latencyMs >= 300)
      const mitigated =
        (b.initialReplicas !== undefined &&
          (ctx.cluster?.desiredReplicas ?? 0) > b.initialReplicas) ||
        b.sawRollback ||
        hasSessionEvent(ctx, 'DEPLOYMENT_ROLLED_BACK') ||
        hasClusterEventDuringSession(
          ctx,
          (reason) => reason === 'Scaled' || reason === 'ReadinessRecovered',
        )
      const latencyPoints = ctx.monitoring?.points
      const latestLatency = latencyPoints && latencyPoints.length > 0 ? latencyPoints[latencyPoints.length - 1].latencyMs : undefined
      const latencyRecovered =
        sawSpike && latestLatency !== undefined && latestLatency < 250 && hasNoActiveAlerts(ctx)
      return buildResult(
        [
          { label: 'Observe elevated application latency (>= 300 ms)', done: sawSpike },
          { label: 'Apply mitigation (scale up, rollback, or recover)', done: mitigated },
          { label: 'Verify latency < 250 ms and alerts resolved', done: latencyRecovered },
        ],
        'Latency spike mitigated and response times normalized.',
        'Mitigate the latency surge until response time drops below 250 ms and alerts resolve.',
      )
    }

    case 'ch-15-compare-configs': {
      const comparedTwo =
        b.comparedArchitectures &&
        (!b.selectedArchPair || b.selectedArchPair[0] !== b.selectedArchPair[1])
      const handedOff = Boolean(
        ctx.infraConfig?.sourceArchitectureId ||
          (b.selectedArchPair && b.selectedArchPair[0] !== b.selectedArchPair[1]),
      )
      return buildResult(
        [
          { label: 'Compare two distinct topologies side by side', done: comparedTwo },
          { label: 'Inspect trade-offs or hand off config to Cost Estimator', done: handedOff },
        ],
        'Compared two distinct cloud architectures.',
        'Select two different presets in Architecture Comparison.',
      )
    }

    case 'ch-16-reduce-cloud-bill': {
      const targetBudget = challenge.initialSetup.targetBudgetUsd ?? 260
      const edited = b.costEdited
      const keptMultiAz = Boolean(ctx.infraConfig?.rdsMultiAz)
      const underBudget =
        typeof ctx.monthlyCostUsd === 'number' &&
        ctx.monthlyCostUsd > 0 &&
        ctx.monthlyCostUsd <= targetBudget
      const loweredFromStart =
        b.initialMonthlyUsd === undefined ||
        (typeof ctx.monthlyCostUsd === 'number' && ctx.monthlyCostUsd < b.initialMonthlyUsd)
      return buildResult(
        [
          { label: 'Modify infrastructure quantities during session', done: edited },
          { label: 'Preserve RDS Multi-AZ high availability', done: keptMultiAz },
          { label: `Lower illustrative estimate to <= $${targetBudget}/mo`, done: underBudget },
          { label: 'Reduce total below starting baseline', done: loweredFromStart },
        ],
        `Illustrative estimate reduced to $${Math.round(ctx.monthlyCostUsd ?? 0)}/mo with RDS Multi-AZ intact.`,
        `Keep RDS Multi-AZ enabled and edit resources to reach <= $${targetBudget}/mo.`,
      )
    }

    case 'ch-17-single-point-of-failure': {
      const inspected = b.inspectedSpoF
      const compared = b.comparedArchitectures
      return buildResult(
        [
          { label: 'Run failure inspection to highlight a single point of failure', done: inspected },
          { label: 'Compare against a redundant topology side by side', done: compared },
        ],
        'Single point of failure identified and compared against a resilient topology.',
        'Inspect a failure path in Architecture Comparison and compare two topologies.',
      )
    }

    case 'ch-18-deployment-regression': {
      const sawRegression =
        b.sawFailure ||
        b.sawReadinessFailure ||
        b.sawStalledRollout ||
        hasSessionEvent(ctx, 'READINESS_FAILED', 'DEPLOYMENT_STALLED') ||
        hasAlertConditionDuringSession(ctx, 'deployment-stalled', 'elevated-error-rate', 'unavailable-replicas')
      const tookRecoveryAction =
        b.sawRollback ||
        hasSessionEvent(ctx, 'DEPLOYMENT_ROLLED_BACK') ||
        hasClusterEventDuringSession(
          ctx,
          (reason, _obj, msg) =>
            reason === 'ReadinessRecovered' ||
            reason.toLowerCase().includes('rollback') ||
            msg.toLowerCase().includes('rolled back'),
        ) ||
        hasCmd(ctx, (c) => c.includes('kubectl rollout undo'))
      const healthyAndResolved = isClusterHealthy(ctx) && hasNoActiveAlerts(ctx)
      return buildResult(
        [
          { label: 'Observe deployment regression failure & alert', done: sawRegression },
          { label: 'Execute rollback or readiness recovery', done: tookRecoveryAction },
          { label: 'Service Ready and all Monitoring alerts resolved', done: healthyAndResolved },
        ],
        'Service recovered cleanly after deployment regression.',
        'Roll back or recover readiness after observing the regression until alerts resolve.',
      )
    }

    case 'ch-19-traffic-spike': {
      const sawSpike =
        b.sawTrafficSpike ||
        b.sawHighCpu ||
        b.sawHighLatency ||
        ctx.monitoring?.scenario === 'traffic-spike' ||
        hasAlertConditionDuringSession(ctx, 'high-cpu', 'excessive-latency')
      const scaledUp =
        Boolean(ctx.cluster) &&
        ctx.cluster!.desiredReplicas >= 5 &&
        (b.initialReplicas === undefined || ctx.cluster!.desiredReplicas > b.initialReplicas)
      const healthyAndResolved = isClusterHealthy(ctx) && hasNoActiveAlerts(ctx)
      return buildResult(
        [
          { label: 'Observe simulated traffic spike symptoms', done: sawSpike },
          { label: 'Scale deployment up (>= 5 replicas above baseline)', done: scaledUp },
          { label: 'All replicas Ready and Monitoring alerts resolved', done: healthyAndResolved },
        ],
        'Traffic spike absorbed through horizontal scaling and alerts cleared.',
        'Scale web-app to >= 5 replicas and wait until Monitoring alerts resolve.',
      )
    }

    case 'ch-20-end-to-end-recovery': {
      const pipelinePassed = b.sawPipelinePassed || ctx.pipeline?.runStatus === 'passed'
      const deployedToK8s =
        b.sawDeploymentToK8s ||
        Boolean(ctx.pipeline?.deployedFromCurrentRun) ||
        hasSessionEvent(ctx, 'DEPLOYMENT_REQUESTED', 'DEPLOYMENT_COMPLETED')
      const incidentSeen = sawAnyIncidentFailure(ctx)
      const recoveryActed =
        b.sawRollback ||
        hasSessionEvent(ctx, 'DEPLOYMENT_ROLLED_BACK') ||
        hasClusterEventDuringSession(
          ctx,
          (reason, _obj, msg) =>
            reason === 'ReadinessRecovered' ||
            reason === 'Scaled' ||
            reason.toLowerCase().includes('rollback') ||
            msg.toLowerCase().includes('rolled back'),
        ) ||
        hasCmd(
          ctx,
          (c) =>
            c.includes('kubectl scale') ||
            c.includes('kubectl rollout undo') ||
            c.includes('kubectl delete pod'),
        )
      const fullyHealthy = isClusterHealthy(ctx) && hasNoActiveAlerts(ctx)
      return buildResult(
        [
          { label: 'Pass the CI/CD pipeline run', done: pipelinePassed },
          { label: 'Promote release to Kubernetes Playground', done: deployedToK8s },
          { label: 'Observe an incident failure during the session', done: incidentSeen },
          { label: 'Execute recovery action (scale, rollback, or readiness fix)', done: recoveryActed },
          { label: 'Restore healthy replicas and resolve all alerts', done: fullyHealthy },
        ],
        'End-to-end commit, deploy, incident, and recovery loop verified.',
        'Complete all 5 phases: pipeline pass, deploy, incident, recovery, and resolved alerts.',
      )
    }

    default:
      return {
        passed: false,
        checklist: [{ label: 'Supported evaluator implementation', done: false }],
        reason: `No evaluator registered for ${challengeId}`,
      }
  }
}
