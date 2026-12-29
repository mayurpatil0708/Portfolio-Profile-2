import { useEffect, useMemo, useRef, useState } from 'react'
import {
  Activity,
  AlertOctagon,
  AlertTriangle,
  ArrowUpRight,
  Bell,
  Check,
  CheckCircle2,
  Cpu,
  Download,
  ExternalLink,
  Info,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
  Table2,
  TrendingDown,
  TrendingUp,
} from 'lucide-react'
import type { LabView } from '../../../types/portfolio.ts'
import type {
  MonitoringAlert,
  MonitoringMetricPoint,
  MonitoringScenarioId,
  MonitoringState,
  MonitoringTimeWindow,
} from '../shared/labTypes.ts'
import type { ClusterMetrics, ClusterState } from '../shared/simulationTypes.ts'
import {
  ALERT_THRESHOLDS,
  MONITORING_FORMULAS,
  MONITORING_SCENARIO_META,
  exportMonitoringCsv,
  exportMonitoringJson,
  type MonitoringAction,
} from './monitoringEngine.ts'

export interface MonitoringDashboardProps {
  state: MonitoringState
  dispatch: (a: MonitoringAction) => void
  clusterState: ClusterState
  metrics: ClusterMetrics
  onOpenTool: (view: LabView) => void
  onTriggerClusterScenario?: (scenario: MonitoringScenarioId) => void
  reducedMotion: boolean
}

const SCENARIO_IDS: readonly MonitoringScenarioId[] = [
  'normal',
  'traffic-spike',
  'pod-unavailable',
  'resource-pressure',
  'readiness-failure',
  'capacity-exhausted',
  'deployment-regression',
]

const WINDOW_SAMPLE_LIMITS: Record<MonitoringTimeWindow, number> = {
  '1m': 12,
  '5m': 40,
  '15m': 80,
  session: 120,
}

interface SeriesConfig {
  key: 'cpuPct' | 'memoryPct' | 'rps' | 'latencyMs' | 'errorRatePct' | 'readyReplicas' | 'desiredReplicas'
  label: string
  color: string
  unit: string
  dashed?: boolean
}

