import { useEffect, useMemo, useRef, useState, type MouseEvent } from 'react'
import { motion } from 'framer-motion'
import {
  Activity,
  ArrowLeft,
  Boxes,
  DollarSign,
  GitBranch,
  Layers,
  LayoutGrid,
  Network,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  Star,
  Terminal,
  Trophy,
  X,
} from 'lucide-react'
import type { LabNavigationProps, LabToolId, LabView } from '../../types/portfolio'
import {
  LAB_TOOL_CATEGORIES,
  LAB_TOOL_REGISTRY,
  getLabRoute,
  type LabToolIconKey,
} from './shared/labRegistry'
import { LAB_SPRING } from './LabMotion'

export function LabToolIcon({
  iconKey,
  className = 'h-4 w-4 shrink-0',
}: {
  iconKey: LabToolIconKey | 'home'
  className?: string
}) {
  switch (iconKey) {
    case 'home':
      return <LayoutGrid className={className} aria-hidden="true" />
    case 'git-branch':
      return <GitBranch className={className} aria-hidden="true" />
    case 'boxes':
      return <Boxes className={className} aria-hidden="true" />
    case 'terminal':
      return <Terminal className={className} aria-hidden="true" />
    case 'activity':
      return <Activity className={className} aria-hidden="true" />
    case 'layers':
      return <Layers className={className} aria-hidden="true" />
    case 'dollar-sign':
      return <DollarSign className={className} aria-hidden="true" />
    case 'trophy':
      return <Trophy className={className} aria-hidden="true" />
    case 'network':
      return <Network className={className} aria-hidden="true" />
  }
}

function isPlainLeftClick(e: MouseEvent<HTMLAnchorElement>): boolean {
  return !(e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0)
}

