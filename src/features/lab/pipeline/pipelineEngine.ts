import type {
  LabEventType,
  PipelineFixId,
  PipelineRunRecord,
  PipelineScenarioId,
  PipelineStageId,
  PipelineStageState,
  PipelineStageStatus,
  PipelineState,
  SharedLabEvent,
} from '../shared/labTypes.ts'
import type { PodVersion } from '../shared/simulationTypes.ts'

export const MAX_PIPELINE_HISTORY = 20

export interface PipelineScenarioMeta {
  id: PipelineScenarioId
  label: string
  shortLabel: string
  category: 'healthy' | 'failure' | 'recovery'
  description: string
  expectedOutcome: string
  failingStageId?: PipelineStageId
  requiredFixId?: PipelineFixId
  defaultBranch: PipelineState['branch']
}

export interface PipelineFixMeta {
  id: PipelineFixId
  stageId: PipelineStageId
  label: string
  summary: string
  diffSnippet: string
  explanation: string
}

export const PIPELINE_FIX_META: Record<PipelineFixId, PipelineFixMeta> = {
  'fix-unit-test': {
    id: 'fix-unit-test',
    stageId: 'unit-tests',
    label: 'Fix failing unit assertion',
    summary: 'Update price formatting expectation in CheckoutSummary.test.ts to handle zero-discount rows.',
    diffSnippet: `- expect(formatTotal(100, 0)).toBe('$100')\n+ expect(formatTotal(100, 0)).toBe('$100.00')`,
    explanation:
      'Simulated regression test mismatch: the UI helper intentionally returns two decimal places. Fixing the test expectation restores deterministic CI checks without masking real bugs.',
  },
  'fix-quality-gate': {
    id: 'fix-quality-gate',
    stageId: 'quality-checks',
    label: 'Resolve SonarQube Quality Gate issues',
    summary: 'Add missing unit coverage and eliminate the high-severity code smell flagged in the PR diff.',
    diffSnippet: `- if (token == userToken) { ... }\n+ if (timingSafeEqual(token, userToken)) { ... }\n+ // +8.4% test coverage on new code (84.2% >= 80% gate)`,
    explanation:
      'In Mayur\'s DevSecOps on EKS project, SonarQube (/sonarqube-webhook/) is the enforcing quality gate that halts broken releases before container packaging.',
  },
  'patch-dependency': {
    id: 'patch-dependency',
    stageId: 'dependency-checks',
    label: 'Upgrade vulnerable dependency',
    summary: 'Bump transitive archive parser from 2.4.1 to 2.4.5 to remediate a simulated CRITICAL CVE.',
    diffSnippet: `- "sim-archive-lib": "2.4.1"  # CRITICAL (simulated)\n+ "sim-archive-lib": "2.4.5"  # Patched`,
    explanation:
      'While the verified EKS project archived OWASP Dependency-Check and Trivy FS (trivyfs.txt) as audit reports, teams often promote CRITICAL CVEs to a blocking gate as demonstrated here.',
  },
  'fix-dockerfile': {
    id: 'fix-dockerfile',
    stageId: 'container-build',
    label: 'Fix multi-stage Dockerfile COPY path',
    summary: 'Point the nginx:stable-alpine stage to Vite\'s /app/dist output instead of stale /app/build.',
    diffSnippet: `- COPY --from=builder /app/build /usr/share/nginx/html\n+ COPY --from=builder /app/dist /usr/share/nginx/html`,
    explanation:
      'Vite emits production assets to dist/ inside the node:20-alpine builder stage. Matching the COPY path keeps the nginx:stable-alpine runtime image minimal and working.',
  },
  'refresh-registry-auth': {
    id: 'refresh-registry-auth',
    stageId: 'registry',
    label: 'Refresh Docker Hub scoped credential',
    summary: 'Rotate the expired push access token stored in Jenkins credentials (docker-hub-creds).',
    diffSnippet: `- DOCKER_TOKEN=dckr_pat_expired_**** (401 Unauthorized)\n+ DOCKER_TOKEN=dckr_pat_rotated_**** (push:write scoped)`,
    explanation:
      'Scoped registry tokens expire on rotation schedules. Refreshing the credential inside CI storage restores artifact push without hardcoding secrets in Git.',
  },
  'fix-readiness-probe': {
    id: 'fix-readiness-probe',
    stageId: 'verification',
    label: 'Fix readinessProbe endpoint path',
    summary: 'Align Kubernetes readinessProbe HTTP path with the Nginx health route (/healthz -> 200 OK).',
    diffSnippet: `- httpGet: { path: /api/ready-v2, port: 80 } # 404\n+ httpGet: { path: /healthz, port: 80 }      # 200 OK`,
    explanation:
      'When a readiness probe points to a nonexistent path, pods stay Running 0/1 and Service traffic never shifts to them. Correcting the probe restores safe rollout verification.',
  },
}

