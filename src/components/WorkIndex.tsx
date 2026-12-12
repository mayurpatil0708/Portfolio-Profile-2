import { ArrowRight, ArrowUpRight } from 'lucide-react'
import { PROJECTS } from '../data/projects'
import { ProjectDiagram } from './diagrams/ProjectDiagram'

interface WorkIndexProps {
  onOpenCaseStudy: (slug: string, node?: string, initiatorKey?: string, mode?: 'simulate') => void
  reducedMotion: boolean
}

export function WorkIndex({ onOpenCaseStudy, reducedMotion }: WorkIndexProps) {
  return (
    <section
      id="work"
      className="surface-paper bg-[var(--paper)] text-[var(--paper-ink)]"
    >
      <div className="atlas-container divide-y divide-[var(--paper-rule)]">
        {PROJECTS.map((project, index) => (
          <article
            key={project.slug}
            data-project-slug={project.slug}
            className={`${index === 0 ? 'pb-12 pt-10 md:pb-16 md:pt-12' : 'py-12 md:py-16'} ${project.includeInResume ? '' : 'print:hidden'}`}
          >
            {/* Spread Header: Editorial Title + One First-Person Sentence + Direct Links */}
            <div className="mb-6 grid grid-cols-1 gap-5 lg:mb-8 lg:grid-cols-12 lg:items-end">
              <div className="lg:col-span-8">
                <p className="mb-1.5 font-mono text-[12px] font-medium uppercase tracking-[0.06em] text-[var(--vermilion-dark)]">
                  0{index + 1} · {project.category}
                </p>
                <h2
                  className="font-display font-bold tracking-[-0.03em] text-[var(--paper-ink)]"
                  style={{
                    fontSize: 'clamp(2.2rem, 4.6vw, 4.15rem)',
                    lineHeight: 0.96,
                  }}
                >
                  {project.title}
                </h2>
                <p className="mt-3 max-w-[60ch] font-sans text-[17px] leading-[1.55] text-[var(--paper-muted)] sm:text-[18.5px]">
                  {project.leadSentence}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-4 lg:col-span-4 lg:justify-end">
                <a
                  href={`/work/${project.slug}`}
                  data-case-link={`work-${project.slug}`}
                  onClick={(e) => {
                    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return
                    e.preventDefault()
                    onOpenCaseStudy(project.slug, undefined, `work-${project.slug}`)
                  }}
                  className="inline-flex min-h-[44px] items-center gap-2 bg-[var(--paper-ink)] px-5 font-sans text-[14px] font-medium text-[var(--paper-raised)] transition-colors duration-150 hover:bg-[var(--vermilion-dark)]"
                >
                  Read case study
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </a>

                {project.slug === 'three-tier-aws' && (
                  <a
                    href="/work/three-tier-aws?mode=simulate"
                    data-case-link="work-three-tier-aws-simulate"
                    onClick={(e) => {
                      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return
                      e.preventDefault()
                      onOpenCaseStudy(project.slug, undefined, 'work-three-tier-aws-simulate', 'simulate')
                    }}
                    className="inline-flex min-h-[44px] items-center gap-1 font-sans text-[14px] font-medium text-[var(--vermilion-dark)] underline decoration-[var(--paper-rule)] underline-offset-4 transition-colors duration-150 hover:text-[var(--paper-ink)]"
                  >
                    Try a target failure
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </a>
                )}

                <a
                  href={project.repoUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex min-h-[44px] items-center gap-1 font-sans text-[14px] text-[var(--paper-ink)] underline decoration-[var(--paper-rule)] underline-offset-4 transition-colors duration-150 hover:text-[var(--vermilion-dark)] hover:decoration-[var(--vermilion-dark)]"
                >
                  View repository
                  <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                </a>
              </div>
            </div>

            {/* Project Artwork & Interactive System Drawing */}
            <ProjectDiagram
              project={project}
              reducedMotion={reducedMotion}
              showSpatialTrigger={index === 1}
            />
          </article>
        ))}
      </div>
    </section>
  )
}
