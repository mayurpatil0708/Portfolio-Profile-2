import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import {
  ALL_CREDENTIALS,
  CREDENTIAL_TOPICS_ORDER,
  FEATURED_AWS_TRAINING,
  FEATURED_CREDENTIALS,
  GLOBAL_CERTIFICATIONS,
  OTHER_CREDENTIALS,
  formatCredentialsText,
  isCredentialExpired,
} from '../../../data/credentials.ts'
import { VirtualFilesystem, VIRTUAL_HOME } from '../terminal/virtualFilesystem.ts'
import { executeKubectl } from '../terminal/kubectlCommands.ts'
import { parseCommandLine } from '../terminal/commandParser.ts'
import {
  clusterReducer,
  createInitialClusterState,
  generateYaml,
} from '../kubernetes/simulationEngine.ts'
import {
  buildDemoStateAtScene,
  createDemoRunner,
  createManualDemoClock,
  evaluateDemoScenePredicate,
} from '../shared/demoController.ts'
import {
  buildShareSummary,
  encodeShareSummaryUrl,
  parseShareSummary,
} from '../shared/summaryShare.ts'
import { getClusterMetrics } from '../kubernetes/simulationEngine.ts'
import { createInitialMonitoringState } from '../monitoring/monitoringEngine.ts'
import {
  ALL_INCIDENT_IDS,
  createDefaultIncidentAttempts,
} from '../shared/simulationTypes.ts'
import { createInitialPipelineState } from '../pipeline/pipelineEngine.ts'

describe('Curated Credentials single source of truth', () => {
  it('contains exactly 13 unique credentials with strict placement & classification counts', () => {
    assert.equal(ALL_CREDENTIALS.length, 13)
    const uniqueIds = new Set(ALL_CREDENTIALS.map((c) => c.id))
    assert.equal(uniqueIds.size, 13)
    const uniquePreviews = new Set(ALL_CREDENTIALS.map((c) => c.previewImagePath))
    assert.equal(uniquePreviews.size, 13)

    assert.equal(FEATURED_CREDENTIALS.length, 3)
    assert.equal(GLOBAL_CERTIFICATIONS.length, 2)
    assert.equal(FEATURED_AWS_TRAINING.length, 1)
    assert.equal(OTHER_CREDENTIALS.length, 10)

    // First featured card must be Oracle Developer Professional
    assert.equal(
      FEATURED_CREDENTIALS[0]?.id,
      'oci-2025-developer-professional',
    )
    assert.equal(FEATURED_CREDENTIALS[0]?.issuedDate, 'September 26, 2025')
    assert.equal(FEATURED_CREDENTIALS[0]?.validUntil, 'September 26, 2027')
    assert.equal(
      FEATURED_CREDENTIALS[0]?.badgeImagePath,
      '/certificates/oci-developer-badge.webp',
    )

    // Second featured card must be Oracle Foundations Associate without reusing Pro badge
    assert.equal(FEATURED_CREDENTIALS[1]?.id, 'oci-2025-foundations-associate')
    assert.equal(FEATURED_CREDENTIALS[1]?.issuedDate, 'August 24, 2025')
    assert.equal(FEATURED_CREDENTIALS[1]?.validUntil, 'August 24, 2027')
    assert.equal(FEATURED_CREDENTIALS[1]?.badgeImagePath, undefined)

    // Third featured card must be AWS Cloud Practitioner Essentials training (NOT exam cert)
    assert.equal(FEATURED_CREDENTIALS[2]?.id, 'aws-cloud-practitioner-essentials')
    assert.equal(FEATURED_CREDENTIALS[2]?.issuedDate, 'February 16, 2026')
    assert.equal(FEATURED_CREDENTIALS[2]?.classification, 'Course Completion')

    // Exact topic counts in order: 4, 2, 3, 1
    assert.deepEqual(
      CREDENTIAL_TOPICS_ORDER.map(
        (t) => OTHER_CREDENTIALS.filter((c) => c.topic === t).length,
      ),
      [4, 2, 3, 1],
    )
  })

  it('excludes Postman award everywhere and derives certifications.txt dynamically', () => {
    const text = formatCredentialsText()
    assert.doesNotMatch(text, /postman/i)
    assert.match(text, /February 16, 2026/)
    assert.doesNotMatch(text, /January 2026/)
    assert.match(text, /September 26, 2027/)
    assert.match(text, /August 24, 2027/)
    assert.match(text, /Other Certificates \(10\)/)

    const vfs = new VirtualFilesystem()
    const read = vfs.readFile(VIRTUAL_HOME, 'certifications.txt')
    assert.equal(read.ok, true)
    if (read.ok) {
      assert.equal(read.value, text)
      assert.doesNotMatch(read.value, /postman/i)
    }
  })

  it('derives expiration status strictly from calendar date', () => {
    const pro = GLOBAL_CERTIFICATIONS[0]!
    assert.equal(isCredentialExpired(pro, new Date('2026-12-29T00:00:00Z')), false)
    assert.equal(isCredentialExpired(pro, new Date('2027-09-27T00:00:00Z')), true)
  })

  it('maps every credential preview and badge to an existing non-empty WebP asset in public/', () => {
    const publicDir = path.resolve(process.cwd(), 'public')
    for (const cred of ALL_CREDENTIALS) {
      const fullPath = path.join(publicDir, cred.previewImagePath.replace(/^\/+/, ''))
      assert.ok(fs.existsSync(fullPath), `Missing preview asset: ${fullPath}`)
      assert.ok(fs.statSync(fullPath).size > 4000, `Preview unexpectedly small: ${fullPath}`)
      if (cred.badgeImagePath) {
        const badgePath = path.join(publicDir, cred.badgeImagePath.replace(/^\/+/, ''))
        assert.ok(fs.existsSync(badgePath), `Missing badge asset: ${badgePath}`)
        assert.ok(fs.statSync(badgePath).size > 2000, `Badge unexpectedly small: ${badgePath}`)
      }
    }
  })
})

