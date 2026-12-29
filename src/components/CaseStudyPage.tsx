import { useCallback, useEffect, useRef, useState } from 'react'
import { motion } from 'framer-motion'
import {
  Activity,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ArrowUpRight,
  Boxes,
  ChevronDown,
  Compass,
  DollarSign,
  Download,
  FileCode2,
  GitBranch,
  Layers,
  Printer,
} from 'lucide-react'
import { getNodeEvidence } from '../data/evidence'
import { getOtherProject } from '../data/projects'
import type { CaseStudyPageProps, LabView } from '../types/portfolio'
import { GuidedTourBar } from './GuidedTourBar'
import { InlineProse } from './InlineProse'
import { ShareControl } from './ShareControl'
import { ProjectDiagram } from './diagrams/ProjectDiagram'

interface ContextualLabLink {
  view: LabView
  label: string
  detail: string
  Icon: typeof GitBranch
}

const CONTEXTUAL_LAB_LINKS: Record<string, readonly ContextualLabLink[]> = {
  'devsecops-on-eks': [
    {
      view: 'pipeline',
      label: 'Explore Pipeline Simulator',
      detail: 'Run the 10-stage release graph & fix a failed gate',
      Icon: GitBranch,
    },
    {
      view: 'kubernetes',
      label: 'Open Kubernetes Playground',
      detail: 'Scale replicas, roll updates, and inspect YAML',
      Icon: Boxes,
    },
    {
      view: 'monitoring',
      label: 'Observe Monitoring',
      detail: 'Watch CPU, latency, and alert recovery workflows',
      Icon: Activity,
    },
  ],
  'three-tier-aws': [
    {
      view: 'architecture',
      label: 'Compare Architectures',
      detail: 'Test failure paths across 6 AWS topologies',
      Icon: Layers,
    },
    {
      view: 'aws-cost',
      label: 'Estimate AWS Cost',
      detail: 'Model illustrative monthly spend & formulas',
      Icon: DollarSign,
    },
    {
      view: 'monitoring',
      label: 'Explore Monitoring',
      detail: 'Inspect simulated traffic spikes and alerts',
      Icon: Activity,
    },
  ],
}

function navigateToLab(e: React.MouseEvent<HTMLAnchorElement>, view: LabView) {
  if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return
  const ev = new CustomEvent('portfolio-navigate-lab', {
    detail: view,
    cancelable: true,
  })
  const handled = !window.dispatchEvent(ev)
  if (handled) {
    e.preventDefault()
  }
}

