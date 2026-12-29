import type { LabToolId, LabView } from '../../../types/portfolio.ts'
import type { PodVersion } from './simulationTypes.ts'

export type LabEventType =
  | 'PIPELINE_STARTED'
  | 'PIPELINE_STAGE_COMPLETED'
  | 'PIPELINE_FAILED'
  | 'PIPELINE_RETRIED'
  | 'DEPLOYMENT_REQUESTED'
  | 'DEPLOYMENT_STARTED'
  | 'DEPLOYMENT_COMPLETED'
  | 'DEPLOYMENT_STALLED'
  | 'DEPLOYMENT_ROLLED_BACK'
  | 'POD_CREATED'
  | 'POD_READY'
  | 'POD_TERMINATED'
  | 'CAPACITY_EXHAUSTED'
  | 'READINESS_FAILED'
  | 'METRIC_THRESHOLD_EXCEEDED'
  | 'ALERT_RESOLVED'
  | 'CHALLENGE_COMPLETED'

export interface SharedLabEvent {
  id: string
  simTime: number
  source: LabToolId | 'system'
  type: LabEventType
  resource: string
  payload?: Record<string, string | number | boolean>
  correlationId?: string
  description: string
}

export type InfraArchId =
  | 'single-instance'
  | 'three-tier-aws'
  | 'ha-multi-az'
  | 'containerized'
  | 'eks-kubernetes'
  | 'serverless'

export interface SharedInfraConfig {
  region: 'ap-south-1' | 'us-east-1' | 'eu-west-1'
  instanceType: 't3.micro' | 't3.small' | 't3.medium' | 'm6i.large'
  ec2Count: number
  operatingHours: number
  ebsGbPerInstance: number
  s3Gb: number
  albCount: number
  rdsEnabled: boolean
  rdsInstanceType: 'db.t3.micro' | 'db.t3.small' | 'db.t3.medium' | 'db.r6g.large'
  rdsMultiAz: boolean
  rdsStorageGb: number
  azCount: 1 | 2 | 3
  natGatewayCount: number
  dataTransferGb: number
  cloudwatchLogGb: number
  eksEnabled: boolean
  eksNodeCount: number
  eksNodeType: 't3.medium' | 'm6i.large'
  sourceArchitectureId?: InfraArchId
  sourceLabel?: string
}

export type PipelineStageId =
  | 'source'
  | 'build'
  | 'unit-tests'
  | 'quality-checks'
  | 'dependency-checks'
  | 'container-build'
  | 'image-validation'
  | 'registry'
  | 'deployment'
  | 'verification'

export type PipelineStageStatus =
  | 'idle'
  | 'waiting'
  | 'running'
  | 'passed'
  | 'failed'
  | 'blocked'
  | 'cancelled'
  | 'skipped'
  | 'retrying'

export type PipelineScenarioId =
  | 'success'
  | 'unit-test-failure'
  | 'quality-gate-failure'
  | 'dependency-policy-failure'
  | 'container-build-failure'
  | 'registry-failure'
  | 'readiness-failure'
  | 'rollback'

export type PipelineFixId =
  | 'fix-unit-test'
  | 'fix-quality-gate'
  | 'patch-dependency'
  | 'fix-dockerfile'
  | 'refresh-registry-auth'
  | 'fix-readiness-probe'

export interface PipelineStageState {
  id: PipelineStageId
  index: number
  name: string
  origin: 'project-verified' | 'educational-stage'
  status: PipelineStageStatus
  elapsedSec: number
  durationSec: number
  logs: string[]
  inputs: string[]
  outputs: string[]
  explanation: string
  failureReason?: string
  requiredFix?: PipelineFixId
  fixLabel?: string
}

