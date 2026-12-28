import { useCallback, useEffect, useState } from 'react'
import type { ResolvedTheme, ThemePreference, UseThemeReturn } from '../types/portfolio'

const STORAGE_KEY = 'portfolio-theme'

function readStoredPreference(): ThemePreference {
  if (typeof window === 'undefined') return 'system'
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (raw === 'dark' || raw === 'light' || raw === 'system') return raw
  } catch {
    // Ignore storage access restrictions
  }
  return 'system'
}

function readSystemDark(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return true
  }
  return window.matchMedia('(prefers-color-scheme: dark)').matches
}

function applyDocumentTheme(preference: ThemePreference, resolved: ResolvedTheme) {
  if (typeof document === 'undefined') return
  const root = document.documentElement
  root.dataset.theme = resolved
  root.dataset.themePreference = preference
  root.style.colorScheme = resolved
  const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')
  if (meta) {
    meta.setAttribute('content', resolved === 'dark' ? '#090A0B' : '#F0EFEA')
  }
}

export function useTheme(): UseThemeReturn {
  const [preference, setPreference] = useState<ThemePreference>(() => readStoredPreference())
  const [systemDark, setSystemDark] = useState<boolean>(() => readSystemDark())

  const resolvedTheme: ResolvedTheme =
    preference === 'system' ? (systemDark ? 'dark' : 'light') : preference

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return
    const mq = window.matchMedia('(prefers-color-scheme: dark)')
    setSystemDark(mq.matches)

    const onChange = (event: MediaQueryListEvent) => {
      setSystemDark(event.matches)
    }

    if (typeof mq.addEventListener === 'function') {
      mq.addEventListener('change', onChange)
      return () => mq.removeEventListener('change', onChange)
    }

    mq.addListener(onChange)
    return () => mq.removeListener(onChange)
  }, [])

  useEffect(() => {
    applyDocumentTheme(preference, resolvedTheme)
  }, [preference, resolvedTheme])

  const setTheme = useCallback((pref: ThemePreference) => {
    setPreference(pref)
    try {
      window.localStorage.setItem(STORAGE_KEY, pref)
    } catch {
      // Ignore storage write failure
    }
  }, [])

  const cycleTheme = useCallback(() => {
    setPreference((prev) => {
      const next: ThemePreference =
        prev === 'system' ? 'dark' : prev === 'dark' ? 'light' : 'system'
      try {
        window.localStorage.setItem(STORAGE_KEY, next)
      } catch {
        // Ignore storage write failure
      }
      return next
    })
  }, [])

  return {
    preference,
    resolvedTheme,
    setTheme,
    cycleTheme,
  }
}