export function CaseStudyPage({
  project,
  selectedNode,
  initialAwsMode = 'request',
  initialTourStep,
  onSelectNode,
  onChangeAwsMode,
  onChangeTourStep,
  onBackToWork,
  onOpenProject,
  onOpenSheetView,
  onGoContact,
  reducedMotion,
}: CaseStudyPageProps) {
  const headingRef = useRef<HTMLHeadingElement>(null)
  const diagramRef = useRef<HTMLElement>(null)
  const noteRef = useRef<HTMLElement>(null)
  const tourTriggerRef = useRef<HTMLButtonElement>(null)

  const [openEvidenceSignal, setOpenEvidenceSignal] = useState(0)
  const [showBackToTop, setShowBackToTop] = useState(false)
  const otherProject = getOtherProject(project.slug)

  useEffect(() => {
    const onScroll = () => setShowBackToTop(window.scrollY > 560)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  const validTourStep =
    typeof initialTourStep === 'number' &&
    initialTourStep >= 1 &&
    initialTourStep <= project.guidedTour.length
      ? initialTourStep
      : undefined

  const scrollToTarget = useCallback(
    (target: 'diagram' | 'note', instant = false) => {
      const behavior: ScrollBehavior = instant || reducedMotion ? 'auto' : 'smooth'
      const el = target === 'note' ? noteRef.current : diagramRef.current
      el?.scrollIntoView({ behavior, block: 'start' })
    },
    [reducedMotion],
  )

  // Mount / slug-change scroll behavior: suppress top reset when tour step or on-page hash is active
  useEffect(() => {
    setOpenEvidenceSignal(0)
    const hash = typeof window !== 'undefined' ? window.location.hash : ''
    const hashEl = hash ? document.querySelector<HTMLElement>(hash) : null

    if (validTourStep) {
      const step = project.guidedTour.find((s) => s.stepNumber === validTourStep)
      if (step) {
        onSelectNode(step.targetNode)
        if (project.slug === 'three-tier-aws' && step.awsMode) {
          onChangeAwsMode(step.awsMode)
        }
        if (step.openEvidence) {
          setOpenEvidenceSignal((n) => n + 1)
        }
        window.requestAnimationFrame(() => {
          scrollToTarget(step.scrollTarget, true)
        })
      }
      return
    }

    if (hashEl) {
      window.requestAnimationFrame(() => {
        hashEl.scrollIntoView({ behavior: 'auto', block: 'start' })
      })
      return
    }

    window.scrollTo({ top: 0, behavior: 'auto' })
    headingRef.current?.focus({ preventScroll: true })
    // Intentionally scoped to project.slug entry so interactive node/tour updates do not reset scroll
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [project.slug])

  const jumpToNode = (nodeId: string, openInspector = false) => {
    if (project.slug === 'three-tier-aws' && initialAwsMode === 'simulate') {
      onChangeAwsMode('request')
    }
    onSelectNode(nodeId)
    if (openInspector) setOpenEvidenceSignal((n) => n + 1)
    scrollToTarget('diagram')
  }

  const handleSelectTourStep = useCallback(
    (stepNumber: number) => {
      const step = project.guidedTour.find((s) => s.stepNumber === stepNumber)
      if (!step) return
      onChangeTourStep(stepNumber)
      onSelectNode(step.targetNode)
      if (project.slug === 'three-tier-aws' && step.awsMode) {
        onChangeAwsMode(step.awsMode)
      }
      if (step.openEvidence) {
        setOpenEvidenceSignal((n) => n + 1)
      }
      window.requestAnimationFrame(() => {
        scrollToTarget(step.scrollTarget)
      })
    },
    [onChangeAwsMode, onChangeTourStep, onSelectNode, project.guidedTour, project.slug, scrollToTarget],
  )

  const handleStartTour = () => {
    handleSelectTourStep(1)
  }

  const handleExitTour = useCallback(() => {
    onChangeTourStep(undefined)
    window.requestAnimationFrame(() => {
      tourTriggerRef.current?.focus()
    })
  }, [onChangeTourStep])

  const featuredEvidence = getNodeEvidence(project.slug, project.brief.proofNode)
  const labLinks = CONTEXTUAL_LAB_LINKS[project.slug] ?? []

  return (
    <main className="min-h-screen bg-[var(--bg-primary)] pb-14 pt-5 text-[var(--text-primary)] md:pt-7">
      <div className="atlas-container">
        {/* Accessible Case-Study Breadcrumbs */}
        <nav aria-label="Breadcrumb" className="mb-3">
          <ol className="flex flex-wrap items-center gap-1.5 font-mono text-[12px] text-[var(--text-secondary)]">
            <li>
              <a
                href="/"
                onClick={(e) => {
                  if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return
                  e.preventDefault()
                  window.history.pushState(null, '', '/')
                  window.dispatchEvent(new PopStateEvent('popstate'))
                }}
                className="underline-offset-4 hover:text-[var(--accent-signal)] hover:underline"
              >
                Home
              </a>
            </li>
            <li aria-hidden="true">/</li>
            <li>
              <a
                href="/#work"
                onClick={(e) => {
                  if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return
                  e.preventDefault()
                  onBackToWork()
                }}
                className="underline-offset-4 hover:text-[var(--accent-signal)] hover:underline"
              >
                Projects
              </a>
            </li>
            <li aria-hidden="true">/</li>
            <li aria-current="page" className="font-medium text-[var(--text-primary)]">
              {project.title}
            </li>
          </ol>
        </nav>

        {/* Top Utility Navigation (single canonical home for Tour + Share + Repo) */}
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-hairline)] pb-3.5">
          <a
            href="/#work"
            onClick={(e) => {
              if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return
              e.preventDefault()
              onBackToWork()
            }}
            className="inline-flex min-h-[44px] items-center gap-2 font-sans text-[14px] text-[var(--text-primary)] transition-colors duration-150 hover:text-[var(--accent-signal)]"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Back to projects
          </a>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              ref={tourTriggerRef}
              type="button"
              onClick={validTourStep ? handleExitTour : handleStartTour}
              aria-pressed={Boolean(validTourStep)}
              className={`inline-flex min-h-[44px] items-center gap-2 border px-4 font-sans text-[13.5px] font-medium transition-colors duration-150 ${
                validTourStep
                  ? 'border-[var(--accent-signal)] bg-[var(--accent-signal)] text-[var(--accent-on-signal)]'
                  : 'border-[var(--accent-signal)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-[var(--accent-signal)] hover:text-[var(--accent-on-signal)]'
              }`}
            >
              <Compass className="h-4 w-4" aria-hidden="true" />
              {validTourStep ? 'Exit guided tour' : 'Take a guided tour'}
            </button>

            <ShareControl
              projectSlug={project.slug}
              projectTitle={project.title}
              selectedNode={selectedNode}
              awsMode={project.slug === 'three-tier-aws' ? initialAwsMode : undefined}
              tourStep={validTourStep}
              showArchitecturePdfOption={project.slug === 'three-tier-aws'}
            />

            <a
              href={project.repoUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex min-h-[44px] items-center gap-1.5 bg-[var(--text-primary)] px-4 font-sans text-[13.5px] font-medium text-[var(--bg-primary)] transition-colors duration-150 hover:bg-[var(--accent-signal)] hover:text-[var(--accent-on-signal)]"
            >
              View repository
              <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
            </a>
          </div>
        </div>

        {/* A. Project Title & Compact 30-Second Brief */}
        <motion.header
          key={project.slug}
          initial={reducedMotion ? false : { opacity: 0.9, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.26, ease: [0.22, 1, 0.36, 1] }}
          className="mb-6"
        >
          <div>
            <p className="mb-1.5 font-mono text-[12px] font-medium uppercase tracking-[0.06em] text-[var(--accent-signal)]">
              {project.category}
            </p>
            <h1
              ref={headingRef}
              tabIndex={-1}
              className="font-display font-bold tracking-[-0.03em] text-[var(--text-primary)] focus:outline-none"
              style={{ fontSize: 'clamp(2.2rem, 5vw, 4.1rem)', lineHeight: 0.95 }}
            >
              {project.title}
            </h1>
          </div>

          <p className="mt-3 max-w-[68ch] font-sans text-[16px] leading-[1.58] text-[var(--text-secondary)]">
            {project.leadSentence}
          </p>

          {/* 30-Second Brief */}
          <dl className="mt-5 grid grid-cols-1 gap-5 border-y border-[var(--border-hairline)] py-4 md:grid-cols-3 md:gap-8">
            <div>
              <dt className="font-mono text-[11px] uppercase tracking-[0.06em] text-[var(--accent-signal)]">
                What I built
              </dt>
              <dd className="mt-1.5 font-sans text-[15px] leading-[1.55] text-[var(--text-primary)]">
                <InlineProse text={project.brief.whatIBuilt} />
              </dd>
            </div>

            <div className="md:border-l md:border-[var(--border-hairline)] md:pl-6">
              <dt className="font-mono text-[11px] uppercase tracking-[0.06em] text-[var(--accent-signal)]">
                What I personally implemented
              </dt>
              <dd className="mt-1.5 font-sans text-[15px] leading-[1.55] text-[var(--text-primary)]">
                <InlineProse text={project.brief.personalContribution} />
              </dd>
            </div>

            <div className="md:border-l md:border-[var(--border-hairline)] md:pl-6">
              <dt className="font-mono text-[11px] uppercase tracking-[0.06em] text-[var(--accent-signal)]">
                Where to see the proof
              </dt>
              <dd className="mt-1.5 font-sans text-[15px] leading-[1.55] text-[var(--text-secondary)]">
                {featuredEvidence && (
                  <span className="mb-2 block text-[var(--text-primary)]">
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
                  className="inline-flex min-h-[44px] items-center gap-1.5 font-sans text-[14px] font-medium text-[var(--accent-signal)] underline decoration-[var(--border-hairline)] underline-offset-4 hover:text-[var(--text-primary)]"
                >
                  <FileCode2 className="h-4 w-4" aria-hidden="true" />
                  {project.brief.proofLabel}
                </a>
              </dd>
            </div>
          </dl>
        </motion.header>

        {/* Active 7-Step Guided Tour Bar */}
        {validTourStep && (
          <GuidedTourBar
            projectTitle={project.title}
            steps={project.guidedTour}
            currentStep={validTourStep}
            reducedMotion={reducedMotion}
            onSelectStep={handleSelectTourStep}
            onExitTour={handleExitTour}
          />
        )}

        {/* B & C. Main Engineering Drawing, Controls, Failure Simulation, 3D Model & Evidence */}
        <section
          ref={diagramRef}
          className="mb-9 border-b border-[var(--border-hairline)] pb-8"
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
            showSheetDownload={false}
            onOpenSheetView={onOpenSheetView}
          />
        </section>

        {/* D. Balanced 12-Column Editorial Layout (lg:col-span-7 Prose/Evidence + lg:col-span-5 Contextual Rail) */}
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-start">
          <div className="space-y-8 lg:col-span-7">
            {/* Engineering Note */}
            <section
              ref={noteRef}
              id={project.engineeringNote.anchorId}
              aria-labelledby="engineering-note-heading"
              className="border border-[var(--border-hairline)] border-l-2 border-l-[var(--accent-signal)] bg-[var(--bg-surface)] p-5 sm:p-6"
            >
              <p className="mb-1 font-mono text-[11px] uppercase tracking-[0.06em] text-[var(--accent-signal)]">
                Engineering Note
              </p>
              <h2
                id="engineering-note-heading"
                className="font-display text-[25px] font-bold leading-[1.12] tracking-[-0.02em] text-[var(--text-primary)] sm:text-[28px]"
              >
                {project.engineeringNote.title}
              </h2>

              <div className="mt-4 space-y-3.5">
                {project.engineeringNote.paragraphs.map((para, idx) => (
                  <p key={idx} className="atlas-prose text-[var(--text-primary)]">
                    <InlineProse text={para} />
                  </p>
                ))}
              </div>

              <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-hairline)] pt-3.5">
                <button
                  type="button"
                  onClick={() => jumpToNode(project.engineeringNote.relatedNode, true)}
                  className="inline-flex min-h-[44px] items-center font-sans text-[13.5px] font-medium text-[var(--accent-signal)] underline decoration-[var(--border-hairline)] underline-offset-4 hover:text-[var(--text-primary)]"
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
                      className="inline-flex min-h-[44px] items-center gap-1 font-mono text-[11.5px] text-[var(--accent-steel)] underline decoration-[var(--border-hairline)] underline-offset-4 hover:text-[var(--accent-signal)]"
                    >
                      {src.label}
                      <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </a>
                  ))}
                </div>
              </div>
            </section>

            {/* Problem & Implementation Context */}
            <section className="border-t border-[var(--border-hairline)] pt-8" aria-labelledby="q1-problem">
              <h2
                id="q1-problem"
                className="mb-3 font-display text-[25px] font-bold tracking-[-0.02em] text-[var(--text-primary)]"
              >
                Problem and implementation context
              </h2>
              <p className="atlas-prose text-[var(--text-primary)]">
                <InlineProse text={project.caseStudy.problem} />
              </p>
              <div className="mt-4 space-y-3">
                {project.caseStudy.personalBuild.map((para, i) => (
                  <p key={i} className="atlas-prose text-[var(--text-secondary)]">
                    <InlineProse text={para} />
                  </p>
                ))}
              </div>

              {/* Accessible Disclosures with >= 44px <summary> targets */}
              <div className="mt-6 divide-y divide-[var(--border-hairline)] border-y border-[var(--border-hairline)]">
                <details className="group">
                  <summary className="flex min-h-[44px] cursor-pointer list-none items-center justify-between py-3 font-sans text-[15px] font-medium text-[var(--text-primary)]">
                    <span>Supporting design choices</span>
                    <ChevronDown
                      className="h-4 w-4 text-[var(--text-secondary)] transition-transform group-open:rotate-180"
                      aria-hidden="true"
                    />
                  </summary>
                  <div className="space-y-4 pb-4 pt-1">
                    {project.caseStudy.secondaryDecisions.map((sec) => (
                      <div key={sec.title} className="border-l border-[var(--border-hairline)] pl-3.5">
                        <div className="font-sans text-[15px] font-semibold text-[var(--text-primary)]">
                          {sec.title}
                        </div>
                        <p className="mt-1 font-sans text-[14.5px] leading-[1.55] text-[var(--text-secondary)]">
                          <InlineProse text={sec.detail} />
                        </p>
                        <a
                          href={sec.sourceUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="mt-1 inline-flex min-h-[44px] items-center gap-1 font-mono text-[11.5px] text-[var(--accent-steel)] underline underline-offset-4 hover:text-[var(--accent-signal)]"
                        >
                          {sec.sourceRef}
                          <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                        </a>
                      </div>
                    ))}
                  </div>
                </details>

                <details className="group">
                  <summary className="flex min-h-[44px] cursor-pointer list-none items-center justify-between py-3 font-sans text-[15px] font-medium text-[var(--text-primary)]">
                    <span>Full toolchain used in this build</span>
                    <ChevronDown
                      className="h-4 w-4 text-[var(--text-secondary)] transition-transform group-open:rotate-180"
                      aria-hidden="true"
                    />
                  </summary>
                  <ul className="grid grid-cols-1 gap-1.5 pb-4 pt-1 font-mono text-[12px] text-[var(--text-secondary)] sm:grid-cols-2">
                    {project.caseStudy.fullToolchain.map((tool) => (
                      <li key={tool}>{tool}</li>
                    ))}
                  </ul>
                </details>
              </div>
            </section>

            {/* Verified Repository Evidence (Uniform rhythm at 390px and desktop) */}
            <section className="border-t border-[var(--border-hairline)] pt-8" aria-labelledby="q4-evidence">
              <h2
                id="q4-evidence"
                className="mb-4 font-display text-[25px] font-bold tracking-[-0.02em] text-[var(--text-primary)]"
              >
                Verified repository evidence
              </h2>

              <div className="divide-y divide-[var(--border-hairline)] border-y border-[var(--border-hairline)]">
                {project.caseStudy.evidence.map((ev) => (
                  <div key={ev.label} className="flex flex-col gap-2 py-4">
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                      <span className="break-words font-mono text-[13px] font-medium text-[var(--text-primary)]">
                        {ev.label}
                      </span>
                      <a
                        href={ev.sourceUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex min-h-[44px] shrink-0 items-center gap-1 self-start font-sans text-[13.5px] font-medium text-[var(--accent-signal)] underline decoration-[var(--border-hairline)] underline-offset-4 hover:text-[var(--text-primary)] sm:self-auto"
                      >
                        Open artifact
                        <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </a>
                    </div>
                    <p className="font-sans text-[15px] leading-[1.55] text-[var(--text-secondary)]">
                      <InlineProse text={ev.detail} />
                    </p>
                  </div>
                ))}
              </div>
            </section>

            {/* Architecture Decision Records (ADRs) */}
            {project.adrs && project.adrs.length > 0 && (
              <section className="border-t border-[var(--border-hairline)] pt-8" aria-labelledby="q5-adrs">
                <h2
                  id="q5-adrs"
                  className="mb-2 font-display text-[25px] font-bold tracking-[-0.02em] text-[var(--text-primary)]"
                >
                  Architecture decision records
                </h2>
                <p className="mb-4 font-sans text-[14.5px] text-[var(--text-secondary)]">
                  Documented choices from this implementation, separated clearly from recommended
                  production improvements.
                </p>
                <div className="divide-y divide-[var(--border-hairline)] border-y border-[var(--border-hairline)]">
                  {project.adrs.map((adr) => (
                    <details key={adr.id} className="group">
                      <summary className="flex min-h-[48px] cursor-pointer list-none items-center justify-between gap-3 py-3 font-sans text-[15px] font-semibold text-[var(--text-primary)]">
                        <span className="flex flex-wrap items-center gap-2">
                          <span>{adr.title}</span>
                          <span className="border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-2 py-0.5 font-mono text-[10.5px] font-medium uppercase text-[var(--accent-steel)]">
                            {adr.status}
                          </span>
                        </span>
                        <ChevronDown
                          className="h-4 w-4 shrink-0 text-[var(--text-secondary)] transition-transform group-open:rotate-180"
                          aria-hidden="true"
                        />
                      </summary>
                      <div className="space-y-3 pb-5 pt-1 text-[14.5px] leading-[1.58] text-[var(--text-secondary)]">
                        <p>
                          <strong className="text-[var(--text-primary)]">Context:</strong>{' '}
                          <InlineProse text={adr.context} />
                        </p>
                        <div>
                          <strong className="text-[var(--text-primary)]">Alternatives considered:</strong>
                          <ul className="mt-1 list-disc space-y-1 pl-5">
                            {adr.alternatives.map((alt) => (
                              <li key={alt}>
                                <InlineProse text={alt} />
                              </li>
                            ))}
                          </ul>
                        </div>
                        <p>
                          <strong className="text-[var(--text-primary)]">Chosen approach:</strong>{' '}
                          <InlineProse text={adr.chosenApproach} />
                        </p>
                        <p>
                          <strong className="text-[var(--text-primary)]">Trade-offs:</strong>{' '}
                          <InlineProse text={adr.tradeoffs} />
                        </p>
                        <p>
                          <strong className="text-[var(--text-primary)]">Known limits:</strong>{' '}
                          <InlineProse text={adr.limits} />
                        </p>
                        {adr.productionImprovements.length > 0 && (
                          <div>
                            <strong className="text-[var(--accent-signal)]">
                              Recommended production improvements:
                            </strong>
                            <ul className="mt-1 list-disc space-y-1 pl-5">
                              {adr.productionImprovements.map((imp) => (
                                <li key={imp}>
                                  <InlineProse text={imp} />
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}
                        {adr.supportingEvidence.length > 0 && (
                          <div className="flex flex-wrap items-center gap-3 pt-1">
                            {adr.supportingEvidence.map((ev) => (
                              <a
                                key={ev.url}
                                href={ev.url}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex min-h-[38px] items-center gap-1 font-mono text-[11.5px] text-[var(--accent-steel)] underline underline-offset-4 hover:text-[var(--accent-signal)]"
                              >
                                {ev.label}
                                <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                              </a>
                            ))}
                          </div>
                        )}
                      </div>
                    </details>
                  ))}
                </div>
              </section>
            )}
          </div>

          {/* Right Contextual Rail (lg:col-span-5) */}
          <aside className="space-y-6 lg:col-span-5" aria-label="Architecture summary and quick actions">
            {/* Key Decision Card */}
            <div className="border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5">
              <div className="font-mono text-[11px] uppercase tracking-[0.06em] text-[var(--accent-signal)]">
                Key Architectural Decision
              </div>
              <h3 className="mt-1.5 font-display text-[20px] font-bold leading-snug text-[var(--text-primary)]">
                {project.caseStudy.keyDecision.claim}
              </h3>
              <p className="mt-2 font-mono text-[11.5px] text-[var(--accent-steel)]">
                Location: {project.caseStudy.keyDecision.figureLocation}
              </p>
              <p className="mt-3 font-sans text-[14.5px] leading-[1.58] text-[var(--text-secondary)]">
                <InlineProse text={project.caseStudy.keyDecision.explanation} />
              </p>
              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-hairline)] pt-3">
                <button
                  type="button"
                  onClick={() => jumpToNode(project.caseStudy.keyDecision.focusNode, true)}
                  className="inline-flex min-h-[44px] items-center font-sans text-[13.5px] font-medium text-[var(--accent-signal)] underline underline-offset-4 hover:text-[var(--text-primary)]"
                >
                  Focus in diagram ↑
                </button>
                <a
                  href={project.caseStudy.keyDecision.sourceUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex min-h-[44px] items-center gap-1 font-mono text-[11.5px] text-[var(--text-secondary)] underline underline-offset-4 hover:text-[var(--accent-signal)]"
                >
                  {project.caseStudy.keyDecision.sourceRef}
                  <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                </a>
              </div>
            </div>

            {/* Verified Toolchain Summary */}
            <div className="border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5">
              <div className="font-mono text-[11px] uppercase tracking-[0.06em] text-[var(--text-secondary)]">
                Verified Toolchain
              </div>
              <ul className="mt-3 flex flex-wrap gap-2">
                {project.caseStudy.fullToolchain.map((tool) => (
                  <li
                    key={tool}
                    className="border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-2.5 py-1 font-mono text-[11.5px] text-[var(--text-primary)]"
                  >
                    {tool}
                  </li>
                ))}
              </ul>
            </div>

            {/* Contextual Engineering Lab Links & Unique Deliverable Actions */}
            {labLinks.length > 0 && (
              <div className="border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5">
                <div className="font-mono text-[11px] uppercase tracking-[0.06em] text-[var(--accent-signal)]">
                  Explore in Engineering Lab
                </div>
                <p className="mt-1.5 font-sans text-[13.5px] leading-[1.5] text-[var(--text-secondary)]">
                  Try browser-local simulations directly related to this architecture.
                </p>
                <div className="mt-3.5 space-y-2">
                  {labLinks.map(({ view, label, detail, Icon }) => (
                    <a
                      key={view}
                      href={`/lab/${view}`}
                      onClick={(e) => navigateToLab(e, view)}
                      className="group flex min-h-[48px] items-center justify-between gap-3 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-3.5 py-2.5 transition-colors hover:border-[var(--accent-signal)]"
                    >
                      <span className="flex min-w-0 items-center gap-2.5">
                        <Icon
                          className="h-4 w-4 shrink-0 text-[var(--accent-signal)]"
                          aria-hidden="true"
                        />
                        <span className="min-w-0">
                          <span className="block truncate font-sans text-[13.5px] font-semibold text-[var(--text-primary)] group-hover:text-[var(--accent-signal-ink)]">
                            {label}
                          </span>
                          <span className="block truncate font-sans text-[12px] text-[var(--text-secondary)]">
                            {detail}
                          </span>
                        </span>
                      </span>
                      <ArrowRight
                        className="h-4 w-4 shrink-0 text-[var(--text-secondary)] transition-transform group-hover:translate-x-0.5 group-hover:text-[var(--accent-signal)]"
                        aria-hidden="true"
                      />
                    </a>
                  ))}
                </div>
              </div>
            )}

            {/* Printable Architecture Sheet (single canonical location for AWS sheet PDF & print) */}
            {project.slug === 'three-tier-aws' && (
              <div className="border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5">
                <div className="font-mono text-[11px] uppercase tracking-[0.06em] text-[var(--text-secondary)]">
                  Architecture Sheet
                </div>
                <p className="mt-1.5 font-sans text-[13.5px] leading-[1.5] text-[var(--text-secondary)]">
                  Export the normalized one-page A4 landscape diagram for offline review or printing.
                </p>
                <div className="mt-3.5 flex flex-wrap items-center gap-2.5">
                  <a
                    href="/Mayur-Patil-Three-Tier-AWS-Architecture.pdf"
                    download="Mayur-Patil-Three-Tier-AWS-Architecture.pdf"
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md bg-[var(--text-primary)] px-4 font-sans text-[13.5px] font-medium text-[var(--bg-primary)] transition-colors hover:bg-[var(--accent-signal)] hover:text-[var(--accent-on-signal)]"
                  >
                    <Download className="h-4 w-4" aria-hidden="true" />
                    Architecture PDF
                  </a>
                  <a
                    href="/work/three-tier-aws/sheet"
                    onClick={(e) => {
                      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return
                      e.preventDefault()
                      onOpenSheetView()
                    }}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-3.5 font-sans text-[13.5px] font-medium text-[var(--text-primary)] transition-colors hover:border-[var(--accent-signal)] hover:text-[var(--accent-signal-ink)]"
                  >
                    <Printer className="h-4 w-4" aria-hidden="true" />
                    Print sheet
                  </a>
                </div>
              </div>
            )}
          </aside>
        </div>

        {/* E. Next Project & Contact (no duplicate sheet downloads) */}
        <section className="mt-10 flex flex-wrap items-center justify-between gap-4 border-t border-[var(--border-hairline)] pt-8">
          <a
            href={`/work/${otherProject.slug}`}
            onClick={(e) => {
              if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return
              e.preventDefault()
              onOpenProject(otherProject.slug)
            }}
            className="group inline-flex min-h-[48px] items-center gap-3 bg-[var(--text-primary)] px-5 py-3 text-[var(--bg-primary)] transition-colors duration-150 hover:bg-[var(--accent-signal)] hover:text-[var(--accent-on-signal)]"
          >
            <span className="text-left">
              <span className="block font-mono text-[10.5px] uppercase tracking-[0.06em] opacity-80">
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
            className="inline-flex min-h-[44px] items-center font-sans text-[15px] text-[var(--text-primary)] underline decoration-[var(--border-hairline)] underline-offset-4 hover:text-[var(--accent-signal)] hover:decoration-[var(--accent-signal)]"
          >
            Get in touch with Mayur →
          </a>
        </section>
      </div>

      {showBackToTop ? (
        <button
          type="button"
          onClick={() =>
            window.scrollTo({ top: 0, behavior: reducedMotion ? 'auto' : 'smooth' })
          }
          aria-label="Back to top"
          className="fixed bottom-5 right-5 z-30 inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-1.5 border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 font-mono text-[12px] text-[var(--text-primary)] shadow-lg transition-colors hover:border-[var(--accent-signal)] hover:text-[var(--accent-signal)] print:hidden"
          style={{ marginBottom: 'env(safe-area-inset-bottom, 0px)' }}
        >
          <ArrowUp className="h-4 w-4" aria-hidden="true" />
          <span className="hidden sm:inline">Top</span>
        </button>
      ) : null}
    </main>
  )
}
