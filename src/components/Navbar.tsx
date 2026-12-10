import { useEffect, useRef, useState } from 'react'
import { Menu, X } from 'lucide-react'
import { Monogram } from './Monogram'
import { PROFILE } from '../data/profile'

interface NavbarProps {
  onNavigateHome: (sectionHash?: string) => void
}

const NAV_ITEMS = [
  { label: 'Projects', href: '#work' },
  { label: 'About', href: '#about' },
  { label: 'Education', href: '#education' },
  { label: 'Contact', href: '#contact' },
]

export function Navbar({ onNavigateHome }: NavbarProps) {
  const [menuOpen, setMenuOpen] = useState(false)
  const menuButtonRef = useRef<HTMLButtonElement>(null)
  const firstMobileLinkRef = useRef<HTMLAnchorElement>(null)

  useEffect(() => {
    if (!menuOpen) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMenuOpen(false)
        menuButtonRef.current?.focus()
      }
    }
    document.addEventListener('keydown', onKeyDown)
    const id = window.requestAnimationFrame(() => {
      firstMobileLinkRef.current?.focus()
    })
    return () => {
      window.cancelAnimationFrame(id)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [menuOpen])

  const handleLinkClick = (e: React.MouseEvent<HTMLAnchorElement>, href: string) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return
    e.preventDefault()
    setMenuOpen(false)
    onNavigateHome(href)
  }

  return (
    <header className="sticky top-0 z-50 border-b border-[var(--graphite-edge)] bg-[rgba(16,17,16,0.94)] backdrop-blur-md">
      <div className="atlas-container flex h-[56px] items-center justify-between gap-4 md:h-[60px]">
        <a
          href="/"
          onClick={(e) => handleLinkClick(e, '#top')}
          className="group inline-flex min-h-[44px] items-center gap-2.5 text-[var(--warm-white)] transition-colors duration-150 hover:text-[var(--vermilion)]"
          aria-label="Mayur Patil, return to top"
        >
          <Monogram className="h-7 w-7 shrink-0" />
          <span className="font-sans text-[15px] font-medium tracking-[-0.01em]">
            {PROFILE.name}
          </span>
        </a>

        {/* Desktop navigation — quiet sentence case */}
        <nav className="hidden items-center gap-1 md:flex" aria-label="Primary navigation">
          {NAV_ITEMS.map((item) => (
            <a
              key={item.href}
              href={`/${item.href}`}
              onClick={(e) => handleLinkClick(e, item.href)}
              className={`inline-flex min-h-[44px] items-center px-3.5 font-sans text-[14px] transition-colors duration-150 ${
                item.href === '#contact'
                  ? 'ml-2 text-[var(--warm-white)] underline decoration-[var(--graphite-edge)] underline-offset-4 hover:text-[var(--vermilion)] hover:decoration-[var(--vermilion)]'
                  : 'text-[var(--ash-muted)] hover:text-[var(--warm-white)]'
              }`}
            >
              {item.label}
            </a>
          ))}
        </nav>

        {/* Mobile single navigation affordance */}
        <button
          ref={menuButtonRef}
          type="button"
          className="inline-flex h-11 min-w-[44px] items-center justify-center gap-2 px-2 font-sans text-[14px] text-[var(--warm-white)] transition-colors duration-150 hover:text-[var(--vermilion)] md:hidden"
          aria-expanded={menuOpen}
          aria-controls="mobile-atlas-nav"
          aria-label={menuOpen ? 'Close navigation menu' : 'Open navigation menu'}
          onClick={() => setMenuOpen((prev) => !prev)}
        >
          <span>{menuOpen ? 'Close' : 'Menu'}</span>
          {menuOpen ? <X className="h-4 w-4" aria-hidden="true" /> : <Menu className="h-4 w-4" aria-hidden="true" />}
        </button>
      </div>

      {menuOpen && (
        <nav
          id="mobile-atlas-nav"
          aria-label="Mobile navigation"
          className="border-t border-[var(--graphite-edge)] bg-[var(--ink-black)] md:hidden"
        >
          <div className="atlas-container flex flex-col py-2">
            {NAV_ITEMS.map((item, idx) => (
              <a
                key={item.href}
                ref={idx === 0 ? firstMobileLinkRef : undefined}
                href={`/${item.href}`}
                onClick={(e) => handleLinkClick(e, item.href)}
                className="flex min-h-[48px] items-center justify-between border-b border-[var(--graphite-edge)] font-sans text-[15px] text-[var(--warm-white)] transition-colors duration-150 hover:text-[var(--vermilion)] last:border-b-0"
              >
                <span>{item.label}</span>
                <span className="text-[var(--ash-muted)]" aria-hidden="true">→</span>
              </a>
            ))}
          </div>
        </nav>
      )}
    </header>
  )
}
