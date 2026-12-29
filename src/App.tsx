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
import { DeferredSection } from './components/DeferredSection'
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

type DeferredSectionKey = 'labPreview' | 'constellation' | 'about'

const SAFE_HASH_ID_RE = /^[a-zA-Z][a-zA-Z0-9_-]*$/

function safeResolveHashId(rawHash: string): string | null {
  if (!rawHash) return null
  const stripped = rawHash.startsWith('#') ? rawHash.slice(1) : rawHash
  if (!stripped) return null
  const decoded = safeDecodeURIComponent(stripped)
  if (!decoded || !SAFE_HASH_ID_RE.test(decoded)) return null
  return decoded
}

function getDeferredSectionForId(id: string): DeferredSectionKey | null {
  if (id === 'engineering-lab') return 'labPreview'
  if (id === 'constellation') return 'constellation'
  if (
    id === 'about' ||
    id === 'education' ||
    id === 'extracurricular-activities' ||
    id === 'credentials' ||
    id === 'other-certificates' ||
    id === 'contact'
  ) {
    return 'about'
  }
  return null
}

function findHashTargetElement(id: string): HTMLElement | null {
  const directEl = document.getElementById(id)
  if (directEl && !directEl.hasAttribute('data-deferred-anchor')) return directEl
  if (directEl) return null
  if (id === 'spatial-model') {
    const buttons = Array.from(document.querySelectorAll<HTMLButtonElement>('button'))
    const spatialBtn = buttons.find((b) =>
      b.textContent?.toLowerCase().includes('spatial model'),
    )
    return spatialBtn?.closest<HTMLElement>('div.border-t') ?? null
  }
  return null
}

function getStickyHeaderOffset(): number {
  const header = document.querySelector('header')
  if (!header) return 76
  const rect = header.getBoundingClientRect()
  return Math.max(56, Math.ceil(rect.bottom)) + 16
}

function scrollElementBelowHeader(
  el: HTMLElement,
  behavior: ScrollBehavior,
  blockCenter = false,
) {
  const rect = el.getBoundingClientRect()
  const headerOffset = getStickyHeaderOffset()
  const currentY = window.scrollY || window.pageYOffset || 0
  let top = currentY + rect.top - headerOffset
  if (blockCenter) {
    top = currentY + rect.top - Math.max(headerOffset, (window.innerHeight - rect.height) / 2)
  }
  const maxScroll = Math.max(0, document.documentElement.scrollHeight - window.innerHeight)
  window.scrollTo({
    top: Math.max(0, Math.min(maxScroll, top)),
    behavior: behavior === 'auto' ? ('instant' as ScrollBehavior) : behavior,
  })
}

interface NavIntent {
  seq: number
  id: string
  behavior: ScrollBehavior
  focusTarget: boolean
  expandOtherCerts: boolean
}

