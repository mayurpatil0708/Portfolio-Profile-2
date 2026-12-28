import { useState } from 'react'
import { ArrowRight } from 'lucide-react'
import { motion } from 'framer-motion'
import type { OpenCaseStudyFn } from '../types/portfolio'

interface CoverSignalPreviewProps {
  playIntro: boolean
  reducedMotion: boolean
  onOpenCaseStudy: OpenCaseStudyFn
}

type HighlightPath = 'release' | 'request' | null

const STATIONS = [
  { id: 'commit', index: '01', label: 'Commit', sub: 'GitHub push', x: 72, path: 'release' as const },
  { id: 'checks', index: '02', label: 'Checks', sub: 'Quality gate & scans', x: 344, path: 'release' as const },
  { id: 'workload', index: '03', label: 'Workload', sub: 'Docker → EKS pods', x: 616, path: 'release' as const },
  { id: 'request', index: '04', label: 'Request', sub: 'ALB → App → RDS', x: 910, path: 'request' as const },
]

export function CoverSignalPreview({
  playIntro,
  reducedMotion,
  onOpenCaseStudy,
}: CoverSignalPreviewProps) {
  const [hoveredPath, setHoveredPath] = useState<HighlightPath>(null)
  const shouldTrace = playIntro && !reducedMotion

  const releaseActive = hoveredPath === 'release'
  const requestActive = hoveredPath === 'request'
  const releaseDimmed = hoveredPath === 'request'
  const requestDimmed = hoveredPath === 'release'

  const handleNav = (
    e: React.MouseEvent<HTMLAnchorElement>,
    slug: string,
    node: string,
    initiatorKey: string,
  ) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return
    e.preventDefault()
    onOpenCaseStudy(slug, { node, initiatorKey })
  }

  return (
    <div className="mt-6 border-t border-[var(--border-hairline)] pt-4 md:mt-7 md:pt-5">
      {/* Tablet & Desktop: Dimensional 4-station technical figure + two navigable paths */}
      <div className="hidden sm:block">
        <div className="mb-2.5 flex items-center justify-between gap-4">
          <span className="font-mono text-[11.5px] uppercase tracking-[0.08em] text-[var(--text-secondary)]">
            Delivery to Runtime · System Signal
          </span>
          <span className="font-mono text-[11.5px] text-[var(--text-secondary)]">
            <span className="font-medium text-[var(--accent-signal-ink)]">01–03</span> Release ·{' '}
            <span className="font-medium text-[var(--accent-steel)]">04</span> Request
          </span>
        </div>

        <svg
          viewBox="0 0 1120 88"
          className="h-auto w-full select-none overflow-visible"
          role="img"
          aria-label="Dimensional infrastructure preview tracing a signal across four stations: Commit, Checks, Workload on the release path, separated by a boundary tick from Request."
        >
          <defs>
            <marker id="cover-arr-hot" markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto">
              <path d="M 0 0 L 6 3 L 0 6 z" fill="var(--accent-signal-bright)" />
            </marker>
            <marker id="cover-arr-steel" markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto">
              <path d="M 0 0 L 6 3 L 0 6 z" fill="var(--accent-steel)" />
            </marker>
          </defs>

          {/* Dimensional recessed rail bed */}
          <rect
            x="24"
            y="6"
            width="1072"
            height="36"
            rx="4"
            fill="var(--bg-surface)"
            stroke="var(--border-hairline)"
            strokeWidth="1"
          />

          {/* Quiet structural baseline */}
          <line x1="64" y1="24" x2="1056" y2="24" stroke="var(--border-hairline)" strokeWidth="1.5" />

          {/* Release segment: 01 Commit -> 02 Checks -> 03 Workload (ends cleanly before x=776 divider) */}
          <motion.path
            d="M 72 24 L 748 24"
            fill="none"
            stroke="var(--accent-signal-bright)"
            strokeWidth={releaseActive ? 3.2 : 2.2}
            strokeOpacity={releaseDimmed ? 0.35 : 0.96}
            initial={shouldTrace ? { pathLength: 0 } : false}
            animate={{ pathLength: 1 }}
            transition={
              shouldTrace
                ? { duration: 0.45, delay: 0.48, ease: [0.22, 1, 0.36, 1] }
                : { duration: 0 }
            }
          />

          {/* Directional chevrons on release segment */}
          {[208, 480].map((ax) => (
            <line
              key={ax}
              x1={ax - 10}
              y1="24"
              x2={ax + 8}
              y2="24"
              stroke="var(--accent-signal-bright)"
              strokeWidth={releaseActive ? 2.5 : 1.75}
              strokeOpacity={releaseDimmed ? 0.35 : 1}
              markerEnd="url(#cover-arr-hot)"
            />
          ))}

          {/* Boundary tick cleanly separating Release (01-03) from Request (04) */}
          <g>
            <line
              x1="776"
              y1="10"
              x2="776"
              y2="38"
              stroke="var(--text-secondary)"
              strokeWidth="1.25"
              strokeDasharray="3 3"
              opacity="0.7"
            />
          </g>

          {/* Request segment: starts cleanly past x=776 divider -> 04 Request -> Serving */}
          <motion.path
            d="M 804 24 L 1052 24"
            fill="none"
            stroke={requestActive ? 'var(--accent-signal-bright)' : 'var(--accent-steel)'}
            strokeWidth={requestActive ? 3.2 : 2.2}
            strokeDasharray={requestActive ? undefined : '6 4'}
            strokeOpacity={requestDimmed ? 0.35 : 0.96}
            initial={shouldTrace ? { pathLength: 0 } : false}
            animate={{ pathLength: 1 }}
            transition={
              shouldTrace
                ? { duration: 0.31, delay: 0.72, ease: [0.22, 1, 0.36, 1] }
                : { duration: 0 }
            }
          />
          <line
            x1="842"
            y1="24"
            x2="860"
            y2="24"
            stroke={requestActive ? 'var(--accent-signal-bright)' : 'var(--accent-steel)'}
            strokeWidth={requestActive ? 2.5 : 1.75}
            strokeOpacity={requestDimmed ? 0.35 : 1}
            markerEnd={requestActive ? 'url(#cover-arr-hot)' : 'url(#cover-arr-steel)'}
          />

          {/* Continuous animated signal pulse (disabled under reducedMotion) */}
          {!reducedMotion && (
            <>
              <motion.circle
                cx={72}
                cy={24}
                r={3.5}
                fill="var(--accent-signal-bright)"
                opacity={releaseDimmed ? 0.25 : 0.95}
                initial={{ cx: 72 }}
                animate={{ cx: [72, 744] }}
                transition={{
                  duration: 3.4,
                  repeat: Infinity,
                  ease: 'linear',
                  delay: shouldTrace ? 0.95 : 0.2,
                }}
              />
              <motion.circle
                cx={804}
                cy={24}
                r={3.5}
                fill={requestActive ? 'var(--accent-signal-bright)' : 'var(--accent-steel)'}
                opacity={requestDimmed ? 0.25 : 0.95}
                initial={{ cx: 804 }}
                animate={{ cx: [804, 1048] }}
                transition={{
                  duration: 2.2,
                  repeat: Infinity,
                  ease: 'linear',
                  delay: shouldTrace ? 1.05 : 0.4,
                }}
              />
            </>
          )}

          {/* 4 Dimensional Stations (>= 12px SVG labels for crisp 768px legibility) */}
          {STATIONS.map((st) => {
            const isHighlighted =
              (st.path === 'release' && releaseActive) ||
              (st.path === 'request' && requestActive)
            const isDim =
              (st.path === 'release' && releaseDimmed) ||
              (st.path === 'request' && requestDimmed)
            const strokeColor =
              st.path === 'request'
                ? requestActive
                  ? 'var(--accent-signal-bright)'
                  : 'var(--accent-steel)'
                : 'var(--accent-signal-bright)'

            return (
              <g key={st.id} opacity={isDim ? 0.46 : 1}>
                {st.id === 'commit' && (
                  <g>
                    <rect
                      x={st.x - 6}
                      y="17"
                      width="16"
                      height="16"
                      fill="var(--bg-elevated)"
                      stroke="var(--border-hairline)"
                      strokeWidth="1"
                    />
                    <rect
                      x={st.x - 8}
                      y="16"
                      width="16"
                      height="16"
                      fill="var(--bg-primary)"
                      stroke={strokeColor}
                      strokeWidth={isHighlighted ? 2.4 : 1.8}
                    />
                  </g>
                )}
                {st.id === 'checks' && (
                  <polygon
                    points={`${st.x},13 ${st.x + 11},24 ${st.x},35 ${st.x - 11},24`}
                    fill="var(--bg-primary)"
                    stroke={strokeColor}
                    strokeWidth={isHighlighted ? 2.4 : 1.8}
                  />
                )}
                {st.id === 'workload' && (
                  <g>
                    <rect
                      x={st.x - 9}
                      y="15"
                      width="20"
                      height="20"
                      fill="var(--bg-elevated)"
                      stroke="var(--border-hairline)"
                      strokeWidth="1"
                    />
                    <rect
                      x={st.x - 11}
                      y="14"
                      width="20"
                      height="20"
                      fill="var(--bg-primary)"
                      stroke={strokeColor}
                      strokeWidth={isHighlighted ? 2.4 : 1.8}
                    />
                    <line
                      x1={st.x - 6}
                      y1="24"
                      x2={st.x + 4}
                      y2="24"
                      stroke={strokeColor}
                      strokeWidth="1.5"
                    />
                  </g>
                )}
                {st.id === 'request' && (
                  <g>
                    <circle
                      cx={st.x}
                      cy="24"
                      r="11"
                      fill="var(--bg-primary)"
                      stroke={strokeColor}
                      strokeWidth={isHighlighted ? 2.4 : 1.8}
                    />
                    <circle cx={st.x} cy="24" r="4" fill={strokeColor} />
                  </g>
                )}

                <text
                  x={st.x - 10}
                  y="60"
                  fontFamily="IBM Plex Sans, sans-serif"
                  fontSize="15"
                  fontWeight="600"
                  fill={isHighlighted ? 'var(--accent-signal-ink)' : 'var(--text-primary)'}
                >
                  <tspan
                    fill={
                      st.path === 'release'
                        ? 'var(--accent-signal-ink)'
                        : isHighlighted
                          ? 'var(--accent-signal-ink)'
                          : 'var(--accent-steel)'
                    }
                  >
                    {st.index}
                  </tspan>{' '}
                  {st.label}
                </text>
                <text
                  x={st.x - 10}
                  y="78"
                  fontFamily="IBM Plex Mono, monospace"
                  fontSize="12.5"
                  fill="var(--text-secondary)"
                >
                  {st.sub}
                </text>
              </g>
            )
          })}
        </svg>

        {/* Two immediately navigable paths */}
        <div className="mt-3 grid grid-cols-2 gap-4">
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
                  DevSecOps on EKS · Stage 01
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
                  Three-tier AWS · Entry point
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

      {/* Narrow Phones (< 640px): Simplified to two clear labeled route lines */}
      <div className="space-y-2.5 sm:hidden">
        <a
          href="/work/devsecops-on-eks?node=source"
          data-case-link="hero-release"
          onClick={(e) => handleNav(e, 'devsecops-on-eks', 'source', 'hero-release')}
          className="flex min-h-[48px] items-center justify-between gap-3 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3.5 py-2.5 text-left transition-colors duration-150 active:border-[var(--accent-signal)]"
        >
          <span className="min-w-0">
            <span className="flex items-center gap-2 font-sans text-[14px] font-medium text-[var(--text-primary)]">
              <span className="inline-block h-[2px] w-3.5 shrink-0 bg-[var(--accent-signal)]" aria-hidden="true" />
              Follow a release
            </span>
            <span className="mt-0.5 block truncate font-mono text-[11px] text-[var(--text-secondary)]">
              Commit → Checks → EKS workload
            </span>
          </span>
          <ArrowRight className="h-4 w-4 shrink-0 text-[var(--accent-signal-ink)]" aria-hidden="true" />
        </a>

        <a
          href="/work/three-tier-aws?node=ingress"
          data-case-link="hero-request"
          onClick={(e) => handleNav(e, 'three-tier-aws', 'ingress', 'hero-request')}
          className="flex min-h-[48px] items-center justify-between gap-3 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3.5 py-2.5 text-left transition-colors duration-150 active:border-[var(--accent-signal)]"
        >
          <span className="min-w-0">
            <span className="flex items-center gap-2 font-sans text-[14px] font-medium text-[var(--text-primary)]">
              <span
                className="inline-block w-3.5 shrink-0 border-t-2 border-dashed border-[var(--accent-steel)]"
                aria-hidden="true"
              />
              Follow a request
            </span>
            <span className="mt-0.5 block truncate font-mono text-[11px] text-[var(--text-secondary)]">
              Internet → ALB → App → Isolated RDS
            </span>
          </span>
          <ArrowRight className="h-4 w-4 shrink-0 text-[var(--accent-steel)]" aria-hidden="true" />
        </a>
      </div>
    </div>
  )
}
