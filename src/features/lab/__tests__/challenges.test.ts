import test from 'node:test'
import assert from 'node:assert/strict'
import {
  CHALLENGE_CATEGORIES,
  CHALLENGE_DIFFICULTIES,
  CHALLENGE_REGISTRY,
  LEGACY_CHALLENGE_ID_MAP,
  migrateLegacyChallengeIds,
} from '../challenges/challengeRegistry.ts'
import {
  createInitialChallengeBaseline,
  evaluateChallenge,
  type ChallengeEvalContext,
} from '../challenges/challengeEvaluator.ts'
import {
  DEFAULT_SHARED_INFRA_CONFIG,
  type MonitoringAlert,
  type MonitoringState,
  type PipelineStageState,
  type PipelineState,
  type SharedLabEvent,
} from '../shared/labTypes.ts'
import {
  createInitialClusterState,
  getClusterMetrics,
} from '../kubernetes/simulationEngine.ts'

function makeEvent(type: SharedLabEvent['type'], simTime = 5): SharedLabEvent {
  return {
    id: `sev-${type}-${simTime}`,
    simTime,
    source: 'kubernetes',
    type,
    resource: 'deployment/web-app',
    description: `Simulated ${type}`,
  }
}

function makeHealthyCluster(desiredReplicas = 3, activeVersion: 'v1' | 'v2' | 'v3' = 'v1') {
  const base = createInitialClusterState()
  const pods = Array.from({ length: desiredReplicas }, (_, idx) => ({
    id: `pod-${idx + 1}`,
    name: `web-app-rs1-00${idx + 1}`,
    version: activeVersion,
    replicaSetId: 'rs-1',
    nodeId: base.nodes[idx % base.nodes.length].id,
    phase: 'Running' as const,
    ready: true,
    readinessFailed: false,
    ageTicks: 10,
    restarts: 0,
    phaseTicks: 5,
  }))
  const cluster = {
    ...base,
    tick: 10,
    desiredReplicas,
    activeVersion,
    targetVersion: activeVersion,
    rolloutStatus: 'complete' as const,
    nodes: base.nodes.map((n) => ({ ...n, capacity: Math.max(n.capacity, 5) })),
    pods,
  }
  return { cluster, metrics: getClusterMetrics(cluster) }
}

function makePipeline(overrides: Partial<PipelineState> = {}): PipelineState {
  const stageIds: PipelineStageState['id'][] = [
    'source',
    'build',
    'unit-tests',
    'quality-checks',
    'dependency-checks',
    'container-build',
    'image-validation',
    'registry',
    'deployment',
    'verification',
  ]
  return {
    pipelineName: 'devsecops-netflix-sim',
    branch: 'release/v2',
    releaseVersion: 'v2',
    scenario: 'success',
    runStatus: 'idle',
    currentRunId: 'run-1',
    activeStageIndex: 0,
    revisionSha: 'abc1234',
    imageTag: 'mayur-lab/web-app:v2',
    appliedFixes: [],
    stages: stageIds.map((id, index) => ({
      id,
      index,
      name: id,
      origin: 'project-verified',
      status: 'idle',
      elapsedSec: 0,
      durationSec: 2,
      logs: [],
      inputs: [],
      outputs: [],
      explanation: `Stage ${id}`,
    })),
    history: [],
    totalElapsedSec: 0,
    deployedFromCurrentRun: false,
    runCounter: 1,
    ...overrides,
  }
}

function makeMonitoring(overrides: Partial<MonitoringState> = {}): MonitoringState {
  return {
    scenario: 'normal',
    timeWindow: '5m',
    paused: false,
    points: [
      {
        simTime: 10,
        cpuPct: 35,
        memoryPct: 45,
        rps: 120,
        errorRatePct: 0.1,
        latencyMs: 85,
        readyReplicas: 3,
        desiredReplicas: 3,
        pendingPods: 0,
      },
    ],
    alerts: [],
    ...overrides,
  }
}

