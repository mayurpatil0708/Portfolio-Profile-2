import { useState } from 'react'
import {
  ArrowRight,
  ArrowUpRight,
  ChevronDown,
  Compass,
  FileDown,
  Layers,
  ShieldAlert,
} from 'lucide-react'
import { PROJECTS } from '../data/projects'
import { useMediaQuery } from '../hooks/useMediaQuery'
import { ProjectDiagram } from './diagrams/ProjectDiagram'
import { ShareControl } from './ShareControl'
import { TermTooltip } from './TermTooltip'
import type { WorkIndexProps } from '../types/portfolio'

const EKS_NARRATIVE_MILESTONES = [
  {
    stage: '03',
    title: 'Infrastructure provisioning',
    detail:
      'EKS_TERRAFORM/ parameterized apply/destroy pipeline with S3 remote state isolated from app commits.',
    node: 'terraform',
  },
  {
    stage: '04',
    title: 'Security verification',
    detail:
      'Enforcing SonarQube Quality Gate (/sonarqube-webhook/) paired with OWASP & Trivy FS/Image reports.',
    node: 'sonarqube',
  },
  {
    stage: '05',
    title: 'Container deployment',
    detail:
      'Two-stage node:20-alpine → nginx:stable-alpine image pushed to Docker Hub and rolled onto EKS.',
    node: 'eks',
  },
] as const

