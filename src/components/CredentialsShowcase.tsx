import { useCallback, useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Award, BookOpen, ChevronLeft, ChevronRight, Eye, ShieldCheck, X } from 'lucide-react'
import { CREDENTIALS, type CredentialEntry } from '../data/profile'
import type { CredentialsShowcaseProps } from '../types/portfolio'
import { TechIcon } from './TechIcon'

function getCredentialAccent(classification: CredentialEntry['classification']): {
  color: string
  inkColor: string
  badgeLabel: string
  scopeTag: string
} {
  switch (classification) {
    case 'Professional Certification':
      return {
        color: 'var(--accent-signal)',
        inkColor: 'var(--accent-signal-ink)',
        badgeLabel: 'Professional Certification',
        scopeTag: 'Verified exam credential',
      }
    case 'Training Credential':
      return {
        color: 'var(--accent-steel)',
        inkColor: 'var(--accent-steel)',
        badgeLabel: 'Training Credential',
        scopeTag: 'Training · Course completion',
      }
    case 'Developer Credential':
      return {
        color: 'var(--accent-healthy)',
        inkColor: 'var(--accent-healthy)',
        badgeLabel: 'Developer Credential',
        scopeTag: 'Hands-on developer track',
      }
  }
}

function CredentialGlyph({ issuer }: { issuer: string }) {
  if (issuer === 'Postman') {
    return <TechIcon iconSlug="postman" fallbackGlyph="code" label="Postman" size={20} />
  }
  if (issuer === 'Amazon Web Services') {
    return <TechIcon fallbackGlyph="cloud" label="Amazon Web Services" size={20} />
  }
  return <ShieldCheck className="h-5 w-5" aria-hidden="true" />
}

