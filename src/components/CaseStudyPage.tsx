import { useEffect, useRef } from 'react'
import { ArrowLeft, ArrowRight, ArrowUpRight, ChevronDown, FileCode2 } from 'lucide-react'
import { getOtherProject, type ProjectRecord } from '../data/projects'
import { ProjectDiagram } from './diagrams/ProjectDiagram'

interface CaseStudyPageProps {
  project: ProjectRecord
  selectedNode?: string
  onSelectNode: (nodeId: string) => void
  onBackToWork: () => void
  onOpenProject: (slug: string, node?: string) => void
  onGoContact: () => void
  reducedMotion: boolean
}

function InlineProse({ text }: { text: string }) {
  const parts = text.split(/(`[^`]+`)/g)
  return (
    <>
      {parts.map((part, i) =>
        part.startsWith('`') && part.endsWith('`') && part.length > 2 ? (
          <code
            key={i}
            className="border border-[var(--paper-rule)] bg-[var(--paper-raised)] px-1.5 py-0.5 font-mono text-[0.86em] text-[var(--paper-ink)]"
          >
            {part.slice(1, -1)}
          </code>
        ) : (
          part
        ),
      )}
    </>
  )
}

export function CaseStudyPage({
  project,
  selectedNode,
  onSelectNode,
  onBackToWork,
  onOpenProject,
  onGoContact,
  reducedMotion,
}: CaseStudyPageProps) {
  const headingRef = useRef<HTMLHeadingElement>(null)
  const diagramRef = useRef<HTMLElement>(null)
  const otherProject = getOtherProject(project.slug)

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' })
    if (selectedNode && diagramRef.current) {
      window.requestAnimationFrame(() => {
        diagramRef.current?.scrollIntoView({
          behavior: reducedMotion ? 'auto' : 'smooth',
          block: 'start',
        })
      })
    } else {
      headingRef.current?.focus()
    }
  }, [project.slug, selectedNode, reducedMotion])

  const focusDecisionNode = () => {
    onSelectNode(project.caseStudy.keyDecision.focusNode)
    diagramRef.current?.scrollIntoView({
      behavior: reducedMotion ? 'auto' : 'smooth',
      block: 'start',
    })
  }

  return (
    <main className="surface-paper min-h-screen bg-[var(--paper)] pb-20 pt-8 text-[var(--paper-ink)] md:pt-12">
      <div className="atlas-container">
        {/* Top Navigation Bar */}
        <div className="mb-8 flex flex-wrap items-center justify-between gap-4 border-b border-[var(--paper-rule)] pb-4">
          <a
            href="/#work"
            onClick={(e) => {
              if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return
              e.preventDefault()
              onBackToWork()
            }}
            className="inline-flex min-h-[44px] items-center gap-2 font-sans text-[14px] text-[var(--paper-ink)] transition-colors duration-150 hover:text-[var(--vermilion-dark)]"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Back to projects
          </a>

          <a
            href={project.repoUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex min-h-[42px] items-center gap-1.5 bg-[var(--paper-ink)] px-4 font-sans text-[13.5px] font-medium text-[var(--paper-raised)] transition-colors duration-150 hover:bg-[var(--vermilion-dark)]"
          >
            View repository
            <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
          </a>
        </div>

        {/* Summary Header */}
        <header className="mb-10 max-w-[66ch]">
          <p className="mb-2 font-sans text-[14px] font-medium text-[var(--vermilion-dark)]">
            {project.category}
          </p>
          <h1
            ref={headingRef}
            tabIndex={-1}
            className="font-display font-bold tracking-[-0.03em] text-[var(--paper-ink)] focus:outline-none"
            style={{ fontSize: 'clamp(2.5rem, 5.4vw, 4.75rem)', lineHeight: 0.94 }}
          >
            {project.title}
          </h1>
          <p className="atlas-prose mt-4 text-[var(--paper-muted)]">
            {project.caseStudy.summary}
          </p>
        </header>

        {/* Main Interactive Drawing */}
        <section
          ref={diagramRef}
          className="mb-14 border-b border-[var(--paper-rule)] pb-12"
          aria-label={`${project.title} system drawing`}
        >
          <ProjectDiagram
            project={project}
            reducedMotion={reducedMotion}
            selectedNode={selectedNode}
            onSelectNode={onSelectNode}
          />
        </section>

        {/* Four Editorial Questions (60–70ch reading column) */}
        <div className="max-w-[66ch] space-y-12">
          {/* 1. What problem did I solve? */}
          <section aria-labelledby="q1-problem">
            <h2
              id="q1-problem"
              className="mb-3 font-display text-[28px] font-bold tracking-[-0.02em] text-[var(--paper-ink)]"
            >
              What problem did I solve?
            </h2>
            <p className="atlas-prose">
              <InlineProse text={project.caseStudy.problem} />
            </p>
          </section>

          {/* 2. What did I personally build? */}
          <section
            className="border-t border-[var(--paper-rule)] pt-10"
            aria-labelledby="q2-build"
          >
            <h2
              id="q2-build"
              className="mb-4 font-display text-[28px] font-bold tracking-[-0.02em] text-[var(--paper-ink)]"
            >
              What did I personally build?
            </h2>
            <div className="space-y-4">
              {project.caseStudy.personalBuild.map((para, i) => (
                <p key={i} className="atlas-prose">
                  <InlineProse text={para} />
                </p>
              ))}
            </div>
          </section>

          {/* 3. Which engineering decision matters most? (Claim + Figure Location + Source Artifact) */}
          <section
            className="border-t border-[var(--paper-rule)] pt-10"
            aria-labelledby="q3-decision"
          >
            <h2
              id="q3-decision"
              className="mb-4 font-display text-[28px] font-bold tracking-[-0.02em] text-[var(--paper-ink)]"
            >
              Which engineering decision matters most?
            </h2>

            <div className="border-l-2 border-[var(--vermilion-dark)] bg-[var(--paper-raised)] p-5">
              <h3 className="font-sans text-[18px] font-semibold leading-[1.35] text-[var(--paper-ink)]">
                <InlineProse text={project.caseStudy.keyDecision.claim} />
              </h3>

              <p className="atlas-prose mt-3 text-[var(--paper-muted)]">
                <InlineProse text={project.caseStudy.keyDecision.explanation} />
              </p>

              <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--paper-rule)] pt-3.5 text-[13.5px]">
                <button
                  type="button"
                  onClick={focusDecisionNode}
                  className="font-sans font-medium text-[var(--vermilion-dark)] underline decoration-[var(--paper-rule)] underline-offset-4 hover:text-[var(--paper-ink)]"
                >
                  Locate in drawing: {project.caseStudy.keyDecision.figureLocation}
                </button>

                <a
                  href={project.caseStudy.keyDecision.sourceUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 font-mono text-[12px] text-[var(--steel-dark)] underline"
                >
                  <FileCode2 className="h-3.5 w-3.5" aria-hidden="true" />
                  {project.caseStudy.keyDecision.sourceRef}
                  <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                </a>
              </div>
            </div>

            {/* Secondary Decisions & Full Toolchain behind accessible disclosures */}
            <div className="mt-6 space-y-2 border-y border-[var(--paper-rule)] divide-y divide-[var(--paper-rule)]">
              <details className="group py-3">
                <summary className="flex cursor-pointer list-none items-center justify-between font-sans text-[15px] font-medium text-[var(--paper-ink)]">
                  <span>Supporting design choices</span>
                  <ChevronDown className="h-4 w-4 text-[var(--paper-muted)] transition-transform group-open:rotate-180" aria-hidden="true" />
                </summary>
                <div className="mt-3 space-y-4">
                  {project.caseStudy.secondaryDecisions.map((sec) => (
                    <div key={sec.title} className="border-l border-[var(--paper-rule)] pl-3.5">
                      <div className="font-sans text-[15px] font-semibold text-[var(--paper-ink)]">
                        {sec.title}
                      </div>
                      <p className="mt-1 font-sans text-[14.5px] leading-[1.55] text-[var(--paper-muted)]">
                        <InlineProse text={sec.detail} />
                      </p>
                      <a
                        href={sec.sourceUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="mt-1 inline-flex items-center gap-1 font-mono text-[11.5px] text-[var(--steel-dark)] underline"
                      >
                        {sec.sourceRef}
                        <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
                      </a>
                    </div>
                  ))}
                </div>
              </details>

              <details className="group py-3">
                <summary className="flex cursor-pointer list-none items-center justify-between font-sans text-[15px] font-medium text-[var(--paper-ink)]">
                  <span>Full toolchain used in this build</span>
                  <ChevronDown className="h-4 w-4 text-[var(--paper-muted)] transition-transform group-open:rotate-180" aria-hidden="true" />
                </summary>
                <ul className="mt-3 grid grid-cols-1 gap-1.5 font-mono text-[12px] text-[var(--paper-muted)] sm:grid-cols-2">
                  {project.caseStudy.fullToolchain.map((tool) => (
                    <li key={tool}>{tool}</li>
                  ))}
                </ul>
              </details>
            </div>
          </section>

          {/* 4. What evidence can the reader inspect? */}
          <section
            className="border-t border-[var(--paper-rule)] pt-10"
            aria-labelledby="q4-evidence"
          >
            <h2
              id="q4-evidence"
              className="mb-4 font-display text-[28px] font-bold tracking-[-0.02em] text-[var(--paper-ink)]"
            >
              What evidence can the reader inspect?
            </h2>

            <div className="divide-y divide-[var(--paper-rule)] border-y border-[var(--paper-rule)]">
              {project.caseStudy.evidence.map((ev) => (
                <div key={ev.label} className="py-4">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <span className="font-mono text-[13px] font-medium text-[var(--paper-ink)]">
                      {ev.label}
                    </span>
                    <a
                      href={ev.sourceUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 font-sans text-[13.5px] font-medium text-[var(--vermilion-dark)] underline"
                    >
                      Open artifact
                      <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </a>
                  </div>
                  <p className="mt-1.5 font-sans text-[15px] leading-[1.55] text-[var(--paper-muted)]">
                    <InlineProse text={ev.detail} />
                  </p>
                </div>
              ))}
            </div>
          </section>

          {/* Footer Continuity: Other Project + Direct Contact */}
          <section className="flex flex-wrap items-center justify-between gap-4 border-t border-[var(--paper-rule)] pt-10">
            <a
              href={`/work/${otherProject.slug}`}
              onClick={(e) => {
                if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return
                e.preventDefault()
                onOpenProject(otherProject.slug)
              }}
              className="group inline-flex min-h-[48px] items-center gap-3 bg-[var(--paper-ink)] px-5 py-3 text-[var(--paper-raised)] transition-colors duration-150 hover:bg-[var(--vermilion-dark)]"
            >
              <span className="text-left">
                <span className="block font-sans text-[11px] text-[#C8C5BC]">
                  Continue to next project
                </span>
                <span className="block font-display text-[19px] font-semibold leading-tight">
                  {otherProject.title}
                </span>
              </span>
              <ArrowRight
                className="h-4 w-4 transition-transform duration-150 group-hover:translate-x-1"
                aria-hidden="true"
              />
            </a>

            <a
              href="/#contact"
              onClick={(e) => {
                if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return
                e.preventDefault()
                onGoContact()
              }}
              className="inline-flex min-h-[44px] items-center font-sans text-[15px] text-[var(--paper-ink)] underline decoration-[var(--paper-rule)] underline-offset-4 hover:text-[var(--vermilion-dark)] hover:decoration-[var(--vermilion-dark)]"
            >
              Get in touch with Mayur →
            </a>
          </section>
        </div>
      </div>
    </main>
  )
}