export function WorkIndex({ onOpenCaseStudy, reducedMotion }: WorkIndexProps) {
  const isDesktop = useMediaQuery('(min-width: 768px)')
  const [expandedDiagrams, setExpandedDiagrams] = useState<Record<string, boolean>>({})

  const publishedProjects = PROJECTS.filter(
    (project) => !('published' in project) || (project as { published?: boolean }).published !== false,
  )

  const toggleDiagram = (slug: string) => {
    setExpandedDiagrams((prev) => ({ ...prev, [slug]: !prev[slug] }))
  }

  return (
    <section
      id="work"
      className="border-b border-[var(--border-hairline)] bg-[var(--bg-primary)] text-[var(--text-primary)]"
    >
      <div className="atlas-container divide-y divide-[var(--border-hairline)]">
        {publishedProjects.map((project, index) => {
          const isDiagramExpanded = Boolean(expandedDiagrams[project.slug])
          const showFullDiagram = isDesktop || isDiagramExpanded
          const panelId = `work-architecture-${project.slug}`

          const brief = project.brief as typeof project.brief & {
            problem?: string
            tools?: string[]
            outcome?: string
          }
          const problemText = brief.problem ?? project.caseStudy.problem ?? brief.whatIBuilt
          const contributionText = brief.personalContribution
          const toolsList = brief.tools ?? project.caseStudy.fullToolchain.slice(0, 6)
          const outcomeText = brief.outcome ?? brief.whatIBuilt

          return (
            <article
              key={project.slug}
              id={project.slug === 'three-tier-aws' ? 'cloud-architecture' : undefined}
              data-project-slug={project.slug}
              className={`${index === 0 ? 'pb-9 pt-8 md:pb-14 md:pt-12' : 'py-9 md:py-14'} ${
                project.includeInResume ? '' : 'print:hidden'
              }`}
            >
              {/* Spread Header: Editorial Title + Lead Sentence */}
              <div className="mb-5 md:mb-6">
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
                    fontSize: 'clamp(2rem, 4.4vw, 3.85rem)',
                    lineHeight: 0.96,
                  }}
                >
                  {project.title}
                </h2>

                <p className="mt-2.5 max-w-[66ch] font-sans text-[15.5px] leading-[1.56] text-[var(--text-secondary)] sm:text-[17.5px]">
                  {project.leadSentence}
                </p>

                {/* Structured 4-part Recruiter Brief: Problem, Contribution, Tools, Outcome */}
                <dl className="mt-4 grid grid-cols-1 gap-3 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 sm:grid-cols-2 lg:grid-cols-4">
                  <div className="min-w-0">
                    <dt className="font-mono text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--accent-signal-ink)]">
                      Problem
                    </dt>
                    <dd className="mt-1 font-sans text-[13.5px] leading-[1.5] text-[var(--text-secondary)]">
                      {problemText}
                    </dd>
                  </div>

                  <div className="min-w-0">
                    <dt className="font-mono text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--accent-signal-ink)]">
                      Mayur&apos;s contribution
                    </dt>
                    <dd className="mt-1 font-sans text-[13.5px] leading-[1.5] text-[var(--text-secondary)]">
                      {contributionText}
                    </dd>
                  </div>

                  <div className="min-w-0">
                    <dt className="font-mono text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--accent-signal-ink)]">
                      Tools
                    </dt>
                    <dd className="mt-1.5 flex flex-wrap gap-1.5">
                      {toolsList.map((tool) => (
                        <span
                          key={tool}
                          className="rounded border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-2 py-0.5 font-mono text-[11px] text-[var(--text-primary)]"
                        >
                          {tool}
                        </span>
                      ))}
                    </dd>
                  </div>

                  <div className="min-w-0">
                    <dt className="font-mono text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--accent-signal-ink)]">
                      Outcome
                    </dt>
                    <dd className="mt-1 font-sans text-[13.5px] leading-[1.5] text-[var(--text-secondary)]">
                      {outcomeText}
                    </dd>
                  </div>
                </dl>

                {/* Inline glossary cue for key architecture concepts */}
                <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[11.5px] text-[var(--text-secondary)]">
                  <span className="uppercase tracking-[0.05em]">Key concepts:</span>
                  {project.slug === 'devsecops-on-eks' ? (
                    <>
                      <TermTooltip term="Quality Gate" />
                      <span aria-hidden="true">·</span>
                      <TermTooltip term="Readiness Probe" />
                    </>
                  ) : (
                    <>
                      <TermTooltip term="Multi-AZ" />
                      <span aria-hidden="true">·</span>
                      <TermTooltip term="ASG" />
                      <span aria-hidden="true">·</span>
                      <TermTooltip term="NAT Gateway" />
                    </>
                  )}
                </div>

                {/* Primary Evidence CTA + Compact Secondary Access */}
                <div className="mt-4 flex flex-wrap items-center gap-2.5 md:mt-5 md:gap-3">
                  <a
                    href={`/work/${project.slug}`}
                    data-case-link={`work-${project.slug}`}
                    onClick={(e) => {
                      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return
                      e.preventDefault()
                      onOpenCaseStudy(project.slug, { initiatorKey: `work-${project.slug}` })
                    }}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-md bg-[var(--accent-signal)] px-4 font-sans text-[14px] font-semibold whitespace-nowrap text-[var(--accent-on-signal)] transition-opacity duration-150 hover:opacity-90 sm:px-5"
                  >
                    Inspect case study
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
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3.5 font-sans text-[13.5px] font-medium whitespace-nowrap text-[var(--text-primary)] transition-colors duration-150 hover:border-[var(--accent-signal)] hover:text-[var(--accent-signal-ink)]"
                  >
                    <Compass className="h-4 w-4 shrink-0 text-[var(--accent-signal-ink)]" aria-hidden="true" />
                    Guided tour
                  </a>

                  {project.slug === 'three-tier-aws' && (
                    <>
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
                        className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3.5 font-sans text-[13.5px] font-medium whitespace-nowrap text-[var(--accent-signal-ink)] transition-colors duration-150 hover:border-[var(--accent-signal)] hover:bg-[var(--bg-elevated)]"
                      >
                        <ShieldAlert className="h-4 w-4 shrink-0" aria-hidden="true" />
                        Failure sim
                      </a>

                      <a
                        href="/Mayur-Patil-Three-Tier-AWS-Architecture.pdf"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3.5 font-sans text-[13.5px] font-medium whitespace-nowrap text-[var(--text-primary)] transition-colors duration-150 hover:border-[var(--accent-signal)] hover:text-[var(--accent-signal-ink)]"
                      >
                        <FileDown className="h-4 w-4 shrink-0 text-[var(--accent-signal-ink)]" aria-hidden="true" />
                        Architecture PDF
                      </a>
                    </>
                  )}

                  <a
                    href={project.repoUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex min-h-[44px] items-center gap-1.5 px-2 font-sans text-[13.5px] whitespace-nowrap text-[var(--text-secondary)] underline decoration-[var(--border-hairline)] underline-offset-4 transition-colors duration-150 hover:text-[var(--accent-signal-ink)] hover:decoration-[var(--accent-signal)]"
                  >
                    Repository
                    <ArrowUpRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  </a>

                  <ShareControl
                    projectSlug={project.slug}
                    projectTitle={project.title}
                    showArchitecturePdfOption={project.slug === 'three-tier-aws'}
                  />
                </div>
              </div>

              {/* Mobile disclosure trigger: keeps full interactive diagram optional on narrow phones */}
              {!isDesktop && (
                <button
                  type="button"
                  aria-expanded={isDiagramExpanded}
                  aria-controls={panelId}
                  onClick={() => toggleDiagram(project.slug)}
                  className="flex min-h-[46px] w-full items-center justify-between gap-3 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 font-sans text-[14px] font-medium text-[var(--text-primary)] transition-colors hover:border-[var(--accent-signal)]"
                >
                  <span className="inline-flex items-center gap-2">
                    <Layers className="h-4 w-4 shrink-0 text-[var(--accent-signal-ink)]" aria-hidden="true" />
                    <span>
                      {isDiagramExpanded
                        ? 'Hide interactive architecture'
                        : 'Explore interactive architecture'}
                    </span>
                  </span>
                  <ChevronDown
                    className={`h-4 w-4 shrink-0 text-[var(--text-secondary)] transition-transform duration-200 ${
                      isDiagramExpanded ? 'rotate-180' : ''
                    }`}
                    aria-hidden="true"
                  />
                </button>
              )}

              {/* Project Artwork & Interactive System Drawing */}
              {showFullDiagram && (
                <div id={panelId} className={isDesktop ? undefined : 'mt-4'}>
                  <ProjectDiagram
                    project={project}
                    reducedMotion={reducedMotion}
                    showSpatialTrigger={index === 1}
                  />

                  {/* Project 01 Architectural Narrative Strip (Stages 03–05 landmarks for SignalSpine) */}
                  {project.slug === 'devsecops-on-eks' && (
                    <div className="mt-5 grid grid-cols-1 gap-3 md:mt-6 md:grid-cols-3">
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
                </div>
              )}
            </article>
          )
        })}
      </div>
    </section>
  )
}