function TypographicPreviewPlate({
  cred,
  index,
  expanded = false,
}: {
  cred: CredentialEntry
  index: number
  expanded?: boolean
}) {
  const { color, inkColor, badgeLabel, scopeTag } = getCredentialAccent(cred.classification)
  const indexCode = `0${index + 1}`

  return (
    <div
      className={`relative overflow-hidden border border-[var(--border-hairline)] bg-[var(--bg-primary)] ${
        expanded ? 'p-6 md:p-8' : 'p-5'
      }`}
    >
      {/* Bespoke Geometric Architectural Backdrop Grid */}
      <svg
        className="pointer-events-none absolute inset-0 h-full w-full opacity-40"
        viewBox="0 0 400 220"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <defs>
          <pattern
            id={`cred-grid-${index}-${expanded ? 'lg' : 'sm'}`}
            width="24"
            height="24"
            patternUnits="userSpaceOnUse"
          >
            <path
              d="M 24 0 L 0 0 0 24"
              fill="none"
              stroke="var(--border-hairline)"
              strokeWidth="0.7"
            />
          </pattern>
        </defs>
        <rect
          width="400"
          height="220"
          fill={`url(#cred-grid-${index}-${expanded ? 'lg' : 'sm'})`}
        />
        <line x1="0" y1="36" x2="400" y2="36" stroke="var(--border-hairline)" strokeWidth="1" />
        <circle cx="354" cy="172" r="44" fill="none" stroke={color} strokeOpacity="0.24" strokeWidth="1" />
        <circle cx="354" cy="172" r="28" fill="none" stroke={color} strokeOpacity="0.32" strokeDasharray="3 3" strokeWidth="1" />
      </svg>

      <div className="relative z-10">
        {/* Top Dossier Header */}
        <div className="flex items-center justify-between gap-2 border-b border-[var(--border-hairline)] pb-3">
          <div className="flex items-center gap-2">
            <span
              className="flex h-7 w-7 shrink-0 items-center justify-center border border-[var(--border-hairline)] bg-[var(--bg-surface)]"
              style={{ color }}
            >
              <CredentialGlyph issuer={cred.issuer} />
            </span>
            <span className="font-mono text-[11.5px] uppercase tracking-[0.12em] text-[var(--text-secondary)]">
              {cred.issuer}
            </span>
          </div>
          <span className="font-mono text-[11.5px] text-[var(--text-secondary)]">
            REF · {indexCode}
          </span>
        </div>

        {/* Typographic Plate Body */}
        <div className={expanded ? 'py-7 md:py-9' : 'py-5'}>
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <span
              className="inline-flex items-center gap-1.5 whitespace-nowrap border px-2.5 py-1 font-mono text-[11px] font-medium uppercase tracking-[0.08em]"
              style={{
                borderColor: color,
                color: inkColor,
                backgroundColor: 'var(--bg-surface)',
              }}
            >
              {cred.classification === 'Training Credential' ? (
                <BookOpen className="h-3 w-3 shrink-0" aria-hidden="true" />
              ) : (
                <Award className="h-3 w-3 shrink-0" aria-hidden="true" />
              )}
              {badgeLabel}
            </span>
            {cred.date && (
              <span className="whitespace-nowrap font-mono text-[11.5px] text-[var(--text-secondary)]">
                {cred.date}
              </span>
            )}
          </div>

          <div
            className={`font-display font-bold tracking-[-0.02em] text-[var(--text-primary)] ${
              expanded ? 'text-[24px] leading-[1.15] md:text-[30px]' : 'text-[19px] leading-[1.2]'
            }`}
          >
            {cred.title}
          </div>

          {expanded && (
            <p className="mt-4 max-w-[58ch] font-sans text-[15.5px] leading-[1.6] text-[var(--text-secondary)]">
              {cred.note}
            </p>
          )}
        </div>

        {/* Bottom Plate Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-hairline)] pt-3 font-mono text-[11px] text-[var(--text-secondary)]">
          <span>{scopeTag}</span>
          <span>Mayur Patil</span>
        </div>
      </div>
    </div>
  )
}

export function CredentialsShowcase({ reducedMotion }: CredentialsShowcaseProps) {
  const [activeIndex, setActiveIndex] = useState<number | null>(null)
  const triggerRefs = useRef<Array<HTMLButtonElement | null>>([])
  const lastTriggerIndexRef = useRef<number | null>(null)
  const dialogRef = useRef<HTMLDivElement | null>(null)
  const closeButtonRef = useRef<HTMLButtonElement | null>(null)

  const closeModal = useCallback(() => {
    const restoreIndex = lastTriggerIndexRef.current
    setActiveIndex(null)
    window.requestAnimationFrame(() => {
      if (restoreIndex !== null) {
        triggerRefs.current[restoreIndex]?.focus()
      }
    })
  }, [])

  const openModal = (index: number) => {
    lastTriggerIndexRef.current = index
    setActiveIndex(index)
  }

  const showPrev = useCallback(() => {
    setActiveIndex((prev) =>
      prev === null ? 0 : (prev - 1 + CREDENTIALS.length) % CREDENTIALS.length,
    )
  }, [])

  const showNext = useCallback(() => {
    setActiveIndex((prev) => (prev === null ? 0 : (prev + 1) % CREDENTIALS.length))
  }, [])

  // Focus management, keyboard navigation, and body scroll lock when modal is open
  useEffect(() => {
    if (activeIndex === null) return

    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    const frame = window.requestAnimationFrame(() => {
      closeButtonRef.current?.focus()
    })

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        closeModal()
        return
      }
      if (e.key === 'ArrowLeft') {
        e.preventDefault()
        showPrev()
        return
      }
      if (e.key === 'ArrowRight') {
        e.preventDefault()
        showNext()
        return
      }
      if (e.key === 'Tab' && dialogRef.current) {
        const focusable = Array.from(
          dialogRef.current.querySelectorAll<HTMLElement>(
            'button:not([disabled]), [href], input, select, textarea, [tabindex]:not([tabindex="-1"])',
          ),
        )
        if (focusable.length === 0) return
        const first = focusable[0]
        const last = focusable[focusable.length - 1]
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault()
          last.focus()
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault()
          first.focus()
        }
      }
    }

    document.addEventListener('keydown', onKeyDown)
    return () => {
      window.cancelAnimationFrame(frame)
      document.body.style.overflow = previousOverflow
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [activeIndex, closeModal, showNext, showPrev])

  const activeCredential = activeIndex !== null ? CREDENTIALS[activeIndex] : null

  return (
    <section
      id="credentials"
      aria-labelledby="credentials-heading"
      className="border-b border-[var(--border-hairline)] py-12 md:py-16"
    >
      <div className="mb-8 flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
        <div>
          <div className="mb-2 font-mono text-[12px] uppercase tracking-[0.14em] text-[var(--text-secondary)]">
            Verified credentials &amp; training
          </div>
          <h3
            id="credentials-heading"
            className="font-display text-[26px] font-bold tracking-[-0.02em] text-[var(--text-primary)] md:text-[30px]"
          >
            Credentials
          </h3>
        </div>
        <p className="max-w-[52ch] font-sans text-[14.5px] leading-[1.55] text-[var(--text-secondary)]">
          Exam certifications and training completions are explicitly classified so professional
          certifications and foundational training remain distinct.
        </p>
      </div>

      {/* 1-col through tablet (768px) to prevent badge wrapping; 3-col on desktop (1024px+) */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {CREDENTIALS.map((cred, index) => {
          const { badgeLabel, inkColor } = getCredentialAccent(cred.classification)
          return (
            <article
              key={cred.title}
              className="flex flex-col justify-between border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5"
            >
              <div>
                <TypographicPreviewPlate cred={cred} index={index} />

                <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
                  <span
                    className="inline-flex items-center gap-1.5 whitespace-nowrap font-sans text-[13px] font-semibold"
                    style={{ color: inkColor }}
                  >
                    {cred.classification === 'Training Credential' ? 'Training · ' : ''}
                    {badgeLabel}
                  </span>
                  {cred.date && (
                    <span className="whitespace-nowrap font-mono text-[12px] text-[var(--text-secondary)]">
                      {cred.date}
                    </span>
                  )}
                </div>

                <p className="mt-2.5 font-sans text-[14.5px] leading-[1.55] text-[var(--text-secondary)]">
                  {cred.note}
                </p>
              </div>

              <div className="mt-5 border-t border-[var(--border-hairline)] pt-4">
                <button
                  ref={(el) => {
                    triggerRefs.current[index] = el
                  }}
                  type="button"
                  onClick={() => openModal(index)}
                  className="inline-flex min-h-[44px] w-full items-center justify-between gap-2 border border-[var(--border-hairline)] bg-[var(--bg-primary)] px-4 py-2 font-sans text-[14px] font-medium text-[var(--text-primary)] transition-colors hover:border-[var(--accent-signal)] hover:bg-[var(--bg-elevated)]"
                >
                  <span>Inspect credential</span>
                  <Eye className="h-4 w-4 text-[var(--text-secondary)]" aria-hidden="true" />
                </button>
              </div>
            </article>
          )
        })}
      </div>

      {/* Accessible Full-Screen Credential Viewer Modal */}
      <AnimatePresence>
        {activeCredential && activeIndex !== null && (
          <motion.div
            key="credential-viewer-backdrop"
            initial={reducedMotion ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={reducedMotion ? undefined : { opacity: 0 }}
            transition={{ duration: reducedMotion ? 0 : 0.16 }}
            onClick={(e) => {
              if (e.target === e.currentTarget) closeModal()
            }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm md:p-8"
          >
            <motion.div
              ref={dialogRef}
              role="dialog"
              aria-modal="true"
              aria-labelledby="credential-modal-title"
              initial={reducedMotion ? false : { opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={reducedMotion ? undefined : { opacity: 0, y: 8 }}
              transition={{ duration: reducedMotion ? 0 : 0.2 }}
              className="relative max-h-[92vh] w-full max-w-3xl overflow-y-auto border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 text-[var(--text-primary)] shadow-2xl md:p-8"
            >
              {/* Modal Top Bar */}
              <div className="mb-6 flex items-start justify-between gap-4 border-b border-[var(--border-hairline)] pb-4">
                <div className="min-w-0 flex-1">
                  <div className="font-mono text-[11.5px] uppercase tracking-[0.14em] text-[var(--text-secondary)]">
                    Credential Dossier · {activeIndex + 1} of {CREDENTIALS.length}
                  </div>
                  <h4
                    id="credential-modal-title"
                    className="mt-1 font-display text-[20px] font-bold tracking-[-0.01em] text-[var(--text-primary)] md:text-[22px]"
                  >
                    {activeCredential.title}
                  </h4>
                </div>

                <button
                  ref={closeButtonRef}
                  type="button"
                  onClick={closeModal}
                  aria-label="Close credential viewer"
                  className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center gap-2 border border-[var(--border-hairline)] bg-[var(--bg-primary)] px-3.5 font-sans text-[13.5px] font-medium text-[var(--text-primary)] transition-colors hover:border-[var(--accent-signal)] hover:bg-[var(--bg-elevated)]"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                  <span>Close</span>
                </button>
              </div>

              {/* Expanded Typographic Preview Plate */}
              <TypographicPreviewPlate cred={activeCredential} index={activeIndex} expanded />

              {/* Classification Clarification & Metadata */}
              <div className="mt-5 grid grid-cols-1 gap-4 border border-[var(--border-hairline)] bg-[var(--bg-primary)] p-4 sm:grid-cols-3">
                <div>
                  <div className="font-mono text-[11px] uppercase tracking-[0.1em] text-[var(--text-secondary)]">
                    Issuer
                  </div>
                  <div className="mt-1 font-sans text-[14.5px] font-medium text-[var(--text-primary)]">
                    {activeCredential.issuer}
                  </div>
                </div>
                <div>
                  <div className="font-mono text-[11px] uppercase tracking-[0.1em] text-[var(--text-secondary)]">
                    Classification
                  </div>
                  <div className="mt-1 font-sans text-[14.5px] font-medium text-[var(--text-primary)]">
                    {activeCredential.classification === 'Training Credential'
                      ? 'Training (Training Credential)'
                      : activeCredential.classification}
                  </div>
                </div>
                <div>
                  <div className="font-mono text-[11px] uppercase tracking-[0.1em] text-[var(--text-secondary)]">
                    Recorded Date
                  </div>
                  <div className="mt-1 font-sans text-[14.5px] font-medium text-[var(--text-primary)]">
                    {activeCredential.date ?? 'Recorded without issue date'}
                  </div>
                </div>
              </div>

              {/* Prev / Next Cycling Footer */}
              <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-hairline)] pt-5">
                <button
                  type="button"
                  onClick={showPrev}
                  className="inline-flex min-h-[44px] items-center gap-2 border border-[var(--border-hairline)] bg-[var(--bg-primary)] px-4 py-2 font-sans text-[14px] font-medium text-[var(--text-primary)] transition-colors hover:border-[var(--accent-signal)] hover:bg-[var(--bg-elevated)]"
                >
                  <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                  <span>Previous</span>
                </button>

                <div className="font-mono text-[11.5px] text-[var(--text-secondary)]">
                  Use ← / → to cycle · Esc to close
                </div>

                <button
                  type="button"
                  onClick={showNext}
                  className="inline-flex min-h-[44px] items-center gap-2 border border-[var(--border-hairline)] bg-[var(--bg-primary)] px-4 py-2 font-sans text-[14px] font-medium text-[var(--text-primary)] transition-colors hover:border-[var(--accent-signal)] hover:bg-[var(--bg-elevated)]"
                >
                  <span>Next</span>
                  <ChevronRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  )
}
