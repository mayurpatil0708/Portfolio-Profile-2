import { Component, type ErrorInfo, type ReactNode } from 'react'
import { AlertTriangle, Home, RotateCcw } from 'lucide-react'

export interface RouteErrorBoundaryProps {
  children: ReactNode
  routeLabel?: string
  onReturnHome?: () => void
  onReset?: () => void
  lightPaper?: boolean
  mainId?: string
}

interface RouteErrorBoundaryState {
  hasError: boolean
  errorMessage: string
}

export class RouteErrorBoundary extends Component<
  RouteErrorBoundaryProps,
  RouteErrorBoundaryState
> {
  state: RouteErrorBoundaryState = {
    hasError: false,
    errorMessage: '',
  }

  static getDerivedStateFromError(error: Error): RouteErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error.message || 'An unexpected rendering error occurred.',
    }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('RouteErrorBoundary caught error:', error, info)
  }

  private handleRetry = () => {
    this.setState({ hasError: false, errorMessage: '' })
    this.props.onReset?.()
  }

  private handleReturnHome = () => {
    this.setState({ hasError: false, errorMessage: '' })
    if (this.props.onReturnHome) {
      this.props.onReturnHome()
      return
    }
    if (typeof window !== 'undefined') {
      window.location.assign('/')
    }
  }

  render() {
    if (!this.state.hasError) {
      return this.props.children
    }

    const { routeLabel, lightPaper = false, mainId } = this.props
    const heading = routeLabel ? `Unable to load ${routeLabel}` : 'Unable to load this view'

    return (
      <main
        id={mainId}
        tabIndex={mainId ? -1 : undefined}
        role="alert"
        className={
          lightPaper
            ? 'min-h-[70vh] bg-[#E6E2D8] py-16 text-[#1A1B18] outline-none'
            : 'min-h-[70vh] bg-[var(--bg-primary)] py-16 text-[var(--text-primary)] outline-none'
        }
      >
        <div className="atlas-container max-w-2xl">
          <div
            className={
              lightPaper
                ? 'rounded-lg border border-[#D0CCC0] bg-white p-6 shadow-sm sm:p-8'
                : 'rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6 sm:p-8'
            }
          >
            <div className="flex items-start gap-3">
              <span
                className={
                  lightPaper
                    ? 'inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-md border border-[#D0CCC0] bg-[#F5F3EC] text-[#C43E22]'
                    : 'inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-md border border-[var(--border-hairline)] bg-[var(--bg-elevated)] text-[var(--accent-signal)]'
                }
              >
                <AlertTriangle className="h-5 w-5" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p
                  className={
                    lightPaper
                      ? 'font-mono text-[11px] uppercase tracking-[0.08em] text-[#4B4C45]'
                      : 'font-mono text-[11px] uppercase tracking-[0.08em] text-[var(--text-muted)]'
                  }
                >
                  Route recovery
                </p>
                <h1 className="mt-1 font-display text-2xl font-bold tracking-tight sm:text-3xl">
                  {heading}
                </h1>
                <p
                  className={
                    lightPaper
                      ? 'mt-2 font-sans text-[14.5px] leading-[1.6] text-[#4B4C45]'
                      : 'mt-2 font-sans text-[14.5px] leading-[1.6] text-[var(--text-secondary)]'
                  }
                >
                  A transient chunk or view error interrupted rendering. You can retry loading this
                  route or return to the portfolio homepage.
                </p>
                {this.state.errorMessage && (
                  <p
                    className={
                      lightPaper
                        ? 'mt-3 break-words rounded border border-[#D0CCC0] bg-[#F8F7F3] px-3 py-2 font-mono text-[12px] text-[#4B4C45]'
                        : 'mt-3 break-words rounded border border-[var(--border-hairline)] bg-[var(--bg-primary)] px-3 py-2 font-mono text-[12px] text-[var(--text-secondary)]'
                    }
                  >
                    {this.state.errorMessage}
                  </p>
                )}
              </div>
            </div>

            <div className="mt-6 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={this.handleRetry}
                className={
                  lightPaper
                    ? 'inline-flex min-h-[44px] items-center gap-2 rounded-md bg-[#1A1B18] px-5 font-sans text-[14px] font-medium text-white transition-colors hover:bg-[#C43E22]'
                    : 'inline-flex min-h-[44px] items-center gap-2 rounded-md bg-[var(--accent-signal)] px-5 font-sans text-[14px] font-medium text-[var(--accent-on-signal)] transition-opacity hover:opacity-90'
                }
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
                <span>Retry</span>
              </button>

              <button
                type="button"
                onClick={this.handleReturnHome}
                className={
                  lightPaper
                    ? 'inline-flex min-h-[44px] items-center gap-2 rounded-md border border-[#1A1B18] bg-white px-5 font-sans text-[14px] font-medium text-[#1A1B18] transition-colors hover:border-[#C43E22] hover:text-[#C43E22]'
                    : 'inline-flex min-h-[44px] items-center gap-2 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-5 font-sans text-[14px] font-medium text-[var(--text-primary)] transition-colors hover:border-[var(--accent-signal)]'
                }
              >
                <Home className="h-4 w-4" aria-hidden="true" />
                <span>Return Home</span>
              </button>
            </div>
          </div>
        </div>
      </main>
    )
  }
}

export default RouteErrorBoundary
