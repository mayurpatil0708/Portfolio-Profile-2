import { useState, type MouseEvent } from 'react'
import { ArrowRight } from 'lucide-react'
import { motion } from 'framer-motion'
import type { OpenCaseStudyFn } from '../types/portfolio'

interface CoverSignalPreviewProps {
  playIntro: boolean
  reducedMotion: boolean
  onOpenCaseStudy: OpenCaseStudyFn
}

type HighlightPath = 'release' | 'request' | null

interface SignalStage {
  id: string
  index: string
  label: string
  detail: string
  x: number
  path: 'release' | 'request'
  projectSlug: 'devsecops-on-eks' | 'three-tier-aws'
  node: string
}

const RELEASE_STAGES: readonly SignalStage[] = [
  {
    id: 'rel-github',
    index: '01',
    label: 'GitHub',
    detail: 'main revision push triggers declarative Jenkins checkout.',
    x: 96,
    path: 'release',
    projectSlug: 'devsecops-on-eks',
    node: 'source',
  },
  {
    id: 'rel-jenkins',
    index: '02',
    label: 'Jenkins',
    detail: 'Jenkins (:8080) coordinates JDK 17, NodeJS, and scoped credentials.',
    x: 280,
    path: 'release',
    projectSlug: 'devsecops-on-eks',
    node: 'jenkins',
  },
  {
    id: 'rel-gates',
    index: '03',
    label: 'Quality Gate & Scans',
    detail: 'Enforcing SonarQube webhook gate paired with OWASP & Trivy reports.',
    x: 468,
    path: 'release',
    projectSlug: 'devsecops-on-eks',
    node: 'sonarqube',
  },
  {
    id: 'rel-docker',
    index: '04',
    label: 'Docker',
    detail: 'Two-stage node:20-alpine → nginx:stable-alpine image pushed to Docker Hub.',
    x: 656,
    path: 'release',
    projectSlug: 'devsecops-on-eks',
    node: 'docker',
  },
  {
    id: 'rel-eks',
    index: '05',
    label: 'EKS',
    detail: 'kubectl rolls 2 netflix-app replicas onto Terraform-provisioned EKS_CLUSTER.',
    x: 840,
    path: 'release',
    projectSlug: 'devsecops-on-eks',
    node: 'eks',
  },
  {
    id: 'rel-monitoring',
    index: '06',
    label: 'Monitoring',
    detail: 'Independent EC2 host scrapes Prometheus (:9090) and Grafana (:3000).',
    x: 1020,
    path: 'release',
    projectSlug: 'devsecops-on-eks',
    node: 'monitoring',
  },
] as const

const REQUEST_STAGES: readonly SignalStage[] = [
  {
    id: 'req-internet',
    index: '01',
    label: 'Internet',
    detail: 'Client traffic enters VPC 192.168.0.0/16 through the Internet Gateway.',
    x: 96,
    path: 'request',
    projectSlug: 'three-tier-aws',
    node: 'ingress',
  },
  {
    id: 'req-ext-alb',
    index: '02',
    label: 'External ALB',
    detail: 'Public Multi-AZ ALB routes healthy traffic into private Web subnets.',
    x: 280,
    path: 'request',
    projectSlug: 'three-tier-aws',
    node: 'external-alb',
  },
  {
    id: 'req-nginx',
    index: '03',
    label: 'NGINX Web',
    detail: 'Private Web ASG serves React static files and proxies /api/ upstream.',
    x: 468,
    path: 'request',
    projectSlug: 'three-tier-aws',
    node: 'web',
  },
  {
    id: 'req-int-alb',
    index: '04',
    label: 'Internal ALB',
    detail: 'Internal ALB balances /api/ calls across private App subnets.',
    x: 656,
    path: 'request',
    projectSlug: 'three-tier-aws',
    node: 'internal-alb',
  },
  {
    id: 'req-node',
    index: '05',
    label: 'Node.js App',
    detail: 'Private App ASG runs Node.js 20 (:3200) configured via SSM Parameter Store.',
    x: 840,
    path: 'request',
    projectSlug: 'three-tier-aws',
    node: 'app',
  },
  {
    id: 'req-rds',
    index: '06',
    label: 'Isolated RDS',
    detail: 'Isolated DB subnets (.7.0/24, .8.0/24) accept port 3306 only from App SG.',
    x: 1020,
    path: 'request',
    projectSlug: 'three-tier-aws',
    node: 'rds',
  },
] as const

