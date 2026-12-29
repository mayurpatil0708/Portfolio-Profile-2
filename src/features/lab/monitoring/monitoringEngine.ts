import type {
  AlertSeverity,
  MonitoringAlert,
  MonitoringMetricPoint,
  MonitoringScenarioId,
  MonitoringState,
  MonitoringTimeWindow,
} from '../shared/labTypes.ts'
import type { ClusterMetrics, ClusterState } from '../shared/simulationTypes.ts'

export const MAX_MONITORING_POINTS = 120
export const MAX_ALERT_HISTORY = 30

export const ALERT_THRESHOLDS = {
  cpuWarningPct: 80,
  cpuCriticalPct: 92,
  memoryWarningPct: 80,
  memoryCriticalPct: 90,
  errorWarningPct: 2,
  errorCriticalPct: 5,
  latencyWarningMs: 250,
  latencyCriticalMs: 500,
} as const

export interface MonitoringScenarioMeta {
  id: MonitoringScenarioId
  label: string
  shortLabel: string
  description: string
  clusterHint: string
  recommendedTool: 'kubernetes' | 'terminal' | 'pipeline'
}

export const MONITORING_SCENARIO_META: Record<MonitoringScenarioId, MonitoringScenarioMeta> = {
  normal: {
    id: 'normal',
    label: 'Normal Workload',
    shortLabel: 'Normal',
    description: 'Steady baseline traffic (~180 RPS) across ready web-app replicas with deterministic micro-variation.',
    clusterHint: 'Scale replicas or trigger rollouts in Kubernetes to watch telemetry react live.',
    recommendedTool: 'kubernetes',
  },
  'traffic-spike': {
    id: 'traffic-spike',
    label: 'Traffic Spike (~3x RPS)',
    shortLabel: 'Traffic Spike',
    description: 'Sudden burst to ~560 RPS. Per-pod CPU and p95 latency climb until replicas scale out.',
    clusterHint: 'Scale web-app to 6–8 replicas in Kubernetes Playground to lower per-pod CPU and resolve alerts.',
    recommendedTool: 'kubernetes',
  },
  'pod-unavailable': {
    id: 'pod-unavailable',
    label: 'Pod Unavailable',
    shortLabel: 'Pod Down',
    description: 'Models sudden replica loss concentrating traffic onto remaining pods with higher error rates.',
    clusterHint: 'Inspect pod statuses in Terminal (`kubectl get pods`) or trigger deletion recovery in Kubernetes.',
    recommendedTool: 'terminal',
  },
  'resource-pressure': {
    id: 'resource-pressure',
    label: 'Resource Pressure',
    shortLabel: 'Memory/CPU',
    description: 'Elevated memory footprint and compute overhead pushing pods past 80% utilization thresholds.',
    clusterHint: 'Scale replicas or reduce workload pressure to recover CPU and memory headroom.',
    recommendedTool: 'kubernetes',
  },
  'readiness-failure': {
    id: 'readiness-failure',
    label: 'Readiness Failure',
    shortLabel: 'Readiness Fail',
    description: 'Simulates failing readiness probes removing pods from Service endpoints and elevating errors.',
    clusterHint: 'Inspect readiness state in Kubernetes or fix the probe path in CI/CD Pipeline.',
    recommendedTool: 'pipeline',
  },
  'capacity-exhausted': {
    id: 'capacity-exhausted',
    label: 'Capacity Exhausted',
    shortLabel: 'No Capacity',
    description: 'Models node scheduling exhaustion where Pending pods wait behind saturated cluster slots.',
    clusterHint: 'Increase worker node capacity or lower desired replicas in Kubernetes Playground.',
    recommendedTool: 'kubernetes',
  },
  'deployment-regression': {
    id: 'deployment-regression',
    label: 'Deployment Regression',
    shortLabel: 'Regression',
    description: 'Illustrates a bad release rollout causing elevated HTTP 5xx error rate and tail latency.',
    clusterHint: 'Rollback web-app to the previous healthy revision in Kubernetes or CI/CD Pipeline.',
    recommendedTool: 'pipeline',
  },
}

