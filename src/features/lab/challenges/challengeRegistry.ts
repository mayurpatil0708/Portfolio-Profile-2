import type { LabToolId } from '../../../types/portfolio.ts'
import type {
  ChallengeCategory,
  ChallengeDefinition,
  ChallengeDifficulty,
} from '../shared/labTypes.ts'

export interface ChallengeCategoryMeta {
  id: ChallengeCategory
  label: string
  shortLabel: string
  description: string
  accentVar: string
}

export interface ChallengeDifficultyMeta {
  id: ChallengeDifficulty
  label: string
  accentVar: string
}

export const CHALLENGE_CATEGORIES: readonly ChallengeCategoryMeta[] = [
  {
    id: 'linux',
    label: 'Linux',
    shortLabel: 'Linux',
    description: 'Virtual filesystem navigation, config discovery, and text log filtering.',
    accentVar: 'var(--lab-healthy)',
  },
  {
    id: 'kubernetes',
    label: 'Kubernetes',
    shortLabel: 'K8s',
    description: 'Pod inspection, scaling, capacity limits, readiness checks, and rollbacks.',
    accentVar: 'var(--lab-k8s-blue)',
  },
  {
    id: 'cicd',
    label: 'CI/CD',
    shortLabel: 'CI/CD',
    description: 'Stage diagnostics, quality gate fixes, and safe deployment promotion.',
    accentVar: 'var(--lab-vermilion)',
  },
  {
    id: 'monitoring',
    label: 'Monitoring',
    shortLabel: 'Monitor',
    description: 'Telemetry analysis, alert handling, replica loss, and latency mitigation.',
    accentVar: 'var(--lab-warning)',
  },
  {
    id: 'architecture',
    label: 'Architecture',
    shortLabel: 'Arch',
    description: 'Topology comparison and single-point-of-failure assessment.',
    accentVar: 'var(--lab-k8s-blue)',
  },
  {
    id: 'cost',
    label: 'Cost',
    shortLabel: 'Cost',
    description: 'Illustrative cloud bill optimization while keeping availability constraints.',
    accentVar: 'var(--lab-healthy)',
  },
  {
    id: 'incident',
    label: 'Incident',
    shortLabel: 'Incident',
    description: 'Cross-tool triage, deployment regressions, traffic spikes, and full loops.',
    accentVar: 'var(--lab-failure)',
  },
] as const

export const CHALLENGE_DIFFICULTIES: readonly ChallengeDifficultyMeta[] = [
  { id: 'foundation', label: 'Foundation', accentVar: 'var(--lab-healthy)' },
  { id: 'intermediate', label: 'Intermediate', accentVar: 'var(--lab-warning)' },
  { id: 'advanced', label: 'Advanced', accentVar: 'var(--lab-failure)' },
] as const

export const LEGACY_CHALLENGE_ID_MAP: Readonly<Record<string, string>> = {
  'term-pwd': 'ch-01-virtual-filesystem',
  'term-projects': 'ch-02-locate-config',
  'term-grep-aws': 'ch-03-filter-logs',
  'term-kubectl-get': 'ch-04-inspect-pods',
  'k8s-scale-6': 'ch-05-scale-deployment',
  'k8s-recover-stalled': 'ch-07-readiness-recovery',
  'k8s-rollback': 'ch-08-rollback-deployment',
  'k8s-rollout-v2': 'ch-11-successful-deployment',
  'k8s-delete-recover': 'ch-13-unavailable-replicas',
} as const