export function CoverSignalPreview({
  playIntro,
  reducedMotion,
  onOpenCaseStudy,
}: CoverSignalPreviewProps) {
  const [hoveredPath, setHoveredPath] = useState<HighlightPath>(null)
  const [inspectedStage, setInspectedStage] = useState<SignalStage | null>(null)
  const shouldTrace = playIntro && !reducedMotion

  const activePath = inspectedStage?.path ?? hoveredPath
  const releaseActive = activePath === 'release'
  const requestActive = activePath === 'request'
  const releaseDimmed = activePath === 'request'
  const requestDimmed = activePath === 'release'

  const handleNav = (
    e: MouseEvent<HTMLAnchorElement>,
    slug: string,
    node: string,
    initiatorKey: string,
  ) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return
    e.preventDefault()
    onOpenCaseStudy(slug, { node, initiatorKey })
  }

  const renderTrackNodes = (stages: readonly SignalStage[], railY: number, isRequest: boolean) => {
    const baseStroke = isRequest ? 'var(--accent-steel)' : 'var(--accent-signal-bright)'
    const isTrackActive = isRequest ? requestActive : releaseActive
    const isTrackDimmed = isRequest ? requestDimmed : releaseDimmed

    return stages.map((st, idx) => {
      const isSelected = inspectedStage?.id === st.id
      const strokeColor = isSelected || isTrackActive ? (isRequest ? 'var(--accent-signal-bright)' : 'var(--accent-signal-bright)') : baseStroke

      return (
        <a
          key={st.id}
          href={`/work/${st.projectSlug}?node=${st.node}`}
          aria-label={`${isRequest ? 'Request' : 'Release'} stage ${st.index}: ${st.label}. ${st.detail}`}
          onClick={(e) => handleNav(e, st.projectSlug, st.node, `cover-stage-${st.id}`)}
          onMouseEnter={() => {
            setInspectedStage(st)
            setHoveredPath(st.path)
          }}
          onMouseLeave={() => {
            setInspectedStage(null)
            setHoveredPath(null)
          }}
          onFocus={() => {
            setInspectedStage(st)
            setHoveredPath(st.path)
          }}
          onBlur={() => {
            setInspectedStage(null)
            setHoveredPath(null)
          }}
          className="cursor-pointer focus:outline-none"
        >
          <g opacity={isTrackDimmed ? 0.42 : 1}>
            {/* Invisible enlarged hit area for crisp pointer/touch targeting */}
            <rect x={st.x - 68} y={railY - 18} width="136" height="58" fill="transparent" />

            {/* Connector chevron before nodes 2..6 */}
            {idx > 0 && (
              <line
                x1={st.x - 98}
                y1={railY}
                x2={st.x - 84}
                y2={railY}
                stroke={isTrackActive ? 'var(--accent-signal-bright)' : baseStroke}
                strokeWidth={isTrackActive ? 2.2 : 1.5}
                markerEnd={
                  isRequest && !isTrackActive ? 'url(#cover-arr-steel)' : 'url(#cover-arr-hot)'
                }
              />
            )}

            {/* Stage glyph */}
            {isRequest ? (
              <g>
                <circle
                  cx={st.x}
                  cy={railY}
                  r={isSelected ? 10.5 : 8.5}
                  fill="var(--bg-primary)"
                  stroke={strokeColor}
                  strokeWidth={isSelected ? 2.5 : 1.8}
                />
                <circle cx={st.x} cy={railY} r={isSelected ? 4 : 3} fill={strokeColor} />
              </g>
            ) : (
              <rect
                x={st.x - (isSelected ? 9.5 : 8)}
                y={railY - (isSelected ? 9.5 : 8)}
                width={isSelected ? 19 : 16}
                height={isSelected ? 19 : 16}
                rx="3"
                fill="var(--bg-primary)"
                stroke={strokeColor}
                strokeWidth={isSelected ? 2.5 : 1.8}
              />
            )}

            {/* Stage label */}
            <text
              x={st.x}
              y={railY + 25}
              textAnchor="middle"
              fontFamily="IBM Plex Sans, sans-serif"
              fontSize="13.5"
              fontWeight={isSelected ? '700' : '600'}
              fill={isSelected ? 'var(--accent-signal-ink)' : 'var(--text-primary)'}
            >
              {st.label}
            </text>
          </g>
        </a>
      )
    })
  }

  return (
    <div className="mt-4 border-t border-[var(--border-hairline)] pt-3.5 sm:mt-6 sm:pt-4 md:mt-7 md:pt-5">
      {/* Tablet & Desktop: Accessible interactive SVG tracing Release & Request stages */}
      <div className="hidden sm:block">
        <div className="mb-2 flex items-center justify-between gap-4">
          <span className="font-mono text-[11.5px] uppercase tracking-[0.08em] text-[var(--text-secondary)]">
            Delivery to Runtime · System Signal
          </span>
          <span className="font-mono text-[11.5px] text-[var(--text-secondary)]">
            <span className="font-medium text-[var(--accent-signal-ink)]">Release</span> ·{' '}
            <span className="font-medium text-[var(--accent-steel)]">Request</span>
          </span>
        </div>

        <svg
          viewBox="0 0 1120 144"
          className="h-auto w-full select-none overflow-visible"
          role="group"
          aria-label="Interactive infrastructure diagram with two tracks: Release path from GitHub through Jenkins, Quality Gate and Scans, Docker, EKS, and Monitoring; and Request path from Internet through External ALB, NGINX Web, Internal ALB, Node.js App, and Isolated RDS."
        >
          <defs>
            <marker id="cover-arr-hot" markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto">
              <path d="M 0 0 L 6 3 L 0 6 z" fill="var(--accent-signal-bright)" />
            </marker>
            <marker id="cover-arr-steel" markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto">
              <path d="M 0 0 L 6 3 L 0 6 z" fill="var(--accent-steel)" />
            </marker>
          </defs>

          {/* Release Rail Bed (y=28) */}
          <rect
            x="16"
            y="8"
            width="1088"
            height="58"
            rx="5"
            fill="var(--bg-surface)"
            stroke="var(--border-hairline)"
            strokeWidth="1"
          />
          <line x1="96" y1="28" x2="1020" y2="28" stroke="var(--border-hairline)" strokeWidth="1.5" />
          <motion.path
            d="M 96 28 L 1020 28"
            fill="none"
            stroke="var(--accent-signal-bright)"
            strokeWidth={releaseActive ? 3 : 2}
            strokeOpacity={releaseDimmed ? 0.32 : 0.94}
            initial={shouldTrace ? { pathLength: 0 } : false}
            animate={{ pathLength: 1 }}
            transition={
              shouldTrace
                ? { duration: 0.45, delay: 0.35, ease: [0.22, 1, 0.36, 1] }
                : { duration: 0 }
            }
          />

          {/* Request Rail Bed (y=98) */}
          <rect
            x="16"
            y="78"
            width="1088"
            height="58"
            rx="5"
            fill="var(--bg-surface)"
            stroke="var(--border-hairline)"
            strokeWidth="1"
          />
          <line x1="96" y1="98" x2="1020" y2="98" stroke="var(--border-hairline)" strokeWidth="1.5" />
          <motion.path
            d="M 96 98 L 1020 98"
            fill="none"
            stroke={requestActive ? 'var(--accent-signal-bright)' : 'var(--accent-steel)'}
            strokeWidth={requestActive ? 3 : 2}
            strokeDasharray={requestActive ? undefined : '6 4'}
            strokeOpacity={requestDimmed ? 0.32 : 0.94}
            initial={shouldTrace ? { pathLength: 0 } : false}
            animate={{ pathLength: 1 }}
            transition={
              shouldTrace
                ? { duration: 0.45, delay: 0.55, ease: [0.22, 1, 0.36, 1] }
                : { duration: 0 }
            }
          />

          {/* Continuous animated signal pulses (disabled under reducedMotion) */}
          {!reducedMotion && (
            <>
              <motion.circle
                cx={96}
                cy={28}
                r={3.25}
                fill="var(--accent-signal-bright)"
                opacity={releaseDimmed ? 0.2 : 0.95}
                initial={{ cx: 96 }}
                animate={{ cx: [96, 1020] }}
                transition={{
                  duration: 3.6,
                  repeat: Infinity,
                  ease: 'linear',
                  delay: shouldTrace ? 0.8 : 0.2,
                }}
              />
              <motion.circle
                cx={96}
                cy={98}
                r={3.25}
                fill={requestActive ? 'var(--accent-signal-bright)' : 'var(--accent-steel)'}
                opacity={requestDimmed ? 0.2 : 0.95}
                initial={{ cx: 96 }}
                animate={{ cx: [96, 1020] }}
                transition={{
                  duration: 3.2,
                  repeat: Infinity,
                  ease: 'linear',
                  delay: shouldTrace ? 1.0 : 0.5,
                }}
              />
            </>
          )}

          {renderTrackNodes(RELEASE_STAGES, 28, false)}
          {renderTrackNodes(REQUEST_STAGES, 98, true)}
        </svg>

        {/* Live stage explanation bar on hover / keyboard focus */}
        <div
          aria-live="polite"
          className="mt-2 flex min-h-[34px] items-center justify-between gap-3 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3.5 py-1.5 font-mono text-[11.5px]"
        >
          {inspectedStage ? (
            <>
              <span className="min-w-0 text-[var(--text-primary)]">
                <span
                  className={
                    inspectedStage.path === 'release'
                      ? 'font-semibold text-[var(--accent-signal-ink)]'
                      : 'font-semibold text-[var(--accent-steel)]'
                  }
                >
                  {inspectedStage.path === 'release' ? 'Release' : 'Request'} · {inspectedStage.label}:
                </span>{' '}
                <span className="font-sans text-[12.5px] text-[var(--text-secondary)]">
                  {inspectedStage.detail}
                </span>
              </span>
              <span className="shrink-0 text-[var(--accent-signal-ink)]">Open node →</span>
            </>
          ) : (
            <span className="font-sans text-[12px] text-[var(--text-secondary)]">
              Hover, focus, or click any stage above to inspect its role inside the case study.
            </span>
          )}
        </div>

        {/* Two immediately navigable paths */}
        <div className="mt-2.5 grid grid-cols-2 gap-4">
          <a
            href="/work/devsecops-on-eks?node=source"
            data-case-link="hero-release"
            onClick={(e) => handleNav(e, 'devsecops-on-eks', 'source', 'hero-release')}
            onMouseEnter={() => setHoveredPath('release')}
            onMouseLeave={() => setHoveredPath(null)}
            onFocus={() => setHoveredPath('release')}
            onBlur={() => setHoveredPath(null)}
            className="group flex min-h-[48px] items-center justify-between gap-3 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 py-2.5 transition-colors duration-150 hover:border-[var(--accent-signal)] focus-visible:border-[var(--accent-signal)]"
          >
            <span className="flex items-center gap-3">
              <span className="inline-block h-[2px] w-4 bg-[var(--accent-signal)]" aria-hidden="true" />
              <span>
                <span className="block font-sans text-[14px] font-medium text-[var(--text-primary)] group-hover:text-[var(--accent-signal-ink)]">
                  Follow a release
                </span>
                <span className="block font-mono text-[11.5px] text-[var(--text-secondary)]">
                  DevSecOps on EKS · 6 stages
                </span>
              </span>
            </span>
            <ArrowRight
              className="h-4 w-4 shrink-0 text-[var(--accent-signal-ink)] transition-transform duration-150 group-hover:translate-x-0.5"
              aria-hidden="true"
            />
          </a>

          <a
            href="/work/three-tier-aws?node=ingress"
            data-case-link="hero-request"
            onClick={(e) => handleNav(e, 'three-tier-aws', 'ingress', 'hero-request')}
            onMouseEnter={() => setHoveredPath('request')}
            onMouseLeave={() => setHoveredPath(null)}
            onFocus={() => setHoveredPath('request')}
            onBlur={() => setHoveredPath(null)}
            className="group flex min-h-[48px] items-center justify-between gap-3 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 py-2.5 transition-colors duration-150 hover:border-[var(--accent-signal)] focus-visible:border-[var(--accent-signal)]"
          >
            <span className="flex items-center gap-3">
              <span
                className="inline-block w-4 border-t-2 border-dashed border-[var(--accent-steel)] group-hover:border-[var(--accent-signal)]"
                aria-hidden="true"
              />
              <span>
                <span className="block font-sans text-[14px] font-medium text-[var(--text-primary)] group-hover:text-[var(--accent-signal-ink)]">
                  Follow a request
                </span>
                <span className="block font-mono text-[11.5px] text-[var(--text-secondary)]">
                  Three-tier AWS · 6 stages
                </span>
              </span>
            </span>
            <ArrowRight
              className="h-4 w-4 shrink-0 text-[var(--accent-steel)] transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-[var(--accent-signal-ink)]"
              aria-hidden="true"
            />
          </a>
        </div>
      </div>

      {/* Mobile (< 640px): Compact static visual + accessible text summary */}
      <div className="space-y-2 sm:hidden" aria-label="Verified release and request architecture paths">
        <ul className="sr-only">
          <li>Release path: GitHub to Jenkins to Quality Gate and Scans to Docker to EKS to Monitoring.</li>
          <li>Request path: Internet to External ALB to NGINX Web to Internal ALB to Node.js App to Isolated RDS.</li>
        </ul>

        <a
          href="/work/devsecops-on-eks?node=source"
          data-case-link="hero-release"
          onClick={(e) => handleNav(e, 'devsecops-on-eks', 'source', 'hero-release')}
          className="flex min-h-[54px] items-center justify-between gap-3 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-2 text-left transition-colors duration-150 active:border-[var(--accent-signal)]"
        >
          <span className="min-w-0 flex-1">
            <span className="flex items-center gap-2 font-sans text-[13.5px] font-medium text-[var(--text-primary)]">
              <svg viewBox="0 0 64 10" className="h-2.5 w-12 shrink-0" aria-hidden="true">
                <line x1="4" y1="5" x2="60" y2="5" stroke="var(--accent-signal)" strokeWidth="1.5" />
                {[4, 15, 26, 37, 48, 60].map((cx) => (
                  <circle key={cx} cx={cx} cy="5" r="2.2" fill="var(--accent-signal)" />
                ))}
              </svg>
              <span>Follow a release</span>
            </span>
            <span className="mt-0.5 block truncate font-mono text-[10.5px] text-[var(--text-secondary)]">
              GitHub → Jenkins → Gate &amp; Scans → Docker → EKS → Monitor
            </span>
          </span>
          <ArrowRight className="h-4 w-4 shrink-0 text-[var(--accent-signal-ink)]" aria-hidden="true" />
        </a>

        <a
          href="/work/three-tier-aws?node=ingress"
          data-case-link="hero-request"
          onClick={(e) => handleNav(e, 'three-tier-aws', 'ingress', 'hero-request')}
          className="flex min-h-[54px] items-center justify-between gap-3 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-2 text-left transition-colors duration-150 active:border-[var(--accent-signal)]"
        >
          <span className="min-w-0 flex-1">
            <span className="flex items-center gap-2 font-sans text-[13.5px] font-medium text-[var(--text-primary)]">
              <svg viewBox="0 0 64 10" className="h-2.5 w-12 shrink-0" aria-hidden="true">
                <line
                  x1="4"
                  y1="5"
                  x2="60"
                  y2="5"
                  stroke="var(--accent-steel)"
                  strokeWidth="1.5"
                  strokeDasharray="3 2"
                />
                {[4, 15, 26, 37, 48, 60].map((cx) => (
                  <circle key={cx} cx={cx} cy="5" r="2.2" fill="var(--accent-steel)" />
                ))}
              </svg>
              <span>Follow a request</span>
            </span>
            <span className="mt-0.5 block truncate font-mono text-[10.5px] text-[var(--text-secondary)]">
              Internet → Ext ALB → NGINX → Int ALB → Node.js → RDS
            </span>
          </span>
          <ArrowRight className="h-4 w-4 shrink-0 text-[var(--accent-steel)]" aria-hidden="true" />
        </a>
      </div>
    </div>
  )
}
