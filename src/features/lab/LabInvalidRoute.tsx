import type { MouseEvent } from 'react'
import { ArrowLeft, Compass } from 'lucide-react'
import type { LabToolId, LabView, ResolvedTheme } from '../../types/portfolio'
import { getLabRoute, getLabToolById } from './shared/labRegistry'
import { LabLayout } from './LabLayout'
import { LabToolIcon } from './LabNavigation'

export interface LabInvalidRouteProps {
  invalidPath?: string
  onSelectView: (view: LabView) => void
  onBackHome: () => void
  onOpenCommandPalette?: () => void
  onToggleTheme?: () => void
  resolvedTheme?: ResolvedTheme
  onToggleMotion?: () => void
  reducedMotion?: boolean
}

const FEATURED_FALLBACK_TOOLS: readonly LabToolId[] = [
  'pipeline',
  'kubernetes',
  'terminal',
  'aws-cost',
]

function isPlainLeftClick(e: MouseEvent<HTMLAnchorElement>): boolean {
  return !(e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0)
}

export function LabInvalidRoute({
  invalidPath,
  onSelectView,
  onBackHome,
  onOpenCommandPalette,
  onToggleTheme,
  resolvedTheme,
  onToggleMotion,
  reducedMotion,
}: LabInvalidRouteProps) {
  return (
    <LabLayout
      activeView="home"
      title="Lab route not found"
      subtitle="That Engineering Lab path does not match an available simulation environment."
      onSelectView={onSelectView}
      onBackHome={onBackHome}
      onOpenCommandPalette={onOpenCommandPalette}
      onToggleTheme={onToggleTheme}
      resolvedTheme={resolvedTheme}
      onToggleMotion={onToggleMotion}
      reducedMotion={reducedMotion}
    >
      <div className="max-w-[68ch] rounded-lg border border-[var(--lab-border)] bg-[var(--lab-surface)] p-5 sm:p-7">
        <div className="flex items-start gap-3">
          <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-md border border-[var(--lab-border)] bg-[var(--lab-raised)] text-[var(--lab-warning)]">
            <Compass className="h-5 w-5" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <p className="font-mono text-[11px] uppercase tracking-[0.06em] text-[var(--lab-text-muted)]">
              Invalid lab path
            </p>
            <p className="mt-1 font-sans text-[15px] leading-[1.6] text-[var(--lab-text)]">
              Choose one of the browser-local environments below, or return to the portfolio homepage.
            </p>
            {invalidPath && (
              <p className="mt-3 break-all rounded-md border border-[var(--lab-border)] bg-[var(--lab-canvas)] px-3 py-2 font-mono text-[12px] text-[var(--lab-text-secondary)]">
                Requested: <code className="text-[var(--lab-text)]">{invalidPath}</code>
              </p>
            )}
          </div>
        </div>

        <div className="mt-6 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          <a
            href="/lab"
            onClick={(e) => {
              if (!isPlainLeftClick(e)) return
              e.preventDefault()
              onSelectView('home')
            }}
            className="inline-flex min-h-[44px] items-center gap-2.5 rounded-md border border-[var(--lab-border)] bg-[var(--lab-raised)] px-4 font-sans text-[14px] font-medium text-[var(--lab-text)] transition-colors hover:border-[var(--lab-vermilion)] hover:text-[var(--lab-vermilion)]"
          >
            <LabToolIcon iconKey="home" className="h-4 w-4 shrink-0 text-[var(--lab-vermilion)]" />
            Lab Overview
          </a>

          {FEATURED_FALLBACK_TOOLS.map((toolId) => {
            const tool = getLabToolById(toolId)
            return (
              <a
                key={tool.id}
                href={getLabRoute(tool.id)}
                onClick={(e) => {
                  if (!isPlainLeftClick(e)) return
                  e.preventDefault()
                  onSelectView(tool.id)
                }}
                className="inline-flex min-h-[44px] items-center gap-2.5 rounded-md border border-[var(--lab-border)] bg-[var(--lab-raised)] px-4 font-sans text-[14px] font-medium text-[var(--lab-text)] transition-colors hover:border-[var(--lab-accent)]"
              >
                <span style={{ color: tool.accentVar }} className="shrink-0">
                  <LabToolIcon iconKey={tool.iconKey} className="h-4 w-4" />
                </span>
                {tool.name}
              </a>
            )
          })}

          <a
            href="/"
            onClick={(e) => {
              if (!isPlainLeftClick(e)) return
              e.preventDefault()
              onBackHome()
            }}
            className="inline-flex min-h-[44px] items-center gap-2.5 rounded-md border border-[var(--lab-border)] bg-[var(--lab-canvas)] px-4 font-sans text-[14px] font-medium text-[var(--lab-text-secondary)] transition-colors hover:border-[var(--lab-vermilion)] hover:text-[var(--lab-text)]"
          >
            <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden="true" />
            Back to Portfolio
          </a>
        </div>
      </div>
    </LabLayout>
  )
}