export const PIPELINE_SCENARIO_META: Record<PipelineScenarioId, PipelineScenarioMeta> = {
  success: {
    id: 'success',
    label: 'Clean Release (Success)',
    shortLabel: 'Success',
    category: 'healthy',
    description: 'All 10 stages pass cleanly and unlock Deploy to Playground for the target version.',
    expectedOutcome: 'Green run ready to promote to mayur-lab / demo / web-app.',
    defaultBranch: 'main',
  },
  'unit-test-failure': {
    id: 'unit-test-failure',
    label: 'Unit Test Failure',
    shortLabel: 'Unit Test Fail',
    category: 'failure',
    description: 'Stage 03 fails on a deterministic assertion mismatch, blocking all downstream stages.',
    expectedOutcome: 'Retry fails again until you apply the unit test fix first.',
    failingStageId: 'unit-tests',
    requiredFixId: 'fix-unit-test',
    defaultBranch: 'release/v2',
  },
  'quality-gate-failure': {
    id: 'quality-gate-failure',
    label: 'Quality Gate Failure',
    shortLabel: 'Quality Gate Fail',
    category: 'failure',
    description: 'Stage 04 (SonarQube webhook gate) blocks release due to coverage shortfall and code smell.',
    expectedOutcome: 'Matches the real enforcing gate from DevSecOps on EKS. Fix and retry to pass.',
    failingStageId: 'quality-checks',
    requiredFixId: 'fix-quality-gate',
    defaultBranch: 'release/v2',
  },
  'dependency-policy-failure': {
    id: 'dependency-policy-failure',
    label: 'Dependency Policy Failure',
    shortLabel: 'Dependency Fail',
    category: 'failure',
    description: 'Stage 05 enforces a simulated CRITICAL CVE policy on OWASP / Trivy FS output.',
    expectedOutcome: 'Patch the simulated vulnerable dependency before retrying stage 05.',
    failingStageId: 'dependency-checks',
    requiredFixId: 'patch-dependency',
    defaultBranch: 'release/v2',
  },
  'container-build-failure': {
    id: 'container-build-failure',
    label: 'Container Build Failure',
    shortLabel: 'Docker Fail',
    category: 'failure',
    description: 'Stage 06 fails during the two-stage Dockerfile build because /app/build is missing.',
    expectedOutcome: 'Update COPY source to /app/dist so nginx:stable-alpine packages cleanly.',
    failingStageId: 'container-build',
    requiredFixId: 'fix-dockerfile',
    defaultBranch: 'release/v2',
  },
  'registry-failure': {
    id: 'registry-failure',
    label: 'Registry Auth Failure',
    shortLabel: 'Registry Fail',
    category: 'failure',
    description: 'Stage 08 fails pushing the validated image to Docker Hub due to an expired credential.',
    expectedOutcome: 'Refresh the scoped registry token in CI before retrying push.',
    failingStageId: 'registry',
    requiredFixId: 'refresh-registry-auth',
    defaultBranch: 'release/v2',
  },
  'readiness-failure': {
    id: 'readiness-failure',
    label: 'Readiness Smoke Failure',
    shortLabel: 'Readiness Fail',
    category: 'failure',
    description: 'Stage 10 fails smoke verification because the readinessProbe returns HTTP 404.',
    expectedOutcome: 'Fix the probe path to pass verification — or test a failing rollout directly in K8s.',
    failingStageId: 'verification',
    requiredFixId: 'fix-readiness-probe',
    defaultBranch: 'hotfix/readiness',
  },
  rollback: {
    id: 'rollback',
    label: 'Rollback Release',
    shortLabel: 'Rollback',
    category: 'recovery',
    description: 'Skips rebuild stages and prepares to roll web-app back to the previous healthy revision.',
    expectedOutcome: 'Unlocks Rollback action targeting mayur-lab / demo / web-app.',
    defaultBranch: 'hotfix/readiness',
  },
}

interface StageTemplate {
  id: PipelineStageId
  index: number
  name: string
  origin: 'project-verified' | 'educational-stage'
  durationSec: number
  inputs: (state: { branch: string; revisionSha: string; imageTag: string; releaseVersion: PodVersion }) => string[]
  outputs: (state: { branch: string; revisionSha: string; imageTag: string; releaseVersion: PodVersion }) => string[]
  explanation: string
  passLogs: (state: { branch: string; revisionSha: string; imageTag: string; releaseVersion: PodVersion }) => string[]
}