function makeAlert(overrides: Partial<MonitoringAlert> = {}): MonitoringAlert {
  return {
    id: 'alert-1',
    condition: 'high-cpu',
    severity: 'warning',
    resource: 'deployment/web-app',
    thresholdLabel: '>= 75%',
    currentValueLabel: '88%',
    firstSeenTick: 5,
    explanation: 'Elevated CPU usage',
    investigationHint: 'Check kubectl top pods',
    targetTool: 'monitoring',
    acknowledged: false,
    resolved: false,
    ...overrides,
  }
}

test('registry defines exactly 20 unique challenges spanning all 7 categories and 3 difficulties', () => {
  assert.equal(CHALLENGE_REGISTRY.length, 20)

  const ids = new Set(CHALLENGE_REGISTRY.map((c) => c.id))
  const numbers = new Set(CHALLENGE_REGISTRY.map((c) => c.number))
  const titles = new Set(CHALLENGE_REGISTRY.map((c) => c.title))

  assert.equal(ids.size, 20, 'challenge IDs must be unique')
  assert.equal(numbers.size, 20, 'challenge numbers must be unique')
  assert.equal(titles.size, 20, 'challenge titles must be unique')

  const expectedCategories = new Set(CHALLENGE_CATEGORIES.map((c) => c.id))
  const actualCategories = new Set(CHALLENGE_REGISTRY.map((c) => c.category))
  assert.equal(expectedCategories.size, 7)
  assert.deepEqual(actualCategories, expectedCategories)

  const expectedDifficulties = new Set(CHALLENGE_DIFFICULTIES.map((d) => d.id))
  const actualDifficulties = new Set(CHALLENGE_REGISTRY.map((c) => c.difficulty))
  assert.equal(expectedDifficulties.size, 3)
  assert.deepEqual(actualDifficulties, expectedDifficulties)

  for (const ch of CHALLENGE_REGISTRY) {
    assert.ok(ch.hints.length >= 2 && ch.hints.length <= 3, `${ch.id} needs 2-3 progressive hints`)
    assert.ok(ch.requiredTools.length >= 1, `${ch.id} needs at least one required tool`)
    assert.ok(ch.symptoms.length >= 1, `${ch.id} needs observable symptoms`)
    assert.ok(ch.learningObjective.length > 10)
    assert.ok(ch.scenario.length > 20)
    assert.ok(ch.expectedOutcome.length > 10)
    assert.ok(ch.solutionExplanation.length > 20)
    assert.ok(ch.estimatedMinutes >= 3)
  }

  // Verify legacy ID migration maps without duplicates
  const mappedValues = Object.values(LEGACY_CHALLENGE_ID_MAP)
  assert.equal(new Set(mappedValues).size, mappedValues.length)
  for (const mapped of mappedValues) {
    assert.ok(ids.has(mapped), `legacy mapping target ${mapped} must exist`)
  }
  const migrated = migrateLegacyChallengeIds(['k8s-scale-6', 'ch-05-scale-deployment', 'term-pwd'])
  assert.deepEqual(migrated.sort(), ['ch-01-virtual-filesystem', 'ch-05-scale-deployment'])
})

test('unstarted challenge session ALWAYS returns passed: false even with ideal state', () => {
  const { cluster, metrics } = makeHealthyCluster(6, 'v2')
  const pipeline = makePipeline({
    runStatus: 'passed',
    deployedFromCurrentRun: true,
    appliedFixes: ['fix-quality-gate'],
  })
  const monitoring = makeMonitoring({ alerts: [] })

  for (const ch of CHALLENGE_REGISTRY) {
    const ctx: ChallengeEvalContext = {
      challengeId: ch.id,
      baseline: createInitialChallengeBaseline({
        sessionStarted: false,
        sawFailure: true,
        sawPipelinePassed: true,
        sawDeploymentToK8s: true,
        comparedArchitectures: true,
        inspectedSpoF: true,
        costEdited: true,
      }),
      cluster,
      metrics,
      pipeline,
      monitoring,
      infraConfig: { ...DEFAULT_SHARED_INFRA_CONFIG, rdsMultiAz: true },
      monthlyCostUsd: 180,
    }
    const result = evaluateChallenge(ch.id, ctx)
    assert.equal(result.passed, false, `${ch.id} must NOT pass before sessionStarted is true`)
  }
})

