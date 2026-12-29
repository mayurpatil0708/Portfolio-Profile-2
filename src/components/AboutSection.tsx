import { useRef } from 'react'
import { motion, useScroll, useSpring } from 'framer-motion'
import { ArrowUpRight, Briefcase, GraduationCap } from 'lucide-react'
import {
  EDUCATION,
  EVIDENCE_SKILLS,
  EXTRACURRICULAR_ACTIVITIES,
  PROFILE,
} from '../data/profile'
import type { AboutSectionProps } from '../types/portfolio'
import { CredentialsShowcase } from './CredentialsShowcase'

export function AboutSection({
  onOpenProject,
  reducedMotion,
  otherCertsExpandRequest,
}: AboutSectionProps) {
  const timelineRef = useRef<HTMLDivElement | null>(null)
  const { scrollYProgress } = useScroll({
    target: timelineRef,
    offset: ['start 85%', 'end 35%'],
  })
  const smoothProgress = useSpring(scrollYProgress, {
    stiffness: 150,
    damping: 26,
    restDelta: 0.001,
  })

  return (
    <section
      id="about"
      data-narrative-stage="08"
      aria-labelledby="about-heading"
      className="border-t border-[var(--border-hairline)] bg-[var(--bg-primary)] py-16 text-[var(--text-primary)] md:py-24"
    >
      <div className="atlas-container">
        {/* Stage 08 Editorial Header */}
        <div className="mb-10 border-b border-[var(--border-hairline)] pb-8">
          <div className="mb-3 flex flex-wrap items-center gap-3 font-mono text-[12px] uppercase tracking-[0.14em] text-[var(--text-secondary)]">
            <span className="inline-flex items-center gap-2 text-[var(--accent-signal-ink)]">
              <span className="h-2 w-2 bg-[var(--accent-signal)]" aria-hidden="true" />
              Stage 08 · Engineering background
            </span>
            <span aria-hidden="true">/</span>
            <span>Education, timeline &amp; verified credentials</span>
          </div>

          <h2
            id="about-heading"
            className="font-display font-bold tracking-[-0.03em] text-[var(--text-primary)]"
            style={{ fontSize: 'clamp(2.25rem, 4.2vw, 3.6rem)', lineHeight: 0.96 }}
          >
            About me
          </h2>
        </div>

        {/* Two-Column Editorial Monograph + Scroll-Linked Timeline */}
        <div className="grid grid-cols-1 gap-12 border-b border-[var(--border-hairline)] pb-14 lg:grid-cols-12">
          {/* Left: First-Person Engineering Summary + Supported Capabilities */}
          <div className="lg:col-span-5">
            <div className="space-y-4">
              {PROFILE.aboutParagraphs.map((para, i) => (
                <p
                  key={i}
                  className={`atlas-prose ${
                    i === 1 ? 'text-[var(--text-secondary)]' : 'text-[var(--text-primary)]'
                  }`}
                >
                  {para}
                </p>
              ))}
            </div>

            {/* Supported Capabilities (fixed heading hierarchy: h3 >= 20px > prose & h4) */}
            <div className="mt-10 border-t border-[var(--border-hairline)] pt-7">
              <h3 className="mb-4 font-display text-[20px] font-bold tracking-[-0.015em] text-[var(--text-primary)] md:text-[22px]">
                Supported capabilities
              </h3>
              <ul className="space-y-3">
                {EVIDENCE_SKILLS.map((entry) => (
                  <li
                    key={entry.skill}
                    className="border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4"
                  >
                    <div className="font-sans text-[15.5px] font-semibold text-[var(--text-primary)]">
                      {entry.skill}
                    </div>
                    <p className="mt-1 font-sans text-[14.5px] leading-[1.55] text-[var(--text-secondary)]">
                      {entry.evidence}
                    </p>
                    <div className="mt-2">
                      {entry.targetProjectSlug ? (
                        <a
                          href={`/work/${entry.targetProjectSlug}${
                            entry.targetNode ? `?node=${entry.targetNode}` : ''
                          }`}
                          data-case-link={`about-${entry.targetProjectSlug}-${
                            entry.targetNode ?? 'root'
                          }`}
                          onClick={(e) => {
                            if (
                              e.metaKey ||
                              e.ctrlKey ||
                              e.shiftKey ||
                              e.altKey ||
                              e.button !== 0
                            ) {
                              return
                            }
                            e.preventDefault()
                            onOpenProject(entry.targetProjectSlug!, {
                              node: entry.targetNode,
                              initiatorKey: `about-${entry.targetProjectSlug}-${
                                entry.targetNode ?? 'root'
                              }`,
                            })
                          }}
                          className="inline-flex min-h-[44px] items-center gap-1.5 font-sans text-[14px] font-semibold text-[var(--accent-signal-ink)] underline decoration-[var(--border-hairline)] underline-offset-4 transition-colors hover:text-[var(--text-primary)]"
                        >
                          <span>{entry.sourceLabel}</span>
                          <ArrowUpRight className="h-4 w-4 shrink-0" aria-hidden="true" />
                        </a>
                      ) : entry.targetHash ? (
                        <a
                          href={entry.targetHash}
                          className="inline-flex min-h-[44px] items-center gap-1.5 font-sans text-[14px] font-semibold text-[var(--accent-steel)] underline decoration-[var(--border-hairline)] underline-offset-4 transition-colors hover:text-[var(--text-primary)]"
                        >
                          <span>{entry.sourceLabel}</span>
                          <ArrowUpRight className="h-4 w-4 shrink-0" aria-hidden="true" />
                        </a>
                      ) : null}
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          {/* Right: Scroll-Linked Editorial Timeline (Education + Extracurricular Activities) */}
          <div className="lg:col-span-7 lg:border-l lg:border-[var(--border-hairline)] lg:pl-10">
            <div ref={timelineRef} className="relative pl-7 md:pl-9">
              {/* Base Hairline Timeline Spine */}
              <div
                className="absolute bottom-2 left-[11px] top-2 w-px bg-[var(--border-hairline)]"
                aria-hidden="true"
              />
              {/* Scroll-Linked Illuminated Spine */}
              {reducedMotion ? (
                <div
                  className="absolute bottom-2 left-[11px] top-2 w-[2px] -translate-x-[0.5px] bg-[var(--accent-signal)] opacity-75"
                  aria-hidden="true"
                />
              ) : (
                <motion.div
                  className="absolute bottom-2 left-[11px] top-2 w-[2px] -translate-x-[0.5px] origin-top bg-[var(--accent-signal)]"
                  style={{ scaleY: smoothProgress }}
                  aria-hidden="true"
                />
              )}

              {/* Primary Academic Track: Education */}
              <div id="education" className="scroll-mt-24">
                <div className="mb-6 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <GraduationCap
                      className="h-5 w-5 text-[var(--accent-signal)]"
                      aria-hidden="true"
                    />
                    <h3 className="font-display text-[24px] font-bold tracking-[-0.02em] text-[var(--text-primary)] md:text-[26px]">
                      Education
                    </h3>
                  </div>
                  <span className="font-mono text-[11.5px] uppercase tracking-[0.1em] text-[var(--text-secondary)]">
                    Academic Track
                  </span>
                </div>

                <div className="space-y-6">
                  {/* 2026–Present · PGCP-ITISS at Sunbeam Pune · C-DAC */}
                  <article className="relative border border-[var(--border-hairline)] border-l-2 border-l-[var(--accent-signal)] bg-[var(--bg-surface)] p-5 md:p-6">
                    {/* Solid Timeline Marker */}
                    <span
                      className="absolute -left-[34px] top-6 flex h-4 w-4 items-center justify-center border-2 border-[var(--accent-signal)] bg-[var(--bg-primary)] md:-left-[42px]"
                      aria-hidden="true"
                    >
                      <span className="h-1.5 w-1.5 bg-[var(--accent-signal)]" />
                    </span>

                    <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="whitespace-nowrap border border-[var(--accent-signal)] bg-[var(--bg-primary)] px-2.5 py-0.5 font-mono text-[11.5px] font-semibold uppercase tracking-[0.06em] text-[var(--accent-signal-ink)]">
                          {EDUCATION.currentProgramme.status}
                        </span>
                        <span className="whitespace-nowrap font-mono text-[12px] font-medium text-[var(--text-primary)]">
                          {EDUCATION.currentProgramme.period}
                        </span>
                      </div>
                      <span className="font-sans text-[13.5px] font-medium text-[var(--text-secondary)]">
                        {EDUCATION.currentProgramme.institution}
                      </span>
                    </div>

                    <h4 className="font-sans text-[18px] font-semibold leading-[1.35] text-[var(--text-primary)]">
                      {EDUCATION.currentProgramme.title}
                    </h4>

                    <p className="mt-2.5 font-sans text-[15.5px] leading-[1.6] text-[var(--text-secondary)]">
                      {EDUCATION.currentProgramme.summary}
                    </p>
                  </article>

                  {/* 2022–2026 · B.E. in Information Technology */}
                  <article className="relative border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 md:p-6">
                    <span
                      className="absolute -left-[34px] top-6 h-3.5 w-3.5 border-2 border-[var(--text-secondary)] bg-[var(--bg-primary)] md:-left-[42px]"
                      aria-hidden="true"
                    />

                    <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                      <span className="whitespace-nowrap font-mono text-[12px] font-medium text-[var(--text-secondary)]">
                        {EDUCATION.degree.period}
                      </span>
                      <span className="font-sans text-[13.5px] font-medium text-[var(--text-secondary)]">
                        {EDUCATION.degree.institution}
                      </span>
                    </div>

                    <h4 className="font-sans text-[17.5px] font-semibold leading-[1.35] text-[var(--text-primary)]">
                      {EDUCATION.degree.title}
                    </h4>

                    <p className="mt-2 font-sans text-[15px] leading-[1.58] text-[var(--text-secondary)]">
                      {EDUCATION.degree.summary}
                    </p>
                  </article>
                </div>
              </div>

              {/* Visibly Distinct Track: Extracurricular Activities */}
              <div
                id="extracurricular-activities"
                className="mt-10 scroll-mt-24 border-t border-dashed border-[var(--border-hairline)] pt-9"
              >
                <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <Briefcase
                      className="h-4 w-4 text-[var(--accent-steel)]"
                      aria-hidden="true"
                    />
                    <h3 className="font-display text-[21px] font-bold tracking-[-0.02em] text-[var(--text-primary)] md:text-[23px]">
                      Extracurricular Activities
                    </h3>
                  </div>
                  <span className="whitespace-nowrap border border-dashed border-[var(--accent-steel)] px-2.5 py-0.5 font-mono text-[11px] uppercase tracking-[0.08em] text-[var(--accent-steel)]">
                    Non-Academic Experience
                  </span>
                </div>

                <div className="space-y-4">
                  {EXTRACURRICULAR_ACTIVITIES.map((item) => (
                    <article
                      key={item.title + item.period}
                      className="relative border border-dashed border-[var(--border-hairline)] border-l-2 border-l-[var(--accent-steel)] bg-[var(--bg-elevated)]/45 p-5"
                    >
                      {/* Distinct Offset Dashed Diamond Marker */}
                      <span
                        className="absolute -left-[33px] top-6 h-3 w-3 rotate-45 border border-[var(--accent-steel)] bg-[var(--bg-primary)] md:-left-[41px]"
                        aria-hidden="true"
                      />

                      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                        <span className="whitespace-nowrap border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-0.5 font-mono text-[11px] uppercase tracking-[0.06em] text-[var(--accent-steel)]">
                          Extracurricular Activity
                        </span>
                        <span className="whitespace-nowrap font-mono text-[12px] text-[var(--text-secondary)]">
                          {item.period}
                        </span>
                      </div>

                      <h4 className="font-sans text-[17px] font-semibold text-[var(--text-primary)]">
                        {item.title}
                      </h4>
                      <div className="mt-0.5 font-sans text-[14px] font-medium text-[var(--text-secondary)]">
                        {item.organization}
                      </div>
                      <p className="mt-2 font-sans text-[15px] leading-[1.58] text-[var(--text-secondary)]">
                        {item.summary}
                      </p>
                    </article>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Certification & Training Showcase */}
        <CredentialsShowcase
          reducedMotion={reducedMotion}
          otherCertsExpandRequest={otherCertsExpandRequest}
        />
      </div>
    </section>
  )
}
