import { useEffect, useRef, useState } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  FileCode2,
  Pause,
  Play,
  RotateCcw,
} from 'lucide-react'
import { useMediaQuery } from '../../hooks/useMediaQuery'
import { getNodeEvidence } from '../../data/evidence'
import type { PipelineSchematicProps } from '../../types/portfolio'
import { InlineProse } from '../InlineProse'
import { NodeEvidencePanel } from './NodeEvidencePanel'

export interface PipelineStage {
  id: string
  stepNumber: number
  label: string
  shortLabel: string
  roleType:
    | 'Revision'
    | 'Orchestration'
    | 'Enforcing gate'
    | 'Audit report'
    | 'Container image'
    | 'EKS workload'
    | 'Infrastructure'
    | 'Telemetry'
  detail: string
  artifactLabel?: string
  artifactUrl?: string
  isBranch?: 'gate' | 'report' | 'infra' | 'telemetry'
}

export const PIPELINE_STAGES: PipelineStage[] = [
  {
    id: 'source',
    stepNumber: 1,
    label: 'Source revision',
    shortLabel: 'Source',
    roleType: 'Revision',
    detail:
      'A commit pushed to GitHub main initiates workspace cleanup and SCM checkout so every downstream build and scan builds from one revision.',
    artifactLabel: 'Open repository README',
    artifactUrl:
      'https://github.com/mayurpatil0708/devsecops-netflix/blob/1456f357eb4365960b82e7daefbe50775656fe4d/README.md#step-8--ci-pipeline-build--quality-gate',
  },
  {
    id: 'jenkins',
    stepNumber: 2,
    label: 'Jenkins execution',
    shortLabel: 'Jenkins CI',
    roleType: 'Orchestration',
    detail:
      'Jenkins (:8080) coordinates JDK 17, NodeJS tooling, and scoped credentials (sonar-token, docker, k8s, mail) stored outside Git.',
    artifactLabel: 'Inspect Jenkins proof',
    artifactUrl:
      'https://github.com/mayurpatil0708/devsecops-netflix/blob/1456f357eb4365960b82e7daefbe50775656fe4d/netflix_deployment_proof/1%20jenkins%201.png',
  },
  {
    id: 'sonarqube',
    stepNumber: 3,
    label: 'Code quality analysis',
    shortLabel: 'Quality Gate',
    roleType: 'Enforcing gate',
    detail:
      'SonarQube static analysis blocks on /sonarqube-webhook/; this is the single enforcing gate configured to halt a failing release before container packaging.',
    artifactLabel: 'Inspect SonarQube proof',
    artifactUrl:
      'https://github.com/mayurpatil0708/devsecops-netflix/blob/1456f357eb4365960b82e7daefbe50775656fe4d/netflix_deployment_proof/3%20SonarQube%20detailed%20project%20dashboard.png',
    isBranch: 'gate',
  },
  {
    id: 'scans',
    stepNumber: 4,
    label: 'Dependency scanning',
    shortLabel: 'Dep. Scans',
    roleType: 'Audit report',
    detail:
      'OWASP Dependency-Check and Trivy filesystem scan (trivy fs .) produce audit report trivyfs.txt attached to Gmail SMTP alerts without halting builds.',
    artifactLabel: 'Read security scan step',
    artifactUrl:
      'https://github.com/mayurpatil0708/devsecops-netflix/blob/1456f357eb4365960b82e7daefbe50775656fe4d/README.md#step-9--security-scans',
    isBranch: 'report',
  },
  {
    id: 'docker',
    stepNumber: 5,
    label: 'Container construction',
    shortLabel: 'Docker Build',
    roleType: 'Container image',
    detail:
      'A two-stage Dockerfile compiles the Vite React bundle inside node:20-alpine, copies dist/ into nginx:stable-alpine, and pushes the image to Docker Hub.',
    artifactLabel: 'Open Dockerfile',
    artifactUrl:
      'https://github.com/mayurpatil0708/devsecops-netflix/blob/1456f357eb4365960b82e7daefbe50775656fe4d/Dockerfile',
  },
  {
    id: 'image-scan',
    stepNumber: 6,
    label: 'Image inspection',
    shortLabel: 'Image Scan',
    roleType: 'Audit report',
    detail:
      'Trivy inspects the built runtime container image (trivy image) and emits trivyimage.txt as an audit report before Kubernetes deployment.',
    artifactLabel: 'Read image scan step',
    artifactUrl:
      'https://github.com/mayurpatil0708/devsecops-netflix/blob/1456f357eb4365960b82e7daefbe50775656fe4d/README.md#step-9--security-scans',
    isBranch: 'report',
  },
  {
    id: 'eks',
    stepNumber: 7,
    label: 'Kubernetes deployment',
    shortLabel: 'Amazon EKS',
    roleType: 'EKS workload',
    detail:
      'Applies Kubernetes manifests (2 netflix-app replicas on containerPort 80 behind a LoadBalancer Service at nodePort 30007) onto Terraform-provisioned EKS_CLUSTER.',
    artifactLabel: 'Open Kubernetes manifest',
    artifactUrl:
      'https://github.com/mayurpatil0708/devsecops-netflix/blob/1456f357eb4365960b82e7daefbe50775656fe4d/Kubernetes/deployment.yml',
  },
  {
    id: 'monitoring',
    stepNumber: 8,
    label: 'Monitoring',
    shortLabel: 'Monitoring',
    roleType: 'Telemetry',
    detail:
      'An independent t2.medium EC2 host runs Prometheus (:9090), Node Exporter (:9100, Dashboard 1860), and Grafana (:3000, Dashboard 9964) out-of-band.',
    artifactLabel: 'Open Grafana proof',
    artifactUrl:
      'https://github.com/mayurpatil0708/devsecops-netflix/blob/1456f357eb4365960b82e7daefbe50775656fe4d/netflix_deployment_proof/2%20grafana%20health%20dashboard.png',
    isBranch: 'telemetry',
  },
  {
    id: 'terraform',
    stepNumber: 7,
    label: 'Terraform cluster provisioner',
    shortLabel: 'Terraform',
    roleType: 'Infrastructure',
    detail:
      'A separate parameterized Jenkins job runs EKS_TERRAFORM/ (EKS_CLUSTER, Node-cloud t2.medium worker group, IAM roles, S3 remote state) independently of app commits.',
    artifactLabel: 'Open Terraform config',
    artifactUrl:
      'https://github.com/mayurpatil0708/devsecops-netflix/blob/1456f357eb4365960b82e7daefbe50775656fe4d/EKS_TERRAFORM/main.tf',
    isBranch: 'infra',
  },
]

