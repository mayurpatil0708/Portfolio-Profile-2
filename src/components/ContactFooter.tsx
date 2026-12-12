import { useState } from 'react'
import { ArrowUp, ArrowUpRight, Check, Copy, Github, Linkedin, Mail } from 'lucide-react'
import { PROFILE } from '../data/profile'

interface ContactFooterProps {
  onBackToTop: () => void
}

export function ContactFooter({ onBackToTop }: ContactFooterProps) {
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
      className="border-t border-[var(--graphite-edge)] bg-[var(--ink-black)] pb-12 pt-16 text-[var(--warm-white)] md:pt-20"
    >
      <div className="atlas-container">
        <div className="grid grid-cols-1 gap-10 border-b border-[var(--graphite-edge)] pb-12 lg:grid-cols-12 lg:items-end">
          <div className="lg:col-span-7">
            <h2
              className="font-display font-bold tracking-[-0.03em] text-[var(--warm-white)]"
              style={{ fontSize: 'clamp(2.25rem, 4.5vw, 4rem)', lineHeight: 0.96 }}
            >
              Get in touch
            </h2>
            <p className="mt-4 max-w-[48ch] font-sans text-[17px] leading-[1.6] text-[#C8C5BC]">
              If you would like to discuss Cloud, DevOps, or Linux infrastructure roles, write directly or inspect the repositories linked above.
            </p>
          </div>

          <div className="lg:col-span-5">
            <div className="border border-[var(--graphite-edge)] bg-[var(--graphite)] p-5">
              <div className="mb-2 font-sans text-[13px] text-[var(--ash-muted)]">
                Direct email
              </div>

              <a
                href={`mailto:${PROFILE.email}`}
                className="inline-flex min-h-[40px] max-w-full items-center gap-2.5 break-all font-mono text-[14px] text-[var(--warm-white)] underline decoration-[var(--graphite-edge)] underline-offset-4 transition-colors duration-150 hover:text-[var(--vermilion)] hover:decoration-[var(--vermilion)] sm:text-[15px]"
              >
                <Mail className="h-4 w-4 shrink-0 text-[var(--vermilion)]" aria-hidden="true" />
                <span className="select-all">{PROFILE.email}</span>
              </a>

              <div className="mt-4 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={handleCopyEmail}
                  className="inline-flex min-h-[40px] items-center gap-2 border border-[var(--graphite-edge)] bg-[var(--ink-black)] px-3.5 font-sans text-[13.5px] text-[var(--warm-white)] transition-colors duration-150 hover:border-[var(--vermilion)] hover:text-[var(--vermilion)]"
                >
                  {copyStatus === 'copied' ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-[var(--vermilion)]" aria-hidden="true" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                      Copy email
                    </>
                  )}
                </button>

                <span className="font-sans text-[13px] text-[var(--ash-muted)]" role="status" aria-live="polite">
                  {copyStatus === 'copied'
                    ? 'Copied to clipboard.'
                    : copyStatus === 'fallback'
                      ? 'Select the address above to copy.'
                      : ''}
                </span>
              </div>

              {PROFILE.resumePdfPath && (
                <div className="mt-4 border-t border-[var(--graphite-edge)] pt-3">
                  <a
                    href={PROFILE.resumePdfPath}
                    download="Mayur-Patil-Resume.pdf"
                    className="inline-flex min-h-[38px] items-center gap-1.5 font-sans text-[13.5px] text-[var(--ash-muted)] underline decoration-[var(--graphite-edge)] underline-offset-4 transition-colors duration-150 hover:text-[var(--warm-white)] hover:decoration-[var(--vermilion)]"
                  >
                    Download résumé (PDF)
                  </a>
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="mt-8 flex flex-wrap items-center justify-between gap-6 font-sans text-[14px] text-[var(--ash-muted)]">
          <div>
            <span className="font-medium text-[var(--warm-white)]">{PROFILE.name}</span> · {PROFILE.location}
          </div>

          <div className="flex flex-wrap items-center gap-6">
            <a
              href={PROFILE.githubUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex min-h-[40px] items-center gap-1.5 text-[var(--warm-white)] transition-colors duration-150 hover:text-[var(--vermilion)]"
            >
              <Github className="h-4 w-4" aria-hidden="true" />
              GitHub
              <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
            <a
              href={PROFILE.linkedinUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex min-h-[40px] items-center gap-1.5 text-[var(--warm-white)] transition-colors duration-150 hover:text-[var(--vermilion)]"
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
              className="inline-flex min-h-[40px] items-center gap-1.5 text-[var(--ash-muted)] transition-colors duration-150 hover:text-[var(--warm-white)]"
            >
              <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
              Back to top
            </a>
          </div>
        </div>
      </div>
    </footer>
  )
}
