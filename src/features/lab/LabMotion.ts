import type { Transition } from 'framer-motion'

export const LAB_EASE = {
  precision: [0.22, 1, 0.36, 1] as const,
  crisp: [0.2, 0, 0, 1] as const,
  exit: [0.4, 0, 1, 1] as const,
} as const

export const LAB_SPRING = {
  tab: { type: 'spring' as const, stiffness: 440, damping: 34, mass: 0.75 },
  pod: { type: 'spring' as const, stiffness: 320, damping: 26, mass: 0.9 },
  panel: { type: 'spring' as const, stiffness: 360, damping: 32, mass: 0.85 },
} as const

export const LAB_DURATION = {
  feedback: 0.14,
  hover: 0.18,
  panel: 0.28,
  podPlacement: 0.45,
  clusterAssembly: 0.75,
  route: 0.42,
} as const

export function getLabTransition(
  duration: number,
  reducedMotion: boolean,
  ease: readonly [number, number, number, number] = LAB_EASE.precision,
): Transition {
  if (reducedMotion) return { duration: 0 }
  return { duration, ease }
}

export function getLabSpring(
  spring: Transition,
  reducedMotion: boolean,
): Transition {
  if (reducedMotion) return { duration: 0 }
  return spring
}
