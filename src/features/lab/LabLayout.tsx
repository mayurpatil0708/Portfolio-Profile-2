import { useEffect, useRef, useState, type MouseEvent } from 'react'
import {
  ArrowLeft,
  ArrowUpRight,
  ChevronDown,
  Command,
  Maximize2,
  Minimize2,
  Moon,
  MoreHorizontal,
  PauseCircle,
  RotateCcw,
  Sun,
  Zap,
} from 'lucide-react'
import type { LabLayoutProps, LabView } from '../../types/portfolio'
import { getLabRoute, getLabToolById } from './shared/labRegistry'
import { LabNavigation, LabToolIcon, MobileToolSwitcherSheet } from './LabNavigation'

const SIDEBAR_STORAGE_KEY = 'mayur-lab-state-v1'

function readSidebarCollapsed(): boolean {
  if (typeof window === 'undefined') return false
  try {
    const raw = window.localStorage.getItem(SIDEBAR_STORAGE_KEY)
    if (!raw) return false
    const parsed: unknown = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return false
    return Boolean((parsed as Record<string, unknown>).sidebarCollapsed)
  } catch {
    return false
  }
}

function writeSidebarCollapsed(collapsed: boolean): void {
  if (typeof window === 'undefined') return
  try {
    const raw = window.localStorage.getItem(SIDEBAR_STORAGE_KEY)
    const parsed: unknown = raw ? JSON.parse(raw) : {}
    const base =
      parsed && typeof parsed === 'object' && !Array.isArray(parsed)
        ? (parsed as Record<string, unknown>)
        : {}
    window.localStorage.setItem(
      SIDEBAR_STORAGE_KEY,
      JSON.stringify({ ...base, sidebarCollapsed: collapsed }),
    )
  } catch {
    // Ignore storage access errors
  }
}

function isPlainLeftClick(e: MouseEvent<HTMLAnchorElement>): boolean {
  return !(e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0)
}

