import { useEffect, useId, useRef, useState } from 'react'
import { Check, Copy, FileText, Link2, Share2 } from 'lucide-react'
import type { AwsSectionMode } from '../types/portfolio'

interface ShareControlProps {
  projectSlug: string
  projectTitle: string
  selectedNode?: string
  awsMode?: AwsSectionMode
  tourStep?: number
  showArchitecturePdfOption?: boolean
}

async function writeClipboard(text: string): Promise<boolean> {
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text)
      return true
    }
  } catch {
    // Fall through to execCommand fallback
  }

  try {
    const textarea = document.createElement('textarea')
    textarea.value = text
    textarea.setAttribute('readonly', '')
    textarea.style.position = 'fixed'
    textarea.style.top = '-9999px'
    document.body.appendChild(textarea)
    textarea.select()
    const ok = document.execCommand('copy')
    document.body.removeChild(textarea)
    return ok
  } catch {
    return false
  }
}

export function buildCaseStudyShareUrl(options: {
  origin: string
  projectSlug: string
  selectedNode?: string
  awsMode?: AwsSectionMode
  tourStep?: number
  hash?: string
}): string {
  const params = new URLSearchParams()
  if (options.selectedNode) {
    params.set('node', options.selectedNode)
  }
  if (options.projectSlug === 'three-tier-aws' && options.awsMode && options.awsMode !== 'request') {
    params.set('mode', options.awsMode)
  }
  if (typeof options.tourStep === 'number' && options.tourStep >= 1) {
    params.set('tour', String(options.tourStep))
  }
  const qs = params.toString()
  const hash = options.hash ? (options.hash.startsWith('#') ? options.hash : `#${options.hash}`) : ''
  return `${options.origin}/work/${encodeURIComponent(options.projectSlug)}${qs ? `?${qs}` : ''}${hash}`
}

