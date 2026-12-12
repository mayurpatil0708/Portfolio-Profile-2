import { useCallback, useEffect, useRef, useState } from 'react'
import { MotionConfig } from 'framer-motion'
import { PROJECTS, getProjectBySlug } from './data/projects'
import {
  hasPlayedHeroIntro,
  markHeroIntroPlayed,
  usePrefersReducedMotion,
} from './hooks/useMotionPreferences'
import { Navbar } from './components/Navbar'
import { HeroCover } from './components/HeroCover'
import { WorkIndex } from './components/WorkIndex'
import { AboutSection } from './components/AboutSection'
import { ContactFooter } from './components/ContactFooter'
import { CaseStudyPage } from './components/CaseStudyPage'
import { AwsArchitectureSheet } from './components/AwsArchitectureSheet'
import type { AwsSectionMode } from './components/diagrams/AwsVpcSection'
import { PROFILE } from './data/profile'

type RouteState =
  | { kind: 'home' }
  | { kind: 'aws-sheet' }
  | { kind: 'case-study'; slug: string; node?: string; mode?: AwsSectionMode }

function parseAwsMode(raw: string | null): AwsSectionMode | undefined {
  if (raw === 'request' || raw === 'infra' || raw === 'simulate') return raw
  return undefined
}

function parseLocation(pathname: string, search: string): RouteState {
  const clean = pathname.replace(/\/+$/, '') || '/'
  if (clean === '/work/three-tier-aws/sheet') {
    return { kind: 'aws-sheet' }
  }
  if (clean.startsWith('/work/')) {
    const slug = decodeURIComponent(clean.slice('/work/'.length))
    const params = new URLSearchParams(search)
    const node = params.get('node') || undefined
    const mode = slug === 'three-tier-aws' ? parseAwsMode(params.get('mode')) : undefined
    return { kind: 'case-study', slug, node, mode }
  }
  return { kind: 'home' }
}

const SCROLL_STORAGE_KEY = 'atlas_work_return'

