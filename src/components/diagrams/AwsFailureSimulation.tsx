import { useCallback, useEffect, useRef, useState } from 'react'
import {
  AlertTriangle,
  CheckCircle2,
  Pause,
  Play,
  RotateCcw,
  RefreshCw,
} from 'lucide-react'
import { useMediaQuery } from '../../hooks/useMediaQuery'

type TargetId = 'A' | 'B'
type SimPhase = 'normal' | 'unhealthy' | 'animating' | 'paused' | 'routed'

interface SimEvent {
  seq: number
  summary: string
  detail: string
  kind: 'normal' | 'fault' | 'route' | 'pause'
}

interface AwsFailureSimulationProps {
  reducedMotion: boolean
}

const TARGET_INFO: Record<
  TargetId,
  { name: string; subnet: string; role: string }
> = {
  A: {
    name: 'Target A (Illustrative)',
    subnet: 'Web private subnet A · 192.168.3.0/24',
    role: 'NGINX /health endpoint',
  },
  B: {
    name: 'Target B (Illustrative)',
    subnet: 'Web private subnet B · 192.168.4.0/24',
    role: 'NGINX /health endpoint',
  },
}

const DURATION_MS = 860

// Quadratic curve points from External ALB (380, 96) to Target A (220, 224) and Target B (540, 224)
function sampleRoutePoint(target: TargetId, t: number): { x: number; y: number } {
  const sx = target === 'A' ? 320 : 440
  const sy = 96
  const cx = target === 'A' ? 220 : 540
  const cy = 152
  const ex = target === 'A' ? 220 : 540
  const ey = 224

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
  const [requestCount, setRequestCount] = useState<number>(0)
  const [events, setEvents] = useState<SimEvent[]>([
    {
      seq: 1,
      summary: 'Initialized Target Group',
      detail: 'Target A and Target B both healthy & eligible.',
      kind: 'normal',
    },
  ])

  const rafRef = useRef<number | null>(null)
  const seqRef = useRef<number>(1)
  const signalTRef = useRef<number>(0)

  const appendEvent = useCallback(
    (summary: string, detail: string, kind: SimEvent['kind']) => {
      seqRef.current += 1
      const entry: SimEvent = { seq: seqRef.current, summary, detail, kind }
      setEvents((prev) => [...prev.slice(-19), entry])
    },
    [],
  )

  const cancelAnimation = useCallback(() => {
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current)
      rafRef.current = null
    }
  }, [])

  useEffect(() => cancelAnimation, [cancelAnimation])

  const healthyEligibleTarget: TargetId | null =
    unhealthyTarget === 'A' ? 'B' : unhealthyTarget === 'B' ? 'A' : null

  const startRouteAnimation = useCallback(
    (target: TargetId, startFromT = 0, isReplay = false) => {
      cancelAnimation()

      if (reducedMotion) {
        signalTRef.current = 1
        setRoutedTarget(target)
        setSignalT(1)
        setPhase('routed')
        setRequestCount((c) => {
          const next = isReplay ? c : c + 1
          appendEvent(
            isReplay ? `Replayed route to Target ${target}` : `Routed request #${next} → Target ${target}`,
            `External ALB skipped unhealthy Target ${target === 'A' ? 'B' : 'A'}.`,
            'route',
          )
          return next
        })
        return
      }

      setRoutedTarget(target)
      setSignalT(startFromT)
      signalTRef.current = startFromT
      setPhase('animating')

      const reqNum = isReplay ? requestCount : requestCount + 1
      if (!isReplay && startFromT === 0) {
        setRequestCount(reqNum)
        appendEvent(
          `Sending request #${reqNum} → Target ${target}`,
          `External ALB routing exclusively to healthy Target ${target}.`,
          'route',
        )
      } else if (isReplay && startFromT === 0) {
        appendEvent(
          `Replayed route animation → Target ${target}`,
          'Demonstrating deterministic exclusion of unhealthy target.',
          'route',
        )
      }

      const remainingDuration = Math.max(120, DURATION_MS * (1 - startFromT))
      let startTime = 0

      const tick = (now: number) => {
        if (startTime === 0) startTime = now
        const elapsed = now - startTime
        const progress = Math.min(1, elapsed / remainingDuration)
        const eased = startFromT + (1 - startFromT) * (1 - Math.pow(1 - progress, 2))
        signalTRef.current = eased
        setSignalT(eased)

        if (progress < 1) {
          rafRef.current = window.requestAnimationFrame(tick)
        } else {
          rafRef.current = null
          signalTRef.current = 1
          setSignalT(1)
          setPhase('routed')
        }
      }

      rafRef.current = window.requestAnimationFrame(tick)
    },
    [appendEvent, cancelAnimation, reducedMotion, requestCount],
  )

  const handleMarkUnhealthy = useCallback(
    (target: TargetId) => {
      cancelAnimation()
      if (unhealthyTarget === target) {
        setUnhealthyTarget(null)
        setRoutedTarget(null)
        signalTRef.current = 0
        setSignalT(0)
        setPhase('normal')
        appendEvent(
          `Restored Target ${target} healthy`,
          'Both Target A and Target B are eligible again.',
          'normal',
        )
        return
      }
      const other: TargetId = target === 'A' ? 'B' : 'A'
      setUnhealthyTarget(target)
      setRoutedTarget(null)
      signalTRef.current = 0
      setSignalT(0)
      setPhase('unhealthy')
      appendEvent(
        `Target ${target} marked unhealthy`,
        `Excluded from routing; Target ${other} remains eligible.`,
        'fault',
      )
    },
    [appendEvent, cancelAnimation, unhealthyTarget],
  )

  const handleSendNextRequest = useCallback(() => {
    if (!healthyEligibleTarget) return
    startRouteAnimation(healthyEligibleTarget, 0, false)
  }, [healthyEligibleTarget, startRouteAnimation])

  const handlePauseOrReplay = useCallback(() => {
    if (phase === 'animating') {
      cancelAnimation()
      setPhase('paused')
      appendEvent(
        'Paused route animation',
        `Held at ${Math.round(signalTRef.current * 100)}% of path.`,
        'pause',
      )
      return
    }
    if (phase === 'paused' && routedTarget) {
      appendEvent('Resumed route animation', `Continuing to Target ${routedTarget}.`, 'route')
      startRouteAnimation(routedTarget, signalTRef.current, true)
      return
    }
    if (healthyEligibleTarget) {
      startRouteAnimation(healthyEligibleTarget, 0, true)
    }
  }, [appendEvent, cancelAnimation, healthyEligibleTarget, phase, routedTarget, startRouteAnimation])

  const handleRestore = useCallback(() => {
    cancelAnimation()
    setPhase('normal')
    setUnhealthyTarget(null)
    setRoutedTarget(null)
    signalTRef.current = 0
    setSignalT(0)
    appendEvent(
      'Restored all targets',
      'Normal state: Target A and Target B both healthy.',
      'normal',
    )
  }, [appendEvent, cancelAnimation])

  const handleResetAll = useCallback(() => {
    cancelAnimation()
    setPhase('normal')
    setUnhealthyTarget(null)
    setRoutedTarget(null)
    signalTRef.current = 0
    setSignalT(0)
    setRequestCount(0)
    seqRef.current = 1
    setEvents([
      {
        seq: 1,
        summary: 'Simulation reset',
        detail: 'Target A and Target B both healthy & eligible.',
        kind: 'normal',
      },
    ])
  }, [cancelAnimation])

  // Keyboard shortcuts while simulation panel is active: 1/A, 2/B, Enter/N, P, R
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return
      }
      if (document.querySelector('[role="dialog"][aria-modal="true"]')) {
        return
      }

      const key = e.key.toLowerCase()
      if (e.key === '1' || key === 'a') {
        e.preventDefault()
        handleMarkUnhealthy('A')
      } else if (e.key === '2' || key === 'b') {
        e.preventDefault()
        handleMarkUnhealthy('B')
      } else if (key === 'n' || (e.key === 'Enter' && target?.tagName !== 'BUTTON' && target?.tagName !== 'A')) {
        if (healthyEligibleTarget && phase !== 'animating') {
          e.preventDefault()
          handleSendNextRequest()
        }
      } else if (key === 'p') {
        if (healthyEligibleTarget || phase === 'animating' || phase === 'paused') {
          e.preventDefault()
          handlePauseOrReplay()
        }
      } else if (key === 'r') {
        e.preventDefault()
        handleRestore()
      }
    }

    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [
    handleMarkUnhealthy,
    handlePauseOrReplay,
    handleRestore,
    handleSendNextRequest,
    healthyEligibleTarget,
    phase,
  ])

  const statusText =
    phase === 'normal'
      ? 'Normal state: Both illustrative Web Tier targets report healthy and remain eligible for External ALB routing.'
      : phase === 'unhealthy' && unhealthyTarget && healthyEligibleTarget
        ? `Target ${unhealthyTarget} marked unhealthy and excluded from routing. Target ${healthyEligibleTarget} remains healthy and eligible.`
        : phase === 'animating' && healthyEligibleTarget
          ? `Routing next illustrated request from External ALB to healthy Target ${healthyEligibleTarget}.`
          : phase === 'paused' && routedTarget
            ? `Route animation paused midway toward Target ${routedTarget}. Press Resume or P to continue.`
            : phase === 'routed' && healthyEligibleTarget
              ? `The next illustrated request is sent to the healthy registered target (Target ${healthyEligibleTarget}).`
              : ''

  const signalPos =
    routedTarget && (phase === 'animating' || phase === 'paused' || phase === 'routed')
      ? sampleRoutePoint(routedTarget, signalT)
      : null

  return (
    <div
      className="flex flex-col gap-4 border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 sm:p-5"
      aria-label="External ALB deterministic failure simulation"
    >
      {/* Simulation Identity + Explicit Deterministic Scope Qualification */}
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--border-hairline)] pb-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="bg-[var(--accent-signal)] px-2 py-0.5 font-mono text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--accent-on-signal)]">
              SIMULATION
            </span>
            <h3 className="font-sans text-[16px] font-semibold text-[var(--text-primary)]">
              External ALB single-unhealthy-target routing
            </h3>
          </div>
          <p className="mt-1.5 max-w-[78ch] font-sans text-[13.5px] leading-[1.55] text-[var(--text-secondary)]">
            Deterministic browser-local simulation aligned with the project&apos;s Web Tier Auto Scaling configuration (Desired: 2, NGINX{' '}
            <code className="border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-1 font-mono text-[12px] text-[var(--text-primary)]">
              /health
            </code>
            ). Illustrates generic AWS ALB target-health exclusion only and makes zero claims about live uptime, SLA, health-check intervals, or recovery timings.
          </p>
        </div>

        <div className="font-mono text-[11px] text-[var(--text-secondary)]">
          Keys:{' '}
          <kbd className="border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-1.5 py-0.5">1</kbd>/
          <kbd className="border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-1.5 py-0.5">A</kbd>{' '}
          Target A ·{' '}
          <kbd className="border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-1.5 py-0.5">2</kbd>/
          <kbd className="border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-1.5 py-0.5">B</kbd>{' '}
          Target B ·{' '}
          <kbd className="border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-1.5 py-0.5">N</kbd>{' '}
          Send ·{' '}
          <kbd className="border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-1.5 py-0.5">P</kbd>{' '}
          Pause/Replay ·{' '}
          <kbd className="border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-1.5 py-0.5">R</kbd>{' '}
          Restore
        </div>
      </div>

      {/* Simulation Controls (all >= 44px touch targets) */}
      <div className="flex flex-wrap items-center gap-2.5">
        <button
          type="button"
          onClick={() => handleMarkUnhealthy('A')}
          aria-pressed={unhealthyTarget === 'A'}
          className={`inline-flex min-h-[44px] items-center gap-2 border px-4 font-sans text-[13.5px] font-medium transition-colors duration-150 ${
            unhealthyTarget === 'A'
              ? 'border-[var(--accent-signal)] bg-[var(--accent-signal)] text-[var(--accent-on-signal)]'
              : 'border-[var(--border-hairline)] bg-[var(--bg-elevated)] text-[var(--text-primary)] hover:border-[var(--accent-signal)] hover:text-[var(--accent-signal)]'
          }`}
        >
          Mark Target A unhealthy
        </button>

        <button
          type="button"
          onClick={() => handleMarkUnhealthy('B')}
          aria-pressed={unhealthyTarget === 'B'}
          className={`inline-flex min-h-[44px] items-center gap-2 border px-4 font-sans text-[13.5px] font-medium transition-colors duration-150 ${
            unhealthyTarget === 'B'
              ? 'border-[var(--accent-signal)] bg-[var(--accent-signal)] text-[var(--accent-on-signal)]'
              : 'border-[var(--border-hairline)] bg-[var(--bg-elevated)] text-[var(--text-primary)] hover:border-[var(--accent-signal)] hover:text-[var(--accent-signal)]'
          }`}
        >
          Mark Target B unhealthy
        </button>

        <button
          type="button"
          onClick={handleSendNextRequest}
          disabled={!healthyEligibleTarget || phase === 'animating'}
          className="inline-flex min-h-[44px] items-center gap-2 bg-[var(--accent-signal)] px-4 font-sans text-[13.5px] font-semibold text-[var(--accent-on-signal)] transition-opacity duration-150 hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-45"
        >
          <Play className="h-4 w-4" aria-hidden="true" />
          {phase === 'animating'
            ? 'Routing request…'
            : healthyEligibleTarget
              ? 'Send next request'
              : 'Send next request'}
        </button>

        <button
          type="button"
          onClick={handlePauseOrReplay}
          disabled={!healthyEligibleTarget && phase !== 'animating' && phase !== 'paused'}
          className="inline-flex min-h-[44px] items-center gap-1.5 border border-[var(--border-hairline)] bg-[var(--bg-primary)] px-3.5 font-sans text-[13.5px] font-medium text-[var(--text-primary)] transition-colors duration-150 hover:border-[var(--accent-signal)] disabled:cursor-not-allowed disabled:opacity-45"
        >
          {phase === 'animating' ? (
            <>
              <Pause className="h-3.5 w-3.5" aria-hidden="true" />
              Pause
            </>
          ) : phase === 'paused' ? (
            <>
              <Play className="h-3.5 w-3.5" aria-hidden="true" />
              Resume
            </>
          ) : (
            <>
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              Replay
            </>
          )}
        </button>

        <button
          type="button"
          onClick={handleRestore}
          disabled={phase === 'normal' && !unhealthyTarget}
          className="inline-flex min-h-[44px] items-center gap-1.5 border border-[var(--border-hairline)] bg-[var(--bg-primary)] px-3.5 font-sans text-[13.5px] text-[var(--text-primary)] transition-colors duration-150 hover:border-[var(--accent-healthy)] disabled:cursor-not-allowed disabled:opacity-45"
        >
          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
          Restore
        </button>

        <button
          type="button"
          onClick={handleResetAll}
          className="inline-flex min-h-[44px] items-center px-3 font-sans text-[13.5px] text-[var(--text-secondary)] underline decoration-[var(--border-hairline)] underline-offset-4 hover:text-[var(--text-primary)]"
        >
          Reset
        </button>
      </div>

      {/* Visual Diagram: Desktop SVG vs Mobile Stacked Cards */}
      {isWide ? (
        <div className="border border-[var(--border-hairline)] bg-[var(--bg-primary)] px-4 py-3">
          <svg
            viewBox="0 0 760 326"
            className="h-auto w-full select-none"
            role="img"
            aria-label="External Application Load Balancer routing simulation between illustrative Web Tier Target A and Target B."
          >
            <defs>
              <marker id="sim-arr-hot" markerWidth="7" markerHeight="7" refX="5.5" refY="3.5" orient="auto">
                <path d="M 0 0 L 7 3.5 L 0 7 z" fill="var(--accent-signal-bright)" />
              </marker>
              <marker id="sim-arr-ink" markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto">
                <path d="M 0 0 L 6 3 L 0 6 z" fill="var(--text-secondary)" />
              </marker>
            </defs>

            {/* External ALB Node */}
            <rect
              x="248"
              y="32"
              width="256"
              height="64"
              fill="var(--bg-elevated)"
              stroke="var(--text-primary)"
              strokeWidth="1.6"
            />
            <text
              x="376"
              y="58"
              textAnchor="middle"
              fontFamily="IBM Plex Sans, sans-serif"
              fontSize="13.5"
              fontWeight="600"
              fill="var(--text-primary)"
            >
              External Application Load Balancer
            </text>
            <text
              x="376"
              y="78"
              textAnchor="middle"
              fontFamily="IBM Plex Mono, monospace"
              fontSize="11"
              fill="var(--text-secondary)"
            >
              Target Group · Illustrative Web Tier
            </text>

            {/* Health Decision Box beside Load Balancer */}
            <g>
              <rect
                x="520"
                y="32"
                width="224"
                height="64"
                fill="var(--bg-surface)"
                stroke={unhealthyTarget ? 'var(--accent-signal)' : 'var(--border-hairline)'}
                strokeWidth={unhealthyTarget ? '1.6' : '1.2'}
              />
              <text
                x="532"
                y="54"
                fontFamily="IBM Plex Mono, monospace"
                fontSize="10.5"
                fontWeight="600"
                fill={unhealthyTarget ? 'var(--accent-signal)' : 'var(--text-secondary)'}
              >
                ALB HEALTH DECISION
              </text>
              <text
                x="532"
                y="74"
                fontFamily="IBM Plex Sans, sans-serif"
                fontSize="11.5"
                fill="var(--text-primary)"
              >
                {unhealthyTarget
                  ? `Target ${unhealthyTarget} unhealthy · Target ${healthyEligibleTarget} eligible`
                  : 'Target A & Target B both eligible'}
              </text>
            </g>

            {/* Route Paths: ALB -> Target A & Target B */}
            {(['A', 'B'] as TargetId[]).map((tid) => {
              const isUnhealthy = unhealthyTarget === tid
              const isRouted =
                routedTarget === tid && (phase === 'animating' || phase === 'paused' || phase === 'routed')
              const sx = tid === 'A' ? 320 : 440
              const cx = tid === 'A' ? 220 : 540
              const ex = tid === 'A' ? 220 : 540
              const d = `M ${sx} 96 Q ${cx} 152 ${ex} 218`

              return (
                <g key={tid}>
                  <path
                    d={d}
                    fill="none"
                    stroke={
                      isRouted
                        ? 'var(--accent-signal-bright)'
                        : isUnhealthy
                          ? 'var(--border-hairline)'
                          : 'var(--text-secondary)'
                    }
                    strokeWidth={isRouted ? '3.5' : isUnhealthy ? '1.5' : '2'}
                    strokeDasharray={isUnhealthy ? '4 4' : isRouted ? undefined : '6 3'}
                    markerEnd={isRouted ? 'url(#sim-arr-hot)' : isUnhealthy ? undefined : 'url(#sim-arr-ink)'}
                  />
                  <text
                    x={tid === 'A' ? 196 : 564}
                    y="160"
                    textAnchor={tid === 'A' ? 'end' : 'start'}
                    fontFamily="IBM Plex Mono, monospace"
                    fontSize="10.5"
                    fontWeight="600"
                    fill={
                      isRouted
                        ? 'var(--accent-signal)'
                        : isUnhealthy
                          ? 'var(--text-secondary)'
                          : 'var(--accent-healthy)'
                    }
                  >
                    {isUnhealthy ? 'EXCLUDED' : isRouted ? 'NEXT REQUEST →' : 'ELIGIBLE'}
                  </text>
                </g>
              )
            })}

            {/* Animated Signal Bead */}
            {signalPos && (phase === 'animating' || phase === 'paused') && (
              <g>
                <circle cx={signalPos.x} cy={signalPos.y} r="11" fill="var(--accent-signal-bright)" opacity="0.25" />
                <circle
                  cx={signalPos.x}
                  cy={signalPos.y}
                  r="5.5"
                  fill="var(--accent-signal-bright)"
                  stroke="var(--bg-primary)"
                  strokeWidth="1.5"
                />
              </g>
            )}

            {/* Target A & Target B Nodes */}
            {(['A', 'B'] as TargetId[]).map((tid) => {
              const x = tid === 'A' ? 88 : 416
              const isUnhealthy = unhealthyTarget === tid
              const isRouted = routedTarget === tid && phase === 'routed'
              const info = TARGET_INFO[tid]

              return (
                <g key={tid}>
                  <rect
                    x={x}
                    y="224"
                    width="260"
                    height="82"
                    fill={isRouted ? 'var(--bg-elevated)' : 'var(--bg-surface)'}
                    stroke={
                      isRouted
                        ? 'var(--accent-signal)'
                        : isUnhealthy
                          ? 'var(--accent-signal)'
                          : 'var(--text-primary)'
                    }
                    strokeWidth={isRouted ? '2.5' : isUnhealthy ? '1.4' : '1.6'}
                    strokeDasharray={isUnhealthy ? '5 3' : undefined}
                  />

                  {/* Status Symbol (non-color cue) */}
                  {isUnhealthy ? (
                    <g stroke="var(--accent-signal)" strokeWidth="2.2">
                      <line x1={x + 16} y1="244" x2={x + 26} y2="254" />
                      <line x1={x + 26} y1="244" x2={x + 16} y2="254" />
                    </g>
                  ) : (
                    <polyline
                      points={`${x + 15},249 ${x + 20},254 ${x + 28},244`}
                      fill="none"
                      stroke={isRouted ? 'var(--accent-signal)' : 'var(--accent-healthy)'}
                      strokeWidth="2.2"
                    />
                  )}

                  <text
                    x={x + 38}
                    y="253"
                    fontFamily="IBM Plex Sans, sans-serif"
                    fontSize="13.5"
                    fontWeight="600"
                    fill={isUnhealthy ? 'var(--text-secondary)' : 'var(--text-primary)'}
                  >
                    {info.name}
                  </text>

                  <text
                    x={x + 16}
                    y="275"
                    fontFamily="IBM Plex Mono, monospace"
                    fontSize="10.5"
                    fontWeight="600"
                    fill={
                      isUnhealthy
                        ? 'var(--accent-signal)'
                        : isRouted
                          ? 'var(--accent-signal)'
                          : 'var(--accent-healthy)'
                    }
                  >
                    {isUnhealthy
                      ? 'STATE: UNHEALTHY (EXCLUDED)'
                      : isRouted
                        ? 'STATE: HEALTHY · SERVING NEXT'
                        : 'STATE: HEALTHY (ELIGIBLE)'}
                  </text>

                  <text
                    x={x + 16}
                    y="293"
                    fontFamily="IBM Plex Mono, monospace"
                    fontSize="10.5"
                    fill="var(--text-secondary)"
                  >
                    {info.subnet}
                  </text>
                </g>
              )
            })}
          </svg>
        </div>
      ) : (
        /* Mobile Representation */
        <div className="space-y-3">
          <div className="border border-[var(--border-hairline)] bg-[var(--bg-elevated)] p-3.5 text-[var(--text-primary)]">
            <div className="font-mono text-[10.5px] uppercase tracking-[0.06em] text-[var(--accent-signal)]">
              Load Balancer · Health Decision
            </div>
            <div className="mt-0.5 font-sans text-[15.5px] font-semibold">
              External Application Load Balancer
            </div>
            <p className="mt-1 font-sans text-[13px] text-[var(--text-secondary)]">
              {unhealthyTarget
                ? `Target ${unhealthyTarget} excluded as unhealthy; Target ${healthyEligibleTarget} remains eligible.`
                : 'Both illustrative targets report healthy and eligible.'}
            </p>
          </div>

          <div className="grid grid-cols-1 gap-2.5 min-[380px]:grid-cols-2">
            {(['A', 'B'] as TargetId[]).map((tid) => {
              const isUnhealthy = unhealthyTarget === tid
              const isRouted =
                routedTarget === tid && (phase === 'routed' || phase === 'animating' || phase === 'paused')
              const info = TARGET_INFO[tid]

              return (
                <div
                  key={tid}
                  className={`border p-3 ${
                    isRouted
                      ? 'border-2 border-[var(--accent-signal)] bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                      : isUnhealthy
                        ? 'border-dashed border-[var(--accent-signal)] bg-[var(--bg-primary)] text-[var(--text-secondary)]'
                        : 'border-[var(--border-hairline)] bg-[var(--bg-primary)] text-[var(--text-primary)]'
                  }`}
                >
                  <div className="flex items-center gap-1.5 font-mono text-[11px] font-medium">
                    {isUnhealthy ? (
                      <AlertTriangle className="h-3.5 w-3.5 text-[var(--accent-signal)]" aria-hidden="true" />
                    ) : (
                      <CheckCircle2
                        className={`h-3.5 w-3.5 ${
                          isRouted ? 'text-[var(--accent-signal)]' : 'text-[var(--accent-healthy)]'
                        }`}
                        aria-hidden="true"
                      />
                    )}
                    <span>{isUnhealthy ? 'Unhealthy' : isRouted ? 'Routed →' : 'Healthy'}</span>
                  </div>
                  <div className="mt-1 font-sans text-[15px] font-semibold leading-snug">
                    {info.name}
                  </div>
                  <div className="mt-0.5 font-mono text-[10.5px] text-[var(--text-secondary)]">
                    {info.subnet}
                  </div>
                  {isRouted && (
                    <div className="mt-2 font-sans text-[12.5px] font-medium text-[var(--accent-signal)]">
                      ↓ Received next illustrated request
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        </div>
      )}

      {/* Live Status Readout */}
      <div
        className="border-l-2 border-[var(--accent-signal)] bg-[var(--bg-primary)] px-4 py-3 font-sans text-[14.5px] leading-[1.55] text-[var(--text-primary)]"
        role="status"
        aria-live="polite"
      >
        {statusText}
      </div>

      {/* Before / After Comparison & Event History Log */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Before / After Two-Column Comparison */}
        <div className="border border-[var(--border-hairline)] bg-[var(--bg-primary)] p-3.5 lg:col-span-7">
          <div className="font-mono text-[11px] uppercase tracking-[0.06em] text-[var(--text-secondary)]">
            Before / After Routing Comparison
          </div>
          <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-3">
              <div className="font-mono text-[10.5px] font-semibold uppercase tracking-[0.05em] text-[var(--accent-healthy)]">
                Before · Both Targets Eligible
              </div>
              <ul className="mt-2 space-y-1 font-sans text-[13px] leading-[1.5] text-[var(--text-secondary)]">
                <li>
                  • Target A (<code className="font-mono text-[11.5px] text-[var(--text-primary)]">192.168.3.0/24</code>): Healthy (<code className="font-mono text-[11.5px] text-[var(--text-primary)]">/health</code> 200)
                </li>
                <li>
                  • Target B (<code className="font-mono text-[11.5px] text-[var(--text-primary)]">192.168.4.0/24</code>): Healthy (<code className="font-mono text-[11.5px] text-[var(--text-primary)]">/health</code> 200)
                </li>
                <li>• External ALB balances across both AZs.</li>
              </ul>
            </div>

            <div className="border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-3">
              <div
                className={`font-mono text-[10.5px] font-semibold uppercase tracking-[0.05em] ${
                  unhealthyTarget ? 'text-[var(--accent-signal)]' : 'text-[var(--text-secondary)]'
                }`}
              >
                {unhealthyTarget
                  ? 'After · Unhealthy Excluded'
                  : 'After · Pending Fault Selection'}
              </div>
              {unhealthyTarget && healthyEligibleTarget ? (
                <ul className="mt-2 space-y-1 font-sans text-[13px] leading-[1.5] text-[var(--text-primary)]">
                  <li>• Target {unhealthyTarget}: Marked unhealthy &amp; excluded</li>
                  <li>• Target {healthyEligibleTarget}: Healthy &amp; serving traffic</li>
                  <li>
                    • {phase === 'routed'
                      ? `Requests routed (${requestCount}) went solely to Target ${healthyEligibleTarget}.`
                      : `Next request will route solely to Target ${healthyEligibleTarget}.`}
                  </li>
                </ul>
              ) : (
                <p className="mt-2 font-sans text-[13px] leading-[1.5] text-[var(--text-secondary)]">
                  Mark Target A or Target B unhealthy to compare target-group exclusion and routing shift.
                </p>
              )}
            </div>
          </div>
        </div>

        {/* Deterministic Event History Log */}
        <div className="border border-[var(--border-hairline)] bg-[var(--bg-primary)] p-3.5 lg:col-span-5">
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-[11px] uppercase tracking-[0.06em] text-[var(--text-secondary)]">
              Event History Log
            </span>
            <span className="font-mono text-[10.5px] text-[var(--text-secondary)]">
              {events.length} events
            </span>
          </div>
          <ol className="mt-2.5 max-h-[172px] space-y-1.5 overflow-y-auto pr-1">
            {events.map((ev) => (
              <li
                key={ev.seq}
                className="flex items-start gap-2.5 border-b border-[var(--border-hairline)] pb-1.5 last:border-b-0"
              >
                <span className="shrink-0 font-mono text-[11px] font-semibold text-[var(--accent-signal)]">
                  #{String(ev.seq).padStart(2, '0')}
                </span>
                <div className="min-w-0">
                  <div className="font-sans text-[12.5px] font-medium leading-snug text-[var(--text-primary)]">
                    {ev.summary}
                  </div>
                  <div className="font-mono text-[10.5px] leading-snug text-[var(--text-secondary)]">
                    {ev.detail}
                  </div>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </div>
  )
}
