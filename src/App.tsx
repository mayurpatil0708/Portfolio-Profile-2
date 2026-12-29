import { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react'
import { MotionConfig } from 'framer-motion'
import { PROJECTS, getProjectBySlug } from './data/projects'
import { PROFILE } from './data/profile'
import {
  hasPlayedHeroIntro,
  markHeroIntroPlayed,
  useMotionMode,
} from './hooks/useMotionPreferences'
import { useTheme } from './hooks/useTheme'
import type {
  AwsSectionMode,
  LabActionType,
  LabView,
  OpenCaseStudyFn,
  OpenCaseStudyOptions,
  RouteState,
} from './types/portfolio'
import { Navbar } from './components/Navbar'
import { CommandPalette } from './components/CommandPalette'
import { SignalSpine } from './components/SignalSpine'
import { HeroCover } from './components/HeroCover'
import { WorkIndex } from './components/WorkIndex'
import { LabPreview } from './features/lab/LabPreview'
import { TechConstellation } from './components/TechConstellation'
import { AboutSection } from './components/AboutSection'
import { ContactFooter } from './components/ContactFooter'

const LazyCaseStudyPage = lazy(() =>
  import('./components/CaseStudyPage').then((m) => ({ default: m.CaseStudyPage })),
)

const LazyAwsArchitectureSheet = lazy(() =>
  import('./components/AwsArchitectureSheet').then((m) => ({
    default: m.AwsArchitectureSheet,
  })),
)

const LazyLabRouteShell = lazy(() =>
  import('./features/lab/LabRouteShell').then((m) => ({
    default: m.LabRouteShell,
  })),
)

import {
  getLabPageTitle,
  getLabRoute,
  parseLabView,
} from './features/lab/shared/labRegistry'

const SCROLL_STORAGE_KEY = 'atlas_work_return'

function parseAwsMode(raw: string | null): AwsSectionMode | undefined {
  if (raw === 'request' || raw === 'infra' || raw === 'simulate') return raw
  return undefined
}

function parseTourStep(raw: string | null): number | undefined {
  if (!raw) return undefined
  const num = Number(raw)
  if (Number.isInteger(num) && num >= 1 && num <= 7) return num
  return undefined
}

function parseLocation(pathname: string, search: string): RouteState {
  const clean = pathname.replace(/\/+$/, '') || '/'
  if (clean === '/lab' || clean.startsWith('/lab/')) {
    const parsedLab = parseLabView(clean) ?? { view: 'home' as LabView, invalidPath: clean }
    return { kind: 'lab', view: parsedLab.view, invalidPath: parsedLab.invalidPath }
  }
  if (clean === '/work/three-tier-aws/sheet') {
    return { kind: 'aws-sheet' }
  }
  if (clean.startsWith('/work/')) {
    const slug = decodeURIComponent(clean.slice('/work/'.length))
    const params = new URLSearchParams(search)
    const node = params.get('node') || undefined
    const mode = slug === 'three-tier-aws' ? parseAwsMode(params.get('mode')) : undefined
    const tourStep = parseTourStep(params.get('tour'))
    return { kind: 'case-study', slug, node, mode, tourStep }
  }
  return { kind: 'home' }
}

function getLabPath(view: LabView): string {
  return getLabRoute(view)
}

function buildCaseStudyUrl(
  slug: string,
  options: {
    node?: string
    mode?: AwsSectionMode
    tourStep?: number
    hash?: string
  },
): string {
  const params = new URLSearchParams()
  if (options.node) {
    params.set('node', options.node)
  }
  if (options.mode && slug === 'three-tier-aws' && options.mode !== 'request') {
    params.set('mode', options.mode)
  }
  if (typeof options.tourStep === 'number' && options.tourStep >= 1 && options.tourStep <= 7) {
    params.set('tour', String(options.tourStep))
  }
  const qs = params.toString()
  const hash = options.hash
    ? options.hash.startsWith('#')
      ? options.hash
      : `#${options.hash}`
    : ''
  return `/work/${encodeURIComponent(slug)}${qs ? `?${qs}` : ''}${hash}`
}

function scrollToSelectorWithFallback(hash: string, behavior: ScrollBehavior) {
  if (hash === '#top') {
    window.scrollTo({ top: 0, behavior })
    return
  }

  const directEl = document.querySelector<HTMLElement>(hash)
  if (directEl) {
    directEl.scrollIntoView({ behavior, block: 'start' })
    return
  }

  if (hash === '#spatial-model') {
    const buttons = Array.from(document.querySelectorAll<HTMLButtonElement>('button'))
    const spatialBtn = buttons.find((b) =>
      b.textContent?.toLowerCase().includes('spatial model'),
    )
    const spatialContainer = spatialBtn?.closest<HTMLElement>('div.border-t')
    if (spatialContainer) {
      spatialContainer.scrollIntoView({ behavior, block: 'center' })
      return
    }
  }
}

function RouteLoadingFallback({ label, lightPaper = false }: { label: string; lightPaper?: boolean }) {
  return (
    <main
      id="main-content"
      role="status"
      aria-live="polite"
      className={
        lightPaper
          ? 'min-h-screen bg-[#E6E2D8] py-20 text-[#1A1B18]'
          : 'min-h-[70vh] bg-[var(--bg-primary)] py-24 text-[var(--text-primary)]'
      }
    >
      <div className="atlas-container">
        <div
          className={
            lightPaper
              ? 'inline-flex items-center gap-3 border border-[#D0CCC0] bg-white px-4 py-3 font-mono text-[13px] text-[#4B4C45]'
              : 'inline-flex items-center gap-3 border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 py-3 font-mono text-[13px] text-[var(--text-secondary)]'
          }
        >
          <span
            aria-hidden="true"
            className="h-2.5 w-2.5 rounded-full bg-[var(--accent-signal)]"
          />
          <span>{label}</span>
        </div>
      </div>
    </main>
  )
}

export function App() {
  const { setMotionMode, reducedMotion } = useMotionMode()
  const { preference, resolvedTheme, setTheme, cycleTheme } = useTheme()

  const [route, setRoute] = useState<RouteState>(() =>
    parseLocation(window.location.pathname, window.location.search),
  )
  const routeRef = useRef<RouteState>(route)
  routeRef.current = route

  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false)
  const [pendingLabAction, setPendingLabAction] = useState<LabActionType | undefined>(undefined)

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

  // Update document title & mark intro played off-home
  useEffect(() => {
    if (route.kind === 'lab') {
      document.title = `${getLabPageTitle(route.view, route.invalidPath)} — ${PROFILE.name}`
      markHeroIntroPlayed()
      setPlayIntro(false)
    } else if (route.kind === 'aws-sheet') {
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
        markHeroIntroPlayed()
        setPlayIntro(false)

        const currentHash = window.location.hash
        if (currentHash && currentHash !== '#work') {
          returnScrollRef.current = null
          pendingHashRef.current = currentHash
        } else {
          try {
            const saved = window.sessionStorage.getItem(SCROLL_STORAGE_KEY)
            if (saved) {
              const parsed = JSON.parse(saved) as {
                slug?: string
                scrollY?: number
                initiatorKey?: string
              }
              const validSlug = getProjectBySlug(parsed.slug)?.slug ?? PROJECTS[0].slug
              returnFocusSlugRef.current = validSlug
              returnFocusLinkRef.current = parsed.initiatorKey || null
              if (typeof parsed.scrollY === 'number') {
                returnScrollRef.current = parsed.scrollY
              }
            }
          } catch {
            // Ignore
          }
        }
      } else if (window.location.hash) {
        pendingHashRef.current = window.location.hash
      }

      routeRef.current = next
      setRoute(next)
    }

    window.addEventListener('popstate', onPopState)
    return () => window.removeEventListener('popstate', onPopState)
  }, [])

  // Restore scroll & focus on return to home, or scroll smoothly to pending hash
  useEffect(() => {
    if (route.kind !== 'home') return

    if (returnScrollRef.current !== null) {
      const targetY = returnScrollRef.current
      const focusSlug = returnFocusSlugRef.current
      const focusLink = returnFocusLinkRef.current
      returnScrollRef.current = null
      returnFocusSlugRef.current = null
      returnFocusLinkRef.current = null
      pendingHashRef.current = null

      let innerFrame = 0
      const outerFrame = window.requestAnimationFrame(() => {
        innerFrame = window.requestAnimationFrame(() => {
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
      })
      return () => {
        window.cancelAnimationFrame(outerFrame)
        if (innerFrame) window.cancelAnimationFrame(innerFrame)
      }
    }

    if (pendingHashRef.current) {
      const hash = pendingHashRef.current
      pendingHashRef.current = null
      const behavior: ScrollBehavior = reducedMotion ? 'auto' : 'smooth'

      let innerFrame = 0
      const outerFrame = window.requestAnimationFrame(() => {
        innerFrame = window.requestAnimationFrame(() => {
          scrollToSelectorWithFallback(hash, behavior)
        })
      })
      return () => {
        window.cancelAnimationFrame(outerFrame)
        if (innerFrame) window.cancelAnimationFrame(innerFrame)
      }
    }
  }, [route.kind, reducedMotion])

  const handleOpenCaseStudy: OpenCaseStudyFn = useCallback(
    (slug: string, options?: OpenCaseStudyOptions) => {
      markHeroIntroPlayed()
      setPlayIntro(false)

      const current = routeRef.current
      const validSlug = getProjectBySlug(slug)?.slug ?? PROJECTS[0].slug

      if (current.kind === 'home') {
        try {
          window.sessionStorage.setItem(
            SCROLL_STORAGE_KEY,
            JSON.stringify({
              slug: validSlug,
              scrollY: window.scrollY,
              initiatorKey: options?.initiatorKey,
            }),
          )
        } catch {
          // Ignore
        }
      }

      const mode = slug === 'three-tier-aws' ? options?.mode : undefined
      const tourStep =
        typeof options?.tourStep === 'number' &&
        options.tourStep >= 1 &&
        options.tourStep <= 7
          ? options.tourStep
          : undefined
      const node = options?.node
      const hash = options?.hash

      const url = buildCaseStudyUrl(slug, { node, mode, tourStep, hash })
      const nextState: RouteState = {
        kind: 'case-study',
        slug,
        node,
        mode,
        tourStep,
      }

      if (hash) {
        pendingHashRef.current = hash.startsWith('#') ? hash : `#${hash}`
      }

      window.history.pushState(nextState, '', url)
      routeRef.current = nextState
      setRoute(nextState)

      // If already viewing this case study and a hash target was requested, scroll directly
      if (current.kind === 'case-study' && current.slug === slug && hash) {
        const targetHash = hash.startsWith('#') ? hash : `#${hash}`
        const behavior: ScrollBehavior = reducedMotion ? 'auto' : 'smooth'
        window.requestAnimationFrame(() => {
          window.requestAnimationFrame(() => {
            scrollToSelectorWithFallback(targetHash, behavior)
          })
        })
      }
    },
    [reducedMotion],
  )

  const handleSelectCaseStudyNode = useCallback((nodeId: string) => {
    const current = routeRef.current
    if (current.kind !== 'case-study') return

    const nextState: RouteState = { ...current, node: nodeId }
    const url = buildCaseStudyUrl(current.slug, {
      node: nodeId,
      mode: current.mode,
      tourStep: current.tourStep,
    })

    window.history.replaceState(nextState, '', url)
    routeRef.current = nextState
    setRoute(nextState)
  }, [])

  const handleChangeAwsMode = useCallback((nextMode: AwsSectionMode) => {
    const current = routeRef.current
    if (current.kind !== 'case-study' || current.slug !== 'three-tier-aws') return

    const nextState: RouteState = { ...current, mode: nextMode }
    const url = buildCaseStudyUrl('three-tier-aws', {
      node: current.node,
      mode: nextMode,
      tourStep: current.tourStep,
    })

    window.history.replaceState(nextState, '', url)
    routeRef.current = nextState
    setRoute(nextState)
  }, [])

  const handleChangeTourStep = useCallback((step?: number) => {
    const current = routeRef.current
    if (current.kind !== 'case-study') return

    const validStep =
      typeof step === 'number' && Number.isInteger(step) && step >= 1 && step <= 7
        ? step
        : undefined
    const nextState: RouteState = { ...current, tourStep: validStep }
    const url = buildCaseStudyUrl(current.slug, {
      node: current.node,
      mode: current.mode,
      tourStep: validStep,
    })

    window.history.replaceState(nextState, '', url)
    routeRef.current = nextState
    setRoute(nextState)
  }, [])

  const handleOpenLab = useCallback((view: LabView = 'home', action?: LabActionType) => {
    markHeroIntroPlayed()
    setPlayIntro(false)
    const nextState: RouteState = { kind: 'lab', view }
    const url = getLabPath(view)
    if (action) {
      setPendingLabAction(action)
    } else {
      setPendingLabAction(undefined)
    }
    if (window.location.pathname !== url) {
      window.history.pushState(nextState, '', url)
    }
    routeRef.current = nextState
    setRoute(nextState)
    window.scrollTo({ top: 0, behavior: 'auto' })
  }, [])

  const handleConsumePendingLabAction = useCallback(() => {
    setPendingLabAction(undefined)
  }, [])

  // Handle SPA navigation dispatched by HeroCover / CaseStudyPage Lab links
  useEffect(() => {
    const onNavigateLabEvent = (event: Event) => {
      const custom = event as CustomEvent<LabView | undefined>
      const rawView = custom.detail
      const parsed = rawView ? parseLabView(getLabRoute(rawView)) : { view: 'home' as LabView }
      event.preventDefault()
      handleOpenLab(parsed?.view ?? 'home')
    }
    window.addEventListener('portfolio-navigate-lab', onNavigateLabEvent)
    return () => window.removeEventListener('portfolio-navigate-lab', onNavigateLabEvent)
  }, [handleOpenLab])

  const handleOpenAwsSheet = useCallback(() => {
    markHeroIntroPlayed()
    setPlayIntro(false)
    const nextState: RouteState = { kind: 'aws-sheet' }
    window.history.pushState(nextState, '', '/work/three-tier-aws/sheet')
    routeRef.current = nextState
    setRoute(nextState)
    window.scrollTo({ top: 0, behavior: 'auto' })
  }, [])

  const handleBackToWork = useCallback(() => {
    markHeroIntroPlayed()
    setPlayIntro(false)

    let savedY: number | null = null
    try {
      const raw = window.sessionStorage.getItem(SCROLL_STORAGE_KEY)
      if (raw) {
        const parsed = JSON.parse(raw) as {
          slug?: string
          scrollY?: number
          initiatorKey?: string
        }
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
      pendingHashRef.current = null
    } else {
      pendingHashRef.current = '#work'
    }

    const nextState: RouteState = { kind: 'home' }
    window.history.pushState(nextState, '', '/#work')
    routeRef.current = nextState
    setRoute(nextState)
  }, [])

  const handleNavigateHome = useCallback(
    (sectionHash?: string) => {
      const targetHash = sectionHash || '#top'
      const current = routeRef.current

      if (current.kind !== 'home') {
        markHeroIntroPlayed()
        setPlayIntro(false)
        returnScrollRef.current = null
        returnFocusSlugRef.current = null
        returnFocusLinkRef.current = null
        pendingHashRef.current = targetHash

        const nextState: RouteState = { kind: 'home' }
        window.history.pushState(
          nextState,
          '',
          targetHash === '#top' ? '/' : `/${targetHash}`,
        )
        routeRef.current = nextState
        setRoute(nextState)
        return
      }

      const behavior: ScrollBehavior = reducedMotion ? 'auto' : 'smooth'
      if (targetHash === '#top') {
        window.history.replaceState({ kind: 'home' }, '', '/')
        window.scrollTo({ top: 0, behavior })
      } else {
        window.history.replaceState({ kind: 'home' }, '', `/${targetHash}`)
        scrollToSelectorWithFallback(targetHash, behavior)
      }
    },
    [reducedMotion],
  )

  const activeCaseStudy =
    route.kind === 'case-study' ? getProjectBySlug(route.slug) : undefined

  if (route.kind === 'aws-sheet') {
    return (
      <MotionConfig reducedMotion={reducedMotion ? 'always' : 'user'}>
        <CommandPalette
          isOpen={commandPaletteOpen}
          onOpenChange={setCommandPaletteOpen}
          onNavigateHome={handleNavigateHome}
          onOpenCaseStudy={handleOpenCaseStudy}
          onOpenAwsSheet={handleOpenAwsSheet}
          onOpenLab={handleOpenLab}
          themePreference={preference}
          onSetTheme={setTheme}
          email={PROFILE.email}
          githubUrl={PROFILE.githubUrl}
          linkedinUrl={PROFILE.linkedinUrl}
        />
        <Suspense
          fallback={<RouteLoadingFallback label="Loading AWS architecture sheet..." lightPaper />}
        >
          <LazyAwsArchitectureSheet
            onBackToCaseStudy={() => handleOpenCaseStudy('three-tier-aws')}
          />
        </Suspense>
      </MotionConfig>
    )
  }

  return (
    <MotionConfig reducedMotion={reducedMotion ? 'always' : 'user'}>
      <a className="skip-link" href={route.kind === 'home' ? '#work' : '#main-content'}>
        {route.kind === 'home' ? 'Skip to projects' : 'Skip to case study'}
      </a>

      <Navbar
        onNavigateHome={handleNavigateHome}
        onOpenLab={handleOpenLab}
        activeRouteKind={route.kind}
        themePreference={preference}
        resolvedTheme={resolvedTheme}
        onSetTheme={setTheme}
        onCycleTheme={cycleTheme}
        onOpenCommandPalette={() => setCommandPaletteOpen(true)}
      />

      <CommandPalette
        isOpen={commandPaletteOpen}
        onOpenChange={setCommandPaletteOpen}
        onNavigateHome={handleNavigateHome}
        onOpenCaseStudy={handleOpenCaseStudy}
        onOpenAwsSheet={handleOpenAwsSheet}
        onOpenLab={handleOpenLab}
        activeLabView={route.kind === 'lab' ? route.view : undefined}
        themePreference={preference}
        onSetTheme={setTheme}
        email={PROFILE.email}
        githubUrl={PROFILE.githubUrl}
        linkedinUrl={PROFILE.linkedinUrl}
      />

      {route.kind === 'lab' ? (
        <div id="main-content">
          <Suspense fallback={<RouteLoadingFallback label="Loading Engineering Lab..." />}>
            <LazyLabRouteShell
              view={route.view}
              invalidPath={route.invalidPath}
              pendingAction={pendingLabAction}
              onConsumePendingAction={handleConsumePendingLabAction}
              onSelectView={handleOpenLab}
              onBackHome={() => handleNavigateHome('#top')}
              onNavigateHome={handleNavigateHome}
              onOpenCaseStudy={handleOpenCaseStudy}
              onSetTheme={setTheme}
              onCycleTheme={cycleTheme}
              resolvedTheme={resolvedTheme}
              onSetMotionMode={setMotionMode}
              onOpenCommandPalette={() => setCommandPaletteOpen(true)}
              reducedMotion={reducedMotion}
            />
          </Suspense>
        </div>
      ) : route.kind === 'case-study' ? (
        <div id="main-content">
          {activeCaseStudy ? (
            <Suspense
              fallback={<RouteLoadingFallback label={`Loading ${activeCaseStudy.title}...`} />}
            >
              <LazyCaseStudyPage
                project={activeCaseStudy}
                selectedNode={route.node}
                initialAwsMode={route.mode ?? 'request'}
                initialTourStep={route.tourStep}
                onSelectNode={handleSelectCaseStudyNode}
                onChangeAwsMode={handleChangeAwsMode}
                onChangeTourStep={handleChangeTourStep}
                onBackToWork={handleBackToWork}
                onOpenProject={handleOpenCaseStudy}
                onOpenSheetView={handleOpenAwsSheet}
                onGoContact={() => handleNavigateHome('#contact')}
                reducedMotion={reducedMotion}
              />
            </Suspense>
          ) : (
            <main className="min-h-[70vh] bg-[var(--bg-primary)] py-20 text-[var(--text-primary)]">
              <div className="atlas-container max-w-2xl">
                <h1 className="font-display text-4xl font-bold tracking-tight">
                  Project not found
                </h1>
                <p className="atlas-prose mt-4 text-[var(--text-secondary)]">
                  The requested route does not match one of the two active case studies in this portfolio.
                </p>
                <a
                  href="/#work"
                  onClick={(e) => {
                    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return
                    e.preventDefault()
                    handleBackToWork()
                  }}
                  className="mt-6 inline-flex min-h-[44px] items-center rounded-md bg-[var(--text-primary)] px-5 font-sans text-[14px] font-medium text-[var(--bg-primary)] transition-colors duration-150 hover:bg-[var(--accent-signal)] hover:text-[var(--accent-on-signal)]"
                >
                  Return to projects
                </a>
              </div>
            </main>
          )}
          <ContactFooter
            onBackToTop={() => handleNavigateHome('#top')}
            reducedMotion={reducedMotion}
          />
        </div>
      ) : (
        <>
          <SignalSpine onNavigateSection={(hash) => handleNavigateHome(hash)} />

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

            <LabPreview
              onOpenLab={(view, action) => handleOpenLab(view ?? 'home', action)}
              reducedMotion={reducedMotion}
            />

            <TechConstellation
              onOpenCaseStudy={handleOpenCaseStudy}
              onNavigateSection={(hash) => handleNavigateHome(hash)}
              reducedMotion={reducedMotion}
            />

            <AboutSection
              onOpenProject={handleOpenCaseStudy}
              reducedMotion={reducedMotion}
            />
          </main>

          <ContactFooter
            onBackToTop={() => handleNavigateHome('#top')}
            reducedMotion={reducedMotion}
          />
        </>
      )}
    </MotionConfig>
  )
}

export default App
