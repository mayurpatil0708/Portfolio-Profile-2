import { useState } from 'react'
import { ArrowRight } from 'lucide-react'
import { motion } from 'framer-motion'

interface CoverSignalPreviewProps {
  playIntro: boolean
  reducedMotion: boolean
  onOpenCaseStudy: (slug: string, node?: string, initiatorKey?: string) => void
}

type HighlightPath = 'release' | 'request' | null

const STATIONS = [
  { id: 'commit', index: '01', label: 'Commit', sub: 'GitHub push', x: 64, path: 'release' as const },
  { id: 'checks', index: '02', label: 'Checks', sub: 'Quality gate & scans', x: 356, path: 'release' as const },
  { id: 'workload', index: '03', label: 'Workload', sub: 'Docker → EKS pods', x: 656, path: 'release' as const },
  { id: 'request', index: '04', label: 'Request', sub: 'ALB → App → RDS', x: 968, path: 'request' as const },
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
    onOpenCaseStudy(slug, node, initiatorKey)
  }

  return (
    <div className="mt-6 border-t border-[var(--graphite-edge)] pt-4 md:mt-7 md:pt-5">
      {/* Tablet & Desktop: Slim 4-station technical figure + two navigable paths */}
      <div className="hidden sm:block">
        <div className="mb-2 flex items-center justify-between gap-4">
          <span className="font-mono text-[11px] uppercase tracking-[0.08em] text-[var(--ash-muted)]">
            Delivery to Runtime · System Signal
          </span>
          <span className="font-mono text-[11px] text-[var(--ash-muted)]">
            01–03 Release · 04 Request
          </span>
        </div>

        <svg
          viewBox="0 0 1120 74"
          className="h-auto w-full select-none overflow-visible"
          role="img"
          aria-label="Technical preview tracing a vermilion signal across four stations: Commit, Checks, Workload, and Request."
        >
          <defs>
            <marker id="cover-arr-hot" markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto">
              <path d="M 0 0 L 6 3 L 0 6 z" fill="#FF6747" />
            </marker>
            <marker id="cover-arr-steel" markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto">
              <path d="M 0 0 L 6 3 L 0 6 z" fill="#6889A8" />
            </marker>
          </defs>

          {/* Quiet structural baseline */}
          <line x1="64" y1="20" x2="1056" y2="20" stroke="#2B2D29" strokeWidth="1.5" />

          {/* Release segment: 01 Commit -> 02 Checks -> 03 Workload */}
          <motion.path
            d="M 64 20 L 656 20"
            fill="none"
            stroke="#FF6747"
            strokeWidth={releaseActive ? 3 : 2}
            strokeOpacity={releaseDimmed ? 0.35 : 0.96}
            initial={shouldTrace ? { pathLength: 0 } : false}
            animate={{ pathLength: 1 }}
            transition={
              shouldTrace
                ? { duration: 0.45, delay: 0.48, ease: [0.22, 1, 0.36, 1] }
                : { duration: 0 }
            }
          />

          {/* Directional chevrons on release segment (non-color state cues) */}
          {[210, 506].map((ax) => (
            <line
              key={ax}
              x1={ax - 10}
              y1="20"
              x2={ax + 8}
              y2="20"
              stroke="#FF6747"
              strokeWidth={releaseActive ? 2.5 : 1.75}
              strokeOpacity={releaseDimmed ? 0.35 : 1}
              markerEnd="url(#cover-arr-hot)"
            />
          ))}

          {/* Request segment: 03 Edge/Workload -> 04 Request -> Serving */}
          <motion.path
            d="M 668 20 L 1052 20"
            fill="none"
            stroke={requestActive ? '#FF6747' : '#6889A8'}
            strokeWidth={requestActive ? 3 : 2}
            strokeDasharray={requestActive ? undefined : '5 3'}
            strokeOpacity={requestDimmed ? 0.35 : 0.96}
            initial={shouldTrace ? { pathLength: 0 } : false}
            animate={{ pathLength: 1 }}
            transition={
              shouldTrace
                ? { duration: 0.34, delay: 0.86, ease: [0.22, 1, 0.36, 1] }
                : { duration: 0 }
            }
          />
          <line
            x1="812"
            y1="20"
            x2="830"
            y2="20"
            stroke={requestActive ? '#FF6747' : '#6889A8'}
            strokeWidth={requestActive ? 2.5 : 1.75}
            strokeOpacity={requestDimmed ? 0.35 : 1}
            markerEnd={requestActive ? 'url(#cover-arr-hot)' : 'url(#cover-arr-steel)'}
          />

          {/* Boundary tick separating delivery pipeline from VPC request flow */}
          <line
            x1="856"
            y1="8"
            x2="856"
            y2="32"
            stroke="#56564E"
            strokeWidth="1"
            strokeDasharray="2 2"
          />

          {/* 4 Meaningful Stations (labels cleanly below the signal line) */}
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
                  ? '#FF6747'
                  : '#6889A8'
                : '#FF6747'

            return (
              <g key={st.id} opacity={isDim ? 0.48 : 1}>
                {st.id === 'commit' && (
                  <rect
                    x={st.x - 7}
                    y="13"
                    width="14"
                    height="14"
                    fill="#101110"
                    stroke={strokeColor}
                    strokeWidth={isHighlighted ? 2.4 : 1.7}
                  />
                )}
                {st.id === 'checks' && (
                  <polygon
                    points={`${st.x},10 ${st.x + 10},20 ${st.x},30 ${st.x - 10},20`}
                    fill="#101110"
                    stroke={strokeColor}
                    strokeWidth={isHighlighted ? 2.4 : 1.7}
                  />
                )}
                {st.id === 'workload' && (
                  <g>
                    <rect
                      x={st.x - 9}
                      y="11"
                      width="18"
                      height="18"
                      fill="#101110"
                      stroke={strokeColor}
                      strokeWidth={isHighlighted ? 2.4 : 1.7}
                    />
                    <line x1={st.x - 5} y1="20" x2={st.x + 5} y2="20" stroke={strokeColor} strokeWidth="1.4" />
                  </g>
                )}
                {st.id === 'request' && (
                  <g>
                    <circle
                      cx={st.x}
                      cy="20"
                      r="10"
                      fill="#101110"
                      stroke={strokeColor}
                      strokeWidth={isHighlighted ? 2.4 : 1.7}
                    />
                    <circle cx={st.x} cy="20" r="3.5" fill={strokeColor} />
                  </g>
                )}

                <text
                  x={st.x - 9}
                  y="47"
                  fontFamily="IBM Plex Sans, sans-serif"
                  fontSize="13.5"
                  fontWeight="600"
                  fill={isHighlighted ? '#FFFFFF' : '#F2F0E9'}
                >
                  {st.index} {st.label}
                </text>
                <text
                  x={st.x - 9}
                  y="63"
                  fontFamily="IBM Plex Mono, monospace"
                  fontSize="10.5"
                  fill="#A9A69E"
                >
                  {st.sub}
                </text>
              </g>
            )
          })}
        </svg>

        {/* Two immediately navigable paths */}
        <div className="mt-2 grid grid-cols-2 gap-4">
          <a
            href="/work/devsecops-on-eks?node=source"
            data-case-link="hero-release"
            onClick={(e) => handleNav(e, 'devsecops-on-eks', 'source', 'hero-release')}
            onMouseEnter={() => setHoveredPath('release')}
            onMouseLeave={() => setHoveredPath(null)}
            onFocus={() => setHoveredPath('release')}
            onBlur={() => setHoveredPath(null)}
            className="group flex min-h-[44px] items-center justify-between gap-3 border border-[var(--graphite-edge)] bg-[var(--graphite)] px-3.5 py-2 transition-colors duration-150 hover:border-[var(--vermilion)] focus-visible:border-[var(--vermilion)]"
          >
            <span className="flex items-center gap-2.5">
              <span className="inline-block h-[2px] w-4 bg-[var(--vermilion)]" aria-hidden="true" />
              <span>
                <span className="block font-sans text-[14px] font-medium text-[var(--warm-white)] group-hover:text-[var(--vermilion)]">
                  Follow a release
                </span>
                <span className="block font-mono text-[11px] text-[var(--ash-muted)]">
                  DevSecOps on EKS · Stage 01
                </span>
              </span>
            </span>
            <ArrowRight
              className="h-4 w-4 shrink-0 text-[var(--vermilion)] transition-transform duration-150 group-hover:translate-x-0.5"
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
            className="group flex min-h-[44px] items-center justify-between gap-3 border border-[var(--graphite-edge)] bg-[var(--graphite)] px-3.5 py-2 transition-colors duration-150 hover:border-[var(--vermilion)] focus-visible:border-[var(--vermilion)]"
          >
            <span className="flex items-center gap-2.5">
              <span className="inline-block w-4 border-t-2 border-dashed border-[var(--steel)] group-hover:border-[var(--vermilion)]" aria-hidden="true" />
              <span>
                <span className="block font-sans text-[14px] font-medium text-[var(--warm-white)] group-hover:text-[var(--vermilion)]">
                  Follow a request
                </span>
                <span className="block font-mono text-[11px] text-[var(--ash-muted)]">
                  Three-tier AWS · Entry point
                </span>
              </span>
            </span>
            <ArrowRight
              className="h-4 w-4 shrink-0 text-[var(--steel)] transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-[var(--vermilion)]"
              aria-hidden="true"
            />
          </a>
        </div>
      </div>

      {/* Narrow Phones (< 640px): Simplified to two clear labeled route lines */}
      <div className="space-y-2 sm:hidden">
        <a
          href="/work/devsecops-on-eks?node=source"
          data-case-link="hero-release"
          onClick={(e) => handleNav(e, 'devsecops-on-eks', 'source', 'hero-release')}
          className="flex min-h-[46px] items-center justify-between gap-3 border border-[var(--graphite-edge)] bg-[var(--graphite)] px-3 py-2 text-left transition-colors duration-150 active:border-[var(--vermilion)]"
        >
          <span className="min-w-0">
            <span className="flex items-center gap-2 font-sans text-[14px] font-medium text-[var(--warm-white)]">
              <span className="inline-block h-[2px] w-3.5 shrink-0 bg-[var(--vermilion)]" aria-hidden="true" />
              Follow a release
            </span>
            <span className="mt-0.5 block truncate font-mono text-[11px] text-[var(--ash-muted)]">
              Commit → Checks → EKS workload
            </span>
          </span>
          <ArrowRight className="h-4 w-4 shrink-0 text-[var(--vermilion)]" aria-hidden="true" />
        </a>

        <a
          href="/work/three-tier-aws?node=ingress"
          data-case-link="hero-request"
          onClick={(e) => handleNav(e, 'three-tier-aws', 'ingress', 'hero-request')}
          className="flex min-h-[46px] items-center justify-between gap-3 border border-[var(--graphite-edge)] bg-[var(--graphite)] px-3 py-2 text-left transition-colors duration-150 active:border-[var(--vermilion)]"
        >
          <span className="min-w-0">
            <span className="flex items-center gap-2 font-sans text-[14px] font-medium text-[var(--warm-white)]">
              <span className="inline-block w-3.5 shrink-0 border-t-2 border-dashed border-[var(--steel)]" aria-hidden="true" />
              Follow a request
            </span>
            <span className="mt-0.5 block truncate font-mono text-[11px] text-[var(--ash-muted)]">
              Internet → ALB → App → Isolated RDS
            </span>
          </span>
          <ArrowRight className="h-4 w-4 shrink-0 text-[var(--steel)]" aria-hidden="true" />
        </a>
      </div>
    </div>
  )
}