export function ShareControl({
  projectSlug,
  projectTitle,
  selectedNode,
  awsMode,
  tourStep,
  showArchitecturePdfOption = false,
}: ShareControlProps) {
  const [open, setOpen] = useState(false)
  const [statusMessage, setStatusMessage] = useState<string | null>(null)
  const containerRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const menuId = useId()

  const origin = typeof window !== 'undefined' ? window.location.origin : ''
  const currentUrl = buildCaseStudyShareUrl({
    origin,
    projectSlug,
    selectedNode,
    awsMode,
    tourStep,
  })
  const noteUrl = buildCaseStudyShareUrl({
    origin,
    projectSlug,
    selectedNode,
    awsMode,
    tourStep,
    hash: '#engineering-note',
  })
  const pdfUrl = `${origin}/Mayur-Patil-Three-Tier-AWS-Architecture.pdf`

  useEffect(() => {
    if (!statusMessage) return
    const timer = window.setTimeout(() => setStatusMessage(null), 2600)
    return () => window.clearTimeout(timer)
  }, [statusMessage])

  useEffect(() => {
    if (!open) return

    const onPointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false)
      }
    }

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        setOpen(false)
        triggerRef.current?.focus()
      }
    }

    document.addEventListener('mousedown', onPointerDown)
    window.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('mousedown', onPointerDown)
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [open])

  const shareOrCopy = async (url: string, label: string, shareTitle: string) => {
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: shareTitle,
          text: `${projectTitle} — Mayur Patil`,
          url,
        })
        setStatusMessage(`Shared ${label}`)
        setOpen(false)
        return
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') {
          return
        }
        // Otherwise fall back to clipboard copy
      }
    }

    const copied = await writeClipboard(url)
    setStatusMessage(copied ? `Copied ${label}` : `Copy unavailable — ${url}`)
    setOpen(false)
  }

  const copyOnly = async (url: string, label: string) => {
    const copied = await writeClipboard(url)
    setStatusMessage(copied ? `Copied ${label}` : `Copy unavailable — ${url}`)
    setOpen(false)
  }

  return (
    <div ref={containerRef} className="relative inline-flex items-center gap-2">
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-controls={menuId}
        aria-haspopup="menu"
        className="inline-flex min-h-[44px] items-center gap-2 border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 font-sans text-[13.5px] font-medium text-[var(--text-primary)] transition-colors duration-150 hover:border-[var(--accent-signal)] hover:text-[var(--accent-signal)]"
      >
        <Share2 className="h-4 w-4" aria-hidden="true" />
        Share
      </button>

      <span
        role="status"
        aria-live="polite"
        className={
          statusMessage
            ? 'inline-flex min-h-[36px] items-center gap-1.5 border border-[var(--accent-healthy)] bg-[var(--bg-elevated)] px-2.5 font-mono text-[11.5px] text-[var(--accent-healthy)]'
            : 'sr-only'
        }
      >
        {statusMessage && (
          <>
            <Check className="h-3.5 w-3.5" aria-hidden="true" />
            {statusMessage}
          </>
        )}
      </span>

      {open && (
        <div
          id={menuId}
          role="menu"
          aria-label="Share current view"
          className="absolute right-0 top-full z-30 mt-2 w-[300px] max-w-[90vw] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-2 shadow-xl"
        >
          <div className="border-b border-[var(--border-hairline)] px-2.5 py-2">
            <div className="font-mono text-[10.5px] uppercase tracking-[0.06em] text-[var(--text-secondary)]">
              Context-aware link
            </div>
            <div className="mt-1 truncate font-mono text-[11px] text-[var(--text-primary)]">
              {currentUrl}
            </div>
          </div>

          <div className="mt-1.5 flex flex-col gap-1">
            <button
              type="button"
              role="menuitem"
              onClick={() => shareOrCopy(currentUrl, 'current view link', `${projectTitle} — Mayur Patil`)}
              className="flex min-h-[44px] w-full items-center gap-2.5 px-2.5 text-left font-sans text-[13.5px] text-[var(--text-primary)] transition-colors duration-150 hover:bg-[var(--bg-elevated)] hover:text-[var(--accent-signal)]"
            >
              <Link2 className="h-4 w-4 shrink-0 text-[var(--accent-signal)]" aria-hidden="true" />
              <span>
                <span className="block font-medium">Share current view</span>
                <span className="block font-mono text-[10.5px] text-[var(--text-secondary)]">
                  Preserves node{awsMode && awsMode !== 'request' ? `, mode (${awsMode})` : ''}
                  {tourStep ? `, tour #${tourStep}` : ''}
                </span>
              </span>
            </button>

            <button
              type="button"
              role="menuitem"
              onClick={() => copyOnly(noteUrl, 'engineering note link')}
              className="flex min-h-[44px] w-full items-center gap-2.5 px-2.5 text-left font-sans text-[13.5px] text-[var(--text-primary)] transition-colors duration-150 hover:bg-[var(--bg-elevated)] hover:text-[var(--accent-signal)]"
            >
              <Copy className="h-4 w-4 shrink-0 text-[var(--accent-steel)]" aria-hidden="true" />
              <span>
                <span className="block font-medium">Copy #engineering-note link</span>
                <span className="block font-mono text-[10.5px] text-[var(--text-secondary)]">
                  Jumps straight to architecture rationale
                </span>
              </span>
            </button>

            {showArchitecturePdfOption && (
              <button
                type="button"
                role="menuitem"
                onClick={() =>
                  shareOrCopy(pdfUrl, 'Architecture PDF link', `${projectTitle} Architecture Sheet (PDF)`)
                }
                className="flex min-h-[44px] w-full items-center gap-2.5 px-2.5 text-left font-sans text-[13.5px] text-[var(--text-primary)] transition-colors duration-150 hover:bg-[var(--bg-elevated)] hover:text-[var(--accent-signal)]"
              >
                <FileText className="h-4 w-4 shrink-0 text-[var(--accent-signal)]" aria-hidden="true" />
                <span>
                  <span className="block font-medium">Share Architecture PDF</span>
                  <span className="block font-mono text-[10.5px] text-[var(--text-secondary)]">
                    /Mayur-Patil-Three-Tier-AWS-Architecture.pdf
                  </span>
                </span>
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
