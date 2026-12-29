import { Server } from 'lucide-react'
import { AnimatePresence } from 'framer-motion'
import type { PodState, WorkerNodeState } from '../shared/simulationTypes.ts'
import { Pod } from './Pod.tsx'

export interface WorkerNodeProps {
  node: WorkerNodeState
  pods: PodState[]
  selectedPodId: string | null
  selectedNode: boolean
  onSelectNode: (node: WorkerNodeState) => void
  onSelectPod: (pod: PodState) => void
  onDeletePod?: (pod: PodState) => void
  compact?: boolean
  reducedMotion?: boolean
}

export function WorkerNode({
  node,
  pods,
  selectedPodId,
  selectedNode,
  onSelectNode,
  onSelectPod,
  onDeletePod,
  compact = false,
  reducedMotion = false,
}: WorkerNodeProps) {
  const allocated = pods.length
  const available = Math.max(0, node.capacity - allocated)
  const overAllocated = allocated > node.capacity
  const ratio = node.capacity > 0 ? Math.min(100, (allocated / node.capacity) * 100) : allocated > 0 ? 100 : 0
  const barColor = overAllocated || available === 0
    ? 'var(--lab-failure)'
    : ratio >= 80
      ? 'var(--lab-warning)'
      : 'var(--lab-healthy)'

  return (
    <section
      aria-label={`Worker node ${node.name} in ${node.zone}, ${allocated} of ${node.capacity} pod slots used`}
      data-node-id={node.id}
      className="flex min-w-0 flex-col border transition-colors duration-150"
      style={{
        backgroundColor: 'var(--lab-surface)',
        borderColor: selectedNode ? 'var(--lab-k8s-blue)' : 'var(--border-hairline)',
        borderWidth: selectedNode ? '2px' : '1px',
      }}
    >
      <button
        type="button"
        onClick={() => onSelectNode(node)}
        aria-pressed={selectedNode}
        className={`flex w-full items-center justify-between gap-2 border-b border-[var(--border-hairline)] text-left transition-colors hover:bg-[var(--lab-raised)] ${
          compact ? 'min-h-[44px] px-2.5 py-1.5' : 'min-h-[48px] px-3 py-2'
        }`}
      >
        <div className="flex min-w-0 items-center gap-2">
          <Server
            className="h-3.5 w-3.5 shrink-0"
            style={{ color: node.ready ? 'var(--lab-healthy)' : 'var(--lab-failure)' }}
            aria-hidden="true"
          />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 font-mono text-[12px] font-semibold text-[var(--lab-text)]">
              <span className="whitespace-nowrap">{node.name}</span>
              <span
                className="font-mono text-[9.5px] font-medium uppercase leading-none"
                style={{ color: node.ready ? 'var(--lab-healthy)' : 'var(--lab-failure)' }}
              >
                {node.ready ? 'Ready' : 'NotReady'}
              </span>
            </div>
            {!compact && (
              <div className="font-mono text-[10px] text-[var(--lab-text-secondary)]">
                {node.zone}
              </div>
            )}
          </div>
        </div>

        <div className="shrink-0 text-right font-mono text-[10.5px] tabular-nums">
          <div style={{ color: overAllocated ? 'var(--lab-failure)' : 'var(--lab-text)' }}>
            {allocated}/{node.capacity}
          </div>
          {!compact && (
            <div className="text-[9.5px] text-[var(--lab-text-secondary)]">
              {overAllocated ? 'over cap' : `${available} free`}
            </div>
          )}
        </div>
      </button>

      {/* Capacity utilization bar */}
      <div
        className="h-1 w-full overflow-hidden bg-[var(--lab-canvas)]"
        role="progressbar"
        aria-valuenow={allocated}
        aria-valuemin={0}
        aria-valuemax={node.capacity}
        aria-label={`${node.name} pod slot utilization`}
      >
        <div
          className="h-full transition-all duration-200"
          style={{
            width: `${ratio}%`,
            backgroundColor: barColor,
          }}
        />
      </div>

      {/* Pod Grid */}
      <div
        className={`grid min-w-0 flex-1 gap-1.5 overflow-hidden ${
          compact
            ? 'grid-cols-[repeat(auto-fill,minmax(112px,1fr))] p-2'
            : 'min-h-[112px] grid-cols-[repeat(auto-fill,minmax(116px,1fr))] content-start p-2.5'
        }`}
      >
        <AnimatePresence initial={false}>
          {pods.map((pod) => (
            <Pod
              key={pod.id}
              pod={pod}
              selected={selectedPodId === pod.id}
              onSelect={onSelectPod}
              onDelete={onDeletePod}
              compact={compact}
              reducedMotion={reducedMotion}
            />
          ))}
        </AnimatePresence>

        {pods.length === 0 && (
          <div className="col-span-full flex min-h-[48px] items-center justify-center border border-dashed border-[var(--border-hairline)] font-mono text-[10.5px] text-[var(--lab-text-secondary)]">
            {node.capacity === 0 ? '0 capacity' : 'No pods scheduled'}
          </div>
        )}
      </div>
    </section>
  )
}
