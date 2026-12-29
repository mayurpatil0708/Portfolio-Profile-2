import { useMemo, useState } from 'react'
import { ArrowUpRight, Compass, Search, ShieldCheck, Wrench } from 'lucide-react'
import { CONSOLIDATED_EVIDENCE } from '../../../data/evidence'
import { ROADMAP_DISCLAIMER, ROADMAP_ITEMS, ROADMAP_STATUS_LABEL } from '../../../data/roadmap'
import type { LabView } from '../../../types/portfolio'

export interface EvidenceRoadmapPanelProps {
  onOpenCaseStudy: (slug: 'devsecops-on-eks' | 'three-tier-aws', node?: string) => void
  onOpenLabTool: (tool: LabView) => void
}

export function EvidenceRoadmapPanel({
  onOpenCaseStudy,
  onOpenLabTool,
}: EvidenceRoadmapPanelProps) {
  const [query, setQuery] = useState('')
  const [kindFilter, setKindFilter] = useState<'all' | 'verified-repo' | 'learning-simulation'>('all')
  const [projectFilter, setProjectFilter] = useState<'all' | 'devsecops-on-eks' | 'three-tier-aws' | 'engineering-lab'>('all')

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return CONSOLIDATED_EVIDENCE.filter((item) => {
      if (kindFilter !== 'all' && item.kind !== kindFilter) return false
      if (projectFilter !== 'all' && item.project !== projectFilter) return false
      if (!q) return true
      return (
        item.skill.toLowerCase().includes(q) ||
        item.technologyLabel.toLowerCase().includes(q) ||
        item.implementation.toLowerCase().includes(q) ||
        item.artifactLabel.toLowerCase().includes(q)
      )
    })
  }, [query, kindFilter, projectFilter])

  return (
    <div className="mt-8 space-y-6">
      <section
        aria-label="Consolidated evidence index"
        className="rounded-lg border border-[var(--lab-border)] bg-[var(--lab-surface)] p-4 sm:p-5"
      >
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--lab-border)] pb-3">
          <div>
            <h2 className="font-display text-[19px] font-bold text-[var(--lab-text)]">
              Searchable Evidence Index
            </h2>
            <p className="font-sans text-[13px] text-[var(--lab-text-secondary)]">
              Commit-pinned repository evidence listed separately from interactive browser-local
              learning simulations.
            </p>
          </div>
          <span className="rounded-full border border-[var(--lab-border)] bg-[var(--lab-raised)] px-2.5 py-0.5 font-mono text-[11px] tabular-nums text-[var(--lab-text-secondary)]">
            {filtered.length} / {CONSOLIDATED_EVIDENCE.length} items
          </span>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-2.5">
          <div className="relative min-w-[200px] flex-1">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--lab-text-muted)]"
              aria-hidden="true"
            />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search skills, files, or technologies..."
              aria-label="Search evidence index"
              className="min-h-[40px] w-full rounded-md border border-[var(--lab-border)] bg-[var(--lab-canvas)] pl-9 pr-3 font-sans text-[13px] text-[var(--lab-text)] placeholder:text-[var(--lab-text-muted)]"
            />
          </div>

          <select
            aria-label="Filter evidence by type"
            value={kindFilter}
            onChange={(e) =>
              setKindFilter(e.target.value as 'all' | 'verified-repo' | 'learning-simulation')
            }
            className="min-h-[40px] rounded-md border border-[var(--lab-border)] bg-[var(--lab-raised)] px-3 font-mono text-[12px] text-[var(--lab-text)]"
          >
            <option value="all">All evidence types</option>
            <option value="verified-repo">Verified repo evidence</option>
            <option value="learning-simulation">Learning simulations</option>
          </select>

          <select
            aria-label="Filter evidence by project"
            value={projectFilter}
            onChange={(e) =>
              setProjectFilter(
                e.target.value as
                  | 'all'
                  | 'devsecops-on-eks'
                  | 'three-tier-aws'
                  | 'engineering-lab',
              )
            }
            className="min-h-[40px] rounded-md border border-[var(--lab-border)] bg-[var(--lab-raised)] px-3 font-mono text-[12px] text-[var(--lab-text)]"
          >
            <option value="all">All projects</option>
            <option value="devsecops-on-eks">DevSecOps on EKS</option>
            <option value="three-tier-aws">Three-tier AWS</option>
            <option value="engineering-lab">Engineering Lab</option>
          </select>
        </div>

        <div className="mt-4 grid gap-3 md:grid-cols-2">
          {filtered.map((item) => {
            const isVerified = item.kind === 'verified-repo'
            return (
              <article
                key={item.id}
                className="flex flex-col justify-between gap-2.5 rounded-lg border border-[var(--lab-border)] bg-[var(--lab-canvas)] p-3.5"
              >
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span
                      className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-mono text-[10.5px] font-semibold ${
                        isVerified
                          ? 'border-[var(--lab-healthy)]/50 text-[var(--lab-healthy)]'
                          : 'border-[var(--lab-k8s-blue)]/50 text-[var(--lab-k8s-blue)]'
                      }`}
                    >
                      {isVerified ? (
                        <ShieldCheck className="h-3 w-3" aria-hidden="true" />
                      ) : (
                        <Wrench className="h-3 w-3" aria-hidden="true" />
                      )}
                      {isVerified ? 'Verified repo' : 'Learning simulation'}
                    </span>
                    <span className="font-mono text-[11px] text-[var(--lab-text-muted)]">
                      {item.projectLabel}
                    </span>
                  </div>
                  <h3 className="font-sans text-[14px] font-semibold text-[var(--lab-text)]">
                    {item.skill}
                  </h3>
                  <p className="font-sans text-[12.5px] leading-[1.48] text-[var(--lab-text-secondary)]">
                    {item.implementation}
                  </p>
                  <p className="font-mono text-[11px] text-[var(--lab-text-muted)]">
                    {item.artifactLabel}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  {item.sourceUrl ? (
                    <a
                      href={item.sourceUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex min-h-[34px] items-center gap-1 rounded border border-[var(--lab-border)] bg-[var(--lab-surface)] px-2.5 font-mono text-[11px] text-[var(--lab-k8s-blue)] hover:border-[var(--lab-k8s-blue)]"
                    >
                      {item.inspectLabel}
                      <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </a>
                  ) : null}
                  {item.targetProjectSlug ? (
                    <button
                      type="button"
                      onClick={() => onOpenCaseStudy(item.targetProjectSlug!, item.targetNode)}
                      className="inline-flex min-h-[34px] items-center rounded border border-[var(--lab-border)] bg-[var(--lab-surface)] px-2.5 font-mono text-[11px] text-[var(--lab-text)] hover:border-[var(--lab-k8s-blue)]"
                    >
                      Case study node
                    </button>
                  ) : null}
                  {item.labView ? (
                    <button
                      type="button"
                      onClick={() => onOpenLabTool(item.labView!)}
                      className="inline-flex min-h-[34px] items-center rounded border border-[var(--lab-border)] bg-[var(--lab-surface)] px-2.5 font-mono text-[11px] text-[var(--lab-k8s-blue)] hover:border-[var(--lab-k8s-blue)]"
                    >
                      Open tool →
                    </button>
                  ) : null}
                </div>
              </article>
            )
          })}
        </div>
      </section>

      {/* Future Learning Roadmap (Unpublished planning items only) */}
      <section
        aria-label="Planned learning roadmap"
        className="rounded-lg border border-[var(--lab-border)] bg-[var(--lab-surface)] p-4 sm:p-5"
      >
        <div className="flex flex-wrap items-center gap-2 border-b border-[var(--lab-border)] pb-3">
          <Compass className="h-4 w-4 text-[var(--lab-warning)]" aria-hidden="true" />
          <h2 className="font-display text-[17px] font-bold text-[var(--lab-text)]">
            {ROADMAP_STATUS_LABEL}
          </h2>
        </div>
        <p className="mt-2 font-sans text-[12.5px] text-[var(--lab-text-secondary)]">
          {ROADMAP_DISCLAIMER}
        </p>
        <div className="mt-3 grid gap-3 md:grid-cols-2">
          {ROADMAP_ITEMS.map((topic) => (
            <div
              key={topic.id}
              className="rounded-lg border border-[var(--lab-border)] bg-[var(--lab-canvas)] p-3.5"
            >
              <div className="font-mono text-[10.5px] uppercase text-[var(--lab-warning)]">
                {topic.status} · {topic.focusArea}
              </div>
              <h3 className="mt-1 font-sans text-[14px] font-semibold text-[var(--lab-text)]">
                {topic.title}
              </h3>
              <p className="mt-1 font-sans text-[12.5px] leading-[1.45] text-[var(--lab-text-secondary)]">
                {topic.learningGoal}
              </p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {topic.technologies.map((tech) => (
                  <span
                    key={tech}
                    className="rounded border border-[var(--lab-border)] bg-[var(--lab-raised)] px-2 py-0.5 font-mono text-[10.5px] text-[var(--lab-text-muted)]"
                  >
                    {tech}
                  </span>
                ))}
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  )
}
