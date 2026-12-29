import { useEffect, useMemo, useRef, useState } from 'react'
import { AlertTriangle, Check, Copy, Download, Printer, Share2, X } from 'lucide-react'
import type { LabView } from '../../types/portfolio'
import {
  SHARE_SELF_REPORTED_DISCLAIMER,
  buildShareSummary,
  encodeShareSummaryUrl,
  formatShareSummaryText,
  serializeShareSummaryJson,
  type ShareSummaryInput,
  type ShareSummaryV1,
} from './shared/summaryShare'

export interface ShareSummaryModalProps {
  open: boolean
  mode: 'export' | 'imported'
  input?: ShareSummaryInput | null
  importedSummary?: ShareSummaryV1 | null
  importError?: string | null
  basePath?: string
  onClose: () => void
  onTryScenario?: (targetView: LabView) => void
}

function downloadJson(filename: string, content: string): void {
  const blob = new Blob([content], { type: 'application/json;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  URL.revokeObjectURL(url)
}

function resolveScenarioView(summary: ShareSummaryV1): LabView {
  switch (summary.source) {
    case 'aws-cost':
      return 'aws-cost'
    case 'architecture':
      return 'architecture'
    case 'incident':
      return 'challenges'
    case 'demo':
      return 'pipeline'
    default:
      return 'kubernetes'
  }
}

export function ShareSummaryModal({
  open,
  mode,
  input,
  importedSummary,
  importError,
  basePath = '/lab',
  onClose,
  onTryScenario,
}: ShareSummaryModalProps) {
  const closeBtnRef = useRef<HTMLButtonElement>(null)
  const [feedback, setFeedback] = useState<string | null>(null)
  const [copyError, setCopyError] = useState<string | null>(null)

  useEffect(() => {
    if (!open) return
    setFeedback(null)
    setCopyError(null)
    const timer = window.setTimeout(() => closeBtnRef.current?.focus(), 0)
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        onClose()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.clearTimeout(timer)
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [open, onClose])

  const summary = useMemo<ShareSummaryV1 | null>(() => {
    if (mode === 'imported') return importedSummary ?? null
    if (!input) return null
    return buildShareSummary(input)
  }, [mode, importedSummary, input])

  const encoded = useMemo(() => {
    if (!summary) return null
    const origin = typeof window !== 'undefined' ? window.location.origin : ''
    return encodeShareSummaryUrl(summary, basePath, origin)
  }, [summary, basePath])

  if (!open) return null

  const jsonContent = summary ? serializeShareSummaryJson(summary) : ''
  const textContent = summary ? formatShareSummaryText(summary) : ''

  const handleCopy = async (value: string, label: string) => {
    setCopyError(null)
    try {
      if (!navigator.clipboard || typeof navigator.clipboard.writeText !== 'function') {
        throw new Error('Clipboard API unavailable')
      }
      await navigator.clipboard.writeText(value)
      setFeedback(`${label} copied`)
      window.setTimeout(() => setFeedback(null), 2600)
    } catch {
      setCopyError(`Could not access clipboard. Select and copy manually or download JSON.`)
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 print:static print:bg-transparent print:p-0"
      role="dialog"
      aria-modal="true"
      aria-labelledby="share-summary-heading"
    >
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-[var(--lab-border)] bg-[var(--lab-surface)] p-5 text-[var(--lab-text)] shadow-2xl sm:p-6 print:max-h-none print:border-0 print:shadow-none">
        <div className="flex items-start justify-between gap-3 border-b border-[var(--lab-border)] pb-3">
          <div>
            <div className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--lab-k8s-blue)]">
              <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                {mode === 'imported'
                  ? 'Shared read-only simulation result'
                  : 'Share simulation summary'}
              </span>
            </div>
            <h2
              id="share-summary-heading"
              className="mt-1 font-display text-[22px] font-bold tracking-[-0.02em]"
            >
              {importError ? 'Unable to open shared summary' : summary?.scenarioLabel ?? 'Summary'}
            </h2>
          </div>
          <button
            ref={closeBtnRef}
            type="button"
            onClick={onClose}
            aria-label="Close summary dialog"
            className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-md border border-[var(--lab-border)] bg-[var(--lab-raised)] text-[var(--lab-text)] print:hidden"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {importError ? (
          <div className="mt-4 space-y-4">
            <div className="flex items-start gap-2 rounded-lg border border-[var(--lab-error)]/40 bg-[color-mix(in_srgb,var(--lab-error)_10%,transparent)] p-3.5 text-[13.5px] text-[var(--lab-error)]">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{importError}</span>
            </div>
            <p className="font-sans text-[13.5px] text-[var(--lab-text-secondary)]">
              No local progress was modified and no simulation was started. You can close this
              notice and continue working normally.
            </p>
            <button
              type="button"
              onClick={onClose}
              className="inline-flex min-h-[42px] items-center rounded-md bg-[var(--lab-k8s-blue)] px-4 font-sans text-[13.5px] font-semibold text-[#080D16]"
            >
              Close
            </button>
          </div>
        ) : summary ? (
          <div className="mt-4 space-y-4">
            <div className="rounded-lg border border-[var(--lab-warning)]/40 bg-[color-mix(in_srgb,var(--lab-warning)_10%,transparent)] px-3 py-2 font-mono text-[11.5px] text-[var(--lab-warning)]">
              {SHARE_SELF_REPORTED_DISCLAIMER}
            </div>

            {mode === 'imported' ? (
              <p className="font-sans text-[13px] text-[var(--lab-text-secondary)]">
                Viewing this read-only link does not execute commands, alter your saved lab state,
                or award challenge completion.
              </p>
            ) : null}

            <dl className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <div className="rounded-md border border-[var(--lab-border)] bg-[var(--lab-canvas)] p-3">
                <dt className="font-mono text-[10.5px] uppercase text-[var(--lab-text-muted)]">
                  Source / Timestamp
                </dt>
                <dd className="mt-1 font-mono text-[12.5px] text-[var(--lab-text)]">
                  {summary.source} · {new Date(summary.generatedAt).toLocaleString()}
                </dd>
              </div>
              {summary.architectureId ? (
                <div className="rounded-md border border-[var(--lab-border)] bg-[var(--lab-canvas)] p-3">
                  <dt className="font-mono text-[10.5px] uppercase text-[var(--lab-text-muted)]">
                    Architecture
                  </dt>
                  <dd className="mt-1 font-mono text-[12.5px] text-[var(--lab-text)]">
                    {summary.architectureId}
                  </dd>
                </div>
              ) : null}
              {summary.region ? (
                <div className="rounded-md border border-[var(--lab-border)] bg-[var(--lab-canvas)] p-3">
                  <dt className="font-mono text-[10.5px] uppercase text-[var(--lab-text-muted)]">
                    Region
                  </dt>
                  <dd className="mt-1 font-mono text-[12.5px] text-[var(--lab-text)]">
                    {summary.region}
                  </dd>
                </div>
              ) : null}
              {typeof summary.monthlyCostUsd === 'number' ? (
                <div className="rounded-md border border-[var(--lab-border)] bg-[var(--lab-canvas)] p-3">
                  <dt className="font-mono text-[10.5px] uppercase text-[var(--lab-text-muted)]">
                    Illustrative estimate
                  </dt>
                  <dd className="mt-1 font-mono text-[12.5px] tabular-nums text-[var(--lab-text)]">
                    ${summary.monthlyCostUsd.toFixed(2)}/mo ({summary.currency ?? 'USD'})
                  </dd>
                </div>
              ) : null}
              {summary.pipelineStatus || summary.releaseVersion ? (
                <div className="rounded-md border border-[var(--lab-border)] bg-[var(--lab-canvas)] p-3">
                  <dt className="font-mono text-[10.5px] uppercase text-[var(--lab-text-muted)]">
                    Pipeline &amp; release
                  </dt>
                  <dd className="mt-1 font-mono text-[12.5px] text-[var(--lab-text)]">
                    {summary.pipelineStatus ?? '—'}{' '}
                    {summary.releaseVersion ? `(${summary.releaseVersion})` : ''}
                  </dd>
                </div>
              ) : null}
              {typeof summary.readyReplicas === 'number' ||
              typeof summary.desiredReplicas === 'number' ? (
                <div className="rounded-md border border-[var(--lab-border)] bg-[var(--lab-canvas)] p-3">
                  <dt className="font-mono text-[10.5px] uppercase text-[var(--lab-text-muted)]">
                    Cluster replicas
                  </dt>
                  <dd className="mt-1 font-mono text-[12.5px] tabular-nums text-[var(--lab-text)]">
                    {summary.readyReplicas ?? 0}/{summary.desiredReplicas ?? 0} ready
                  </dd>
                </div>
              ) : null}
              {summary.incidentOutcome ? (
                <div className="rounded-md border border-[var(--lab-border)] bg-[var(--lab-canvas)] p-3 sm:col-span-2">
                  <dt className="font-mono text-[10.5px] uppercase text-[var(--lab-text-muted)]">
                    Incident outcome
                  </dt>
                  <dd className="mt-1 font-sans text-[13px] text-[var(--lab-text)]">
                    {summary.incidentOutcome}
                    {typeof summary.ttrSec === 'number' ? ` · Simulated TTR: ${summary.ttrSec}s` : ''}
                  </dd>
                </div>
              ) : null}
              {typeof summary.completedChallengeCount === 'number' ? (
                <div className="rounded-md border border-[var(--lab-border)] bg-[var(--lab-canvas)] p-3">
                  <dt className="font-mono text-[10.5px] uppercase text-[var(--lab-text-muted)]">
                    Self-reported challenges
                  </dt>
                  <dd className="mt-1 font-mono text-[12.5px] tabular-nums text-[var(--lab-text)]">
                    {summary.completedChallengeCount} completed
                  </dd>
                </div>
              ) : null}
              {summary.pricingNote ? (
                <div className="rounded-md border border-[var(--lab-border)] bg-[var(--lab-canvas)] p-3 sm:col-span-2">
                  <dt className="font-mono text-[10.5px] uppercase text-[var(--lab-text-muted)]">
                    Pricing assumptions
                  </dt>
                  <dd className="mt-1 font-sans text-[12.5px] text-[var(--lab-text-secondary)]">
                    {summary.pricingNote}
                  </dd>
                </div>
              ) : null}
            </dl>

            <pre className="max-h-40 overflow-auto rounded-md border border-[var(--lab-border)] bg-[var(--lab-canvas)] p-3 font-mono text-[11px] leading-[1.45] text-[var(--lab-text-secondary)]">
              {textContent}
            </pre>

            {feedback ? (
              <div
                role="status"
                aria-live="polite"
                className="inline-flex items-center gap-1.5 font-mono text-[12px] text-[var(--lab-healthy)]"
              >
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                {feedback}
              </div>
            ) : null}
            {copyError ? (
              <div
                role="alert"
                className="font-mono text-[12px] text-[var(--lab-warning)]"
              >
                {copyError}
              </div>
            ) : null}
            {encoded && !encoded.ok ? (
              <div className="rounded border border-[var(--lab-warning)]/40 bg-[color-mix(in_srgb,var(--lab-warning)_10%,transparent)] px-3 py-2 font-mono text-[11.5px] text-[var(--lab-warning)]">
                Summary exceeds the URL fragment safety cap ({encoded.byteLength} bytes). Use
                Download JSON below.
              </div>
            ) : null}

            <div className="flex flex-wrap items-center gap-2 border-t border-[var(--lab-border)] pt-4 print:hidden">
              {mode === 'imported' && onTryScenario ? (
                <button
                  type="button"
                  onClick={() => {
                    onClose()
                    onTryScenario(resolveScenarioView(summary))
                  }}
                  className="inline-flex min-h-[42px] items-center rounded-md bg-[var(--lab-k8s-blue)] px-4 font-sans text-[13.5px] font-semibold text-[#080D16]"
                >
                  Try this scenario
                </button>
              ) : null}
              {encoded?.ok ? (
                <button
                  type="button"
                  onClick={() => handleCopy(encoded.url, 'Share link')}
                  className="inline-flex min-h-[42px] items-center gap-1.5 rounded-md border border-[var(--lab-k8s-blue)]/50 bg-[var(--lab-raised)] px-3.5 font-sans text-[13px] font-medium text-[var(--lab-text)]"
                >
                  <Copy className="h-4 w-4" aria-hidden="true" />
                  Copy link
                </button>
              ) : null}
              <button
                type="button"
                onClick={() => handleCopy(textContent, 'Summary text')}
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-md border border-[var(--lab-border)] bg-[var(--lab-surface)] px-3.5 font-sans text-[13px] text-[var(--lab-text)]"
              >
                <Copy className="h-4 w-4" aria-hidden="true" />
                Copy text
              </button>
              <button
                type="button"
                onClick={() => downloadJson(`mayur-lab-summary-${summary.source}.json`, jsonContent)}
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-md border border-[var(--lab-border)] bg-[var(--lab-surface)] px-3.5 font-sans text-[13px] text-[var(--lab-text)]"
              >
                <Download className="h-4 w-4" aria-hidden="true" />
                Download JSON
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-md border border-[var(--lab-border)] bg-[var(--lab-surface)] px-3.5 font-sans text-[13px] text-[var(--lab-text)]"
              >
                <Printer className="h-4 w-4" aria-hidden="true" />
                Print
              </button>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  )
}