const STAGE_TEMPLATES: readonly StageTemplate[] = [
  {
    id: 'source',
    index: 0,
    name: '01 Source',
    origin: 'project-verified',
    durationSec: 1,
    inputs: ({ branch }) => [`git://github.com/mayurpatil0708/devsecops-netflix@${branch}`, 'Webhook trigger event'],
    outputs: ({ revisionSha }) => [`Checked-out workspace @ ${revisionSha}`, 'Build metadata manifest'],
    explanation:
      'Project-verified stage: Jenkins checks out the configured GitHub branch and resolves the commit revision before running CI tooling.',
    passLogs: ({ branch, revisionSha }) => [
      `[sim] Cloning repository branch "${branch}" (shallow depth=1)...`,
      `[sim] HEAD is now at ${revisionSha} (release metadata verified).`,
      '[sim] Scoped Jenkins credentials bound without exposing secrets.',
    ],
  },
  {
    id: 'build',
    index: 1,
    name: '02 Build',
    origin: 'educational-stage',
    durationSec: 2,
    inputs: ({ revisionSha }) => [`Source tree @ ${revisionSha}`, 'package.json & lockfile', 'NodeJS 20 runtime'],
    outputs: () => ['dist/ static bundle', 'Type-check & build summary'],
    explanation:
      'Educational stage: illustrates compiling and bundling a frontend app before containerization (the real project also builds inside its multi-stage Dockerfile).',
    passLogs: ({ releaseVersion }) => [
      '[sim] Installing locked dependencies with deterministic cache...',
      `[sim] Compiling Vite React bundle for release ${releaseVersion}...`,
      '[sim] Output ready in dist/ (simulated size: 412 kB gzipped).',
    ],
  },
  {
    id: 'unit-tests',
    index: 2,
    name: '03 Unit Tests',
    origin: 'educational-stage',
    durationSec: 2,
    inputs: () => ['Compiled test suite', 'Deterministic fixture dataset'],
    outputs: () => ['junit-results.xml (simulated)', 'Coverage lcov report (84.2%)'],
    explanation:
      'Educational stage: demonstrates running fast unit checks to catch logic regressions before slower security scans and image builds.',
    passLogs: () => [
      '[sim] Running 48 unit specs across 9 test files...',
      '[sim] 48 passed, 0 failed (simulated duration: 1.8s).',
      '[sim] Coverage report generated for quality analysis (84.2%).',
    ],
  },
  {
    id: 'quality-checks',
    index: 3,
    name: '04 Quality Checks',
    origin: 'project-verified',
    durationSec: 3,
    inputs: ({ revisionSha }) => [`Workspace @ ${revisionSha}`, 'sonar-token credential', 'lcov coverage report'],
    outputs: () => ['SonarQube Quality Gate: PASSED', 'Webhook payload (/sonarqube-webhook/)'],
    explanation:
      'Project-verified enforcing gate: SonarQube runs static analysis and blocks the Jenkins pipeline via /sonarqube-webhook/ if the Quality Gate fails.',
    passLogs: ({ revisionSha }) => [
      `[sim] Submitting analysis for commit ${revisionSha} to SonarQube...`,
      '[sim] Waiting for /sonarqube-webhook/ quality gate decision...',
      '[sim] Quality Gate status: OK (0 blockers, 84.2% new code coverage).',
    ],
  },
  {
    id: 'dependency-checks',
    index: 4,
    name: '05 Dependency Checks',
    origin: 'project-verified',
    durationSec: 2,
    inputs: () => ['package-lock.json', 'Project workspace filesystem'],
    outputs: () => ['OWASP Dependency-Check HTML report', 'trivyfs.txt audit artifact'],
    explanation:
      'Project-verified scan stage: runs OWASP Dependency-Check and `trivy fs .` producing audit reports (trivyfs.txt). In the real project these were emailed as reports; the failure scenario models enforcing a strict CVE policy.',
    passLogs: () => [
      '[sim] Running OWASP Dependency-Check against third-party packages...',
      '[sim] Running `trivy fs . --format table -o trivyfs.txt`...',
      '[sim] 0 CRITICAL / 0 HIGH policy violations found (report archived).',
    ],
  },
  {
    id: 'container-build',
    index: 5,
    name: '06 Container Build',
    origin: 'project-verified',
    durationSec: 3,
    inputs: ({ imageTag }) => ['Two-stage Dockerfile', 'dist/ production assets', `Target tag: ${imageTag}`],
    outputs: ({ imageTag }) => [`Local image ${imageTag}`, 'Layer digest sha256:sim8f4c...'],
    explanation:
      'Project-verified stage: two-stage Dockerfile builds inside node:20-alpine and copies only dist/ into nginx:stable-alpine so build tools stay out of runtime.',
    passLogs: ({ imageTag }) => [
      '[sim] Stage 1/2: FROM node:20-alpine AS builder — npm run build complete.',
      '[sim] Stage 2/2: FROM nginx:stable-alpine — COPY /app/dist -> /usr/share/nginx/html.',
      `[sim] Successfully tagged ${imageTag} (simulated image: 44 MB).`,
    ],
  },
  {
    id: 'image-validation',
    index: 6,
    name: '07 Image Validation',
    origin: 'project-verified',
    durationSec: 2,
    inputs: ({ imageTag }) => [`Local image ${imageTag}`, 'Trivy vulnerability DB snapshot'],
    outputs: () => ['trivyimage.txt scan report', 'Runtime OS layer summary'],
    explanation:
      'Project-verified stage: runs `trivy image` against the final nginx:stable-alpine container image and outputs trivyimage.txt before registry promotion.',
    passLogs: ({ imageTag }) => [
      `[sim] Executing \`trivy image ${imageTag} -o trivyimage.txt\`...`,
      '[sim] Scanned Alpine runtime packages and Nginx layer binaries.',
      '[sim] No blocking runtime vulnerabilities detected (simulated report saved).',
    ],
  },
  {
    id: 'registry',
    index: 7,
    name: '08 Registry',
    origin: 'project-verified',
    durationSec: 2,
    inputs: ({ imageTag }) => [`Validated image ${imageTag}`, 'docker-hub-creds (scoped token)'],
    outputs: ({ imageTag }) => [`docker.io/${imageTag}`, 'Immutable manifest digest'],
    explanation:
      'Project-verified stage: authenticates with scoped Docker Hub credentials and pushes the scanned image tag so EKS worker nodes can pull it.',
    passLogs: ({ imageTag }) => [
      '[sim] Authenticating to Docker Hub with scoped CI token...',
      `[sim] Pushing layers for docker.io/${imageTag}...`,
      '[sim] Digest pushed: sha256:sim3a91e4c7 (simulated).',
    ],
  },
  {
    id: 'deployment',
    index: 8,
    name: '09 Deployment',
    origin: 'project-verified',
    durationSec: 2,
    inputs: ({ imageTag, releaseVersion }) => [
      'Kubernetes/deployment.yml',
      'Kubernetes/service.yml',
      `Image ${imageTag} (${releaseVersion})`,
    ],
    outputs: ({ releaseVersion }) => [
      `Target: mayur-lab / demo / web-app (${releaseVersion})`,
      'Ready for shared Playground handoff',
    ],
    explanation:
      'Project-verified stage: applies Kubernetes manifests (`kubectl apply`) onto the Terraform-provisioned EKS cluster without modifying cluster IAM or VPC state.',
    passLogs: ({ imageTag, releaseVersion }) => [
      '[sim] Preparing `kubectl apply -f deployment.yml -f service.yml`...',
      `[sim] Updated spec.template.spec.containers[0].image -> ${imageTag}`,
      `[sim] Release ${releaseVersion} staged for promotion to mayur-lab / demo.`,
    ],
  },
  {
    id: 'verification',
    index: 9,
    name: '10 Verification',
    origin: 'educational-stage',
    durationSec: 1,
    inputs: ({ releaseVersion }) => [`Service web-service (${releaseVersion})`, 'readinessProbe HTTP /healthz'],
    outputs: () => ['Smoke check status: 200 OK', 'Deployment promotion unlocked'],
    explanation:
      'Educational stage: verifies post-deploy readiness smoke checks and HTTP responses before declaring the release healthy or triggering rollback.',
    passLogs: ({ releaseVersion }) => [
      '[sim] Probing GET http://web-service.demo.svc/healthz ...',
      `[sim] HTTP 200 OK — release ${releaseVersion} responding (simulated p95: 48ms).`,
      '[sim] Pipeline green. Ready to promote to Kubernetes Playground.',
    ],
  },
] as const