test('pre-existing healthy workspace does NOT grant unearned recovery or scale completion', () => {
  const { cluster, metrics } = makeHealthyCluster(6, 'v2')
  const healthyMonitoring = makeMonitoring({ alerts: [] })

  // Scale challenge started when workspace was already at 6 replicas without scaling event
  const scaleResult = evaluateChallenge('ch-05-scale-deployment', {
    challengeId: 'ch-05-scale-deployment',
    baseline: createInitialChallengeBaseline({
      sessionStarted: true,
      startedAtTick: 10,
      initialReplicas: 6,
      initialEventCount: cluster.events.length,
    }),
    cluster,
    metrics,
  })
  assert.equal(scaleResult.passed, false, 'already-scaled cluster must not pass without session action')

  // Readiness, unavailable replicas, deployment regression, rollback, traffic spike, e2e
  for (const recoveryId of [
    'ch-06-insufficient-capacity',
    'ch-07-readiness-recovery',
    'ch-08-rollback-deployment',
    'ch-13-unavailable-replicas',
    'ch-14-increasing-latency',
    'ch-18-deployment-regression',
    'ch-19-traffic-spike',
    'ch-20-end-to-end-recovery',
  ]) {
    const res = evaluateChallenge(recoveryId, {
      challengeId: recoveryId,
      baseline: createInitialChallengeBaseline({
        sessionStarted: true,
        startedAtTick: 10,
        initialReplicas: 6,
        initialNodeCapacity: metrics.totalCapacity,
        initialEventCount: cluster.events.length,
      }),
      cluster,
      metrics,
      pipeline: makePipeline(),
      monitoring: healthyMonitoring,
    })
    assert.equal(res.passed, false, `${recoveryId} must NOT pass on pre-existing healthy state`)
  }
})

test('valid Linux terminal command sequences pass and incomplete ones fail', () => {
  const ch01Pass = evaluateChallenge('ch-01-virtual-filesystem', {
    challengeId: 'ch-01-virtual-filesystem',
    baseline: createInitialChallengeBaseline({
      sessionStarted: true,
      commandsExecutedDuringSession: ['pwd', 'ls -la', 'cd projects'],
    }),
  })
  assert.equal(ch01Pass.passed, true)

  const ch02Pass = evaluateChallenge('ch-02-locate-config', {
    challengeId: 'ch-02-locate-config',
    baseline: createInitialChallengeBaseline({
      sessionStarted: true,
      commandsExecutedDuringSession: ['ls lab', 'cat lab/deployment.yaml'],
    }),
  })
  assert.equal(ch02Pass.passed, true)

  const ch03Fail = evaluateChallenge('ch-03-filter-logs', {
    challengeId: 'ch-03-filter-logs',
    baseline: createInitialChallengeBaseline({
      sessionStarted: true,
      commandsExecutedDuringSession: ['cat skills.yaml'],
    }),
  })
  assert.equal(ch03Fail.passed, false)

  const ch03Pass = evaluateChallenge('ch-03-filter-logs', {
    challengeId: 'ch-03-filter-logs',
    baseline: createInitialChallengeBaseline({
      sessionStarted: true,
      commandsExecutedDuringSession: ['cat skills.yaml | grep AWS'],
    }),
  })
  assert.equal(ch03Pass.passed, true)
})

test('valid scale sequence passes ch-05 when started at 3 replicas and scaled to 6 Ready', () => {
  const { cluster, metrics } = makeHealthyCluster(6, 'v1')
  const res = evaluateChallenge('ch-05-scale-deployment', {
    challengeId: 'ch-05-scale-deployment',
    baseline: createInitialChallengeBaseline({
      sessionStarted: true,
      startedAtTick: 1,
      initialReplicas: 3,
    }),
    cluster,
    metrics,
  })
  assert.equal(res.passed, true)
})