const RELEASE_TRACE_IDS = [
  'source',
  'jenkins',
  'sonarqube',
  'scans',
  'docker',
  'image-scan',
  'eks',
]

const STEP_ORDER_IDS = [
  'source',
  'jenkins',
  'sonarqube',
  'scans',
  'docker',
  'image-scan',
  'eks',
  'terraform',
  'monitoring',
]

const DEPENDENCIES: Record<string, string[]> = {
  source: ['jenkins'],
  jenkins: ['source', 'sonarqube', 'scans', 'docker', 'monitoring'],
  sonarqube: ['jenkins', 'scans', 'docker'],
  scans: ['jenkins', 'sonarqube', 'docker'],
  docker: ['sonarqube', 'scans', 'image-scan', 'eks'],
  'image-scan': ['docker', 'eks'],
  eks: ['docker', 'image-scan', 'terraform', 'monitoring'],
  terraform: ['eks'],
  monitoring: ['jenkins', 'eks'],
}

const SPINE_X_BY_STAGE: Record<string, number> = {
  source: 74,
  jenkins: 206,
  sonarqube: 340,
  scans: 460,
  docker: 593,
  'image-scan': 719,
  eks: 909,
  terraform: 909,
  monitoring: 909,
}

export function isValidStage(id?: string): id is string {
  return Boolean(id && PIPELINE_STAGES.some((s) => s.id === id))
}