const ROLLBACK_SKIPPED_STAGE_IDS = new Set<PipelineStageId>([
  'build',
  'unit-tests',
  'quality-checks',
  'dependency-checks',
  'container-build',
  'image-validation',
])

const FAILURE_MESSAGES: Record<
  Exclude<PipelineScenarioId, 'success' | 'rollback'>,
  { stageId: PipelineStageId; fixId: PipelineFixId; reason: string; logs: string[]; retryFailLogs: string[] }
> = {
  'unit-test-failure': {
    stageId: 'unit-tests',
    fixId: 'fix-unit-test',
    reason: 'AssertionError in CheckoutSummary.test.ts: expected "$100" but received "$100.00".',
    logs: [
      '[sim] Running 48 unit specs across 9 test files...',
      '[sim] FAIL src/components/CheckoutSummary.test.ts',
      '[sim]   Expected: "$100"',
      '[sim]   Received: "$100.00"',
      '[sim] 47 passed, 1 failed — halting downstream stages.',
    ],
    retryFailLogs: [
      '[sim] Retrying stage 03 Unit Tests with unchanged source...',
      '[sim] FAIL src/components/CheckoutSummary.test.ts — identical assertion mismatch.',
      '[sim] Action required: apply the unit test fix before retrying again.',
    ],
  },
  'quality-gate-failure': {
    stageId: 'quality-checks',
    fixId: 'fix-quality-gate',
    reason: 'SonarQube Quality Gate FAILED: new-code coverage 71.6% (< 80%) and 1 high-severity smell.',
    logs: [
      '[sim] Waiting for /sonarqube-webhook/ quality gate result...',
      '[sim] Quality Gate status: ERROR (enforcing gate blocked pipeline)',
      '[sim]   • New Code Coverage: 71.6% (required >= 80.0%)',
      '[sim]   • Security Hotspot / Smell: non-constant-time token compare',
      '[sim] Downstream packaging stages blocked until remediated.',
    ],
    retryFailLogs: [
      '[sim] Re-querying SonarQube Quality Gate on unchanged commit...',
      '[sim] Quality Gate status: ERROR — 71.6% coverage still below 80.0% threshold.',
      '[sim] Action required: resolve the SonarQube findings before retrying.',
    ],
  },
  'dependency-policy-failure': {
    stageId: 'dependency-checks',
    fixId: 'patch-dependency',
    reason: 'Policy blocked: sim-archive-lib@2.4.1 matches simulated CRITICAL CVE-2025-00042.',
    logs: [
      '[sim] Running OWASP Dependency-Check & `trivy fs .`...',
      '[sim] FOUND 1 CRITICAL vulnerability in simulated lockfile:',
      '[sim]   • sim-archive-lib@2.4.1 (fixed in 2.4.5) — CVE-2025-00042 (simulated)',
      '[sim] Policy mode: FAIL on CRITICAL (report written to trivyfs.txt).',
      '[sim] Note: real EKS project logged audit reports; this scenario models a blocking policy.',
    ],
    retryFailLogs: [
      '[sim] Re-scanning unchanged package-lock.json...',
      '[sim] CRITICAL CVE-2025-00042 still present in sim-archive-lib@2.4.1.',
      '[sim] Action required: upgrade sim-archive-lib to 2.4.5 before retrying.',
    ],
  },
  'container-build-failure': {
    stageId: 'container-build',
    fixId: 'fix-dockerfile',
    reason: 'COPY failed: stat /app/build: file does not exist in builder stage.',
    logs: [
      '[sim] Stage 1/2: FROM node:20-alpine AS builder — emitted /app/dist.',
      '[sim] Stage 2/2: FROM nginx:stable-alpine',
      '[sim]   STEP COPY --from=builder /app/build /usr/share/nginx/html',
      '[sim] ERROR: COPY failed — path "/app/build" not found in builder stage.',
    ],
    retryFailLogs: [
      '[sim] Retrying docker build with identical Dockerfile...',
      '[sim] ERROR: COPY --from=builder /app/build still missing (Vite writes to /app/dist).',
      '[sim] Action required: fix the Dockerfile COPY path before retrying.',
    ],
  },
  'registry-failure': {
    stageId: 'registry',
    fixId: 'refresh-registry-auth',
    reason: 'Docker Hub rejected push: HTTP 401 Unauthorized (scoped access token expired).',
    logs: [
      '[sim] Authenticating to Docker Hub with Jenkins credential "docker-hub-creds"...',
      '[sim] WARNING: Token expiry timestamp exceeded.',
      '[sim] ERROR: denied — requested access to repository denied (401 Unauthorized).',
      '[sim] Deployment stage blocked until image is pushed to registry.',
    ],
    retryFailLogs: [
      '[sim] Retrying registry push using same expired token...',
      '[sim] ERROR: HTTP 401 Unauthorized — push rejected again.',
      '[sim] Action required: refresh the scoped Docker Hub token before retrying.',
    ],
  },
  'readiness-failure': {
    stageId: 'verification',
    fixId: 'fix-readiness-probe',
    reason: 'Readiness smoke check failed: GET /api/ready-v2 returned HTTP 404 (expected 200).',
    logs: [
      '[sim] Probing GET http://web-service.demo.svc/api/ready-v2 ...',
      '[sim] Attempt 1/3: HTTP 404 Not Found',
      '[sim] Attempt 2/3: HTTP 404 Not Found',
      '[sim] Attempt 3/3: HTTP 404 Not Found — readiness gate failed.',
      '[sim] Tip: fix the probe path here or test a stalled rollout inside Kubernetes Playground.',
    ],
    retryFailLogs: [
      '[sim] Retrying smoke check against GET /api/ready-v2 ...',
      '[sim] HTTP 404 Not Found — readinessProbe path is still misconfigured.',
      '[sim] Action required: update readinessProbe path to /healthz before retrying.',
    ],
  },
}

