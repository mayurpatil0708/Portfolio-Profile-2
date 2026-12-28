import { ArrowRight, ArrowUpRight, Compass, ShieldAlert } from 'lucide-react'
import { PROJECTS } from '../data/projects'
import { ProjectDiagram } from './diagrams/ProjectDiagram'
import type { WorkIndexProps } from '../types/portfolio'

const EKS_NARRATIVE_MILESTONES = [
  {
    stage: '03',
    title: 'Infrastructure provisioning',
    detail: 'EKS_TERRAFORM/ parameterized apply/destroy pipeline with S3 remote state isolated from app commits.',
    node: 'terraform',
  },
  {
    stage: '04',
    title: 'Security verification',
    detail: 'Enforcing SonarQube Quality Gate (/sonarqube-webhook/) paired with OWASP & Trivy FS/Image reports.',
    node: 'sonarqube',
  },
  {
    stage: '05',
    title: 'Container deployment',
    detail: 'Two-stage node:20-alpine → nginx:stable-alpine image pushed to Docker Hub and rolled onto EKS.',
    node: 'eks',
  },
] as const

export function WorkIndex({ onOpenCaseStudy, reducedMotion }: WorkIndexProps) {
  return (
    <section
      id="work"
      className="border-b border-[var(--border-hairline)] bg-[var(--bg-primary)] text-[var(--text-primary)]"
    >
      <div className="atlas-container divide-y divide-[var(--border-hairline)]">
        {PROJECTS.map((project, index) => (
          <article
            key={project.slug}
            id={project.slug === 'three-tier-aws' ? 'cloud-architecture' : undefined}
            data-project-slug={project.slug}
            className={`${index === 0 ? 'pb-12 pt-10 md:pb-16 md:pt-14' : 'py-12 md:py-16'} ${
              project.includeInResume ? '' : 'print:hidden'
            }`}
          >
            {/* Spread Header: Editorial Title + Lead Sentence + Single-Row Action Bar */}
            <div className="mb-6 md:mb-8">
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="font-mono text-[12px] font-medium uppercase tracking-[0.06em] text-[var(--accent-signal-ink)]">
                  0{index + 1} · {project.category}
                </span>
                <span className="hidden text-[var(--border-hairline)] sm:inline" aria-hidden="true">
                  /
                </span>
                <span className="font-mono text-[11.5px] text-[var(--text-secondary)]">
                  {index === 0 ? 'Stages 02–05 · Delivery Pipeline' : 'Stage 06 · Cloud Architecture'}
                </span>
              </div>

              <h2
                className="mt-2 font-display font-bold tracking-[-0.03em] text-[var(--text-primary)]"
                style={{
                  fontSize: 'clamp(2.15rem, 4.4vw, 4rem)',
                  lineHeight: 0.96,
                }}
              >
                {project.title}
              </h2>

              <p className="mt-3 max-w-[66ch] font-sans text-[16.5px] leading-[1.58] text-[var(--text-secondary)] sm:text-[18px]">
                {project.leadSentence}
              </p>

              {/* Balanced single-row desktop action bar (zero orphan wrapping at 1440px/1920px) */}
              <div className="mt-5 flex flex-wrap items-center gap-3 md:gap-4 lg:flex-nowrap">
                <a
                  href={`/work/${project.slug}`}
                  data-case-link={`work-${project.slug}`}
                  onClick={(e) => {
                    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return
                    e.preventDefault()
                    onOpenCaseStudy(project.slug, { initiatorKey: `work-${project.slug}` })
                  }}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-md bg-[var(--text-primary)] px-5 font-sans text-[14px] font-medium whitespace-nowrap text-[var(--bg-primary)] transition-colors duration-150 hover:bg-[var(--accent-signal)] hover:text-[var(--accent-on-signal)]"
                >
                  Read case study
                  <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
                </a>

                <a
                  href={`/work/${project.slug}?tour=1`}
                  data-case-link={`tour-${project.slug}`}
                  onClick={(e) => {
                    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return
                    e.preventDefault()
                    onOpenCaseStudy(project.slug, {
                      tourStep: 1,
                      initiatorKey: `tour-${project.slug}`,
                    })
                  }}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 font-sans text-[14px] font-medium whitespace-nowrap text-[var(--text-primary)] transition-colors duration-150 hover:border-[var(--accent-signal)] hover:text-[var(--accent-signal-ink)]"
                >
                  <Compass className="h-4 w-4 shrink-0 text-[var(--accent-signal-ink)]" aria-hidden="true" />
                  Take a guided tour
                </a>

                {project.slug === 'three-tier-aws' && (
                  <a
                    href="/work/three-tier-aws?mode=simulate&node=external-alb"
                    data-case-link="work-three-tier-aws-simulate"
                    onClick={(e) => {
                      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return
                      e.preventDefault()
                      onOpenCaseStudy(project.slug, {
                        mode: 'simulate',
                        node: 'external-alb',
                        initiatorKey: 'work-three-tier-aws-simulate',
                      })
                    }}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 font-sans text-[14px] font-medium whitespace-nowrap text-[var(--accent-signal-ink)] transition-colors duration-150 hover:border-[var(--accent-signal)] hover:bg-[var(--bg-elevated)]"
                  >
                    <ShieldAlert className="h-4 w-4 shrink-0" aria-hidden="true" />
                    Try a target failure
                  </a>
                )}

                <a
                  href={project.repoUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex min-h-[44px] items-center gap-1.5 px-2 font-sans text-[14px] whitespace-nowrap text-[var(--text-secondary)] underline decoration-[var(--border-hairline)] underline-offset-4 transition-colors duration-150 hover:text-[var(--accent-signal-ink)] hover:decoration-[var(--accent-signal)]"
                >
                  View repository
                  <ArrowUpRight className="h-4 w-4 shrink-0" aria-hidden="true" />
                </a>
              </div>
            </div>

            {/* Project Artwork & Interactive System Drawing */}
            <ProjectDiagram
              project={project}
              reducedMotion={reducedMotion}
              showSpatialTrigger={index === 1}
            />

            {/* Project 01 Architectural Narrative Strip (Stages 03–05 landmarks for SignalSpine) */}
            {project.slug === 'devsecops-on-eks' && (
              <div className="mt-6 grid grid-cols-1 gap-3 md:grid-cols-3">
                {EKS_NARRATIVE_MILESTONES.map((milestone) => (
                  <button
                    key={milestone.stage}
                    type="button"
                    data-narrative-stage={milestone.stage}
                    onClick={() =>
                      onOpenCaseStudy('devsecops-on-eks', {
                        node: milestone.node,
                        initiatorKey: `stage-${milestone.stage}`,
                      })
                    }
                    className="group flex min-h-[44px] flex-col justify-between rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 text-left transition-colors duration-150 hover:border-[var(--accent-signal)] focus-visible:border-[var(--accent-signal)]"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-[11.5px] font-medium uppercase tracking-[0.06em] text-[var(--accent-signal-ink)]">
                          Stage {milestone.stage}
                        </span>
                        <ArrowRight
                          className="h-3.5 w-3.5 text-[var(--text-secondary)] transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-[var(--accent-signal-ink)]"
                          aria-hidden="true"
                        />
                      </div>
                      <h3 className="mt-1.5 font-sans text-[15px] font-semibold text-[var(--text-primary)] group-hover:text-[var(--accent-signal-ink)]">
                        {milestone.title}
                      </h3>
                      <p className="mt-1 font-sans text-[13.5px] leading-[1.5] text-[var(--text-secondary)]">
                        {milestone.detail}
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </article>
        ))}
      </div>
    </section>
  )
}