export function PipelineSchematic({
  reducedMotion,
  selectedNode,
  onSelectNode,
  showEvidenceInspector = false,
  initialEvidenceOpen = false,
  noteAnchorId,
  noteTitle,
  noteRelatedNode,
}: PipelineSchematicProps) {
  const isWide = useMediaQuery('(min-width: 768px)')
  const validPropNode = isValidStage(selectedNode) ? selectedNode : undefined

  // Default to Stage 1 ('source') when selectedNode is omitted
  const [internalId, setInternalId] = useState<string>(validPropNode || 'source')
  const [traceState, setTraceState] = useState<'idle' | 'playing' | 'paused'>('idle')
  const [traceIndex, setTraceIndex] = useState<number>(() => {
    const idx = validPropNode ? RELEASE_TRACE_IDS.indexOf(validPropNode) : 0
    return idx >= 0 ? idx : 0
  })
  const [evidenceOpen, setEvidenceOpen] = useState<boolean>(initialEvidenceOpen)
  const timerRef = useRef<number | null>(null)
  const evidenceTriggerRef = useRef<HTMLButtonElement>(null)

  const activeId = validPropNode ?? internalId

  useEffect(() => {
    if (validPropNode) {
      setInternalId(validPropNode)
      const rIdx = RELEASE_TRACE_IDS.indexOf(validPropNode)
      if (rIdx !== -1) setTraceIndex(rIdx)
    }
  }, [validPropNode])

  useEffect(() => {
    if (initialEvidenceOpen) setEvidenceOpen(true)
  }, [initialEvidenceOpen])

  const clearTraceTimer = () => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current)
      timerRef.current = null
    }
  }

  useEffect(() => clearTraceTimer, [])

  const selectStage = (id: string, fromUser = true) => {
    if (fromUser) {
      clearTraceTimer()
      setTraceState('idle')
    }
    setInternalId(id)
    const rIdx = RELEASE_TRACE_IDS.indexOf(id)
    if (rIdx !== -1) setTraceIndex(rIdx)
    onSelectNode?.(id)
  }

  useEffect(() => {
    if (traceState !== 'playing') return
    clearTraceTimer()
    if (reducedMotion) {
      setTraceState('idle')
      const finalId = RELEASE_TRACE_IDS[RELEASE_TRACE_IDS.length - 1]
      setTraceIndex(RELEASE_TRACE_IDS.length - 1)
      setInternalId(finalId)
      onSelectNode?.(finalId)
      return
    }

    if (traceIndex >= RELEASE_TRACE_IDS.length - 1) {
      setTraceState('idle')
      return
    }

    timerRef.current = window.setTimeout(() => {
      const nextIdx = traceIndex + 1
      const nextId = RELEASE_TRACE_IDS[nextIdx]
      setTraceIndex(nextIdx)
      setInternalId(nextId)
      onSelectNode?.(nextId)
    }, 560)

    return clearTraceTimer
  }, [traceState, traceIndex, reducedMotion, onSelectNode])

  const handlePlayPauseTrace = () => {
    if (reducedMotion) {
      clearTraceTimer()
      setTraceState('idle')
      const finalId = RELEASE_TRACE_IDS[RELEASE_TRACE_IDS.length - 1]
      setTraceIndex(RELEASE_TRACE_IDS.length - 1)
      selectStage(finalId, false)
      return
    }

    if (traceState === 'playing') {
      clearTraceTimer()
      setTraceState('paused')
      return
    }

    if (traceState === 'paused' && traceIndex < RELEASE_TRACE_IDS.length - 1) {
      setTraceState('playing')
      return
    }

    setTraceIndex(0)
    setInternalId(RELEASE_TRACE_IDS[0])
    onSelectNode?.(RELEASE_TRACE_IDS[0])
    setTraceState('playing')
  }

  const handleReplayTrace = () => {
    clearTraceTimer()
    if (reducedMotion) {
      const finalId = RELEASE_TRACE_IDS[RELEASE_TRACE_IDS.length - 1]
      setTraceIndex(RELEASE_TRACE_IDS.length - 1)
      setTraceState('idle')
      selectStage(finalId, false)
      return
    }
    setTraceIndex(0)
    setInternalId(RELEASE_TRACE_IDS[0])
    onSelectNode?.(RELEASE_TRACE_IDS[0])
    setTraceState('playing')
  }

  const stepBy = (delta: number) => {
    clearTraceTimer()
    setTraceState('idle')
    const idx = Math.max(0, STEP_ORDER_IDS.indexOf(activeId))
    const nextIdx = (idx + delta + STEP_ORDER_IDS.length) % STEP_ORDER_IDS.length
    selectStage(STEP_ORDER_IDS[nextIdx], true)
  }

  const handleSvgKeyDown = (e: React.KeyboardEvent, id: string) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      selectStage(id, true)
    }
  }

  const activeStage = PIPELINE_STAGES.find((s) => s.id === activeId) ?? PIPELINE_STAGES[0]
  const currentStepIndex = Math.max(0, STEP_ORDER_IDS.indexOf(activeStage.id)) + 1
  const relatedIds = DEPENDENCIES[activeStage.id] ?? []
  const isNodeEmphasized = (id: string) => activeStage.id === id || relatedIds.includes(id)
  const signalX = SPINE_X_BY_STAGE[activeStage.id] ?? 74
  const activeEvidence = showEvidenceInspector
    ? getNodeEvidence('devsecops-on-eks', activeStage.id)
    : undefined

  return (
    <div className="flex flex-col gap-4">
      {/* Controls & Quiet Progress Count */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handlePlayPauseTrace}
            className="inline-flex min-h-[44px] min-w-[140px] items-center justify-center gap-2 bg-[var(--accent-signal)] px-4 font-sans text-[13.5px] font-semibold text-[var(--accent-on-signal)] transition-opacity duration-150 hover:opacity-90"
          >
            {traceState === 'playing' ? (
              <>
                <Pause className="h-4 w-4" aria-hidden="true" />
                Pause trace
              </>
            ) : traceState === 'paused' ? (
              <>
                <Play className="h-4 w-4" aria-hidden="true" />
                Resume trace
              </>
            ) : (
              <>
                <Play className="h-4 w-4" aria-hidden="true" />
                Start trace
              </>
            )}
          </button>

          <button
            type="button"
            onClick={handleReplayTrace}
            className="inline-flex min-h-[44px] items-center gap-1.5 border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3.5 font-sans text-[13.5px] font-medium text-[var(--text-primary)] transition-colors duration-150 hover:border-[var(--accent-signal)] hover:text-[var(--accent-signal)]"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            Replay
          </button>

          <div className="inline-flex items-center border border-[var(--border-hairline)] bg-[var(--bg-surface)]">
            <button
              type="button"
              onClick={() => stepBy(-1)}
              className="inline-flex min-h-[44px] items-center gap-1 px-3 font-sans text-[13.5px] text-[var(--text-primary)] transition-colors duration-150 hover:bg-[var(--bg-elevated)]"
              aria-label="Previous pipeline stage"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              Previous
            </button>
            <span className="h-6 w-[1px] bg-[var(--border-hairline)]" aria-hidden="true" />
            <button
              type="button"
              onClick={() => stepBy(1)}
              className="inline-flex min-h-[44px] items-center gap-1 px-3 font-sans text-[13.5px] text-[var(--text-primary)] transition-colors duration-150 hover:bg-[var(--bg-elevated)]"
              aria-label="Next pipeline stage"
            >
              Next
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>

          <span className="px-1 font-mono text-[12px] text-[var(--text-secondary)]">
            Stage {currentStepIndex} of {STEP_ORDER_IDS.length}
          </span>
        </div>

        {/* Legend distinguishing enforcing gate vs audit reports vs telemetry */}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-sans text-[12px] text-[var(--text-secondary)]">
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-[2.5px] w-4 bg-[var(--accent-signal-bright)]" aria-hidden="true" />
            Release route
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span
              className="inline-block h-2.5 w-2.5 border-2 border-[var(--accent-signal)] bg-[var(--bg-surface)]"
              aria-hidden="true"
            />
            Enforcing gate
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block w-4 border-t-2 border-dashed border-[var(--text-secondary)]" aria-hidden="true" />
            Audit report
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block w-4 border-t-2 border-dashed border-[var(--accent-steel)]" aria-hidden="true" />
            Observation
          </span>
        </div>
      </div>

      {/* Direct Stage Select Strip */}
      <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Select pipeline stage">
        {PIPELINE_STAGES.map((stage) => {
          const isSel = activeStage.id === stage.id
          return (
            <button
              key={stage.id}
              type="button"
              onClick={() => selectStage(stage.id, true)}
              aria-pressed={isSel}
              className={`inline-flex min-h-[44px] items-center gap-1.5 border px-3 font-mono text-[11.5px] transition-colors duration-150 ${
                isSel
                  ? 'border-[var(--accent-signal)] bg-[var(--accent-signal)] font-semibold text-[var(--accent-on-signal)]'
                  : 'border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[var(--text-primary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <span>{stage.id === 'terraform' ? 'INFRA' : `0${stage.stepNumber}`}</span>
              <span>{stage.shortLabel}</span>
            </button>
          )
        })}
      </div>

      {/* Desktop Left-to-Right 8-Stage Dimensional Release Strip vs Mobile Vertical Sequence */}
      {isWide ? (
        <div className="border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-4 sm:px-5">
          <svg
            viewBox="0 0 1040 364"
            className="h-auto w-full select-none"
            role="img"
            aria-label="8-stage DevSecOps release strip: Source revision enters Jenkins execution, passes the enforcing SonarQube quality gate and non-blocking OWASP/Trivy dependency scan audit report, builds a two-stage Alpine Nginx container, undergoes Trivy image inspection, deploys onto Terraform-provisioned Amazon EKS, and reports out-of-band to Prometheus and Grafana monitoring."
          >
            <defs>
              <marker id="eks-arr-hot" markerWidth="7" markerHeight="7" refX="5.5" refY="3.5" orient="auto">
                <path d="M 0 0 L 7 3.5 L 0 7 z" fill="var(--accent-signal-bright)" />
              </marker>
              <marker id="eks-arr-ink" markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto">
                <path d="M 0 0 L 6 3 L 0 6 z" fill="var(--text-secondary)" />
              </marker>
              <marker id="eks-arr-steel" markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto">
                <path d="M 0 0 L 6 3 L 0 6 z" fill="var(--accent-steel)" />
              </marker>
            </defs>

            {/* Frame Track Headers (>= 10.5px for tablet legibility) */}
            <g fontFamily="IBM Plex Mono, monospace" fontSize="10.5" fontWeight="500" fill="var(--text-secondary)">
              <text x="18" y="20">01 · REVISION &amp; CI</text>
              <text x="284" y="20">02 · GATE &amp; DEP SCANS</text>
              <text x="536" y="20">03 · CONTAINER &amp; INSPECT</text>
              <text x="794" y="20">04 · EKS &amp; INFRA</text>
            </g>

            {/* Frame Vertical Hairlines */}
            {[274, 526, 784].map((fx) => (
              <line
                key={fx}
                x1={fx}
                y1="10"
                x2={fx}
                y2="246"
                stroke="var(--border-hairline)"
                strokeWidth="1"
              />
            ))}

            {/* MAIN CONTINUOUS RELEASE SPINE */}
            <line x1="74" y1="148" x2="909" y2="148" stroke="var(--border-hairline)" strokeWidth="4" />
            <line
              x1="74"
              y1="148"
              x2={signalX}
              y2="148"
              stroke="var(--accent-signal-bright)"
              strokeWidth="4"
              style={{
                transition: reducedMotion ? 'none' : 'all 320ms cubic-bezier(0.22, 1, 0.36, 1)',
              }}
            />

            {/* Directional flow arrows along spine */}
            {[140, 276, 468, 720].map((ax) => {
              const reached = signalX >= ax
              return (
                <line
                  key={ax}
                  x1={ax - 10}
                  y1="148"
                  x2={ax + 6}
                  y2="148"
                  stroke={reached ? 'var(--accent-signal-bright)' : 'var(--text-secondary)'}
                  strokeWidth="2.5"
                  markerEnd={reached ? 'url(#eks-arr-hot)' : 'url(#eks-arr-ink)'}
                />
              )
            })}

            {/* Moving Container Vessel Artifact SVG along spine (snaps under reducedMotion) */}
            <g
              style={{
                transform: `translateX(${signalX}px)`,
                transition: reducedMotion ? 'none' : 'transform 320ms cubic-bezier(0.22, 1, 0.36, 1)',
              }}
            >
              <circle cx="0" cy="148" r="14" fill="var(--accent-signal-bright)" opacity="0.18" />
              <polygon
                points="-9,-6 0,-11 9,-6 0,-1"
                transform="translate(0, 148)"
                fill="var(--bg-elevated)"
                stroke="var(--accent-signal-bright)"
                strokeWidth="1.4"
              />
              <polygon
                points="-9,-6 0,-1 0,8 -9,3"
                transform="translate(0, 148)"
                fill="var(--bg-surface)"
                stroke="var(--accent-signal-bright)"
                strokeWidth="1.2"
              />
              <polygon
                points="0,-1 9,-6 9,3 0,8"
                transform="translate(0, 148)"
                fill="var(--accent-signal-bright)"
                stroke="var(--accent-signal-bright)"
                strokeWidth="1.2"
              />
            </g>

            {/* ─── STAGE 1: SOURCE REVISION ─── */}
            <g
              role="button"
              tabIndex={0}
              aria-label="Stage 1: Source revision"
              aria-pressed={activeId === 'source'}
              onClick={() => selectStage('source')}
              onKeyDown={(e) => handleSvgKeyDown(e, 'source')}
              className="cursor-pointer focus:outline-none"
            >
              <rect
                x="16"
                y="114"
                width="116"
                height="68"
                fill={activeId === 'source' ? 'var(--bg-elevated)' : 'var(--bg-primary)'}
                stroke={
                  activeId === 'source'
                    ? 'var(--accent-signal)'
                    : isNodeEmphasized('source')
                      ? 'var(--text-primary)'
                      : 'var(--border-hairline)'
                }
                strokeWidth={activeId === 'source' ? '2.4' : '1.4'}
              />
              <g opacity={isNodeEmphasized('source') ? 1 : 0.65}>
                <text
                  x="26"
                  y="134"
                  fontFamily="IBM Plex Mono, monospace"
                  fontSize="10.5"
                  fontWeight="600"
                  fill="var(--accent-signal)"
                >
                  01 · REVISION
                </text>
                <text
                  x="26"
                  y="153"
                  fontFamily="IBM Plex Sans, sans-serif"
                  fontSize="12.5"
                  fontWeight="600"
                  fill="var(--text-primary)"
                >
                  Source Revision
                </text>
                <text
                  x="26"
                  y="170"
                  fontFamily="IBM Plex Mono, monospace"
                  fontSize="10.5"
                  fill="var(--text-secondary)"
                >
                  GitHub · main
                </text>
              </g>
            </g>

            {/* ─── STAGE 2: JENKINS EXECUTION ─── */}
            <g
              role="button"
              tabIndex={0}
              aria-label="Stage 2: Jenkins execution"
              aria-pressed={activeId === 'jenkins'}
              onClick={() => selectStage('jenkins')}
              onKeyDown={(e) => handleSvgKeyDown(e, 'jenkins')}
              className="cursor-pointer focus:outline-none"
            >
              <rect
                x="148"
                y="114"
                width="116"
                height="68"
                fill={activeId === 'jenkins' ? 'var(--bg-elevated)' : 'var(--bg-primary)'}
                stroke={
                  activeId === 'jenkins'
                    ? 'var(--accent-signal)'
                    : isNodeEmphasized('jenkins')
                      ? 'var(--text-primary)'
                      : 'var(--border-hairline)'
                }
                strokeWidth={activeId === 'jenkins' ? '2.4' : '1.4'}
              />
              <g opacity={isNodeEmphasized('jenkins') ? 1 : 0.65}>
                <text
                  x="158"
                  y="134"
                  fontFamily="IBM Plex Mono, monospace"
                  fontSize="10.5"
                  fontWeight="600"
                  fill="var(--accent-signal)"
                >
                  02 · RUNNER
                </text>
                <text
                  x="158"
                  y="153"
                  fontFamily="IBM Plex Sans, sans-serif"
                  fontSize="12.5"
                  fontWeight="600"
                  fill="var(--text-primary)"
                >
                  Jenkins CI
                </text>
                <text
                  x="158"
                  y="170"
                  fontFamily="IBM Plex Mono, monospace"
                  fontSize="10.5"
                  fill="var(--text-secondary)"
                >
                  Execute :8080
                </text>
              </g>
            </g>

            {/* ─── STAGE 3: CODE QUALITY ANALYSIS (ENFORCING GATE · HALT) ─── */}
            <g
              role="button"
              tabIndex={0}
              aria-label="Stage 3: Code quality analysis — SonarQube enforcing gate"
              aria-pressed={activeId === 'sonarqube'}
              onClick={() => selectStage('sonarqube')}
              onKeyDown={(e) => handleSvgKeyDown(e, 'sonarqube')}
              className="cursor-pointer focus:outline-none"
            >
              <line x1="340" y1="178" x2="340" y2="196" stroke="var(--accent-signal)" strokeWidth="2" />
              <rect
                x="284"
                y="118"
                width="112"
                height="60"
                fill={activeId === 'sonarqube' ? 'var(--bg-elevated)' : 'var(--bg-primary)'}
                stroke={
                  activeId === 'sonarqube'
                    ? 'var(--accent-signal)'
                    : isNodeEmphasized('sonarqube')
                      ? 'var(--text-primary)'
                      : 'var(--border-hairline)'
                }
                strokeWidth={activeId === 'sonarqube' ? '2.5' : '2'}
              />
              {/* Double interlock border */}
              <rect
                x="288"
                y="122"
                width="104"
                height="52"
                fill="none"
                stroke="var(--accent-signal)"
                strokeWidth="1.2"
              />
              <g opacity={isNodeEmphasized('sonarqube') ? 1 : 0.7}>
                <text
                  x="340"
                  y="141"
                  textAnchor="middle"
                  fontFamily="IBM Plex Sans, sans-serif"
                  fontSize="12"
                  fontWeight="600"
                  fill="var(--text-primary)"
                >
                  03 · SonarQube
                </text>
                <text
                  x="340"
                  y="160"
                  textAnchor="middle"
                  fontFamily="IBM Plex Mono, monospace"
                  fontSize="10.5"
                  fontWeight="600"
                  fill="var(--accent-signal)"
                >
                  GATE · HALT
                </text>
                <text
                  x="340"
                  y="210"
                  textAnchor="middle"
                  fontFamily="IBM Plex Mono, monospace"
                  fontSize="10.5"
                  fontWeight="600"
                  fill="var(--accent-signal)"
                >
                  ENFORCING GATE · HALT
                </text>
                <text
                  x="340"
                  y="226"
                  textAnchor="middle"
                  fontFamily="IBM Plex Mono, monospace"
                  fontSize="10.5"
                  fill="var(--text-secondary)"
                >
                  /sonarqube-webhook/
                </text>
              </g>
            </g>

            {/* ─── STAGE 4: DEPENDENCY SCANNING (AUDIT REPORT) ─── */}
            <path
              d="M 244 114 L 244 67 L 398 67"
              fill="none"
              stroke="var(--text-secondary)"
              strokeWidth="1.3"
              strokeDasharray="4 3"
              markerEnd="url(#eks-arr-ink)"
              opacity={isNodeEmphasized('scans') ? 1 : 0.55}
            />
            <g
              role="button"
              tabIndex={0}
              aria-label="Stage 4: Dependency scanning — OWASP and Trivy FS audit report"
              aria-pressed={activeId === 'scans'}
              onClick={() => selectStage('scans')}
              onKeyDown={(e) => handleSvgKeyDown(e, 'scans')}
              className="cursor-pointer focus:outline-none"
            >
              <rect
                x="402"
                y="36"
                width="116"
                height="62"
                fill={activeId === 'scans' ? 'var(--bg-elevated)' : 'var(--bg-primary)'}
                stroke={activeId === 'scans' ? 'var(--accent-signal)' : 'var(--text-secondary)'}
                strokeWidth={activeId === 'scans' ? '2.2' : '1.3'}
                strokeDasharray={activeId === 'scans' ? undefined : '4 3'}
              />
              <g opacity={isNodeEmphasized('scans') ? 1 : 0.7}>
                <text
                  x="460"
                  y="54"
                  textAnchor="middle"
                  fontFamily="IBM Plex Mono, monospace"
                  fontSize="10.5"
                  fontWeight="600"
                  fill="var(--text-secondary)"
                >
                  04 · AUDIT REPORT
                </text>
                <text
                  x="460"
                  y="72"
                  textAnchor="middle"
                  fontFamily="IBM Plex Sans, sans-serif"
                  fontSize="12"
                  fontWeight="600"
                  fill="var(--text-primary)"
                >
                  Dep. Scanning
                </text>
                <text
                  x="460"
                  y="89"
                  textAnchor="middle"
                  fontFamily="IBM Plex Mono, monospace"
                  fontSize="10.5"
                  fill="var(--text-secondary)"
                >
                  OWASP · trivyfs
                </text>
              </g>
            </g>

            {/* ─── STAGE 5: CONTAINER CONSTRUCTION ─── */}
            <g
              role="button"
              tabIndex={0}
              aria-label="Stage 5: Container construction"
              aria-pressed={activeId === 'docker'}
              onClick={() => selectStage('docker')}
              onKeyDown={(e) => handleSvgKeyDown(e, 'docker')}
              className="cursor-pointer focus:outline-none"
            >
              <rect
                x="536"
                y="114"
                width="116"
                height="68"
                fill={activeId === 'docker' ? 'var(--bg-elevated)' : 'var(--bg-primary)'}
                stroke={
                  activeId === 'docker'
                    ? 'var(--accent-signal)'
                    : isNodeEmphasized('docker')
                      ? 'var(--text-primary)'
                      : 'var(--border-hairline)'
                }
                strokeWidth={activeId === 'docker' ? '2.4' : '1.4'}
              />
              <g opacity={isNodeEmphasized('docker') ? 1 : 0.7}>
                <text
                  x="546"
                  y="134"
                  fontFamily="IBM Plex Mono, monospace"
                  fontSize="10.5"
                  fontWeight="600"
                  fill="var(--accent-signal)"
                >
                  05 · CONTAINER
                </text>
                <text
                  x="546"
                  y="153"
                  fontFamily="IBM Plex Sans, sans-serif"
                  fontSize="12.5"
                  fontWeight="600"
                  fill="var(--text-primary)"
                >
                  Docker Build
                </text>
                <text
                  x="546"
                  y="170"
                  fontFamily="IBM Plex Mono, monospace"
                  fontSize="10.5"
                  fill="var(--text-secondary)"
                >
                  node20 → nginx
                </text>
              </g>
            </g>

            {/* ─── STAGE 6: IMAGE INSPECTION (AUDIT REPORT) ─── */}
            <path
              d="M 594 114 L 594 67 L 656 67"
              fill="none"
              stroke="var(--text-secondary)"
              strokeWidth="1.3"
              strokeDasharray="4 3"
              markerEnd="url(#eks-arr-ink)"
              opacity={isNodeEmphasized('image-scan') ? 1 : 0.55}
            />
            <g
              role="button"
              tabIndex={0}
              aria-label="Stage 6: Image inspection — Trivy image audit report"
              aria-pressed={activeId === 'image-scan'}
              onClick={() => selectStage('image-scan')}
              onKeyDown={(e) => handleSvgKeyDown(e, 'image-scan')}
              className="cursor-pointer focus:outline-none"
            >
              <rect
                x="660"
                y="36"
                width="116"
                height="62"
                fill={activeId === 'image-scan' ? 'var(--bg-elevated)' : 'var(--bg-primary)'}
                stroke={activeId === 'image-scan' ? 'var(--accent-signal)' : 'var(--text-secondary)'}
                strokeWidth={activeId === 'image-scan' ? '2.2' : '1.3'}
                strokeDasharray={activeId === 'image-scan' ? undefined : '4 3'}
              />
              <g opacity={isNodeEmphasized('image-scan') ? 1 : 0.7}>
                <text
                  x="718"
                  y="54"
                  textAnchor="middle"
                  fontFamily="IBM Plex Mono, monospace"
                  fontSize="10.5"
                  fontWeight="600"
                  fill="var(--text-secondary)"
                >
                  06 · AUDIT REPORT
                </text>
                <text
                  x="718"
                  y="72"
                  textAnchor="middle"
                  fontFamily="IBM Plex Sans, sans-serif"
                  fontSize="12"
                  fontWeight="600"
                  fill="var(--text-primary)"
                >
                  Image Inspect
                </text>
                <text
                  x="718"
                  y="89"
                  textAnchor="middle"
                  fontFamily="IBM Plex Mono, monospace"
                  fontSize="10.5"
                  fill="var(--text-secondary)"
                >
                  trivyimage.txt
                </text>
              </g>
            </g>

            {/* ─── STAGE 7: KUBERNETES DEPLOYMENT (EKS) ─── */}
            <g
              role="button"
              tabIndex={0}
              aria-label="Stage 7: Kubernetes deployment on Amazon EKS"
              aria-pressed={activeId === 'eks'}
              onClick={() => selectStage('eks')}
              onKeyDown={(e) => handleSvgKeyDown(e, 'eks')}
              className="cursor-pointer focus:outline-none"
            >
              <rect
                x="794"
                y="96"
                width="230"
                height="100"
                fill={activeId === 'eks' ? 'var(--bg-elevated)' : 'var(--bg-primary)'}
                stroke={
                  activeId === 'eks'
                    ? 'var(--accent-signal)'
                    : isNodeEmphasized('eks')
                      ? 'var(--text-primary)'
                      : 'var(--border-hairline)'
                }
                strokeWidth={activeId === 'eks' ? '2.4' : '1.5'}
              />
              <g opacity={isNodeEmphasized('eks') ? 1 : 0.7}>
                <text
                  x="808"
                  y="116"
                  fontFamily="IBM Plex Mono, monospace"
                  fontSize="10.5"
                  fontWeight="600"
                  fill="var(--accent-signal)"
                >
                  07 · EKS_CLUSTER · kubectl
                </text>
                {[808, 914].map((px, idx) => (
                  <g key={px}>
                    <rect
                      x={px}
                      y="126"
                      width="96"
                      height="40"
                      fill="var(--bg-surface)"
                      stroke={activeId === 'eks' ? 'var(--accent-signal)' : 'var(--text-primary)'}
                      strokeWidth="1.2"
                    />
                    <circle cx={px + 12} cy="142" r="3.5" fill="var(--accent-signal-bright)" />
                    <text
                      x={px + 22}
                      y="143"
                      fontFamily="IBM Plex Mono, monospace"
                      fontSize="10.5"
                      fontWeight="600"
                      fill="var(--text-primary)"
                    >
                      Pod 0{idx + 1}
                    </text>
                    <text
                      x={px + 22}
                      y="158"
                      fontFamily="IBM Plex Mono, monospace"
                      fontSize="10.5"
                      fill="var(--text-secondary)"
                    >
                      :80
                    </text>
                  </g>
                ))}
                <text
                  x="808"
                  y="184"
                  fontFamily="IBM Plex Mono, monospace"
                  fontSize="10.5"
                  fill="var(--text-secondary)"
                >
                  LoadBalancer · nodePort 30007
                </text>
              </g>
            </g>

            {/* ─── AUXILIARY INFRASTRUCTURE NODE: TERRAFORM PROVISIONER (CONNECTED TO EKS) ─── */}
            <line
              x1="909"
              y1="264"
              x2="909"
              y2="202"
              stroke="var(--text-secondary)"
              strokeWidth="1.5"
              strokeDasharray="3 3"
              markerEnd="url(#eks-arr-ink)"
              opacity={isNodeEmphasized('terraform') ? 1 : 0.6}
            />
            <g
              role="button"
              tabIndex={0}
              aria-label="Infrastructure branch: Terraform cluster provisioner"
              aria-pressed={activeId === 'terraform'}
              onClick={() => selectStage('terraform')}
              onKeyDown={(e) => handleSvgKeyDown(e, 'terraform')}
              opacity={isNodeEmphasized('terraform') ? 1 : 0.65}
              className="cursor-pointer focus:outline-none"
            >
              <rect
                x="794"
                y="266"
                width="230"
                height="66"
                fill={activeId === 'terraform' ? 'var(--bg-elevated)' : 'var(--bg-primary)'}
                stroke={activeId === 'terraform' ? 'var(--accent-signal)' : 'var(--text-secondary)'}
                strokeWidth={activeId === 'terraform' ? '2.2' : '1.3'}
                strokeDasharray={activeId === 'terraform' ? undefined : '4 3'}
              />
              <text
                x="909"
                y="290"
                textAnchor="middle"
                fontFamily="IBM Plex Sans, sans-serif"
                fontSize="12.5"
                fontWeight="600"
                fill="var(--text-primary)"
              >
                Terraform Provisioner
              </text>
              <text
                x="909"
                y="311"
                textAnchor="middle"
                fontFamily="IBM Plex Mono, monospace"
                fontSize="10.5"
                fill="var(--text-secondary)"
              >
                EKS_TERRAFORM · S3 state
              </text>
            </g>

            {/* ─── STAGE 8: MONITORING (OUT-OF-BAND OBSERVATION BRANCH) ─── */}
            <g opacity={isNodeEmphasized('monitoring') ? 1 : 0.65}>
              <path
                d="M 206 182 L 206 298 L 380 298"
                fill="none"
                stroke="var(--accent-steel)"
                strokeWidth="1.5"
                strokeDasharray="4 3"
                markerEnd="url(#eks-arr-steel)"
              />
              <path
                d="M 824 196 L 824 234 L 756 234 L 756 298 L 732 298"
                fill="none"
                stroke="var(--accent-steel)"
                strokeWidth="1.5"
                strokeDasharray="4 3"
                markerEnd="url(#eks-arr-steel)"
              />
              <g
                role="button"
                tabIndex={0}
                aria-label="Stage 8: Monitoring — Prometheus and Grafana out-of-band telemetry"
                aria-pressed={activeId === 'monitoring'}
                onClick={() => selectStage('monitoring')}
                onKeyDown={(e) => handleSvgKeyDown(e, 'monitoring')}
                className="cursor-pointer focus:outline-none"
              >
                <rect
                  x="386"
                  y="266"
                  width="340"
                  height="66"
                  fill={activeId === 'monitoring' ? 'var(--bg-elevated)' : 'var(--bg-primary)'}
                  stroke={activeId === 'monitoring' ? 'var(--accent-signal)' : 'var(--accent-steel)'}
                  strokeWidth={activeId === 'monitoring' ? '2.4' : '1.5'}
                  strokeDasharray={activeId === 'monitoring' ? undefined : '5 3'}
                />
                <text
                  x="556"
                  y="290"
                  textAnchor="middle"
                  fontFamily="IBM Plex Sans, sans-serif"
                  fontSize="12.5"
                  fontWeight="600"
                  fill="var(--text-primary)"
                >
                  08 · Monitoring (Prometheus &amp; Grafana)
                </text>
                <text
                  x="556"
                  y="311"
                  textAnchor="middle"
                  fontFamily="IBM Plex Mono, monospace"
                  fontSize="10.2"
                  fill="var(--accent-steel)"
                >
                  Out-of-band · :9090 / :3000 · IDs 1860 &amp; 9964
                </text>
              </g>
            </g>
          </svg>
        </div>
      ) : (
        /* Phone Reflow: Compact Vertical Sequence */
        <div className="relative pl-5">
          <span
            aria-hidden="true"
            className="absolute bottom-5 left-[7px] top-5 w-[2px] bg-[var(--accent-signal)]"
          />
          <div className="space-y-2.5">
            {PIPELINE_STAGES.filter((s) => s.id !== 'monitoring').map((stage) => {
              const isSel = activeStage.id === stage.id
              const isRel = relatedIds.includes(stage.id)
              return (
                <button
                  key={stage.id}
                  type="button"
                  onClick={() => selectStage(stage.id, true)}
                  aria-pressed={isSel}
                  className={`relative block min-h-[44px] w-full border p-3 text-left transition-colors duration-150 ${
                    isSel
                      ? 'border-[var(--accent-signal)] bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                      : isRel
                        ? 'border-[var(--accent-steel)] bg-[var(--bg-surface)] text-[var(--text-primary)]'
                        : 'border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-primary)]'
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className={`absolute -left-[18px] top-4 h-2.5 w-2.5 rounded-full border-2 ${
                      isSel
                        ? 'border-[var(--accent-signal)] bg-[var(--accent-signal)]'
                        : 'border-[var(--accent-signal)] bg-[var(--bg-primary)]'
                    }`}
                  />
                  <div className="flex items-center justify-between gap-2 font-mono text-[10.5px]">
                    <span className="text-[var(--accent-signal)]">
                      {stage.id === 'terraform' ? 'INFRA' : `0${stage.stepNumber}`} · {stage.shortLabel}
                    </span>
                    <span className="border border-[var(--border-hairline)] bg-[var(--bg-primary)] px-1.5 py-0.5 text-[10px] text-[var(--text-secondary)]">
                      {stage.roleType}
                    </span>
                  </div>
                  <div className="mt-1 font-sans text-[15.5px] font-semibold leading-snug">
                    {stage.label}
                  </div>
                </button>
              )
            })}
          </div>

          <button
            type="button"
            onClick={() => selectStage('monitoring', true)}
            aria-pressed={activeStage.id === 'monitoring'}
            className={`mt-2.5 min-h-[44px] w-full border border-dashed p-3 text-left font-sans text-[13.5px] transition-colors duration-150 ${
              activeStage.id === 'monitoring'
                ? 'border-[var(--accent-signal)] bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                : 'border-[var(--accent-steel)] bg-[var(--bg-surface)] text-[var(--accent-steel)]'
            }`}
          >
            <strong className="font-semibold">08 · Monitoring branch:</strong> Prometheus (:9090) &amp; Grafana (:3000) observe out-of-band.
          </button>
        </div>
      )}

      {/* Stage Explanation, Inline Evidence Inspector & Contextual Links */}
      <div className="border-l-2 border-[var(--accent-signal)] bg-[var(--bg-surface)] px-4 py-3.5">
        <div className="flex min-h-[96px] flex-col justify-between" role="status" aria-live="polite">
          <div>
            <div className="mb-1 flex flex-wrap items-baseline justify-between gap-2">
              <span className="font-sans text-[15.5px] font-semibold text-[var(--text-primary)]">
                {activeStage.id === 'terraform' ? 'Infra' : `0${activeStage.stepNumber}`}. {activeStage.label}
              </span>
              <span className="font-mono text-[11px] uppercase tracking-[0.04em] text-[var(--accent-signal)]">
                {activeStage.roleType}
              </span>
            </div>
            <p className="max-w-[70ch] font-sans text-[15px] leading-[1.55] text-[var(--text-secondary)]">
              {activeStage.detail}
            </p>
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              {activeEvidence && (
                <button
                  ref={evidenceTriggerRef}
                  type="button"
                  aria-expanded={evidenceOpen}
                  onClick={() => setEvidenceOpen((open) => !open)}
                  className="inline-flex min-h-[44px] items-center gap-1.5 border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-3.5 font-sans text-[13.5px] font-medium text-[var(--text-primary)] transition-colors duration-150 hover:border-[var(--accent-signal)] hover:text-[var(--accent-signal)]"
                >
                  <FileCode2 className="h-4 w-4" aria-hidden="true" />
                  {evidenceOpen ? 'Hide source evidence' : activeEvidence.actionLabel}
                </button>
              )}

              {activeStage.artifactLabel && activeStage.artifactUrl && (
                <a
                  href={activeStage.artifactUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex min-h-[44px] items-center gap-1 font-sans text-[14px] font-medium text-[var(--accent-steel)] underline decoration-[var(--border-hairline)] underline-offset-4 hover:text-[var(--accent-signal)]"
                >
                  {activeStage.artifactLabel}
                  <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                </a>
              )}

              {noteAnchorId &&
                noteTitle &&
                (activeStage.id === noteRelatedNode || activeStage.id === 'eks') && (
                  <a
                    href={`#${noteAnchorId}`}
                    className="inline-flex min-h-[44px] items-center font-sans text-[13.5px] text-[var(--text-secondary)] underline decoration-[var(--border-hairline)] underline-offset-4 hover:text-[var(--text-primary)]"
                  >
                    Engineering note: {noteTitle} ↓
                  </a>
                )}
            </div>

            <span className="font-mono text-[11px] text-[var(--text-secondary)]">
              {relatedIds.length > 0
                ? `Connected: ${relatedIds
                    .map((rid) => PIPELINE_STAGES.find((s) => s.id === rid)?.shortLabel)
                    .filter(Boolean)
                    .join(' · ')}`
                : ''}
            </span>
          </div>
        </div>

        {showEvidenceInspector && evidenceOpen && activeEvidence && (
          <NodeEvidencePanel
            evidence={activeEvidence}
            onSelectNode={(nodeId) => selectStage(nodeId, true)}
            inlineCodeRenderer={(txt) => <InlineProse text={txt} />}
            onClose={() => {
              setEvidenceOpen(false)
              evidenceTriggerRef.current?.focus()
            }}
          />
        )}
      </div>
    </div>
  )
}
