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

function isLabPathname(pathname: string): boolean {
  const clean = pathname.replace(/\/+$/, '') || '/'
  return clean === '/lab' || clean.startsWith('/lab/')
}

function resolveThemeColor(resolved: ResolvedTheme, isLabRoute: boolean): string {
  if (isLabRoute) {
    return resolved === 'dark' ? '#080D16' : '#F3F6FA'
  }
  return resolved === 'dark' ? '#090A0B' : '#F0EFEA'
}

function applyDocumentTheme(
  preference: ThemePreference,
  resolved: ResolvedTheme,
  isLabRoute: boolean,
) {
  if (typeof document === 'undefined') return
  const root = document.documentElement
  root.dataset.theme = resolved
  root.dataset.themePreference = preference
  root.style.colorScheme = resolved
  const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')
  if (meta) {
    meta.setAttribute('content', resolveThemeColor(resolved, isLabRoute))
  }
}

export function useTheme(): UseThemeReturn {
  const [preference, setPreference] = useState<ThemePreference>(() => readStoredPreference())
  const [systemDark, setSystemDark] = useState<boolean>(() => readSystemDark())
  const [routeVersion, setRouteVersion] = useState(0)

  const resolvedTheme: ResolvedTheme =
    preference === 'system' ? (systemDark ? 'dark' : 'light') : preference

  const isLabRoute =
    typeof window !== 'undefined' ? isLabPathname(window.location.pathname) : false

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
    if (typeof window === 'undefined') return
    const onStorage = (event: StorageEvent) => {
      if (event.key !== STORAGE_KEY && event.key !== null) return
      setPreference(readStoredPreference())
    }
    const onRouteChange = () => {
      setRouteVersion((prev) => prev + 1)
    }
    window.addEventListener('storage', onStorage)
    window.addEventListener('popstate', onRouteChange)
    window.addEventListener('hashchange', onRouteChange)
    window.addEventListener('portfolio-navigate-lab', onRouteChange)
    return () => {
      window.removeEventListener('storage', onStorage)
      window.removeEventListener('popstate', onRouteChange)
      window.removeEventListener('hashchange', onRouteChange)
      window.removeEventListener('portfolio-navigate-lab', onRouteChange)
    }
  }, [])

  useEffect(() => {
    applyDocumentTheme(preference, resolvedTheme, isLabRoute)
  }, [preference, resolvedTheme, isLabRoute, routeVersion])

  const setTheme = useCallback((pref: ThemePreference) => {
    const normalized: ThemePreference =
      pref === 'dark' || pref === 'light' || pref === 'system' ? pref : 'system'
    setPreference(normalized)
    try {
      window.localStorage.setItem(STORAGE_KEY, normalized)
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
