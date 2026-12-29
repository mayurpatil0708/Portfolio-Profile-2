import { useState } from 'react'
import {
  AlertTriangle,
  FastForward,
  Pause,
  Play,
  RotateCcw,
  ShieldCheck,
  Undo2,
} from 'lucide-react'
import {
  POD_VERSIONS,
  SIM_SPEEDS,
  type ClusterState,
  type PodVersion,
  type SimSpeed,
} from '../shared/simulationTypes.ts'

export interface DeploymentControlsProps {
  state: ClusterState
  onStartRollout: (options: {
    version: PodVersion
    maxSurge: number
    maxUnavailable: number
    failReadiness: boolean
  }) => void
  onPauseRollout: () => void
  onResumeRollout: () => void
  onRollback: () => void
  onRecoverStalled: () => void
  onResetCluster: () => void
  onSetSpeed: (speed: SimSpeed) => void
  onSetPaused: (paused: boolean) => void
  onStepTick: () => void
}

const VERSION_BADGE: Record<PodVersion, { color: string; shape: string }> = {
  v1: { color: 'var(--lab-k8s-blue)', shape: '●' },
  v2: { color: 'var(--lab-vermilion)', shape: '▲' },
  v3: { color: 'var(--lab-v3)', shape: '◆' },
}

export function DeploymentControls({
  state,
  onStartRollout,
  onPauseRollout,
  onResumeRollout,
  onRollback,
  onRecoverStalled,
  onResetCluster,
  onSetSpeed,
  onSetPaused,
  onStepTick,
}: DeploymentControlsProps) {
  const defaultNextVersion: PodVersion = state.activeVersion === 'v1' ? 'v2' : state.activeVersion === 'v2' ? 'v3' : 'v1'
  const [selectedVersion, setSelectedVersion] = useState<PodVersion>(defaultNextVersion)
  const [maxSurge, setMaxSurge] = useState<number>(state.maxSurge)
  const [maxUnavailable, setMaxUnavailable] = useState<number>(state.maxUnavailable)
  const [failReadiness, setFailReadiness] = useState<boolean>(false)

  const strategyInvalid =
    !Number.isInteger(maxSurge) ||
    !Number.isInteger(maxUnavailable) ||
    maxSurge < 0 ||
    maxUnavailable < 0 ||
    (maxSurge === 0 && maxUnavailable === 0)

  const isInFlight =
    state.rolloutStatus === 'rolling' ||
    state.rolloutStatus === 'paused' ||
    state.rolloutStatus === 'stalled'

  const canRollback =
    (isInFlight && state.targetVersion !== state.activeVersion) ||
    state.previousVersion !== null

  const needsRecovery =
    state.rolloutStatus === 'stalled' || state.failNextRolloutReadiness

  const handleStart = () => {
    if (strategyInvalid) return
    onStartRollout({
      version: selectedVersion,
      maxSurge,
      maxUnavailable,
      failReadiness,
    })
  }

  return (
    <section
      aria-label="Deployment rollout and simulation clock controls"
      className="flex flex-col gap-3 border border-[var(--border-hairline)] bg-[var(--lab-surface)] p-3.5"
    >
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-mono text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--lab-text)]">
          Rolling Update
        </h2>
        <span className="font-mono text-[10.5px] text-[var(--lab-text-secondary)]">
          rev {state.revision} · {state.activeVersion}
        </span>
      </div>

      {/* Target version selector */}
      <div className="grid grid-cols-3 gap-1.5" role="group" aria-label="Target version">
        {POD_VERSIONS.map((ver) => {
          const active = selectedVersion === ver
          const badge = VERSION_BADGE[ver]
          const isCurrent = state.activeVersion === ver
          return (
            <button
              key={ver}
              type="button"
              onClick={() => setSelectedVersion(ver)}
              aria-pressed={active}
              className="flex min-h-[44px] flex-col items-center justify-center border font-mono text-[11.5px] font-semibold transition-colors"
              style={{
                backgroundColor: active ? 'var(--lab-interactive)' : 'var(--lab-canvas)',
                borderColor: active ? badge.color : 'var(--border-hairline)',
                borderWidth: active ? '2px' : '1px',
                color: 'var(--lab-text)',
              }}
            >
              <span className="inline-flex items-center gap-1">
                <span aria-hidden="true" style={{ color: badge.color }}>
                  {badge.shape}
                </span>
                <span>{ver}</span>
              </span>
              {isCurrent && (
                <span className="text-[9px] font-normal text-[var(--lab-text-secondary)]">
                  active
                </span>
              )}
            </button>
          )
        })}
      </div>

      {/* Strategy params */}
      <div className="grid grid-cols-2 gap-2">
        <label className="flex flex-col gap-1 font-mono text-[10px] text-[var(--lab-text-secondary)]">
          <span>maxSurge</span>
          <input
            type="number"
            min={0}
            max={6}
            step={1}
            value={maxSurge}
            onChange={(e) => setMaxSurge(Number(e.target.value))}
            className="h-[40px] border border-[var(--border-hairline)] bg-[var(--lab-canvas)] px-2.5 font-mono text-[13px] font-semibold tabular-nums text-[var(--lab-text)]"
          />
        </label>
        <label className="flex flex-col gap-1 font-mono text-[10px] text-[var(--lab-text-secondary)]">
          <span>maxUnavailable</span>
          <input
            type="number"
            min={0}
            max={6}
            step={1}
            value={maxUnavailable}
            onChange={(e) => setMaxUnavailable(Number(e.target.value))}
            className="h-[40px] border border-[var(--border-hairline)] bg-[var(--lab-canvas)] px-2.5 font-mono text-[13px] font-semibold tabular-nums text-[var(--lab-text)]"
          />
        </label>
      </div>

      {strategyInvalid && (
        <p role="alert" className="font-mono text-[10.5px] text-[var(--lab-failure)]">
          maxSurge and maxUnavailable must be ≥ 0 and cannot both be 0.
        </p>
      )}

      {/* Failed rollout readiness toggle */}
      <label className="flex min-h-[44px] cursor-pointer items-center gap-2 border border-[var(--border-hairline)] bg-[var(--lab-canvas)] px-2.5 py-2 font-sans text-[12px] text-[var(--lab-text)]">
        <input
          type="checkbox"
          checked={failReadiness}
          onChange={(e) => setFailReadiness(e.target.checked)}
          className="h-4 w-4 accent-[var(--lab-warning)]"
        />
        <span>Simulate failed rollout readiness</span>
      </label>

      {/* Primary rollout trigger */}
      <button
        type="button"
        onClick={handleStart}
        disabled={strategyInvalid}
        className="inline-flex min-h-[44px] items-center justify-center gap-1.5 bg-[var(--lab-vermilion)] px-3 font-mono text-[11.5px] font-semibold text-[var(--accent-on-signal)] transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-45"
      >
        <FastForward className="h-3.5 w-3.5" aria-hidden="true" />
        <span>Start rollout to {selectedVersion}</span>
      </button>

      {/* Rollout lifecycle controls */}
      <div className="grid grid-cols-2 gap-2">
        {state.rolloutStatus === 'paused' ? (
          <button
            type="button"
            onClick={onResumeRollout}
            className="inline-flex min-h-[44px] items-center justify-center gap-1 border border-[var(--lab-healthy)] bg-[var(--lab-raised)] px-2 font-mono text-[11px] font-medium text-[var(--lab-healthy)]"
          >
            <Play className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Resume</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={onPauseRollout}
            disabled={state.rolloutStatus !== 'rolling'}
            className="inline-flex min-h-[44px] items-center justify-center gap-1 border border-[var(--border-hairline)] bg-[var(--lab-raised)] px-2 font-mono text-[11px] text-[var(--lab-text)] hover:border-[var(--lab-warning)] disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Pause className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Pause</span>
          </button>
        )}

        <button
          type="button"
          onClick={onRollback}
          disabled={!canRollback}
          className="inline-flex min-h-[44px] items-center justify-center gap-1 border border-[var(--border-hairline)] bg-[var(--lab-raised)] px-2 font-mono text-[11px] text-[var(--lab-text)] hover:border-[var(--lab-vermilion)] disabled:cursor-not-allowed disabled:opacity-40"
        >
          <Undo2 className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Rollback</span>
        </button>
      </div>

      {needsRecovery && (
        <button
          type="button"
          onClick={onRecoverStalled}
          className="inline-flex min-h-[44px] items-center justify-center gap-1.5 border-2 border-[var(--lab-healthy)] bg-[var(--lab-raised)] px-3 font-mono text-[11.5px] font-semibold text-[var(--lab-healthy)] transition-colors hover:bg-[var(--lab-interactive)]"
        >
          <ShieldCheck className="h-4 w-4" aria-hidden="true" />
          <span>Recover readiness &amp; continue</span>
        </button>
      )}

      {state.rolloutStatus === 'stalled' && (
        <div
          role="alert"
          className="flex items-start gap-2 border-l-2 border-[var(--lab-failure)] bg-[var(--lab-raised)] px-2.5 py-2 font-sans text-[11.5px] leading-snug text-[var(--lab-text)]"
        >
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--lab-failure)]" aria-hidden="true" />
          <span>
            Rollout stalled on failed readiness. Existing <strong>{state.activeVersion}</strong> pods continue serving traffic.
          </span>
        </div>
      )}

      {/* Simulation Clock */}
      <div className="border-t border-[var(--border-hairline)] pt-3">
        <div className="mb-2 flex items-center justify-between gap-2 font-mono text-[10.5px] text-[var(--lab-text-secondary)]">
          <span className="uppercase tracking-[0.05em]">Sim Clock</span>
          <span className="tabular-nums">Tick #{state.tick}</span>
        </div>

        <div className="grid grid-cols-3 gap-1.5" role="group" aria-label="Simulation speed">
          {SIM_SPEEDS.map((spd) => (
            <button
              key={spd}
              type="button"
              onClick={() => onSetSpeed(spd)}
              aria-pressed={state.speed === spd}
              className="min-h-[38px] border font-mono text-[11px] font-semibold transition-colors"
              style={{
                backgroundColor: state.speed === spd ? 'var(--lab-interactive)' : 'var(--lab-canvas)',
                borderColor: state.speed === spd ? 'var(--lab-k8s-blue)' : 'var(--border-hairline)',
                color: 'var(--lab-text)',
              }}
            >
              {spd}×
            </button>
          ))}
        </div>

        <div className="mt-2 grid grid-cols-3 gap-1.5">
          <button
            type="button"
            onClick={() => onSetPaused(!state.paused)}
            aria-pressed={state.paused}
            className="inline-flex min-h-[44px] items-center justify-center gap-1 border border-[var(--border-hairline)] bg-[var(--lab-raised)] px-2 font-mono text-[10.5px] text-[var(--lab-text)] hover:border-[var(--lab-k8s-blue)]"
          >
            {state.paused ? (
              <>
                <Play className="h-3 w-3" aria-hidden="true" />
                <span>Play</span>
              </>
            ) : (
              <>
                <Pause className="h-3 w-3" aria-hidden="true" />
                <span>Pause</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onStepTick}
            className="min-h-[44px] border border-[var(--border-hairline)] bg-[var(--lab-raised)] px-2 font-mono text-[10.5px] text-[var(--lab-text)] hover:border-[var(--lab-k8s-blue)]"
          >
            Step +1
          </button>

          <button
            type="button"
            onClick={onResetCluster}
            className="inline-flex min-h-[44px] items-center justify-center gap-1 border border-[var(--border-hairline)] bg-[var(--lab-raised)] px-2 font-mono text-[10.5px] text-[var(--lab-text-secondary)] hover:border-[var(--lab-failure)] hover:text-[var(--lab-failure)]"
          >
            <RotateCcw className="h-3 w-3" aria-hidden="true" />
            <span>Reset</span>
          </button>
        </div>
      </div>

      {/* Compact rollout history */}
      {state.rolloutHistory.length > 0 && (
        <div className="border-t border-[var(--border-hairline)] pt-2.5">
          <div className="mb-1.5 font-mono text-[10px] uppercase tracking-[0.05em] text-[var(--lab-text-secondary)]">
            Rollout History
          </div>
          <ol className="max-h-[96px] space-y-1 overflow-y-auto font-mono text-[10px]">
            {[...state.rolloutHistory].reverse().map((entry) => (
              <li
                key={entry.revision}
                className="flex items-start justify-between gap-2 text-[var(--lab-text-secondary)]"
              >
                <span className="truncate">
                  <strong className="text-[var(--lab-text)]">r{entry.revision}</strong> ({entry.version}) · {entry.note}
                </span>
                <span className="shrink-0 tabular-nums">t{entry.atTick}</span>
              </li>
            ))}
          </ol>
        </div>
      )}
    </section>
  )
}
