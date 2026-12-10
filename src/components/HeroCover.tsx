import { ArrowDown, ArrowRight } from 'lucide-react'
import { motion } from 'framer-motion'
import { PORTRAIT_CONFIG, PROFILE } from '../data/profile'
import { useMediaQuery } from '../hooks/useMediaQuery'
import portrait480Webp from '../assets/portrait/mayur-patil-480.webp'
import portrait682Webp from '../assets/portrait/mayur-patil-682.webp'
import portrait480Jpg from '../assets/portrait/mayur-patil-480.jpg'
import portrait682Jpg from '../assets/portrait/mayur-patil-682.jpg'

interface HeroCoverProps {
  playIntro: boolean
  onIntroComplete: () => void
  reducedMotion: boolean
  onNavigateSection: (hash: string) => void
}

// Optional drop-in override: place src/portrait.webp (or .jpg / .jpeg / .png)
const overridePortrait = Object.values(
  import.meta.glob<string>('../portrait.{webp,jpg,jpeg,png}', {
    eager: true,
    query: '?url',
    import: 'default',
  }),
)[0]

export function HeroCover({
  playIntro,
  onIntroComplete,
  reducedMotion,
  onNavigateSection,
}: HeroCoverProps) {
  const isDesktop = useMediaQuery('(min-width: 1024px)')
  const focalPoint = isDesktop
    ? PORTRAIT_CONFIG.desktopFocalPoint
    : PORTRAIT_CONFIG.mobileFocalPoint

  const shouldAnimate = playIntro && !reducedMotion

  return (
    <section
      id="top"
      className="bg-[var(--ink-black)] text-[var(--warm-white)]"
    >
      <div className="atlas-container grid grid-cols-1 gap-6 pb-8 pt-6 md:min-h-[calc(100svh-60px)] md:grid-cols-12 md:items-stretch md:gap-8 md:py-10 lg:gap-10 lg:py-12">
        {/* Left: Quiet Dark Field with Eye-Level Typography & Baseline Alignment */}
        <div className="flex flex-col justify-between md:col-span-6 md:pt-[15%] lg:pt-[19%]">
          <div>
            <p className="font-sans text-[15px] font-medium tracking-[0.01em] text-[var(--ash-muted)] sm:text-[16px]">
              {PROFILE.role}
            </p>

            <motion.h1
              initial={shouldAnimate ? { opacity: 0.85, y: 10 } : false}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.36, ease: [0.22, 1, 0.36, 1] }}
              onAnimationComplete={() => {
                if (shouldAnimate) onIntroComplete()
              }}
              className="mt-2 font-display font-bold tracking-[-0.03em] text-[var(--warm-white)] sm:mt-3"
              style={{
                fontSize: 'clamp(3.4rem, 7.6vw, 7.25rem)',
                lineHeight: 0.9,
              }}
            >
              Mayur
              <br />
              Patil
            </motion.h1>

            <p className="mt-4 max-w-[38ch] font-sans text-[17px] leading-[1.52] text-[#D2CFC7] sm:mt-6 sm:text-[19px]">
              {PROFILE.heroSummary}
            </p>

            <div className="mt-6 flex flex-wrap items-center gap-5 sm:mt-8">
              <a
                href="/#work"
                onClick={(e) => {
                  if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return
                  e.preventDefault()
                  onNavigateSection('#work')
                }}
                className="inline-flex min-h-[46px] items-center gap-2 bg-[var(--vermilion)] px-6 font-sans text-[15px] font-medium text-[var(--ink-black)] transition-colors duration-150 hover:bg-[#ff7f64]"
              >
                Explore my work
                <ArrowDown className="h-4 w-4" aria-hidden="true" />
              </a>

              <a
                href="/#about"
                onClick={(e) => {
                  if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return
                  e.preventDefault()
                  onNavigateSection('#about')
                }}
                className="inline-flex min-h-[44px] items-center gap-1.5 font-sans text-[15px] text-[var(--warm-white)] underline decoration-[var(--graphite-edge)] underline-offset-4 transition-colors duration-150 hover:text-[var(--vermilion)] hover:decoration-[var(--vermilion)]"
              >
                About me
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </a>
            </div>
          </div>

          {/* Supporting bottom line aligned with portrait baseline on desktop */}
          <p className="mt-6 border-t border-[var(--graphite-edge)] pt-3.5 font-sans text-[14px] text-[var(--ash-muted)] lg:mt-10">
            {PROFILE.location} · {PROFILE.programmeShort}
          </p>
        </div>

        {/* Right: Large Uninterrupted Portrait Aperture */}
        <div className="flex items-end md:col-span-6 md:justify-end">
          <motion.figure
            initial={shouldAnimate ? { opacity: 0.88 } : false}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.42, ease: [0.22, 1, 0.36, 1] }}
            className="m-0 w-full max-w-[358px] md:max-w-[360px] lg:max-w-[460px] xl:max-w-[500px]"
          >
            <div className="aspect-[5/6] w-full overflow-hidden border border-[var(--graphite-edge)] bg-[#D9D6CE] md:aspect-[4/5]">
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
                    sizes="(max-width: 767px) 92vw, (max-width: 1023px) 44vw, 600px"
                  />
                  <img
                    src={portrait682Jpg}
                    srcSet={`${portrait480Jpg} 480w, ${portrait682Jpg} 682w`}
                    sizes="(max-width: 767px) 92vw, (max-width: 1023px) 44vw, 600px"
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
          </motion.figure>
        </div>
      </div>
    </section>
  )
}