export function LabNavigation({
  activeView,
  onSelectView,
  onBackHome,
  favorites = [],
  collapsed = false,
  onToggleCollapse,
}: LabNavigationProps) {
  const favoriteSet = useMemo(() => new Set<LabToolId>(favorites), [favorites])

  const handleSelect = (e: MouseEvent<HTMLAnchorElement>, view: LabView) => {
    if (!isPlainLeftClick(e)) return
    e.preventDefault()
    onSelectView(view)
  }

  return (
    <aside
      aria-label="Engineering Lab tool sidebar"
      data-collapsed={collapsed ? 'true' : 'false'}
      className={`hidden shrink-0 flex-col border-r border-[var(--lab-border)] bg-[var(--lab-surface)] transition-[width] duration-200 lg:flex ${
        collapsed ? 'w-[60px]' : 'w-[224px]'
      }`}
    >
      {/* Top sidebar control: Overview + collapse button */}
      <div className="flex items-center justify-between gap-1 border-b border-[var(--lab-border)] px-2 py-2">
        {!collapsed && (
          <span className="truncate px-1.5 font-mono text-[10.5px] font-semibold uppercase tracking-[0.08em] text-[var(--lab-text-muted)]">
            Workspace
          </span>
        )}
        {onToggleCollapse && (
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label={collapsed ? 'Expand Lab sidebar' : 'Collapse Lab sidebar'}
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className={`inline-flex h-11 min-w-[44px] items-center justify-center rounded-md text-[var(--lab-text-secondary)] transition-colors duration-150 hover:bg-[var(--lab-interactive)] hover:text-[var(--lab-text)] ${
              collapsed ? 'mx-auto' : ''
            }`}
          >
            {collapsed ? (
              <PanelLeftOpen className="h-4 w-4" aria-hidden="true" />
            ) : (
              <PanelLeftClose className="h-4 w-4" aria-hidden="true" />
            )}
          </button>
        )}
      </div>

      <nav
        aria-label="Engineering Lab navigation"
        className="flex flex-1 flex-col gap-3 overflow-y-auto px-2 py-3"
      >
        {/* Overview link */}
        <div>
          <a
            href="/lab"
            aria-current={activeView === 'home' ? 'page' : undefined}
            aria-label="Overview"
            title={collapsed ? 'Overview' : undefined}
            onClick={(e) => handleSelect(e, 'home')}
            className={`relative flex min-h-[44px] items-center gap-2.5 rounded-md px-2.5 font-sans text-[13px] transition-colors duration-150 ${
              collapsed ? 'justify-center px-0' : ''
            } ${
              activeView === 'home'
                ? 'bg-[var(--lab-interactive)] font-semibold text-[var(--lab-text)]'
                : 'text-[var(--lab-text-secondary)] hover:bg-[var(--lab-raised)] hover:text-[var(--lab-text)]'
            }`}
          >
            {activeView === 'home' && (
              <motion.span
                layoutId="lab-sidebar-indicator"
                transition={LAB_SPRING.tab}
                aria-hidden="true"
                className="absolute inset-y-2 left-0 w-[2.5px] rounded-full bg-[var(--lab-primary,var(--lab-vermilion))]"
              />
            )}
            <LayoutGrid
              className={`h-4 w-4 shrink-0 ${
                activeView === 'home' ? 'text-[var(--lab-primary,var(--lab-vermilion))]' : 'text-[var(--lab-text-secondary)]'
              }`}
              aria-hidden="true"
            />
            {!collapsed && <span className="truncate">Overview</span>}
          </a>
        </div>

        {/* Grouped tool sections from canonical LAB_TOOL_REGISTRY */}
        {LAB_TOOL_CATEGORIES.map((category) => {
          const tools = LAB_TOOL_REGISTRY.filter((tool) => tool.category === category.id)
          return (
            <div key={category.id} className="space-y-0.5">
              {!collapsed ? (
                <p className="px-2.5 pb-1 font-mono text-[10px] font-semibold uppercase tracking-[0.08em] text-[var(--lab-text-muted)]">
                  {category.label}
                </p>
              ) : (
                <div className="mx-2 my-1.5 h-px bg-[var(--lab-border)]" aria-hidden="true" />
              )}

              {tools.map((tool) => {
                const isActive = activeView === tool.id
                const isFav = favoriteSet.has(tool.id)
                return (
                  <a
                    key={tool.id}
                    href={getLabRoute(tool.id)}
                    aria-current={isActive ? 'page' : undefined}
                    aria-label={tool.name}
                    title={collapsed ? tool.name : undefined}
                    onClick={(e) => handleSelect(e, tool.id)}
                    className={`relative flex min-h-[44px] items-center gap-2.5 rounded-md px-2.5 font-sans text-[13px] transition-colors duration-150 ${
                      collapsed ? 'justify-center px-0' : ''
                    } ${
                      isActive
                        ? 'bg-[var(--lab-interactive)] font-semibold text-[var(--lab-text)]'
                        : 'text-[var(--lab-text-secondary)] hover:bg-[var(--lab-raised)] hover:text-[var(--lab-text)]'
                    }`}
                  >
                    {isActive && (
                      <motion.span
                        layoutId="lab-sidebar-indicator"
                        transition={LAB_SPRING.tab}
                        aria-hidden="true"
                        className="absolute inset-y-2 left-0 w-[2.5px] rounded-full bg-[var(--lab-primary,var(--lab-vermilion))]"
                      />
                    )}
                    <span
                      style={{ color: isActive ? tool.accentVar : undefined }}
                      className="inline-flex shrink-0 items-center justify-center"
                    >
                      <LabToolIcon iconKey={tool.iconKey} className="h-4 w-4 shrink-0" />
                    </span>
                    {!collapsed && (
                      <>
                        <span className="min-w-0 flex-1 truncate">{tool.shortName}</span>
                        {isFav && (
                          <Star
                            className="h-3 w-3 shrink-0 fill-[var(--lab-warning)] text-[var(--lab-warning)]"
                            aria-label="Favorite tool"
                          />
                        )}
                      </>
                    )}
                  </a>
                )
              })}
            </div>
          )
        })}
      </nav>

      {/* Bottom Portfolio return link */}
      <div className="border-t border-[var(--lab-border)] p-2">
        <a
          href="/"
          aria-label="Back to Portfolio"
          title={collapsed ? 'Back to Portfolio' : undefined}
          onClick={(e) => {
            if (!isPlainLeftClick(e)) return
            e.preventDefault()
            onBackHome()
          }}
          className={`flex min-h-[40px] items-center gap-2 rounded-md border border-[var(--lab-border)] bg-[var(--lab-raised)] px-2.5 font-sans text-[12.5px] font-medium text-[var(--lab-text-secondary)] transition-colors duration-150 hover:border-[var(--lab-vermilion)] hover:text-[var(--lab-text)] ${
            collapsed ? 'justify-center px-0' : ''
          }`}
        >
          <ArrowLeft className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          {!collapsed && <span className="truncate">Back to Portfolio</span>}
        </a>
      </div>
    </aside>
  )
}

