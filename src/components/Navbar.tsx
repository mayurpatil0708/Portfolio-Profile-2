import { useEffect, useRef, useState } from 'react'
import { motion } from 'framer-motion'
import { Command, Menu, Monitor, Moon, Sun, X } from 'lucide-react'
import { Monogram } from './Monogram'
import { ResumeLink } from './ResumeLink'
import { PROFILE } from '../data/profile'
import type { NavbarProps, ThemePreference } from '../types/portfolio'

const NAV_ITEMS = [
  { label: 'Projects', href: '#work' },
  { label: 'Lab', href: '/lab' },
  { label: 'About', href: '#about' },
  { label: 'Education', href: '#education' },
  { label: 'Contact', href: '#contact' },
] as const

const THEME_OPTIONS: Array<{
  value: ThemePreference
  label: string
  Icon: typeof Moon
}> = [
  { value: 'dark', label: 'Dark', Icon: Moon },
  { value: 'light', label: 'Light', Icon: Sun },
  { value: 'system', label: 'System', Icon: Monitor },
]

export function Navbar({
  onNavigateHome,
  onOpenLab,
  activeRouteKind,
  themePreference,
  resolvedTheme,
  onSetTheme,
  onCycleTheme,
  onOpenCommandPalette,
}: NavbarProps) {
  const [menuOpen, setMenuOpen] = useState(false)
  const [isScrolled, setIsScrolled] = useState(false)
  const [scrollProgress, setScrollProgress] = useState(0)
  const [activeSection, setActiveSection] = useState<string>('')

  const menuButtonRef = useRef<HTMLButtonElement>(null)
  const mobileOverlayRef = useRef<HTMLDivElement>(null)
  const firstMobileLinkRef = useRef<HTMLAnchorElement>(null)

  useEffect(() => {
    const ids = ['work', 'about', 'education', 'contact']
    const updateActive = () => {
      if (activeRouteKind === 'lab' || window.location.pathname.startsWith('/lab')) {
        setActiveSection('/lab')
        return
      }
      if (activeRouteKind === 'case-study' || window.location.pathname.startsWith('/work/')) {
        setActiveSection('#work')
        return
      }
      const scrollY = window.scrollY || 0
      if (scrollY < 260) {
        setActiveSection('')
        return
      }
      const doc = document.documentElement
      if (window.innerHeight + scrollY >= doc.scrollHeight - 40) {
        setActiveSection('#contact')
        return
      }
      const probeY = scrollY + 180
      let current = ''
      for (const id of ids) {
        const el = document.getElementById(id)
        if (!el) continue
        const top = el.getBoundingClientRect().top + scrollY
        if (probeY >= top) current = `#${id}`
      }
      setActiveSection(current)
    }

    updateActive()
    window.addEventListener('scroll', updateActive, { passive: true })
    window.addEventListener('resize', updateActive, { passive: true })
    window.addEventListener('popstate', updateActive)
    return () => {
      window.removeEventListener('scroll', updateActive)
      window.removeEventListener('resize', updateActive)
      window.removeEventListener('popstate', updateActive)
    }
  }, [activeRouteKind])

  useEffect(() => {
    const updateScroll = () => {
      const y = window.scrollY || window.pageYOffset || 0
      setIsScrolled(y > 24)
      const doc = document.documentElement
      const maxScroll = Math.max(doc.scrollHeight - window.innerHeight, 0)
      setScrollProgress(maxScroll > 0 ? Math.min(1, Math.max(0, y / maxScroll)) : 0)
    }

    updateScroll()
    window.addEventListener('scroll', updateScroll, { passive: true })
    window.addEventListener('resize', updateScroll, { passive: true })
    return () => {
      window.removeEventListener('scroll', updateScroll)
      window.removeEventListener('resize', updateScroll)
    }
  }, [])

  useEffect(() => {
    if (!menuOpen) return

    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    const getFocusable = () => {
      const container = mobileOverlayRef.current
      if (!container) return [] as HTMLElement[]
      return Array.from(
        container.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ),
      ).filter((el) => el.getClientRects().length > 0)
    }

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        setMenuOpen(false)
        window.requestAnimationFrame(() => {
          menuButtonRef.current?.focus()
        })
        return
      }

      if (e.key === 'Tab') {
        const focusables = getFocusable()
        if (focusables.length === 0) {
          e.preventDefault()
          return
        }
        const first = focusables[0]
        const last = focusables[focusables.length - 1]
        if (e.shiftKey) {
          if (document.activeElement === first || !mobileOverlayRef.current?.contains(document.activeElement)) {
            e.preventDefault()
            last.focus()
          }
        } else if (document.activeElement === last || !mobileOverlayRef.current?.contains(document.activeElement)) {
          e.preventDefault()
          first.focus()
        }
      }
    }

    const onMouseDown = (e: MouseEvent) => {
      const container = mobileOverlayRef.current
      if (!container) return
      if (!container.contains(e.target as Node)) {
        setMenuOpen(false)
        window.requestAnimationFrame(() => {
          menuButtonRef.current?.focus()
        })
      }
    }

    const onResize = () => {
      if (window.innerWidth >= 1024) {
        setMenuOpen(false)
        document.body.style.overflow = previousOverflow
      }
    }

    document.addEventListener('keydown', onKeyDown)
    document.addEventListener('mousedown', onMouseDown)
    window.addEventListener('resize', onResize, { passive: true })
    const frameId = window.requestAnimationFrame(() => {
      firstMobileLinkRef.current?.focus()
    })

    return () => {
      window.cancelAnimationFrame(frameId)
      document.removeEventListener('keydown', onKeyDown)
      document.removeEventListener('mousedown', onMouseDown)
      window.removeEventListener('resize', onResize)
      document.body.style.overflow = previousOverflow
    }
  }, [menuOpen])

  const closeMenuAndRestoreFocus = () => {
    setMenuOpen(false)
    window.requestAnimationFrame(() => {
      menuButtonRef.current?.focus()
    })
  }

  const handleLinkClick = (e: React.MouseEvent<HTMLAnchorElement>, href: string) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return
    e.preventDefault()
    setMenuOpen(false)
    if (href === '/lab' && onOpenLab) {
      onOpenLab('home')
      return
    }
    onNavigateHome(href)
  }

  const nextThemeLabel =
    themePreference === 'system'
      ? 'Dark'
      : themePreference === 'dark'
        ? 'Light'
        : 'System'

  return (
    <>
      <header
        data-scrolled={isScrolled ? 'true' : 'false'}
        data-resolved-theme={resolvedTheme}
        className={`sticky top-0 z-50 transition-all duration-200 ${
          isScrolled ? 'px-2 pt-2 sm:px-4 sm:pt-2.5' : ''
        }`}
      >
        <div
          className={`relative mx-auto w-full transition-all duration-200 ${
            isScrolled
              ? 'max-w-[1440px] rounded-lg border border-[var(--border-hairline)] bg-[color-mix(in_srgb,var(--bg-surface)_88%,transparent)] shadow-lg backdrop-blur-md'
              : 'border-b border-[var(--border-hairline)] bg-[color-mix(in_srgb,var(--bg-primary)_92%,transparent)] backdrop-blur-md'
          }`}
        >
          <div
            className={`atlas-container flex items-center justify-between gap-3 transition-[height] duration-200 ${
              isScrolled ? 'h-[54px] md:h-[56px]' : 'h-[58px] md:h-[60px]'
            }`}
          >
            {/* Brand Home Link */}
            <a
              href="/"
              aria-current={activeRouteKind === 'home' && activeSection === '' ? 'location' : undefined}
              onClick={(e) => handleLinkClick(e, '#top')}
              className="group inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-2.5 text-[var(--text-primary)] transition-colors duration-150 hover:text-[var(--accent-signal-ink)] min-[380px]:justify-start"
              aria-label="Mayur Patil, return to top"
            >
              <Monogram className="h-7 w-7 shrink-0" />
              <span className="hidden font-sans text-[15px] font-medium tracking-[-0.01em] whitespace-nowrap min-[380px]:inline">
                {PROFILE.name}
              </span>
            </a>

            {/* Desktop Navigation */}
            <nav className="hidden items-center gap-0.5 lg:flex" aria-label="Primary navigation">
              {NAV_ITEMS.map((item) => {
                const isActive = activeSection === item.href
                return (
                  <a
                    key={item.href}
                    href={item.href.startsWith('/') ? item.href : `/${item.href}`}
                    aria-current={isActive ? 'location' : undefined}
                    onClick={(e) => handleLinkClick(e, item.href)}
                    className={`relative inline-flex min-h-[44px] items-center px-3 font-sans text-[14px] transition-colors duration-150 whitespace-nowrap ${
                      isActive
                        ? 'font-medium text-[var(--text-primary)]'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {item.href === '/lab' ? 'Engineering Lab' : item.label}
                    {isActive && (
                      <motion.span
                        layoutId="nav-active-indicator"
                        transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                        aria-hidden="true"
                        className="absolute inset-x-3 bottom-2 h-[2px] bg-[var(--accent-signal)]"
                      />
                    )}
                  </a>
                )
              })}
            </nav>

            {/* Desktop Controls: Conditional Résumé + 3-Way Theme Switcher + Command Palette */}
            <div className="hidden items-center gap-2 lg:flex">
              <ResumeLink variant="nav" />

              <div
                role="group"
                aria-label={`Color theme (${themePreference} selected, currently ${resolvedTheme})`}
                className="inline-flex items-center rounded-md border border-[var(--border-hairline)] bg-[var(--bg-elevated)] p-0.5"
              >
                {THEME_OPTIONS.map(({ value, label, Icon }) => {
                  const active = themePreference === value
                  return (
                    <button
                      key={value}
                      type="button"
                      onClick={() => onSetTheme(value)}
                      aria-pressed={active}
                      aria-label={`Switch theme to ${label}${value === 'system' ? ` (${resolvedTheme})` : ''}`}
                      className={`inline-flex min-h-[44px] items-center gap-1.5 rounded px-2.5 font-sans text-[12.5px] font-medium transition-colors duration-150 ${
                        active
                          ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-sm ring-1 ring-[var(--border-hairline)]'
                          : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>{label}</span>
                    </button>
                  )
                })}
              </div>

              <button
                type="button"
                data-command-palette-trigger="true"
                onClick={onOpenCommandPalette}
                aria-label="Open command palette (Ctrl+K or Cmd+K)"
                className="inline-flex min-h-[44px] items-center gap-2 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-3 font-sans text-[13px] text-[var(--text-secondary)] transition-colors duration-150 hover:border-[var(--accent-signal)] hover:text-[var(--text-primary)]"
              >
                <Command className="h-3.5 w-3.5 shrink-0 text-[var(--accent-signal-ink)]" aria-hidden="true" />
                <span className="hidden xl:inline">Search</span>
                <kbd className="whitespace-nowrap rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-1.5 py-0.5 font-mono text-[11px] text-[var(--text-secondary)]">
                  <span className="xl:hidden">⌘K</span>
                  <span className="hidden xl:inline">⌘K / Ctrl+K</span>
                </kbd>
              </button>
            </div>

            {/* Compact / Tablet / Mobile Controls */}
            <div className="flex shrink-0 items-center gap-1.5 lg:hidden">
              <button
                type="button"
                onClick={onCycleTheme}
                aria-label={`Theme: ${themePreference} (${resolvedTheme}). Click to switch to ${nextThemeLabel}`}
                title={`Theme: ${themePreference} (${resolvedTheme})`}
                className="inline-flex h-11 min-w-[44px] items-center justify-center gap-1.5 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-2 font-sans text-[12.5px] text-[var(--text-primary)] transition-colors duration-150 hover:border-[var(--accent-signal)] sm:px-2.5"
              >
                {themePreference === 'dark' ? (
                  <Moon className="h-4 w-4 shrink-0" aria-hidden="true" />
                ) : themePreference === 'light' ? (
                  <Sun className="h-4 w-4 shrink-0" aria-hidden="true" />
                ) : (
                  <Monitor className="h-4 w-4 shrink-0" aria-hidden="true" />
                )}
                <span className="hidden sm:inline capitalize">{themePreference}</span>
              </button>

              <button
                type="button"
                data-command-palette-trigger="true"
                onClick={onOpenCommandPalette}
                aria-label="Open command palette (Ctrl+K or Cmd+K)"
                className="inline-flex h-11 min-w-[44px] items-center justify-center gap-1.5 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-2 font-mono text-[12px] text-[var(--text-primary)] transition-colors duration-150 hover:border-[var(--accent-signal)] sm:px-2.5"
              >
                <Command className="h-4 w-4 text-[var(--accent-signal-ink)]" aria-hidden="true" />
                <span className="hidden sm:inline">Ctrl+K</span>
              </button>

              <button
                ref={menuButtonRef}
                type="button"
                className="inline-flex h-11 min-w-[44px] items-center justify-center gap-1.5 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 font-sans text-[13.5px] font-medium text-[var(--text-primary)] transition-colors duration-150 hover:border-[var(--accent-signal)] hover:text-[var(--accent-signal-ink)] sm:gap-2 sm:px-3 sm:text-[14px]"
                aria-expanded={menuOpen}
                aria-controls="mobile-atlas-nav"
                aria-label={menuOpen ? 'Close navigation menu' : 'Open navigation menu'}
                onClick={() => setMenuOpen((prev) => !prev)}
              >
                <span>{menuOpen ? 'Close' : 'Menu'}</span>
                {menuOpen ? (
                  <X className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Menu className="h-4 w-4" aria-hidden="true" />
                )}
              </button>
            </div>
          </div>

          {/* Continuous 2px Scroll Progress Bar */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 h-[2px] overflow-hidden rounded-b-lg"
          >
            <div
              className="h-full w-full origin-left bg-[var(--accent-signal)] transition-transform duration-75"
              style={{ transform: `scaleX(${scrollProgress})` }}
            />
          </div>
        </div>
      </header>

      {/* Full-Screen Accessible Mobile Overlay Menu */}
      {menuOpen && (
        <div
          className="fixed inset-0 z-[70] flex justify-end bg-black/55 backdrop-blur-sm lg:hidden"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) {
              closeMenuAndRestoreFocus()
            }
          }}
        >
          <div
            ref={mobileOverlayRef}
            id="mobile-atlas-nav"
            role="dialog"
            aria-modal="true"
            aria-label="Mobile navigation menu"
            className="flex h-full w-full max-w-md flex-col overflow-y-auto border-l border-[var(--border-hairline)] bg-[var(--bg-primary)] text-[var(--text-primary)] shadow-2xl"
          >
            <div className="atlas-container flex h-[60px] shrink-0 items-center justify-between border-b border-[var(--border-hairline)]">
              <span className="inline-flex items-center gap-2.5 font-sans text-[15px] font-medium">
                <Monogram className="h-7 w-7 shrink-0" />
                {PROFILE.name}
              </span>
              <button
                type="button"
                onClick={closeMenuAndRestoreFocus}
                aria-label="Close navigation menu"
                className="inline-flex h-11 min-w-[44px] items-center justify-center gap-2 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 font-sans text-[14px] font-medium text-[var(--text-primary)] hover:border-[var(--accent-signal)] hover:text-[var(--accent-signal-ink)]"
              >
                <span>Close</span>
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="atlas-container flex flex-1 flex-col justify-between py-6">
              <nav aria-label="Mobile navigation links" className="flex flex-col">
                {NAV_ITEMS.map((item, idx) => {
                  const isActive = activeSection === item.href
                  return (
                    <a
                      key={item.href}
                      ref={idx === 0 ? firstMobileLinkRef : undefined}
                      href={item.href.startsWith('/') ? item.href : `/${item.href}`}
                      aria-current={isActive ? 'location' : undefined}
                      onClick={(e) => handleLinkClick(e, item.href)}
                      className={`flex min-h-[52px] items-center justify-between border-b border-[var(--border-hairline)] font-display text-[22px] font-semibold tracking-[-0.02em] transition-colors duration-150 hover:text-[var(--accent-signal-ink)] ${
                        isActive ? 'text-[var(--accent-signal-ink)]' : 'text-[var(--text-primary)]'
                      }`}
                    >
                      <span>{item.href === '/lab' ? 'Engineering Lab' : item.label}</span>
                      <span className="font-mono text-[14px] text-[var(--text-secondary)]" aria-hidden="true">
                        →
                      </span>
                    </a>
                  )
                })}
              </nav>

              <div className="mt-8 space-y-5 border-t border-[var(--border-hairline)] pt-6">
                <div>
                  <p className="mb-2.5 font-mono text-[11px] uppercase tracking-[0.08em] text-[var(--text-secondary)]">
                    Color Theme ({resolvedTheme})
                  </p>
                  <div
                    role="group"
                    aria-label="Mobile color theme selector"
                    className="grid grid-cols-3 gap-2"
                  >
                    {THEME_OPTIONS.map(({ value, label, Icon }) => {
                      const active = themePreference === value
                      return (
                        <button
                          key={value}
                          type="button"
                          onClick={() => onSetTheme(value)}
                          aria-pressed={active}
                          aria-label={`Switch theme to ${label}`}
                          className={`inline-flex min-h-[44px] items-center justify-center gap-2 rounded-md border px-3 font-sans text-[13.5px] font-medium transition-colors duration-150 ${
                            active
                              ? 'border-[var(--accent-signal)] bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                              : 'border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                          }`}
                        >
                          <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                          <span>{label}</span>
                        </button>
                      )
                    })}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false)
                    onOpenCommandPalette()
                  }}
                  className="flex min-h-[48px] w-full items-center justify-between rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 font-sans text-[14.5px] font-medium text-[var(--text-primary)] transition-colors duration-150 hover:border-[var(--accent-signal)]"
                >
                  <span className="inline-flex items-center gap-2.5">
                    <Command className="h-4 w-4 text-[var(--accent-signal-ink)]" aria-hidden="true" />
                    Open Command Palette
                  </span>
                  <kbd className="rounded border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-2 py-0.5 font-mono text-[11px] text-[var(--text-secondary)]">
                    Ctrl+K / ⌘K
                  </kbd>
                </button>

                <ResumeLink
                  variant="nav"
                  className="w-full justify-center min-h-[48px]"
                  onClick={() => setMenuOpen(false)}
                />
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