test('ch-06 insufficient capacity requires Pending/failure then added capacity and Ready pods', () => {
  const { cluster, metrics } = makeHealthyCluster(6, 'v1')
  const pass = evaluateChallenge('ch-06-insufficient-capacity', {
    challengeId: 'ch-06-insufficient-capacity',
    baseline: createInitialChallengeBaseline({
      sessionStarted: true,
      startedAtTick: 2,
      initialReplicas: 6,
      initialNodeCapacity: 3,
      sawPendingPod: true,
      eventsDuringSession: [makeEvent('CAPACITY_EXHAUSTED', 3)],
    }),
    cluster,
    metrics,
  })
  assert.equal(pass.passed, true)
})

test('recovery challenges require failure-then-recovery AND resolved alerts', () => {
  const { cluster, metrics } = makeHealthyCluster(3, 'v1')
  const activeAlertMonitoring = makeMonitoring({
    alerts: [makeAlert({ condition: 'unavailable-replicas', acknowledged: true, resolved: false })],
  })
  const resolvedMonitoring = makeMonitoring({
    alerts: [makeAlert({ condition: 'unavailable-replicas', acknowledged: true, resolved: true })],
  })

  // Acknowledged but UNRESOLVED alert must fail ch-13
  const ackOnly = evaluateChallenge('ch-13-unavailable-replicas', {
    challengeId: 'ch-13-unavailable-replicas',
    baseline: createInitialChallengeBaseline({
      sessionStarted: true,
      startedAtTick: 2,
      sawUnavailablePod: true,
      acknowledgedAlert: true,
      eventsDuringSession: [makeEvent('POD_TERMINATED', 3)],
    }),
    cluster,
    metrics,
    monitoring: activeAlertMonitoring,
  })
  assert.equal(ackOnly.passed, false)

  // Resolved alert + healthy pods + sawFailure passes ch-13
  const recovered = evaluateChallenge('ch-13-unavailable-replicas', {
    challengeId: 'ch-13-unavailable-replicas',
    baseline: createInitialChallengeBaseline({
      sessionStarted: true,
      startedAtTick: 2,
      sawUnavailablePod: true,
      eventsDuringSession: [makeEvent('POD_TERMINATED', 3)],
    }),
    cluster,
    metrics,
    monitoring: resolvedMonitoring,
  })
  assert.equal(recovered.passed, true)

  // ch-07 readiness recovery fails without sawFailure, passes with failure + recovery
  const noFail = evaluateChallenge('ch-07-readiness-recovery', {
    challengeId: 'ch-07-readiness-recovery',
    baseline: createInitialChallengeBaseline({
      sessionStarted: true,
      startedAtTick: 2,
    }),
    cluster,
    metrics,
  })
  assert.equal(noFail.passed, false)

  const readinessPass = evaluateChallenge('ch-07-readiness-recovery', {
    challengeId: 'ch-07-readiness-recovery',
    baseline: createInitialChallengeBaseline({
      sessionStarted: true,
      startedAtTick: 2,
      sawReadinessFailure: true,
    }),
    cluster,
    metrics,
  })
  assert.equal(readinessPass.passed, true)
})

