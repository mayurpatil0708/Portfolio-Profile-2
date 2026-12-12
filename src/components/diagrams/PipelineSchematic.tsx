import { useEffect, useRef, useState } from 'react'
import { ArrowLeft, ArrowRight, ArrowUpRight, FileCode2, Pause, Play } from 'lucide-react'
import { useMediaQuery } from '../../hooks/useMediaQuery'
import { getNodeEvidence } from '../../data/evidence'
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
    | 'Scan report'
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
    shortLabel: 'Revision',
    roleType: 'Revision',
    detail:
      'A commit pushed to GitHub triggers workspace cleanup and SCM checkout at the start of the pipeline.',
    artifactLabel: 'Open repository README',
    artifactUrl:
      'https://github.com/mayurpatil0708/devsecops-netflix/blob/main/README.md#step-8--ci-pipeline-build--quality-gate',
  },
  {
    id: 'jenkins',
    stepNumber: 2,
    label: 'Jenkins CI build',
    shortLabel: 'Jenkins CI',
    roleType: 'Orchestration',
    detail:
      'Jenkins (:8080) coordinates JDK 17, NodeJS tooling, and scoped credentials (sonar-token, docker, k8s, mail) outside Git.',
    artifactLabel: 'Inspect Jenkins proof',
    artifactUrl:
      'https://github.com/mayurpatil0708/devsecops-netflix/blob/main/netflix_deployment_proof/1%20jenkins%201.png',
  },
  {
    id: 'sonarqube',
    stepNumber: 3,
    label: 'SonarQube quality gate',
    shortLabel: 'Quality Gate',
    roleType: 'Enforcing gate',
    detail:
      'Runs static analysis and blocks on /sonarqube-webhook/; this is the enforcing check configured to halt a failing release.',
    artifactLabel: 'Inspect SonarQube proof',
    artifactUrl:
      'https://github.com/mayurpatil0708/devsecops-netflix/blob/main/netflix_deployment_proof/3%20SonarQube%20detailed%20project%20dashboard.png',
    isBranch: 'gate',
  },
  {
    id: 'scans',
    stepNumber: 4,
    label: 'OWASP & Trivy reports',
    shortLabel: 'Scan reports',
    roleType: 'Scan report',
    detail:
      'OWASP Dependency-Check and Trivy (trivy fs . and trivy image) generate audit files (trivyfs.txt, trivyimage.txt) sent via Gmail SMTP without halting builds.',
    artifactLabel: 'Read security scan step',
    artifactUrl:
      'https://github.com/mayurpatil0708/devsecops-netflix/blob/main/README.md#step-9--security-scans',
    isBranch: 'report',
  },
  {
    id: 'docker',
    stepNumber: 5,
    label: 'Container image',
    shortLabel: 'Docker image',
    roleType: 'Container image',
    detail:
      'A two-stage Dockerfile builds the Vite React bundle inside node:20-alpine, copies dist/ into nginx:stable-alpine, and pushes the image to Docker Hub.',
    artifactLabel: 'Open Dockerfile',
    artifactUrl: 'https://github.com/mayurpatil0708/devsecops-netflix/blob/main/Dockerfile',
  },
  {
    id: 'eks',
    stepNumber: 6,
    label: 'EKS workload',
    shortLabel: 'Amazon EKS',
    roleType: 'EKS workload',
    detail:
      'Applies Kubernetes manifests (2 replicas on port 80 behind a LoadBalancer Service at nodePort 30007) onto the Terraform-provisioned EKS_CLUSTER.',
    artifactLabel: 'Open Kubernetes manifest',
    artifactUrl:
      'https://github.com/mayurpatil0708/devsecops-netflix/blob/main/Kubernetes/deployment.yml',
  },
  {
    id: 'terraform',
    stepNumber: 7,
    label: 'Terraform cluster provisioner',
    shortLabel: 'Terraform',
    roleType: 'Infrastructure',
    detail:
      'A separate parameterized Jenkins job runs EKS_TERRAFORM/ (EKS_CLUSTER, Node-cloud t2.medium worker group, IAM roles, S3 backend) independently of app commits.',
    artifactLabel: 'Open Terraform config',
    artifactUrl:
      'https://github.com/mayurpatil0708/devsecops-netflix/blob/main/EKS_TERRAFORM/main.tf',
    isBranch: 'infra',
  },
  {
    id: 'monitoring',
    stepNumber: 8,
    label: 'Prometheus & Grafana',
    shortLabel: 'Telemetry',
    roleType: 'Telemetry',
    detail:
      'An independent t2.medium host runs Prometheus (:9090), Node Exporter (:9100, Dashboard 1860), and Grafana (:3000, Dashboard 9964) out-of-band.',
    artifactLabel: 'Open Grafana proof',
    artifactUrl:
      'https://github.com/mayurpatil0708/devsecops-netflix/blob/main/netflix_deployment_proof/2%20grafana%20health%20dashboard.png',
    isBranch: 'telemetry',
  },
]