function deterministicHashHex(seed: string): string {
  let hash = 2166136261
  for (let i = 0; i < seed.length; i += 1) {
    hash ^= seed.charCodeAt(i)
    hash = Math.imul(hash, 16777619)
  }
  return (hash >>> 0).toString(16).padStart(8, '0').slice(0, 7)
}

function computeArtifactMeta(
  branch: PipelineState['branch'],
  releaseVersion: PodVersion,
  scenario: PipelineScenarioId,
  runCounter: number,
): { revisionSha: string; imageTag: string } {
  const revisionSha = deterministicHashHex(`${branch}:${releaseVersion}:${scenario}:${runCounter}`)
  const imageTag = `mayurpatil/web-app:${releaseVersion}-${revisionSha}`
  return { revisionSha, imageTag }
}

function buildIdleStages(
  branch: PipelineState['branch'],
  releaseVersion: PodVersion,
  revisionSha: string,
  imageTag: string,
): PipelineStageState[] {
  const ctx = { branch, releaseVersion, revisionSha, imageTag }
  return STAGE_TEMPLATES.map((tpl) => ({
    id: tpl.id,
    index: tpl.index,
    name: tpl.name,
    origin: tpl.origin,
    status: 'idle' as PipelineStageStatus,
    elapsedSec: 0,
    durationSec: tpl.durationSec,
    logs: [],
    inputs: tpl.inputs(ctx),
    outputs: tpl.outputs(ctx),
    explanation: tpl.explanation,
  }))
}

function upsertHistoryRecord(
  history: PipelineRunRecord[],
  record: PipelineRunRecord,
): PipelineRunRecord[] {
  const idx = history.findIndex((item) => item.runId === record.runId)
  const next =
    idx >= 0
      ? history.map((item, i) => (i === idx ? record : item))
      : [...history, record]
  return next.slice(-MAX_PIPELINE_HISTORY)
}

function getFailureSpec(scenario: PipelineScenarioId) {
  if (scenario === 'success' || scenario === 'rollback') return null
  return FAILURE_MESSAGES[scenario]
}

function sumElapsed(stages: PipelineStageState[]): number {
  return stages.reduce((acc, s) => acc + s.elapsedSec, 0)
}