function downloadTextFile(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

function getSeverityMeta(severity: MonitoringAlert['severity']) {
  switch (severity) {
    case 'critical':
      return {
        label: 'Critical',
        border: 'border-[var(--lab-failure)]/70',
        bg: 'bg-[var(--lab-failure)]/10',
        text: 'text-[var(--lab-failure)]',
      }
    case 'warning':
      return {
        label: 'Warning',
        border: 'border-[var(--lab-warning)]/70',
        bg: 'bg-[var(--lab-warning)]/10',
        text: 'text-[var(--lab-warning)]',
      }
    default:
      return {
        label: 'Info',
        border: 'border-[var(--lab-k8s-blue)]/60',
        bg: 'bg-[var(--lab-k8s-blue)]/10',
        text: 'text-[var(--lab-k8s-blue)]',
      }
  }
}

function TimeSeriesChartCard({
  title,
  subtitle,
  points,
  series,
  yMaxHint,
  thresholdValue,
  thresholdLabel,
  reducedMotion,
}: {
  title: string
  subtitle: string
  points: MonitoringMetricPoint[]
  series: SeriesConfig[]
  yMaxHint?: number
  thresholdValue?: number
  thresholdLabel?: string
  reducedMotion: boolean
}) {
  const [hiddenKeys, setHiddenKeys] = useState<string[]>([])
  const [hoverIdx, setHoverIdx] = useState<number | null>(null)
  const [tableMode, setTableMode] = useState(false)

  const visibleSeries = useMemo(
    () => series.filter((s) => !hiddenKeys.includes(s.key)),
    [series, hiddenKeys],
  )

  const toggleSeries = (key: string) => {
    setHiddenKeys((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : prev.length < series.length - 1 ? [...prev, key] : prev,
    )
  }

  const width = 560
  const height = 186
  const padL = 42
  const padR = 14
  const padT = 18
  const padB = 26
  const plotW = width - padL - padR
  const plotH = height - padT - padB

  const maxVal = useMemo(() => {
    let m = yMaxHint ?? 10
    if (thresholdValue !== undefined) m = Math.max(m, thresholdValue * 1.15)
    for (const p of points) {
      for (const s of visibleSeries) {
        m = Math.max(m, Number(p[s.key]) * 1.12)
      }
    }
    if (m <= 0) return 10
    return Math.ceil(m)
  }, [points, visibleSeries, yMaxHint, thresholdValue])

  const getX = (idx: number) =>
    points.length <= 1 ? padL + plotW / 2 : padL + (idx / (points.length - 1)) * plotW
  const getY = (val: number) => padT + plotH - Math.min(1, Math.max(0, val / maxVal)) * plotH

  const markers = useMemo(
    () =>
      points
        .map((p, idx) => (p.marker ? { idx, simTime: p.simTime, marker: p.marker } : null))
        .filter((m): m is { idx: number; simTime: number; marker: string } => m !== null),
    [points],
  )

  const summaryText = useMemo(() => {
    if (points.length === 0) return `${title}: collecting simulated samples.`
    const latest = points[points.length - 1]
    const parts = visibleSeries.map((s) => {
      const vals = points.map((p) => Number(p[s.key]))
      const min = Math.min(...vals)
      const max = Math.max(...vals)
      return `${s.label} latest ${latest[s.key]}${s.unit} (range ${min.toFixed(1)}–${max.toFixed(1)}${s.unit})`
    })
    return `${title}. ${parts.join('; ')}.`
  }, [points, visibleSeries, title])

  const hoveredPoint = hoverIdx !== null && points[hoverIdx] ? points[hoverIdx] : null

  return (
    <figure
      aria-label={summaryText}
      className="flex flex-col rounded-xl border border-[var(--lab-border)] bg-[var(--lab-surface)] p-3 sm:p-4"
    >
      <div className="mb-2 flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="font-display text-sm font-semibold text-[var(--lab-text)]">{title}</h3>
          <p className="font-mono text-[10px] text-[var(--lab-text-muted)]">{subtitle}</p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {series.map((s) => {
            const hidden = hiddenKeys.includes(s.key)
            return (
              <button
                key={s.key}
                type="button"
                aria-pressed={!hidden}
                onClick={() => toggleSeries(s.key)}
                className={`inline-flex min-h-[28px] items-center gap-1.5 rounded border px-2 font-mono text-[10px] transition-opacity ${
                  hidden
                    ? 'border-[var(--lab-border)] bg-[var(--lab-raised)] text-[var(--lab-text-muted)] opacity-55 line-through'
                    : 'border-[var(--lab-border)] bg-[var(--lab-canvas)] text-[var(--lab-text)]'
                }`}
              >
                <span
                  className="inline-block h-2 w-2 rounded-full"
                  style={{ backgroundColor: s.color }}
                  aria-hidden="true"
                />
                {s.label}
              </button>
            )
          })}
          <button
            type="button"
            onClick={() => setTableMode((prev) => !prev)}
            aria-label={tableMode ? `Show chart for ${title}` : `Show accessible data table for ${title}`}
            className={`inline-flex min-h-[28px] items-center gap-1 rounded border px-2 font-mono text-[10px] transition-colors ${
              tableMode
                ? 'border-[var(--lab-k8s-blue)] bg-[var(--lab-k8s-blue)]/15 text-[var(--lab-text)]'
                : 'border-[var(--lab-border)] bg-[var(--lab-raised)] text-[var(--lab-text-secondary)] hover:text-[var(--lab-text)]'
            }`}
          >
            <Table2 className="h-3 w-3" aria-hidden="true" />
            {tableMode ? 'Chart' : 'Table'}
          </button>
        </div>
      </div>

      {tableMode ? (
        <div className="max-h-[200px] overflow-auto rounded-lg border border-[var(--lab-border)] bg-[var(--lab-canvas)]">
          <table className="w-full border-collapse font-mono text-[11px] tabular-nums">
            <caption className="sr-only">{title} simulated time series values</caption>
            <thead className="sticky top-0 bg-[var(--lab-raised)] text-[var(--lab-text-muted)]">
              <tr className="border-b border-[var(--lab-border)] text-left">
                <th className="px-2.5 py-1.5 font-medium">t (sim)</th>
                {visibleSeries.map((s) => (
                  <th key={s.key} className="px-2.5 py-1.5 font-medium">
                    {s.label} ({s.unit || 'count'})
                  </th>
                ))}
                <th className="px-2.5 py-1.5 font-medium">Marker</th>
              </tr>
            </thead>
            <tbody>
              {[...points].reverse().map((p) => (
                <tr key={p.simTime} className="border-b border-[var(--lab-border)]/50 text-[var(--lab-text-secondary)]">
                  <td className="px-2.5 py-1 text-[var(--lab-text)]">{p.simTime}s</td>
                  {visibleSeries.map((s) => (
                    <td key={s.key} className="px-2.5 py-1">
                      {p[s.key]}
                    </td>
                  ))}
                  <td className="px-2.5 py-1 text-[var(--lab-v3)]">{p.marker ?? '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="relative">
          <svg
            viewBox={`0 0 ${width} ${height}`}
            className="h-auto w-full overflow-visible"
            role="img"
            aria-label={summaryText}
            onMouseLeave={() => setHoverIdx(null)}
            onMouseMove={(e) => {
              if (points.length === 0) return
              const rect = e.currentTarget.getBoundingClientRect()
              const relX = ((e.clientX - rect.left) / rect.width) * width
              const norm = Math.min(1, Math.max(0, (relX - padL) / plotW))
              const idx = Math.round(norm * (points.length - 1))
              setHoverIdx(idx)
            }}
          >
            {/* Horizontal grid lines */}
            {[0, 0.25, 0.5, 0.75, 1].map((frac) => {
              const y = padT + plotH * (1 - frac)
              const labelVal = Math.round(maxVal * frac)
              return (
                <g key={`grid-${frac}`}>
                  <line
                    x1={padL}
                    y1={y}
                    x2={width - padR}
                    y2={y}
                    stroke="var(--lab-grid)"
                    strokeWidth="1"
                  />
                  <text
                    x={padL - 6}
                    y={y + 3}
                    textAnchor="end"
                    fill="var(--lab-text-muted)"
                    fontSize="9"
                    fontFamily="var(--font-mono)"
                  >
                    {labelVal}
                  </text>
                </g>
              )
            })}

            {/* Threshold line */}
            {thresholdValue !== undefined && thresholdValue <= maxVal && (
              <g>
                <line
                  x1={padL}
                  y1={getY(thresholdValue)}
                  x2={width - padR}
                  y2={getY(thresholdValue)}
                  stroke="var(--lab-warning)"
                  strokeWidth="1"
                  strokeDasharray="4 4"
                />
                {thresholdLabel && (
                  <text
                    x={width - padR}
                    y={Math.max(10, getY(thresholdValue) - 4)}
                    textAnchor="end"
                    fill="var(--lab-warning)"
                    fontSize="9"
                    fontFamily="var(--font-mono)"
                  >
                    {thresholdLabel}
                  </text>
                )}
              </g>
            )}

            {/* Deployment/event markers */}
            {markers.map((m) => {
              const mx = getX(m.idx)
              return (
                <g key={`mk-${m.simTime}-${m.marker}`}>
                  <line
                    x1={mx}
                    y1={padT}
                    x2={mx}
                    y2={padT + plotH}
                    stroke="var(--lab-v3)"
                    strokeWidth="1"
                    strokeDasharray="2 3"
                  />
                  <circle cx={mx} cy={padT} r="3.5" fill="var(--lab-v3)" />
                  <title>{`t=${m.simTime}s: ${m.marker}`}</title>
                </g>
              )
            })}

            {/* Series paths */}
            {points.length > 0 &&
              visibleSeries.map((s) => {
                const pathD = points
                  .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${getX(idx).toFixed(1)} ${getY(Number(p[s.key])).toFixed(1)}`)
                  .join(' ')
                return (
                  <path
                    key={s.key}
                    d={pathD}
                    fill="none"
                    stroke={s.color}
                    strokeWidth="2"
                    strokeLinejoin="round"
                    strokeLinecap="round"
                    strokeDasharray={s.dashed ? '5 4' : undefined}
                    style={{
                      transition: reducedMotion ? 'none' : 'd 180ms ease-out',
                    }}
                  />
                )
              })}

            {/* Hover crosshair & dots */}
            {hoveredPoint && hoverIdx !== null && (
              <g>
                <line
                  x1={getX(hoverIdx)}
                  y1={padT}
                  x2={getX(hoverIdx)}
                  y2={padT + plotH}
                  stroke="var(--lab-text-muted)"
                  strokeWidth="1"
                  strokeOpacity="0.6"
                />
                {visibleSeries.map((s) => (
                  <circle
                    key={`dot-${s.key}`}
                    cx={getX(hoverIdx)}
                    cy={getY(Number(hoveredPoint[s.key]))}
                    r="3.5"
                    fill={s.color}
                    stroke="var(--lab-surface)"
                    strokeWidth="1.5"
                  />
                ))}
              </g>
            )}

            {/* X-axis tick labels */}
            {points.length > 0 && (
              <>
                <text
                  x={padL}
                  y={height - 6}
                  textAnchor="start"
                  fill="var(--lab-text-muted)"
                  fontSize="9"
                  fontFamily="var(--font-mono)"
                >
                  {points[0].simTime}s
                </text>
                <text
                  x={width - padR}
                  y={height - 6}
                  textAnchor="end"
                  fill="var(--lab-text-muted)"
                  fontSize="9"
                  fontFamily="var(--font-mono)"
                >
                  {points[points.length - 1].simTime}s sim
                </text>
              </>
            )}
          </svg>

          {hoveredPoint && (
            <div className="pointer-events-none mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-md border border-[var(--lab-border)] bg-[var(--lab-canvas)] px-2.5 py-1.5 font-mono text-[10px] tabular-nums text-[var(--lab-text-secondary)]">
              <span className="font-semibold text-[var(--lab-text)]">t={hoveredPoint.simTime}s</span>
              {visibleSeries.map((s) => (
                <span key={`tip-${s.key}`} className="inline-flex items-center gap-1">
                  <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: s.color }} />
                  {s.label}: <strong className="text-[var(--lab-text)]">{hoveredPoint[s.key]}{s.unit}</strong>
                </span>
              ))}
              {hoveredPoint.marker && (
                <span className="text-[var(--lab-v3)]">Marker: {hoveredPoint.marker}</span>
              )}
            </div>
          )}
        </div>
      )}

      <figcaption className="sr-only">{summaryText}</figcaption>
    </figure>
  )
}

export function MonitoringDashboard({
  state,
  dispatch,
  clusterState,
  metrics,
  onOpenTool,
  onTriggerClusterScenario,
  reducedMotion,
}: MonitoringDashboardProps) {
  const [focusMode, setFocusMode] = useState(false)
  const simTimeRef = useRef<number>(
    Math.max(
      clusterState.tick,
      state.points.length > 0 ? state.points[state.points.length - 1].simTime : 0,
    ),
  )
  const prevRolloutRef = useRef<string>(`${clusterState.revision}:${clusterState.rolloutStatus}`)
  const clusterRef = useRef(clusterState)
  const metricsRef = useRef(metrics)
  clusterRef.current = clusterState
  metricsRef.current = metrics

  // Seed first sample immediately so dashboard never opens blank
  useEffect(() => {
    if (state.points.length === 0) {
      dispatch({
        type: 'TICK_MONITORING',
        clusterState: clusterRef.current,
        metrics: metricsRef.current,
        simTime: simTimeRef.current,
        marker: 'Session start',
      })
    }
  }, [state.points.length, dispatch])

  // Periodic deterministic telemetry collection
  useEffect(() => {
    if (state.paused) return
    const timer = window.setInterval(() => {
      simTimeRef.current += 1
      const c = clusterRef.current
      const rolloutKey = `${c.revision}:${c.rolloutStatus}`
      let marker: string | undefined
      if (rolloutKey !== prevRolloutRef.current) {
        prevRolloutRef.current = rolloutKey
        if (c.rolloutStatus === 'stalled') {
          marker = `Rollout stalled (${c.targetVersion})`
        } else if (c.rolloutStatus === 'rolling') {
          marker = `Deploy ${c.targetVersion} (rev ${c.revision})`
        } else if (c.rolloutStatus === 'complete') {
          marker = `Rollout complete (${c.activeVersion})`
        }
      }
      dispatch({
        type: 'TICK_MONITORING',
        clusterState: c,
        metrics: metricsRef.current,
        simTime: simTimeRef.current,
        marker,
      })
    }, 1200)
    return () => window.clearInterval(timer)
  }, [state.paused, dispatch])

  const windowLimit = WINDOW_SAMPLE_LIMITS[state.timeWindow]
  const visiblePoints = useMemo(
    () => state.points.slice(-windowLimit),
    [state.points, windowLimit],
  )
  const latest = visiblePoints[visiblePoints.length - 1]
  const baselineIdx = visiblePoints.length >= 6 ? Math.max(0, visiblePoints.length - 6) : -1
  const baseline = baselineIdx >= 0 ? visiblePoints[baselineIdx] : null

  const activeUnack = state.alerts.filter((a) => !a.resolved && !a.acknowledged)
  const activeAck = state.alerts.filter((a) => !a.resolved && a.acknowledged)
  const resolvedAlerts = state.alerts.filter((a) => a.resolved)

  const handleReset = () => {
    simTimeRef.current = clusterState.tick
    prevRolloutRef.current = `${clusterState.revision}:${clusterState.rolloutStatus}`
    dispatch({ type: 'RESET_MONITORING' })
  }

  const formatDelta = (curr: number, prev: number | undefined, unit: string, invertGood = false) => {
    if (prev === undefined || baseline === null) {
      return { text: 'Collecting baseline...', cls: 'text-[var(--lab-text-muted)]', up: null as boolean | null }
    }
    const diff = curr - prev
    const rounded = Math.abs(diff) < 10 && unit !== 'ms' ? diff.toFixed(1) : Math.round(diff).toString()
    if (Math.abs(diff) < 0.05) {
      return { text: `0${unit} vs -5 samples`, cls: 'text-[var(--lab-text-muted)]', up: null as boolean | null }
    }
    const positive = diff > 0
    const bad = invertGood ? positive : !positive
    return {
      text: `${positive ? '+' : ''}${rounded}${unit} vs -5 samples`,
      cls: bad ? 'text-[var(--lab-warning)]' : 'text-[var(--lab-healthy)]',
      up: positive,
    }
  }

  const scenarioMeta = MONITORING_SCENARIO_META[state.scenario]

  const kpiCards = [
    {
      label: 'Ready Replicas',
      value: latest ? `${latest.readyReplicas}/${latest.desiredReplicas}` : `${metrics.ready}/${metrics.desired}`,
      sub: latest && latest.pendingPods > 0 ? `${latest.pendingPods} pending` : `${clusterState.activeVersion} active`,
      delta: formatDelta(latest?.readyReplicas ?? metrics.ready, baseline?.readyReplicas, ''),
      accent: latest && latest.readyReplicas < latest.desiredReplicas ? 'text-[var(--lab-failure)]' : 'text-[var(--lab-healthy)]',
    },
    {
      label: 'CPU',
      value: latest ? `${latest.cpuPct.toFixed(1)}%` : '—',
      sub: `Warn >= ${ALERT_THRESHOLDS.cpuWarningPct}%`,
      delta: formatDelta(latest?.cpuPct ?? 0, baseline?.cpuPct, '%', true),
      accent: latest && latest.cpuPct >= ALERT_THRESHOLDS.cpuWarningPct ? 'text-[var(--lab-warning)]' : 'text-[var(--lab-text)]',
    },
    {
      label: 'Memory',
      value: latest ? `${latest.memoryPct.toFixed(1)}%` : '—',
      sub: `Warn >= ${ALERT_THRESHOLDS.memoryWarningPct}%`,
      delta: formatDelta(latest?.memoryPct ?? 0, baseline?.memoryPct, '%', true),
      accent: latest && latest.memoryPct >= ALERT_THRESHOLDS.memoryWarningPct ? 'text-[var(--lab-warning)]' : 'text-[var(--lab-text)]',
    },
    {
      label: 'Request Rate',
      value: latest ? `${latest.rps.toFixed(0)} rps` : '—',
      sub: 'Simulated ingress',
      delta: formatDelta(latest?.rps ?? 0, baseline?.rps, ' rps', false),
      accent: 'text-[var(--lab-text)]',
    },
    {
      label: 'Error Rate',
      value: latest ? `${latest.errorRatePct.toFixed(2)}%` : '—',
      sub: `Warn >= ${ALERT_THRESHOLDS.errorWarningPct}%`,
      delta: formatDelta(latest?.errorRatePct ?? 0, baseline?.errorRatePct, '%', true),
      accent: latest && latest.errorRatePct >= ALERT_THRESHOLDS.errorWarningPct ? 'text-[var(--lab-failure)]' : 'text-[var(--lab-text)]',
    },
    {
      label: 'Response Latency',
      value: latest ? `${latest.latencyMs} ms` : '—',
      sub: `p95 · Warn >= ${ALERT_THRESHOLDS.latencyWarningMs}ms`,
      delta: formatDelta(latest?.latencyMs ?? 0, baseline?.latencyMs, 'ms', true),
      accent: latest && latest.latencyMs >= ALERT_THRESHOLDS.latencyWarningMs ? 'text-[var(--lab-warning)]' : 'text-[var(--lab-text)]',
    },
  ]

  return (
    <div className="flex flex-col gap-4">
      {/* Top Toolbar */}
      <section
        aria-label="Monitoring controls"
        className="rounded-xl border border-[var(--lab-border)] bg-[var(--lab-surface)] p-3 sm:p-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--lab-border)] pb-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 font-mono text-[12px] font-semibold text-[var(--lab-text)]">
              <Activity className="h-4 w-4 text-[var(--lab-warning)]" aria-hidden="true" />
              mayur-lab / demo
            </span>
            <span className="rounded border border-[var(--lab-border)] bg-[var(--lab-raised)] px-2 py-0.5 font-mono text-[10px] uppercase tracking-[0.05em] text-[var(--lab-text-muted)]">
              Deterministic Simulation
            </span>
            <span className="font-mono text-[11px] tabular-nums text-[var(--lab-text-secondary)]">
              {visiblePoints.length}/{state.points.length} samples shown
              {state.points.length < windowLimit ? ` (shorter than ${state.timeWindow} window)` : ''}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => dispatch({ type: 'TOGGLE_PAUSE' })}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md border border-[var(--lab-border)] bg-[var(--lab-raised)] px-3 font-sans text-[12px] font-medium text-[var(--lab-text)] hover:border-[var(--lab-k8s-blue)]"
            >
              {state.paused ? <Play className="h-3.5 w-3.5" aria-hidden="true" /> : <Pause className="h-3.5 w-3.5" aria-hidden="true" />}
              {state.paused ? 'Resume' : 'Pause'}
            </button>
            <button
              type="button"
              onClick={() => setFocusMode((prev) => !prev)}
              aria-pressed={focusMode}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md border border-[var(--lab-border)] bg-[var(--lab-raised)] px-3 font-sans text-[12px] font-medium text-[var(--lab-text-secondary)] hover:text-[var(--lab-text)]"
            >
              {focusMode ? <Minimize2 className="h-3.5 w-3.5" aria-hidden="true" /> : <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />}
              {focusMode ? 'Exit focus' : 'Focus mode'}
            </button>
            <button
              type="button"
              onClick={() =>
                downloadTextFile(
                  `mayur-lab-metrics-${state.scenario}.json`,
                  exportMonitoringJson(state),
                  'application/json',
                )
              }
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md border border-[var(--lab-border)] bg-[var(--lab-raised)] px-3 font-mono text-[11px] text-[var(--lab-text-secondary)] hover:border-[var(--lab-k8s-blue)] hover:text-[var(--lab-text)]"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              JSON
            </button>
            <button
              type="button"
              onClick={() =>
                downloadTextFile(
                  `mayur-lab-metrics-${state.scenario}.csv`,
                  exportMonitoringCsv(state),
                  'text/csv;charset=utf-8',
                )
              }
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md border border-[var(--lab-border)] bg-[var(--lab-raised)] px-3 font-mono text-[11px] text-[var(--lab-text-secondary)] hover:border-[var(--lab-k8s-blue)] hover:text-[var(--lab-text)]"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              CSV
            </button>
            <button
              type="button"
              onClick={handleReset}
              aria-label="Reset monitoring telemetry"
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md border border-[var(--lab-border)] bg-[var(--lab-raised)] px-3 font-sans text-[12px] font-medium text-[var(--lab-text-secondary)] hover:text-[var(--lab-text)]"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              Reset
            </button>
          </div>
        </div>

        <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-[minmax(0,1fr)_auto]">
          <div className="flex flex-wrap items-center gap-3">
            <label className="flex min-w-[220px] flex-1 flex-col gap-1">
              <span className="font-mono text-[10px] uppercase tracking-[0.06em] text-[var(--lab-text-muted)]">
                Workload Scenario
              </span>
              <select
                value={state.scenario}
                onChange={(e) => {
                  const next = e.target.value as MonitoringScenarioId
                  dispatch({ type: 'SET_SCENARIO', scenario: next })
                }}
                className="min-h-[44px] rounded-md border border-[var(--lab-border)] bg-[var(--lab-canvas)] px-2.5 font-mono text-[12px] text-[var(--lab-text)] focus:border-[var(--lab-k8s-blue)] focus:outline-none"
              >
                {SCENARIO_IDS.map((id) => (
                  <option key={id} value={id}>
                    {MONITORING_SCENARIO_META[id].label}
                  </option>
                ))}
              </select>
            </label>

            {onTriggerClusterScenario && state.scenario !== 'normal' && (
              <button
                type="button"
                onClick={() => onTriggerClusterScenario(state.scenario)}
                className="mt-auto inline-flex min-h-[44px] items-center gap-1.5 rounded-md border border-[var(--lab-warning)] bg-[var(--lab-warning)]/10 px-3 font-sans text-[12px] font-medium text-[var(--lab-warning)] hover:bg-[var(--lab-warning)]/20"
              >
                <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                Trigger in K8s cluster
              </button>
            )}
          </div>

          <div className="flex flex-col gap-1">
            <span className="font-mono text-[10px] uppercase tracking-[0.06em] text-[var(--lab-text-muted)]">
              Time Window (Simulated)
            </span>
            <div role="group" aria-label="Time window" className="inline-flex rounded-md border border-[var(--lab-border)] bg-[var(--lab-canvas)] p-0.5">
              {(['1m', '5m', '15m', 'session'] as const).map((win) => {
                const active = state.timeWindow === win
                return (
                  <button
                    key={win}
                    type="button"
                    aria-pressed={active}
                    onClick={() => dispatch({ type: 'SET_TIME_WINDOW', timeWindow: win })}
                    className={`min-h-[38px] rounded px-3 font-mono text-[11px] font-medium transition-colors ${
                      active
                        ? 'bg-[var(--lab-k8s-blue)]/20 text-[var(--lab-text)]'
                        : 'text-[var(--lab-text-secondary)] hover:text-[var(--lab-text)]'
                    }`}
                  >
                    {win}
                  </button>
                )
              })}
            </div>
          </div>
        </div>

        <p className="mt-2.5 text-[12px] text-[var(--lab-text-secondary)]">
          <strong className="text-[var(--lab-text)]">{scenarioMeta.label}:</strong> {scenarioMeta.description}{' '}
          <span className="text-[var(--lab-text-muted)]">{scenarioMeta.clusterHint}</span>
        </p>
      </section>

      {/* Top KPI Cards */}
      <section aria-label="Key telemetry indicators" className="grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-6">
        {kpiCards.map((kpi) => (
          <div
            key={kpi.label}
            className="rounded-xl border border-[var(--lab-border)] bg-[var(--lab-surface)] p-3"
          >
            <div className="font-mono text-[10px] uppercase tracking-[0.06em] text-[var(--lab-text-muted)]">
              {kpi.label}
            </div>
            <div className={`mt-1 font-display text-2xl font-semibold tabular-nums ${kpi.accent}`}>
              {kpi.value}
            </div>
            <div className="mt-0.5 font-mono text-[10px] text-[var(--lab-text-muted)]">{kpi.sub}</div>
            <div className={`mt-1.5 inline-flex items-center gap-1 font-mono text-[10px] tabular-nums ${kpi.delta.cls}`}>
              {kpi.delta.up === true && <TrendingUp className="h-3 w-3" aria-hidden="true" />}
              {kpi.delta.up === false && <TrendingDown className="h-3 w-3" aria-hidden="true" />}
              {kpi.delta.text}
            </div>
          </div>
        ))}
      </section>

      {/* 5 Responsive SVG Time-Series Charts */}
      <section aria-label="Time-series telemetry charts" className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <TimeSeriesChartCard
          title="CPU & Memory Utilization"
          subtitle="Percentage of simulated container allocation · combined view"
          points={visiblePoints}
          yMaxHint={100}
          thresholdValue={ALERT_THRESHOLDS.cpuWarningPct}
          thresholdLabel={`Warn ${ALERT_THRESHOLDS.cpuWarningPct}%`}
          reducedMotion={reducedMotion}
          series={[
            { key: 'cpuPct', label: 'CPU', color: 'var(--lab-vermilion)', unit: '%' },
            { key: 'memoryPct', label: 'Memory', color: 'var(--lab-k8s-blue)', unit: '%' },
          ]}
        />
        <TimeSeriesChartCard
          title="Request Rate (RPS)"
          subtitle="Incoming simulated requests per second across web-service"
          points={visiblePoints}
          yMaxHint={250}
          reducedMotion={reducedMotion}
          series={[{ key: 'rps', label: 'RPS', color: 'var(--lab-healthy)', unit: ' rps' }]}
        />
        <TimeSeriesChartCard
          title="Response Latency (p95)"
          subtitle="Tail latency climbing sharply above 65% CPU or when pods are pending"
          points={visiblePoints}
          yMaxHint={300}
          thresholdValue={ALERT_THRESHOLDS.latencyWarningMs}
          thresholdLabel={`SLO ${ALERT_THRESHOLDS.latencyWarningMs}ms`}
          reducedMotion={reducedMotion}
          series={[{ key: 'latencyMs', label: 'p95 Latency', color: 'var(--lab-warning)', unit: 'ms' }]}
        />
        <TimeSeriesChartCard
          title="Error Rate (%)"
          subtitle="HTTP 5xx & dropped requests under unavailability, saturation, or regression"
          points={visiblePoints}
          yMaxHint={10}
          thresholdValue={ALERT_THRESHOLDS.errorWarningPct}
          thresholdLabel={`Budget ${ALERT_THRESHOLDS.errorWarningPct}%`}
          reducedMotion={reducedMotion}
          series={[{ key: 'errorRatePct', label: 'Error Rate', color: 'var(--lab-failure)', unit: '%' }]}
        />
        <div className="lg:col-span-2">
          <TimeSeriesChartCard
            title="Pod Availability"
            subtitle="Ready replicas vs. desired replicas (dashed) — violet pins mark deployments"
            points={visiblePoints}
            yMaxHint={6}
            reducedMotion={reducedMotion}
            series={[
              { key: 'readyReplicas', label: 'Ready', color: 'var(--lab-healthy)', unit: '' },
              {
                key: 'desiredReplicas',
                label: 'Desired',
                color: 'var(--lab-k8s-blue)',
                unit: '',
                dashed: true,
              },
            ]}
          />
        </div>
      </section>

      {/* Alert Center */}
      <section
        aria-label="Alert Center"
        className="rounded-xl border border-[var(--lab-border)] bg-[var(--lab-surface)] p-3 sm:p-4"
      >
        <div className="mb-3 flex flex-wrap items-start justify-between gap-2 border-b border-[var(--lab-border)] pb-3">
          <div>
            <h2 className="inline-flex items-center gap-1.5 font-display text-base font-semibold text-[var(--lab-text)]">
              <Bell className="h-4 w-4 text-[var(--lab-warning)]" aria-hidden="true" />
              Alert Center
            </h2>
            <p className="mt-0.5 text-[12px] text-[var(--lab-text-secondary)]">
              <strong>Acknowledge</strong> marks an alert as seen by an operator — it remains firing until the underlying simulated condition recovers.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] tabular-nums">
            <span className="rounded-full border border-[var(--lab-failure)]/60 bg-[var(--lab-failure)]/10 px-2.5 py-0.5 text-[var(--lab-failure)]">
              {activeUnack.length} Firing (unack)
            </span>
            <span className="rounded-full border border-[var(--lab-warning)]/60 bg-[var(--lab-warning)]/10 px-2.5 py-0.5 text-[var(--lab-warning)]">
              {activeAck.length} Ack&apos;d (still firing)
            </span>
            <span className="rounded-full border border-[var(--lab-healthy)]/50 bg-[var(--lab-healthy)]/10 px-2.5 py-0.5 text-[var(--lab-healthy)]">
              {resolvedAlerts.length} Auto-resolved
            </span>
          </div>
        </div>

        {state.alerts.length === 0 ? (
          <div className="flex items-center gap-2 rounded-lg border border-dashed border-[var(--lab-border)] bg-[var(--lab-canvas)] px-3 py-4 font-mono text-[12px] text-[var(--lab-healthy)]">
            <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            All simulated SLO checks are healthy. Trigger a scenario or scale pods down to observe alert firing and recovery.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {state.alerts.map((alert) => {
              const sev = getSeverityMeta(alert.severity)
              return (
                <article
                  key={alert.id}
                  className={`flex flex-col justify-between gap-2.5 rounded-lg border p-3 ${
                    alert.resolved
                      ? 'border-[var(--lab-border)] bg-[var(--lab-canvas)] opacity-80'
                      : `${sev.border} ${sev.bg}`
                  }`}
                >
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <div className="flex flex-wrap items-center gap-1.5 font-mono text-[10px] font-semibold uppercase tracking-[0.05em]">
                        {alert.resolved ? (
                          <span className="inline-flex items-center gap-1 rounded border border-[var(--lab-healthy)]/60 bg-[var(--lab-healthy)]/15 px-1.5 py-0.5 text-[var(--lab-healthy)]">
                            <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                            Auto-resolved
                          </span>
                        ) : (
                          <>
                            <span className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 ${sev.border} ${sev.text}`}>
                              {alert.severity === 'critical' ? (
                                <AlertOctagon className="h-3 w-3" aria-hidden="true" />
                              ) : alert.severity === 'warning' ? (
                                <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                              ) : (
                                <Info className="h-3 w-3" aria-hidden="true" />
                              )}
                              {sev.label} · Firing
                            </span>
                            {alert.acknowledged && (
                              <span className="inline-flex items-center gap-1 rounded border border-[var(--lab-k8s-blue)]/60 bg-[var(--lab-k8s-blue)]/15 px-1.5 py-0.5 text-[var(--lab-k8s-blue)]">
                                <Check className="h-3 w-3" aria-hidden="true" />
                                Acknowledged
                              </span>
                            )}
                          </>
                        )}
                      </div>
                      <span className="font-mono text-[10px] tabular-nums text-[var(--lab-text-muted)]">
                        t={alert.firstSeenTick}s
                        {alert.resolvedAtTick !== undefined ? ` → resolved t=${alert.resolvedAtTick}s` : ''}
                      </span>
                    </div>

                    <div className="font-mono text-[12px] font-semibold text-[var(--lab-text)]">
                      {alert.condition} · <span className="font-normal text-[var(--lab-text-secondary)]">{alert.resource}</span>
                    </div>
                    <div className="font-mono text-[11px] tabular-nums text-[var(--lab-text-secondary)]">
                      Threshold: <strong className="text-[var(--lab-text)]">{alert.thresholdLabel}</strong> · Current:{' '}
                      <strong className={alert.resolved ? 'text-[var(--lab-healthy)]' : sev.text}>
                        {alert.currentValueLabel}
                      </strong>
                    </div>
                    <p className="text-[12px] text-[var(--lab-text-secondary)]">{alert.explanation}</p>
                    <p className="text-[11px] text-[var(--lab-text-muted)]">
                      <strong>Hint:</strong> {alert.investigationHint}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--lab-border)]/70 pt-2">
                    <button
                      type="button"
                      onClick={() => onOpenTool(alert.targetTool)}
                      className="inline-flex min-h-[38px] items-center gap-1 rounded-md border border-[var(--lab-border)] bg-[var(--lab-surface)] px-2.5 font-mono text-[11px] text-[var(--lab-text)] hover:border-[var(--lab-k8s-blue)]"
                    >
                      Open {alert.targetTool}
                      <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
                    </button>

                    {!alert.resolved && (
                      <button
                        type="button"
                        disabled={alert.acknowledged}
                        onClick={() => dispatch({ type: 'ACKNOWLEDGE_ALERT', alertId: alert.id })}
                        className={`inline-flex min-h-[38px] items-center gap-1 rounded-md border px-3 font-sans text-[12px] font-medium transition-colors ${
                          alert.acknowledged
                            ? 'border-[var(--lab-k8s-blue)]/50 bg-[var(--lab-k8s-blue)]/10 text-[var(--lab-k8s-blue)]'
                            : 'border-[var(--lab-border)] bg-[var(--lab-raised)] text-[var(--lab-text)] hover:border-[var(--lab-k8s-blue)]'
                        }`}
                      >
                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                        {alert.acknowledged ? 'Acknowledged (awaiting recovery)' : 'Acknowledge'}
                      </button>
                    )}
                    {alert.resolved && alert.acknowledged && (
                      <span className="font-mono text-[10px] text-[var(--lab-text-muted)]">
                        Acknowledged prior to recovery
                      </span>
                    )}
                  </div>
                </article>
              )
            })}
          </div>
        )}
      </section>

      {/* Transparent Formulas Section (hidden in Focus Mode) */}
      {!focusMode && (
        <section
          aria-label="Simplified educational simulation formulas"
          className="rounded-xl border border-[var(--lab-border)] bg-[var(--lab-surface)] p-3 sm:p-4"
        >
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <h2 className="inline-flex items-center gap-1.5 font-display text-sm font-semibold text-[var(--lab-text)]">
              <Cpu className="h-4 w-4 text-[var(--lab-k8s-blue)]" aria-hidden="true" />
              Educational Simulation Formulas
            </h2>
            <button
              type="button"
              onClick={() => onOpenTool('pipeline')}
              className="inline-flex min-h-[32px] items-center gap-1 font-mono text-[11px] text-[var(--lab-k8s-blue)] hover:underline"
            >
              Inspect Pipeline
              <ExternalLink className="h-3 w-3" aria-hidden="true" />
            </button>
          </div>
          <ul className="space-y-1 font-mono text-[11px] text-[var(--lab-text-secondary)]">
            {MONITORING_FORMULAS.map((formula) => (
              <li key={formula} className="rounded bg-[var(--lab-canvas)] px-2.5 py-1.5">
                {formula}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}

export default MonitoringDashboard
