import { FileDown } from 'lucide-react'
import { PROFILE } from '../data/profile'

export interface ResumeLinkProps {
  variant: 'hero' | 'nav' | 'footer'
  className?: string
  onClick?: () => void
}

const ARCHITECTURE_PDF_PATH = '/Mayur-Patil-Three-Tier-AWS-Architecture.pdf'

export function ResumeLink({ variant, className = '', onClick }: ResumeLinkProps) {
  const resumePath = PROFILE.resumePdfPath

  // Never render when absent or allow substituting the AWS architecture sheet
  if (!resumePath || resumePath === ARCHITECTURE_PDF_PATH) {
    return null
  }

  const variantClasses =
    variant === 'hero'
      ? 'inline-flex min-h-[44px] items-center gap-1.5 px-2 font-sans text-[13.5px] font-medium text-[var(--text-secondary)] underline decoration-[var(--border-hairline)] underline-offset-4 transition-colors duration-150 hover:text-[var(--text-primary)] hover:decoration-[var(--accent-signal)]'
      : variant === 'nav'
        ? 'inline-flex min-h-[44px] items-center gap-1.5 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-3 font-sans text-[13px] font-medium text-[var(--text-primary)] transition-colors duration-150 hover:border-[var(--accent-signal)] hover:text-[var(--accent-signal-ink)]'
        : 'inline-flex min-h-[44px] items-center gap-2 font-sans text-[13.5px] text-[var(--text-secondary)] underline decoration-[var(--border-hairline)] underline-offset-4 transition-colors duration-150 hover:text-[var(--text-primary)] hover:decoration-[var(--accent-signal)]'

  return (
    <a
      href={resumePath}
      download="Mayur-Patil-Resume.pdf"
      target="_blank"
      rel="noopener noreferrer"
      onClick={onClick}
      aria-label="Download résumé (PDF)"
      className={`${variantClasses} ${className}`.trim()}
    >
      <FileDown
        className={`h-4 w-4 shrink-0 ${variant === 'footer' ? 'text-[var(--accent-signal-ink)]' : ''}`}
        aria-hidden="true"
      />
      <span>Download résumé</span>
    </a>
  )
}
