import { useEffect, type MouseEvent, type PointerEvent } from 'react'
import { ArrowDown, ArrowRight, ArrowUpRight, FlaskConical, Github } from 'lucide-react'
import { motion, useMotionValue, useSpring } from 'framer-motion'
import { PORTRAIT_CONFIG, PROFILE } from '../data/profile'
import { useMediaQuery } from '../hooks/useMediaQuery'
import { CoverSignalPreview } from './CoverSignalPreview'
import type { HeroCoverProps } from '../types/portfolio'
import portrait480Webp from '../assets/portrait/mayur-patil-480.webp'
import portrait682Webp from '../assets/portrait/mayur-patil-682.webp'
import portrait480Jpg from '../assets/portrait/mayur-patil-480.jpg'
import portrait682Jpg from '../assets/portrait/mayur-patil-682.jpg'

// Optional drop-in override: place src/portrait.webp (or .jpg / .jpeg / .png)
const overridePortrait = Object.values(
  import.meta.glob<string>('../portrait.{webp,jpg,jpeg,png}', {
    eager: true,
    query: '?url',
    import: 'default',
  }),
)[0]

const PORTRAIT_SIZES =
  '(max-width: 639px) 132px, (max-width: 767px) 136px, (max-width: 1023px) 186px, (max-width: 1279px) 224px, 240px'

const FRAME_SPRING = { stiffness: 260, damping: 24, mass: 0.6 } as const

