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
import { NotFoundPage } from './components/NotFoundPage'
import { RouteErrorBoundary } from './components/RouteErrorBoundary'
import { SignalSpine } from './components/SignalSpine'
import { HeroCover } from './components/HeroCover'
import { WorkIndex } from './components/WorkIndex'
import { ContactFooter } from './components/ContactFooter'

const LazyCommandPalette = lazy(() =>
  import('./components/CommandPalette').then((m) => ({ default: m.CommandPalette })),
)

const LazyLabPreview = lazy(() =>
  import('./features/lab/LabPreview').then((m) => ({ default: m.LabPreview })),
)

const LazyTechConstellation = lazy(() =>
  import('./components/TechConstellation').then((m) => ({
    default: m.TechConstellation,
  })),
)

const LazyAboutSection = lazy(() =>
  import('./components/AboutSection').then((m) => ({ default: m.AboutSection })),
)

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

function safeDecodeURIComponent(value: string): string | null {
  try {
    return decodeURIComponent(value)
  } catch {
    return null
  }
}

function parseLocation(pathname: string, search: string, hash = ''): RouteState {
  const clean = pathname.replace(/\/+$/, '') || '/'
  if (clean === '/') {
    return { kind: 'home' }
  }
  if (clean === '/lab' || clean.startsWith('/lab/')) {
    if (clean.startsWith('/lab/')) {
      const decodedSegment = safeDecodeURIComponent(clean.slice('/lab/'.length))
      if (decodedSegment === null) {
        return { kind: 'lab', view: 'home', invalidPath: clean }
      }
    }
    const parsedLab = parseLabView(clean) ?? { view: 'home' as LabView, invalidPath: clean }
    const params = new URLSearchParams(search)
    const demoMode =
      !parsedLab.invalidPath &&
      parsedLab.view === 'pipeline' &&
      params.get('demo') === 'recruiter'
        ? ('recruiter' as const)
        : undefined
    const initialTab =
      !parsedLab.invalidPath &&
      parsedLab.view === 'architecture' &&
      (params.get('view') === 'terraform' || hash === '#terraform')
        ? ('terraform' as const)
        : undefined
    const initialArchId =
      !parsedLab.invalidPath && parsedLab.view === 'architecture'
        ? params.get('arch') || undefined
        : undefined
    return {
      kind: 'lab',
      view: parsedLab.view,
      invalidPath: parsedLab.invalidPath,
      demoMode,
      initialTab,
      initialArchId,
    }
  }
  if (clean === '/work/three-tier-aws/sheet') {
    return { kind: 'aws-sheet' }
  }
  if (clean.startsWith('/work/')) {
    const rawSlug = clean.slice('/work/'.length)
    if (!rawSlug || rawSlug.includes('/')) {
      return { kind: 'not-found', pathname: clean }
    }
    const slug = safeDecodeURIComponent(rawSlug)
    if (!slug || !getProjectBySlug(slug)) {
      return { kind: 'not-found', pathname: clean }
    }
    const params = new URLSearchParams(search)
    const node = params.get('node') || undefined
    const mode = slug === 'three-tier-aws' ? parseAwsMode(params.get('mode')) : undefined
    const tourStep = parseTourStep(params.get('tour'))
    return { kind: 'case-study', slug, node, mode, tourStep }
  }
  return { kind: 'not-found', pathname: clean }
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

function RouteLoadingFallback({
  label,
  lightPaper = false,
  id,
}: {
  label: string
  lightPaper?: boolean
  id?: string
}) {
  return (
    <main
      id={id}
      tabIndex={id ? -1 : undefined}
      role="status"
      aria-live="polite"
      className={
        lightPaper
          ? 'min-h-screen bg-[#E6E2D8] py-20 text-[#1A1B18] outline-none'
          : 'min-h-[70vh] bg-[var(--bg-primary)] py-24 text-[var(--text-primary)] outline-none'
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
    parseLocation(window.location.pathname, window.location.search, window.location.hash),
  )
  const routeRef = useRef<RouteState>(route)
  routeRef.current = route

  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false)

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setCommandPaletteOpen((prev) => !prev)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])
  const [pendingLabAction, setPendingLabAction] = useState<LabActionType | undefined>(undefined)

  const [playIntro, setPlayIntro] = useState<boolean>(() => {
    const initial = parseLocation(
      window.location.pathname,
      window.location.search,
      window.location.hash,
    )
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

  // Update document title, theme-color, & mark intro played off-home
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
    } else if (route.kind === 'not-found') {
      document.title = `Page not found — ${PROFILE.name}`
      markHeroIntroPlayed()
      setPlayIntro(false)
    } else {
      document.title = `${PROFILE.name} — ${PROFILE.role}`
    }
  }, [route])

  useEffect(() => {
    const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')
    if (!meta) return
    const isLab = route.kind === 'lab'
    meta.setAttribute(
      'content',
      resolvedTheme === 'dark' ? (isLab ? '#080D16' : '#090A0B') : isLab ? '#F3F6FA' : '#F0EFEA',
    )
  }, [route.kind, resolvedTheme])

  // Sync browser Back / Forward navigation
  useEffect(() => {
    const onPopState = () => {
      const next = parseLocation(
        window.location.pathname,
        window.location.search,
        window.location.hash,
      )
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
    const targetView: LabView =
      action === 'start-recruiter-demo'
        ? 'pipeline'
        : action === 'open-terraform'
          ? 'architecture'
          : view
    const demoMode = action === 'start-recruiter-demo' ? ('recruiter' as const) : undefined
    const initialTab = action === 'open-terraform' ? ('terraform' as const) : undefined
    const nextState: RouteState = {
      kind: 'lab',
      view: targetView,
      ...(demoMode ? { demoMode } : {}),
      ...(initialTab ? { initialTab } : {}),
    }
    const url = demoMode
      ? '/lab/pipeline?demo=recruiter'
      : initialTab
        ? '/lab/architecture?view=terraform'
        : getLabPath(targetView)
    if (action) {
      setPendingLabAction(action)
    } else {
      setPendingLabAction(undefined)
    }
    if (`${window.location.pathname}${window.location.search}` !== url) {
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

  const skipLinkHref =
    route.kind === 'lab'
      ? '#lab-main-content'
      : route.kind === 'home'
        ? '#work'
        : '#main-content'
  const skipLinkText =
    route.kind === 'lab'
      ? 'Skip to lab content'
      : route.kind === 'case-study'
        ? 'Skip to case study'
        : route.kind === 'not-found'
          ? 'Skip to main content'
          : 'Skip to projects'

  if (route.kind === 'aws-sheet') {
    return (
      <MotionConfig reducedMotion={reducedMotion ? 'always' : 'user'}>
        {commandPaletteOpen ? (
          <Suspense fallback={null}>
            <LazyCommandPalette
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
          </Suspense>
        ) : null}
        <RouteErrorBoundary
          routeLabel="AWS Architecture Sheet"
          lightPaper
          mainId="main-content"
          onReturnHome={() => handleNavigateHome('#top')}
        >
          <Suspense
            fallback={
              <RouteLoadingFallback
                id="main-content"
                label="Loading AWS architecture sheet..."
                lightPaper
              />
            }
          >
            <LazyAwsArchitectureSheet
              onBackToCaseStudy={() => handleOpenCaseStudy('three-tier-aws')}
            />
          </Suspense>
        </RouteErrorBoundary>
      </MotionConfig>
    )
  }

  return (
    <MotionConfig reducedMotion={reducedMotion ? 'always' : 'user'}>
      <a className="skip-link" href={skipLinkHref}>
        {skipLinkText}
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

      {commandPaletteOpen ? (
        <Suspense fallback={null}>
          <LazyCommandPalette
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
        </Suspense>
      ) : null}

      {route.kind === 'lab' ? (
        <RouteErrorBoundary
          routeLabel="Engineering Lab"
          mainId="lab-main-content"
          onReturnHome={() => handleNavigateHome('#top')}
        >
          <Suspense
            fallback={
              <RouteLoadingFallback id="lab-main-content" label="Loading Engineering Lab..." />
            }
          >
            <LazyLabRouteShell
              view={route.view}
              invalidPath={route.invalidPath}
              demoMode={route.demoMode}
              initialTab={route.initialTab}
              initialArchId={route.initialArchId}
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
        </RouteErrorBoundary>
      ) : route.kind === 'case-study' ? (
        <div id="main-content" tabIndex={-1} className="outline-none">
          {activeCaseStudy ? (
            <RouteErrorBoundary
              routeLabel={activeCaseStudy.title}
              onReturnHome={() => handleNavigateHome('#top')}
            >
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
            </RouteErrorBoundary>
          ) : (
            <NotFoundPage
              pathname={window.location.pathname}
              onNavigateHome={handleNavigateHome}
              onOpenLab={(view) => handleOpenLab(view ?? 'home')}
            />
          )}
          <ContactFooter
            onBackToTop={() => handleNavigateHome('#top')}
            reducedMotion={reducedMotion}
          />
        </div>
      ) : route.kind === 'not-found' ? (
        <>
          <NotFoundPage
            pathname={route.pathname}
            onNavigateHome={handleNavigateHome}
            onOpenLab={(view) => handleOpenLab(view ?? 'home')}
          />
          <ContactFooter
            onBackToTop={() => handleNavigateHome('#top')}
            reducedMotion={reducedMotion}
          />
        </>
      ) : (
        <>
          <SignalSpine onNavigateSection={(hash) => handleNavigateHome(hash)} />

          <main id="main-content" tabIndex={-1} className="outline-none">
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

            <Suspense fallback={<div className="min-h-[360px]" aria-hidden="true" />}>
              <LazyLabPreview
                onOpenLab={(view, action) => handleOpenLab(view ?? 'home', action)}
                reducedMotion={reducedMotion}
              />
            </Suspense>

            <Suspense fallback={<div className="min-h-[420px]" aria-hidden="true" />}>
              <LazyTechConstellation
                onOpenCaseStudy={handleOpenCaseStudy}
                onNavigateSection={(hash) => handleNavigateHome(hash)}
                reducedMotion={reducedMotion}
              />
            </Suspense>

            <Suspense fallback={<div className="min-h-[420px]" aria-hidden="true" />}>
              <LazyAboutSection
                onOpenProject={handleOpenCaseStudy}
                reducedMotion={reducedMotion}
              />
            </Suspense>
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