const RELEASE_TRACE_IDS = ['source', 'jenkins', 'sonarqube', 'docker', 'scans', 'eks']
const STEP_ORDER_IDS = [
  'source',
  'jenkins',
  'sonarqube',
  'scans',
  'docker',
  'eks',
  'terraform',
  'monitoring',
]

// Direct dependencies highlighted during Inspect state
const DEPENDENCIES: Record<string, string[]> = {
  source: ['jenkins'],
  jenkins: ['source', 'sonarqube', 'scans', 'docker', 'monitoring'],
  sonarqube: ['jenkins', 'docker'],
  scans: ['jenkins', 'docker'],
  docker: ['jenkins', 'sonarqube', 'scans', 'eks'],
  eks: ['docker', 'terraform', 'monitoring'],
  terraform: ['eks'],
  monitoring: ['jenkins', 'eks'],
}

const SPINE_X_BY_STAGE: Record<string, number> = {
  source: 94,
  jenkins: 292,
  sonarqube: 432,
  scans: 576,
  docker: 576,
  eks: 822,
  terraform: 822,
  monitoring: 822,
}

interface PipelineSchematicProps {
  reducedMotion: boolean
  selectedNode?: string
  onSelectNode?: (nodeId: string) => void
  showEvidenceInspector?: boolean
  initialEvidenceOpen?: boolean
  noteAnchorId?: string
  noteTitle?: string
  noteRelatedNode?: string
}

