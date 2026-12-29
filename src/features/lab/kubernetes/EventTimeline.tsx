import { useEffect, useMemo, useRef, useState } from 'react'
import { ChevronDown, ChevronUp, Pause, Play, Trash2 } from 'lucide-react'
import type { ClusterEvent } from '../shared/simulationTypes.ts'

export interface EventTimelineProps {
  events: ClusterEvent[]
  onClear: () => void
  defaultExpanded?: boolean
  embedded?: boolean
}

type EventFilter = 'All' | 'Normal' | 'Warning'

export function EventTimeline({
  events,
  onClear,
  defaultExpanded = true,
  embedded = false,
}: EventTimelineProps) {
  const [filter, setFilter] = useState<EventFilter>('All')
  const [autoScroll, setAutoScroll] = useState(true)
  const [expanded, setExpanded] = useState(defaultExpanded)
  const listRef = useRef<HTMLDivElement | null>(null)

  const filtered = useMemo(() => {
    if (filter === 'All') return events
    return events.filter((ev) => ev.type === filter)
  }, [events, filter])

  const warningCount = useMemo(
    () => events.reduce((acc, ev) => acc + (ev.type === 'Warning' ? 1 : 0), 0),
    [events],
  )

  useEffect(() => {
    if (!autoScroll || !expanded || !listRef.current) return
    listRef.current.scrollTop = listRef.current.scrollHeight
  }, [filtered, autoScroll, expanded])

  return (
    <section
      aria-label="Simulated cluster event timeline"
      className={
        embedded
          ? 'bg-[var(--lab-surface)]'
          : 'border border-[var(--border-hairline)] bg-[var(--lab-surface)]'
      }
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-hairline)] px-3 py-2">
        <div className="flex flex-wrap items-center gap-2">
          {embedded ? (
            <div className="inline-flex min-h-[36px] items-center gap-1.5 font-mono text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--lab-text)]">
              <span>Cluster Events</span>
              <span className="border border-[var(--border-hairline)] bg-[var(--lab-raised)] px-1.5 py-0.5 text-[10px] tabular-nums text-[var(--lab-text-secondary)]">
                {events.length}
              </span>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setExpanded((v) => !v)}
              aria-expanded={expanded}
              className="inline-flex min-h-[44px] items-center gap-1.5 font-mono text-[11.5px] font-semibold uppercase tracking-[0.06em] text-[var(--lab-text)] hover:text-[var(--lab-vermilion)]"
            >
              {expanded ? (
                <ChevronDown className="h-4 w-4" aria-hidden="true" />
              ) : (
                <ChevronUp className="h-4 w-4" aria-hidden="true" />
              )}
              <span>Cluster Events</span>
              <span className="border border-[var(--border-hairline)] bg-[var(--lab-raised)] px-1.5 py-0.5 text-[10px] tabular-nums text-[var(--lab-text-secondary)]">
                {events.length}
              </span>
            </button>
          )}

          {warningCount > 0 && (
            <span className="font-mono text-[10.5px] font-semibold text-[var(--lab-warning)]">
              {warningCount} warning{warningCount === 1 ? '' : 's'}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {(['All', 'Normal', 'Warning'] as EventFilter[]).map((item) => (
            <button
              key={item}
              type="button"
              onClick={() => setFilter(item)}
              aria-pressed={filter === item}
              className="min-h-[36px] border px-2.5 font-mono text-[10.5px] transition-colors"
              style={{
                backgroundColor: filter === item ? 'var(--lab-interactive)' : 'transparent',
                borderColor: filter === item ? 'var(--lab-vermilion)' : 'var(--border-hairline)',
                color:
                  filter === item
                    ? 'var(--lab-text)'
                    : 'var(--lab-text-secondary)',
              }}
            >
              {item}
            </button>
          ))}

          <button
            type="button"
            onClick={() => setAutoScroll((v) => !v)}
            aria-pressed={!autoScroll}
            className="inline-flex min-h-[36px] items-center gap-1 border border-[var(--border-hairline)] px-2.5 font-mono text-[10.5px] text-[var(--lab-text-secondary)] hover:text-[var(--lab-text)]"
          >
            {autoScroll ? (
              <>
                <Pause className="h-3 w-3" aria-hidden="true" />
                <span>Pause scroll</span>
              </>
            ) : (
              <>
                <Play className="h-3 w-3" aria-hidden="true" />
                <span>Auto-scroll</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onClear}
            className="inline-flex min-h-[36px] items-center gap-1 border border-[var(--border-hairline)] px-2.5 font-mono text-[10.5px] text-[var(--lab-text-secondary)] hover:border-[var(--lab-failure)] hover:text-[var(--lab-failure)]"
          >
            <Trash2 className="h-3 w-3" aria-hidden="true" />
            <span>Clear</span>
          </button>
        </div>
      </div>

      {expanded && (
        <div
          ref={listRef}
          className="max-h-[210px] overflow-y-auto px-3 py-2 font-mono text-[11px]"
          role="log"
          aria-live="polite"
        >
          {filtered.length === 0 ? (
            <div className="py-4 text-center text-[var(--lab-text-secondary)]">
              No {filter === 'All' ? '' : `${filter.toLowerCase()} `}events recorded.
            </div>
          ) : (
            <ul className="space-y-1.5">
              {filtered.map((ev) => (
                <li
                  key={ev.id}
                  className="grid grid-cols-1 gap-x-2 gap-y-0.5 border-b border-[var(--border-hairline)] pb-1.5 last:border-b-0 sm:grid-cols-[72px_68px_138px_1fr]"
                >
                  <span className="tabular-nums text-[var(--lab-text-secondary)]">
                    {ev.timestamp}
                  </span>
                  <span
                    className="font-semibold"
                    style={{
                      color:
                        ev.type === 'Warning'
                          ? 'var(--lab-warning)'
                          : 'var(--lab-healthy)',
                    }}
                  >
                    {ev.type}
                  </span>
                  <span className="truncate font-semibold text-[var(--lab-text)]">
                    {ev.reason}
                  </span>
                  <span className="text-[var(--lab-text-secondary)]">
                    <span className="text-[var(--lab-text)]">{ev.object}</span> — {ev.message}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  )
}
