import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import {
  Award,
  BookOpen,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Eye,
  ShieldCheck,
  X,
} from 'lucide-react'
import {
  CREDENTIAL_TOPICS_ORDER,
  FEATURED_AWS_TRAINING,
  FEATURED_CREDENTIALS,
  GLOBAL_CERTIFICATIONS,
  OTHER_CREDENTIALS,
  isCredentialExpired,
  type CredentialRecord,
} from '../data/credentials'
import type { CredentialsShowcaseProps } from '../types/portfolio'
import { TechIcon } from './TechIcon'

function getGroupMeta(cred: CredentialRecord): {
  groupLabel: string
  color: string
  inkColor: string
} {
  switch (cred.group) {
    case 'global-certification':
      return {
        groupLabel: 'Global certification',
        color: cred.classification === 'Professional Certification' ? 'var(--accent-signal)' : 'var(--accent-healthy)',
        inkColor:
          cred.classification === 'Professional Certification'
            ? 'var(--accent-signal-ink)'
            : 'var(--accent-healthy)',
      }
    case 'aws-training':
      return {
        groupLabel: 'AWS training',
        color: 'var(--accent-steel)',
        inkColor: 'var(--accent-steel)',
      }
    case 'udemy-course':
      return {
        groupLabel: 'Udemy course completion',
        color: 'var(--text-secondary)',
        inkColor: 'var(--text-secondary)',
      }
  }
}

