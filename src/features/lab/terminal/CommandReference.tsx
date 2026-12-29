import { useEffect, useMemo, useState } from 'react'
import { BookOpen, Search, X } from 'lucide-react'
import type { CommandCategory, CommandDefinition } from './commandRegistry'

export interface CommandReferenceProps {
  commands: CommandDefinition[]
  onInsertCommand: (example: string) => void
  onClose: () => void
}

const CATEGORIES: Array<'All' | CommandCategory> = [
  'All',
  'Portfolio',
  'Linux',
  'Kubernetes',
  'Navigation',
  'Preferences',
  'Utilities',
]

export function CommandReference({
  commands,
  onInsertCommand,
  onClose,
}: CommandReferenceProps) {
  const [selectedCategory, setSelectedCategory] = useState<'All' | CommandCategory>('All')
  const [query, setQuery] = useState('')

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation()
        onClose()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onClose])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return commands.filter((cmd) => {
      if (selectedCategory !== 'All' && cmd.category !== selectedCategory) return false
      if (!q) return true
      return (
        cmd.name.toLowerCase().includes(q) ||
        cmd.description.toLowerCase().includes(q) ||
        cmd.examples.some((ex) => ex.toLowerCase().includes(q))
      )
    })
  }, [commands, query, selectedCategory])

  return (
    <section
      role="region"
      aria-label="Command reference"
      className="border-t lg:border-t-0 lg:border-l border-[var(--border-hairline)] bg-[var(--lab-surface)] text-[var(--lab-text)] flex flex-col max-h-[380px] lg:max-h-none lg:w-[330px] shrink-0"
    >
      <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 border-b border-[var(--border-hairline)]">
        <div className="flex items-center gap-2 min-w-0">
          <BookOpen className="w-4 h-4 text-[var(--lab-vermilion)] shrink-0" aria-hidden="true" />
          <h3 className="text-xs font-mono uppercase tracking-wider font-semibold truncate">
            Command Reference
          </h3>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close command reference"
          className="inline-flex items-center justify-center min-w-[36px] min-h-[36px] rounded hover:bg-[var(--lab-interactive)] text-[var(--lab-text-secondary)] hover:text-[var(--lab-text)] transition-colors"
        >
          <X className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>

      <div className="px-3.5 pt-3 pb-2 border-b border-[var(--border-hairline)] space-y-2.5">
        <div className="relative flex items-center">
          <Search
            className="w-3.5 h-3.5 text-[var(--lab-text-secondary)] absolute left-2.5 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter commands..."
            aria-label="Filter command reference"
            className="w-full pl-8 pr-3 py-1.5 min-h-[36px] rounded bg-[var(--lab-raised)] border border-[var(--border-hairline)] text-xs font-mono text-[var(--lab-text)] placeholder-[var(--lab-text-secondary)] focus:outline-none focus:border-[var(--lab-vermilion)]"
          />
        </div>

        <div className="flex flex-wrap gap-1" role="tablist" aria-label="Command categories">
          {CATEGORIES.map((cat) => {
            const active = selectedCategory === cat
            return (
              <button
                key={cat}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSelectedCategory(cat)}
                className={`px-2 py-1 min-h-[30px] rounded text-[11px] font-mono transition-colors ${
                  active
                    ? 'bg-[var(--lab-vermilion)] text-[var(--accent-on-signal)] font-medium'
                    : 'bg-[var(--lab-raised)] text-[var(--lab-text-secondary)] hover:bg-[var(--lab-interactive)] hover:text-[var(--lab-text)]'
                }`}
              >
                {cat}
              </button>
            )
          })}
        </div>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto px-3.5 py-2.5 space-y-3">
        {filtered.length === 0 ? (
          <p className="text-xs font-mono text-[var(--lab-text-secondary)] py-4">
            No allowlisted commands match &ldquo;{query}&rdquo;.
          </p>
        ) : (
          filtered.map((cmd) => (
            <div
              key={cmd.name}
              className="pb-2.5 border-b border-[var(--border-hairline)] last:border-b-0"
            >
              <div className="flex items-baseline justify-between gap-2">
                <code className="text-xs font-mono font-semibold text-[var(--lab-text)]">
                  {cmd.name}
                </code>
                <span className="text-[10px] font-mono uppercase tracking-wider text-[var(--lab-text-secondary)]">
                  {cmd.category}
                </span>
              </div>
              <p className="text-xs text-[var(--lab-text-secondary)] mt-1 leading-relaxed">
                {cmd.description}
              </p>
              <div className="flex flex-wrap gap-1.5 mt-2">
                {cmd.examples.map((ex) => (
                  <button
                    key={ex}
                    type="button"
                    onClick={() => onInsertCommand(ex)}
                    title="Insert example into terminal input"
                    className="px-2 py-1 min-h-[30px] rounded bg-[var(--lab-raised)] border border-[var(--border-hairline)] text-[11px] font-mono text-[var(--lab-k8s-blue)] hover:bg-[var(--lab-interactive)] hover:border-[var(--lab-vermilion)]/50 transition-colors text-left"
                  >
                    {ex}
                  </button>
                ))}
              </div>
            </div>
          ))
        )}
      </div>

      <div className="px-3.5 py-2 border-t border-[var(--border-hairline)] bg-[var(--lab-raised)] text-[11px] font-mono text-[var(--lab-text-secondary)]">
        Click any example to insert it. Press Enter to run.
      </div>
    </section>
  )
}
