import { useEffect, useRef, useState } from 'react'
import { AlertTriangle, CheckCircle2, Play, RotateCcw } from 'lucide-react'
import { useMediaQuery } from '../../hooks/useMediaQuery'

type TargetId = 'A' | 'B'
type SimPhase = 'normal' | 'unhealthy' | 'animating' | 'routed'

interface AwsFailureSimulationProps {
  reducedMotion: boolean
}

const TARGET_INFO: Record<
  TargetId,
  { name: string; subnet: string; role: string }
> = {
  A: {
    name: 'Target A (Illustrative)',
    subnet: 'Web private subnet A',
    role: 'NGINX /health endpoint',
  },
  B: {
    name: 'Target B (Illustrative)',
    subnet: 'Web private subnet B',
    role: 'NGINX /health endpoint',
  },
}

// Quadratic curve points from External ALB (380, 92) to Target A (220, 224) and Target B (540, 224)
function sampleRoutePoint(target: TargetId, t: number): { x: number; y: number } {
  const sx = target === 'A' ? 320 : 440
  const sy = 92
  const cx = target === 'A' ? 220 : 540
  const cy = 148
  const ex = target === 'A' ? 220 : 540
  const ey = 220

  const u = 1 - t
  return {
    x: u * u * sx + 2 * u * t * cx + t * t * ex,
    y: u * u * sy + 2 * u * t * cy + t * t * ey,
  }
}