export function App() {
  const reducedMotion = usePrefersReducedMotion()
  const [route, setRoute] = useState<RouteState>(() =>
    parseLocation(window.location.pathname, window.location.search),
  )

  const [playIntro, setPlayIntro] = useState<boolean>(() => {
    const initial = parseLocation(window.location.pathname, window.location.search)
    return initial.kind === 'home' && !hasPlayedHeroIntro()
  })

  const returnScrollRef = useRef<number | null>(null)
  const returnFocusSlugRef = useRef<string | null>(null)
  const returnFocusLinkRef = useRef<string | null>(null)
  const pendingHashRef = useRef<string | null>(
    typeof window !== 'undefined' && window.location.hash ? window.location.hash : null,
  )

  // Clean out any retired session-storage project selection cleanly on boot
  useEffect(() => {
    try {
      const saved = window.sessionStorage.getItem(SCROLL_STORAGE_KEY)
      if (saved) {
        const parsed = JSON.parse(saved) as { slug?: string; scrollY?: number }
        if (parsed.slug && !getProjectBySlug(parsed.slug)) {
          window.sessionStorage.setItem(
            SCROLL_STORAGE_KEY,
            JSON.stringify({ slug: PROJECTS[0].slug, scrollY: parsed.scrollY }),
          )
        }
      }
    } catch {
      // Ignore storage access failure
    }
  }, [])

  useEffect(() => {
    if (route.kind === 'aws-sheet') {
      document.title = `Three-tier AWS Architecture Sheet — ${PROFILE.name}`
      markHeroIntroPlayed()
      setPlayIntro(false)
    } else if (route.kind === 'case-study') {
      const proj = getProjectBySlug(route.slug)
      document.title = proj
        ? `${proj.title} — ${PROFILE.name}`
        : `Project not found — ${PROFILE.name}`
      markHeroIntroPlayed()
      setPlayIntro(false)
    } else {
      document.title = `${PROFILE.name} — ${PROFILE.role}`
    }
  }, [route])

  // Sync browser Back / Forward navigation
  useEffect(() => {
    const onPopState = () => {
      const next = parseLocation(window.location.pathname, window.location.search)
      if (next.kind === 'home') {
        setPlayIntro(false)
        try {
          const saved = window.sessionStorage.getItem(SCROLL_STORAGE_KEY)
          if (saved) {
            const parsed = JSON.parse(saved) as { slug?: string; scrollY?: number; initiatorKey?: string }
            const validSlug = getProjectBySlug(parsed.slug)?.slug ?? PROJECTS[0].slug
            returnFocusSlugRef.current = validSlug
            returnFocusLinkRef.current = parsed.initiatorKey || null
            if (typeof parsed.scrollY === 'number') returnScrollRef.current = parsed.scrollY
          }
        } catch {
          // Ignore
        }
      }
      setRoute(next)
    }
    window.addEventListener('popstate', onPopState)
    return () => window.removeEventListener('popstate', onPopState)
  }, [])

  // Restore scroll & focus on return to home
  useEffect(() => {
    if (route.kind !== 'home') return

    if (returnScrollRef.current !== null) {
      const targetY = returnScrollRef.current
      const focusSlug = returnFocusSlugRef.current
      const focusLink = returnFocusLinkRef.current
      returnScrollRef.current = null
      returnFocusSlugRef.current = null
      returnFocusLinkRef.current = null
      window.requestAnimationFrame(() => {
        window.scrollTo({ top: targetY, behavior: 'auto' })
        const exactEl = focusLink
          ? document.querySelector<HTMLElement>(`[data-case-link="${focusLink}"]`)
          : null
        const targetEl =
          exactEl ??
          (focusSlug
            ? document.querySelector<HTMLElement>(`[data-project-slug="${focusSlug}"] a`)
            : null)
        targetEl?.focus({ preventScroll: true })
      })
      return
    }

    if (pendingHashRef.current) {
      const hash = pendingHashRef.current
      pendingHashRef.current = null
      window.requestAnimationFrame(() => {
        if (hash === '#top') {
          window.scrollTo({ top: 0, behavior: reducedMotion ? 'auto' : 'smooth' })
        } else {
          const el = document.querySelector(hash)
          el?.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth' })
        }
      })
    }
  }, [route.kind, reducedMotion])

  const handleOpenCaseStudy = useCallback(
    (slug: string, node?: string, initiatorKey?: string, mode?: AwsSectionMode) => {
      markHeroIntroPlayed()
      setPlayIntro(false)
      const validSlug = getProjectBySlug(slug)?.slug ?? PROJECTS[0].slug
      try {
        window.sessionStorage.setItem(
          SCROLL_STORAGE_KEY,
          JSON.stringify({ slug: validSlug, scrollY: window.scrollY, initiatorKey }),
        )
      } catch {
        // Ignore
      }
      const params = new URLSearchParams()
      if (node) params.set('node', node)
      if (mode && slug === 'three-tier-aws') params.set('mode', mode)
      const query = params.toString() ? `?${params.toString()}` : ''
      window.history.pushState({ slug, node, mode }, '', `/work/${encodeURIComponent(slug)}${query}`)
      setRoute({ kind: 'case-study', slug, node, mode })
    },
    [],
  )

  const activeSlug = route.kind === 'case-study' ? route.slug : undefined
  const activeMode = route.kind === 'case-study' ? route.mode : undefined
  const activeNode = route.kind === 'case-study' ? route.node : undefined

  const handleSelectCaseStudyNode = useCallback(
    (nodeId: string) => {
      if (!activeSlug) return
      const params = new URLSearchParams()
      params.set('node', nodeId)
      if (activeMode && activeSlug === 'three-tier-aws') params.set('mode', activeMode)
      const url = `/work/${encodeURIComponent(activeSlug)}?${params.toString()}`
      window.history.replaceState({ slug: activeSlug, node: nodeId, mode: activeMode }, '', url)
      setRoute((prev) =>
        prev.kind === 'case-study' && prev.slug === activeSlug ? { ...prev, node: nodeId } : prev,
      )
    },
    [activeSlug, activeMode],
  )

  const handleChangeAwsMode = useCallback(
    (nextMode: AwsSectionMode) => {
      if (activeSlug !== 'three-tier-aws') return
      const params = new URLSearchParams()
      if (activeNode) params.set('node', activeNode)
      if (nextMode !== 'request') params.set('mode', nextMode)
      const qs = params.toString()
      const url = `/work/three-tier-aws${qs ? `?${qs}` : ''}`
      window.history.replaceState({ slug: 'three-tier-aws', node: activeNode, mode: nextMode }, '', url)
      setRoute((prev) =>
        prev.kind === 'case-study' && prev.slug === 'three-tier-aws'
          ? { ...prev, mode: nextMode }
          : prev,
      )
    },
    [activeSlug, activeNode],
  )

  const handleOpenAwsSheet = useCallback(() => {
    markHeroIntroPlayed()
    setPlayIntro(false)
    window.history.pushState({ kind: 'aws-sheet' }, '', '/work/three-tier-aws/sheet')
    setRoute({ kind: 'aws-sheet' })
  }, [])

  const handleBackToWork = useCallback(() => {
    markHeroIntroPlayed()
    setPlayIntro(false)
    let savedY: number | null = null
    try {
      const raw = window.sessionStorage.getItem(SCROLL_STORAGE_KEY)
      if (raw) {
        const parsed = JSON.parse(raw) as { slug?: string; scrollY?: number; initiatorKey?: string }
        const validSlug = getProjectBySlug(parsed.slug)?.slug ?? PROJECTS[0].slug
        returnFocusSlugRef.current = validSlug
        returnFocusLinkRef.current = parsed.initiatorKey || null
        if (typeof parsed.scrollY === 'number') savedY = parsed.scrollY
      }
    } catch {
      // Ignore
    }

    if (savedY !== null) {
      returnScrollRef.current = savedY
      window.history.pushState({}, '', '/#work')
    } else {
      pendingHashRef.current = '#work'
      window.history.pushState({}, '', '/#work')
    }
    setRoute({ kind: 'home' })
  }, [])

  const handleNavigateHome = useCallback(
    (sectionHash?: string) => {
      const targetHash = sectionHash || '#top'
      if (route.kind !== 'home') {
        markHeroIntroPlayed()
        setPlayIntro(false)
        pendingHashRef.current = targetHash
        window.history.pushState({}, '', targetHash === '#top' ? '/' : `/${targetHash}`)
        setRoute({ kind: 'home' })
        return
      }

      if (targetHash === '#top') {
        window.history.replaceState({}, '', '/')
        window.scrollTo({ top: 0, behavior: reducedMotion ? 'auto' : 'smooth' })
      } else {
        window.history.replaceState({}, '', `/${targetHash}`)
        const el = document.querySelector(targetHash)
        el?.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth' })
      }
    },
    [route.kind, reducedMotion],
  )

  const activeCaseStudy =
    route.kind === 'case-study' ? getProjectBySlug(route.slug) : undefined

  if (route.kind === 'aws-sheet') {
    return (
      <MotionConfig reducedMotion="user">
        <AwsArchitectureSheet
          onBackToCaseStudy={() => handleOpenCaseStudy('three-tier-aws')}
        />
      </MotionConfig>
    )
  }

  return (
    <MotionConfig reducedMotion="user">
      <a className="skip-link" href={route.kind === 'home' ? '#work' : '#main-content'}>
        {route.kind === 'home' ? 'Skip to projects' : 'Skip to case study'}
      </a>

      <Navbar onNavigateHome={handleNavigateHome} />

      {route.kind === 'case-study' ? (
        <div id="main-content">
          {activeCaseStudy ? (
            <CaseStudyPage
              project={activeCaseStudy}
              selectedNode={route.node}
              initialAwsMode={route.mode ?? 'request'}
              onSelectNode={handleSelectCaseStudyNode}
              onChangeAwsMode={handleChangeAwsMode}
              onBackToWork={handleBackToWork}
              onOpenProject={handleOpenCaseStudy}
              onOpenSheetView={handleOpenAwsSheet}
              onGoContact={() => handleNavigateHome('#contact')}
              reducedMotion={reducedMotion}
            />
          ) : (
            <main className="surface-paper min-h-[70vh] bg-[var(--paper)] py-20 text-[var(--paper-ink)]">
              <div className="atlas-container max-w-2xl">
                <h1 className="font-display text-4xl font-bold tracking-tight">
                  Project not found
                </h1>
                <p className="atlas-prose mt-4 text-[var(--paper-muted)]">
                  The requested route does not match one of the two active case studies in this portfolio.
                </p>
                <a
                  href="/#work"
                  onClick={(e) => {
                    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return
                    e.preventDefault()
                    handleBackToWork()
                  }}
                  className="mt-6 inline-flex min-h-[44px] items-center bg-[var(--paper-ink)] px-5 font-sans text-[14px] font-medium text-[var(--paper-raised)] hover:bg-[var(--vermilion-dark)]"
                >
                  Return to projects
                </a>
              </div>
            </main>
          )}
          <ContactFooter onBackToTop={() => handleNavigateHome('#top')} />
        </div>
      ) : (
        <>
          <main id="main-content">
            <HeroCover
              playIntro={playIntro}
              onIntroComplete={() => {
                markHeroIntroPlayed()
                setPlayIntro(false)
              }}
              reducedMotion={reducedMotion}
              onNavigateSection={(hash) => handleNavigateHome(hash)}
              onOpenCaseStudy={handleOpenCaseStudy}
            />

            <WorkIndex
              onOpenCaseStudy={handleOpenCaseStudy}
              reducedMotion={reducedMotion}
            />

            <AboutSection onOpenProject={handleOpenCaseStudy} />
          </main>

          <ContactFooter onBackToTop={() => handleNavigateHome('#top')} />
        </>
      )}
    </MotionConfig>
  )
}

export default App
