import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import {
  ArrowUpRight,
  List,
  Minus,
  Network,
  Plus,
  RotateCcw,
  Search,
  Trophy,
  Wrench,
} from 'lucide-react'
import { TECH_CATEGORIES, TECH_SKILLS } from '../../../data/profile'
import type { LabToolId, LabView, TechCategorySpec, TechSkillSpec } from '../../../types/portfolio'
import { TechIcon } from '../../../components/TechIcon'
import { getLabToolById } from '../shared/labRegistry'
import { CHALLENGE_REGISTRY } from '../challenges/challengeRegistry'
import { EvidenceRoadmapPanel } from './EvidenceRoadmapPanel'

export interface TechnologyExplorerProps {
  onOpenCaseStudy: (slug: 'devsecops-on-eks' | 'three-tier-aws', node?: string) => void
  onOpenLabTool: (view: LabView) => void
  reducedMotion: boolean
}

type ViewMode = 'map' | 'list'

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

const MIN_ZOOM = 0.75
const MAX_ZOOM = 1.35
const ZOOM_STEP = 0.15

function getAccentVar(accent: TechCategorySpec['accent']): string {
  switch (accent) {
    case 'signal':
      return 'var(--lab-vermilion)'
    case 'steel':
      return 'var(--lab-k8s-blue)'
    case 'healthy':
      return 'var(--lab-healthy)'
  }
}

function getRelatedLabTool(skill: TechSkillSpec): LabToolId {
  switch (skill.id) {
    case 'jenkins':
    case 'aws-codepipeline':
    case 'codebuild':
    case 'codedeploy':
    case 'github':
    case 'sonarqube':
    case 'trivy':
    case 'owasp-dependency-check':
    case 'java':
    case 'react':
      return 'pipeline'
    case 'kubernetes':
    case 'eks':
    case 'docker':
    case 'terraform':
      return 'kubernetes'
    case 'linux':
    case 'bash':
    case 'ansible':
    case 'system-administration':
      return 'terminal'
    case 'prometheus':
    case 'grafana':
    case 'cloudwatch':
      return 'monitoring'
    case 'vpc':
    case 'networking':
    case 'iam':
    case 's3':
      return 'architecture'
    case 'aws':
    case 'ec2':
    case 'rds':
      return 'aws-cost'
    default:
      break
  }

  switch (skill.categoryId) {
    case 'cloud-infrastructure':
      return 'aws-cost'
    case 'devops-automation':
      return 'pipeline'
    case 'containers':
      return 'kubernetes'
    case 'security-monitoring':
      return 'monitoring'
    case 'systems':
      return 'terminal'
    case 'programming':
      return 'pipeline'
  }
}

function getRelatedChallenge(toolId: LabToolId, skill: TechSkillSpec) {
  const lower = `${skill.label} ${skill.evidence}`.toLowerCase()
  const keywordMatch = CHALLENGE_REGISTRY.find((ch) => {
    const chText = `${ch.title} ${ch.scenario} ${ch.learningObjective}`.toLowerCase()
    if (skill.id === 'sonarqube' && chText.includes('quality gate')) return true
    if (skill.id === 'rds' && chText.includes('rds')) return true
    if (skill.id === 'linux' && ch.category === 'linux') return true
    if (skill.id === 'kubernetes' && ch.category === 'kubernetes') return true
    if (lower.includes('readiness') && ch.id === 'ch-07-readiness-recovery') return true
    return false
  })
  if (keywordMatch) return keywordMatch
  return (
    CHALLENGE_REGISTRY.find((ch) => ch.requiredTools.includes(toolId)) ??
    CHALLENGE_REGISTRY[0]
  )
}

