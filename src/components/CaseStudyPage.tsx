import { useEffect, useRef, useState } from 'react'
import { motion } from 'framer-motion'
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  ChevronDown,
  Download,
  FileCode2,
  Printer,
} from 'lucide-react'
import { getNodeEvidence } from '../data/evidence'
import { getOtherProject, type ProjectRecord } from '../data/projects'
import { InlineProse } from './InlineProse'
import { ProjectDiagram } from './diagrams/ProjectDiagram'
import type { AwsSectionMode } from './diagrams/AwsVpcSection'

interface CaseStudyPageProps {
  project: ProjectRecord
  selectedNode?: string
  initialAwsMode?: AwsSectionMode
  onSelectNode: (nodeId: string) => void
  onChangeAwsMode: (mode: AwsSectionMode) => void
  onBackToWork: () => void
  onOpenProject: (slug: string, node?: string) => void
  onOpenSheetView: () => void
  onGoContact: () => void
  reducedMotion: boolean
}

export function CaseStudyPage({
  project,
  selectedNode,
  initialAwsMode = 'request',
  onSelectNode,
  onChangeAwsMode,
  onBackToWork,
  onOpenProject,
  onOpenSheetView,
  onGoContact,
  reducedMotion,
}: CaseStudyPageProps) {
  const headingRef = useRef<HTMLHeadingElement>(null)
  const diagramRef = useRef<HTMLElement>(null)
  const [openEvidenceSignal, setOpenEvidenceSignal] = useState(0)
  const otherProject = getOtherProject(project.slug)

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' })
    setOpenEvidenceSignal(0)
    headingRef.current?.focus({ preventScroll: true })
  }, [project.slug])

  const jumpToNode = (nodeId: string, openInspector = false) => {
    if (project.slug === 'three-tier-aws' && initialAwsMode === 'simulate') {
      onChangeAwsMode('request')
    }
    onSelectNode(nodeId)
    if (openInspector) setOpenEvidenceSignal((n) => n + 1)
    diagramRef.current?.scrollIntoView({
      behavior: reducedMotion ? 'auto' : 'smooth',
      block: 'start',
    })
  }

  const featuredEvidence = getNodeEvidence(project.slug, project.brief.proofNode)

  return (
    <main className="surface-paper min-h-screen bg-[var(--paper)] pb-20 pt-8 text-[var(--paper-ink)] md:pt-12">
      <div className="atlas-container">
        {/* Top Utility Navigation */}
        <div className="mb-7 flex flex-wrap items-center justify-between gap-4 border-b border-[var(--paper-rule)] pb-4">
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

        {/* A. Project Title & Compact 30-Second Brief */}
        <motion.header
          key={project.slug}
          initial={reducedMotion ? false : { opacity: 0.9, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.26, ease: [0.22, 1, 0.36, 1] }}
          className="mb-8"
        >
          <p className="mb-2 font-mono text-[12px] font-medium uppercase tracking-[0.06em] text-[var(--vermilion-dark)]">
            {project.category}
          </p>
          <h1
            ref={headingRef}
            tabIndex={-1}
            className="font-display font-bold tracking-[-0.03em] text-[var(--paper-ink)] focus:outline-none"
            style={{ fontSize: 'clamp(2.4rem, 5.2vw, 4.5rem)', lineHeight: 0.94 }}
          >
            {project.title}
          </h1>

          {/* 30-Second Brief (3-column definition list on desktop, stacked on phone) */}
          <dl className="mt-5 grid grid-cols-1 gap-5 border-y border-[var(--paper-rule)] py-4 md:grid-cols-3 md:gap-8">
            <div>
              <dt className="font-mono text-[11px] uppercase tracking-[0.06em] text-[var(--vermilion-dark)]">
                What I built
              </dt>
              <dd className="mt-1.5 font-sans text-[15px] leading-[1.55] text-[var(--paper-ink)]">
                <InlineProse text={project.brief.whatIBuilt} />
              </dd>
            </div>

            <div className="md:border-l md:border-[var(--paper-rule)] md:pl-6">
              <dt className="font-mono text-[11px] uppercase tracking-[0.06em] text-[var(--vermilion-dark)]">
                What I personally implemented
              </dt>
              <dd className="mt-1.5 font-sans text-[15px] leading-[1.55] text-[var(--paper-ink)]">
                <InlineProse text={project.brief.personalContribution} />
              </dd>
            </div>

            <div className="md:border-l md:border-[var(--paper-rule)] md:pl-6">
              <dt className="font-mono text-[11px] uppercase tracking-[0.06em] text-[var(--vermilion-dark)]">
                Where to see the proof
              </dt>
              <dd className="mt-1.5 font-sans text-[15px] leading-[1.55] text-[var(--paper-muted)]">
                {featuredEvidence && (
                  <span className="mb-2 block text-[var(--paper-ink)]">
                    <InlineProse text={featuredEvidence.establishes} />
                  </span>
                )}
                <a
                  href={project.brief.proofHref}
                  onClick={(e) => {
                    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return
                    e.preventDefault()
                    jumpToNode(project.brief.proofNode, true)
                  }}
                  className="inline-flex min-h-[36px] items-center gap-1.5 font-sans text-[14px] font-medium text-[var(--vermilion-dark)] underline decoration-[var(--paper-rule)] underline-offset-4 hover:text-[var(--paper-ink)]"
                >
                  <FileCode2 className="h-3.5 w-3.5" aria-hidden="true" />
                  {project.brief.proofLabel}
                </a>
              </dd>
            </div>
          </dl>
        </motion.header>

        {/* B & C. Main Engineering Drawing, Controls, Contextual Explanation & Inline Evidence */}
        <section
          ref={diagramRef}
          className="mb-12 border-b border-[var(--paper-rule)] pb-10"
          aria-label={`${project.title} system drawing`}
        >
          <ProjectDiagram
            project={project}
            reducedMotion={reducedMotion}
            selectedNode={selectedNode}
            onSelectNode={onSelectNode}
            allowSimulation={project.slug === 'three-tier-aws'}
            awsMode={initialAwsMode}
            onAwsModeChange={onChangeAwsMode}
            showEvidenceInspector={true}
            initialEvidenceOpen={openEvidenceSignal > 0}
            showSheetDownload={project.slug === 'three-tier-aws'}
            onOpenSheetView={onOpenSheetView}
          />
        </section>

        {/* D. Engineering Note + Supporting Case-Study Context (60–68ch measure) */}
        <div className="max-w-[66ch] space-y-12">
          {/* D. Engineering Note (100–150 words) */}
          <section
            id={project.engineeringNote.anchorId}
            aria-labelledby="engineering-note-heading"
            className="border-l-2 border-[var(--vermilion-dark)] bg-[var(--paper-raised)] p-5 sm:p-6"
          >
            <p className="mb-1 font-mono text-[11px] uppercase tracking-[0.06em] text-[var(--vermilion-dark)]">
              Engineering Note
            </p>
            <h2
              id="engineering-note-heading"
              className="font-display text-[26px] font-bold leading-[1.1] tracking-[-0.02em] text-[var(--paper-ink)] sm:text-[28px]"
            >
              {project.engineeringNote.title}
            </h2>

            <div className="mt-4 space-y-3.5">
              {project.engineeringNote.paragraphs.map((para, idx) => (
                <p key={idx} className="atlas-prose text-[var(--paper-ink)]">
                  <InlineProse text={para} />
                </p>
              ))}
            </div>

            <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--paper-rule)] pt-3.5">
              <button
                type="button"
                onClick={() => jumpToNode(project.engineeringNote.relatedNode, true)}
                className="font-sans text-[13.5px] font-medium text-[var(--vermilion-dark)] underline decoration-[var(--paper-rule)] underline-offset-4 hover:text-[var(--paper-ink)]"
              >
                Inspect in figure: {project.engineeringNote.relatedNodeLabel} ↑
              </button>

              <div className="flex flex-wrap items-center gap-3">
                {project.engineeringNote.sources.map((src) => (
                  <a
                    key={src.label}
                    href={src.url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 font-mono text-[11.5px] text-[var(--steel-dark)] underline decoration-[var(--paper-rule)] underline-offset-4 hover:text-[var(--vermilion-dark)]"
                  >
                    {src.label}
                    <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
                  </a>
                ))}
              </div>
            </div>
          </section>

          {/* Supporting Context: Problem, Personal Build & Full Evidence */}
          <section className="border-t border-[var(--paper-rule)] pt-10" aria-labelledby="q1-problem">
            <h2
              id="q1-problem"
              className="mb-3 font-display text-[26px] font-bold tracking-[-0.02em] text-[var(--paper-ink)]"
            >
              Problem and implementation context
            </h2>
            <p className="atlas-prose">
              <InlineProse text={project.caseStudy.problem} />
            </p>
            <div className="mt-4 space-y-3">
              {project.caseStudy.personalBuild.map((para, i) => (
                <p key={i} className="atlas-prose text-[var(--paper-muted)]">
                  <InlineProse text={para} />
                </p>
              ))}
            </div>

            {/* Supporting Decisions & Full Toolchain behind accessible disclosures */}
            <div className="mt-6 divide-y divide-[var(--paper-rule)] border-y border-[var(--paper-rule)]">
              <details className="group py-3">
                <summary className="flex cursor-pointer list-none items-center justify-between font-sans text-[15px] font-medium text-[var(--paper-ink)]">
                  <span>Supporting design choices</span>
                  <ChevronDown
                    className="h-4 w-4 text-[var(--paper-muted)] transition-transform group-open:rotate-180"
                    aria-hidden="true"
                  />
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
                  <ChevronDown
                    className="h-4 w-4 text-[var(--paper-muted)] transition-transform group-open:rotate-180"
                    aria-hidden="true"
                  />
                </summary>
                <ul className="mt-3 grid grid-cols-1 gap-1.5 font-mono text-[12px] text-[var(--paper-muted)] sm:grid-cols-2">
                  {project.caseStudy.fullToolchain.map((tool) => (
                    <li key={tool}>{tool}</li>
                  ))}
                </ul>
              </details>
            </div>
          </section>

          {/* Verified Evidence Index */}
          <section className="border-t border-[var(--paper-rule)] pt-10" aria-labelledby="q4-evidence">
            <h2
              id="q4-evidence"
              className="mb-4 font-display text-[26px] font-bold tracking-[-0.02em] text-[var(--paper-ink)]"
            >
              Verified repository evidence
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

          {/* E. Next Project, Contact & Architecture Sheet Download Actions */}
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

            <div className="flex flex-wrap items-center gap-5">
              {project.slug === 'three-tier-aws' && (
                <>
                  <a
                    href="/Mayur-Patil-Three-Tier-AWS-Architecture.pdf"
                    download="Mayur-Patil-Three-Tier-AWS-Architecture.pdf"
                    className="inline-flex min-h-[44px] items-center gap-1.5 font-sans text-[14.5px] font-medium text-[var(--paper-ink)] underline decoration-[var(--paper-rule)] underline-offset-4 hover:text-[var(--vermilion-dark)]"
                  >
                    <Download className="h-4 w-4" aria-hidden="true" />
                    Download architecture sheet
                  </a>
                  <a
                    href="/work/three-tier-aws/sheet"
                    onClick={(e) => {
                      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return
                      e.preventDefault()
                      onOpenSheetView()
                    }}
                    className="inline-flex min-h-[44px] items-center gap-1.5 font-sans text-[14.5px] text-[var(--paper-muted)] underline decoration-[var(--paper-rule)] underline-offset-4 hover:text-[var(--paper-ink)]"
                  >
                    <Printer className="h-4 w-4" aria-hidden="true" />
                    Print-friendly sheet
                  </a>
                </>
              )}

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
            </div>
          </section>
        </div>
      </div>
    </main>
  )
}