export function HeroCover({
  playIntro,
  onIntroComplete,
  reducedMotion,
  onNavigateSection,
  onOpenCaseStudy,
}: HeroCoverProps) {
  const isDesktop = useMediaQuery('(min-width: 768px)')
  const supportsFinePointer = useMediaQuery('(pointer: fine) and (min-width: 1024px)')
  const focalPoint = isDesktop
    ? PORTRAIT_CONFIG.desktopFocalPoint
    : PORTRAIT_CONFIG.mobileFocalPoint

  const shouldAnimate = playIntro && !reducedMotion
  const allowFrameTilt = supportsFinePointer && !reducedMotion

  const rawX = useMotionValue(0)
  const rawY = useMotionValue(0)
  const rawRotate = useMotionValue(0)
  const frameX = useSpring(rawX, FRAME_SPRING)
  const frameY = useSpring(rawY, FRAME_SPRING)
  const frameRotate = useSpring(rawRotate, FRAME_SPRING)

  // Ensure intro completion fires cleanly within the tightened 0–800ms sequence
  useEffect(() => {
    if (!shouldAnimate) return
    const timer = window.setTimeout(() => {
      onIntroComplete()
    }, 800)
    return () => window.clearTimeout(timer)
  }, [shouldAnimate, onIntroComplete])

  const handleAnchorClick = (e: MouseEvent<HTMLAnchorElement>, hash: string) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return
    e.preventDefault()
    onNavigateSection(hash)
  }

  const handleOpenLabClick = (e: MouseEvent<HTMLAnchorElement>) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return
    const ev = new CustomEvent('portfolio-navigate-lab', {
      detail: 'home',
      cancelable: true,
    })
    const handled = !window.dispatchEvent(ev)
    if (handled) {
      e.preventDefault()
    } else {
      // Fallback: jump smoothly to homepage Engineering Lab teaser if shell listener isn't mounted
      e.preventDefault()
      onNavigateSection('#engineering-lab')
    }
  }

  const handlePortraitMove = (e: PointerEvent<HTMLElement>) => {
    if (!allowFrameTilt || e.pointerType !== 'mouse') return
    const rect = e.currentTarget.getBoundingClientRect()
    if (!rect.width || !rect.height) return
    const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1
    const ny = ((e.clientY - rect.top) / rect.height) * 2 - 1
    rawX.set(Math.max(-4, Math.min(4, nx * 4)))
    rawY.set(Math.max(-4, Math.min(4, ny * 4)))
    rawRotate.set(Math.max(-1, Math.min(1, nx * 0.9)))
  }

  const resetPortraitTilt = () => {
    rawX.set(0)
    rawY.set(0)
    rawRotate.set(0)
  }

  return (
    <section
      id="top"
      className="border-b border-[var(--border-hairline)] bg-[var(--bg-primary)] text-[var(--text-primary)]"
    >
      <div className="atlas-container pb-7 pt-6 md:pb-9 md:pt-10 lg:pb-10 lg:pt-12">
        {/* Asymmetric Editorial Grid: balanced vertical rhythm on md+/lg+/1920px */}
        <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-3 gap-y-5 sm:gap-x-4 md:grid-cols-12 md:items-center md:gap-x-8 md:gap-y-0">
          {/* Left Identity & Actions Column */}
          <div className="contents md:col-span-8 md:flex md:flex-col md:justify-between lg:col-span-9">
            <motion.div
              initial={shouldAnimate ? { opacity: 0.01, y: 10 } : false}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
              className="col-start-1 row-start-1 min-w-0 md:col-auto md:row-auto"
            >
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="font-mono text-[11.5px] font-medium uppercase tracking-[0.08em] text-[var(--accent-signal-ink)]">
                  01 · Introduction
                </span>
                <span className="hidden text-[var(--border-hairline)] sm:inline" aria-hidden="true">
                  /
                </span>
                <p className="font-sans text-[14px] font-medium tracking-[0.01em] text-[var(--text-secondary)] sm:text-[15.5px]">
                  {PROFILE.role}
                </p>
              </div>

              <h1
                className="mt-2 font-monument font-bold uppercase tracking-[-0.02em] text-[var(--text-primary)] md:mt-2.5"
                style={{
                  fontSize: 'clamp(2.25rem, 7.2vw, 7.25rem)',
                  lineHeight: 0.92,
                }}
              >
                MAYUR PATIL
              </h1>

              {/* Compact mobile profile cue paired cleanly beside the portrait */}
              <p className="mt-2.5 font-mono text-[11px] leading-[1.45] text-[var(--text-secondary)] md:hidden">
                {PROFILE.location}
                <br />
                {PROFILE.programmeShort}
              </p>
            </motion.div>

            {/* Intro copy + Actions + Desktop Location/Programme Strip */}
            <motion.div
              initial={shouldAnimate ? { opacity: 0.01, y: 10 } : false}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.36, delay: 0.16, ease: [0.22, 1, 0.36, 1] }}
              className="col-span-2 row-start-2 md:col-auto md:row-auto md:mt-6"
            >
              <p className="max-w-[50ch] font-sans text-[16.5px] leading-[1.55] text-[var(--text-primary)]/90 md:text-[19px]">
                {PROFILE.heroSummary}
              </p>

              <div className="mt-5 flex flex-wrap items-center gap-3 md:mt-6">
                <a
                  href="/#work"
                  onClick={(e) => handleAnchorClick(e, '#work')}
                  className="inline-flex min-h-[46px] items-center gap-2 rounded-md bg-[var(--accent-signal)] px-5 font-sans text-[15px] font-medium text-[var(--accent-on-signal)] transition-opacity duration-150 hover:opacity-90 sm:px-6"
                >
                  Explore my work
                  <ArrowDown className="h-4 w-4" aria-hidden="true" />
                </a>

                <a
                  href="/lab"
                  onClick={handleOpenLabClick}
                  className="inline-flex min-h-[46px] items-center gap-2 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 font-sans text-[15px] font-medium text-[var(--text-primary)] transition-colors duration-150 hover:border-[var(--accent-signal)] hover:text-[var(--accent-signal-ink)]"
                >
                  <FlaskConical className="h-4 w-4 text-[var(--accent-signal-ink)]" aria-hidden="true" />
                  Engineering Lab
                </a>

                <a
                  href="/#contact"
                  onClick={(e) => handleAnchorClick(e, '#contact')}
                  className="inline-flex min-h-[44px] items-center gap-1 px-2 font-sans text-[14.5px] font-medium text-[var(--text-secondary)] underline decoration-[var(--border-hairline)] underline-offset-4 transition-colors duration-150 hover:text-[var(--text-primary)] hover:decoration-[var(--accent-signal)]"
                >
                  Contact
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </a>

                <a
                  href={PROFILE.githubUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex min-h-[44px] items-center gap-1.5 px-2 font-sans text-[14.5px] text-[var(--text-secondary)] underline decoration-[var(--border-hairline)] underline-offset-4 transition-colors duration-150 hover:text-[var(--text-primary)] hover:decoration-[var(--accent-signal)]"
                >
                  <Github className="h-4 w-4" aria-hidden="true" />
                  GitHub
                  <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                </a>
              </div>

              <div className="mt-6 hidden items-center gap-3 border-t border-[var(--border-hairline)] pt-3.5 font-mono text-[12px] text-[var(--text-secondary)] md:flex">
                <span>{PROFILE.location}</span>
                <span aria-hidden="true">·</span>
                <span>{PROFILE.programmeShort}</span>
              </div>
            </motion.div>
          </div>

          {/* Right Column: Compact Natural Portrait (restrained pointer tilt on desktop, zero face overlays) */}
          <div className="col-start-2 row-start-1 self-start justify-self-end md:col-span-4 md:col-start-auto md:row-start-auto md:self-auto md:justify-self-end lg:col-span-3">
            <motion.figure
              initial={shouldAnimate ? { opacity: 1, y: 8, scale: 0.985 } : false}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{ duration: 0.36, delay: 0.08, ease: [0.22, 1, 0.36, 1] }}
              onPointerMove={handlePortraitMove}
              onPointerLeave={resetPortraitTilt}
              className="m-0 w-[132px] sm:w-[136px] md:w-[186px] lg:w-[224px] xl:w-[240px]"
            >
              <motion.div
                style={
                  allowFrameTilt
                    ? { x: frameX, y: frameY, rotate: frameRotate }
                    : undefined
                }
                className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-0.5 shadow-[0_14px_34px_rgba(0,0,0,0.16)] will-change-transform md:p-1.5"
              >
                <div className="aspect-[4/5] w-full overflow-hidden rounded-[4px] bg-[var(--bg-elevated)] ring-1 ring-[var(--border-hairline)]">
                  {overridePortrait ? (
                    <img
                      src={overridePortrait}
                      alt={PORTRAIT_CONFIG.alt}
                      width={PORTRAIT_CONFIG.width}
                      height={PORTRAIT_CONFIG.height}
                      loading="eager"
                      decoding="async"
                      fetchPriority="high"
                      className="h-full w-full object-cover"
                      style={{ objectPosition: focalPoint }}
                    />
                  ) : (
                    <picture>
                      <source
                        type="image/webp"
                        srcSet={`${portrait480Webp} 480w, ${portrait682Webp} 682w`}
                        sizes={PORTRAIT_SIZES}
                      />
                      <img
                        src={portrait480Jpg}
                        srcSet={`${portrait480Jpg} 480w, ${portrait682Jpg} 682w`}
                        sizes={PORTRAIT_SIZES}
                        alt={PORTRAIT_CONFIG.alt}
                        width={PORTRAIT_CONFIG.width}
                        height={PORTRAIT_CONFIG.height}
                        loading="eager"
                        decoding="async"
                        fetchPriority="high"
                        className="h-full w-full object-cover"
                        style={{ objectPosition: focalPoint }}
                      />
                    </picture>
                  )}
                </div>
              </motion.div>
              <figcaption className="mt-2 hidden font-mono text-[11px] text-[var(--text-secondary)] lg:block">
                {PORTRAIT_CONFIG.captionLocation}
              </figcaption>
            </motion.figure>
          </div>
        </div>

        {/* Lower Cover Interactive Entry: 4-Station Signal Preview */}
        <CoverSignalPreview
          playIntro={playIntro}
          reducedMotion={reducedMotion}
          onOpenCaseStudy={onOpenCaseStudy}
        />
      </div>
    </section>
  )
}
