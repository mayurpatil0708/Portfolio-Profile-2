import { useCallback, useEffect, useState } from 'react'

const INTRO_SESSION_KEY = 'atlas_hero_intro_played'
const MOTION_MODE_KEY = 'portfolio-motion'
const MOTION_EVENT = 'portfolio-motion-change'

export type MotionMode = 'system' | 'full' | 'reduced'

export function readMotionMode(): MotionMode {
  if (typeof window === 'undefined') return 'system'
  try {
    const raw = window.localStorage.getItem(MOTION_MODE_KEY)
    if (raw === 'system' || raw === 'full' || raw === 'reduced') return raw
  } catch {
    // Ignore storage access errors
  }
  return 'system'
}

export function writeMotionMode(mode: MotionMode): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(MOTION_MODE_KEY, mode)
    window.dispatchEvent(new CustomEvent<MotionMode>(MOTION_EVENT, { detail: mode }))
  } catch {
    // Ignore storage access errors
  }
}

export function useMotionMode(): {
  motionMode: MotionMode
  setMotionMode: (mode: MotionMode) => void
  reducedMotion: boolean
} {
  const [motionMode, setMotionModeState] = useState<MotionMode>(() => readMotionMode())
  const [osReduced, setOsReduced] = useState<boolean>(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches
  })

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)')
    setOsReduced(mq.matches)
    const onChange = () => setOsReduced(mq.matches)
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])

  useEffect(() => {
    const onCustom = (ev: Event) => {
      const next = (ev as CustomEvent<MotionMode>).detail
      if (next === 'system' || next === 'full' || next === 'reduced') {
        setMotionModeState(next)
      }
    }
    const onStorage = (ev: StorageEvent) => {
      if (ev.key === MOTION_MODE_KEY || ev.key === null) {
        setMotionModeState(readMotionMode())
      }
    }
    window.addEventListener(MOTION_EVENT, onCustom)
    window.addEventListener('storage', onStorage)
    return () => {
      window.removeEventListener(MOTION_EVENT, onCustom)
      window.removeEventListener('storage', onStorage)
    }
  }, [])

  const setMotionMode = useCallback((mode: MotionMode) => {
    setMotionModeState(mode)
    writeMotionMode(mode)
  }, [])

  const reducedMotion = motionMode === 'reduced' ? true : motionMode === 'full' ? false : osReduced
  return { motionMode, setMotionMode, reducedMotion }
}

export function usePrefersReducedMotion(): boolean {
  return useMotionMode().reducedMotion
}

export function hasPlayedHeroIntro(): boolean {
  if (typeof window === 'undefined') return false
  try {
    return window.sessionStorage.getItem(INTRO_SESSION_KEY) === '1'
  } catch {
    return false
  }
}

export function markHeroIntroPlayed(): void {
  if (typeof window === 'undefined') return
  try {
    window.sessionStorage.setItem(INTRO_SESSION_KEY, '1')
  } catch {
    // Ignore storage errors in private browsing contexts
  }
}