/**
 * Transparent simplified educational formulas (zero randomness):
 * - incomingRps = scenarioBaseRps + small deterministic sin/cos wave
 * - rpsPerPod = incomingRps / max(readyReplicas, 0.25)
 * - cpuPct = 10 + rpsPerPod * 0.46 + scenarioCpuOffset + pendingPenalty (clamped 0..99)
 * - memoryPct = 38 + rpsPerPod * 0.14 + scenarioMemOffset + wave (clamped 0..99)
 * - latencyMs = 42 + rpsPerPod * 0.35 + saturationPenalty(cpu > 65) + scenarioLatOffset + pendingPenalty
 * - errorRatePct = 0.15 + unavailabilityPenalty + stalledPenalty + pendingPenalty + cpuOver85Penalty + scenarioErrOffset
 */
export const MONITORING_FORMULAS = [
  'CPU % = clamp(10 + (RPS / readyPods) × 0.46 + scenarioOffset + pendingPenalty, 0, 99)',
  'Memory % = clamp(38 + (RPS / readyPods) × 0.14 + scenarioOffset + wave, 0, 99)',
  'Latency p95 (ms) = 42 + (RPS / readyPods) × 0.35 + max(0, CPU - 65)^1.35 × 2.2 + penalties',
  'Error Rate % = 0.15 + unavailableShare × 35 + pending × 4.2 + stalledBonus + scenarioOffset (100% if 0 ready)',
  'Variation uses deterministic Math.sin/Math.cos(simTime) — zero random jitter.',
] as const

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

function round1(value: number): number {
  return Math.round(value * 10) / 10
}

function round2(value: number): number {
  return Math.round(value * 100) / 100
}

export function createInitialMonitoringState(): MonitoringState {
  return {
    scenario: 'normal',
    timeWindow: '5m',
    paused: false,
    points: [],
    alerts: [],
  }
}