function resolveStageComplete(
  state: PipelineState,
  stageIndex: number,
  isRetry: boolean,
  simTime: number,
): PipelineState {
  const stage = state.stages[stageIndex]
  const tpl = STAGE_TEMPLATES[stageIndex]
  if (!stage || !tpl) return state

  const ctx = {
    branch: state.branch,
    releaseVersion: state.releaseVersion,
    revisionSha: state.revisionSha,
    imageTag: state.imageTag,
  }

  // Handle rollback skipped stages
  if (state.scenario === 'rollback' && ROLLBACK_SKIPPED_STAGE_IDS.has(stage.id)) {
    const nextStages = state.stages.map((s, idx) => {
      if (idx === stageIndex) {
        return {
          ...s,
          status: 'skipped' as PipelineStageStatus,
          elapsedSec: 0,
          logs: [`[sim] Skipped during rollback — reusing verified previous release artifact.`],
          outputs: ['Skipped (rollback reuses prior healthy image)'],
        }
      }
      if (idx === stageIndex + 1) {
        return {
          ...s,
          status: 'running' as PipelineStageStatus,
          elapsedSec: 0,
        }
      }
      return s
    })
    return {
      ...state,
      stages: nextStages,
      activeStageIndex: stageIndex + 1,
      totalElapsedSec: sumElapsed(nextStages),
    }
  }

  const failureSpec = getFailureSpec(state.scenario)
  const shouldFail =
    failureSpec !== null &&
    failureSpec.stageId === stage.id &&
    !state.appliedFixes.includes(failureSpec.fixId)

  if (shouldFail && failureSpec) {
    const fixMeta = PIPELINE_FIX_META[failureSpec.fixId]
    const nextStages = state.stages.map((s, idx) => {
      if (idx === stageIndex) {
        return {
          ...s,
          status: 'failed' as PipelineStageStatus,
          elapsedSec: s.durationSec,
          failureReason: failureSpec.reason,
          requiredFix: failureSpec.fixId,
          fixLabel: fixMeta.label,
          logs: isRetry
            ? [...s.logs, ...failureSpec.retryFailLogs]
            : [...failureSpec.logs],
        }
      }
      if (idx > stageIndex) {
        return {
          ...s,
          status: 'blocked' as PipelineStageStatus,
          elapsedSec: 0,
          logs:
            s.logs.length > 0
              ? s.logs
              : [`[sim] Blocked because upstream stage "${stage.name}" failed.`],
        }
      }
      return s
    })

    const totalElapsedSec = sumElapsed(nextStages)
    const runRecord: PipelineRunRecord = {
      runId: state.currentRunId ?? `run-${String(state.runCounter).padStart(3, '0')}`,
      branch: state.branch,
      releaseVersion: state.releaseVersion,
      imageTag: state.imageTag,
      revisionSha: state.revisionSha,
      scenario: state.scenario,
      status: 'failed',
      totalDurationSec: totalElapsedSec,
      failedStageId: stage.id,
      deployedToK8s: false,
      startedAtTick: Math.max(0, simTime - totalElapsedSec),
    }

    return {
      ...state,
      runStatus: 'failed',
      stages: nextStages,
      activeStageIndex: stageIndex,
      totalElapsedSec,
      deployedFromCurrentRun: false,
      history: upsertHistoryRecord(state.history, runRecord),
    }
  }

  // Stage passes!
  const fixNote =
    failureSpec && failureSpec.stageId === stage.id && state.appliedFixes.includes(failureSpec.fixId)
      ? [`[sim] Verified fix applied: ${PIPELINE_FIX_META[failureSpec.fixId].label}.`]
      : []

  const rollbackNote =
    state.scenario === 'rollback' && stage.id === 'deployment'
      ? ['[sim] Rollback plan ready: trigger `kubectl rollout undo deployment/web-app` in Playground.']
      : state.scenario === 'rollback' && stage.id === 'verification'
        ? ['[sim] Previous revision health metadata verified — ready for rollback handoff.']
        : []

  const isLastStage = stageIndex >= state.stages.length - 1
  const nextStages = state.stages.map((s, idx) => {
    if (idx === stageIndex) {
      return {
        ...s,
        status: 'passed' as PipelineStageStatus,
        elapsedSec: s.durationSec,
        failureReason: undefined,
        logs: [...(isRetry ? [...s.logs] : []), ...fixNote, ...tpl.passLogs(ctx), ...rollbackNote],
      }
    }
    if (!isLastStage && idx === stageIndex + 1) {
      return {
        ...s,
        status: 'running' as PipelineStageStatus,
        elapsedSec: 0,
        logs: [],
      }
    }
    return s
  })

  const totalElapsedSec = sumElapsed(nextStages)

  if (isLastStage) {
    const runRecord: PipelineRunRecord = {
      runId: state.currentRunId ?? `run-${String(state.runCounter).padStart(3, '0')}`,
      branch: state.branch,
      releaseVersion: state.releaseVersion,
      imageTag: state.imageTag,
      revisionSha: state.revisionSha,
      scenario: state.scenario,
      status: 'passed',
      totalDurationSec: totalElapsedSec,
      deployedToK8s: state.deployedFromCurrentRun,
      startedAtTick: Math.max(0, simTime - totalElapsedSec),
    }
    return {
      ...state,
      runStatus: 'passed',
      stages: nextStages,
      activeStageIndex: stageIndex,
      totalElapsedSec,
      history: upsertHistoryRecord(state.history, runRecord),
    }
  }

  return {
    ...state,
    stages: nextStages,
    activeStageIndex: stageIndex + 1,
    totalElapsedSec,
  }
}

export type PipelineAction =
  | { type: 'SET_BRANCH'; branch: PipelineState['branch'] }
  | { type: 'SET_VERSION'; version: PodVersion }
  | { type: 'SET_SCENARIO'; scenario: PipelineScenarioId }
  | { type: 'RUN_PIPELINE' }
  | { type: 'TICK_PIPELINE'; simTime?: number }
  | { type: 'PAUSE_PIPELINE' }
  | { type: 'RESUME_PIPELINE' }
  | { type: 'CANCEL_PIPELINE' }
  | { type: 'APPLY_FIX'; fixId: PipelineFixId }
  | { type: 'RETRY_FAILED_STAGE' }
  | { type: 'MARK_DEPLOYED'; simTime?: number }
  | { type: 'RESET_PIPELINE' }
  | { type: 'HYDRATE_PIPELINE'; state: PipelineState }

