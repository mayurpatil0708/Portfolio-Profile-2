import { useState } from 'react'
import { ArrowUp, ArrowUpRight, Check, Copy, FileDown, Github, Linkedin, Mail } from 'lucide-react'
import { motion } from 'framer-motion'
import { PROFILE } from '../data/profile'
import type { ContactFooterProps } from '../types/portfolio'

export function ContactFooter({ onBackToTop, reducedMotion }: ContactFooterProps) {
  const [copyStatus, setCopyStatus] = useState<'idle' | 'copied' | 'fallback'>('idle')

  const handleCopyEmail = async () => {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(PROFILE.email)
        setCopyStatus('copied')
        window.setTimeout(() => setCopyStatus('idle'), 2600)
        return
      }
      throw new Error('Clipboard API unavailable')
    } catch {
      try {
        const ta = document.createElement('textarea')
        ta.value = PROFILE.email
        ta.setAttribute('readonly', '')
        ta.style.position = 'fixed'
        ta.style.left = '-9999px'
        document.body.appendChild(ta)
        ta.select()
        const ok = document.execCommand('copy')
        document.body.removeChild(ta)
        setCopyStatus(ok ? 'copied' : 'fallback')
      } catch {
        setCopyStatus('fallback')
      }
      window.setTimeout(() => setCopyStatus('idle'), 3000)
    }
  }

  return (
    <footer
      id="contact"
      className="border-t border-[var(--border-hairline)] bg-[var(--bg-primary)] pb-12 pt-14 text-[var(--text-primary)] md:pt-16"
    >
      <div className="atlas-container">
        {/* Signal Spine Terminal Arrival Node */}
        <div className="mb-5 flex items-center gap-3">
          <div className="relative flex h-5 w-5 items-center justify-center" aria-hidden="true">
            {!reducedMotion && (
              <motion.span
                className="absolute inset-0 rounded-full border border-[var(--accent-signal)]"
                initial={{ scale: 0.7, opacity: 0.85 }}
                whileInView={{ scale: 1.9, opacity: 0 }}
                viewport={{ once: false, amount: 0.6 }}
                transition={{ duration: 1.6, repeat: Infinity, ease: 'easeOut' }}
              />
            )}
            <span className="h-2.5 w-2.5 rounded-full bg-[var(--accent-signal)] shadow-[0_0_10px_var(--accent-signal)]" />
          </div>
          <span className="font-mono text-[12px] font-medium uppercase tracking-[0.08em] text-[var(--accent-signal)]">
            09 · Contact · Signal Terminal
          </span>
        </div>

        <div className="grid grid-cols-1 gap-8 border-b border-[var(--border-hairline)] pb-10 lg:grid-cols-12 lg:items-center">
          <div className="lg:col-span-7">
            <h2
              className="font-display font-bold tracking-[-0.03em] text-[var(--text-primary)]"
              style={{ fontSize: 'clamp(2.1rem, 4.2vw, 3.75rem)', lineHeight: 0.98 }}
            >
              Let&apos;s build reliable systems.
            </h2>
            <p className="mt-4 max-w-[50ch] font-sans text-[16.5px] leading-[1.6] text-[var(--text-secondary)]">
              If you would like to discuss Cloud, DevOps, or Linux infrastructure roles, write directly or inspect the repositories linked above.
            </p>
          </div>

          <div className="lg:col-span-5">
            <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5">
              <div className="mb-1.5 font-mono text-[11.5px] uppercase tracking-[0.06em] text-[var(--text-secondary)]">
                Direct email
              </div>

              <a
                href={`mailto:${PROFILE.email}`}
                className="inline-flex min-h-[44px] max-w-full items-center gap-2.5 break-all font-mono text-[14px] text-[var(--text-primary)] underline decoration-[var(--border-hairline)] underline-offset-4 transition-colors duration-150 hover:text-[var(--accent-signal)] hover:decoration-[var(--accent-signal)] sm:text-[15px]"
              >
                <Mail className="h-4 w-4 shrink-0 text-[var(--accent-signal)]" aria-hidden="true" />
                <span className="select-all">{PROFILE.email}</span>
              </a>

              <div className="mt-3 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={handleCopyEmail}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-4 font-sans text-[13.5px] font-medium text-[var(--text-primary)] transition-colors duration-150 hover:border-[var(--accent-signal)] hover:text-[var(--accent-signal)]"
                >
                  {copyStatus === 'copied' ? (
                    <>
                      <Check className="h-4 w-4 text-[var(--accent-healthy)]" aria-hidden="true" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="h-4 w-4" aria-hidden="true" />
                      Copy email
                    </>
                  )}
                </button>

                <span
                  className="font-sans text-[13px] text-[var(--text-secondary)]"
                  role="status"
                  aria-live="polite"
                >
                  {copyStatus === 'copied'
                    ? 'Copied to clipboard.'
                    : copyStatus === 'fallback'
                      ? 'Select the address above to copy.'
                      : ''}
                </span>
              </div>

              {PROFILE.resumePdfPath && (
                <div className="mt-4 border-t border-[var(--border-hairline)] pt-3">
                  <a
                    href={PROFILE.resumePdfPath}
                    download="Mayur-Patil-Resume.pdf"
                    className="inline-flex min-h-[44px] items-center gap-2 font-sans text-[13.5px] text-[var(--text-secondary)] underline decoration-[var(--border-hairline)] underline-offset-4 transition-colors duration-150 hover:text-[var(--text-primary)] hover:decoration-[var(--accent-signal)]"
                  >
                    <FileDown className="h-4 w-4 text-[var(--accent-signal)]" aria-hidden="true" />
                    Download résumé (PDF)
                  </a>
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="mt-7 flex flex-wrap items-center justify-between gap-4 font-sans text-[14px] text-[var(--text-secondary)]">
          <div>
            <span className="font-medium text-[var(--text-primary)]">{PROFILE.name}</span> ·{' '}
            {PROFILE.location}
          </div>

          <div className="flex flex-wrap items-center gap-5">
            <a
              href={PROFILE.githubUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex min-h-[44px] items-center gap-1.5 text-[var(--text-primary)] transition-colors duration-150 hover:text-[var(--accent-signal)]"
            >
              <Github className="h-4 w-4" aria-hidden="true" />
              GitHub
              <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
            <a
              href={PROFILE.linkedinUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex min-h-[44px] items-center gap-1.5 text-[var(--text-primary)] transition-colors duration-150 hover:text-[var(--accent-signal)]"
            >
              <Linkedin className="h-4 w-4" aria-hidden="true" />
              LinkedIn
              <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
            <a
              href="/#top"
              onClick={(e) => {
                if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return
                e.preventDefault()
                onBackToTop()
              }}
              className="inline-flex min-h-[44px] items-center gap-1.5 text-[var(--text-secondary)] transition-colors duration-150 hover:text-[var(--text-primary)]"
            >
              <ArrowUp className="h-4 w-4" aria-hidden="true" />
              Back to top
            </a>
          </div>
        </div>
      </div>
    </footer>
  )
}