export interface MobileToolSwitcherSheetProps {
  open: boolean
  activeView: LabView
  favorites?: LabToolId[]
  onSelectView: (view: LabView) => void
  onClose: () => void
}

export function MobileToolSwitcherSheet({
  open,
  activeView,
  favorites = [],
  onSelectView,
  onClose,
}: MobileToolSwitcherSheetProps) {
  const [query, setQuery] = useState('')
  const searchRef = useRef<HTMLInputElement>(null)
  const favoriteSet = useMemo(() => new Set<LabToolId>(favorites), [favorites])

  useEffect(() => {
    if (!open) {
      setQuery('')
      return
    }
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        onClose()
      }
    }
    document.addEventListener('keydown', onKeyDown)
    const raf = window.requestAnimationFrame(() => searchRef.current?.focus())
    return () => {
      window.cancelAnimationFrame(raf)
      document.removeEventListener('keydown', onKeyDown)
      document.body.style.overflow = prevOverflow
    }
  }, [open, onClose])

  if (!open) return null

  const trimmed = query.trim().toLowerCase()
  const matchesTool = (tool: (typeof LAB_TOOL_REGISTRY)[number]) => {
    if (!trimmed) return true
    return (
      tool.name.toLowerCase().includes(trimmed) ||
      tool.shortName.toLowerCase().includes(trimmed) ||
      tool.description.toLowerCase().includes(trimmed) ||
      tool.keywords.some((kw) => kw.toLowerCase().includes(trimmed))
    )
  }

  return (
    <div
      className="fixed inset-0 z-[80] flex flex-col justify-end bg-black/55 backdrop-blur-[2px] lg:hidden"
      role="dialog"
      aria-modal="true"
      aria-label="Switch Engineering Lab tool"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div className="flex max-h-[84vh] w-full flex-col rounded-t-2xl border-t border-[var(--lab-border)] bg-[var(--lab-surface)] text-[var(--lab-text)] shadow-2xl">
        {/* Handle + title */}
        <div className="flex items-center justify-between border-b border-[var(--lab-border)] px-4 pb-2.5 pt-3">
          <div>
            <p className="font-mono text-[10.5px] font-semibold uppercase tracking-[0.08em] text-[var(--lab-text-muted)]">
              Engineering Lab
            </p>
            <h2 className="font-display text-[18px] font-bold tracking-[-0.02em] text-[var(--lab-text)]">
              Switch tool
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close tool switcher"
            className="inline-flex h-11 min-w-[44px] items-center justify-center rounded-md border border-[var(--lab-border)] bg-[var(--lab-raised)] text-[var(--lab-text)]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Search input */}
        <div className="border-b border-[var(--lab-border)] px-4 py-2.5">
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--lab-text-muted)]"
              aria-hidden="true"
            />
            <input
              ref={searchRef}
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search tools (e.g. pipeline, k8s, cost)..."
              aria-label="Search Lab tools"
              className="h-11 w-full rounded-md border border-[var(--lab-border)] bg-[var(--lab-canvas)] pl-9 pr-3 font-sans text-[14px] text-[var(--lab-text)] placeholder:text-[var(--lab-text-muted)] focus:border-[var(--lab-vermilion)] focus:outline-none"
            />
          </div>
        </div>

        {/* Scrollable tool list */}
        <div className="overflow-y-auto px-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-3">
          {!trimmed && (
            <a
              href="/lab"
              aria-current={activeView === 'home' ? 'page' : undefined}
              onClick={(e) => {
                if (!isPlainLeftClick(e)) return
                e.preventDefault()
                onSelectView('home')
                onClose()
              }}
              className={`mb-3 flex min-h-[48px] items-center gap-3 rounded-lg border px-3.5 py-2 ${
                activeView === 'home'
                  ? 'border-[var(--lab-vermilion)] bg-[var(--lab-interactive)]'
                  : 'border-[var(--lab-border)] bg-[var(--lab-raised)]'
              }`}
            >
              <LayoutGrid className="h-4 w-4 shrink-0 text-[var(--lab-vermilion)]" aria-hidden="true" />
              <div className="min-w-0 flex-1">
                <p className="font-sans text-[14px] font-semibold text-[var(--lab-text)]">
                  Lab Overview
                </p>
                <p className="font-sans text-[12px] text-[var(--lab-text-secondary)]">
                  Dashboard, live status &amp; guided deployment
                </p>
              </div>
            </a>
          )}

          {LAB_TOOL_CATEGORIES.map((category) => {
            const tools = LAB_TOOL_REGISTRY.filter(
              (tool) => tool.category === category.id && matchesTool(tool),
            )
            if (tools.length === 0) return null
            return (
              <div key={category.id} className="mb-4 last:mb-0">
                <p className="mb-1.5 font-mono text-[10.5px] font-semibold uppercase tracking-[0.08em] text-[var(--lab-text-muted)]">
                  {category.label}
                </p>
                <div className="space-y-1.5">
                  {tools.map((tool) => {
                    const isActive = activeView === tool.id
                    const isFav = favoriteSet.has(tool.id)
                    return (
                      <a
                        key={tool.id}
                        href={getLabRoute(tool.id)}
                        aria-current={isActive ? 'page' : undefined}
                        onClick={(e) => {
                          if (!isPlainLeftClick(e)) return
                          e.preventDefault()
                          onSelectView(tool.id)
                          onClose()
                        }}
                        className={`flex min-h-[48px] items-center gap-3 rounded-lg border px-3.5 py-2 transition-colors ${
                          isActive
                            ? 'border-[var(--lab-vermilion)] bg-[var(--lab-interactive)]'
                            : 'border-[var(--lab-border)] bg-[var(--lab-canvas)] hover:border-[var(--lab-accent)]'
                        }`}
                      >
                        <span style={{ color: tool.accentVar }} className="shrink-0">
                          <LabToolIcon iconKey={tool.iconKey} className="h-4 w-4" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <span className="truncate font-sans text-[14px] font-medium text-[var(--lab-text)]">
                              {tool.name}
                            </span>
                            {isFav && (
                              <Star
                                className="h-3 w-3 shrink-0 fill-[var(--lab-warning)] text-[var(--lab-warning)]"
                                aria-label="Favorite tool"
                              />
                            )}
                          </div>
                          <p className="truncate font-sans text-[12px] text-[var(--lab-text-secondary)]">
                            {tool.capabilities.join(' · ')}
                          </p>
                        </div>
                      </a>
                    )
                  })}
                </div>
              </div>
            )
          })}

          {trimmed &&
            LAB_TOOL_REGISTRY.every((tool) => !matchesTool(tool)) && (
              <p className="py-6 text-center font-sans text-[14px] text-[var(--lab-text-secondary)]">
                No Lab tools match &ldquo;{query.trim()}&rdquo;.
              </p>
            )}
        </div>
      </div>
    </div>
  )
}
