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
  }
}

export interface JourneyStepDef {
  step: number
  id: string
  scene: string
  title: string
  recruiterSummary: string
  engineerDetail: string
  tool: LabView
  actionHint: string
}

export interface JourneyState {
  active: boolean
  mode: 'recruiter' | 'engineer'
  step: number
  dismissed: boolean
}

export const FROM_COMMIT_TO_RECOVERY_STEPS: readonly JourneyStepDef[] = [
  {
    step: 1,
    id: 'commit',
    scene: 'Commit',
    title: 'Select a simulated release',
    recruiterSummary: 'Choose release v2 on the pipeline branch before starting delivery checks.',
    engineerDetail: 'Inspect branch, target image tag, and scenario mode in the CI/CD Pipeline Simulator.',
    tool: 'pipeline',
    actionHint: 'Select release v2 and review the Quality Gate Failure scenario.',
  },
  {
    step: 2,
    id: 'build',
    scene: 'Build',
    title: 'Run the CI/CD pipeline',
    recruiterSummary: 'Watch code move through automated build, test, and security verification stages.',
    engineerDetail: 'Trigger execution across Source, Build, Unit Tests, Quality Checks, and downstream gates.',
    tool: 'pipeline',
    actionHint: 'Click Run pipeline to start the 10-stage simulated run.',
  },
  {
    step: 3,
    id: 'fix',
    scene: 'Correct',
    title: 'Diagnose and fix a failed gate',
    recruiterSummary: 'A failing check stops bad code from reaching production.',
    engineerDetail: 'Inspect the failing stage logs, apply the required correction, and retry from that stage.',
    tool: 'pipeline',
    actionHint: 'Apply the corrective fix in the inspector and click Retry stage.',
  },
  {
    step: 4,
    id: 'deploy',
    scene: 'Deploy',
    title: 'Promote artifact to Kubernetes',
    recruiterSummary: 'Once checks pass, promote the verified image into the shared cluster.',
    engineerDetail: 'Confirm Deploy to Playground so Pipeline triggers a tracked Deployment rollout in mayur-lab.',
    tool: 'pipeline',
    actionHint: 'Click Deploy to Playground after the run finishes green.',
  },
  {
    step: 5,
    id: 'observe',
    scene: 'Observe',
    title: 'Inspect live pods & CLI sync',
    recruiterSummary: 'Watch new pods roll out across worker nodes and verify them in the terminal.',
    engineerDetail: 'Observe ReplicaSet replacement in Kubernetes Playground or run kubectl get pods in Terminal.',
    tool: 'kubernetes',
    actionHint: 'Inspect updated pods and click Open Terminal to confirm CLI state matches.',
  },
  {
    step: 6,
    id: 'incident',
    scene: 'Incident',
    title: 'Trigger and spot an alert',
    recruiterSummary: 'Simulate a readiness or traffic issue and watch observability surface the impact.',
    engineerDetail: 'Open Monitoring Dashboard to see elevated error rate/latency and active unacknowledged alerts.',
    tool: 'monitoring',
    actionHint: 'Select Traffic spike or Readiness failure to inspect alert symptoms.',
  },
  {
    step: 7,
    id: 'investigate',
    scene: 'Investigate',
    title: 'Correlate logs & CLI metrics',
    recruiterSummary: 'Use simulated terminal commands to confirm which pods are unhealthy.',
    engineerDetail: 'Run kubectl get pods, kubectl logs <pod>, and kubectl top pods against the live cluster.',
    tool: 'terminal',
    actionHint: 'Run kubectl get pods and kubectl top pods in the terminal.',
  },
  {
    step: 8,
    id: 'recover',
    scene: 'Recover',
    title: 'Restore healthy service',
    recruiterSummary: 'Scale up, restore readiness, or roll back to bring the service back to green.',
    engineerDetail: 'Use Kubernetes Playground rollback/readiness controls or kubectl scale/undo to clear alerts.',
    tool: 'kubernetes',
    actionHint: 'Restore readiness, scale replicas, or roll back to v1 until alerts resolve.',
  },
  {
    step: 9,
    id: 'review',
    scene: 'Review',
    title: 'Review the engineering summary',
    recruiterSummary: 'See the full loop from code commit through incident resolution.',
    engineerDetail: 'Confirm shared events, resolved alerts, and jump into Architecture or Cost trade-offs.',
    tool: 'home',
    actionHint: 'Review live cluster status and explore Challenges or Architecture Comparison.',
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