export function computeMetricPoint(
  clusterState: ClusterState,
  metrics: ClusterMetrics,
  scenario: MonitoringScenarioId,
  simTime: number,
  marker?: string,
): MonitoringMetricPoint {
  const readyReplicas = Math.max(0, metrics.ready)
  const desiredReplicas = Math.max(0, metrics.desired)
  const pendingPods = Math.max(0, metrics.pending)
  const unavailablePods = Math.max(0, metrics.unavailable)
  const isStalled = clusterState.rolloutStatus === 'stalled'

  const wave1 = Math.sin(simTime * 0.45)
  const wave2 = Math.cos(simTime * 0.27)

  let baseRps = 180 + wave1 * 12 + wave2 * 6
  let scenarioCpuOffset = 0
  let scenarioMemOffset = 0
  let scenarioErrOffset = 0
  let scenarioLatOffset = 0

  switch (scenario) {
    case 'normal':
      break
    case 'traffic-spike':
      baseRps = 560 + Math.sin(simTime * 0.52) * 24
      break
    case 'pod-unavailable':
      baseRps = 192 + wave1 * 10
      scenarioCpuOffset = 14
      scenarioErrOffset = 2.8
      scenarioLatOffset = 85
      break
    case 'resource-pressure':
      baseRps = 250 + wave1 * 14
      scenarioCpuOffset = 32
      scenarioMemOffset = 40
      scenarioLatOffset = 95
      break
    case 'readiness-failure':
      baseRps = 186 + wave1 * 9
      scenarioErrOffset = 5.4
      scenarioLatOffset = 125
      break
    case 'capacity-exhausted':
      baseRps = 220 + wave1 * 10
      scenarioCpuOffset = 18
      scenarioMemOffset = 18
      scenarioErrOffset = 3.2
      scenarioLatOffset = 140
      break
    case 'deployment-regression':
      baseRps = 210 + wave1 * 11
      scenarioCpuOffset = 12
      scenarioMemOffset = 14
      scenarioErrOffset = 9.4
      scenarioLatOffset = 240
      break
  }

  const incomingRps = Math.max(0, baseRps)

  // Completely scaled to zero or zero ready pods
  if (desiredReplicas === 0) {
    return {
      simTime,
      cpuPct: 0,
      memoryPct: 0,
      rps: 0,
      errorRatePct: 0,
      latencyMs: 0,
      readyReplicas: 0,
      desiredReplicas: 0,
      pendingPods,
      marker,
    }
  }

  if (readyReplicas === 0) {
    return {
      simTime,
      cpuPct: 0,
      memoryPct: 0,
      rps: 0,
      errorRatePct: 100,
      latencyMs: 0,
      readyReplicas: 0,
      desiredReplicas,
      pendingPods,
      marker,
    }
  }

  const rpsPerPod = incomingRps / readyReplicas
  const cpuPct = round1(
    clamp(
      10 + rpsPerPod * 0.46 + scenarioCpuOffset + pendingPods * 4.5 + wave1 * 1.4,
      2,
      99,
    ),
  )
  const memoryPct = round1(
    clamp(
      38 + rpsPerPod * 0.14 + scenarioMemOffset + pendingPods * 3.0 + wave2 * 1.6,
      10,
      99,
    ),
  )

  const cpuSaturationPenalty =
    cpuPct > 65 ? Math.pow(cpuPct - 65, 1.35) * 2.2 : 0
  const stalledPenaltyLat = isStalled ? 110 : 0
  const latencyMs = Math.round(
    clamp(
      42 +
        rpsPerPod * 0.35 +
        cpuSaturationPenalty +
        pendingPods * 45 +
        unavailablePods * 28 +
        stalledPenaltyLat +
        scenarioLatOffset +
        wave1 * 3,
      18,
      2400,
    ),
  )

  const unavailableShare =
    desiredReplicas > 0 ? Math.max(0, desiredReplicas - readyReplicas) / desiredReplicas : 0
  const cpuOver85Penalty = cpuPct > 85 ? (cpuPct - 85) * 0.55 : 0
  const stalledPenaltyErr = isStalled ? 4.5 : 0

  const errorRatePct = round2(
    clamp(
      0.15 +
        Math.abs(Math.sin(simTime * 0.25)) * 0.1 +
        unavailableShare * 35 +
        pendingPods * 4.2 +
        stalledPenaltyErr +
        cpuOver85Penalty +
        scenarioErrOffset,
      0,
      100,
    ),
  )

  return {
    simTime,
    cpuPct,
    memoryPct,
    rps: round1(incomingRps),
    errorRatePct,
    latencyMs,
    readyReplicas,
    desiredReplicas,
    pendingPods,
    marker,
  }
}

interface AlertCandidate {
  condition: MonitoringAlert['condition']
  active: boolean
  severity: AlertSeverity
  resource: string
  thresholdLabel: string
  currentValueLabel: string
  explanation: string
  investigationHint: string
  targetTool: MonitoringAlert['targetTool']
}