function isValidStage(id?: string): id is string {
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

  const [internalId, setInternalId] = useState<string>(validPropNode || 'eks')
  const [traceState, setTraceState] = useState<'idle' | 'playing' | 'paused'>('idle')
  const [traceIndex, setTraceIndex] = useState<number>(RELEASE_TRACE_IDS.length - 1)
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

  // Advance trace automatically while playing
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

    // Start fresh from Stage 1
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

  const activeStage = PIPELINE_STAGES.find((s) => s.id === activeId) ?? PIPELINE_STAGES[5]
  const currentStepIndex = Math.max(0, STEP_ORDER_IDS.indexOf(activeStage.id)) + 1
  const relatedIds = DEPENDENCIES[activeStage.id] ?? []
  const isNodeEmphasized = (id: string) => activeStage.id === id || relatedIds.includes(id)
  const signalX = SPINE_X_BY_STAGE[activeStage.id] ?? 822
  const activeEvidence = showEvidenceInspector
    ? getNodeEvidence('devsecops-on-eks', activeStage.id)
    : undefined

  return (
    <div className="flex flex-col gap-4">
      {/* Controls & Quiet Progress Count */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handlePlayPauseTrace}
            className="inline-flex min-h-[44px] min-w-[144px] items-center justify-center gap-2 bg-[var(--paper-ink)] px-4 font-sans text-[13.5px] font-medium text-[var(--paper-raised)] transition-colors duration-150 hover:bg-[var(--vermilion-dark)]"
          >
            {traceState === 'playing' ? (
              <>
                <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                Pause trace
              </>
            ) : traceState === 'paused' ? (
              <>
                <Play className="h-3.5 w-3.5" aria-hidden="true" />
                Resume trace
              </>
            ) : (
              <>
                <Play className="h-3.5 w-3.5" aria-hidden="true" />
                Trace a release
              </>
            )}
          </button>

          <div className="inline-flex items-center border border-[var(--paper-rule)] bg-[var(--paper-raised)]">
            <button
              type="button"
              onClick={() => stepBy(-1)}
              className="inline-flex min-h-[42px] items-center gap-1 px-3 font-sans text-[13.5px] text-[var(--paper-ink)] transition-colors duration-150 hover:bg-[var(--paper-sunken)]"
              aria-label="Previous pipeline stage"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              Previous
            </button>
            <span className="h-5 w-[1px] bg-[var(--paper-rule)]" aria-hidden="true" />
            <button
              type="button"
              onClick={() => stepBy(1)}
              className="inline-flex min-h-[42px] items-center gap-1 px-3 font-sans text-[13.5px] text-[var(--paper-ink)] transition-colors duration-150 hover:bg-[var(--paper-sunken)]"
              aria-label="Next pipeline stage"
            >
              Next
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>

          <span className="px-1 font-sans text-[13px] text-[var(--paper-muted)]">
            Stage {currentStepIndex} of {STEP_ORDER_IDS.length}
          </span>
        </div>

        {/* Legend distinguishing enforcing gate vs scan reports vs telemetry */}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-sans text-[12px] text-[var(--paper-muted)]">
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-[2.5px] w-4 bg-[#FF6747]" aria-hidden="true" />
            Release route
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-2.5 border-2 border-[#1D1E1A] bg-[#F8F6F0]" aria-hidden="true" />
            Enforcing gate
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block w-4 border-t-2 border-dashed border-[#56564E]" aria-hidden="true" />
            Audit report
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block w-4 border-t-2 border-dashed border-[#33577A]" aria-hidden="true" />
            Observation
          </span>
        </div>
      </div>

      {/* Desktop Left-to-Right Release Strip vs Phone Vertical Sequence */}
      {isWide ? (
        <div className="border-y border-[var(--paper-rule)] bg-[var(--paper-raised)] px-3 py-4 sm:px-5">
          <svg
            viewBox="0 0 960 342"
            className="h-auto w-full select-none"
            role="img"
            aria-label="DevSecOps release strip: Source revision enters Jenkins CI, passes the enforcing SonarQube quality gate and non-blocking OWASP/Trivy scan reports, builds a two-stage Alpine Nginx container image, and deploys onto Terraform-provisioned Amazon EKS while Prometheus and Grafana observe out-of-band."
          >
            <defs>
              <marker id="eks-arr-hot" markerWidth="7" markerHeight="7" refX="5.5" refY="3.5" orient="auto">
                <path d="M 0 0 L 7 3.5 L 0 7 z" fill="#FF6747" />
              </marker>
              <marker id="eks-arr-ink" markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto">
                <path d="M 0 0 L 6 3 L 0 6 z" fill="#56564E" />
              </marker>
              <marker id="eks-arr-steel" markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto">
                <path d="M 0 0 L 6 3 L 0 6 z" fill="#33577A" />
              </marker>
            </defs>

            {/* Frame Track Headers along top */}
            <g fontFamily="IBM Plex Mono, monospace" fontSize="9.5" fill="#56564E">
              <text x="34" y="18">01 · REVISION</text>
              <text x="218" y="18">02 · CI &amp; VERIFICATION</text>
              <text x="502" y="18">03 · ARTIFACT &amp; SCANS</text>
              <text x="720" y="18">04 · WORKLOAD &amp; INFRA</text>
            </g>

            {/* Frame Vertical Hairlines separating successive frames */}
            {[204, 488, 706].map((fx) => (
              <line key={fx} x1={fx} y1="10" x2={fx} y2="236" stroke="#E2DFD5" strokeWidth="1" />
            ))}

            {/* MAIN CONTINUOUS RELEASE SPINE */}
            <line x1="94" y1="146" x2="822" y2="146" stroke="#D0CCC0" strokeWidth="3.5" />
            <line
              x1="94"
              y1="146"
              x2={signalX}
              y2="146"
              stroke="#FF6747"
              strokeWidth="3.5"
              style={{
                transition: reducedMotion ? 'none' : 'all 320ms cubic-bezier(0.22, 1, 0.36, 1)',
              }}
            />

            {/* Directional flow arrows along spine */}
            {[192, 390, 492, 694].map((ax) => {
              const reached = signalX >= ax
              return (
                <line
                  key={ax}
                  x1={ax - 12}
                  y1="146"
                  x2={ax + 8}
                  y2="146"
                  stroke={reached ? '#FF6747' : '#56564E'}
                  strokeWidth="2.5"
                  markerEnd={reached ? 'url(#eks-arr-hot)' : 'url(#eks-arr-ink)'}
                />
              )
            })}

            {/* Moving Signal Bead */}
            {!reducedMotion && (
              <g
                style={{
                  transform: `translateX(${signalX}px)`,
                  transition: 'transform 320ms cubic-bezier(0.22, 1, 0.36, 1)',
                }}
              >
                <circle cx="0" cy="146" r="9" fill="#FF6747" opacity="0.22" />
                <circle cx="0" cy="146" r="4.5" fill="#FF6747" stroke="#F8F6F0" strokeWidth="1.5" />
              </g>
            )}

            {/* ─── FRAME 1: SOURCE REVISION (Git branch glyph + beside annotation) ─── */}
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
                x="28"
                y="112"
                width="156"
                height="68"
                fill={activeId === 'source' ? '#1D1E1A' : '#F2EFE7'}
                stroke={activeId === 'source' ? '#FF6747' : isNodeEmphasized('source') ? '#1D1E1A' : '#A9A69E'}
                strokeWidth={activeId === 'source' ? '2.2' : '1.4'}
              />
              <g opacity={isNodeEmphasized('source') ? 1 : 0.55}>
                {/* Commit graph glyph */}
                <line x1="46" y1="128" x2="46" y2="164" stroke={activeId === 'source' ? '#FF6747' : '#56564E'} strokeWidth="1.6" />
                <path d="M 46 154 C 54 154 58 148 58 140" fill="none" stroke="#FF6747" strokeWidth="1.6" />
                <circle cx="46" cy="134" r="3.5" fill="#FF6747" />
                <circle cx="58" cy="140" r="3" fill={activeId === 'source' ? '#F2F0E9' : '#1D1E1A'} />
                <circle cx="46" cy="158" r="3" fill={activeId === 'source' ? '#F2F0E9' : '#1D1E1A'} />
                <text
                  x="72"
                  y="141"
                  fontFamily="IBM Plex Sans, sans-serif"
                  fontSize="12.5"
                  fontWeight="600"
                  fill={activeId === 'source' ? '#F2F0E9' : '#1D1E1A'}
                >
                  Source Revision
                </text>
                <text
                  x="72"
                  y="159"
                  fontFamily="IBM Plex Mono, monospace"
                  fontSize="9.5"
                  fill={activeId === 'source' ? '#D0CCC0' : '#56564E'}
                >
                  GitHub · main
                </text>
              </g>
            </g>

            {/* ─── FRAME 2: JENKINS CI & ENFORCING SONARQUBE GATE ─── */}
            <g
              role="button"
              tabIndex={0}
              aria-label="Stage 2: Jenkins CI build"
              aria-pressed={activeId === 'jenkins'}
              onClick={() => selectStage('jenkins')}
              onKeyDown={(e) => handleSvgKeyDown(e, 'jenkins')}
              className="cursor-pointer focus:outline-none"
            >
              <rect
                x="218"
                y="112"
                width="148"
                height="68"
                fill={activeId === 'jenkins' ? '#1D1E1A' : '#F2EFE7'}
                stroke={activeId === 'jenkins' ? '#FF6747' : isNodeEmphasized('jenkins') ? '#1D1E1A' : '#A9A69E'}
                strokeWidth={activeId === 'jenkins' ? '2.2' : '1.4'}
              />
              <g opacity={isNodeEmphasized('jenkins') ? 1 : 0.55}>
                {/* Runner gear/bars glyph */}
                <rect x="230" y="128" width="16" height="34" fill="none" stroke={activeId === 'jenkins' ? '#FF6747' : '#56564E'} strokeWidth="1.3" />
                <line x1="234" y1="136" x2="242" y2="136" stroke="#FF6747" strokeWidth="2" />
                <line x1="234" y1="144" x2="242" y2="144" stroke={activeId === 'jenkins' ? '#F2F0E9' : '#1D1E1A'} strokeWidth="1.5" />
                <line x1="234" y1="152" x2="242" y2="152" stroke={activeId === 'jenkins' ? '#F2F0E9' : '#1D1E1A'} strokeWidth="1.5" />
                <text
                  x="255"
                  y="141"
                  fontFamily="IBM Plex Sans, sans-serif"
                  fontSize="12.5"
                  fontWeight="600"
                  fill={activeId === 'jenkins' ? '#F2F0E9' : '#1D1E1A'}
                >
                  Jenkins CI
                </text>
                <text
                  x="255"
                  y="159"
                  fontFamily="IBM Plex Mono, monospace"
                  fontSize="9.5"
                  fill={activeId === 'jenkins' ? '#D0CCC0' : '#56564E'}
                >
                  Runner :8080
                </text>
              </g>
            </g>

            {/* Enforcing Gate inline interlock (SonarQube Quality Gate) */}
            <g
              role="button"
              tabIndex={0}
              aria-label="Stage 3: SonarQube quality gate (enforcing)"
              aria-pressed={activeId === 'sonarqube'}
              onClick={() => selectStage('sonarqube')}
              onKeyDown={(e) => handleSvgKeyDown(e, 'sonarqube')}
              className="cursor-pointer focus:outline-none"
            >
              {/* Gate vertical interlock bar below box */}
              <line x1="432" y1="168" x2="432" y2="184" stroke="#1D1E1A" strokeWidth="2" />
              <rect
                x="388"
                y="124"
                width="88"
                height="44"
                fill={activeId === 'sonarqube' ? '#1D1E1A' : '#F8F6F0'}
                stroke={activeId === 'sonarqube' ? '#FF6747' : isNodeEmphasized('sonarqube') ? '#1D1E1A' : '#8C8B84'}
                strokeWidth={activeId === 'sonarqube' ? '2.4' : '2'}
              />
              {/* Double interlock border */}
              <rect
                x="392"
                y="128"
                width="80"
                height="36"
                fill="none"
                stroke={activeId === 'sonarqube' ? '#FF6747' : '#C43E22'}
                strokeWidth="1"
              />
              <g opacity={isNodeEmphasized('sonarqube') ? 1 : 0.6}>
                <text
                  x="432"
                  y="144"
                  textAnchor="middle"
                  fontFamily="IBM Plex Sans, sans-serif"
                  fontSize="11.5"
                  fontWeight="600"
                  fill={activeId === 'sonarqube' ? '#F2F0E9' : '#1D1E1A'}
                >
                  SonarQube
                </text>
                <text
                  x="432"
                  y="158"
                  textAnchor="middle"
                  fontFamily="IBM Plex Mono, monospace"
                  fontSize="8.5"
                  fill={activeId === 'sonarqube' ? '#FF6747' : '#C43E22'}
                >
                  GATE · HALT
                </text>
                {/* Annotation cleanly below gate */}
                <text x="432" y="196" textAnchor="middle" fontFamily="IBM Plex Mono, monospace" fontSize="8.5" fill="#C43E22">
                  ENFORCING CHECK
                </text>
                <text x="432" y="209" textAnchor="middle" fontFamily="IBM Plex Mono, monospace" fontSize="8" fill="#56564E">
                  /sonarqube-webhook/
                </text>
              </g>
            </g>

            {/* ─── FRAME 3: CONTAINER IMAGE ARTIFACT + NON-BLOCKING AUDIT REPORTS ─── */}
            {/* Non-blocking Scan Reports Sheet above */}
            <path
              d="M 332 112 L 332 58 L 500 58"
              fill="none"
              stroke="#56564E"
              strokeWidth="1.2"
              strokeDasharray="4 3"
              markerEnd="url(#eks-arr-ink)"
              opacity={isNodeEmphasized('scans') ? 1 : 0.45}
            />
            <path
              d="M 596 110 L 596 86"
              fill="none"
              stroke="#56564E"
              strokeWidth="1.2"
              strokeDasharray="4 3"
              markerEnd="url(#eks-arr-ink)"
              opacity={isNodeEmphasized('scans') ? 1 : 0.45}
            />
            <g
              role="button"
              tabIndex={0}
              aria-label="Stage 4: OWASP and Trivy scan reports (audit only)"
              aria-pressed={activeId === 'scans'}
              onClick={() => selectStage('scans')}
              onKeyDown={(e) => handleSvgKeyDown(e, 'scans')}
              className="cursor-pointer focus:outline-none"
            >
              <rect
                x="504"
                y="32"
                width="184"
                height="50"
                fill={activeId === 'scans' ? '#1D1E1A' : '#F2EFE7'}
                stroke={activeId === 'scans' ? '#FF6747' : '#56564E'}
                strokeWidth={activeId === 'scans' ? '2' : '1.2'}
                strokeDasharray={activeId === 'scans' ? undefined : '4 2'}
              />
              <g opacity={isNodeEmphasized('scans') ? 1 : 0.6}>
                <text
                  x="596"
                  y="53"
                  textAnchor="middle"
                  fontFamily="IBM Plex Sans, sans-serif"
                  fontSize="11.5"
                  fontWeight="600"
                  fill={activeId === 'scans' ? '#F2F0E9' : '#1D1E1A'}
                >
                  OWASP &amp; Trivy Reports
                </text>
                <text
                  x="596"
                  y="70"
                  textAnchor="middle"
                  fontFamily="IBM Plex Mono, monospace"
                  fontSize="8.5"
                  fill={activeId === 'scans' ? '#D0CCC0' : '#56564E'}
                >
                  REPORT ONLY · trivyfs/image.txt
                </text>
              </g>
            </g>

            {/* Recognizable Two-Stage Container Image Artifact */}
            <g
              role="button"
              tabIndex={0}
              aria-label="Stage 5: Two-stage Docker container image"
              aria-pressed={activeId === 'docker'}
              onClick={() => selectStage('docker')}
              onKeyDown={(e) => handleSvgKeyDown(e, 'docker')}
              className="cursor-pointer focus:outline-none"
            >
              {/* Layered container vessel silhouette */}
              <rect
                x="504"
                y="110"
                width="176"
                height="72"
                fill={activeId === 'docker' ? '#1D1E1A' : '#F2EFE7'}
                stroke={activeId === 'docker' ? '#FF6747' : isNodeEmphasized('docker') ? '#1D1E1A' : '#A9A69E'}
                strokeWidth={activeId === 'docker' ? '2.2' : '1.4'}
              />
              <g opacity={isNodeEmphasized('docker') ? 1 : 0.6}>
                {/* Container isometric/stacked vessel icon on left */}
                <polygon
                  points="516,129 532,122 548,129 532,136"
                  fill={activeId === 'docker' ? '#2B2D29' : '#E6E2D8'}
                  stroke="#FF6747"
                  strokeWidth="1.3"
                />
                <polygon
                  points="516,129 532,136 532,158 516,151"
                  fill={activeId === 'docker' ? '#252723' : '#DCD7CA'}
                  stroke={activeId === 'docker' ? '#A9A69E' : '#56564E'}
                  strokeWidth="1.1"
                />
                <polygon
                  points="532,136 548,129 548,151 532,158"
                  fill={activeId === 'docker' ? '#171916' : '#CFCAC0'}
                  stroke={activeId === 'docker' ? '#A9A69E' : '#56564E'}
                  strokeWidth="1.1"
                />
                {/* Layer division line */}
                <line x1="516" y1="140" x2="532" y2="147" stroke="#FF6747" strokeWidth="1.2" />
                <line x1="532" y1="147" x2="548" y2="140" stroke="#FF6747" strokeWidth="1.2" />

                {/* Annotations beside the artifact */}
                <text
                  x="558"
                  y="134"
                  fontFamily="IBM Plex Sans, sans-serif"
                  fontSize="12.5"
                  fontWeight="600"
                  fill={activeId === 'docker' ? '#F2F0E9' : '#1D1E1A'}
                >
                  Container Image
                </text>
                <text
                  x="558"
                  y="151"
                  fontFamily="IBM Plex Mono, monospace"
                  fontSize="9"
                  fill={activeId === 'docker' ? '#FF6747' : '#C43E22'}
                >
                  node:20 → nginx:alpine
                </text>
                <text
                  x="558"
                  y="166"
                  fontFamily="IBM Plex Mono, monospace"
                  fontSize="8.5"
                  fill={activeId === 'docker' ? '#D0CCC0' : '#56564E'}
                >
                  Docker Hub registry
                </text>
              </g>
            </g>

            {/* ─── FRAME 4: AMAZON EKS WORKLOAD + TERRAFORM INFRA PROVISIONER ─── */}
            <g
              role="button"
              tabIndex={0}
              aria-label="Stage 6: Amazon EKS workload"
              aria-pressed={activeId === 'eks'}
              onClick={() => selectStage('eks')}
              onKeyDown={(e) => handleSvgKeyDown(e, 'eks')}
              className="cursor-pointer focus:outline-none"
            >
              <rect
                x="714"
                y="96"
                width="226"
                height="96"
                fill={activeId === 'eks' ? '#1D1E1A' : '#F2EFE7'}
                stroke={activeId === 'eks' ? '#FF6747' : isNodeEmphasized('eks') ? '#1D1E1A' : '#A9A69E'}
                strokeWidth={activeId === 'eks' ? '2.2' : '1.5'}
              />
              <g opacity={isNodeEmphasized('eks') ? 1 : 0.6}>
                <text
                  x="728"
                  y="114"
                  fontFamily="IBM Plex Mono, monospace"
                  fontSize="9.5"
                  fontWeight="600"
                  fill={activeId === 'eks' ? '#FF6747' : '#C43E22'}
                >
                  EKS_CLUSTER · kubectl apply
                </text>
                {/* Two Pod Capsules inside cluster */}
                {[728, 830].map((px, idx) => (
                  <g key={px}>
                    <rect
                      x={px}
                      y="124"
                      width="94"
                      height="32"
                      fill={activeId === 'eks' ? '#2B2D29' : '#F8F6F0'}
                      stroke={activeId === 'eks' ? '#FF6747' : '#1D1E1A'}
                      strokeWidth="1.2"
                    />
                    <circle cx={px + 12} cy="140" r="3.5" fill="#FF6747" />
                    <text
                      x={px + 22}
                      y="139"
                      fontFamily="IBM Plex Mono, monospace"
                      fontSize="9"
                      fontWeight="600"
                      fill={activeId === 'eks' ? '#F2F0E9' : '#1D1E1A'}
                    >
                      Pod 0{idx + 1}
                    </text>
                    <text
                      x={px + 22}
                      y="150"
                      fontFamily="IBM Plex Mono, monospace"
                      fontSize="8"
                      fill={activeId === 'eks' ? '#D0CCC0' : '#56564E'}
                    >
                      :80 · alpine
                    </text>
                  </g>
                ))}
                {/* LoadBalancer Service Bar */}
                <text
                  x="728"
                  y="177"
                  fontFamily="IBM Plex Mono, monospace"
                  fontSize="8.5"
                  fill={activeId === 'eks' ? '#D0CCC0' : '#56564E'}
                >
                  Service: LoadBalancer · nodePort 30007
                </text>
              </g>
            </g>

            {/* Separate Terraform Provisioner underneath EKS */}
            <line
              x1="826"
              y1="254"
              x2="826"
              y2="196"
              stroke="#56564E"
              strokeWidth="1.4"
              strokeDasharray="3 3"
              markerEnd="url(#eks-arr-ink)"
              opacity={isNodeEmphasized('terraform') ? 1 : 0.45}
            />
            <g
              role="button"
              tabIndex={0}
              aria-label="Stage 7: Terraform cluster provisioner"
              aria-pressed={activeId === 'terraform'}
              onClick={() => selectStage('terraform')}
              onKeyDown={(e) => handleSvgKeyDown(e, 'terraform')}
              opacity={isNodeEmphasized('terraform') ? 1 : 0.48}
              className="cursor-pointer focus:outline-none"
            >
              <rect
                x="720"
                y="256"
                width="212"
                height="58"
                fill={activeId === 'terraform' ? '#1D1E1A' : '#F2EFE7'}
                stroke={activeId === 'terraform' ? '#FF6747' : '#56564E'}
                strokeWidth={activeId === 'terraform' ? '2' : '1.2'}
                strokeDasharray={activeId === 'terraform' ? undefined : '4 3'}
              />
              <text
                x="826"
                y="279"
                textAnchor="middle"
                fontFamily="IBM Plex Sans, sans-serif"
                fontSize="12"
                fontWeight="600"
                fill={activeId === 'terraform' ? '#F2F0E9' : '#1D1E1A'}
              >
                Terraform Provisioner
              </text>
              <text
                x="826"
                y="298"
                textAnchor="middle"
                fontFamily="IBM Plex Mono, monospace"
                fontSize="9"
                fill={activeId === 'terraform' ? '#D0CCC0' : '#56564E'}
              >
                Separate run · Node-cloud · S3 state
              </text>
            </g>

            {/* ─── OUT-OF-BAND OBSERVATION BRANCH (Steel Blue, visually distinct) ─── */}
            <g opacity={isNodeEmphasized('monitoring') ? 1 : 0.55}>
              <path
                d="M 292 180 L 292 285 L 368 285"
                fill="none"
                stroke="#33577A"
                strokeWidth="1.4"
                strokeDasharray="4 3"
                markerEnd="url(#eks-arr-steel)"
              />
              <path
                d="M 744 192 L 744 226 L 680 226 L 680 285 L 642 285"
                fill="none"
                stroke="#33577A"
                strokeWidth="1.4"
                strokeDasharray="4 3"
                markerEnd="url(#eks-arr-steel)"
              />
              <g
                role="button"
                tabIndex={0}
                aria-label="Stage 8: Prometheus and Grafana out-of-band telemetry"
                aria-pressed={activeId === 'monitoring'}
                onClick={() => selectStage('monitoring')}
                onKeyDown={(e) => handleSvgKeyDown(e, 'monitoring')}
                className="cursor-pointer focus:outline-none"
              >
                <rect
                  x="372"
                  y="256"
                  width="266"
                  height="58"
                  fill={activeId === 'monitoring' ? '#33577A' : '#EEF2F5'}
                  stroke="#33577A"
                  strokeWidth={activeId === 'monitoring' ? '2.2' : '1.4'}
                  strokeDasharray={activeId === 'monitoring' ? undefined : '5 3'}
                />
                <text
                  x="505"
                  y="279"
                  textAnchor="middle"
                  fontFamily="IBM Plex Sans, sans-serif"
                  fontSize="12"
                  fontWeight="600"
                  fill={activeId === 'monitoring' ? '#F2F0E9' : '#1D1E1A'}
                >
                  Prometheus &amp; Grafana Telemetry
                </text>
                <text
                  x="505"
                  y="298"
                  textAnchor="middle"
                  fontFamily="IBM Plex Mono, monospace"
                  fontSize="9"
                  fill={activeId === 'monitoring' ? '#E6E2D8' : '#33577A'}
                >
                  Out-of-band · :9090 / :3000 · IDs 1860 &amp; 9964
                </text>
              </g>
            </g>
          </svg>
        </div>
      ) : (
        /* Phone Reflow: Compact vertical release sequence with clear role badges */
        <div className="relative pl-5">
          <span
            aria-hidden="true"
            className="absolute bottom-5 left-[7px] top-5 w-[2px] bg-[var(--vermilion)]"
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
                  className={`relative block w-full border p-3 text-left transition-colors duration-150 ${
                    isSel
                      ? 'border-[var(--vermilion-dark)] bg-[var(--paper-ink)] text-[var(--paper-raised)]'
                      : isRel
                        ? 'border-[var(--vermilion-dark)] bg-[var(--paper-raised)] text-[var(--paper-ink)]'
                        : 'border-[var(--paper-rule)] bg-[var(--paper-raised)] text-[var(--paper-ink)]'
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className={`absolute -left-[18px] top-4 h-2.5 w-2.5 rounded-full border-2 ${
                      isSel
                        ? 'border-[var(--vermilion)] bg-[var(--vermilion)]'
                        : 'border-[var(--vermilion)] bg-[var(--paper)]'
                    }`}
                  />
                  <div className="flex items-center justify-between gap-2 font-mono text-[10.5px]">
                    <span className={isSel ? 'text-[var(--vermilion)]' : 'text-[var(--vermilion-dark)]'}>
                      0{stage.stepNumber} · {stage.shortLabel}
                    </span>
                    <span
                      className={`border px-1.5 py-0.5 text-[9.5px] ${
                        isSel
                          ? 'border-[var(--graphite-edge)] text-[#DEDBD2]'
                          : 'border-[var(--paper-rule)] text-[var(--paper-muted)]'
                      }`}
                    >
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
            className={`mt-2.5 w-full border border-dashed p-3 text-left font-sans text-[13.5px] transition-colors duration-150 ${
              activeStage.id === 'monitoring'
                ? 'border-[var(--steel-dark)] bg-[var(--steel-dark)] text-[var(--paper-raised)]'
                : 'border-[var(--steel-dark)] bg-[#EEF2F5] text-[var(--steel-dark)]'
            }`}
          >
            <strong className="font-medium">08 · Telemetry branch:</strong> Prometheus (:9090) &amp; Grafana (:3000) observe out-of-band.
          </button>
        </div>
      )}

      {/* Stable Stage Explanation, Inline Evidence Inspector & Contextual Links */}
      <div className="border-l-2 border-[var(--vermilion-dark)] bg-[var(--paper-raised)] px-4 py-3.5">
        <div className="flex min-h-[96px] flex-col justify-between" role="status" aria-live="polite">
          <div>
            <div className="mb-1 flex flex-wrap items-baseline justify-between gap-2">
              <span className="font-sans text-[15.5px] font-semibold text-[var(--paper-ink)]">
                0{activeStage.stepNumber}. {activeStage.label}
              </span>
              <span className="font-mono text-[11px] uppercase tracking-[0.04em] text-[var(--vermilion-dark)]">
                {activeStage.roleType}
              </span>
            </div>
            <p className="max-w-[68ch] font-sans text-[15px] leading-[1.55] text-[var(--paper-muted)]">
              {activeStage.detail}
            </p>
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-4">
              {activeEvidence && (
                <button
                  ref={evidenceTriggerRef}
                  type="button"
                  aria-expanded={evidenceOpen}
                  onClick={() => setEvidenceOpen((open) => !open)}
                  className="inline-flex min-h-[38px] items-center gap-1.5 border border-[var(--paper-ink)] bg-[var(--paper)] px-3.5 font-sans text-[13.5px] font-medium text-[var(--paper-ink)] transition-colors duration-150 hover:border-[var(--vermilion-dark)] hover:text-[var(--vermilion-dark)]"
                >
                  <FileCode2 className="h-3.5 w-3.5" aria-hidden="true" />
                  {evidenceOpen ? 'Hide evidence' : activeEvidence.actionLabel}
                </button>
              )}

              {activeStage.artifactLabel && activeStage.artifactUrl && (
                <a
                  href={activeStage.artifactUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex min-h-[38px] items-center gap-1 font-sans text-[14px] font-medium text-[var(--steel-dark)] underline decoration-[var(--paper-rule)] underline-offset-4 hover:text-[var(--vermilion-dark)]"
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
                    className="inline-flex min-h-[38px] items-center font-sans text-[13.5px] text-[var(--paper-muted)] underline decoration-[var(--paper-rule)] underline-offset-4 hover:text-[var(--paper-ink)]"
                  >
                    Engineering note: {noteTitle} ↓
                  </a>
                )}
            </div>

            <span className="font-mono text-[11px] text-[var(--paper-muted)]">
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