export interface PipelineRunRecord {
  runId: string
  branch: string
  releaseVersion: PodVersion
  imageTag: string
  revisionSha: string
  scenario: PipelineScenarioId
  status: 'passed' | 'failed' | 'cancelled'
  totalDurationSec: number
  failedStageId?: PipelineStageId
  deployedToK8s: boolean
  startedAtTick: number
}

export interface PipelineState {
  pipelineName: string
  branch: 'main' | 'release/v2' | 'hotfix/readiness'
  releaseVersion: PodVersion
  scenario: PipelineScenarioId
  runStatus: 'idle' | 'running' | 'paused' | 'passed' | 'failed' | 'cancelled'
  currentRunId: string | null
  activeStageIndex: number
  revisionSha: string
  imageTag: string
  appliedFixes: PipelineFixId[]
  stages: PipelineStageState[]
  history: PipelineRunRecord[]
  totalElapsedSec: number
  deployedFromCurrentRun: boolean
  runCounter: number
}

export type MonitoringScenarioId =
  | 'normal'
  | 'traffic-spike'
  | 'pod-unavailable'
  | 'resource-pressure'
  | 'readiness-failure'
  | 'capacity-exhausted'
  | 'deployment-regression'

export type MonitoringTimeWindow = '1m' | '5m' | '15m' | 'session'

export interface MonitoringMetricPoint {
  simTime: number
  cpuPct: number
  memoryPct: number
  rps: number
  errorRatePct: number
  latencyMs: number
  readyReplicas: number
  desiredReplicas: number
  pendingPods: number
  marker?: string
}

export type AlertSeverity = 'critical' | 'warning' | 'info'

export interface MonitoringAlert {
  id: string
  condition:
    | 'high-cpu'
    | 'high-memory'
    | 'unavailable-replicas'
    | 'deployment-stalled'
    | 'elevated-error-rate'
    | 'excessive-latency'
    | 'insufficient-capacity'
  severity: AlertSeverity
  resource: string
  thresholdLabel: string
  currentValueLabel: string
  firstSeenTick: number
  explanation: string
  investigationHint: string
  targetTool: LabToolId
  acknowledged: boolean
  resolved: boolean
  resolvedAtTick?: number
}

export interface MonitoringState {
  scenario: MonitoringScenarioId
  timeWindow: MonitoringTimeWindow
  paused: boolean
  points: MonitoringMetricPoint[]
  alerts: MonitoringAlert[]
}

export type ChallengeCategory =
  | 'linux'
  | 'kubernetes'
  | 'cicd'
  | 'monitoring'
  | 'architecture'
  | 'cost'
  | 'incident'

export type ChallengeDifficulty = 'foundation' | 'intermediate' | 'advanced'

export interface ChallengeDefinition {
  id: string
  number: string
  title: string
  category: ChallengeCategory
  difficulty: ChallengeDifficulty
  estimatedMinutes: number
  requiredTools: LabToolId[]
  learningObjective: string
  scenario: string
  expectedOutcome: string
  symptoms: string[]
  hints: string[]
  solutionExplanation: string
  startTool: LabToolId
  legacyId?: string
  /** Optional isolated starting setup described declaratively */
  initialSetup: {
    replicas?: number
    nodeCapacity?: number
    rolloutVersion?: PodVersion
    rolloutFailReadiness?: boolean
    deleteOnePod?: boolean
    failOneReadiness?: boolean
    pipelineScenario?: PipelineScenarioId
    monitoringScenario?: MonitoringScenarioId
    infraPresetId?: InfraArchId
    targetBudgetUsd?: number
    incidentPod?: 'crashloop' | 'imagepull'
    imageTag?: string
    dbConnectivityIncident?: boolean
  }
}

export type JourneyStepId =
  | 'commit'
  | 'checks'
  | 'failure'
  | 'fix'
  | 'deploy'
  | 'rollout'
  | 'alert'
  | 'recover'
  | 'summary'

export type JourneyPanelId =
  | 'inspector'
  | 'logs'
  | 'events'
  | 'alerts'
  | 'terminal'
  | 'summary'