export function CredentialsShowcase({
  reducedMotion,
  otherCertsExpandRequest,
}: CredentialsShowcaseProps) {
  const otherPanelId = useId()
  const [otherExpanded, setOtherExpanded] = useState(false)
  const [modalState, setModalState] = useState<{
    scope: 'featured' | 'other'
    cred: CredentialRecord
    featuredIndex: number | null
  } | null>(null)

  const featuredTriggerRefs = useRef<Array<HTMLButtonElement | null>>([])
  const otherTriggerRefs = useRef<Record<string, HTMLButtonElement | null>>({})
  const otherToggleRef = useRef<HTMLButtonElement | null>(null)
  const lastHandledExpandSeqRef = useRef(0)
  const returnFocusElRef = useRef<HTMLElement | null>(null)
  const dialogRef = useRef<HTMLDivElement | null>(null)
  const closeButtonRef = useRef<HTMLButtonElement | null>(null)

  // Expand Other Certificates when explicitly requested by coordinated navigation intent
  // (works on direct load, pushState/replaceState, and repeating after manual collapse).
  useEffect(() => {
    if (!otherCertsExpandRequest || otherCertsExpandRequest.seq <= 0) return
    if (otherCertsExpandRequest.seq === lastHandledExpandSeqRef.current) return
    lastHandledExpandSeqRef.current = otherCertsExpandRequest.seq
    setOtherExpanded(true)
    if (otherCertsExpandRequest.focus) {
      const frame = window.requestAnimationFrame(() => {
        otherToggleRef.current?.focus({ preventScroll: true })
      })
      return () => window.cancelAnimationFrame(frame)
    }
  }, [otherCertsExpandRequest])

  const openFeaturedModal = (index: number) => {
    const cred = FEATURED_CREDENTIALS[index]
    if (!cred) return
    returnFocusElRef.current = featuredTriggerRefs.current[index] ?? null
    setModalState({ scope: 'featured', cred, featuredIndex: index })
  }

  const openOtherModal = (cred: CredentialRecord) => {
    returnFocusElRef.current = otherTriggerRefs.current[cred.id] ?? null
    setModalState({ scope: 'other', cred, featuredIndex: null })
  }

  const closeModal = useCallback(() => {
    const target = returnFocusElRef.current
    setModalState(null)
    window.requestAnimationFrame(() => {
      target?.focus()
    })
  }, [])

  const showFeaturedPrev = useCallback(() => {
    setModalState((prev) => {
      if (!prev || prev.scope !== 'featured' || prev.featuredIndex === null) return prev
      const nextIdx =
        (prev.featuredIndex - 1 + FEATURED_CREDENTIALS.length) % FEATURED_CREDENTIALS.length
      return {
        scope: 'featured',
        cred: FEATURED_CREDENTIALS[nextIdx]!,
        featuredIndex: nextIdx,
      }
    })
  }, [])

  const showFeaturedNext = useCallback(() => {
    setModalState((prev) => {
      if (!prev || prev.scope !== 'featured' || prev.featuredIndex === null) return prev
      const nextIdx = (prev.featuredIndex + 1) % FEATURED_CREDENTIALS.length
      return {
        scope: 'featured',
        cred: FEATURED_CREDENTIALS[nextIdx]!,
        featuredIndex: nextIdx,
      }
    })
  }, [])

  // Focus trap, keyboard shortcuts, and body scroll lock
  useEffect(() => {
    if (!modalState) return
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const frame = window.requestAnimationFrame(() => closeButtonRef.current?.focus())

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        closeModal()
        return
      }
      if (modalState.scope === 'featured') {
        if (e.key === 'ArrowLeft') {
          e.preventDefault()
          showFeaturedPrev()
          return
        }
        if (e.key === 'ArrowRight') {
          e.preventDefault()
          showFeaturedNext()
          return
        }
      }
      if (e.key === 'Tab' && dialogRef.current) {
        const focusable = Array.from(
          dialogRef.current.querySelectorAll<HTMLElement>(
            'button:not([disabled]), [href], [tabindex]:not([tabindex="-1"])',
          ),
        )
        if (focusable.length === 0) return
        const first = focusable[0]!
        const last = focusable[focusable.length - 1]!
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
  }, [modalState, closeModal, showFeaturedNext, showFeaturedPrev])

  const groupedOther = useMemo(
    () =>
      CREDENTIAL_TOPICS_ORDER.map((topic) => ({
        topic,
        items: OTHER_CREDENTIALS.filter((c) => c.topic === topic),
      })).filter((g) => g.items.length > 0),
    [],
  )

  return (
    <section
      id="credentials"
      aria-labelledby="credentials-heading"
      className="border-b border-[var(--border-hairline)] py-12 md:py-16"
    >
      <div className="mb-8 flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
        <div>
          <div className="mb-2 font-mono text-[12px] uppercase tracking-[0.14em] text-[var(--text-secondary)]">
            {GLOBAL_CERTIFICATIONS.length} Global certifications · {FEATURED_AWS_TRAINING.length} AWS training · {OTHER_CREDENTIALS.length} course completions
          </div>
          <h3
            id="credentials-heading"
            className="font-display text-[26px] font-bold tracking-[-0.02em] text-[var(--text-primary)] md:text-[30px]"
          >
            Certifications &amp; Training
          </h3>
        </div>
        <p className="max-w-[52ch] font-sans text-[14.5px] leading-[1.55] text-[var(--text-secondary)]">
          Exam-based global certifications and official AWS training course completion are strictly
          classified separately. Previews redact candidate IDs, URLs, and signatures.
        </p>
      </div>

      {/* Featured panel — exactly 3 visible entries (2 Oracle global certifications + 1 AWS training) */}
      <div
        className="grid grid-cols-1 gap-6 lg:grid-cols-3"
        data-testid="featured-credentials-grid"
      >
        {FEATURED_CREDENTIALS.map((cred, index) => {
          const { groupLabel, color, inkColor } = getGroupMeta(cred)
          const expired = isCredentialExpired(cred)
          return (
            <article
              key={cred.id}
              data-credential-group={cred.group}
              className="flex flex-col justify-between border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5"
            >
              <div>
                <div className="flex items-start justify-between gap-3 border-b border-[var(--border-hairline)] pb-3.5">
                  <div className="flex min-w-0 items-center gap-2">
                    <span
                      className="flex h-8 w-8 shrink-0 items-center justify-center border border-[var(--border-hairline)] bg-[var(--bg-primary)]"
                      style={{ color }}
                    >
                      {cred.group === 'aws-training' ? (
                        <TechIcon fallbackGlyph="cloud" label="AWS Training and Certification" size={18} />
                      ) : (
                        <ShieldCheck className="h-4.5 w-4.5" aria-hidden="true" />
                      )}
                    </span>
                    <div className="min-w-0">
                      <div className="font-mono text-[11px] uppercase tracking-[0.1em] text-[var(--text-secondary)]">
                        {groupLabel}
                      </div>
                      <div className="truncate font-sans text-[13px] font-medium text-[var(--text-primary)]">
                        {cred.issuer}
                      </div>
                    </div>
                  </div>
                  {cred.badgeImagePath ? (
                    <img
                      src={cred.badgeImagePath}
                      alt={cred.badgeAlt ?? `${cred.title} badge`}
                      width={552}
                      height={276}
                      loading="lazy"
                      decoding="async"
                      className="h-10 w-auto shrink-0 object-contain"
                    />
                  ) : null}
                </div>

                <div className="mt-4">
                  <div className="mb-2.5 flex flex-wrap items-center gap-2">
                    <span
                      className="inline-flex items-center gap-1.5 border px-2 py-0.5 font-mono text-[11px] font-medium uppercase tracking-[0.06em]"
                      style={{
                        borderColor: color,
                        color: inkColor,
                        backgroundColor: 'var(--bg-primary)',
                      }}
                    >
                      {cred.group === 'aws-training' ? (
                        <BookOpen className="h-3 w-3 shrink-0" aria-hidden="true" />
                      ) : (
                        <Award className="h-3 w-3 shrink-0" aria-hidden="true" />
                      )}
                      {cred.classification}
                    </span>
                    {expired ? (
                      <span className="border border-[var(--accent-signal)] px-2 py-0.5 font-mono text-[11px] text-[var(--accent-signal-ink)]">
                        Expired
                      </span>
                    ) : null}
                  </div>

                  <h4 className="font-display text-[19px] font-bold leading-[1.24] tracking-[-0.015em] text-[var(--text-primary)]">
                    {cred.title}
                  </h4>

                  <dl className="mt-3 space-y-1 font-mono text-[12px] text-[var(--text-secondary)]">
                    <div className="flex flex-wrap gap-x-2">
                      <dt className="text-[var(--text-primary)]">
                        {cred.group === 'aws-training' ? 'Completed:' : 'Issued:'}
                      </dt>
                      <dd>{cred.issuedDate}</dd>
                    </div>
                    {cred.validUntil ? (
                      <div className="flex flex-wrap gap-x-2">
                        <dt className="text-[var(--text-primary)]">Valid until:</dt>
                        <dd>{cred.validUntil}</dd>
                      </div>
                    ) : null}
                  </dl>

                  <p className="mt-3 font-sans text-[14px] leading-[1.55] text-[var(--text-secondary)]">
                    {cred.note}
                  </p>
                </div>
              </div>

              <div className="mt-5 border-t border-[var(--border-hairline)] pt-4">
                <button
                  ref={(el) => {
                    featuredTriggerRefs.current[index] = el
                  }}
                  type="button"
                  onClick={() => openFeaturedModal(index)}
                  aria-label={`View certificate for ${cred.title}`}
                  className="inline-flex min-h-[44px] w-full items-center justify-between gap-2 border border-[var(--border-hairline)] bg-[var(--bg-primary)] px-4 py-2 font-sans text-[14px] font-medium text-[var(--text-primary)] transition-colors hover:border-[var(--accent-signal)] hover:bg-[var(--bg-elevated)]"
                >
                  <span>View certificate</span>
                  <Eye className="h-4 w-4 shrink-0 text-[var(--text-secondary)]" aria-hidden="true" />
                </button>
              </div>
            </article>
          )
        })}
      </div>

      {/* Collapsible Other Certificates (10) — Udemy course completions */}
      <div
        id="other-certificates"
        className="mt-8 border border-[var(--border-hairline)] bg-[var(--bg-surface)]"
      >
        <button
          ref={otherToggleRef}
          type="button"
          aria-expanded={otherExpanded}
          aria-controls={otherPanelId}
          onClick={() => setOtherExpanded((prev) => !prev)}
          className="flex min-h-[56px] w-full items-center justify-between gap-4 px-5 py-4 text-left transition-colors hover:bg-[var(--bg-elevated)]"
        >
          <div>
            <div className="font-display text-[18px] font-bold tracking-[-0.015em] text-[var(--text-primary)]">
              Other Certificates ({OTHER_CREDENTIALS.length})
            </div>
            <div className="font-sans text-[13.5px] text-[var(--text-secondary)]">
              Udemy course completions grouped by topic
            </div>
          </div>
          <ChevronDown
            className={`h-5 w-5 shrink-0 text-[var(--text-secondary)] transition-transform ${
              otherExpanded ? 'rotate-180' : ''
            }`}
            aria-hidden="true"
          />
        </button>

        {otherExpanded ? (
          <div
            id={otherPanelId}
            className="divide-y divide-[var(--border-hairline)] border-t border-[var(--border-hairline)] px-5 pb-5"
          >
            {groupedOther.map((group) => (
              <div key={group.topic} className="pt-5">
                <h4 className="mb-3 font-mono text-[12px] font-semibold uppercase tracking-[0.1em] text-[var(--text-secondary)]">
                  {group.topic} ({group.items.length})
                </h4>
                <ul className="divide-y divide-[var(--border-hairline)] border-y border-[var(--border-hairline)]">
                  {group.items.map((item) => (
                    <li
                      key={item.id}
                      className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="font-sans text-[14.5px] font-medium text-[var(--text-primary)]">
                          {item.title}
                        </div>
                        <div className="mt-0.5 font-mono text-[12px] text-[var(--text-secondary)]">
                          {item.issuer} · {item.issuedDate}
                          {item.duration ? ` · ${item.duration}` : ''}
                        </div>
                      </div>
                      <button
                        ref={(el) => {
                          otherTriggerRefs.current[item.id] = el
                        }}
                        type="button"
                        onClick={() => openOtherModal(item)}
                        aria-label={`View certificate for ${item.title}`}
                        className="inline-flex min-h-[40px] shrink-0 items-center justify-center gap-1.5 self-start border border-[var(--border-hairline)] bg-[var(--bg-primary)] px-3.5 font-sans text-[13px] font-medium text-[var(--text-primary)] transition-colors hover:border-[var(--accent-signal)] hover:bg-[var(--bg-elevated)] sm:self-auto"
                      >
                        <Eye className="h-3.5 w-3.5 text-[var(--text-secondary)]" aria-hidden="true" />
                        <span>View certificate</span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        ) : null}
      </div>

      {/* Accessible Certificate Evidence Modal (lazy-loads redacted WebP preview only on open) */}
      <AnimatePresence>
        {modalState ? (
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
              className="relative max-h-[92vh] w-full max-w-4xl overflow-y-auto border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 text-[var(--text-primary)] shadow-2xl md:p-7"
            >
              <div className="mb-5 flex items-start justify-between gap-4 border-b border-[var(--border-hairline)] pb-4">
                <div className="min-w-0 flex-1">
                  <div className="font-mono text-[11.5px] uppercase tracking-[0.12em] text-[var(--text-secondary)]">
                    {modalState.scope === 'featured' && modalState.featuredIndex !== null
                      ? `Featured Evidence · ${modalState.featuredIndex + 1} of ${FEATURED_CREDENTIALS.length}`
                      : `Other Certificates · ${modalState.cred.topic ?? 'Udemy course completion'}`}
                  </div>
                  <h4
                    id="credential-modal-title"
                    className="mt-1 font-display text-[20px] font-bold tracking-[-0.015em] text-[var(--text-primary)] md:text-[23px]"
                  >
                    {modalState.cred.title}
                  </h4>
                </div>
                <button
                  ref={closeButtonRef}
                  type="button"
                  onClick={closeModal}
                  aria-label="Close certificate viewer"
                  className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center gap-1.5 border border-[var(--border-hairline)] bg-[var(--bg-primary)] px-3.5 font-sans text-[13.5px] font-medium text-[var(--text-primary)] hover:border-[var(--accent-signal)]"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                  <span>Close</span>
                </button>
              </div>

              {/* Privacy-redacted certificate preview image (loaded ONLY when modal opens) */}
              <div className="overflow-hidden border border-[var(--border-hairline)] bg-white">
                <img
                  src={modalState.cred.previewImagePath}
                  alt={modalState.cred.previewAlt}
                  className="mx-auto block h-auto max-h-[60vh] w-full object-contain"
                />
              </div>

              <div className="mt-4 grid grid-cols-1 gap-3 border border-[var(--border-hairline)] bg-[var(--bg-primary)] p-4 sm:grid-cols-3">
                <div>
                  <div className="font-mono text-[11px] uppercase tracking-[0.08em] text-[var(--text-secondary)]">
                    Issuer
                  </div>
                  <div className="mt-1 font-sans text-[14px] font-medium text-[var(--text-primary)]">
                    {modalState.cred.issuer}
                  </div>
                </div>
                <div>
                  <div className="font-mono text-[11px] uppercase tracking-[0.08em] text-[var(--text-secondary)]">
                    Classification
                  </div>
                  <div className="mt-1 font-sans text-[14px] font-medium text-[var(--text-primary)]">
                    {modalState.cred.classification}
                  </div>
                </div>
                <div>
                  <div className="font-mono text-[11px] uppercase tracking-[0.08em] text-[var(--text-secondary)]">
                    {modalState.cred.validUntil ? 'Issued / Valid Until' : 'Completed Date'}
                  </div>
                  <div className="mt-1 font-sans text-[14px] font-medium text-[var(--text-primary)]">
                    {modalState.cred.issuedDate}
                    {modalState.cred.validUntil ? ` – ${modalState.cred.validUntil}` : ''}
                  </div>
                </div>
              </div>

              <p className="mt-3 font-sans text-[13px] text-[var(--text-secondary)]">
                Privacy notice: personal candidate identifiers, verification tracking URLs, and
                handwritten signatures are redacted from web previews.
                {modalState.cred.instructors ? ` Instructors: ${modalState.cred.instructors}.` : ''}
                {modalState.cred.duration ? ` Course length: ${modalState.cred.duration}.` : ''}
              </p>

              {/* Featured Prev/Next navigation — secondary Udemy items remain outside featured cycling */}
              {modalState.scope === 'featured' ? (
                <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-hairline)] pt-4">
                  <button
                    type="button"
                    onClick={showFeaturedPrev}
                    className="inline-flex min-h-[44px] items-center gap-2 border border-[var(--border-hairline)] bg-[var(--bg-primary)] px-4 font-sans text-[14px] font-medium text-[var(--text-primary)] hover:border-[var(--accent-signal)]"
                  >
                    <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                    <span>Previous</span>
                  </button>
                  <div className="font-mono text-[11.5px] text-[var(--text-secondary)]">
                    Use ← / → to cycle featured credentials · Esc to close
                  </div>
                  <button
                    type="button"
                    onClick={showFeaturedNext}
                    className="inline-flex min-h-[44px] items-center gap-2 border border-[var(--border-hairline)] bg-[var(--bg-primary)] px-4 font-sans text-[14px] font-medium text-[var(--text-primary)] hover:border-[var(--accent-signal)]"
                  >
                    <span>Next</span>
                    <ChevronRight className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              ) : null}
            </motion.div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </section>
  )
}