describe('kubectl logs --previous diagnostic support', () => {
  it('returns exit 1 on healthy pod and deterministic crash reason on CrashLoopBackOff', () => {
    const initial = createInitialClusterState()
    const healthyPod = initial.pods[0]!
    const parsedHealthy = parseCommandLine(`kubectl logs ${healthyPod.name} --previous`)
    assert.equal(parsedHealthy.ok, true)
    if (!parsedHealthy.ok) return

    const resHealthy = executeKubectl(parsedHealthy.segments[0]!, {
      state: initial,
      dispatch: () => {},
      generateYaml: (r) => generateYaml(initial, r),
    })
    assert.equal(resHealthy.exitCode, 1)
    assert.match(resHealthy.lines.map((l) => l.text).join('\n'), /not found/i)

    const crashed = clusterReducer(initial, {
      type: 'SEED_INCIDENT_POD',
      incident: 'crashloop',
    })
    const crashedPod = crashed.pods.find((p) => p.waitingReason === 'CrashLoopBackOff')!
    const parsedCrash = parseCommandLine(`kubectl logs ${crashedPod.name} --previous`)
    assert.equal(parsedCrash.ok, true)
    if (!parsedCrash.ok) return

    const resCrash = executeKubectl(parsedCrash.segments[0]!, {
      state: crashed,
      dispatch: () => {},
      generateYaml: (r) => generateYaml(crashed, r),
    })
    assert.equal(resCrash.exitCode, 0)
    assert.match(resCrash.lines.map((l) => l.text).join('\n'), /CONFIG_MODE/)

    // kubectl get pods must surface CrashLoopBackOff and ImagePullBackOff explicitly
    const parsedGetPods = parseCommandLine('kubectl get pods')
    assert.equal(parsedGetPods.ok, true)
    if (!parsedGetPods.ok) return
    const resGetCrash = executeKubectl(parsedGetPods.segments[0]!, {
      state: crashed,
      dispatch: () => {},
      generateYaml: (r) => generateYaml(crashed, r),
    })
    assert.match(resGetCrash.lines.map((l) => l.text).join('\n'), /CrashLoopBackOff/)

    const imgPull = clusterReducer(initial, {
      type: 'SEED_INCIDENT_POD',
      incident: 'imagepull',
      imageTag: 'mayur/netflix-app:missing-tag',
    })
    const resGetImg = executeKubectl(parsedGetPods.segments[0]!, {
      state: imgPull,
      dispatch: () => {},
      generateYaml: (r) => generateYaml(imgPull, r),
    })
    assert.match(resGetImg.lines.map((l) => l.text).join('\n'), /ImagePullBackOff/)

    // Shared incident attempts initialize all 6 incidents to not-started
    const defaults = createDefaultIncidentAttempts()
    assert.equal(ALL_INCIDENT_IDS.length, 6)
    for (const id of ALL_INCIDENT_IDS) {
      assert.equal(defaults[id].phase, 'not-started')
      assert.equal(defaults[id].observedFailure, false)
      assert.equal(defaults[id].correctiveActionTaken, false)
    }
  })
})

describe('Demo controller deterministic clock & Share summary allowlist', () => {
  it('never leaks timers on exit and enforces real scene predicates', () => {
    const clock = createManualDemoClock(0)
    const idleCluster = createInitialClusterState()
    const idlePipeline = createInitialPipelineState()
    const idleMonitoring = createInitialMonitoringState()

    assert.equal(
      evaluateDemoScenePredicate(2, {
        pipeline: idlePipeline,
        cluster: idleCluster,
        metrics: getClusterMetrics(idleCluster),
        monitoring: idleMonitoring,
      }),
      false,
    )

    const runner = createDemoRunner(clock, {
      getEvalContext: () => {
        const built = buildDemoStateAtScene(0)
        return {
          pipeline: built.pipeline,
          cluster: built.cluster,
          metrics: getClusterMetrics(built.cluster),
          monitoring: built.monitoring,
        }
      },
      onDispatchScene: () => {},
      onTickSceneEngine: () => {},
      onStateChange: () => {},
    })

    runner.prepare(true, false)
    assert.ok(clock.pendingCount() >= 0)
    clock.advanceByMs(1000)
    runner.exit()
    assert.equal(clock.pendingCount(), 0, 'All demo timers must be cleared on exit')
  })

  it('strips untrusted/private fields and rejects oversized/malformed share payloads', () => {
    const cleaned = buildShareSummary({
      source: 'demo',
      scenarioLabel: 'Clean Share Test',
      pipelineStatus: 'passed',
      releaseVersion: 'v2',
      terminalHistory: ['secret-token'],
      logs: ['private log line'],
      email: 'user@example.com',
    } as Record<string, unknown>)

    const raw = JSON.stringify(cleaned)
    assert.doesNotMatch(raw, /secret-token|private log line|user@example\.com/)

    const encoded = encodeShareSummaryUrl(cleaned, '/lab', 'https://example.org')
    assert.equal(encoded.ok, true)
    if (encoded.ok) {
      const decoded = parseShareSummary(encoded.fragment)
      assert.equal(decoded.status, 'valid')
    }

    const oversized = parseShareSummary(`#summary=v1:${'A'.repeat(2500)}`)
    assert.equal(oversized.status, 'error')
  })
})