function buildAlertCandidates(
  point: MonitoringMetricPoint,
  clusterState: ClusterState,
): AlertCandidate[] {
  const cpuCrit = point.cpuPct >= ALERT_THRESHOLDS.cpuCriticalPct
  const memCrit = point.memoryPct >= ALERT_THRESHOLDS.memoryCriticalPct
  const errCrit = point.errorRatePct >= ALERT_THRESHOLDS.errorCriticalPct
  const latCrit = point.latencyMs >= ALERT_THRESHOLDS.latencyCriticalMs
  const allUnavailable = point.desiredReplicas > 0 && point.readyReplicas === 0
  const anyUnavailable = point.desiredReplicas > 0 && point.readyReplicas < point.desiredReplicas
  const isStalled = clusterState.rolloutStatus === 'stalled'
  const hasPending = point.pendingPods > 0

  return [
    {
      condition: 'high-cpu',
      active: point.cpuPct >= ALERT_THRESHOLDS.cpuWarningPct,
      severity: cpuCrit ? 'critical' : 'warning',
      resource: `deployment/${clusterState.deploymentName}`,
      thresholdLabel: cpuCrit
        ? `>= ${ALERT_THRESHOLDS.cpuCriticalPct}%`
        : `>= ${ALERT_THRESHOLDS.cpuWarningPct}%`,
      currentValueLabel: `${point.cpuPct.toFixed(1)}%`,
      explanation:
        'Per-pod CPU utilization exceeded safe headroom. High CPU causes request queueing and tail latency spikes.',
      investigationHint:
        'Scale web-app replicas up in Kubernetes Playground or inspect load via `kubectl top pods`.',
      targetTool: 'kubernetes',
    },
    {
      condition: 'high-memory',
      active: point.memoryPct >= ALERT_THRESHOLDS.memoryWarningPct,
      severity: memCrit ? 'critical' : 'warning',
      resource: `deployment/${clusterState.deploymentName}`,
      thresholdLabel: memCrit
        ? `>= ${ALERT_THRESHOLDS.memoryCriticalPct}%`
        : `>= ${ALERT_THRESHOLDS.memoryWarningPct}%`,
      currentValueLabel: `${point.memoryPct.toFixed(1)}%`,
      explanation:
        'Memory usage is approaching simulated container limits, risking OOM eviction if pressure continues.',
      investigationHint:
        'Add replicas to spread memory load or switch Monitoring scenario back to Normal to verify recovery.',
      targetTool: 'kubernetes',
    },
    {
      condition: 'unavailable-replicas',
      active: anyUnavailable,
      severity: allUnavailable ? 'critical' : 'warning',
      resource: `deployment/${clusterState.deploymentName}`,
      thresholdLabel: `ready == desired (${point.desiredReplicas})`,
      currentValueLabel: `${point.readyReplicas}/${point.desiredReplicas} ready`,
      explanation: allUnavailable
        ? 'Zero pods are Ready to receive Service traffic, causing 100% outage for web-service.'
        : 'Fewer pods are Ready than desired, forcing remaining healthy pods to absorb extra traffic.',
      investigationHint:
        'Run `kubectl get pods` in Terminal or inspect pod readiness/phase inside Kubernetes Playground.',
      targetTool: 'kubernetes',
    },
    {
      condition: 'deployment-stalled',
      active: isStalled,
      severity: 'critical',
      resource: `deployment/${clusterState.deploymentName}`,
      thresholdLabel: 'rolloutStatus != stalled',
      currentValueLabel: clusterState.rolloutStatus,
      explanation:
        'Rolling update paused automatically because new pods failed readiness probes; healthy old pods remain online.',
      investigationHint:
        'Recover the stalled rollout or roll back to the previous healthy revision in Kubernetes Playground.',
      targetTool: 'kubernetes',
    },
    {
      condition: 'elevated-error-rate',
      active: point.errorRatePct >= ALERT_THRESHOLDS.errorWarningPct,
      severity: errCrit ? 'critical' : 'warning',
      resource: `service/${clusterState.serviceName}`,
      thresholdLabel: errCrit
        ? `>= ${ALERT_THRESHOLDS.errorCriticalPct}%`
        : `>= ${ALERT_THRESHOLDS.errorWarningPct}%`,
      currentValueLabel: `${point.errorRatePct.toFixed(2)}%`,
      explanation:
        'HTTP 5xx/dropped request rate crossed the error budget threshold due to unready pods, saturation, or regression.',
      investigationHint:
        'Check `kubectl logs` in Terminal and confirm whether a recent deployment introduced a regression.',
      targetTool: 'terminal',
    },
    {
      condition: 'excessive-latency',
      active: point.latencyMs >= ALERT_THRESHOLDS.latencyWarningMs,
      severity: latCrit ? 'critical' : 'warning',
      resource: `service/${clusterState.serviceName}`,
      thresholdLabel: latCrit
        ? `>= ${ALERT_THRESHOLDS.latencyCriticalMs}ms`
        : `>= ${ALERT_THRESHOLDS.latencyWarningMs}ms`,
      currentValueLabel: `${point.latencyMs}ms`,
      explanation:
        'Simulated p95 response latency climbed past the SLO target under CPU saturation, pending backlog, or regression.',
      investigationHint:
        'Compare CPU, RPS, and deployment markers on the charts below, then scale or roll back in Kubernetes.',
      targetTool: 'kubernetes',
    },
    {
      condition: 'insufficient-capacity',
      active: hasPending,
      severity: point.pendingPods >= 2 ? 'critical' : 'warning',
      resource: `cluster/${clusterState.clusterName}`,
      thresholdLabel: 'pendingPods == 0',
      currentValueLabel: `${point.pendingPods} pending`,
      explanation:
        'Scheduler could not place all desired pods onto worker nodes due to insufficient capacity.',
      investigationHint:
        'Raise worker node capacity or reduce desired replicas in Kubernetes Playground.',
      targetTool: 'kubernetes',
    },
  ]
}