test('pipeline challenges validate inspection, quality gate fix, and deployment handoff', () => {
  const failedPipe = makePipeline({
    scenario: 'unit-test-failure',
    runStatus: 'failed',
    stages: makePipeline().stages.map((s) =>
      s.id === 'unit-tests' ? { ...s, status: 'failed' as const, failureReason: 'Assertion failed' } : s,
    ),
  })

  // Missing stage inspection fails ch-09
  const ch09NoInspect = evaluateChallenge('ch-09-broken-pipeline-stage', {
    challengeId: 'ch-09-broken-pipeline-stage',
    baseline: createInitialChallengeBaseline({ sessionStarted: true, sawPipelineFailure: true }),
    pipeline: failedPipe,
  })
  assert.equal(ch09NoInspect.passed, false)

  const ch09Pass = evaluateChallenge('ch-09-broken-pipeline-stage', {
    challengeId: 'ch-09-broken-pipeline-stage',
    baseline: createInitialChallengeBaseline({
      sessionStarted: true,
      sawPipelineFailure: true,
      inspectedPipelineStageId: 'unit-tests',
    }),
    pipeline: failedPipe,
  })
  assert.equal(ch09Pass.passed, true)

  // ch-10 requires failure + fix-quality-gate + passed quality-checks
  const fixedQualityPipe = makePipeline({
    scenario: 'quality-gate-failure',
    runStatus: 'passed',
    appliedFixes: ['fix-quality-gate'],
    stages: makePipeline().stages.map((s) => ({ ...s, status: 'passed' as const })),
  })
  const ch10Pass = evaluateChallenge('ch-10-failed-quality-check', {
    challengeId: 'ch-10-failed-quality-check',
    baseline: createInitialChallengeBaseline({
      sessionStarted: true,
      sawPipelineFailure: true,
    }),
    pipeline: fixedQualityPipe,
  })
  assert.equal(ch10Pass.passed, true)

  // ch-11 requires passed + deployed + matching healthy version
  const { cluster, metrics } = makeHealthyCluster(3, 'v2')
  const deployedPipe = makePipeline({
    releaseVersion: 'v2',
    runStatus: 'passed',
    deployedFromCurrentRun: true,
  })
  const ch11Pass = evaluateChallenge('ch-11-successful-deployment', {
    challengeId: 'ch-11-successful-deployment',
    baseline: createInitialChallengeBaseline({
      sessionStarted: true,
      sawPipelinePassed: true,
      sawDeploymentToK8s: true,
    }),
    cluster,
    metrics,
    pipeline: deployedPipe,
  })
  assert.equal(ch11Pass.passed, true)
})

test('budget challenge ch-16 enforces rdsMultiAz, edit flag, and budget ceiling', () => {
  // Cheap WITHOUT rdsMultiAz MUST FAIL
  const cheapNoMultiAz = evaluateChallenge('ch-16-reduce-cloud-bill', {
    challengeId: 'ch-16-reduce-cloud-bill',
    baseline: createInitialChallengeBaseline({
      sessionStarted: true,
      costEdited: true,
      initialMonthlyUsd: 420,
    }),
    infraConfig: { ...DEFAULT_SHARED_INFRA_CONFIG, rdsMultiAz: false },
    monthlyCostUsd: 160,
  })
  assert.equal(cheapNoMultiAz.passed, false)

  // Over budget WITH rdsMultiAz MUST FAIL
  const overBudget = evaluateChallenge('ch-16-reduce-cloud-bill', {
    challengeId: 'ch-16-reduce-cloud-bill',
    baseline: createInitialChallengeBaseline({
      sessionStarted: true,
      costEdited: true,
      initialMonthlyUsd: 420,
    }),
    infraConfig: { ...DEFAULT_SHARED_INFRA_CONFIG, rdsMultiAz: true },
    monthlyCostUsd: 310,
  })
  assert.equal(overBudget.passed, false)

  // Unedited MUST FAIL
  const unedited = evaluateChallenge('ch-16-reduce-cloud-bill', {
    challengeId: 'ch-16-reduce-cloud-bill',
    baseline: createInitialChallengeBaseline({
      sessionStarted: true,
      costEdited: false,
      initialMonthlyUsd: 420,
    }),
    infraConfig: { ...DEFAULT_SHARED_INFRA_CONFIG, rdsMultiAz: true },
    monthlyCostUsd: 240,
  })
  assert.equal(unedited.passed, false)

  // Within budget WITH rdsMultiAz AND edited AND reduced from baseline PASSES
  const validBudget = evaluateChallenge('ch-16-reduce-cloud-bill', {
    challengeId: 'ch-16-reduce-cloud-bill',
    baseline: createInitialChallengeBaseline({
      sessionStarted: true,
      costEdited: true,
      initialMonthlyUsd: 420,
    }),
    infraConfig: { ...DEFAULT_SHARED_INFRA_CONFIG, rdsMultiAz: true },
    monthlyCostUsd: 245,
  })
  assert.equal(validBudget.passed, true)
})