function getInitialHomeHashId(): string | null {
  if (typeof window === 'undefined') return null
  const parsed = parseLocation(
    window.location.pathname,
    window.location.search,
    window.location.hash,
  )
  if (parsed.kind !== 'home') return null
  return safeResolveHashId(window.location.hash)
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
    const initId = safeResolveHashId(window.location.hash)
    if (initial.kind === 'home' && initId && initId !== 'top') {
      return false
    }
    return initial.kind === 'home' && !hasPlayedHeroIntro()
  })

  const returnScrollRef = useRef<number | null>(null)
  const returnFocusSlugRef = useRef<string | null>(null)
  const returnFocusLinkRef = useRef<string | null>(null)
  const navIntentSeqRef = useRef(0)

  const [forcedSections, setForcedSections] = useState<Record<DeferredSectionKey, boolean>>(() => {
    const initId = getInitialHomeHashId()
    const key = initId ? getDeferredSectionForId(initId) : null
    return {
      labPreview: key === 'labPreview',
      constellation: key === 'constellation',
      about: key === 'about',
    }
  })

  const [otherCertsExpandRequest, setOtherCertsExpandRequest] = useState<{
    seq: number
    focus: boolean
  } | null>(() => {
    const initId = getInitialHomeHashId()
    if (initId === 'other-certificates') {
      navIntentSeqRef.current = 1
      return { seq: 1, focus: false }
    }
    return null
  })

  const [navIntent, setNavIntent] = useState<NavIntent | null>(() => {
    const initId = getInitialHomeHashId()
    if (!initId || initId === 'top') return null
    const seq = navIntentSeqRef.current + 1
    navIntentSeqRef.current = seq
    return {
      seq,
      id: initId,
      behavior: 'auto',
      focusTarget: false,
      expandOtherCerts: initId === 'other-certificates',
    }
  })

  const scheduleNavIntent = useCallback(
    (
      rawHash: string,
      options?: { behavior?: ScrollBehavior; focusTarget?: boolean },
    ) => {
      const id = safeResolveHashId(rawHash)
      if (!id) {
        setNavIntent(null)
        return
      }
      const seq = navIntentSeqRef.current + 1
      navIntentSeqRef.current = seq
      const sectionKey = getDeferredSectionForId(id)
      if (sectionKey) {
        setForcedSections((prev) =>
          prev[sectionKey] ? prev : { ...prev, [sectionKey]: true },
        )
      }
      const expandOther = id === 'other-certificates'
      if (expandOther) {
        // Focus is managed strictly after palette closes & scroll settles by the navIntent effect
        setOtherCertsExpandRequest({ seq, focus: false })
      }
      setNavIntent({
        seq,
        id,
        behavior: options?.behavior ?? 'auto',
        focusTarget: Boolean(options?.focusTarget),
        expandOtherCerts: expandOther,
      })
    },
    [],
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

  // Sync browser Back / Forward and native hashchange navigation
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
        const hashId = safeResolveHashId(currentHash)
        if (hashId && hashId !== 'work') {
          returnScrollRef.current = null
          returnFocusSlugRef.current = null
          returnFocusLinkRef.current = null
          scheduleNavIntent(currentHash, { behavior: 'auto', focusTarget: false })
        } else {
          setNavIntent(null)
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
        scheduleNavIntent(window.location.hash, { behavior: 'auto', focusTarget: false })
      } else {
        setNavIntent(null)
      }

      routeRef.current = next
      setRoute(next)
    }

    const onHashChange = () => {
      if (routeRef.current.kind !== 'home' && routeRef.current.kind !== 'case-study') return
      const hash = window.location.hash
      const hashId = safeResolveHashId(hash)
      if (!hashId) return
      returnScrollRef.current = null
      returnFocusSlugRef.current = null
      returnFocusLinkRef.current = null
      const isDeepDeferred =
        hashId === 'about' ||
        hashId === 'education' ||
        hashId === 'extracurricular-activities' ||
        hashId === 'credentials' ||
        hashId === 'other-certificates' ||
        hashId === 'contact'
      scheduleNavIntent(hash, {
        behavior: reducedMotion || isDeepDeferred ? 'auto' : 'smooth',
        focusTarget: false,
      })
    }

    window.addEventListener('popstate', onPopState)
    window.addEventListener('hashchange', onHashChange)
    return () => {
      window.removeEventListener('popstate', onPopState)
      window.removeEventListener('hashchange', onHashChange)
    }
  }, [reducedMotion, scheduleNavIntent])

  // Restore scroll & focus on return to home from case studies (unless an explicit navIntent wins)
  useEffect(() => {
    if (route.kind !== 'home' || navIntent) return
    if (returnScrollRef.current === null) return

    const targetY = returnScrollRef.current
    const focusSlug = returnFocusSlugRef.current
    const focusLink = returnFocusLinkRef.current
    returnScrollRef.current = null
    returnFocusSlugRef.current = null
    returnFocusLinkRef.current = null

    let innerFrame = 0
    const outerFrame = window.requestAnimationFrame(() => {
      innerFrame = window.requestAnimationFrame(() => {
        window.scrollTo({ top: targetY, behavior: 'instant' as ScrollBehavior })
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
  }, [route.kind, navIntent])

  // Coordinated bounded-observer navigation effect: waits for lazy sections & disclosures
  // to mount before scrolling cleanly below the sticky header; cancels on user scroll or route change.
  useEffect(() => {
    if (!navIntent) return
    if (route.kind !== 'home' && route.kind !== 'case-study') return

    const intent = navIntent
    if (intent.id === 'top') {
      window.scrollTo({ top: 0, behavior: intent.behavior === 'auto' ? ('instant' as ScrollBehavior) : intent.behavior })
      setNavIntent(null)
      return
    }

    let cancelled = false
    let settleRaf = 0
    let focusRaf = 0
    let observer: MutationObserver | null = null
    let timeoutId = 0

    const cancelAll = () => {
      if (cancelled) return
      cancelled = true
      if (settleRaf) window.cancelAnimationFrame(settleRaf)
      if (focusRaf) window.cancelAnimationFrame(focusRaf)
      if (timeoutId) window.clearTimeout(timeoutId)
      observer?.disconnect()
      window.removeEventListener('wheel', onUserScroll)
      window.removeEventListener('touchmove', onUserScroll)
      window.removeEventListener('keydown', onUserKey)
    }

    const onUserScroll = () => {
      cancelAll()
      setNavIntent((cur) => (cur?.seq === intent.seq ? null : cur))
    }

    const onUserKey = (e: KeyboardEvent) => {
      if (
        e.key === 'ArrowDown' ||
        e.key === 'ArrowUp' ||
        e.key === 'PageDown' ||
        e.key === 'PageUp' ||
        e.key === 'Home' ||
        e.key === 'End' ||
        e.key === ' '
      ) {
        onUserScroll()
      }
    }

    const tryResolve = (): boolean => {
      if (cancelled) return true
      // Contact sits immediately below AboutSection; wait for real AboutSection so mounting it cannot push Contact out of view.
      const realAbout = document.getElementById('about')
      if (intent.id === 'contact' && (!realAbout || realAbout.hasAttribute('data-deferred-anchor'))) {
        return false
      }
      const el = findHashTargetElement(intent.id)
      if (!el) return false

      if (intent.expandOtherCerts) {
        const expandedBtn = el.querySelector<HTMLButtonElement>('button[aria-expanded="true"]')
        if (!expandedBtn) return false
      }

      // Disconnect observer immediately once ready so subsequent mutations never pull user back
      observer?.disconnect()
      if (timeoutId) window.clearTimeout(timeoutId)

      settleRaf = window.requestAnimationFrame(() => {
        if (cancelled) return
        const freshEl = findHashTargetElement(intent.id)
        if (!freshEl) return
        scrollElementBelowHeader(freshEl, intent.behavior, intent.id === 'spatial-model')

        if (intent.focusTarget) {
          focusRaf = window.requestAnimationFrame(() => {
            if (cancelled) return
            if (intent.expandOtherCerts) {
              const toggle = freshEl.querySelector<HTMLButtonElement>('button[aria-expanded]')
              toggle?.focus({ preventScroll: true })
            } else {
              const focusable =
                freshEl.matches('h1,h2,h3,button,a,[tabindex]')
                  ? freshEl
                  : freshEl.querySelector<HTMLElement>('h1,h2,h3,button,a')
              if (focusable) {
                if (!focusable.matches('button,a,[tabindex]')) {
                  focusable.setAttribute('tabindex', '-1')
                }
                focusable.focus({ preventScroll: true })
              }
            }
            cancelAll()
            setNavIntent((cur) => (cur?.seq === intent.seq ? null : cur))
          })
          return
        }

        cancelAll()
        setNavIntent((cur) => (cur?.seq === intent.seq ? null : cur))
      })
      return true
    }

    window.addEventListener('wheel', onUserScroll, { passive: true })
    window.addEventListener('touchmove', onUserScroll, { passive: true })
    window.addEventListener('keydown', onUserKey, { passive: true })

    if (!tryResolve()) {
      observer = new MutationObserver(() => {
        tryResolve()
      })
      observer.observe(document.body, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ['aria-expanded'],
      })
      timeoutId = window.setTimeout(() => {
        cancelAll()
        setNavIntent((cur) => (cur?.seq === intent.seq ? null : cur))
      }, 4500)
    }

    return cancelAll
  }, [navIntent, route.kind])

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
        const targetHash = hash.startsWith('#') ? hash : `#${hash}`
        scheduleNavIntent(targetHash, {
          behavior: reducedMotion ? 'auto' : 'smooth',
          focusTarget: false,
        })
      }

      window.history.pushState(nextState, '', url)
      routeRef.current = nextState
      setRoute(nextState)
    },
    [reducedMotion, scheduleNavIntent],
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
      setNavIntent(null)
    } else {
      scheduleNavIntent('#work', { behavior: 'auto', focusTarget: false })
    }

    const nextState: RouteState = { kind: 'home' }
    window.history.pushState(nextState, '', '/#work')
    routeRef.current = nextState
    setRoute(nextState)
  }, [scheduleNavIntent])

  const handleNavigateHome = useCallback(
    (sectionHash?: string) => {
      const targetHash = sectionHash || '#top'
      const targetId = safeResolveHashId(targetHash)
      const current = routeRef.current

      // Explicit destination always wins over stale case-study return scroll
      returnScrollRef.current = null
      returnFocusSlugRef.current = null
      returnFocusLinkRef.current = null

      if (current.kind !== 'home') {
        markHeroIntroPlayed()
        setPlayIntro(false)

        const nextState: RouteState = { kind: 'home' }
        window.history.pushState(
          nextState,
          '',
          targetHash === '#top' || !targetId ? '/' : `/#${targetId}`,
        )
        routeRef.current = nextState
        setRoute(nextState)
        if (targetId && targetId !== 'top') {
          scheduleNavIntent(`#${targetId}`, {
            behavior: 'auto',
            focusTarget: targetId === 'other-certificates',
          })
        } else {
          setNavIntent(null)
          window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior })
        }
        return
      }

      const behavior: ScrollBehavior = reducedMotion ? 'auto' : 'smooth'
      if (targetHash === '#top' || !targetId) {
        setNavIntent(null)
        window.history.replaceState({ kind: 'home' }, '', '/')
        window.scrollTo({ top: 0, behavior: reducedMotion ? ('instant' as ScrollBehavior) : behavior })
      } else {
        window.history.replaceState({ kind: 'home' }, '', `/#${targetId}`)
        scheduleNavIntent(`#${targetId}`, {
          behavior:
            targetId === 'credentials' ||
            targetId === 'other-certificates' ||
            targetId === 'about' ||
            targetId === 'education' ||
            targetId === 'contact'
              ? 'auto'
              : behavior,
          focusTarget: targetId === 'other-certificates',
        })
      }
    },
    [reducedMotion, scheduleNavIntent],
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

            <DeferredSection
              forceMount={forcedSections.labPreview}
              minHeightClass="min-h-[420px]"
              placeholderLabel="Engineering Lab preview section"
              placeholderAnchorIds={['engineering-lab']}
            >
              <Suspense fallback={<div className="min-h-[420px]" aria-hidden="true" />}>
                <LazyLabPreview
                  onOpenLab={(view, action) => handleOpenLab(view ?? 'home', action)}
                  reducedMotion={reducedMotion}
                />
              </Suspense>
            </DeferredSection>

            <DeferredSection
              forceMount={forcedSections.constellation}
              minHeightClass="min-h-[640px]"
              placeholderLabel="Technology constellation section"
              placeholderAnchorIds={['constellation']}
            >
              <Suspense fallback={<div className="min-h-[640px]" aria-hidden="true" />}>
                <LazyTechConstellation
                  onOpenCaseStudy={handleOpenCaseStudy}
                  onNavigateSection={(hash) => handleNavigateHome(hash)}
                  reducedMotion={reducedMotion}
                />
              </Suspense>
            </DeferredSection>

            <DeferredSection
              forceMount={forcedSections.about}
              minHeightClass="min-h-[960px]"
              placeholderLabel="About, education, and credentials section"
              placeholderAnchorIds={[
                'about',
                'education',
                'extracurricular-activities',
                'credentials',
                'other-certificates',
              ]}
            >
              <Suspense fallback={<div className="min-h-[960px]" aria-hidden="true" />}>
                <LazyAboutSection
                  onOpenProject={handleOpenCaseStudy}
                  reducedMotion={reducedMotion}
                  otherCertsExpandRequest={otherCertsExpandRequest}
                />
              </Suspense>
            </DeferredSection>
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
