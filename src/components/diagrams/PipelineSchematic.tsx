import { useEffect, useRef, useState } from 'react'
import { ArrowLeft, ArrowRight, ArrowUpRight, Play } from 'lucide-react'
import { useMediaQuery } from '../../hooks/useMediaQuery'

export interface PipelineStage {
  id: string
  stepNumber: number
  label: string
  shortLabel: string
  roleType: 'Revision' | 'Orchestration' | 'Enforcing gate' | 'Scan report' | 'Container image' | 'EKS workload' | 'Telemetry'
  detail: string
  artifactLabel?: string
  artifactUrl?: string
  x: number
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
    artifactUrl: 'https://github.com/mayurpatil0708/devsecops-netflix/blob/main/README.md#step-8--ci-pipeline-build--quality-gate',
    x: 110,
  },
  {
    id: 'jenkins',
    stepNumber: 2,
    label: 'Jenkins CI build',
    shortLabel: 'Jenkins CI',
    roleType: 'Orchestration',
    detail:
      'Jenkins (:8080) coordinates JDK 17, NodeJS tooling, and scoped credentials (sonar-token, docker, k8s, mail) so secrets remain outside Git.',
    artifactLabel: 'Inspect Jenkins proof',
    artifactUrl: 'https://github.com/mayurpatil0708/devsecops-netflix/blob/main/netflix_deployment_proof/1%20jenkins%201.png',
    x: 310,
  },
  {
    id: 'sonarqube',
    stepNumber: 3,
    label: 'SonarQube quality gate',
    shortLabel: 'SonarQube',
    roleType: 'Enforcing gate',
    detail:
      'Runs static code analysis and waits on /sonarqube-webhook/. This is the documented quality gate configured to halt a failing release.',
    artifactLabel: 'Inspect SonarQube proof',
    artifactUrl: 'https://github.com/mayurpatil0708/devsecops-netflix/blob/main/netflix_deployment_proof/3%20SonarQube%20detailed%20project%20dashboard.png',
    x: 310,
    isBranch: 'gate',
  },
  {
    id: 'scans',
    stepNumber: 4,
    label: 'OWASP & Trivy reports',
    shortLabel: 'Scan reports',
    roleType: 'Scan report',
    detail:
      'OWASP Dependency-Check and Trivy (trivy fs . and trivy image) generate audit reports (trivyfs.txt, trivyimage.txt) emailed via Gmail SMTP rather than blocking builds.',
    artifactLabel: 'Read security scan step',
    artifactUrl: 'https://github.com/mayurpatil0708/devsecops-netflix/blob/main/README.md#step-9--security-scans',
    x: 530,
    isBranch: 'report',
  },
  {
    id: 'docker',
    stepNumber: 5,
    label: 'Container image',
    shortLabel: 'Docker image',
    roleType: 'Container image',
    detail:
      'A two-stage Dockerfile compiles the React bundle inside node:20-alpine, copies dist/ into nginx:stable-alpine, and pushes the tagged image to Docker Hub.',
    artifactLabel: 'Open Dockerfile',
    artifactUrl: 'https://github.com/mayurpatil0708/devsecops-netflix/blob/main/Dockerfile',
    x: 560,
  },
  {
    id: 'eks',
    stepNumber: 6,
    label: 'EKS workload',
    shortLabel: 'Amazon EKS',
    roleType: 'EKS workload',
    detail:
      'Applies Kubernetes manifests (2 replicas on port 80 behind a LoadBalancer Service at nodePort 30007) onto the EKS_CLUSTER provisioned separately by Terraform.',
    artifactLabel: 'Open Kubernetes manifest',
    artifactUrl: 'https://github.com/mayurpatil0708/devsecops-netflix/blob/main/Kubernetes/deployment.yml',
    x: 800,
  },
  {
    id: 'terraform',
    stepNumber: 7,
    label: 'Terraform cluster provisioner',
    shortLabel: 'Terraform',
    roleType: 'Orchestration',
    detail:
      'A separate parameterized Jenkins pipeline runs EKS_TERRAFORM/ (EKS_CLUSTER, Node-cloud t2.medium node group, IAM roles, S3 backend) independently of app commits.',
    artifactLabel: 'Open Terraform config',
    artifactUrl: 'https://github.com/mayurpatil0708/devsecops-netflix/blob/main/EKS_TERRAFORM/main.tf',
    x: 800,
    isBranch: 'infra',
  },
  {
    id: 'monitoring',
    stepNumber: 8,
    label: 'Prometheus & Grafana',
    shortLabel: 'Telemetry',
    roleType: 'Telemetry',
    detail:
      'A separate t2.medium monitoring host runs Prometheus (:9090), Node Exporter (:9100, Dashboard 1860), and Grafana (:3000, Dashboard 9964) out-of-band.',
    artifactLabel: 'Open Grafana proof',
    artifactUrl: 'https://github.com/mayurpatil0708/devsecops-netflix/blob/main/netflix_deployment_proof/2%20grafana%20health%20dashboard.png',
    x: 560,
    isBranch: 'telemetry',
  },
]