export function evaluateAlerts(
  point: MonitoringMetricPoint,
  clusterState: ClusterState,
  prevAlerts: MonitoringAlert[],
): MonitoringAlert[] {
  const candidates = buildAlertCandidates(point, clusterState)
  const candidateByCondition = new Map<MonitoringAlert['condition'], AlertCandidate>()
  for (const c of candidates) {
    candidateByCondition.set(c.condition, c)
  }

  const activeConditionHandled = new Set<MonitoringAlert['condition']>()
  const updated: MonitoringAlert[] = prevAlerts.map((alert) => {
    const candidate = candidateByCondition.get(alert.condition)
    if (!candidate) return alert

    if (alert.resolved) {
      return alert
    }

    if (candidate.active) {
      activeConditionHandled.add(alert.condition)
      return {
        ...alert,
        severity: candidate.severity,
        resource: candidate.resource,
        thresholdLabel: candidate.thresholdLabel,
        currentValueLabel: candidate.currentValueLabel,
        explanation: candidate.explanation,
        investigationHint: candidate.investigationHint,
        targetTool: candidate.targetTool,
        // Keep acknowledged flag intact; do NOT auto-resolve while condition persists
        resolved: false,
        resolvedAtTick: undefined,
      }
    }

    // Condition recovered -> auto-resolve while preserving acknowledged status
    return {
      ...alert,
      resolved: true,
      resolvedAtTick: point.simTime,
    }
  })

  for (const candidate of candidates) {
    if (candidate.active && !activeConditionHandled.has(candidate.condition)) {
      updated.push({
        id: `alert-${candidate.condition}-${point.simTime}`,
        condition: candidate.condition,
        severity: candidate.severity,
        resource: candidate.resource,
        thresholdLabel: candidate.thresholdLabel,
        currentValueLabel: candidate.currentValueLabel,
        firstSeenTick: point.simTime,
        explanation: candidate.explanation,
        investigationHint: candidate.investigationHint,
        targetTool: candidate.targetTool,
        acknowledged: false,
        resolved: false,
      })
    }
  }

  // Always retain all unresolved alerts; bound resolved history to keep list compact
  const unresolved = updated.filter((a) => !a.resolved)
  const resolved = updated.filter((a) => a.resolved).slice(-Math.max(0, MAX_ALERT_HISTORY - unresolved.length))
  return [...resolved, ...unresolved].sort((a, b) => {
    if (a.resolved !== b.resolved) return a.resolved ? 1 : -1
    return b.firstSeenTick - a.firstSeenTick
  })
}