export function createInitialPipelineState(): PipelineState {
  const branch: PipelineState['branch'] = 'main'
  const releaseVersion: PodVersion = 'v2'
  const scenario: PipelineScenarioId = 'success'
  const { revisionSha, imageTag } = computeArtifactMeta(branch, releaseVersion, scenario, 0)
  return {
    pipelineName: 'web-app-devsecops',
    branch,
    releaseVersion,
    scenario,
    runStatus: 'idle',
    currentRunId: null,
    activeStageIndex: -1,
    revisionSha,
    imageTag,
    appliedFixes: [],
    stages: buildIdleStages(branch, releaseVersion, revisionSha, imageTag),
    history: [],
    totalElapsedSec: 0,
    deployedFromCurrentRun: false,
    runCounter: 0,
  }
}

export function canDeployPipeline(state: PipelineState): boolean {
  if (state.runStatus !== 'passed') return false
  if (state.stages.length !== STAGE_TEMPLATES.length) return false
  const everyTerminalOk = state.stages.every(
    (s) => s.status === 'passed' || s.status === 'skipped',
  )
  const deploymentOk = state.stages.some(
    (s) => s.id === 'deployment' && s.status === 'passed',
  )
  const verificationOk = state.stages.some(
    (s) => s.id === 'verification' && s.status === 'passed',
  )
  return everyTerminalOk && deploymentOk && verificationOk
}

export function buildPipelineSharedEvent(
  state: PipelineState,
  type: LabEventType,
  simTime: number,
  description: string,
  extra?: {
    resource?: string
    payload?: Record<string, string | number | boolean>
    correlationId?: string
  },
): SharedLabEvent {
  return {
    id: `evt-pipe-${state.runCounter}-${type.toLowerCase()}-${Math.round(simTime)}`,
    simTime,
    source: 'pipeline',
    type,
    resource: extra?.resource ?? `pipeline/${state.currentRunId ?? state.pipelineName}`,
    correlationId: extra?.correlationId ?? state.currentRunId ?? undefined,
    payload: {
      branch: state.branch,
      version: state.releaseVersion,
      scenario: state.scenario,
      imageTag: state.imageTag,
      ...(extra?.payload ?? {}),
    },
    description,
  }
}