const MAIN_SPINE_IDS = ['source', 'jenkins', 'docker', 'eks']
const STEP_ORDER_IDS = ['source', 'jenkins', 'sonarqube', 'scans', 'docker', 'eks', 'monitoring']

interface PipelineSchematicProps {
  reducedMotion: boolean
  selectedNode?: string
  onSelectNode?: (nodeId: string) => void
}

export function PipelineSchematic({
  reducedMotion,
  selectedNode,
  onSelectNode,
}: PipelineSchematicProps) {
  const isWide = useMediaQuery('(min-width: 768px)')
  const [internalId, setInternalId] = useState<string>(selectedNode || 'eks')
  const [isTracing, setIsTracing] = useState(false)
  const [traceProgress, setTraceProgress] = useState<number>(3) // 0..3 along MAIN_SPINE_IDS
  const timersRef = useRef<number[]>([])

  const activeId = selectedNode ?? internalId

  useEffect(() => {
    if (selectedNode && PIPELINE_STAGES.some((s) => s.id === selectedNode)) {
      setInternalId(selectedNode)
    }
  }, [selectedNode])

  const selectStage = (id: string) => {
    setInternalId(id)
    onSelectNode?.(id)
  }

  const clearTimers = () => {
    for (const id of timersRef.current) window.clearTimeout(id)
    timersRef.current = []
  }

  useEffect(() => clearTimers, [])

  const handleTrace = () => {
    clearTimers()
    if (reducedMotion) {
      setIsTracing(false)
      setTraceProgress(3)
      selectStage('eks')
      return
    }
    setIsTracing(true)
    setTraceProgress(0)
    selectStage(MAIN_SPINE_IDS[0])

    MAIN_SPINE_IDS.slice(1).forEach((id, idx) => {
      const timer = window.setTimeout(() => {
        setTraceProgress(idx + 1)
        selectStage(id)
        if (idx === MAIN_SPINE_IDS.length - 2) setIsTracing(false)
      }, (idx + 1) * 480)
      timersRef.current.push(timer)
    })
  }

  const stepBy = (delta: number) => {
    clearTimers()
    setIsTracing(false)
    const idx = Math.max(0, STEP_ORDER_IDS.indexOf(activeId))
    const nextIdx = (idx + delta + STEP_ORDER_IDS.length) % STEP_ORDER_IDS.length
    const nextId = STEP_ORDER_IDS[nextIdx]
    const spineIdx = MAIN_SPINE_IDS.indexOf(nextId)
    if (spineIdx !== -1) setTraceProgress(spineIdx)
    selectStage(nextId)
  }

  const activeStage = PIPELINE_STAGES.find((s) => s.id === activeId) ?? PIPELINE_STAGES[5]
  const activeSpineX = [110, 310, 560, 800][Math.min(3, Math.max(0, traceProgress))]

  return (
    <div className="flex flex-col gap-5">
      {/* Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleTrace}
            className="inline-flex min-h-[40px] items-center gap-2 bg-[var(--paper-ink)] px-4 font-sans text-[13.5px] font-medium text-[var(--paper-raised)] transition-colors duration-150 hover:bg-[var(--vermilion-dark)]"
          >
            <Play className="h-3.5 w-3.5" aria-hidden="true" />
            {isTracing ? 'Tracing release…' : 'Trace a release'}
          </button>

          <div className="inline-flex items-center border border-[var(--paper-rule)] bg-[var(--paper-raised)]">
            <button
              type="button"
              onClick={() => stepBy(-1)}
              className="inline-flex min-h-[38px] items-center gap-1 px-3 font-sans text-[13px] text-[var(--paper-ink)] transition-colors duration-150 hover:bg-[var(--paper-sunken)]"
              aria-label="Previous pipeline stage"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              Prev
            </button>
            <span className="h-5 w-[1px] bg-[var(--paper-rule)]" aria-hidden="true" />
            <button
              type="button"
              onClick={() => stepBy(1)}
              className="inline-flex min-h-[38px] items-center gap-1 px-3 font-sans text-[13px] text-[var(--paper-ink)] transition-colors duration-150 hover:bg-[var(--paper-sunken)]"
              aria-label="Next pipeline stage"
            >
              Next
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>

        <p className="font-sans text-[13px] text-[var(--paper-muted)]">
          Select any stage to inspect its role and artifact
        </p>
      </div>

      {/* Desktop Illustration vs Dedicated 4-Milestone Phone Illustration */}
      {isWide ? (
        <div className="border-y border-[var(--paper-rule)] bg-[var(--paper-raised)] py-4 sm:px-4">
          <svg
            viewBox="0 0 920 315"
            className="h-auto w-full select-none"
            role="img"
            aria-label="DevSecOps release path from GitHub revision through Jenkins CI, Docker image build, and Amazon EKS workload, with separate branches for SonarQube quality gate, OWASP and Trivy scan reports, Terraform cluster provisioning, and Prometheus/Grafana monitoring."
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

            {/* UPPER CHECK BRANCHES (distinct from main release path) */}
            <g>
              {/* SonarQube Enforcing Gate above Jenkins */}
              <line
                x1="310"
                y1="126"
                x2="310"
                y2="82"
                stroke="#1D1E1A"
                strokeWidth="1.4"
                strokeDasharray="3 3"
                markerEnd="url(#eks-arr-ink)"
              />
              <g onClick={() => selectStage('sonarqube')} className="cursor-pointer">
                <rect
                  x="202"
                  y="24"
                  width="216"
                  height="54"
                  fill={activeId === 'sonarqube' ? '#1D1E1A' : '#F2EFE7'}
                  stroke={activeId === 'sonarqube' ? '#FF6747' : '#1D1E1A'}
                  strokeWidth={activeId === 'sonarqube' ? '2' : '1.4'}
                />
                <text
                  x="310"
                  y="45"
                  textAnchor="middle"
                  fontFamily="IBM Plex Sans, sans-serif"
                  fontSize="12"
                  fontWeight="600"
                  fill={activeId === 'sonarqube' ? '#F2F0E9' : '#1D1E1A'}
                >
                  SonarQube Quality Gate
                </text>
                <text
                  x="310"
                  y="64"
                  textAnchor="middle"
                  fontFamily="IBM Plex Mono, monospace"
                  fontSize="9"
                  fill={activeId === 'sonarqube' ? '#FF6747' : '#C43E22'}
                >
                  Gate · /sonarqube-webhook/
                </text>
              </g>

              {/* OWASP + Trivy Audit Reports branch */}
              <path
                d="M 392 128 L 444 54 L 464 54"
                fill="none"
                stroke="#56564E"
                strokeWidth="1.3"
                strokeDasharray="4 3"
                markerEnd="url(#eks-arr-ink)"
              />
              <path
                d="M 560 128 L 560 80"
                fill="none"
                stroke="#56564E"
                strokeWidth="1.3"
                strokeDasharray="4 3"
                markerEnd="url(#eks-arr-ink)"
              />
              <g onClick={() => selectStage('scans')} className="cursor-pointer">
                <rect
                  x="466"
                  y="24"
                  width="256"
                  height="54"
                  fill={activeId === 'scans' ? '#1D1E1A' : '#F2EFE7'}
                  stroke={activeId === 'scans' ? '#FF6747' : '#56564E'}
                  strokeWidth={activeId === 'scans' ? '2' : '1.2'}
                  strokeDasharray={activeId === 'scans' ? undefined : '4 2'}
                />
                <text
                  x="594"
                  y="45"
                  textAnchor="middle"
                  fontFamily="IBM Plex Sans, sans-serif"
                  fontSize="12"
                  fontWeight="600"
                  fill={activeId === 'scans' ? '#F2F0E9' : '#1D1E1A'}
                >
                  OWASP &amp; Trivy Scans
                </text>
                <text
                  x="594"
                  y="64"
                  textAnchor="middle"
                  fontFamily="IBM Plex Mono, monospace"
                  fontSize="9"
                  fill={activeId === 'scans' ? '#D0CCC0' : '#56564E'}
                >
                  Reports · trivyfs.txt · trivyimage.txt
                </text>
              </g>
            </g>

            {/* MAIN CONTINUOUS VERMILION RELEASE ROUTE */}
            <line x1="110" y1="160" x2="800" y2="160" stroke="#D0CCC0" strokeWidth="3.5" />
            <line
              x1="110"
              y1="160"
              x2={activeSpineX}
              y2="160"
              stroke="#FF6747"
              strokeWidth="3.5"
              style={{ transition: reducedMotion ? 'none' : 'all 340ms cubic-bezier(0.22, 1, 0.36, 1)' }}
            />
            {[210, 435, 680].map((ax, i) => (
              <line
                key={ax}
                x1={ax - 12}
                y1="160"
                x2={ax + 8}
                y2="160"
                stroke={traceProgress > i ? '#FF6747' : '#56564E'}
                strokeWidth="2.5"
                markerEnd={traceProgress > i ? 'url(#eks-arr-hot)' : 'url(#eks-arr-ink)'}
              />
            ))}

            {/* Animated signal bead */}
            {!reducedMotion && (
              <g
                style={{
                  transform: `translateX(${activeSpineX}px)`,
                  transition: 'transform 340ms cubic-bezier(0.22, 1, 0.36, 1)',
                }}
              >
                <circle cx="0" cy="160" r="8" fill="#FF6747" opacity="0.24" />
                <circle cx="0" cy="160" r="4" fill="#FF6747" stroke="#F8F6F0" strokeWidth="1.5" />
              </g>
            )}

            {/* 4 Tangible States along the Release Line */}
            {[
              { id: 'source', title: 'Source Revision', sub: 'GitHub commit', x: 110, w: 148 },
              { id: 'jenkins', title: 'Jenkins CI Build', sub: 'Declarative runner', x: 310, w: 156 },
              { id: 'docker', title: 'Container Image', sub: 'Alpine Nginx · Hub', x: 560, w: 164 },
              { id: 'eks', title: 'EKS Workload', sub: '2 replicas · :80', x: 800, w: 164 },
            ].map((node, i) => {
              const isSel = activeId === node.id
              const isReached = traceProgress >= i
              return (
                <g key={node.id} onClick={() => selectStage(node.id)} className="cursor-pointer">
                  <rect
                    x={node.x - node.w / 2}
                    y="128"
                    width={node.w}
                    height="64"
                    fill={isSel ? '#1D1E1A' : '#F8F6F0'}
                    stroke={isSel || isReached ? '#FF6747' : '#1D1E1A'}
                    strokeWidth={isSel ? '2.2' : '1.4'}
                  />
                  <text
                    x={node.x}
                    y="156"
                    textAnchor="middle"
                    fontFamily="IBM Plex Sans, sans-serif"
                    fontSize="13"
                    fontWeight="600"
                    fill={isSel ? '#F2F0E9' : '#1D1E1A'}
                  >
                    {node.title}
                  </text>
                  <text
                    x={node.x}
                    y="175"
                    textAnchor="middle"
                    fontFamily="IBM Plex Mono, monospace"
                    fontSize="9.5"
                    fill={isSel ? '#D0CCC0' : '#56564E'}
                  >
                    {node.sub}
                  </text>
                </g>
              )
            })}

            {/* LOWER BRANCHES: MONITORING & TERRAFORM INFRASTRUCTURE */}
            <g>
              {/* Out-of-band Monitoring Branch */}
              <path
                d="M 310 192 L 310 262 L 420 262"
                fill="none"
                stroke="#33577A"
                strokeWidth="1.4"
                strokeDasharray="4 3"
                markerEnd="url(#eks-arr-steel)"
              />
              <path
                d="M 756 192 L 756 262 L 664 262"
                fill="none"
                stroke="#33577A"
                strokeWidth="1.4"
                strokeDasharray="4 3"
                markerEnd="url(#eks-arr-steel)"
              />
              <g onClick={() => selectStage('monitoring')} className="cursor-pointer">
                <rect
                  x="424"
                  y="234"
                  width="236"
                  height="54"
                  fill={activeId === 'monitoring' ? '#33577A' : '#F2EFE7'}
                  stroke="#33577A"
                  strokeWidth={activeId === 'monitoring' ? '2' : '1.3'}
                  strokeDasharray={activeId === 'monitoring' ? undefined : '5 3'}
                />
                <text
                  x="542"
                  y="256"
                  textAnchor="middle"
                  fontFamily="IBM Plex Sans, sans-serif"
                  fontSize="12"
                  fontWeight="600"
                  fill={activeId === 'monitoring' ? '#F2F0E9' : '#1D1E1A'}
                >
                  Prometheus &amp; Grafana
                </text>
                <text
                  x="542"
                  y="274"
                  textAnchor="middle"
                  fontFamily="IBM Plex Mono, monospace"
                  fontSize="9.5"
                  fill={activeId === 'monitoring' ? '#E6E2D8' : '#33577A'}
                >
                  Out-of-band telemetry · SMTP alerts
                </text>
              </g>

              {/* Separate Terraform Provisioner */}
              <line
                x1="800"
                y1="234"
                x2="800"
                y2="196"
                stroke="#56564E"
                strokeWidth="1.4"
                strokeDasharray="3 3"
                markerEnd="url(#eks-arr-ink)"
              />
              <g onClick={() => selectStage('terraform')} className="cursor-pointer">
                <rect
                  x="712"
                  y="234"
                  width="176"
                  height="54"
                  fill={activeId === 'terraform' ? '#1D1E1A' : '#F2EFE7'}
                  stroke={activeId === 'terraform' ? '#FF6747' : '#56564E'}
                  strokeWidth={activeId === 'terraform' ? '2' : '1.2'}
                  strokeDasharray={activeId === 'terraform' ? undefined : '3 3'}
                />
                <text
                  x="800"
                  y="256"
                  textAnchor="middle"
                  fontFamily="IBM Plex Sans, sans-serif"
                  fontSize="12"
                  fontWeight="600"
                  fill={activeId === 'terraform' ? '#F2F0E9' : '#1D1E1A'}
                >
                  Terraform Provisioner
                </text>
                <text
                  x="800"
                  y="274"
                  textAnchor="middle"
                  fontFamily="IBM Plex Mono, monospace"
                  fontSize="9.5"
                  fill={activeId === 'terraform' ? '#D0CCC0' : '#56564E'}
                >
                  Separate EKS_TERRAFORM/ run
                </text>
              </g>
            </g>
          </svg>
        </div>
      ) : (
        /* Dedicated Phone 4-Milestone Release Sequence (no shrunk SVG, no pill cloud) */
        <div className="relative pl-5">
          {/* Continuous vertical vermilion line */}
          <span
            aria-hidden="true"
            className="absolute bottom-5 left-[7px] top-5 w-[2px] bg-[var(--vermilion)]"
          />

          <div className="space-y-3">
            {[
              { id: 'source', tag: '1 · Revision', title: 'Source revision enters Jenkins', meta: 'GitHub commit → SCM checkout' },
              { id: 'sonarqube', tag: '2 · Gate & Reports', title: 'SonarQube gate + OWASP & Trivy reports', meta: 'Webhook gates build · Trivy writes trivyfs.txt' },
              { id: 'docker', tag: '3 · Container', title: 'Multi-stage Alpine Nginx container', meta: 'Builds image, pushes to Docker Hub, scans image' },
              { id: 'eks', tag: '4 · Workload', title: 'Roll out onto Amazon EKS', meta: '2 replicas on Terraform-managed EKS_CLUSTER' },
            ].map((item) => {
              const isSel =
                activeId === item.id ||
                (item.id === 'sonarqube' && (activeId === 'scans' || activeId === 'jenkins'))
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => selectStage(item.id)}
                  aria-pressed={activeId === item.id}
                  className={`relative block w-full border p-3.5 text-left transition-colors duration-150 ${
                    isSel
                      ? 'border-[var(--vermilion-dark)] bg-[var(--paper-ink)] text-[var(--paper-raised)]'
                      : 'border-[var(--paper-rule)] bg-[var(--paper-raised)] text-[var(--paper-ink)]'
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className={`absolute -left-[18px] top-5 h-2.5 w-2.5 rounded-full border-2 ${
                      isSel
                        ? 'border-[var(--vermilion)] bg-[var(--vermilion)]'
                        : 'border-[var(--vermilion)] bg-[var(--paper)]'
                    }`}
                  />
                  <div className={`font-mono text-[10.5px] ${isSel ? 'text-[var(--vermilion)]' : 'text-[var(--vermilion-dark)]'}`}>
                    {item.tag}
                  </div>
                  <div className="mt-0.5 font-sans text-[16px] font-semibold leading-snug">
                    {item.title}
                  </div>
                  <div className={`mt-1 font-sans text-[13.5px] ${isSel ? 'text-[#D0CCC0]' : 'text-[var(--paper-muted)]'}`}>
                    {item.meta}
                  </div>
                </button>
              )
            })}
          </div>

          <button
            type="button"
            onClick={() => selectStage('monitoring')}
            aria-pressed={activeId === 'monitoring'}
            className={`mt-3 w-full border border-dashed p-3 text-left font-sans text-[13.5px] transition-colors duration-150 ${
              activeId === 'monitoring'
                ? 'border-[var(--steel-dark)] bg-[var(--steel-dark)] text-[var(--paper-raised)]'
                : 'border-[var(--steel-dark)] bg-transparent text-[var(--steel-dark)]'
            }`}
          >
            <strong className="font-medium">Telemetry branch:</strong> Prometheus (:9090) &amp; Grafana (:3000) observe host &amp; CI metrics out-of-band.
          </button>
        </div>
      )}

      {/* Selected Stage Explanation & Verified Source Link */}
      <div
        className="border-l-2 border-[var(--vermilion-dark)] bg-[var(--paper-raised)] px-4 py-3.5"
        role="status"
        aria-live="polite"
      >
        <div className="mb-1 flex flex-wrap items-baseline justify-between gap-2">
          <span className="font-sans text-[15px] font-semibold text-[var(--paper-ink)]">
            {activeStage.label}
          </span>
          <span className="font-mono text-[11px] text-[var(--vermilion-dark)]">
            {activeStage.roleType}
          </span>
        </div>
        <p className="max-w-[68ch] font-sans text-[15px] leading-[1.55] text-[var(--paper-muted)]">
          {activeStage.detail}
        </p>
        {activeStage.artifactLabel && activeStage.artifactUrl && (
          <a
            href={activeStage.artifactUrl}
            target="_blank"
            rel="noreferrer"
            className="mt-2.5 inline-flex items-center gap-1 font-sans text-[14px] font-medium text-[var(--steel-dark)] underline decoration-[var(--paper-rule)] underline-offset-4 hover:text-[var(--vermilion-dark)]"
          >
            {activeStage.artifactLabel}
            <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
          </a>
        )}
      </div>
    </div>
  )
}