export function TechnologyExplorer({
  onOpenCaseStudy,
  onOpenLabTool,
  reducedMotion,
}: TechnologyExplorerProps) {
  const [viewMode, setViewMode] = useState<ViewMode>('map')
  const [selectedCategory, setSelectedCategory] = useState<TechCategorySpec['id'] | 'all'>('all')
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedSkillId, setSelectedSkillId] = useState<string>('eks')
  const [hoveredSkillId, setHoveredSkillId] = useState<string | null>(null)
  const [focusedSkillId, setFocusedSkillId] = useState<string | null>(null)
  const [zoom, setZoom] = useState(1)

  const canvasRef = useRef<HTMLDivElement | null>(null)
  const nodeRefs = useRef<Record<string, HTMLButtonElement | null>>({})
  const [canvasSize, setCanvasSize] = useState({ width: 0, height: 0 })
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

  const matchingSkillIds = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    const set = new Set<string>()
    for (const skill of TECH_SKILLS) {
      const cat = categoriesById.get(skill.categoryId)
      const matchesCat = selectedCategory === 'all' || skill.categoryId === selectedCategory
      const matchesSearch =
        !q ||
        skill.label.toLowerCase().includes(q) ||
        skill.evidence.toLowerCase().includes(q) ||
        skill.sourceLabel.toLowerCase().includes(q) ||
        (cat?.label.toLowerCase().includes(q) ?? false)
      if (matchesCat && matchesSearch) {
        set.add(skill.id)
      }
    }
    return set
  }, [selectedCategory, searchQuery, categoriesById])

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
  const activeSkill = skillsById.get(activeSkillId) ?? TECH_SKILLS[0]
  const activeCategory = categoriesById.get(activeSkill.categoryId) ?? TECH_CATEGORIES[0]
  const relatedToolId = getRelatedLabTool(activeSkill)
  const relatedToolMeta = getLabToolById(relatedToolId)
  const relatedChallenge = getRelatedChallenge(relatedToolId, activeSkill)

  const connectedSet = useMemo(() => {
    const set = new Set<string>()
    set.add(activeSkill.id)
    for (const connId of activeSkill.connections) {
      set.add(connId)
    }
    return set
  }, [activeSkill])

  const recomputeEdges = useCallback(() => {
    const container = canvasRef.current
    if (!container) return
    const width = container.offsetWidth
    const height = container.offsetHeight
    if (width === 0 || height === 0) return

    const containerRect = container.getBoundingClientRect()
    const scaleX = containerRect.width / width || 1
    const scaleY = containerRect.height / height || 1

    const centers = new Map<string, { x: number; y: number }>()
    for (const skill of TECH_SKILLS) {
      const el = nodeRefs.current[skill.id]
      if (!el) continue
      const r = el.getBoundingClientRect()
      if (r.width === 0 && r.height === 0) continue
      centers.set(skill.id, {
        x: (r.left - containerRect.left + r.width / 2) / scaleX,
        y: (r.top - containerRect.top + r.height / 2) / scaleY,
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

    setCanvasSize({ width, height })
    setEdges(nextEdges)
  }, [skillsById, uniqueEdgePairs])

  useLayoutEffect(() => {
    if (viewMode !== 'map') return
    recomputeEdges()
    const container = canvasRef.current
    if (!container || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(() => {
      recomputeEdges()
    })
    observer.observe(container)
    return () => observer.disconnect()
  }, [recomputeEdges, viewMode, selectedCategory, searchQuery, zoom])

  useEffect(() => {
    if (typeof document !== 'undefined' && 'fonts' in document) {
      document.fonts.ready.then(() => recomputeEdges()).catch(() => {})
    }
  }, [recomputeEdges])

  const handleReset = () => {
    setSelectedCategory('all')
    setSearchQuery('')
    setSelectedSkillId('eks')
    setHoveredSkillId(null)
    setFocusedSkillId(null)
    setZoom(1)
  }

  const handleSelectConnected = (skillId: string) => {
    const target = skillsById.get(skillId)
    if (!target) return
    setSelectedSkillId(target.id)
    if (selectedCategory !== 'all' && selectedCategory !== target.categoryId) {
      setSelectedCategory('all')
    }
  }

  const activeAccentVar = getAccentVar(activeCategory.accent)

  return (
    <div className="mx-auto flex w-full max-w-[1440px] flex-col gap-6 p-4 text-[var(--lab-text)] sm:p-6">
      {/* Header */}
      <section
        aria-label="Technology explorer overview"
        className="border border-[var(--lab-border)] bg-[var(--lab-surface)] p-4 sm:p-5"
      >
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-[0.1em] text-[var(--lab-text-muted)]">
              {TECH_CATEGORIES.length} categories · {TECH_SKILLS.length} verified technologies · Zero proficiency ratings
            </p>
            <p className="mt-1.5 max-w-2xl font-sans text-[14px] leading-relaxed text-[var(--lab-text-secondary)]">
              Trace how cloud infrastructure, automation, container runtimes, security scans, and
              telemetry connect directly to published repository evidence and Lab simulations.
            </p>
          </div>

          {/* View mode toggle + zoom */}
          <div className="flex flex-wrap items-center gap-2">
            <div
              className="inline-flex border border-[var(--lab-border)] bg-[var(--lab-canvas)]"
              role="group"
              aria-label="Explorer display mode"
            >
              <button
                type="button"
                aria-pressed={viewMode === 'map'}
                onClick={() => setViewMode('map')}
                className={`inline-flex min-h-[44px] items-center gap-1.5 px-3.5 font-mono text-[11.5px] transition-colors ${
                  viewMode === 'map'
                    ? 'bg-[var(--lab-interactive)] font-semibold text-[var(--lab-text)]'
                    : 'text-[var(--lab-text-secondary)] hover:text-[var(--lab-text)]'
                }`}
              >
                <Network className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Map</span>
              </button>
              <button
                type="button"
                aria-pressed={viewMode === 'list'}
                onClick={() => setViewMode('list')}
                className={`inline-flex min-h-[44px] items-center gap-1.5 border-l border-[var(--lab-border)] px-3.5 font-mono text-[11.5px] transition-colors ${
                  viewMode === 'list'
                    ? 'bg-[var(--lab-interactive)] font-semibold text-[var(--lab-text)]'
                    : 'text-[var(--lab-text-secondary)] hover:text-[var(--lab-text)]'
                }`}
              >
                <List className="h-3.5 w-3.5" aria-hidden="true" />
                <span>List</span>
              </button>
            </div>

            {viewMode === 'map' && (
              <div
                className="inline-flex items-center border border-[var(--lab-border)] bg-[var(--lab-canvas)]"
                role="group"
                aria-label="Map zoom controls"
              >
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.max(MIN_ZOOM, Number((z - ZOOM_STEP).toFixed(2))))}
                  disabled={zoom <= MIN_ZOOM}
                  aria-label="Zoom out"
                  className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center text-[var(--lab-text)] hover:bg-[var(--lab-interactive)] disabled:opacity-40"
                >
                  <Minus className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
                <span className="border-x border-[var(--lab-border)] px-2.5 font-mono text-[11.5px] tabular-nums text-[var(--lab-text-secondary)]">
                  {Math.round(zoom * 100)}%
                </span>
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.min(MAX_ZOOM, Number((z + ZOOM_STEP).toFixed(2))))}
                  disabled={zoom >= MAX_ZOOM}
                  aria-label="Zoom in"
                  className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center text-[var(--lab-text)] hover:bg-[var(--lab-interactive)] disabled:opacity-40"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={handleReset}
              className="inline-flex min-h-[44px] items-center gap-1.5 border border-[var(--lab-border)] bg-[var(--lab-canvas)] px-3.5 font-mono text-[11.5px] text-[var(--lab-text-secondary)] transition-colors hover:border-[var(--lab-text-secondary)] hover:text-[var(--lab-text)]"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Reset</span>
            </button>
          </div>
        </div>

        {/* Search + Category Filters */}
        <div className="mt-4 flex flex-col gap-3 border-t border-[var(--lab-border)] pt-4">
          <div className="relative w-full max-w-sm">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--lab-text-muted)]"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search technologies or proof…"
              aria-label="Search technologies"
              className="min-h-[44px] w-full border border-[var(--lab-border)] bg-[var(--lab-canvas)] pl-9 pr-3 font-sans text-[13.5px] text-[var(--lab-text)] placeholder:text-[var(--lab-text-muted)] focus:border-[var(--lab-k8s-blue)] focus:outline-none"
            />
          </div>

          <div
            className="flex flex-wrap items-center gap-1.5"
            role="group"
            aria-label="Filter technologies by category"
          >
            <button
              type="button"
              aria-pressed={selectedCategory === 'all'}
              onClick={() => setSelectedCategory('all')}
              className={`min-h-[40px] border px-3 font-mono text-[11.5px] transition-colors ${
                selectedCategory === 'all'
                  ? 'border-[var(--lab-vermilion)] bg-[var(--lab-vermilion)] font-semibold text-[var(--accent-on-signal)]'
                  : 'border-[var(--lab-border)] bg-[var(--lab-canvas)] text-[var(--lab-text-secondary)] hover:text-[var(--lab-text)]'
              }`}
            >
              All ({TECH_SKILLS.length})
            </button>
            {TECH_CATEGORIES.map((category) => {
              const active = selectedCategory === category.id
              const accentVar = getAccentVar(category.accent)
              return (
                <button
                  key={category.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setSelectedCategory(active ? 'all' : category.id)}
                  className="inline-flex min-h-[40px] items-center gap-1.5 border px-3 font-mono text-[11.5px] transition-colors"
                  style={{
                    borderColor: active ? accentVar : 'var(--lab-border)',
                    backgroundColor: active ? 'var(--lab-raised)' : 'var(--lab-canvas)',
                    color: active ? 'var(--lab-text)' : 'var(--lab-text-secondary)',
                  }}
                >
                  <span
                    className="h-1.5 w-1.5 shrink-0"
                    style={{ backgroundColor: accentVar }}
                    aria-hidden="true"
                  />
                  <span>{category.label}</span>
                  <span className="text-[10.5px] opacity-70">{category.skills.length}</span>
                </button>
              )
            })}
          </div>
        </div>
      </section>

      {/* Main Content + Inspector */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <div className="xl:col-span-8">
          {viewMode === 'map' ? (
            <div className="overflow-auto border border-[var(--lab-border)] bg-[var(--lab-surface)]">
              <div
                style={{
                  transform: `scale(${zoom})`,
                  transformOrigin: 'top left',
                  width: `${100 / zoom}%`,
                }}
              >
                <div
                  ref={canvasRef}
                  className="relative min-w-[640px] p-5"
                >
                  {/* SVG edge layer placed strictly behind opaque HTML node buttons */}
                  {canvasSize.width > 0 && canvasSize.height > 0 && (
                    <svg
                      className="pointer-events-none absolute inset-0 z-[5] h-full w-full"
                      viewBox={`0 0 ${canvasSize.width} ${canvasSize.height}`}
                      preserveAspectRatio="none"
                      aria-hidden="true"
                    >
                      {edges.map((edge) => {
                        const touchesActive =
                          edge.from === activeSkill.id || edge.to === activeSkill.id
                        const bothMatchFilter =
                          matchingSkillIds.has(edge.from) && matchingSkillIds.has(edge.to)
                        const isDimmed = !touchesActive || !bothMatchFilter
                        const dx = (edge.x2 - edge.x1) * 0.44
                        const dy = (edge.y2 - edge.y1) * 0.14
                        const d = `M ${edge.x1} ${edge.y1} C ${edge.x1 + dx} ${edge.y1 + dy}, ${edge.x2 - dx} ${edge.y2 - dy}, ${edge.x2} ${edge.y2}`

                        return (
                          <path
                            key={edge.id}
                            d={d}
                            fill="none"
                            stroke={touchesActive ? activeAccentVar : 'var(--lab-border)'}
                            strokeWidth={touchesActive ? 2.2 : 1}
                            strokeOpacity={touchesActive ? 0.95 : isDimmed ? 0.2 : 0.65}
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

                  {/* Cluster Zones */}
                  <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                    {TECH_CATEGORIES.map((category) => {
                      const categorySkills = category.skills
                        .map((id) => skillsById.get(id))
                        .filter((s): s is TechSkillSpec => Boolean(s))
                      const accentVar = getAccentVar(category.accent)
                      const hasMatching = categorySkills.some((s) => matchingSkillIds.has(s.id))
                      const isActiveCategory = activeSkill.categoryId === category.id

                      return (
                        <div
                          key={category.id}
                          className={`border bg-[var(--lab-canvas)] p-4 transition-opacity ${
                            hasMatching ? 'opacity-100' : 'opacity-40'
                          }`}
                          style={{
                            borderColor: isActiveCategory ? accentVar : 'var(--lab-border)',
                          }}
                        >
                          <div className="relative z-10 mb-3 flex items-center justify-between gap-2 border-b border-[var(--lab-border)] pb-2">
                            <span className="inline-flex items-center gap-2 font-sans text-[13.5px] font-semibold text-[var(--lab-text)]">
                              <span
                                className="h-2 w-2 shrink-0"
                                style={{ backgroundColor: accentVar }}
                                aria-hidden="true"
                              />
                              {category.label}
                            </span>
                            <span className="font-mono text-[10.5px] tabular-nums text-[var(--lab-text-muted)]">
                              {categorySkills.filter((s) => matchingSkillIds.has(s.id)).length}/
                              {categorySkills.length}
                            </span>
                          </div>

                          <div className="flex flex-wrap gap-2">
                            {categorySkills.map((skill) => {
                              const matches = matchingSkillIds.has(skill.id)
                              const isCurrent = activeSkill.id === skill.id
                              const isConnected = connectedSet.has(skill.id) && !isCurrent
                              const dimmed = !matches || (!isCurrent && !isConnected)

                              return (
                                <button
                                  key={skill.id}
                                  ref={(el) => {
                                    nodeRefs.current[skill.id] = el
                                  }}
                                  type="button"
                                  aria-pressed={selectedSkillId === skill.id}
                                  onMouseEnter={() => setHoveredSkillId(skill.id)}
                                  onMouseLeave={() => setHoveredSkillId(null)}
                                  onFocus={() => setFocusedSkillId(skill.id)}
                                  onBlur={() => setFocusedSkillId(null)}
                                  onClick={() => setSelectedSkillId(skill.id)}
                                  className="relative z-10 inline-flex min-h-[44px] items-center gap-2 border bg-[var(--lab-surface)] px-3 py-1.5 text-left font-sans text-[13px] font-medium transition-colors"
                                  style={{
                                    borderColor: isCurrent
                                      ? accentVar
                                      : isConnected
                                        ? accentVar
                                        : 'var(--lab-border)',
                                    backgroundColor: isCurrent
                                      ? 'var(--lab-interactive)'
                                      : 'var(--lab-surface)',
                                    color: dimmed
                                      ? 'var(--lab-text-muted)'
                                      : 'var(--lab-text)',
                                    boxShadow: isCurrent ? `0 0 0 1px ${accentVar}` : undefined,
                                    opacity: matches ? 1 : 0.35,
                                  }}
                                >
                                  <span
                                    style={{
                                      color:
                                        isCurrent || isConnected
                                          ? accentVar
                                          : 'var(--lab-text-secondary)',
                                    }}
                                  >
                                    <TechIcon
                                      iconSlug={skill.iconSlug}
                                      fallbackGlyph={skill.fallbackGlyph}
                                      label={skill.label}
                                      size={15}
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
              </div>
            </div>
          ) : (
            /* Accessible Categorized List Mode */
            <div className="space-y-4">
              {TECH_CATEGORIES.map((category) => {
                const categorySkills = category.skills
                  .map((id) => skillsById.get(id))
                  .filter((s): s is TechSkillSpec => Boolean(s) && matchingSkillIds.has(s!.id))
                if (categorySkills.length === 0) return null
                const accentVar = getAccentVar(category.accent)

                return (
                  <section
                    key={category.id}
                    aria-label={category.label}
                    className="border border-[var(--lab-border)] bg-[var(--lab-surface)]"
                  >
                    <div className="flex items-center justify-between border-b border-[var(--lab-border)] bg-[var(--lab-canvas)] px-4 py-3">
                      <h3 className="flex items-center gap-2 font-sans text-[14.5px] font-semibold text-[var(--lab-text)]">
                        <span
                          className="h-2.5 w-2.5 shrink-0"
                          style={{ backgroundColor: accentVar }}
                          aria-hidden="true"
                        />
                        {category.label}
                      </h3>
                      <span className="font-mono text-[11px] tabular-nums text-[var(--lab-text-muted)]">
                        {categorySkills.length} item{categorySkills.length === 1 ? '' : 's'}
                      </span>
                    </div>

                    <ul className="divide-y divide-[var(--lab-border)]">
                      {categorySkills.map((skill) => {
                        const isSelected = selectedSkillId === skill.id
                        const toolId = getRelatedLabTool(skill)
                        return (
                          <li key={skill.id}>
                            <div
                              className="flex flex-col gap-3 p-4 transition-colors sm:flex-row sm:items-center sm:justify-between"
                              style={{
                                backgroundColor: isSelected
                                  ? 'var(--lab-raised)'
                                  : 'transparent',
                              }}
                            >
                              <button
                                type="button"
                                onClick={() => setSelectedSkillId(skill.id)}
                                className="flex min-h-[44px] flex-1 items-start gap-3 text-left"
                              >
                                <span
                                  className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center border border-[var(--lab-border)] bg-[var(--lab-canvas)]"
                                  style={{ color: accentVar }}
                                >
                                  <TechIcon
                                    iconSlug={skill.iconSlug}
                                    fallbackGlyph={skill.fallbackGlyph}
                                    label={skill.label}
                                    size={18}
                                  />
                                </span>
                                <span className="min-w-0">
                                  <span className="flex flex-wrap items-center gap-2">
                                    <span className="font-display text-[15.5px] font-bold text-[var(--lab-text)]">
                                      {skill.label}
                                    </span>
                                    <span className="font-mono text-[10.5px] text-[var(--lab-text-muted)]">
                                      {skill.sourceLabel}
                                    </span>
                                  </span>
                                  <span className="mt-1 block font-sans text-[13px] leading-relaxed text-[var(--lab-text-secondary)]">
                                    {skill.evidence}
                                  </span>
                                </span>
                              </button>

                              <div className="flex shrink-0 flex-wrap items-center gap-2">
                                {skill.targetProjectSlug && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      onOpenCaseStudy(skill.targetProjectSlug!, skill.targetNode)
                                    }
                                    className="inline-flex min-h-[40px] items-center gap-1 border border-[var(--lab-border)] bg-[var(--lab-canvas)] px-2.5 font-mono text-[11px] text-[var(--lab-text)] hover:border-[var(--lab-vermilion)]"
                                  >
                                    <span>Proof</span>
                                    <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => onOpenLabTool(toolId)}
                                  className="inline-flex min-h-[40px] items-center gap-1 border border-[var(--lab-border)] bg-[var(--lab-canvas)] px-2.5 font-mono text-[11px] text-[var(--lab-k8s-blue)] hover:border-[var(--lab-k8s-blue)]"
                                >
                                  <span>{getLabToolById(toolId).shortName}</span>
                                </button>
                              </div>
                            </div>
                          </li>
                        )
                      })}
                    </ul>
                  </section>
                )
              })}

              {matchingSkillIds.size === 0 && (
                <div className="border border-[var(--lab-border)] bg-[var(--lab-surface)] p-8 text-center">
                  <p className="font-sans text-[14.5px] text-[var(--lab-text)]">
                    No technologies match &ldquo;{searchQuery}&rdquo;.
                  </p>
                  <button
                    type="button"
                    onClick={handleReset}
                    className="mt-4 inline-flex min-h-[44px] items-center border border-[var(--lab-border)] bg-[var(--lab-raised)] px-4 font-mono text-[12px] text-[var(--lab-text)]"
                  >
                    Reset filters
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Selected Technology Inspector */}
        <aside
          aria-label="Selected technology details"
          aria-live="polite"
          className="xl:col-span-4"
        >
          <div className="sticky top-4 flex flex-col gap-5 border border-[var(--lab-border)] bg-[var(--lab-surface)] p-5">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--lab-border)] pb-3.5">
              <span className="font-mono text-[11px] uppercase tracking-[0.08em] text-[var(--lab-text-muted)]">
                Technology Inspector
              </span>
              <span className="inline-flex items-center gap-1.5 border border-[var(--lab-border)] bg-[var(--lab-canvas)] px-2.5 py-0.5 font-mono text-[11px] text-[var(--lab-text)]">
                <span
                  className="h-2 w-2"
                  style={{ backgroundColor: activeAccentVar }}
                  aria-hidden="true"
                />
                {activeCategory.label}
              </span>
            </div>

            <div className="flex items-center gap-3.5">
              <div
                className="flex h-12 w-12 shrink-0 items-center justify-center border border-[var(--lab-border)] bg-[var(--lab-canvas)]"
                style={{ color: activeAccentVar }}
              >
                <TechIcon
                  iconSlug={activeSkill.iconSlug}
                  fallbackGlyph={activeSkill.fallbackGlyph}
                  label={activeSkill.label}
                  size={24}
                />
              </div>
              <div className="min-w-0">
                <h3 className="font-display text-[22px] font-bold leading-tight tracking-[-0.02em] text-[var(--lab-text)]">
                  {activeSkill.label}
                </h3>
                <p className="mt-0.5 font-mono text-[11.5px] text-[var(--lab-text-muted)]">
                  Source · {activeSkill.sourceLabel}
                </p>
              </div>
            </div>

            <p className="font-sans text-[14px] leading-relaxed text-[var(--lab-text)]">
              {activeSkill.evidence}
            </p>

            {/* Connected Technologies */}
            <div className="border-t border-[var(--lab-border)] pt-4">
              <div className="mb-2.5 font-mono text-[11px] uppercase tracking-[0.08em] text-[var(--lab-text-muted)]">
                Connected technologies ({activeSkill.connections.length})
              </div>
              <div className="flex flex-wrap gap-2">
                {activeSkill.connections.map((connId) => {
                  const conn = skillsById.get(connId)
                  if (!conn) return null
                  return (
                    <button
                      key={conn.id}
                      type="button"
                      onClick={() => handleSelectConnected(conn.id)}
                      className="inline-flex min-h-[40px] items-center gap-1.5 border border-[var(--lab-border)] bg-[var(--lab-canvas)] px-2.5 font-sans text-[12.5px] font-medium text-[var(--lab-text)] transition-colors hover:border-[var(--lab-k8s-blue)] hover:bg-[var(--lab-raised)]"
                    >
                      <TechIcon
                        iconSlug={conn.iconSlug}
                        fallbackGlyph={conn.fallbackGlyph}
                        label={conn.label}
                        size={14}
                      />
                      <span>{conn.label}</span>
                    </button>
                  )
                })}
              </div>
            </div>

            {/* Verified Project & Lab Shortcuts */}
            <div className="flex flex-col gap-2.5 border-t border-[var(--lab-border)] pt-4">
              {activeSkill.targetProjectSlug ? (
                <button
                  type="button"
                  onClick={() =>
                    onOpenCaseStudy(activeSkill.targetProjectSlug!, activeSkill.targetNode)
                  }
                  className="inline-flex min-h-[44px] w-full items-center justify-between gap-2 border border-[var(--lab-vermilion)] bg-[var(--lab-canvas)] px-3.5 font-sans text-[13.5px] font-semibold text-[var(--lab-text)] transition-colors hover:bg-[var(--lab-vermilion)] hover:text-[var(--accent-on-signal)]"
                >
                  <span>Project proof · {activeSkill.sourceLabel}</span>
                  <ArrowUpRight className="h-4 w-4 shrink-0" aria-hidden="true" />
                </button>
              ) : (
                <div className="border border-[var(--lab-border)] bg-[var(--lab-canvas)] px-3.5 py-2.5 font-mono text-[11.5px] text-[var(--lab-text-secondary)]">
                  Evidence reference: {activeSkill.sourceLabel}
                </div>
              )}

              <button
                type="button"
                onClick={() => onOpenLabTool(relatedToolId)}
                className="inline-flex min-h-[44px] w-full items-center justify-between gap-2 border border-[var(--lab-k8s-blue)] bg-[var(--lab-canvas)] px-3.5 font-sans text-[13px] font-medium text-[var(--lab-text)] transition-colors hover:bg-[var(--lab-interactive)]"
              >
                <span className="inline-flex items-center gap-2">
                  <Wrench className="h-3.5 w-3.5 text-[var(--lab-k8s-blue)]" aria-hidden="true" />
                  <span>Try in {relatedToolMeta.name}</span>
                </span>
                <ArrowUpRight className="h-4 w-4 shrink-0 text-[var(--lab-text-muted)]" aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={() => onOpenLabTool('challenges')}
                className="inline-flex min-h-[44px] w-full items-center justify-between gap-2 border border-[var(--lab-border)] bg-[var(--lab-raised)] px-3.5 font-sans text-[12.5px] font-medium text-[var(--lab-text)] transition-colors hover:border-[var(--lab-healthy)] hover:bg-[var(--lab-interactive)]"
              >
                <span className="inline-flex min-w-0 items-center gap-2">
                  <Trophy className="h-3.5 w-3.5 shrink-0 text-[var(--lab-healthy)]" aria-hidden="true" />
                  <span className="truncate">
                    Challenge #{relatedChallenge.number}: {relatedChallenge.title}
                  </span>
                </span>
                <ArrowUpRight className="h-4 w-4 shrink-0 text-[var(--lab-text-muted)]" aria-hidden="true" />
              </button>
            </div>

            <div className="border-t border-[var(--lab-border)] pt-3 font-mono text-[11px] text-[var(--lab-text-muted)]">
              Shared source: TECH_CATEGORIES &amp; TECH_SKILLS · No mastery percentages
            </div>
          </div>
        </aside>
      </div>

      <EvidenceRoadmapPanel
        onOpenCaseStudy={onOpenCaseStudy}
        onOpenLabTool={onOpenLabTool}
      />
    </div>
  )
}

export default TechnologyExplorer