export function LabLayout({
  activeView,
  title,
  subtitle,
  contextSummary,
  onSelectView,
  onBackHome,
  onOpenCommandPalette,
  onToggleTheme,
  resolvedTheme,
  onToggleMotion,
  reducedMotion,
  onResetTool,
  resetLabel = 'Reset',
  relatedView,
  relatedLabel,
  focusMode = false,
  onToggleFocusMode,
  headerBanner,
  children,
}: LabLayoutProps) {
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() => readSidebarCollapsed())
  const [switcherOpen, setSwitcherOpen] = useState(false)
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const mobileMenuRef = useRef<HTMLDivElement>(null)

  const handleToggleCollapse = () => {
    setSidebarCollapsed((prev) => {
      const next = !prev
      writeSidebarCollapsed(next)
      return next
    })
  }

  // Exit focus mode on Escape
  useEffect(() => {
    if (!focusMode || !onToggleFocusMode) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        const activeTag = document.activeElement?.tagName.toLowerCase()
        if (activeTag === 'input' || activeTag === 'textarea' || activeTag === 'select') return
        onToggleFocusMode()
      }
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [focusMode, onToggleFocusMode])

  // Close mobile actions popover on outside click / Escape
  useEffect(() => {
    if (!mobileMenuOpen) return
    const onDocClick = (e: globalThis.MouseEvent) => {
      if (mobileMenuRef.current && !mobileMenuRef.current.contains(e.target as Node)) {
        setMobileMenuOpen(false)
      }
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileMenuOpen(false)
    }
    document.addEventListener('mousedown', onDocClick)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('mousedown', onDocClick)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [mobileMenuOpen])

  const activeTool = activeView === 'home' ? null : getLabToolById(activeView)
  const relatedTool = relatedView ? getLabToolById(relatedView) : null

  const handleSelectNav = (view: LabView) => {
    onSelectView(view)
  }

  return (
    <div className="lab-workspace relative flex min-h-[calc(100vh-var(--header-height))] w-full overflow-x-clip bg-[var(--lab-canvas)] text-[var(--lab-text)]">
      {/* Desktop collapsible sidebar (hidden in focusMode) */}
      {!focusMode && (
        <LabNavigation
          activeView={activeView}
          onSelectView={handleSelectNav}
          onBackHome={onBackHome}
          collapsed={sidebarCollapsed}
          onToggleCollapse={handleToggleCollapse}
        />
      )}

      {/* Main workspace column */}
      <div className="relative flex min-w-0 flex-1 flex-col">
        {/* Restrained blueprint precision grid backdrop */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-[360px]"
          style={{
            backgroundImage:
              'linear-gradient(to right, var(--lab-grid) 1px, transparent 1px), linear-gradient(to bottom, var(--lab-grid) 1px, transparent 1px)',
            backgroundSize: '36px 36px',
            maskImage:
              'linear-gradient(to bottom, rgba(0, 0, 0, 0.7) 0%, rgba(0, 0, 0, 0.25) 55%, transparent 100%)',
            WebkitMaskImage:
              'linear-gradient(to bottom, rgba(0, 0, 0, 0.7) 0%, rgba(0, 0, 0, 0.25) 55%, transparent 100%)',
          }}
        />

        {/* Single slim Desktop Workspace Top Bar */}
        <div className="relative hidden min-h-[52px] items-center justify-between gap-3 border-b border-[var(--lab-border)] bg-[color-mix(in_srgb,var(--lab-surface)_94%,transparent)] px-5 py-1.5 backdrop-blur-sm lg:flex">
          <div className="flex min-w-0 items-center gap-2.5">
            <span
              style={{ color: activeTool ? activeTool.accentVar : 'var(--lab-vermilion)' }}
              className="inline-flex shrink-0 items-center justify-center"
            >
              <LabToolIcon iconKey={activeTool ? activeTool.iconKey : 'home'} className="h-4 w-4" />
            </span>
            <span className="truncate font-sans text-[13.5px] font-semibold text-[var(--lab-text)]">
              {activeTool ? activeTool.name : 'Engineering Lab'}
            </span>
            {contextSummary && (
              <span className="truncate rounded-full border border-[var(--lab-border)] bg-[var(--lab-raised)] px-2.5 py-0.5 font-mono text-[11px] text-[var(--lab-text-secondary)]">
                {contextSummary}
              </span>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            {relatedTool && (
              <a
                href={getLabRoute(relatedTool.id)}
                onClick={(e) => {
                  if (!isPlainLeftClick(e)) return
                  e.preventDefault()
                  onSelectView(relatedTool.id)
                }}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-md border border-[var(--lab-border)] bg-[var(--lab-raised)] px-2.5 font-sans text-[12px] font-medium text-[var(--lab-text-secondary)] transition-colors hover:border-[var(--lab-accent)] hover:text-[var(--lab-text)]"
              >
                <span className="whitespace-nowrap">{relatedLabel ?? relatedTool.shortName}</span>
                <ArrowUpRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              </a>
            )}

            {onOpenCommandPalette && (
              <button
                type="button"
                onClick={onOpenCommandPalette}
                aria-label="Open Command Palette"
                title="Command Palette (Ctrl+K)"
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-md border border-[var(--lab-border)] bg-[var(--lab-raised)] px-2.5 font-mono text-[11px] text-[var(--lab-text-secondary)] transition-colors hover:border-[var(--lab-vermilion)] hover:text-[var(--lab-text)]"
              >
                <Command className="h-3.5 w-3.5 text-[var(--lab-vermilion)]" aria-hidden="true" />
                <span>⌘K</span>
              </button>
            )}

            {onToggleTheme && (
              <button
                type="button"
                onClick={onToggleTheme}
                aria-label={`Switch theme (currently ${resolvedTheme ?? 'dark'})`}
                title={`Theme: ${resolvedTheme ?? 'dark'}`}
                className="inline-flex h-[38px] w-[38px] items-center justify-center rounded-md border border-[var(--lab-border)] bg-[var(--lab-raised)] text-[var(--lab-text-secondary)] transition-colors hover:border-[var(--lab-vermilion)] hover:text-[var(--lab-text)]"
              >
                {resolvedTheme === 'light' ? (
                  <Sun className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Moon className="h-4 w-4" aria-hidden="true" />
                )}
              </button>
            )}

            {onToggleMotion && (
              <button
                type="button"
                onClick={onToggleMotion}
                aria-label={reducedMotion ? 'Enable full motion' : 'Reduce motion'}
                aria-pressed={Boolean(reducedMotion)}
                title={reducedMotion ? 'Motion: Reduced' : 'Motion: Full'}
                className={`inline-flex h-[38px] w-[38px] items-center justify-center rounded-md border transition-colors ${
                  reducedMotion
                    ? 'border-[var(--lab-warning)] bg-[var(--lab-interactive)] text-[var(--lab-warning)]'
                    : 'border-[var(--lab-border)] bg-[var(--lab-raised)] text-[var(--lab-text-secondary)] hover:text-[var(--lab-text)]'
                }`}
              >
                {reducedMotion ? (
                  <PauseCircle className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Zap className="h-4 w-4" aria-hidden="true" />
                )}
              </button>
            )}

            {onResetTool && (
              <button
                type="button"
                onClick={onResetTool}
                aria-label={resetLabel}
                title={resetLabel}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-md border border-[var(--lab-border)] bg-[var(--lab-raised)] px-2.5 font-sans text-[12px] font-medium text-[var(--lab-text-secondary)] transition-colors hover:border-[var(--lab-vermilion)] hover:text-[var(--lab-text)]"
              >
                <RotateCcw className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{resetLabel}</span>
              </button>
            )}

            {onToggleFocusMode && (
              <button
                type="button"
                onClick={onToggleFocusMode}
                aria-label={focusMode ? 'Exit focus mode (Escape)' : 'Enter focus mode'}
                aria-pressed={focusMode}
                title={focusMode ? 'Exit Focus (Esc)' : 'Focus mode'}
                className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-md border px-2.5 font-sans text-[12px] font-medium transition-colors ${
                  focusMode
                    ? 'border-[var(--lab-vermilion)] bg-[var(--lab-interactive)] text-[var(--lab-text)]'
                    : 'border-[var(--lab-border)] bg-[var(--lab-raised)] text-[var(--lab-text-secondary)] hover:border-[var(--lab-vermilion)] hover:text-[var(--lab-text)]'
                }`}
              >
                {focusMode ? (
                  <Minimize2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                ) : (
                  <Maximize2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                )}
                <span>{focusMode ? 'Exit focus' : 'Focus'}</span>
              </button>
            )}
          </div>
        </div>

        {/* Single Compact Mobile Workspace Bar (<lg) */}
        <div className="relative flex min-h-[52px] items-center justify-between gap-2 border-b border-[var(--lab-border)] bg-[var(--lab-surface)] px-3 py-1.5 lg:hidden">
          <a
            href={activeView === 'home' ? '/' : '/lab'}
            aria-label={activeView === 'home' ? 'Back to Portfolio' : 'Back to Lab Overview'}
            onClick={(e) => {
              if (!isPlainLeftClick(e)) return
              e.preventDefault()
              if (activeView === 'home') onBackHome()
              else onSelectView('home')
            }}
            className="inline-flex h-11 min-w-[44px] shrink-0 items-center justify-center rounded-md border border-[var(--lab-border)] bg-[var(--lab-raised)] text-[var(--lab-text)]"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          </a>

          <button
            type="button"
            onClick={() => setSwitcherOpen(true)}
            aria-haspopup="dialog"
            aria-expanded={switcherOpen}
            className="flex min-h-[44px] min-w-0 flex-1 items-center justify-between gap-2 rounded-md border border-[var(--lab-border)] bg-[var(--lab-raised)] px-3 text-left"
          >
            <span className="flex min-w-0 items-center gap-2">
              <span
                style={{ color: activeTool ? activeTool.accentVar : 'var(--lab-vermilion)' }}
                className="shrink-0"
              >
                <LabToolIcon iconKey={activeTool ? activeTool.iconKey : 'home'} className="h-4 w-4" />
              </span>
              <span className="truncate font-sans text-[13.5px] font-semibold text-[var(--lab-text)]">
                {activeTool ? activeTool.shortName : 'Lab Overview'}
              </span>
            </span>
            <ChevronDown className="h-4 w-4 shrink-0 text-[var(--lab-text-secondary)]" aria-hidden="true" />
          </button>

          <div ref={mobileMenuRef} className="relative shrink-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-label="Lab actions menu"
              aria-expanded={mobileMenuOpen}
              className="inline-flex h-11 min-w-[44px] items-center justify-center rounded-md border border-[var(--lab-border)] bg-[var(--lab-raised)] text-[var(--lab-text)]"
            >
              <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
            </button>

            {mobileMenuOpen && (
              <div
                role="menu"
                className="absolute right-0 top-[calc(100%+6px)] z-50 w-[228px] rounded-lg border border-[var(--lab-border)] bg-[var(--lab-surface)] p-1.5 shadow-xl"
              >
                {relatedTool && (
                  <a
                    href={getLabRoute(relatedTool.id)}
                    role="menuitem"
                    onClick={(e) => {
                      if (!isPlainLeftClick(e)) return
                      e.preventDefault()
                      setMobileMenuOpen(false)
                      onSelectView(relatedTool.id)
                    }}
                    className="flex min-h-[44px] items-center justify-between gap-2 rounded-md px-3 font-sans text-[13.5px] text-[var(--lab-text)] hover:bg-[var(--lab-interactive)]"
                  >
                    <span className="truncate">{relatedLabel ?? relatedTool.shortName}</span>
                    <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-[var(--lab-text-secondary)]" aria-hidden="true" />
                  </a>
                )}

                {onOpenCommandPalette && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMobileMenuOpen(false)
                      onOpenCommandPalette()
                    }}
                    className="flex min-h-[44px] w-full items-center gap-2.5 rounded-md px-3 font-sans text-[13.5px] text-[var(--lab-text)] hover:bg-[var(--lab-interactive)]"
                  >
                    <Command className="h-4 w-4 text-[var(--lab-vermilion)]" aria-hidden="true" />
                    <span>Command Palette</span>
                  </button>
                )}

                {onToggleTheme && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      onToggleTheme()
                      setMobileMenuOpen(false)
                    }}
                    className="flex min-h-[44px] w-full items-center gap-2.5 rounded-md px-3 font-sans text-[13.5px] text-[var(--lab-text)] hover:bg-[var(--lab-interactive)]"
                  >
                    {resolvedTheme === 'light' ? (
                      <Sun className="h-4 w-4" aria-hidden="true" />
                    ) : (
                      <Moon className="h-4 w-4" aria-hidden="true" />
                    )}
                    <span>Switch theme</span>
                  </button>
                )}

                {onToggleMotion && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      onToggleMotion()
                      setMobileMenuOpen(false)
                    }}
                    className="flex min-h-[44px] w-full items-center gap-2.5 rounded-md px-3 font-sans text-[13.5px] text-[var(--lab-text)] hover:bg-[var(--lab-interactive)]"
                  >
                    {reducedMotion ? (
                      <PauseCircle className="h-4 w-4 text-[var(--lab-warning)]" aria-hidden="true" />
                    ) : (
                      <Zap className="h-4 w-4" aria-hidden="true" />
                    )}
                    <span>{reducedMotion ? 'Enable motion' : 'Reduce motion'}</span>
                  </button>
                )}

                {onResetTool && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMobileMenuOpen(false)
                      onResetTool()
                    }}
                    className="flex min-h-[44px] w-full items-center gap-2.5 rounded-md px-3 font-sans text-[13.5px] text-[var(--lab-text)] hover:bg-[var(--lab-interactive)]"
                  >
                    <RotateCcw className="h-4 w-4" aria-hidden="true" />
                    <span>{resetLabel}</span>
                  </button>
                )}

                <div className="my-1 h-px bg-[var(--lab-border)]" />

                <a
                  href="/"
                  role="menuitem"
                  onClick={(e) => {
                    if (!isPlainLeftClick(e)) return
                    e.preventDefault()
                    setMobileMenuOpen(false)
                    onBackHome()
                  }}
                  className="flex min-h-[44px] items-center gap-2.5 rounded-md px-3 font-sans text-[13.5px] text-[var(--lab-text-secondary)] hover:bg-[var(--lab-interactive)] hover:text-[var(--lab-text)]"
                >
                  <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                  <span>Back to Portfolio</span>
                </a>
              </div>
            )}
          </div>
        </div>

        {/* Optional Journey / Notification Banner */}
        {headerBanner && (
          <div className="relative border-b border-[var(--lab-border)] bg-[var(--lab-raised)]">
            {headerBanner}
          </div>
        )}

        {/* Main workspace content */}
        <main
          id="lab-main-content"
          tabIndex={-1}
          className="relative mx-auto w-full max-w-[1360px] flex-1 px-4 pb-10 pt-5 focus:outline-none sm:px-6 lg:px-7 lg:pt-6"
        >
          <header className={`${focusMode ? 'mb-4' : 'mb-6'}`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <h1
                  id="lab-scene-heading"
                  tabIndex={-1}
                  className="scroll-mt-[84px] font-display font-bold tracking-[-0.03em] text-[var(--lab-text)] focus:outline-none"
                  style={{
                    scrollMarginTop: 'calc(var(--header-height, 60px) + 24px)',
                    fontSize: focusMode
                      ? 'clamp(1.35rem, 2.2vw, 1.85rem)'
                      : 'clamp(1.65rem, 3vw, 2.45rem)',
                    lineHeight: 1.05,
                  }}
                >
                  {title}
                </h1>
              </div>

              {!focusMode && (
                <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-[var(--lab-border)] bg-[var(--lab-surface)] px-2.5 py-1 font-mono text-[10.5px] text-[var(--lab-text-secondary)]">
                  <span
                    className="h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--lab-healthy)]"
                    aria-hidden="true"
                  />
                  Runs locally in your browser
                </span>
              )}
            </div>

            {!focusMode && (
              <p className="mt-1.5 max-w-[74ch] font-sans text-[14.5px] leading-[1.55] text-[var(--lab-text-secondary)] sm:text-[15.5px]">
                {subtitle}
              </p>
            )}
          </header>

          <div className="min-w-0">{children}</div>
        </main>

        {/* Compact Engineering Lab Footer */}
        {!focusMode && (
          <footer className="relative mt-auto border-t border-[var(--lab-border)] bg-[var(--lab-surface)] pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3">
            <div className="mx-auto flex w-full max-w-[1360px] flex-wrap items-center justify-between gap-3 px-4 sm:px-6 lg:px-7">
              <p className="font-mono text-[11px] text-[var(--lab-text-muted)]">
                Engineering Lab · Educational browser-local simulations · No cloud account required
              </p>

              <div className="flex flex-wrap items-center gap-4 font-sans text-[12.5px]">
                <a
                  href="/lab"
                  onClick={(e) => {
                    if (!isPlainLeftClick(e)) return
                    e.preventDefault()
                    onSelectView('home')
                  }}
                  className="inline-flex min-h-[44px] items-center text-[var(--lab-text-secondary)] transition-colors hover:text-[var(--lab-text)]"
                >
                  Overview
                </a>
                <a
                  href="/lab/challenges"
                  onClick={(e) => {
                    if (!isPlainLeftClick(e)) return
                    e.preventDefault()
                    onSelectView('challenges')
                  }}
                  className="inline-flex min-h-[44px] items-center text-[var(--lab-text-secondary)] transition-colors hover:text-[var(--lab-text)]"
                >
                  Challenges
                </a>
                <a
                  href="/"
                  onClick={(e) => {
                    if (!isPlainLeftClick(e)) return
                    e.preventDefault()
                    onBackHome()
                  }}
                  className="inline-flex min-h-[44px] items-center text-[var(--lab-text-secondary)] transition-colors hover:text-[var(--lab-primary,var(--lab-vermilion))]"
                >
                  Portfolio
                </a>
              </div>
            </div>
          </footer>
        )}
      </div>

      {/* Mobile Searchable Bottom-Sheet Tool Switcher */}
      <MobileToolSwitcherSheet
        open={switcherOpen}
        activeView={activeView}
        onSelectView={handleSelectNav}
        onClose={() => setSwitcherOpen(false)}
      />
    </div>
  )
}