export function AwsFailureSimulation({ reducedMotion }: AwsFailureSimulationProps) {
  const isWide = useMediaQuery('(min-width: 768px)')

  const [phase, setPhase] = useState<SimPhase>('normal')
  const [unhealthyTarget, setUnhealthyTarget] = useState<TargetId | null>(null)
  const [routedTarget, setRoutedTarget] = useState<TargetId | null>(null)
  const [signalT, setSignalT] = useState<number>(0)

  const rafRef = useRef<number | null>(null)

  const cancelAnimation = () => {
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current)
      rafRef.current = null
    }
  }

  useEffect(() => cancelAnimation, [])

  const healthyEligibleTarget: TargetId | null =
    unhealthyTarget === 'A' ? 'B' : unhealthyTarget === 'B' ? 'A' : null

  const handleMarkUnhealthy = (target: TargetId) => {
    cancelAnimation()
    setUnhealthyTarget(target)
    setRoutedTarget(null)
    setSignalT(0)
    setPhase('unhealthy')
  }

  const handleSendNextRequest = () => {
    if (!healthyEligibleTarget) return
    cancelAnimation()

    if (reducedMotion) {
      setRoutedTarget(healthyEligibleTarget)
      setSignalT(1)
      setPhase('routed')
      return
    }

    setRoutedTarget(healthyEligibleTarget)
    setSignalT(0)
    setPhase('animating')

    const durationMs = 820
    let startTime = 0

    const tick = (now: number) => {
      if (startTime === 0) startTime = now
      const elapsed = now - startTime
      const progress = Math.min(1, elapsed / durationMs)
      const eased = 1 - Math.pow(1 - progress, 2.2)
      setSignalT(eased)

      if (progress < 1) {
        rafRef.current = window.requestAnimationFrame(tick)
      } else {
        rafRef.current = null
        setPhase('routed')
      }
    }

    rafRef.current = window.requestAnimationFrame(tick)
  }

  const handleRestore = () => {
    cancelAnimation()
    setPhase('normal')
    setUnhealthyTarget(null)
    setRoutedTarget(null)
    setSignalT(0)
  }

  const statusText =
    phase === 'normal'
      ? 'Normal state: Both illustrative Web Tier targets report healthy and remain eligible for External ALB routing.'
      : phase === 'unhealthy' && unhealthyTarget && healthyEligibleTarget
        ? `Target ${unhealthyTarget} marked unhealthy and excluded from routing. Target ${healthyEligibleTarget} remains healthy and eligible.`
        : phase === 'animating' && healthyEligibleTarget
          ? `Routing next illustrated request from External ALB to healthy Target ${healthyEligibleTarget}.`
          : phase === 'routed' && healthyEligibleTarget
            ? `The next illustrated request is sent to the healthy registered target (Target ${healthyEligibleTarget}).`
            : ''

  const signalPos =
    routedTarget && (phase === 'animating' || phase === 'routed')
      ? sampleRoutePoint(routedTarget, signalT)
      : null

  return (
    <div className="flex flex-col gap-4 border-y border-[var(--paper-rule)] bg-[var(--paper-raised)] p-4 sm:p-5">
      {/* Simulation Identity + Qualification */}
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--paper-rule)] pb-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="bg-[var(--paper-ink)] px-2 py-0.5 font-mono text-[11px] font-medium uppercase tracking-[0.06em] text-[var(--vermilion)]">
              Simulation
            </span>
            <h3 className="font-sans text-[15.5px] font-semibold text-[var(--paper-ink)]">
              External ALB single-unhealthy-target routing
            </h3>
          </div>
          <p className="mt-1 max-w-[74ch] font-sans text-[13.5px] leading-[1.5] text-[var(--paper-muted)]">
            Illustrative two-target example aligned with the project&apos;s Web Tier Auto Scaling configuration (Desired: 2, NGINX{' '}
            <code className="font-mono text-[12px] text-[var(--paper-ink)]">/health</code>). Runs deterministically in your browser with generic AWS ALB target-health behavior and makes no claims about live uptime, health-check intervals, thresholds, or AZ failover timings.
          </p>
        </div>
      </div>

      {/* Focused Step Controls */}
      <div className="flex flex-wrap items-center gap-2.5">
        {phase === 'normal' && (
          <>
            <button
              type="button"
              onClick={() => handleMarkUnhealthy('A')}
              className="inline-flex min-h-[44px] items-center gap-2 border border-[var(--paper-ink)] bg-[var(--paper)] px-4 font-sans text-[14px] font-medium text-[var(--paper-ink)] transition-colors duration-150 hover:border-[var(--vermilion-dark)] hover:text-[var(--vermilion-dark)]"
            >
              Mark Target A unhealthy
            </button>
            <button
              type="button"
              onClick={() => handleMarkUnhealthy('B')}
              className="inline-flex min-h-[44px] items-center gap-2 border border-[var(--paper-ink)] bg-[var(--paper)] px-4 font-sans text-[14px] font-medium text-[var(--paper-ink)] transition-colors duration-150 hover:border-[var(--vermilion-dark)] hover:text-[var(--vermilion-dark)]"
            >
              Mark Target B unhealthy
            </button>
          </>
        )}

        {phase !== 'normal' && unhealthyTarget && healthyEligibleTarget && (
          <>
            <button
              type="button"
              onClick={handleSendNextRequest}
              disabled={phase === 'animating'}
              className="inline-flex min-h-[44px] items-center gap-2 bg-[var(--vermilion)] px-5 font-sans text-[14px] font-medium text-[var(--ink-black)] transition-colors duration-150 hover:bg-[#ff7f64] disabled:opacity-65"
            >
              <Play className="h-4 w-4" aria-hidden="true" />
              {phase === 'animating'
                ? 'Routing request…'
                : phase === 'routed'
                  ? `Send another request to Target ${healthyEligibleTarget}`
                  : 'Send next request'}
            </button>

            <button
              type="button"
              onClick={handleRestore}
              className="inline-flex min-h-[44px] items-center gap-1.5 border border-[var(--paper-rule)] bg-[var(--paper)] px-4 font-sans text-[14px] text-[var(--paper-ink)] transition-colors duration-150 hover:border-[var(--paper-ink)]"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              Restore target {unhealthyTarget}
            </button>

            <button
              type="button"
              onClick={() => handleMarkUnhealthy(healthyEligibleTarget)}
              className="inline-flex min-h-[44px] items-center px-3 font-sans text-[13.5px] text-[var(--paper-muted)] underline decoration-[var(--paper-rule)] underline-offset-4 hover:text-[var(--paper-ink)]"
            >
              Test Target {healthyEligibleTarget} unhealthy instead
            </button>
          </>
        )}
      </div>

      {/* Visual Diagram: Desktop SVG vs Mobile Stacked Cards */}
      {isWide ? (
        <div className="border border-[var(--paper-rule)] bg-[var(--paper)] px-4 py-3">
          <svg
            viewBox="0 0 760 320"
            className="h-auto w-full select-none"
            role="img"
            aria-label="External Application Load Balancer routing simulation between illustrative Web Tier Target A and Target B."
          >
            <defs>
              <marker id="sim-arr-hot" markerWidth="7" markerHeight="7" refX="5.5" refY="3.5" orient="auto">
                <path d="M 0 0 L 7 3.5 L 0 7 z" fill="#FF6747" />
              </marker>
              <marker id="sim-arr-ink" markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto">
                <path d="M 0 0 L 6 3 L 0 6 z" fill="#56564E" />
              </marker>
            </defs>

            {/* External ALB Node */}
            <rect x="260" y="34" width="240" height="58" fill="#1D1E1A" stroke="#1D1E1A" strokeWidth="1.6" />
            <text x="380" y="59" textAnchor="middle" fontFamily="IBM Plex Sans, sans-serif" fontSize="13.5" fontWeight="600" fill="#F2F0E9">
              External Application Load Balancer
            </text>
            <text x="380" y="77" textAnchor="middle" fontFamily="IBM Plex Mono, monospace" fontSize="10" fill="#A9A69E">
              Target Group · Illustrative Web Tier
            </text>

            {/* Health Decision Box beside Load Balancer */}
            <g>
              <rect
                x="522"
                y="34"
                width="222"
                height="58"
                fill={unhealthyTarget ? '#F8F6F0' : '#F2EFE7'}
                stroke={unhealthyTarget ? '#C43E22' : '#D0CCC0'}
                strokeWidth={unhealthyTarget ? '1.5' : '1.1'}
              />
              <text x="534" y="54" fontFamily="IBM Plex Mono, monospace" fontSize="9.5" fontWeight="600" fill={unhealthyTarget ? '#C43E22' : '#56564E'}>
                ALB HEALTH DECISION
              </text>
              <text x="534" y="71" fontFamily="IBM Plex Sans, sans-serif" fontSize="11.5" fill="#1D1E1A">
                {unhealthyTarget
                  ? `Target ${unhealthyTarget} unhealthy · Target ${healthyEligibleTarget} eligible`
                  : 'Target A & Target B both eligible'}
              </text>
            </g>

            {/* Route Paths: ALB -> Target A & Target B */}
            {(['A', 'B'] as TargetId[]).map((tid) => {
              const isUnhealthy = unhealthyTarget === tid
              const isRouted = routedTarget === tid && (phase === 'animating' || phase === 'routed')
              const sx = tid === 'A' ? 320 : 440
              const cx = tid === 'A' ? 220 : 540
              const ex = tid === 'A' ? 220 : 540
              const d = `M ${sx} 92 Q ${cx} 148 ${ex} 214`

              return (
                <g key={tid}>
                  <path
                    d={d}
                    fill="none"
                    stroke={isRouted ? '#FF6747' : isUnhealthy ? '#B7B2A5' : '#56564E'}
                    strokeWidth={isRouted ? '3.5' : isUnhealthy ? '1.4' : '2'}
                    strokeDasharray={isUnhealthy ? '4 4' : isRouted ? undefined : '6 3'}
                    markerEnd={isRouted ? 'url(#sim-arr-hot)' : isUnhealthy ? undefined : 'url(#sim-arr-ink)'}
                  />
                  {/* Route Status Label */}
                  <text
                    x={tid === 'A' ? 196 : 564}
                    y="156"
                    textAnchor={tid === 'A' ? 'end' : 'start'}
                    fontFamily="IBM Plex Mono, monospace"
                    fontSize="10"
                    fill={isRouted ? '#C43E22' : isUnhealthy ? '#8C897E' : '#56564E'}
                  >
                    {isUnhealthy ? 'EXCLUDED' : isRouted ? 'NEXT REQUEST →' : 'ELIGIBLE'}
                  </text>
                </g>
              )
            })}

            {/* Animated Signal Bead */}
            {signalPos && phase === 'animating' && (
              <g>
                <circle cx={signalPos.x} cy={signalPos.y} r="10" fill="#FF6747" opacity="0.25" />
                <circle cx={signalPos.x} cy={signalPos.y} r="5" fill="#FF6747" stroke="#F8F6F0" strokeWidth="1.5" />
              </g>
            )}

            {/* Target A & Target B Nodes */}
            {(['A', 'B'] as TargetId[]).map((tid) => {
              const x = tid === 'A' ? 92 : 412
              const isUnhealthy = unhealthyTarget === tid
              const isRouted = routedTarget === tid && phase === 'routed'
              const info = TARGET_INFO[tid]

              return (
                <g key={tid}>
                  <rect
                    x={x}
                    y="220"
                    width="256"
                    height="78"
                    fill={isRouted ? '#1D1E1A' : isUnhealthy ? '#E9E5DA' : '#F8F6F0'}
                    stroke={isRouted ? '#FF6747' : isUnhealthy ? '#8C897E' : '#1D1E1A'}
                    strokeWidth={isRouted ? '2.4' : isUnhealthy ? '1.3' : '1.6'}
                    strokeDasharray={isUnhealthy ? '5 3' : undefined}
                  />

                  {/* Status Symbol (non-color cue) */}
                  {isUnhealthy ? (
                    <g stroke="#C43E22" strokeWidth="2">
                      <line x1={x + 16} y1="242" x2={x + 26} y2="252" />
                      <line x1={x + 26} y1="242" x2={x + 16} y2="252" />
                    </g>
                  ) : (
                    <polyline
                      points={`${x + 15},247 ${x + 20},252 ${x + 28},242`}
                      fill="none"
                      stroke={isRouted ? '#FF6747' : '#1D1E1A'}
                      strokeWidth="2.2"
                    />
                  )}

                  <text
                    x={x + 38}
                    y="251"
                    fontFamily="IBM Plex Sans, sans-serif"
                    fontSize="13.5"
                    fontWeight="600"
                    fill={isRouted ? '#F2F0E9' : isUnhealthy ? '#56564E' : '#1D1E1A'}
                  >
                    {info.name}
                  </text>

                  <text
                    x={x + 16}
                    y="272"
                    fontFamily="IBM Plex Mono, monospace"
                    fontSize="10"
                    fontWeight="600"
                    fill={isUnhealthy ? '#C43E22' : isRouted ? '#FF6747' : '#33577A'}
                  >
                    {isUnhealthy
                      ? 'STATE: UNHEALTHY (EXCLUDED)'
                      : isRouted
                        ? 'STATE: HEALTHY · SERVING NEXT REQUEST'
                        : 'STATE: HEALTHY (ELIGIBLE)'}
                  </text>

                  <text
                    x={x + 16}
                    y="288"
                    fontFamily="IBM Plex Mono, monospace"
                    fontSize="9"
                    fill={isRouted ? '#D0CCC0' : '#56564E'}
                  >
                    {info.subnet}
                  </text>
                </g>
              )
            })}
          </svg>
        </div>
      ) : (
        /* Mobile Representation: Load balancer first, two target cards directly beneath */
        <div className="space-y-3">
          <div className="border border-[var(--paper-ink)] bg-[var(--paper-ink)] p-3.5 text-[var(--paper-raised)]">
            <div className="font-mono text-[10.5px] uppercase tracking-[0.06em] text-[var(--vermilion)]">
              Load Balancer · Health Decision
            </div>
            <div className="mt-0.5 font-sans text-[15.5px] font-semibold">
              External Application Load Balancer
            </div>
            <p className="mt-1 font-sans text-[13px] text-[#DEDBD2]">
              {unhealthyTarget
                ? `Target ${unhealthyTarget} excluded as unhealthy; Target ${healthyEligibleTarget} remains eligible.`
                : 'Both illustrative targets report healthy and eligible.'}
            </p>
          </div>

          <div className="grid grid-cols-1 gap-2.5 min-[380px]:grid-cols-2">
            {(['A', 'B'] as TargetId[]).map((tid) => {
              const isUnhealthy = unhealthyTarget === tid
              const isRouted = routedTarget === tid && (phase === 'routed' || phase === 'animating')
              const info = TARGET_INFO[tid]

              return (
                <div
                  key={tid}
                  className={`border p-3 ${
                    isRouted
                      ? 'border-2 border-[var(--vermilion-dark)] bg-[var(--paper-ink)] text-[var(--paper-raised)]'
                      : isUnhealthy
                        ? 'border-dashed border-[var(--paper-muted)] bg-[#E9E5DA] text-[var(--paper-muted)]'
                        : 'border-[var(--paper-ink)] bg-[var(--paper)] text-[var(--paper-ink)]'
                  }`}
                >
                  <div className="flex items-center gap-1.5 font-mono text-[11px] font-medium">
                    {isUnhealthy ? (
                      <AlertTriangle className="h-3.5 w-3.5 text-[var(--vermilion-dark)]" aria-hidden="true" />
                    ) : (
                      <CheckCircle2
                        className={`h-3.5 w-3.5 ${isRouted ? 'text-[var(--vermilion)]' : 'text-[var(--steel-dark)]'}`}
                        aria-hidden="true"
                      />
                    )}
                    <span>{isUnhealthy ? 'Unhealthy' : isRouted ? 'Routed →' : 'Healthy'}</span>
                  </div>
                  <div className="mt-1 font-sans text-[15px] font-semibold leading-snug">
                    {info.name}
                  </div>
                  <div className={`mt-0.5 font-mono text-[10.5px] ${isRouted ? 'text-[#D0CCC0]' : 'text-[var(--paper-muted)]'}`}>
                    {info.subnet}
                  </div>
                  {isRouted && (
                    <div className="mt-2 font-sans text-[12.5px] font-medium text-[var(--vermilion)]">
                      ↓ Received next illustrated request
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        </div>
      )}

      {/* Concise Screen-Reader + Visual Result Explanation */}
      <div
        className="border-l-2 border-[var(--vermilion-dark)] bg-[var(--paper)] px-4 py-3 font-sans text-[14.5px] leading-[1.55] text-[var(--paper-ink)]"
        role="status"
        aria-live="polite"
      >
        {statusText}
      </div>
    </div>
  )
}