test('architecture challenges require side-by-side comparison and SPOF inspection', () => {
  const spofMissing = evaluateChallenge('ch-17-single-point-of-failure', {
    challengeId: 'ch-17-single-point-of-failure',
    baseline: createInitialChallengeBaseline({
      sessionStarted: true,
      comparedArchitectures: true,
      inspectedSpoF: false,
    }),
  })
  assert.equal(spofMissing.passed, false)

  const spofPass = evaluateChallenge('ch-17-single-point-of-failure', {
    challengeId: 'ch-17-single-point-of-failure',
    baseline: createInitialChallengeBaseline({
      sessionStarted: true,
      comparedArchitectures: true,
      inspectedSpoF: true,
    }),
  })
  assert.equal(spofPass.passed, true)

  const comparePass = evaluateChallenge('ch-15-compare-configs', {
    challengeId: 'ch-15-compare-configs',
    baseline: createInitialChallengeBaseline({
      sessionStarted: true,
      comparedArchitectures: true,
      selectedArchPair: ['single-instance', 'three-tier-aws'],
    }),
  })
  assert.equal(comparePass.passed, true)
})

test('end-to-end challenge ch-20 requires full multi-step proof', () => {
  const { cluster, metrics } = makeHealthyCluster(3, 'v2')
  const pipeline = makePipeline({ runStatus: 'passed', deployedFromCurrentRun: true })
  const monitoring = makeMonitoring({
    alerts: [makeAlert({ condition: 'deployment-stalled', resolved: true })],
  })

  // Missing incident observation fails
  const noIncident = evaluateChallenge('ch-20-end-to-end-recovery', {
    challengeId: 'ch-20-end-to-end-recovery',
    baseline: createInitialChallengeBaseline({
      sessionStarted: true,
      startedAtTick: 1,
      sawPipelinePassed: true,
      sawDeploymentToK8s: true,
      sawRollback: true,
    }),
    cluster,
    metrics,
    pipeline,
    monitoring,
  })
  assert.equal(noIncident.passed, false)

  // Missing deployment fails
  const noDeploy = evaluateChallenge('ch-20-end-to-end-recovery', {
    challengeId: 'ch-20-end-to-end-recovery',
    baseline: createInitialChallengeBaseline({
      sessionStarted: true,
      startedAtTick: 1,
      sawPipelinePassed: true,
      sawReadinessFailure: true,
      sawRollback: true,
    }),
    cluster,
    metrics,
    pipeline: makePipeline({ runStatus: 'passed', deployedFromCurrentRun: false }),
    monitoring,
  })
  assert.equal(noDeploy.passed, false)

  // Full loop passes
  const fullPass = evaluateChallenge('ch-20-end-to-end-recovery', {
    challengeId: 'ch-20-end-to-end-recovery',
    baseline: createInitialChallengeBaseline({
      sessionStarted: true,
      startedAtTick: 1,
      sawPipelinePassed: true,
      sawDeploymentToK8s: true,
      sawReadinessFailure: true,
      sawRollback: true,
      eventsDuringSession: [
        makeEvent('DEPLOYMENT_COMPLETED', 3),
        makeEvent('READINESS_FAILED', 5),
        makeEvent('DEPLOYMENT_ROLLED_BACK', 7),
      ],
    }),
    cluster,
    metrics,
    pipeline,
    monitoring,
  })
  assert.equal(fullPass.passed, true)
  assert.equal(fullPass.checklist.length, 5)
  assert.ok(fullPass.checklist.every((item) => item.done))
})
