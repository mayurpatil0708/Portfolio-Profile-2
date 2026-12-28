import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  ChevronDown,
  RotateCcw,
  Sparkles,
} from 'lucide-react'
import { TECH_CATEGORIES, TECH_SKILLS } from '../data/profile'
import type {
  TechCategorySpec,
  TechConstellationProps,
  TechSkillSpec,
} from '../types/portfolio'
import { TechIcon } from './TechIcon'

interface EdgeSegment {
  id: string
  from: string
  to: string
  x1: number
  y1: number
  x2: number
  y2: number
  fromCategory: TechCategorySpec['id']
  toCategory: TechCategorySpec['id']
}

function getAccentCssVar(accent: TechCategorySpec['accent']): string {
  switch (accent) {
    case 'signal':
      return 'var(--accent-signal)'
    case 'steel':
      return 'var(--accent-steel)'
    case 'healthy':
      return 'var(--accent-healthy)'
  }
}

export function TechConstellation({
  onOpenCaseStudy,
  onNavigateSection,
  reducedMotion,
}: TechConstellationProps) {
  const [selectedCategory, setSelectedCategory] = useState<TechCategorySpec['id'] | 'all'>('all')
  const [selectedSkillId, setSelectedSkillId] = useState<string | null>('eks')
  const [hoveredSkillId, setHoveredSkillId] = useState<string | null>(null)
  const [focusedSkillId, setFocusedSkillId] = useState<string | null>(null)
  const [openMobileCategories, setOpenMobileCategories] = useState<Record<string, boolean>>({
    'cloud-infrastructure': true,
  })
  const [mobileSelectedSkillId, setMobileSelectedSkillId] = useState<string>('aws')

  const canvasRef = useRef<HTMLDivElement | null>(null)
  const nodeRefs = useRef<Record<string, HTMLButtonElement | null>>({})
  const [canvasSize, setCanvasSize] = useState<{ width: number; height: number }>({
    width: 0,
    height: 0,
  })
  const [edges, setEdges] = useState<EdgeSegment[]>([])

  const skillsById = useMemo(() => {
    const map = new Map<string, TechSkillSpec>()
    for (const skill of TECH_SKILLS) {
      map.set(skill.id, skill)
    }
    return map
  }, [])

  const categoriesById = useMemo(() => {
    const map = new Map<TechCategorySpec['id'], TechCategorySpec>()
    for (const cat of TECH_CATEGORIES) {
      map.set(cat.id, cat)
    }
    return map
  }, [])

  const uniqueEdgePairs = useMemo(() => {
    const seen = new Set<string>()
    const pairs: Array<{ id: string; from: string; to: string }> = []
    for (const skill of TECH_SKILLS) {
      for (const targetId of skill.connections) {
        if (!skillsById.has(targetId)) continue
        const [a, b] = skill.id < targetId ? [skill.id, targetId] : [targetId, skill.id]
        const key = `${a}--${b}`
        if (!seen.has(key)) {
          seen.add(key)
          pairs.push({ id: key, from: a, to: b })
        }
      }
    }
    return pairs
  }, [skillsById])

  const activeSkillId = hoveredSkillId ?? focusedSkillId ?? selectedSkillId
  const activeSkill = activeSkillId ? skillsById.get(activeSkillId) ?? null : null
  const activeCategorySpec = activeSkill ? categoriesById.get(activeSkill.categoryId) ?? null : null

  const connectedSet = useMemo(() => {
    const set = new Set<string>()
    if (!activeSkill) return set
    set.add(activeSkill.id)
    for (const connId of activeSkill.connections) {
      set.add(connId)
    }
    return set
  }, [activeSkill])

  const recomputeEdges = useCallback(() => {
    const container = canvasRef.current
    if (!container) return
    const containerRect = container.getBoundingClientRect()
    if (containerRect.width === 0 || containerRect.height === 0) return

    const centers = new Map<string, { x: number; y: number }>()
    for (const skill of TECH_SKILLS) {
      const el = nodeRefs.current[skill.id]
      if (!el) continue
      const r = el.getBoundingClientRect()
      if (r.width === 0 && r.height === 0) continue
      centers.set(skill.id, {
        x: r.left - containerRect.left + r.width / 2,
        y: r.top - containerRect.top + r.height / 2,
      })
    }

    const nextEdges: EdgeSegment[] = []
    for (const pair of uniqueEdgePairs) {
      const p1 = centers.get(pair.from)
      const p2 = centers.get(pair.to)
      const s1 = skillsById.get(pair.from)
      const s2 = skillsById.get(pair.to)
      if (!p1 || !p2 || !s1 || !s2) continue
      nextEdges.push({
        id: pair.id,
        from: pair.from,
        to: pair.to,
        x1: p1.x,
        y1: p1.y,
        x2: p2.x,
        y2: p2.y,
        fromCategory: s1.categoryId,
        toCategory: s2.categoryId,
      })
    }

    setCanvasSize({ width: containerRect.width, height: containerRect.height })
    setEdges(nextEdges)
  }, [skillsById, uniqueEdgePairs])

  useLayoutEffect(() => {
    recomputeEdges()
    const container = canvasRef.current
    if (!container || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(() => {
      recomputeEdges()
    })
    observer.observe(container)
    return () => observer.disconnect()
  }, [recomputeEdges, selectedCategory])

  useEffect(() => {
    if (typeof document !== 'undefined' && 'fonts' in document) {
      document.fonts.ready.then(() => recomputeEdges()).catch(() => {})
    }
  }, [recomputeEdges])

  const handleReset = () => {
    setSelectedCategory('all')
    setSelectedSkillId(null)
    setHoveredSkillId(null)
    setFocusedSkillId(null)
  }

  const handleNavigateEvidence = (skill: TechSkillSpec, initiatorSuffix: string) => {
    if (skill.targetProjectSlug) {
      onOpenCaseStudy(skill.targetProjectSlug, {
        node: skill.targetNode,
        initiatorKey: `constellation-${skill.id}-${initiatorSuffix}`,
      })
      return
    }
    if (skill.targetHash) {
      onNavigateSection(skill.targetHash)
    }
  }

  const toggleMobileCategory = (categoryId: TechCategorySpec['id']) => {
    setOpenMobileCategories((prev) => ({
      ...prev,
      [categoryId]: !prev[categoryId],
    }))
  }

  const selectSkillFromInspector = (skillId: string) => {
    const target = skillsById.get(skillId)
    if (!target) return
    setSelectedSkillId(target.id)
    if (selectedCategory !== 'all' && selectedCategory !== target.categoryId) {
      setSelectedCategory('all')
    }
  }

  const selectMobileSkill = (skill: TechSkillSpec) => {
    setMobileSelectedSkillId(skill.id)
    setOpenMobileCategories((prev) => ({
      ...prev,
      [skill.categoryId]: true,
    }))
  }

  return (
    <section
      id="constellation"
      data-narrative-stage="07"
      aria-labelledby="constellation-heading"
      className="border-t border-[var(--border-hairline)] bg-[var(--bg-primary)] py-16 text-[var(--text-primary)] md:py-24"
    >
      <div className="atlas-container">
        {/* Stage 07 Editorial Header */}
        <div className="grid grid-cols-1 gap-6 border-b border-[var(--border-hairline)] pb-10 lg:grid-cols-12 lg:items-end">
          <div className="lg:col-span-7">
            <div className="mb-3 flex flex-wrap items-center gap-3 font-mono text-[12px] uppercase tracking-[0.14em] text-[var(--text-secondary)]">
              <span className="inline-flex items-center gap-2 text-[var(--accent-signal-ink)]">
                <span className="h-2 w-2 bg-[var(--accent-signal)]" aria-hidden="true" />
                Stage 07 · Reliability and monitoring
              </span>
              <span aria-hidden="true">/</span>
              <span>{TECH_CATEGORIES.length} clusters · {TECH_SKILLS.length} verified capabilities</span>
            </div>
            <h2
              id="constellation-heading"
              className="font-display font-bold tracking-[-0.03em] text-[var(--text-primary)]"
              style={{ fontSize: 'clamp(2rem, 3.8vw, 3.35rem)', lineHeight: 0.98 }}
            >
              Technology Constellation
            </h2>
          </div>

          <div className="lg:col-span-5">
            <p className="atlas-prose text-[var(--text-secondary)]">
              Every node maps directly to implemented pipeline stages, segmented AWS networks, or
              hands-on PGCP-ITISS systems study — connected by architectural dependencies instead
              of arbitrary proficiency scores.
            </p>
          </div>
        </div>

        {/* Desktop & Tablet (md+): Filter Controls + Topology + Live Inspector */}
        <div className="mt-8 hidden md:block">
          {/* Filter Bar */}
          <div
            className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-hairline)] pb-6"
            role="toolbar"
            aria-label="Filter technology constellation by category"
          >
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setSelectedCategory('all')}
                aria-pressed={selectedCategory === 'all'}
                className={`inline-flex min-h-[44px] items-center gap-2 border px-4 font-sans text-[13.5px] font-medium transition-colors ${
                  selectedCategory === 'all'
                    ? 'border-[var(--accent-signal)] bg-[var(--accent-signal)] text-[var(--accent-on-signal)]'
                    : 'border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]'
                }`}
              >
                All ({TECH_SKILLS.length})
              </button>

              {TECH_CATEGORIES.map((category) => {
                const isSelected = selectedCategory === category.id
                const accentColor = getAccentCssVar(category.accent)
                return (
                  <button
                    key={category.id}
                    type="button"
                    onClick={() => {
                      setSelectedCategory(category.id)
                      if (
                        selectedSkillId &&
                        skillsById.get(selectedSkillId)?.categoryId !== category.id
                      ) {
                        const firstInCategory = skillsById.get(category.skills[0])
                        setSelectedSkillId(firstInCategory?.id ?? null)
                      }
                    }}
                    aria-pressed={isSelected}
                    className={`inline-flex min-h-[44px] items-center gap-2 border px-3.5 font-sans text-[13.5px] font-medium transition-colors ${
                      isSelected
                        ? 'border-[var(--text-primary)] bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                        : 'border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <span
                      className="h-2 w-2 shrink-0"
                      style={{ backgroundColor: accentColor }}
                      aria-hidden="true"
                    />
                    <span>{category.label}</span>
                    <span className="font-mono text-[11px] opacity-75">
                      {category.skills.length}
                    </span>
                  </button>
                )
              })}
            </div>

            <button
              type="button"
              onClick={handleReset}
              className="inline-flex min-h-[44px] items-center gap-2 border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 font-mono text-[12px] uppercase tracking-[0.08em] text-[var(--text-secondary)] transition-colors hover:border-[var(--text-primary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              Reset
            </button>
          </div>

          {/* Topology + Skill Evidence Inspector */}
          <div className="mt-6 grid grid-cols-1 gap-6 xl:grid-cols-12">
            {/* Interactive SVG + HTML Constellation Canvas */}
            <div
              ref={canvasRef}
              className="relative overflow-hidden border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 xl:col-span-8"
            >
              {/* Cross-Cluster Architectural SVG Edge Layer (above cluster fills, below opaque skill buttons) */}
              {canvasSize.width > 0 && canvasSize.height > 0 && (
                <svg
                  className="pointer-events-none absolute inset-0 z-[5] h-full w-full"
                  viewBox={`0 0 ${canvasSize.width} ${canvasSize.height}`}
                  preserveAspectRatio="none"
                  aria-hidden="true"
                >
                  {edges.map((edge) => {
                    const touchesActive =
                      activeSkill &&
                      (edge.from === activeSkill.id || edge.to === activeSkill.id)
                    const matchesCategory =
                      selectedCategory === 'all' ||
                      edge.fromCategory === selectedCategory ||
                      edge.toCategory === selectedCategory

                    const isDimmed =
                      (activeSkill !== null && !touchesActive) ||
                      (selectedCategory !== 'all' && !matchesCategory)

                    const dx = (edge.x2 - edge.x1) * 0.45
                    const dy = (edge.y2 - edge.y1) * 0.15
                    const d = `M ${edge.x1} ${edge.y1} C ${edge.x1 + dx} ${edge.y1 + dy}, ${edge.x2 - dx} ${edge.y2 - dy}, ${edge.x2} ${edge.y2}`

                    const activeAccent = activeCategorySpec
                      ? getAccentCssVar(activeCategorySpec.accent)
                      : 'var(--accent-signal)'

                    return (
                      <path
                        key={edge.id}
                        data-edge={edge.id}
                        d={d}
                        fill="none"
                        stroke={touchesActive ? activeAccent : 'var(--border-hairline)'}
                        strokeWidth={touchesActive ? 2.1 : 1}
                        strokeOpacity={touchesActive ? 0.92 : isDimmed ? 0.18 : 0.65}
                        strokeDasharray={touchesActive ? undefined : '4 5'}
                        style={{
                          transition: reducedMotion
                            ? 'none'
                            : 'stroke-opacity 180ms ease, stroke-width 180ms ease',
                        }}
                      />
                    )
                  })}
                </svg>
              )}

              {/* 6 Cluster Zones */}
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {TECH_CATEGORIES.map((category) => {
                  const categorySkills = category.skills
                    .map((id) => skillsById.get(id))
                    .filter((s): s is TechSkillSpec => Boolean(s))
                  const categoryMatches =
                    selectedCategory === 'all' || selectedCategory === category.id
                  const accentVar = getAccentCssVar(category.accent)

                  return (
                    <div
                      key={category.id}
                      data-cluster-id={category.id}
                      className={`border bg-[var(--bg-primary)] p-4 transition-opacity ${
                        !categoryMatches
                          ? 'opacity-45'
                          : 'opacity-100'
                      }`}
                      style={{
                        borderColor:
                          activeSkill?.categoryId === category.id
                            ? accentVar
                            : 'var(--border-hairline)',
                      }}
                    >
                      <div className="relative z-10 mb-3 flex items-center justify-between gap-2 border-b border-[var(--border-hairline)] pb-2">
                        <div className="flex items-center gap-2">
                          <span
                            className="h-2.5 w-2.5 shrink-0"
                            style={{ backgroundColor: accentVar }}
                            aria-hidden="true"
                          />
                          <h3 className="font-sans text-[14.5px] font-semibold tracking-[-0.01em] text-[var(--text-primary)]">
                            {category.label}
                          </h3>
                        </div>
                        <span className="font-mono text-[11px] text-[var(--text-secondary)]">
                          {categorySkills.length}
                        </span>
                      </div>

                      <div className="flex flex-wrap gap-2">
                        {categorySkills.map((skill) => {
                          const isCurrent = activeSkill?.id === skill.id
                          const isConnected = connectedSet.has(skill.id) && !isCurrent
                          const isLocked = selectedSkillId === skill.id
                          const dimNode =
                            !categoryMatches || (activeSkill !== null && !isCurrent && !isConnected)

                          return (
                            <button
                              key={skill.id}
                              ref={(el) => {
                                nodeRefs.current[skill.id] = el
                              }}
                              type="button"
                              data-skill-id={skill.id}
                              aria-pressed={isLocked}
                              onMouseEnter={() => setHoveredSkillId(skill.id)}
                              onMouseLeave={() => setHoveredSkillId(null)}
                              onFocus={() => setFocusedSkillId(skill.id)}
                              onBlur={() => setFocusedSkillId(null)}
                              onClick={() => setSelectedSkillId(skill.id)}
                              className={`relative z-10 inline-flex min-h-[44px] items-center gap-2 border px-3 py-2 text-left font-sans text-[13.5px] font-medium transition-colors ${
                                isCurrent
                                  ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                                  : isConnected
                                    ? 'bg-[var(--bg-surface)] text-[var(--text-primary)]'
                                    : dimNode
                                      ? 'border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-secondary)]/55 hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]'
                                      : 'border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]'
                              }`}
                              style={{
                                borderColor: isCurrent
                                  ? accentVar
                                  : isConnected
                                    ? accentVar
                                    : undefined,
                                boxShadow: isCurrent
                                  ? `0 0 0 1px ${accentVar}`
                                  : undefined,
                              }}
                            >
                              <span
                                className={`shrink-0 ${dimNode ? 'opacity-40' : 'opacity-100'}`}
                                style={{
                                  color: isCurrent || isConnected ? accentVar : 'var(--text-secondary)',
                                }}
                              >
                                <TechIcon
                                  iconSlug={skill.iconSlug}
                                  fallbackGlyph={skill.fallbackGlyph}
                                  label={skill.label}
                                  size={16}
                                />
                              </span>
                              <span className="whitespace-nowrap">{skill.label}</span>
                            </button>
                          )
                        })}
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>

            {/* Skill Evidence Inspector Panel */}
            <aside
              aria-label="Skill Evidence Inspector"
              aria-live="polite"
              className="flex flex-col justify-between border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6 xl:col-span-4"
            >
              {activeSkill && activeCategorySpec ? (
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-hairline)] pb-4">
                    <span className="font-mono text-[11.5px] uppercase tracking-[0.12em] text-[var(--text-secondary)]">
                      Skill Evidence Inspector
                    </span>
                    <span
                      className="inline-flex items-center gap-1.5 border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-2.5 py-1 font-mono text-[11px] text-[var(--text-primary)]"
                    >
                      <span
                        className="h-2 w-2"
                        style={{ backgroundColor: getAccentCssVar(activeCategorySpec.accent) }}
                        aria-hidden="true"
                      />
                      {activeCategorySpec.label}
                    </span>
                  </div>

                  <div className="mt-5 flex items-center gap-3.5">
                    <div
                      className="flex h-12 w-12 shrink-0 items-center justify-center border border-[var(--border-hairline)] bg-[var(--bg-primary)]"
                      style={{ color: getAccentCssVar(activeCategorySpec.accent) }}
                    >
                      <TechIcon
                        iconSlug={activeSkill.iconSlug}
                        fallbackGlyph={activeSkill.fallbackGlyph}
                        label={activeSkill.label}
                        size={24}
                      />
                    </div>
                    <div>
                      <h3 className="font-display text-[24px] font-bold leading-[1.1] tracking-[-0.02em] text-[var(--text-primary)]">
                        {activeSkill.label}
                      </h3>
                      <p className="mt-0.5 font-mono text-[12px] text-[var(--text-secondary)]">
                        Source · {activeSkill.sourceLabel}
                      </p>
                    </div>
                  </div>

                  <p className="mt-5 font-sans text-[15.5px] leading-[1.6] text-[var(--text-primary)]">
                    {activeSkill.evidence}
                  </p>

                  {/* Connected Dependencies */}
                  <div className="mt-6 border-t border-[var(--border-hairline)] pt-5">
                    <div className="mb-3 font-mono text-[11.5px] uppercase tracking-[0.12em] text-[var(--text-secondary)]">
                      Connected nodes ({activeSkill.connections.length})
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {activeSkill.connections.map((connId) => {
                        const connSkill = skillsById.get(connId)
                        if (!connSkill) return null
                        return (
                          <button
                            key={connSkill.id}
                            type="button"
                            onClick={() => selectSkillFromInspector(connSkill.id)}
                            className="inline-flex min-h-[44px] items-center gap-1.5 border border-[var(--border-hairline)] bg-[var(--bg-primary)] px-3 py-1.5 font-sans text-[13px] font-medium text-[var(--text-primary)] transition-colors hover:border-[var(--accent-signal)] hover:bg-[var(--bg-elevated)]"
                          >
                            <TechIcon
                              iconSlug={connSkill.iconSlug}
                              fallbackGlyph={connSkill.fallbackGlyph}
                              label={connSkill.label}
                              size={14}
                            />
                            <span>{connSkill.label}</span>
                          </button>
                        )
                      })}
                    </div>
                  </div>

                  {/* Direct Evidence Jump Link */}
                  {(activeSkill.targetProjectSlug || activeSkill.targetHash) && (
                    <div className="mt-6 border-t border-[var(--border-hairline)] pt-5">
                      <a
                        href={
                          activeSkill.targetProjectSlug
                            ? `/work/${activeSkill.targetProjectSlug}${
                                activeSkill.targetNode ? `?node=${activeSkill.targetNode}` : ''
                              }`
                            : activeSkill.targetHash
                        }
                        data-case-link={`constellation-${activeSkill.id}-inspector`}
                        onClick={(e) => {
                          if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) {
                            return
                          }
                          e.preventDefault()
                          handleNavigateEvidence(activeSkill, 'inspector')
                        }}
                        className="inline-flex min-h-[44px] w-full items-center justify-between gap-3 border border-[var(--accent-signal)] bg-[var(--bg-primary)] px-4 py-2.5 font-sans text-[14px] font-semibold text-[var(--text-primary)] transition-colors hover:bg-[var(--accent-signal)] hover:text-[var(--accent-on-signal)]"
                      >
                        <span>Inspect evidence · {activeSkill.sourceLabel}</span>
                        <ArrowUpRight className="h-4 w-4 shrink-0" aria-hidden="true" />
                      </a>
                    </div>
                  )}
                </div>
              ) : (
                <div>
                  <div className="flex items-center gap-2 border-b border-[var(--border-hairline)] pb-4 font-mono text-[11.5px] uppercase tracking-[0.12em] text-[var(--text-secondary)]">
                    <Sparkles className="h-3.5 w-3.5 text-[var(--accent-signal)]" aria-hidden="true" />
                    <span>Skill Evidence Inspector</span>
                  </div>
                  <h3 className="mt-5 font-display text-[22px] font-bold tracking-[-0.02em] text-[var(--text-primary)]">
                    Select any node to trace proof
                  </h3>
                  <p className="mt-3 font-sans text-[15px] leading-[1.6] text-[var(--text-secondary)]">
                    Hover, focus, or click any capability across the 6 clusters to illuminate its
                    architectural links and inspect verified repository or PGCP-ITISS evidence.
                  </p>
                  <div className="mt-5 flex flex-wrap gap-2">
                    {['eks', 'vpc', 'terraform', 'sonarqube', 'ansible', 'linux'].map((quickId) => {
                      const qSkill = skillsById.get(quickId)
                      if (!qSkill) return null
                      return (
                        <button
                          key={qSkill.id}
                          type="button"
                          onClick={() => setSelectedSkillId(qSkill.id)}
                          className="inline-flex min-h-[44px] items-center gap-2 border border-[var(--border-hairline)] bg-[var(--bg-primary)] px-3 py-1.5 font-sans text-[13px] font-medium text-[var(--text-primary)] hover:border-[var(--accent-signal)]"
                        >
                          <TechIcon
                            iconSlug={qSkill.iconSlug}
                            fallbackGlyph={qSkill.fallbackGlyph}
                            label={qSkill.label}
                            size={14}
                          />
                          <span>{qSkill.label}</span>
                        </button>
                      )
                    })}
                  </div>
                </div>
              )}

              <div className="mt-6 border-t border-[var(--border-hairline)] pt-4 font-mono text-[11.5px] text-[var(--text-secondary)]">
                Verified inventory · No arbitrary proficiency percentages
              </div>
            </aside>
          </div>
        </div>

        {/* Mobile (< md): Accessible Grouped Accordion */}
        <div className="mt-6 space-y-3 md:hidden" aria-label="Technology categories">
          {TECH_CATEGORIES.map((category) => {
            const isOpen = Boolean(openMobileCategories[category.id])
            const categorySkills = category.skills
              .map((id) => skillsById.get(id))
              .filter((s): s is TechSkillSpec => Boolean(s))
            const accentVar = getAccentCssVar(category.accent)
            const panelId = `constellation-mobile-panel-${category.id}`
            const selectedInCategory =
              categorySkills.find((s) => s.id === mobileSelectedSkillId) ?? null

            return (
              <div
                key={category.id}
                className="border border-[var(--border-hairline)] bg-[var(--bg-surface)]"
              >
                <button
                  type="button"
                  aria-expanded={isOpen}
                  aria-controls={panelId}
                  onClick={() => toggleMobileCategory(category.id)}
                  className="flex min-h-[48px] w-full items-center justify-between gap-3 px-4 py-3 text-left"
                >
                  <span className="flex items-center gap-2.5">
                    <span
                      className="h-2.5 w-2.5 shrink-0"
                      style={{ backgroundColor: accentVar }}
                      aria-hidden="true"
                    />
                    <span className="font-sans text-[15px] font-semibold text-[var(--text-primary)]">
                      {category.label}
                    </span>
                    <span className="font-mono text-[11.5px] text-[var(--text-secondary)]">
                      ({categorySkills.length})
                    </span>
                  </span>
                  <ChevronDown
                    className={`h-4 w-4 shrink-0 text-[var(--text-secondary)] transition-transform ${
                      isOpen ? 'rotate-180' : ''
                    }`}
                    aria-hidden="true"
                  />
                </button>

                {isOpen && (
                  <div
                    id={panelId}
                    className="border-t border-[var(--border-hairline)] bg-[var(--bg-primary)] px-4 py-4"
                  >
                    <div className="flex flex-wrap gap-2">
                      {categorySkills.map((skill) => {
                        const isSelected = mobileSelectedSkillId === skill.id
                        return (
                          <button
                            key={skill.id}
                            type="button"
                            aria-pressed={isSelected}
                            onClick={() => selectMobileSkill(skill)}
                            className={`inline-flex min-h-[44px] items-center gap-2 border px-3 py-2 font-sans text-[13.5px] font-medium transition-colors ${
                              isSelected
                                ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                                : 'border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-primary)]'
                            }`}
                            style={{
                              borderColor: isSelected ? accentVar : undefined,
                            }}
                          >
                            <span
                              style={{
                                color: isSelected ? accentVar : 'var(--text-secondary)',
                              }}
                            >
                              <TechIcon
                                iconSlug={skill.iconSlug}
                                fallbackGlyph={skill.fallbackGlyph}
                                label={skill.label}
                                size={15}
                              />
                            </span>
                            <span>{skill.label}</span>
                          </button>
                        )
                      })}
                    </div>

                    {selectedInCategory && (
                      <div className="mt-4 border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-sans text-[15px] font-semibold text-[var(--text-primary)]">
                            {selectedInCategory.label}
                          </span>
                          <span className="font-mono text-[11.5px] text-[var(--text-secondary)]">
                            {selectedInCategory.sourceLabel}
                          </span>
                        </div>
                        <p className="mt-2 font-sans text-[14.5px] leading-[1.55] text-[var(--text-secondary)]">
                          {selectedInCategory.evidence}
                        </p>

                        <div className="mt-3 flex flex-wrap gap-1.5">
                          {selectedInCategory.connections.slice(0, 4).map((connId) => {
                            const conn = skillsById.get(connId)
                            if (!conn) return null
                            return (
                              <button
                                key={conn.id}
                                type="button"
                                onClick={() => selectMobileSkill(conn)}
                                className="inline-flex min-h-[44px] items-center gap-1 border border-[var(--border-hairline)] bg-[var(--bg-primary)] px-2.5 font-mono text-[11.5px] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                              >
                                {conn.label}
                              </button>
                            )
                          })}
                        </div>

                        {(selectedInCategory.targetProjectSlug || selectedInCategory.targetHash) && (
                          <a
                            href={
                              selectedInCategory.targetProjectSlug
                                ? `/work/${selectedInCategory.targetProjectSlug}${
                                    selectedInCategory.targetNode
                                      ? `?node=${selectedInCategory.targetNode}`
                                      : ''
                                  }`
                                : selectedInCategory.targetHash
                            }
                            data-case-link={`constellation-mobile-${selectedInCategory.id}`}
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
                              handleNavigateEvidence(selectedInCategory, 'mobile')
                            }}
                            className="mt-3 inline-flex min-h-[44px] w-full items-center justify-between border border-[var(--accent-signal)] bg-[var(--bg-primary)] px-3.5 py-2 font-sans text-[13.5px] font-semibold text-[var(--text-primary)]"
                          >
                            <span>Inspect {selectedInCategory.sourceLabel}</span>
                            <ArrowUpRight className="h-4 w-4 shrink-0" aria-hidden="true" />
                          </a>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )
          })}
        </div>

        {/* Stage 07 Reliability & Telemetry Strip */}
        <div className="mt-8 border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 md:p-6">
          <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
            <div className="max-w-2xl">
              <div className="font-mono text-[11.5px] uppercase tracking-[0.12em] text-[var(--accent-healthy)]">
                Reliability &amp; Telemetry Bridge
              </div>
              <p className="mt-1.5 font-sans text-[15px] leading-[1.55] text-[var(--text-secondary)]">
                Trace out-of-band Prometheus (:9090) and Grafana (:3000) observability on EKS, or
                launch the deterministic Three-tier AWS ALB target-failure simulation.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <a
                href="/work/devsecops-on-eks?node=monitoring"
                data-case-link="constellation-monitoring"
                onClick={(e) => {
                  if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return
                  e.preventDefault()
                  onOpenCaseStudy('devsecops-on-eks', {
                    node: 'monitoring',
                    initiatorKey: 'constellation-monitoring',
                  })
                }}
                className="inline-flex min-h-[44px] items-center gap-2 border border-[var(--border-hairline)] bg-[var(--bg-primary)] px-4 py-2 font-sans text-[14px] font-medium text-[var(--text-primary)] transition-colors hover:border-[var(--accent-healthy)] hover:bg-[var(--bg-elevated)]"
              >
                <Activity className="h-4 w-4 text-[var(--accent-healthy)]" aria-hidden="true" />
                <span>Prometheus &amp; Grafana</span>
                <ArrowUpRight className="h-4 w-4 text-[var(--text-secondary)]" aria-hidden="true" />
              </a>

              <a
                href="/work/three-tier-aws?mode=simulate&node=external-alb"
                data-case-link="constellation-simulate"
                onClick={(e) => {
                  if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return
                  e.preventDefault()
                  onOpenCaseStudy('three-tier-aws', {
                    mode: 'simulate',
                    node: 'external-alb',
                    initiatorKey: 'constellation-simulate',
                  })
                }}
                className="inline-flex min-h-[44px] items-center gap-2 border border-[var(--accent-signal)] bg-[var(--accent-signal)] px-4 py-2 font-sans text-[14px] font-semibold text-[var(--accent-on-signal)] transition-opacity hover:opacity-90"
              >
                <AlertTriangle className="h-4 w-4" aria-hidden="true" />
                <span>Launch ALB Failure Simulation</span>
                <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
              </a>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