export type JourneyStepStatus = 'pending' | 'previewed' | 'skipped' | 'completed'

export interface JourneyStepDef {
  step: number
  id: JourneyStepId
  scene: string
  title: string
  recruiterSummary: string
  engineerDetail: string
  tool: LabView
  panel?: JourneyPanelId
  actionHint: string
  expectedStateLabel: string
  demoWindowSec: readonly [number, number]
}

export interface JourneyProgressEnvelope {
  mode: 'recruiter' | 'engineer'
  currentStep: number
  stepStatuses: Record<string, JourneyStepStatus>
  updatedAt?: number
}

export interface JourneyState {
  active: boolean
  mode: 'recruiter' | 'engineer'
  step: number
  dismissed: boolean
  stepStatuses?: Record<string, JourneyStepStatus>
}

export const FROM_COMMIT_TO_RECOVERY_STEPS: readonly JourneyStepDef[] = [
  {
    step: 1,
    id: 'commit',
    scene: 'Commit',
    title: 'Select a simulated release',
    recruiterSummary:
      'Arm release v2 on branch release/v2 with the Quality Gate Failure scenario before CI starts.',
    engineerDetail:
      'Select branch release/v2, target version v2, and scenario quality-gate-failure in Pipeline Simulator.',
    tool: 'pipeline',
    actionHint: 'Select branch release/v2, release v2, and Quality Gate Failure scenario.',
    expectedStateLabel: 'Branch release/v2, v2, quality-gate-failure armed',
    demoWindowSec: [0, 7],
  },
  {
    step: 2,
    id: 'checks',
    scene: 'Checks',
    title: 'Run CI build & unit checks',
    recruiterSummary:
      'Watch source checkout, build, and unit tests pass as the pipeline advances toward quality gating.',
    engineerDetail:
      'Run the pipeline so stages 01 Source, 02 Build, and 03 Unit Tests pass and stage 04 Quality Checks is reached.',
    tool: 'pipeline',
    actionHint: 'Click Run pipeline to execute stages 01–03 toward stage 04 Quality Checks.',
    expectedStateLabel: 'Stages 01–03 passed; stage 04 quality-checks reached',
    demoWindowSec: [7, 17],
  },
  {
    step: 3,
    id: 'failure',
    scene: 'Failure',
    title: 'Enforcing Quality Gate halts release',
    recruiterSummary:
      'SonarQube (/sonarqube-webhook/) fails on stage 04 and blocks stages 05–10 before container packaging.',
    engineerDetail:
      'Inspect stage 04 Quality Checks logs where SonarQube fails and blocks stages 05–10 (distinct from audit-only scans).',
    tool: 'pipeline',
    panel: 'logs',
    actionHint: 'Inspect the failed stage 04 logs showing stages 05–10 blocked.',
    expectedStateLabel: 'runStatus === failed on quality-checks; stages 05–10 blocked',
    demoWindowSec: [17, 27],
  },
  {
    step: 4,
    id: 'fix',
    scene: 'Fix',
    title: 'Remediate gate & pass pipeline',
    recruiterSummary:
      'Resolve the quality finding, retry stage 04, and watch the remaining security and packaging stages pass.',
    engineerDetail:
      'Apply fix-quality-gate in the Stage Inspector and click Retry stage until all 10 stages pass.',
    tool: 'pipeline',
    panel: 'inspector',
    actionHint: 'Apply fix-quality-gate in the inspector and click Retry stage.',
    expectedStateLabel: 'fix-quality-gate applied and runStatus === passed',
    demoWindowSec: [27, 38],
  },
  {
    step: 5,
    id: 'deploy',
    scene: 'Deploy',
    title: 'Promote verified artifact to Kubernetes',
    recruiterSummary:
      'Promote the passing v2 container image from CI/CD into the shared mayur-lab Kubernetes cluster.',
    engineerDetail:
      'Click Deploy to Playground after the green pipeline run to trigger a tracked v2 rollout in mayur-lab.',
    tool: 'pipeline',
    actionHint: 'Click Deploy to Playground after the pipeline run passes.',
    expectedStateLabel: 'deployedFromCurrentRun === true and targetVersion === v2',
    demoWindowSec: [38, 49],
  },
  {
    step: 6,
    id: 'rollout',
    scene: 'Rollout',
    title: 'Observe v2 rolling update in mayur-lab',
    recruiterSummary:
      'Watch Kubernetes replace v1 pods with healthy v2 replicas across worker nodes.',
    engineerDetail:
      'Observe ReplicaSet replacement and cluster Events until activeVersion is v2 with all replicas Ready.',
    tool: 'kubernetes',
    panel: 'events',
    actionHint: 'Inspect cluster Events until v2 reaches full Ready replicas with 0 pending.',
    expectedStateLabel: 'activeVersion === v2, ready === desired, pending === 0',
    demoWindowSec: [49, 60],
  },
  {
    step: 7,
    id: 'alert',
    scene: 'Alert',
    title: 'Trigger & spot a readiness incident',
    recruiterSummary:
      'Inject a readiness failure and watch Monitoring surface elevated error rate and an active alert.',
    engineerDetail:
      'Trigger readiness-failure (or traffic-spike) in Monitoring Dashboard to inspect active unacknowledged alerts.',
    tool: 'monitoring',
    panel: 'alerts',
    actionHint: 'Trigger Readiness Failure (or Traffic Spike) and inspect the active alert.',
    expectedStateLabel: 'At least one unresolved monitoring alert active',
    demoWindowSec: [60, 70],
  },
  {
    step: 8,
    id: 'recover',
    scene: 'Recover',
    title: 'Diagnose via kubectl & restore service',
    recruiterSummary:
      'Inspect unhealthy pods via simulated kubectl and recover readiness so Monitoring alerts auto-resolve.',
    engineerDetail:
      'Run kubectl get pods / logs / top pods and recover via kubectl recover, rollout undo, or Cluster UI until alerts resolve.',
    tool: 'terminal',
    panel: 'terminal',
    actionHint: 'Inspect with kubectl and recover readiness/rollout until all alerts resolve.',
    expectedStateLabel: 'ready === desired, unavailable === 0, all alerts resolved',
    demoWindowSec: [70, 82],
  },
  {
    step: 9,
    id: 'summary',
    scene: 'Summary',
    title: 'Review commit-to-recovery summary',
    recruiterSummary:
      'Inspect simulated pipeline gates, deployed v2 replicas, resolved alerts, TTR, and commit-pinned repo proof.',
    engineerDetail:
      'Review real derived simulation metrics, simulated TTR, and case-study evidence links.',
    tool: 'home',
    panel: 'summary',
    actionHint: 'Click Finish and view summary to inspect your simulated outcomes.',
    expectedStateLabel: 'Full commit-to-recovery summary ready',
    demoWindowSec: [82, 90],
  },
] as const

export const DEFAULT_SHARED_INFRA_CONFIG: SharedInfraConfig = {
  region: 'ap-south-1',
  instanceType: 't3.medium',
  ec2Count: 4,
  operatingHours: 730,
  ebsGbPerInstance: 30,
  s3Gb: 50,
  albCount: 2,
  rdsEnabled: true,
  rdsInstanceType: 'db.t3.small',
  rdsMultiAz: true,
  rdsStorageGb: 100,
  azCount: 2,
  natGatewayCount: 2,
  dataTransferGb: 200,
  cloudwatchLogGb: 15,
  eksEnabled: false,
  eksNodeCount: 2,
  eksNodeType: 't3.medium',
  sourceArchitectureId: 'three-tier-aws',
  sourceLabel: 'Three-Tier AWS Architecture',
}