export const CHALLENGE_REGISTRY: readonly ChallengeDefinition[] = [
  {
    id: 'ch-01-virtual-filesystem',
    number: '01',
    title: 'Explore the virtual filesystem',
    category: 'linux',
    difficulty: 'foundation',
    estimatedMinutes: 4,
    requiredTools: ['terminal'],
    learningObjective: 'Orient yourself inside a Linux shell using working-directory and listing commands.',
    scenario:
      'You just logged into the browser-local sandbox host (`portfolio`). Before touching deployments or configs, confirm where you are, inspect hidden and visible entries, and step into the `projects` directory.',
    expectedOutcome:
      'Your session log records checking the working directory, listing entries, and changing directories.',
    symptoms: [
      'Fresh terminal session opened at `~` (`/home/mayur`).',
      'Project and lab files live across nested subdirectories.',
    ],
    hints: [
      'Run `pwd` to print the absolute path of your current directory.',
      'Use `ls -la` (or `tree`) to see folders and dotfiles inside `/home/mayur`.',
      'Enter the projects folder with `cd projects`, then run `ls` to view both architectures.',
    ],
    solutionExplanation:
      'Running `pwd`, `ls -la`, and `cd projects` confirms your active location, exposes dotfiles such as `.lab_profile`, and verifies the top-level directory hierarchy before running further commands.',
    startTool: 'terminal',
    legacyId: 'term-pwd',
    initialSetup: {},
  },
  {
    id: 'ch-02-locate-config',
    number: '02',
    title: 'Locate a virtual configuration file',
    category: 'linux',
    difficulty: 'foundation',
    estimatedMinutes: 5,
    requiredTools: ['terminal'],
    learningObjective: 'Find and inspect declarative cluster or deployment configuration files safely.',
    scenario:
      'A teammate asked you to double-check the simulated cluster topology or deployment manifest before scaling workloads. Locate the YAML configuration inside `/home/mayur/lab/` and inspect its contents.',
    expectedOutcome:
      'You list the `lab` directory (or tree) and read a configuration file such as `lab/deployment.yaml` or `lab/cluster.yaml`.',
    symptoms: [
      'You do not yet know the exact filename holding the replica count or worker node capacity.',
      'Changes should never be guessed before reading the declarative spec.',
    ],
    hints: [
      'List what sits inside the `lab` folder using `ls lab` or `tree`.',
      'Look for YAML manifests ending in `.yaml` inside `lab/`.',
      'Inspect the file with `cat lab/deployment.yaml` or `cat lab/cluster.yaml`.',
    ],
    solutionExplanation:
      'Listing `lab/` reveals `cluster.yaml`, `deployment.yaml`, and `commands.txt`. Reading `deployment.yaml` shows `replicas: 3`, `version: v1`, and container port `80` before making changes.',
    startTool: 'terminal',
    legacyId: 'term-projects',
    initialSetup: {},
  },
  {
    id: 'ch-03-filter-logs',
    number: '03',
    title: 'Filter simulated application logs',
    category: 'linux',
    difficulty: 'foundation',
    estimatedMinutes: 6,
    requiredTools: ['terminal'],
    learningObjective: 'Use Unix pipes and `grep` to extract signal from noisy output or manifests.',
    scenario:
      'Full manifests, architecture notes, and pod logs contain more lines than you need during triage. Filter output from a virtual file or `kubectl logs` using a pipe and `grep` to isolate matching entries.',
    expectedOutcome:
      'Your session shows reading a source file or pod logs and filtering lines with `grep <pattern>`.',
    symptoms: [
      'Large text output scrolls past the useful lines.',
      'You need to isolate references such as `AWS`, `ERROR`, `Ready`, or `port`.',
    ],
    hints: [
      'Try inspecting `skills.yaml`, `projects/three-tier-aws/architecture.txt`, or `kubectl logs <pod>`.',
      'Pipe stdout into `grep` using `|`, for example `cat skills.yaml | grep AWS`.',
      'You can also pass a filename directly, such as `grep AWS skills.yaml`.',
    ],
    solutionExplanation:
      'Piping output through `grep` (`cat skills.yaml | grep AWS` or `kubectl logs <pod> | grep Ready`) narrows hundreds of lines down to the exact entries needed for diagnosis.',
    startTool: 'terminal',
    legacyId: 'term-grep-aws',
    initialSetup: {},
  },
  {
    id: 'ch-04-inspect-pods',
    number: '04',
    title: 'Inspect Kubernetes pods',
    category: 'kubernetes',
    difficulty: 'foundation',
    estimatedMinutes: 5,
    requiredTools: ['kubernetes', 'terminal'],
    learningObjective: 'Verify pod status, readiness, and worker-node placement across the cluster.',
    scenario:
      'Before releasing an update into `mayur-lab` (`demo` namespace), verify how many pods are running, confirm their readiness flags, and inspect either a specific pod or worker node allocation.',
    expectedOutcome:
      'You query cluster pods and inspect a pod or worker node detail view in the Playground or Terminal.',
    symptoms: [
      'Deployment `web-app` is running in namespace `demo`.',
      'You need a verified baseline of pod names, versions, and hosting nodes.',
    ],
    hints: [
      'Run `kubectl get pods` in the Terminal or open the Kubernetes Playground canvas.',
      'Click any pod card to open the Resource Inspector, or run `kubectl describe deployment web-app`.',
      'Run `kubectl get nodes` (or click a Worker Node) to confirm available capacity.',
    ],
    solutionExplanation:
      'Combining pod listings (`kubectl get pods`) with detailed inspection (`kubectl describe` or the Resource Inspector) shows which ReplicaSet owns each pod, its image version, and its assigned node.',
    startTool: 'kubernetes',
    legacyId: 'term-kubectl-get',
    initialSetup: {
      replicas: 3,
      nodeCapacity: 5,
    },
  },
  {
    id: 'ch-05-scale-deployment',
    number: '05',
    title: 'Scale a deployment',
    category: 'kubernetes',
    difficulty: 'foundation',
    estimatedMinutes: 5,
    requiredTools: ['kubernetes', 'terminal'],
    learningObjective: 'Adjust desired replicas and verify ReplicaSet scheduling until every pod reaches Ready.',
    scenario:
      'Traffic forecasts show higher afternoon load. Scale `deployment/web-app` up to at least 6 replicas and verify that every pod is scheduled and serving traffic with zero pending pods.',
    expectedOutcome:
      '`desiredReplicas >= 6` with all replicas Ready and zero Pending pods after scaling during this session.',
    symptoms: [
      'Current deployment starts at 3 replicas across the worker nodes.',
      'Sufficient node capacity is available to double capacity immediately.',
    ],
    hints: [
      'Use the Replica Controls in Kubernetes Playground or run `kubectl scale deployment web-app --replicas=6`.',
      'Watch pods progress from `Pending` -> `Starting` -> `Running (1/1)`.',
      'Confirm `desired === ready` and `pending === 0` before marking complete.',
    ],
    solutionExplanation:
      'Updating `spec.replicas` to 6 instructs the ReplicaSet controller to create 3 new pods, which the scheduler distributes across least-loaded Ready nodes until all 6 report healthy readiness.',
    startTool: 'kubernetes',
    legacyId: 'k8s-scale-6',
    initialSetup: {
      replicas: 3,
      nodeCapacity: 5,
    },
  },
  {
    id: 'ch-06-insufficient-capacity',
    number: '06',
    title: 'Resolve insufficient capacity',
    category: 'kubernetes',
    difficulty: 'intermediate',
    estimatedMinutes: 8,
    requiredTools: ['kubernetes'],
    learningObjective: 'Diagnose Pending pods caused by exhausted node capacity and expand scheduling headroom.',
    scenario:
      'An engineer requested 6 replicas of `web-app`, but each worker node only holds 1–2 pod slots. Investigate the Pending pods, observe the scheduler bottleneck, and restore enough node capacity so every pod runs.',
    expectedOutcome:
      'Pending/insufficient-capacity events are observed during the session, then capacity is adjusted so all desired replicas reach Ready.',
    symptoms: [
      'Some pods remain stuck in `Pending` with no assigned worker node.',
      'Cluster events report insufficient scheduling capacity.',
    ],
    hints: [
      'Scale desired replicas past total node capacity (or lower node capacity) to observe `Pending` pods.',
      'Inspect total vs. used capacity in the Kubernetes Playground node headers.',
      'Increase node capacity on worker nodes until `totalCapacity >= desiredReplicas`, then wait for pods to become Ready.',
    ],
    solutionExplanation:
      'When desired replicas exceed aggregate Ready-node capacity, the scheduler leaves excess pods `Pending`. Expanding worker node capacity (or reducing desired replicas) immediately unlocks scheduling.',
    startTool: 'kubernetes',
    initialSetup: {
      replicas: 6,
      nodeCapacity: 1,
    },
  },
  {
    id: 'ch-07-readiness-recovery',
    number: '07',
    title: 'Recover a failed readiness check',
    category: 'kubernetes',
    difficulty: 'intermediate',
    estimatedMinutes: 8,
    requiredTools: ['kubernetes', 'monitoring'],
    learningObjective: 'Distinguish a running container from a ready endpoint and recover stalled readiness probes.',
    scenario:
      'A release or probe fault caused `web-app` pods to fail readiness checks. Observe the stalled or unready state first, then recover readiness so Kubernetes puts healthy pods back into Service routing.',
    expectedOutcome:
      'A readiness failure or stalled rollout is observed during the session, followed by readiness recovery and a healthy cluster.',
    symptoms: [
      'Pods show `readinessFailed` / `Unavailable` and stop receiving Service traffic.',
      'A rollout can stall waiting for updated pods to pass readiness probes.',
    ],
    hints: [
      'Enable "Simulate failed rollout readiness" and trigger a rollout — or fail readiness on a pod to inspect the symptom.',
      'Open the Event Timeline or Monitoring Dashboard to verify why traffic excludes unready pods.',
      'Click `Recover readiness` (or clear the failed probe on the affected pod) and wait until all replicas are Ready.',
    ],
    solutionExplanation:
      'Readiness probes guard Service endpoints: containers stay excluded until probes pass. Recovering the probe condition restores endpoint eligibility and lets stalled rollouts complete safely.',
    startTool: 'kubernetes',
    legacyId: 'k8s-recover-stalled',
    initialSetup: {
      replicas: 3,
      rolloutVersion: 'v2',
      rolloutFailReadiness: true,
    },
  },
  {
    id: 'ch-08-rollback-deployment',
    number: '08',
    title: 'Roll back a deployment',
    category: 'kubernetes',
    difficulty: 'intermediate',
    estimatedMinutes: 7,
    requiredTools: ['kubernetes', 'terminal'],
    learningObjective: 'Revert a problematic deployment revision quickly using declarative rollout history.',
    scenario:
      'A newer version (`v2` or `v3`) rolled out with degraded behavior. Confirm the rollout occurred, execute a rollback to the previous working revision, and verify all replicas return Ready.',
    expectedOutcome:
      'A rollout and subsequent rollback occur during the session, leaving the previous revision healthy across all replicas.',
    symptoms: [
      'Revision history contains more than one deployment version.',
      'Rolling forward is unsafe; you need the last known good ReplicaSet.',
    ],
    hints: [
      'Start a rollout (if not already rolled out) so revision history has a prior working version.',
      'Use `Rollback` in Deployment Controls or run `kubectl rollout undo deployment/web-app`.',
      'Wait until `ready === desired` and `rolloutStatus` settles.',
    ],
    solutionExplanation:
      'Because Kubernetes retains prior ReplicaSets, `kubectl rollout undo` switches desired counts back to the previous revision template, restoring stability without rebuilding images.',
    startTool: 'kubernetes',
    legacyId: 'k8s-rollback',
    initialSetup: {
      replicas: 3,
      rolloutVersion: 'v2',
      rolloutFailReadiness: true,
    },
  },
  {
    id: 'ch-09-broken-pipeline-stage',
    number: '09',
    title: 'Identify a broken pipeline stage',
    category: 'cicd',
    difficulty: 'foundation',
    estimatedMinutes: 6,
    requiredTools: ['pipeline'],
    learningObjective: 'Trace a 10-stage CI/CD pipeline execution and pinpoint why downstream stages were blocked.',
    scenario:
      'A delivery run is configured with a simulated failure. Execute the pipeline, watch downstream stages block when the fault hits, and click the failing stage to inspect its logs and failure reason.',
    expectedOutcome:
      'A pipeline run fails during the session and you inspect the failing stage details.',
    symptoms: [
      'One stage turns red while downstream stages become `blocked`.',
      'Artifacts are prevented from reaching the registry or cluster.',
    ],
    hints: [
      'Click `Run pipeline` in the CI/CD Pipeline Simulator with a failure scenario selected.',
      'Wait until the failing stage stops execution and downstream stages show `blocked`.',
      'Click the failed stage node to open its logs and review the root cause in the Stage Inspector.',
    ],
    solutionExplanation:
      'Reading the failing stage logs distinguishes the stage that actually broke from downstream stages that were merely blocked, avoiding wasted debugging on healthy steps.',
    startTool: 'pipeline',
    initialSetup: {
      pipelineScenario: 'unit-test-failure',
    },
  },
  {
    id: 'ch-10-failed-quality-check',
    number: '10',
    title: 'Resolve a failed quality check',
    category: 'cicd',
    difficulty: 'intermediate',
    estimatedMinutes: 8,
    requiredTools: ['pipeline'],
    learningObjective: 'Understand enforcing quality gates (such as SonarQube webhook gating) and retry safely.',
    scenario:
      'In the portfolio EKS architecture, SonarQube static analysis acts as the hard Quality Gate blocking container packaging. Trigger the Quality Gate failure, apply the corrective fix, and retry until the pipeline passes.',
    expectedOutcome:
      'The `quality-checks` stage fails during the session, `fix-quality-gate` is applied, and the retried run finishes green.',
    symptoms: [
      'Static analysis halts the pipeline at `Quality Checks`.',
      'Container build, image scan, and deployment stages remain blocked.',
    ],
    hints: [
      'Select `Quality gate failure` scenario and click `Run pipeline`.',
      'Select the failed `Quality Checks` stage and apply the corrective fix in the inspector.',
      'Click `Retry stage` (or re-run) and wait until the run reaches `passed`.',
    ],
    solutionExplanation:
      'Enforcing gates stop defective code before Docker packaging begins. Fixing the flagged issue and retrying from the failed stage resumes the pipeline cleanly through deployment verification.',
    startTool: 'pipeline',
    initialSetup: {
      pipelineScenario: 'quality-gate-failure',
    },
  },
  {
    id: 'ch-11-successful-deployment',
    number: '11',
    title: 'Complete a successful deployment',
    category: 'cicd',
    difficulty: 'intermediate',
    estimatedMinutes: 9,
    requiredTools: ['pipeline', 'kubernetes'],
    learningObjective: 'Promote a green CI/CD artifact into the live Kubernetes cluster and verify rollout health.',
    scenario:
      'Run the full 10-stage delivery pipeline cleanly, promote the resulting image into the shared `mayur-lab` cluster, and verify that all replicas roll onto the new release version.',
    expectedOutcome:
      'Pipeline passes all stages, `Deploy to Playground` executes, and Kubernetes reaches Ready on the promoted version.',
    symptoms: [
      'The target release version has not yet been deployed from a green pipeline run.',
      'Both Pipeline and Kubernetes state stay synchronized through shared Lab events.',
    ],
    hints: [
      'Select the `Success` scenario (or fix any active failure) and run the pipeline to completion.',
      'Once status reads `passed`, click `Deploy to Playground` to trigger a Kubernetes rollout.',
      'Open Kubernetes Playground and confirm all pods run the promoted version with 0 pending.',
    ],
    solutionExplanation:
      'A passing CI run proves artifact quality, while `Deploy to Playground` executes the actual Kubernetes rollout and verifies replicas serve the new version cleanly.',
    startTool: 'pipeline',
    legacyId: 'k8s-rollout-v2',
    initialSetup: {
      pipelineScenario: 'success',
      replicas: 3,
    },
  },
  {
    id: 'ch-12-elevated-cpu',
    number: '12',
    title: 'Diagnose elevated CPU usage',
    category: 'monitoring',
    difficulty: 'intermediate',
    estimatedMinutes: 7,
    requiredTools: ['monitoring', 'terminal'],
    learningObjective: 'Spot threshold-crossing CPU alerts, acknowledge triage ownership, and inspect pod load.',
    scenario:
      'Sustained load is driving simulated CPU past warning thresholds. Open the Monitoring Dashboard, observe the CPU alert, acknowledge it to signal triage ownership, and investigate pod resource usage.',
    expectedOutcome:
      'High CPU is observed during the session, the alert is acknowledged, and you inspect metrics via CLI or bring CPU back below threshold.',
    symptoms: [
      'CPU utilization chart climbs above 75%.',
      'An unacknowledged `high-cpu` alert appears in the alert feed.',
    ],
    hints: [
      'Trigger the `Resource pressure` or `Traffic spike` scenario in Monitoring Dashboard.',
      'Click `Acknowledge` on the `high-cpu` alert to indicate active investigation.',
      'Open the Terminal and run `kubectl top pods` (or scale replicas in Kubernetes to lower per-pod CPU).',
    ],
    solutionExplanation:
      'Acknowledging an alert tells teammates someone is investigating, but it never fixes the underlying saturation. Pairing acknowledgment with `kubectl top pods` or scaling finds and removes the root cause.',
    startTool: 'monitoring',
    initialSetup: {
      monitoringScenario: 'resource-pressure',
    },
  },
  {
    id: 'ch-13-unavailable-replicas',
    number: '13',
    title: 'Recover unavailable replicas',
    category: 'monitoring',
    difficulty: 'intermediate',
    estimatedMinutes: 8,
    requiredTools: ['monitoring', 'kubernetes'],
    learningObjective: 'Correlate a replica-loss alert with Kubernetes pod health and verify automatic/manual recovery.',
    scenario:
      'A pod outage dropped available replicas below desired count. Observe the unavailable replica symptom and alert, restore healthy pod count in Kubernetes, and confirm the monitoring alert resolves automatically.',
    expectedOutcome:
      'Replica loss is seen during the session, all desired replicas return Ready, and monitoring alerts move to `resolved`.',
    symptoms: [
      '`ready < desired` inside `mayur-lab`.',
      'Monitoring raises an `unavailable-replicas` alert.',
    ],
    hints: [
      'Delete a pod in Kubernetes Playground (or select `Pod unavailable` in Monitoring) to observe the alert.',
      'Watch the ReplicaSet recreate a replacement pod—or recover failed readiness if a pod stays unready.',
      'Return to Monitoring and verify the alert is `resolved`, not merely `acknowledged`.',
    ],
    solutionExplanation:
      'Self-healing replaces deleted pods, while readiness recovery fixes stuck containers. An alert only resolves when `ready === desired` again—never simply by clicking Acknowledge.',
    startTool: 'monitoring',
    legacyId: 'k8s-delete-recover',
    initialSetup: {
      monitoringScenario: 'pod-unavailable',
      deleteOnePod: true,
    },
  },
  {
    id: 'ch-14-increasing-latency',
    number: '14',
    title: 'Resolve increasing application latency',
    category: 'monitoring',
    difficulty: 'advanced',
    estimatedMinutes: 10,
    requiredTools: ['monitoring', 'kubernetes'],
    learningObjective: 'Connect request queuing latency spikes to cluster capacity and verify recovery in time-series data.',
    scenario:
      'Response latency has crossed 300 ms and continues rising under demand. Observe the latency chart and alert, apply capacity or rollout mitigation in Kubernetes, and confirm latency falls below 250 ms with alerts resolved.',
    expectedOutcome:
      'Elevated latency (`>= 300 ms`) is observed during the session, mitigation is applied, latency drops below 250 ms, and alerts resolve.',
    symptoms: [
      'p95 latency line climbs sharply on the Monitoring SVG chart.',
      'Warning or critical `excessive-latency` alert is active.',
    ],
    hints: [
      'Run the `Traffic spike` or `Deployment regression` scenario inside Monitoring.',
      'Inspect whether load exceeds current replicas or if a rollout degraded service pods.',
      'Scale replicas upward (or roll back a bad release) and watch latency drop below 250 ms until the alert clears.',
    ],
    solutionExplanation:
      'Queueing latency spikes when fewer healthy pods serve incoming requests. Adding healthy replicas or rolling back a regressed version cuts saturation and clears the latency alert automatically.',
    startTool: 'monitoring',
    initialSetup: {
      monitoringScenario: 'traffic-spike',
    },
  },
  {
    id: 'ch-15-compare-configs',
    number: '15',
    title: 'Compare two infrastructure configurations',
    category: 'architecture',
    difficulty: 'foundation',
    estimatedMinutes: 6,
    requiredTools: ['architecture', 'aws-cost'],
    learningObjective: 'Contrast operational resilience, complexity, and cost across two cloud topologies side by side.',
    scenario:
      'Your team is deciding between a simple single-instance deployment and a segmented multi-AZ architecture. Compare two distinct topologies in Architecture Comparison and send one configuration to the Cost Estimator.',
    expectedOutcome:
      'Two distinct architectures are compared during the session, and a configuration handoff or pair selection is recorded.',
    symptoms: [
      'Stakeholders need trade-offs explained rather than a single diagram.',
      'Resilience and monthly spend move in opposite directions.',
    ],
    hints: [
      'Open Architecture Comparison and select two different presets (for example `Single Instance` vs. `Three-Tier AWS`).',
      'Review the comparison matrix for availability, blast radius, and operational complexity.',
      'Click `Estimate Cost` / handoff on one topology to carry consistent quantities into AWS Cost Estimator.',
    ],
    solutionExplanation:
      'Comparing topologies side by side with consistent resource handoff to the Cost Estimator exposes real trade-offs between blast radius, operational overhead, and illustrative monthly spend.',
    startTool: 'architecture',
    initialSetup: {
      infraPresetId: 'single-instance',
    },
  },
  {
    id: 'ch-16-reduce-cloud-bill',
    number: '16',
    title: 'Reduce an illustrative cloud bill within constraints',
    category: 'cost',
    difficulty: 'intermediate',
    estimatedMinutes: 9,
    requiredTools: ['aws-cost', 'architecture'],
    learningObjective: 'Right-size illustrative AWS spend drivers without violating mandatory high-availability requirements.',
    scenario:
      'The baseline Three-Tier AWS configuration exceeds the monthly illustrative budget. Lower the total monthly estimate to **$260/mo or less** while keeping **RDS Multi-AZ enabled** (`rdsMultiAz = true`).',
    expectedOutcome:
      'Configuration is edited during the session, `rdsMultiAz` stays enabled, and illustrative monthly spend drops below the baseline to `<= $260`.',
    symptoms: [
      'Default multi-AZ EC2, dual NAT Gateways, and storage push monthly spend well above $260.',
      'Disabling RDS Multi-AZ breaks the availability requirement.',
    ],
    hints: [
      'Inspect the largest line items in the Cost Estimator breakdown—compute instance types and NAT Gateways usually lead.',
      'Try downsizing EC2 instance type (e.g., `t3.small`) or replica count (`2`), reducing NAT Gateways from `2` to `1`, or trimming idle storage/logs.',
      'Double-check that `RDS Multi-AZ` remains switched ON while the total reads `<= $260/mo`.',
    ],
    solutionExplanation:
      'Real FinOps balances cost against resilience: right-sizing compute and trimming secondary NAT/storage drivers meets the illustrative $260 budget without sacrificing Multi-AZ database failover.',
    startTool: 'aws-cost',
    initialSetup: {
      infraPresetId: 'three-tier-aws',
      targetBudgetUsd: 260,
    },
  },
  {
    id: 'ch-17-single-point-of-failure',
    number: '17',
    title: 'Identify a single point of failure',
    category: 'architecture',
    difficulty: 'intermediate',
    estimatedMinutes: 8,
    requiredTools: ['architecture'],
    learningObjective: 'Trace failure propagation across single-AZ versus multi-AZ reference topologies.',
    scenario:
      'Inspect the failure-simulation path inside Architecture Comparison to pinpoint which component interrupts traffic during an instance, database, or Availability Zone failure, then contrast it against a resilient alternative.',
    expectedOutcome:
      'A failure/SPOF scenario is inspected and two topologies are compared side by side during the session.',
    symptoms: [
      'A single node or single-AZ dependency sits directly on the critical request path.',
      'Losing that dependency drops 100% of simulated traffic.',
    ],
    hints: [
      'Pick a simple preset like `Single Instance` and trigger a failure scenario (e.g., Instance or AZ outage).',
      'Inspect the highlighted SPOF warning and broken request path.',
      'Compare it side by side with `Three-Tier AWS` or `HA Multi-AZ` to verify redundancy eliminates that single point.',
    ],
    solutionExplanation:
      'Failure path inspection exposes single points of failure before traffic arrives—showing immediately how load balancers, multi-AZ compute, and Multi-AZ databases prevent total outages.',
    startTool: 'architecture',
    initialSetup: {
      infraPresetId: 'single-instance',
    },
  },
  {
    id: 'ch-18-deployment-regression',
    number: '18',
    title: 'Restore a healthy service after a deployment regression',
    category: 'incident',
    difficulty: 'advanced',
    estimatedMinutes: 12,
    requiredTools: ['monitoring', 'kubernetes', 'terminal'],
    learningObjective: 'Correlate a post-release alert back to Kubernetes, revert safely, and verify clean telemetry.',
    scenario:
      'A new deployment version shipped with a readiness regression, stalling pods and raising monitoring alerts. Confirm the regression symptoms, execute a rollback or readiness recovery, and confirm green cluster and resolved alerts.',
    expectedOutcome:
      'Regression failure is observed, rollback or readiness recovery runs, all desired pods are Ready, and alerts resolve.',
    symptoms: [
      'Monitoring flags deployment/readiness alerts after a release marker.',
      'Updated pods fail readiness checks and stall the rollout.',
    ],
    hints: [
      'Observe the alert inside Monitoring Dashboard and jump straight to Kubernetes Playground.',
      'Run `Rollback` (or `kubectl rollout undo deployment/web-app`) or fix readiness probes.',
      'Return to Monitoring to verify `ready === desired` and all alerts show `resolved`.',
    ],
    solutionExplanation:
      'Fast incident recovery prioritizes restoring healthy traffic first via rollback or probe recovery, then verifying telemetry returns to baseline before root-cause analysis.',
    startTool: 'monitoring',
    initialSetup: {
      monitoringScenario: 'deployment-regression',
      rolloutVersion: 'v2',
      rolloutFailReadiness: true,
    },
  },
  {
    id: 'ch-19-traffic-spike',
    number: '19',
    title: 'Resolve a simulated traffic spike',
    category: 'incident',
    difficulty: 'advanced',
    estimatedMinutes: 11,
    requiredTools: ['monitoring', 'kubernetes'],
    learningObjective: 'Absorb a sudden request surge by scaling horizontally and confirming alerts clear cleanly.',
    scenario:
      'An unexpected traffic burst pushed RPS, CPU, and latency above threshold. Confirm the spike inside Monitoring, scale `deployment/web-app` to at least 5 healthy replicas, and verify alerts resolve.',
    expectedOutcome:
      'Traffic spike alert observed, deployment scaled up (`>= 5` replicas above starting count), all pods Ready, and alerts resolved.',
    symptoms: [
      'RPS, CPU, and response latency jump simultaneously.',
      'Monitoring fires `high-cpu` and/or `excessive-latency` alerts.',
    ],
    hints: [
      'Confirm the `Traffic spike` scenario is active in Monitoring Dashboard.',
      'Scale `web-app` to 5 or 6 replicas in Kubernetes Playground (or via `kubectl scale`).',
      'Watch all replicas turn Ready and verify alerts move from active to `resolved`.',
    ],
    solutionExplanation:
      'Horizontal scaling distributes incoming requests across more Ready pods, lowering per-pod CPU and queue latency until threshold-based alerts automatically clear.',
    startTool: 'monitoring',
    initialSetup: {
      monitoringScenario: 'traffic-spike',
      replicas: 3,
      nodeCapacity: 5,
    },
  },
  {
    id: 'ch-20-end-to-end-recovery',
    number: '20',
    title: 'Complete an end-to-end deployment and recovery exercise',
    category: 'incident',
    difficulty: 'advanced',
    estimatedMinutes: 15,
    requiredTools: ['pipeline', 'kubernetes', 'monitoring', 'terminal'],
    learningObjective: 'Execute the full software delivery and incident recovery loop across all core Lab simulations.',
    scenario:
      'Close the entire engineering loop: pass the CI/CD pipeline, promote the release to Kubernetes, observe a simulated incident (readiness failure, pod outage, or traffic spike), verify state via CLI or cluster controls, and recover until every alert resolves.',
    expectedOutcome:
      'Full multi-step proof: green pipeline run + deployed to Kubernetes + incident observed + recovery executed + healthy cluster + resolved alerts.',
    symptoms: [
      'Requires coordinating CI/CD, Kubernetes, Monitoring, and Terminal inside a single isolated challenge session.',
      'Skipping any single phase keeps the checklist incomplete.',
    ],
    hints: [
      'Phase 1: In Pipeline Simulator, finish a green run (fix the failure if present) and click `Deploy to Playground`.',
      'Phase 2: Trigger an incident in Kubernetes or Monitoring (e.g., failed readiness, pod delete, or traffic spike) and inspect with `kubectl`.',
      'Phase 3: Recover readiness, scale, or roll back until `ready === desired`, `pending === 0`, and all Monitoring alerts read `resolved`.',
    ],
    solutionExplanation:
      'Production DevOps spans one connected loop: automated gates verify code before rollout, observability catches regressions early, CLI/cluster tools guide triage, and recovery restores SLOs.',
    startTool: 'pipeline',
    initialSetup: {
      pipelineScenario: 'quality-gate-failure',
      replicas: 3,
      nodeCapacity: 5,
    },
  },
] as const

export function getChallengeById(id: string): ChallengeDefinition | undefined {
  return CHALLENGE_REGISTRY.find((ch) => ch.id === id)
}

export function getChallengesByCategory(category: ChallengeCategory): ChallengeDefinition[] {
  return CHALLENGE_REGISTRY.filter((ch) => ch.category === category)
}

export function getChallengesForTool(toolId: LabToolId): ChallengeDefinition[] {
  return CHALLENGE_REGISTRY.filter((ch) => ch.requiredTools.includes(toolId))
}

export function migrateLegacyChallengeIds(legacyIds: readonly string[]): string[] {
  const out = new Set<string>()
  for (const id of legacyIds) {
    const mapped = LEGACY_CHALLENGE_ID_MAP[id]
    if (mapped) {
      out.add(mapped)
    } else if (CHALLENGE_REGISTRY.some((ch) => ch.id === id)) {
      out.add(id)
    }
  }
  return Array.from(out)
}
