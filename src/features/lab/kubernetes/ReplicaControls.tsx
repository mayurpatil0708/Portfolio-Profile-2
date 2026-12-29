import { useEffect, useState } from 'react'
import { Minus, Plus, RotateCcw, Server } from 'lucide-react'
import {
  DEFAULT_REPLICAS,
  MAX_NODE_CAPACITY,
  MAX_REPLICAS,
  MIN_NODE_CAPACITY,
  MIN_REPLICAS,
  type ClusterMetrics,
  type ClusterState,
} from '../shared/simulationTypes.ts'

export interface ReplicaControlsProps {
  state: ClusterState
  metrics: ClusterMetrics
  onSetReplicas: (replicas: number) => void
  onStepReplicas?: (delta: number) => void
  onAdjustNodeCapacity: (nodeId: string, capacity: number) => void
}

export function ReplicaControls({
  state,
  metrics,
  onSetReplicas,
  onStepReplicas,
  onAdjustNodeCapacity,
}: ReplicaControlsProps) {
  const [inputValue, setInputValue] = useState(String(state.desiredReplicas))
  const [validationError, setValidationError] = useState<string | null>(null)

  useEffect(() => {
    setInputValue(String(state.desiredReplicas))
    setValidationError(null)
  }, [state.desiredReplicas])

  const isRolloutBlocking =
    state.rolloutStatus === 'rolling' ||
    state.rolloutStatus === 'paused' ||
    state.rolloutStatus === 'stalled'

  const commitReplicas = (raw: number) => {
    if (!Number.isInteger(raw) || raw < MIN_REPLICAS || raw > MAX_REPLICAS) {
      setValidationError(`Enter a whole number from ${MIN_REPLICAS} to ${MAX_REPLICAS}.`)
      return
    }
    setValidationError(null)
    onSetReplicas(raw)
  }

  return (
    <section
      aria-label="Replica scaling and node capacity controls"
      className="flex flex-col gap-3 border border-[var(--border-hairline)] bg-[var(--lab-surface)] p-3.5"
    >
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-mono text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--lab-text)]">
          Replica Scaling
        </h2>
        <span className="font-mono text-[10.5px] tabular-nums text-[var(--lab-text-secondary)]">
          {metrics.ready}/{state.desiredReplicas} ready
        </span>
      </div>

      {isRolloutBlocking && (
        <p
          role="status"
          className="border-l-2 border-[var(--lab-warning)] bg-[var(--lab-raised)] px-2.5 py-2 font-sans text-[12px] leading-snug text-[var(--lab-text)]"
        >
          Scaling is disabled while rollout is <strong>{state.rolloutStatus}</strong>. Resume/complete, roll back, or reset the deployment to change replicas.
        </p>
      )}

      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => {
            setValidationError(null)
            if (onStepReplicas) {
              onStepReplicas(-1)
            } else {
              commitReplicas(Math.max(MIN_REPLICAS, state.desiredReplicas - 1))
            }
          }}
          disabled={isRolloutBlocking || state.desiredReplicas <= MIN_REPLICAS}
          aria-label="Decrease desired replicas"
          className="inline-flex h-[44px] w-[44px] shrink-0 items-center justify-center border border-[var(--border-hairline)] bg-[var(--lab-raised)] text-[var(--lab-text)] transition-colors hover:border-[var(--lab-vermilion)] disabled:cursor-not-allowed disabled:opacity-40"
        >
          <Minus className="h-4 w-4" aria-hidden="true" />
        </button>

        <label className="sr-only" htmlFor="lab-replica-input">
          Desired replica count (0 to 12)
        </label>
        <input
          id="lab-replica-input"
          type="number"
          inputMode="numeric"
          min={MIN_REPLICAS}
          max={MAX_REPLICAS}
          step={1}
          disabled={isRolloutBlocking}
          value={inputValue}
          onChange={(e) => {
            setInputValue(e.target.value)
            const parsed = Number(e.target.value)
            if (e.target.value.trim() !== '' && Number.isInteger(parsed)) {
              commitReplicas(parsed)
            }
          }}
          onBlur={() => {
            const parsed = Number(inputValue)
            if (inputValue.trim() === '' || !Number.isInteger(parsed)) {
              setInputValue(String(state.desiredReplicas))
              setValidationError(null)
              return
            }
            commitReplicas(parsed)
          }}
          className="h-[44px] min-w-0 flex-1 border border-[var(--border-hairline)] bg-[var(--lab-canvas)] px-3 text-center font-mono text-[15px] font-semibold tabular-nums text-[var(--lab-text)] disabled:cursor-not-allowed disabled:opacity-45"
        />

        <button
          type="button"
          onClick={() => {
            setValidationError(null)
            if (onStepReplicas) {
              onStepReplicas(1)
            } else {
              commitReplicas(Math.min(MAX_REPLICAS, state.desiredReplicas + 1))
            }
          }}
          disabled={isRolloutBlocking || state.desiredReplicas >= MAX_REPLICAS}
          aria-label="Increase desired replicas"
          className="inline-flex h-[44px] w-[44px] shrink-0 items-center justify-center border border-[var(--border-hairline)] bg-[var(--lab-raised)] text-[var(--lab-text)] transition-colors hover:border-[var(--lab-vermilion)] disabled:cursor-not-allowed disabled:opacity-40"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      <div>
        <input
          type="range"
          min={MIN_REPLICAS}
          max={MAX_REPLICAS}
          step={1}
          disabled={isRolloutBlocking}
          value={state.desiredReplicas}
          onChange={(e) => commitReplicas(Number(e.target.value))}
          aria-label="Desired replicas slider"
          className="h-8 w-full cursor-pointer accent-[var(--lab-vermilion)] disabled:cursor-not-allowed disabled:opacity-40"
        />
        <div className="flex justify-between font-mono text-[10px] tabular-nums text-[var(--lab-text-secondary)]">
          <span>0</span>
          <span>3 (default)</span>
          <span>6</span>
          <span>12</span>
        </div>
      </div>

      {validationError && (
        <p role="alert" className="font-mono text-[10.5px] text-[var(--lab-failure)]">
          {validationError}
        </p>
      )}

      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => commitReplicas(0)}
          disabled={isRolloutBlocking || state.desiredReplicas === 0}
          className="min-h-[44px] border border-[var(--border-hairline)] bg-[var(--lab-raised)] px-2.5 font-mono text-[11px] text-[var(--lab-text)] transition-colors hover:border-[var(--lab-failure)] hover:text-[var(--lab-failure)] disabled:cursor-not-allowed disabled:opacity-40"
        >
          Scale to zero
        </button>
        <button
          type="button"
          onClick={() => commitReplicas(DEFAULT_REPLICAS)}
          disabled={isRolloutBlocking || state.desiredReplicas === DEFAULT_REPLICAS}
          className="inline-flex min-h-[44px] items-center justify-center gap-1 border border-[var(--border-hairline)] bg-[var(--lab-raised)] px-2.5 font-mono text-[11px] text-[var(--lab-text)] transition-colors hover:border-[var(--lab-k8s-blue)] disabled:cursor-not-allowed disabled:opacity-40"
        >
          <RotateCcw className="h-3 w-3" aria-hidden="true" />
          <span>Restore (3)</span>
        </button>
      </div>

      {/* Node capacity controls for exploring scheduling / insufficient capacity */}
      <div className="border-t border-[var(--border-hairline)] pt-3">
        <div className="mb-2 flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 font-mono text-[10.5px] font-semibold uppercase tracking-[0.05em] text-[var(--lab-text-secondary)]">
            <Server className="h-3 w-3" aria-hidden="true" />
            Node Capacity
          </span>
          <span className="font-mono text-[10px] tabular-nums text-[var(--lab-text-secondary)]">
            {metrics.usedCapacity}/{metrics.totalCapacity} slots
          </span>
        </div>

        <div className="space-y-1.5">
          {state.nodes.map((node) => (
            <div
              key={node.id}
              className="flex items-center justify-between gap-2 border border-[var(--border-hairline)] bg-[var(--lab-canvas)] px-2.5 py-1.5"
            >
              <span className="font-mono text-[11px] text-[var(--lab-text)]">{node.name}</span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() =>
                    onAdjustNodeCapacity(node.id, Math.max(MIN_NODE_CAPACITY, node.capacity - 1))
                  }
                  disabled={node.capacity <= MIN_NODE_CAPACITY}
                  aria-label={`Decrease ${node.name} pod capacity`}
                  className="inline-flex h-[32px] w-[32px] items-center justify-center border border-[var(--border-hairline)] bg-[var(--lab-surface)] text-[var(--lab-text)] hover:border-[var(--lab-vermilion)] disabled:opacity-35"
                >
                  <Minus className="h-3 w-3" aria-hidden="true" />
                </button>
                <span className="w-7 text-center font-mono text-[11.5px] font-semibold tabular-nums text-[var(--lab-text)]">
                  {node.capacity}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    onAdjustNodeCapacity(node.id, Math.min(MAX_NODE_CAPACITY, node.capacity + 1))
                  }
                  disabled={node.capacity >= MAX_NODE_CAPACITY}
                  aria-label={`Increase ${node.name} pod capacity`}
                  className="inline-flex h-[32px] w-[32px] items-center justify-center border border-[var(--border-hairline)] bg-[var(--lab-surface)] text-[var(--lab-text)] hover:border-[var(--lab-vermilion)] disabled:opacity-35"
                >
                  <Plus className="h-3 w-3" aria-hidden="true" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}
