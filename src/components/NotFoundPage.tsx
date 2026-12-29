import type { MouseEvent } from 'react'
import { Compass, FolderGit2, Home, Terminal } from 'lucide-react'
import type { LabView } from '../types/portfolio'

export interface NotFoundPageProps {
  pathname: string
  onNavigateHome: (sectionHash?: string) => void
  onOpenLab: (view?: LabView) => void
}

function isPlainLeftClick(e: MouseEvent<HTMLAnchorElement>): boolean {
  return !(e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0)
}

export function NotFoundPage({
  pathname,
  onNavigateHome,
  onOpenLab,
}: NotFoundPageProps) {
  const isWorkRoute = pathname.startsWith('/work/')

  return (
    <main
      id="main-content"
      tabIndex={-1}
      className="min-h-[75vh] bg-[var(--bg-primary)] py-20 text-[var(--text-primary)] outline-none"
    >
      <div className="atlas-container max-w-2xl">
        <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6 sm:p-8">
          <div className="flex items-start gap-3">
            <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-md border border-[var(--border-hairline)] bg-[var(--bg-elevated)] text-[var(--accent-signal)]">
              <Compass className="h-5 w-5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="font-mono text-[11px] uppercase tracking-[0.08em] text-[var(--text-muted)]">
                404 · Route not found
              </p>
              <h1 className="mt-1 font-display text-3xl font-bold tracking-tight sm:text-4xl">
                {isWorkRoute ? 'Project not found' : 'Page not found'}
              </h1>
              <p className="atlas-prose mt-3 text-[var(--text-secondary)]">
                {isWorkRoute
                  ? 'The requested route does not match one of the active case studies in this portfolio.'
                  : 'No portfolio page, case study, or Engineering Lab environment matches this path.'}
              </p>
              {pathname && (
                <p className="mt-3 break-all rounded-md border border-[var(--border-hairline)] bg-[var(--bg-primary)] px-3 py-2 font-mono text-[12px] text-[var(--text-secondary)]">
                  Requested: <code className="text-[var(--text-primary)]">{pathname}</code>
                </p>
              )}
            </div>
          </div>

          <div className="mt-6 flex flex-wrap items-center gap-3">
            <a
              href="/"
              onClick={(e) => {
                if (!isPlainLeftClick(e)) return
                e.preventDefault()
                onNavigateHome('#top')
              }}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-md bg-[var(--accent-signal)] px-5 font-sans text-[14px] font-medium text-[var(--accent-on-signal)] transition-opacity hover:opacity-90"
            >
              <Home className="h-4 w-4" aria-hidden="true" />
              <span>Home</span>
            </a>

            <a
              href="/#work"
              onClick={(e) => {
                if (!isPlainLeftClick(e)) return
                e.preventDefault()
                onNavigateHome('#work')
              }}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-5 font-sans text-[14px] font-medium text-[var(--text-primary)] transition-colors hover:border-[var(--accent-signal)]"
            >
              <FolderGit2 className="h-4 w-4" aria-hidden="true" />
              <span>Return to projects</span>
            </a>

            <a
              href="/lab"
              onClick={(e) => {
                if (!isPlainLeftClick(e)) return
                e.preventDefault()
                onOpenLab('home')
              }}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-5 font-sans text-[14px] font-medium text-[var(--text-primary)] transition-colors hover:border-[var(--accent-signal)]"
            >
              <Terminal className="h-4 w-4" aria-hidden="true" />
              <span>Engineering Lab</span>
            </a>
          </div>
        </div>
      </div>
    </main>
  )
}

export default NotFoundPage