export function pipelineReducer(state: PipelineState, action: PipelineAction): PipelineState {
  switch (action.type) {
    case 'SET_BRANCH': {
      const { revisionSha, imageTag } = computeArtifactMeta(
        action.branch,
        state.releaseVersion,
        state.scenario,
        state.runCounter,
      )
      return {
        ...state,
        branch: action.branch,
        revisionSha,
        imageTag,
        stages:
          state.runStatus === 'idle'
            ? buildIdleStages(action.branch, state.releaseVersion, revisionSha, imageTag)
            : state.stages,
      }
    }

    case 'SET_VERSION': {
      const { revisionSha, imageTag } = computeArtifactMeta(
        state.branch,
        action.version,
        state.scenario,
        state.runCounter,
      )
      return {
        ...state,
        releaseVersion: action.version,
        revisionSha,
        imageTag,
        stages:
          state.runStatus === 'idle'
            ? buildIdleStages(state.branch, action.version, revisionSha, imageTag)
            : state.stages,
      }
    }

    case 'SET_SCENARIO': {
      const { revisionSha, imageTag } = computeArtifactMeta(
        state.branch,
        state.releaseVersion,
        action.scenario,
        state.runCounter,
      )
      return {
        ...state,
        scenario: action.scenario,
        runStatus: 'idle',
        currentRunId: null,
        activeStageIndex: -1,
        revisionSha,
        imageTag,
        appliedFixes: [],
        stages: buildIdleStages(state.branch, state.releaseVersion, revisionSha, imageTag),
        totalElapsedSec: 0,
        deployedFromCurrentRun: false,
      }
    }

    case 'RUN_PIPELINE': {
      const nextCounter = state.runCounter + 1
      const currentRunId = `run-${String(nextCounter).padStart(3, '0')}`
      const { revisionSha, imageTag } = computeArtifactMeta(
        state.branch,
        state.releaseVersion,
        state.scenario,
        nextCounter,
      )
      const baseStages = buildIdleStages(state.branch, state.releaseVersion, revisionSha, imageTag)
      const stages: PipelineStageState[] = baseStages.map((s, idx) => ({
        ...s,
        status: idx === 0 ? 'running' : 'waiting',
        elapsedSec: 0,
        logs: idx === 0 ? [`[sim] Started ${currentRunId} for ${state.branch} (${state.releaseVersion}).`] : [],
      }))
      return {
        ...state,
        runCounter: nextCounter,
        currentRunId,
        runStatus: 'running',
        activeStageIndex: 0,
        revisionSha,
        imageTag,
        appliedFixes: state.runStatus === 'idle' ? state.appliedFixes : [],
        stages,
        totalElapsedSec: 0,
        deployedFromCurrentRun: false,
      }
    }

    case 'TICK_PIPELINE': {
      if (state.runStatus !== 'running') return state
      const simTime = action.simTime ?? state.totalElapsedSec + 1
      const idx = state.activeStageIndex
      if (idx < 0 || idx >= state.stages.length) return state

      const stage = state.stages[idx]
      const isRetry = stage.status === 'retrying'

      // Immediately skip rollback-bypassed stages in 1 tick
      if (state.scenario === 'rollback' && ROLLBACK_SKIPPED_STAGE_IDS.has(stage.id)) {
        return resolveStageComplete(state, idx, isRetry, simTime)
      }

      const nextElapsed = stage.elapsedSec + 1
      if (nextElapsed >= stage.durationSec) {
        return resolveStageComplete(
          {
            ...state,
            stages: state.stages.map((s, i) => (i === idx ? { ...s, elapsedSec: nextElapsed } : s)),
            totalElapsedSec: state.totalElapsedSec + 1,
          },
          idx,
          isRetry,
          simTime,
        )
      }

      const nextStages = state.stages.map((s, i) =>
        i === idx ? { ...s, elapsedSec: nextElapsed } : s,
      )
      return {
        ...state,
        stages: nextStages,
        totalElapsedSec: sumElapsed(nextStages),
      }
    }

    case 'PAUSE_PIPELINE': {
      if (state.runStatus !== 'running') return state
      return { ...state, runStatus: 'paused' }
    }

    case 'RESUME_PIPELINE': {
      if (state.runStatus !== 'paused') return state
      return { ...state, runStatus: 'running' }
    }

    case 'CANCEL_PIPELINE': {
      if (state.runStatus !== 'running' && state.runStatus !== 'paused') return state
      const nextStages = state.stages.map((s) =>
        s.status === 'running' || s.status === 'retrying' || s.status === 'waiting'
          ? {
              ...s,
              status: 'cancelled' as PipelineStageStatus,
              logs:
                s.status === 'running' || s.status === 'retrying'
                  ? [...s.logs, '[sim] Run cancelled by operator.']
                  : s.logs,
            }
          : s,
      )
      const totalElapsedSec = sumElapsed(nextStages)
      const runRecord: PipelineRunRecord = {
        runId: state.currentRunId ?? `run-${String(state.runCounter).padStart(3, '0')}`,
        branch: state.branch,
        releaseVersion: state.releaseVersion,
        imageTag: state.imageTag,
        revisionSha: state.revisionSha,
        scenario: state.scenario,
        status: 'cancelled',
        totalDurationSec: totalElapsedSec,
        deployedToK8s: false,
        startedAtTick: Math.max(0, totalElapsedSec),
      }
      return {
        ...state,
        runStatus: 'cancelled',
        stages: nextStages,
        totalElapsedSec,
        history: upsertHistoryRecord(state.history, runRecord),
      }
    }

    case 'APPLY_FIX': {
      if (state.appliedFixes.includes(action.fixId)) return state
      const meta = PIPELINE_FIX_META[action.fixId]
      const nextStages = state.stages.map((s) =>
        s.id === meta.stageId
          ? {
              ...s,
              logs: [
                ...s.logs,
                `[sim] Fix staged: ${meta.label}`,
                `[sim] ${meta.summary}`,
                '[sim] Click "Retry stage" to re-evaluate with this fix.',
              ],
            }
          : s,
      )
      return {
        ...state,
        appliedFixes: [...state.appliedFixes, action.fixId],
        stages: nextStages,
      }
    }

    case 'RETRY_FAILED_STAGE': {
      const failedIdx = state.stages.findIndex((s) => s.status === 'failed')
      if (failedIdx < 0) return state
      const nextStages = state.stages.map((s, idx) => {
        if (idx === failedIdx) {
          return {
            ...s,
            status: 'retrying' as PipelineStageStatus,
            elapsedSec: 0,
            logs: [...s.logs, `[sim] Retrying stage "${s.name}"...`],
          }
        }
        if (idx > failedIdx && s.status === 'blocked') {
          return {
            ...s,
            status: 'waiting' as PipelineStageStatus,
            elapsedSec: 0,
          }
        }
        return s
      })
      return {
        ...state,
        runStatus: 'running',
        activeStageIndex: failedIdx,
        stages: nextStages,
        totalElapsedSec: sumElapsed(nextStages),
      }
    }

    case 'MARK_DEPLOYED': {
      if (!canDeployPipeline(state)) return state
      const runId = state.currentRunId
      const nextHistory = runId
        ? state.history.map((item) =>
            item.runId === runId ? { ...item, deployedToK8s: true } : item,
          )
        : state.history
      const nextStages = state.stages.map((s) =>
        s.id === 'deployment'
          ? {
              ...s,
              logs: [
                ...s.logs,
                `[sim] Handed off ${state.imageTag} to Kubernetes Playground (mayur-lab / demo / web-app).`,
              ],
            }
          : s,
      )
      return {
        ...state,
        deployedFromCurrentRun: true,
        stages: nextStages,
        history: nextHistory,
      }
    }

    case 'RESET_PIPELINE': {
      return createInitialPipelineState()
    }

    case 'HYDRATE_PIPELINE': {
      if (!action.state || !Array.isArray(action.state.stages) || action.state.stages.length !== STAGE_TEMPLATES.length) {
        return state
      }
      return {
        ...action.state,
        history: Array.isArray(action.state.history)
          ? action.state.history.slice(-MAX_PIPELINE_HISTORY)
          : [],
      }
    }

    default:
      return state
  }
}