export type MonitoringAction =
  | { type: 'SET_SCENARIO'; scenario: MonitoringScenarioId }
  | { type: 'SET_TIME_WINDOW'; timeWindow: MonitoringTimeWindow }
  | { type: 'SET_PAUSED'; paused: boolean }
  | { type: 'TOGGLE_PAUSE' }
  | { type: 'RECORD_POINT'; point: MonitoringMetricPoint; clusterState: ClusterState }
  | {
      type: 'TICK_MONITORING'
      clusterState: ClusterState
      metrics: ClusterMetrics
      simTime: number
      marker?: string
    }
  | { type: 'ACKNOWLEDGE_ALERT'; alertId: string }
  | { type: 'RESET_MONITORING' }
  | { type: 'HYDRATE_MONITORING'; state: MonitoringState }

export function monitoringReducer(state: MonitoringState, action: MonitoringAction): MonitoringState {
  switch (action.type) {
    case 'SET_SCENARIO':
      return { ...state, scenario: action.scenario }

    case 'SET_TIME_WINDOW':
      return { ...state, timeWindow: action.timeWindow }

    case 'SET_PAUSED':
      return { ...state, paused: action.paused }

    case 'TOGGLE_PAUSE':
      return { ...state, paused: !state.paused }

    case 'RECORD_POINT': {
      const points = [...state.points, action.point].slice(-MAX_MONITORING_POINTS)
      const alerts = evaluateAlerts(action.point, action.clusterState, state.alerts)
      return { ...state, points, alerts }
    }

    case 'TICK_MONITORING': {
      if (state.paused) return state
      const point = computeMetricPoint(
        action.clusterState,
        action.metrics,
        state.scenario,
        action.simTime,
        action.marker,
      )
      const points = [...state.points, point].slice(-MAX_MONITORING_POINTS)
      const alerts = evaluateAlerts(point, action.clusterState, state.alerts)
      return { ...state, points, alerts }
    }

    case 'ACKNOWLEDGE_ALERT': {
      return {
        ...state,
        alerts: state.alerts.map((alert) =>
          alert.id === action.alertId
            ? {
                ...alert,
                // CRITICAL: acknowledging MUST NOT mark resolved=true
                acknowledged: true,
              }
            : alert,
        ),
      }
    }

    case 'RESET_MONITORING':
      return createInitialMonitoringState()

    case 'HYDRATE_MONITORING': {
      if (!action.state) return state
      return {
        ...action.state,
        points: Array.isArray(action.state.points)
          ? action.state.points.slice(-MAX_MONITORING_POINTS)
          : [],
        alerts: Array.isArray(action.state.alerts) ? action.state.alerts : [],
      }
    }

    default:
      return state
  }
}

export function exportMonitoringJson(state: MonitoringState): string {
  return JSON.stringify(
    {
      simulated: true,
      environment: 'mayur-lab / demo',
      scenario: state.scenario,
      timeWindow: state.timeWindow,
      sampleCount: state.points.length,
      formulas: MONITORING_FORMULAS,
      thresholds: ALERT_THRESHOLDS,
      points: state.points,
      alerts: state.alerts,
    },
    null,
    2,
  )
}

function escapeCsvCell(value: string | number | undefined): string {
  if (value === undefined) return ''
  const str = String(value)
  if (/[",\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`
  }
  return str
}

export function exportMonitoringCsv(state: MonitoringState): string {
  const header = [
    'simTime',
    'cpuPct',
    'memoryPct',
    'rps',
    'errorRatePct',
    'latencyMs',
    'readyReplicas',
    'desiredReplicas',
    'pendingPods',
    'marker',
  ].join(',')

  const rows = state.points.map((p) =>
    [
      p.simTime,
      p.cpuPct,
      p.memoryPct,
      p.rps,
      p.errorRatePct,
      p.latencyMs,
      p.readyReplicas,
      p.desiredReplicas,
      p.pendingPods,
      p.marker,
    ]
      .map(escapeCsvCell)
      .join(','),
  )

  return [header, ...rows].join('\n')
}
