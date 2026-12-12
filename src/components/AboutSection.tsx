import { ArrowUpRight } from 'lucide-react'
import {
  CREDENTIALS,
  EDUCATION,
  EVIDENCE_SKILLS,
  EXTRACURRICULAR_ACTIVITIES,
  PROFILE,
  SKILL_GROUPS,
} from '../data/profile'

interface AboutSectionProps {
  onOpenProject: (slug: string, node?: string, initiatorKey?: string) => void
}

export function AboutSection({ onOpenProject }: AboutSectionProps) {
  return (
    <section
      id="about"
      className="surface-paper border-t border-[var(--paper-rule)] bg-[var(--paper)] py-16 text-[var(--paper-ink)] md:py-24"
    >
      <div className="atlas-container">
        {/* Two-column quiet monograph spread (portrait stays strictly on Cover) */}
        <div className="grid grid-cols-1 gap-12 border-b border-[var(--paper-rule)] pb-14 lg:grid-cols-12">
          {/* Left: Concise First-Person Personal Note */}
          <div className="lg:col-span-5">
            <h2
              className="font-display font-bold tracking-[-0.03em] text-[var(--paper-ink)]"
              style={{ fontSize: 'clamp(2.25rem, 4.2vw, 3.6rem)', lineHeight: 0.96 }}
            >
              About me
            </h2>

            <div className="mt-5 space-y-4">
              {PROFILE.aboutParagraphs.map((para, i) => (
                <p
                  key={i}
                  className={`atlas-prose ${i === 1 ? 'text-[var(--paper-muted)]' : ''}`}
                >
                  {para}
                </p>
              ))}
            </div>

            {/* Compact Evidence Links */}
            <div className="mt-8 border-t border-[var(--paper-rule)] pt-6">
              <h3 className="mb-3 font-sans text-[14px] font-semibold text-[var(--paper-ink)]">
                Supported capabilities
              </h3>
              <ul className="space-y-2.5">
                {EVIDENCE_SKILLS.map((entry) => (
                  <li key={entry.skill} className="font-sans text-[14.5px] leading-[1.5] text-[var(--paper-muted)]">
                    <span className="font-medium text-[var(--paper-ink)]">{entry.skill}:</span>{' '}
                    {entry.evidence}{' '}
                    {entry.targetProjectSlug && (
                      <a
                        href={`/work/${entry.targetProjectSlug}${entry.targetNode ? `?node=${entry.targetNode}` : ''}`}
                        data-case-link={`about-${entry.targetProjectSlug}-${entry.targetNode ?? 'root'}`}
                        onClick={(e) => {
                          if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return
                          e.preventDefault()
                          onOpenProject(
                            entry.targetProjectSlug!,
                            entry.targetNode,
                            `about-${entry.targetProjectSlug}-${entry.targetNode ?? 'root'}`,
                          )
                        }}
                        className="inline-flex items-center gap-0.5 font-medium text-[var(--vermilion-dark)] underline decoration-[var(--paper-rule)] underline-offset-4 hover:text-[var(--paper-ink)]"
                      >
                        {entry.sourceLabel}
                        <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </a>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          </div>

          {/* Right: Education + Extracurricular Activities */}
          <div className="lg:col-span-7 lg:border-l lg:border-[var(--paper-rule)] lg:pl-10">
            <div id="education">
              <h3 className="mb-5 font-display text-[26px] font-bold tracking-[-0.02em] text-[var(--paper-ink)]">
                Education
              </h3>

              <div className="space-y-6">
                {/* Sunbeam PGCP-ITISS first */}
                <article className="border-l-2 border-[var(--vermilion-dark)] bg-[var(--paper-raised)] p-5">
                  <div className="mb-1 flex flex-wrap items-baseline justify-between gap-2">
                    <span className="font-sans text-[13px] font-semibold text-[var(--vermilion-dark)]">
                      {EDUCATION.currentProgramme.status}
                    </span>
                    <span className="font-sans text-[13.5px] font-medium text-[var(--paper-ink)]">
                      {EDUCATION.currentProgramme.institution}
                    </span>
                  </div>
                  <h4 className="font-sans text-[18px] font-semibold leading-[1.3] text-[var(--paper-ink)]">
                    {EDUCATION.currentProgramme.title}
                  </h4>
                  <p className="mt-2 font-sans text-[15.5px] leading-[1.6] text-[var(--paper-muted)]">
                    {EDUCATION.currentProgramme.summary}
                  </p>
                </article>

                {/* B.E. Information Technology */}
                <article className="border-l-2 border-[var(--paper-rule)] pl-5">
                  <div className="mb-1 flex flex-wrap items-baseline justify-between gap-2">
                    <span className="font-sans text-[13px] text-[var(--paper-muted)]">
                      {EDUCATION.degree.institution}
                    </span>
                    <span className="font-mono text-[12px] text-[var(--paper-muted)]">
                      {EDUCATION.degree.period}
                    </span>
                  </div>
                  <h4 className="font-sans text-[17px] font-semibold text-[var(--paper-ink)]">
                    {EDUCATION.degree.title}
                  </h4>
                  <p className="mt-1.5 font-sans text-[15px] leading-[1.55] text-[var(--paper-muted)]">
                    {EDUCATION.degree.summary}
                  </p>
                </article>
              </div>
            </div>

            {/* Visible Extracurricular Activities Heading */}
            <div
              id="extracurricular-activities"
              className="mt-10 border-t border-[var(--paper-rule)] pt-8"
            >
              <h3 className="mb-4 font-display text-[22px] font-bold tracking-[-0.02em] text-[var(--paper-ink)]">
                Extracurricular Activities
              </h3>

              <div className="space-y-4">
                {EXTRACURRICULAR_ACTIVITIES.map((item) => (
                  <article
                    key={item.title + item.period}
                    className="border-l-2 border-[var(--paper-rule)] pl-5"
                  >
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <h4 className="font-sans text-[17px] font-semibold text-[var(--paper-ink)]">
                        {item.title}
                      </h4>
                      <span className="font-mono text-[12px] text-[var(--paper-muted)]">
                        {item.period}
                      </span>
                    </div>
                    <div className="font-sans text-[14px] text-[var(--paper-muted)]">
                      {item.organization}
                    </div>
                    <p className="mt-1.5 font-sans text-[15px] leading-[1.55] text-[var(--paper-muted)]">
                      {item.summary}
                    </p>
                  </article>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Credentials Typeset List */}
        <div className="border-b border-[var(--paper-rule)] py-12">
          <h3 className="mb-5 font-display text-[24px] font-bold tracking-[-0.02em] text-[var(--paper-ink)]">
            Credentials
          </h3>

          <div className="divide-y divide-[var(--paper-rule)] border-y border-[var(--paper-rule)]">
            {CREDENTIALS.map((cred) => (
              <div
                key={cred.title}
                className="grid grid-cols-1 gap-1.5 py-4 md:grid-cols-12 md:items-baseline md:gap-6"
              >
                <div className="font-sans text-[14px] font-medium text-[var(--paper-muted)] md:col-span-2">
                  {cred.issuer}
                </div>
                <div className="md:col-span-6">
                  <div className="font-sans text-[16px] font-semibold text-[var(--paper-ink)]">
                    {cred.title}
                  </div>
                  <div className="mt-0.5 font-sans text-[14px] text-[var(--paper-muted)]">
                    {cred.note}
                  </div>
                </div>
                <div className="flex items-center justify-between gap-2 font-sans text-[13.5px] md:col-span-4 md:justify-end">
                  <span
                    className={
                      cred.classification === 'Professional Certification'
                        ? 'font-medium text-[var(--vermilion-dark)]'
                        : 'text-[var(--steel-dark)]'
                    }
                  >
                    {cred.classification}
                  </span>
                  {cred.date && (
                    <span className="text-[var(--paper-muted)]">· {cred.date}</span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Tooling Groups */}
        <div className="grid grid-cols-1 gap-6 pt-10 sm:grid-cols-2 lg:grid-cols-4">
          {SKILL_GROUPS.map((group) => (
            <div key={group.category}>
              <h4 className="mb-1.5 font-sans text-[14px] font-semibold text-[var(--paper-ink)]">
                {group.category}
              </h4>
              <p className="font-sans text-[14.5px] leading-[1.6] text-[var(--paper-muted)]">
                {group.items.join(' · ')}
              </p>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}
