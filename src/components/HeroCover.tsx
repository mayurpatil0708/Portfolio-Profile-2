import { ArrowDown, ArrowRight } from 'lucide-react'
import { motion } from 'framer-motion'
import { PORTRAIT_CONFIG, PROFILE } from '../data/profile'
import { useMediaQuery } from '../hooks/useMediaQuery'
import { CoverSignalPreview } from './CoverSignalPreview'
import portrait480Webp from '../assets/portrait/mayur-patil-480.webp'
import portrait682Webp from '../assets/portrait/mayur-patil-682.webp'
import portrait480Jpg from '../assets/portrait/mayur-patil-480.jpg'
import portrait682Jpg from '../assets/portrait/mayur-patil-682.jpg'

interface HeroCoverProps {
  playIntro: boolean
  onIntroComplete: () => void
  reducedMotion: boolean
  onNavigateSection: (hash: string) => void
  onOpenCaseStudy: (slug: string, node?: string, initiatorKey?: string) => void
}

// Optional drop-in override: place src/portrait.webp (or .jpg / .jpeg / .png)
const overridePortrait = Object.values(
  import.meta.glob<string>('../portrait.{webp,jpg,jpeg,png}', {
    eager: true,
    query: '?url',
    import: 'default',
  }),
)[0]

const PORTRAIT_SIZES =
  '(max-width: 639px) 138px, (max-width: 767px) 152px, (max-width: 1023px) 196px, (max-width: 1279px) 228px, (max-width: 1535px) 244px, 266px'

export function HeroCover({
  playIntro,
  onIntroComplete,
  reducedMotion,
  onNavigateSection,
  onOpenCaseStudy,
}: HeroCoverProps) {
  const isDesktop = useMediaQuery('(min-width: 768px)')
  const focalPoint = isDesktop
    ? PORTRAIT_CONFIG.desktopFocalPoint
    : PORTRAIT_CONFIG.mobileFocalPoint

  const shouldAnimate = playIntro && !reducedMotion

  return (
    <section
      id="top"
      className="border-b border-[var(--graphite-edge)] bg-[var(--ink-black)] text-[var(--warm-white)]"
    >
      <div className="atlas-container pb-6 pt-5 md:pb-8 md:pt-9 lg:pb-9 lg:pt-10">
        {/* Editorial asymmetrical grid: wide left type block + narrow inset right portrait */}
        <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-4 gap-y-4 max-[339px]:grid-cols-1 md:grid-cols-12 md:grid-rows-[auto_1fr] md:gap-x-8 md:gap-y-0">
          {/* Row 1 Left: Role & Name */}
          <div className="min-w-0 md:col-span-8 md:col-start-1 md:row-start-1 lg:col-span-9">
            <p className="font-sans text-[14px] font-medium tracking-[0.01em] text-[var(--ash-muted)] sm:text-[15.5px]">
              {PROFILE.role}
            </p>

            <motion.h1
              initial={shouldAnimate ? { opacity: 0.01, y: 10 } : false}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.48, ease: [0.22, 1, 0.36, 1] }}
              onAnimationComplete={() => {
                if (shouldAnimate) onIntroComplete()
              }}
              className="mt-1.5 font-display font-bold tracking-[-0.03em] text-[var(--warm-white)] md:mt-2.5"
              style={{
                fontSize: 'clamp(2.5rem, 7.2vw, 7.25rem)',
                lineHeight: 0.92,
              }}
            >
              Mayur Patil
            </motion.h1>

            {/* Compact mobile profile cue paired with the portrait */}
            <p className="mt-2.5 font-mono text-[11px] leading-[1.45] text-[var(--ash-muted)] md:hidden">
              {PROFILE.location}
              <br />
              {PROFILE.programmeShort}
            </p>
          </div>

          {/* Right Column: Smaller Deliberately Placed Portrait (spans both grid rows on md+) */}
          <div className="justify-self-end max-[339px]:justify-self-start md:col-span-4 md:col-start-9 md:row-span-2 md:row-start-1 md:mr-2 md:self-start lg:col-span-3 lg:col-start-10 lg:mr-4 lg:mt-1 xl:mr-6">
            <motion.figure
              initial={shouldAnimate ? { opacity: 0.01, y: 8 } : false}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
              className="m-0 w-[138px] sm:w-[152px] md:w-[196px] lg:w-[228px] xl:w-[244px] 2xl:w-[266px]"
            >
              <div className="aspect-[4/5] w-full overflow-hidden border border-[var(--graphite-edge)] bg-[#D9D6CE]">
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
              <figcaption className="mt-2 hidden font-mono text-[11px] text-[var(--ash-muted)] lg:block">
                {PORTRAIT_CONFIG.captionLocation}
              </figcaption>
            </motion.figure>
          </div>

          {/* Row 2 Left: One-sentence statement + Primary Actions + Desktop Meta */}
          <div className="col-span-2 md:col-span-8 md:col-start-1 md:row-start-2 lg:col-span-9">
            <p className="max-w-[44ch] font-sans text-[16.5px] leading-[1.5] text-[#D4D1C9] md:mt-5 md:text-[18.5px]">
              {PROFILE.heroSummary}
            </p>

            <div className="mt-4 flex flex-wrap items-center gap-5 md:mt-6">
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
                About
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </a>
            </div>

            <p className="mt-5 hidden font-mono text-[12px] text-[var(--ash-muted)] md:block">
              {PROFILE.location} · {PROFILE.programmeShort}
            </p>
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
