import { useEffect, useRef, useState, type ReactNode } from 'react'

export interface DeferredSectionProps {
  /** Force immediate mount (e.g., direct hash link or command palette target inside this section). */
  forceMount?: boolean
  /** Reserved minimum height while unmounted to prevent large layout shifts. */
  minHeightClass?: string
  /** Optional near-viewport IntersectionObserver rootMargin. */
  rootMargin?: string
  /** Optional accessible section label for the lightweight pre-mount placeholder. */
  placeholderLabel?: string
  /** Lightweight anchor IDs exposed ONLY while unmounted so scrollIntoView/anchors still trigger mount (zero duplicate IDs once mounted). */
  placeholderAnchorIds?: readonly string[]
  /** Once triggered, children remain permanently mounted so scroll never discards state. */
  children: ReactNode
}

export function DeferredSection({
  forceMount = false,
  minHeightClass = 'min-h-[420px]',
  rootMargin = '250px 0px',
  placeholderLabel,
  placeholderAnchorIds,
  children,
}: DeferredSectionProps) {
  const [shouldMount, setShouldMount] = useState<boolean>(forceMount)
  const sentinelRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    if (forceMount && !shouldMount) {
      setShouldMount(true)
    }
  }, [forceMount, shouldMount])

  useEffect(() => {
    if (shouldMount) return
    if (typeof window === 'undefined' || !('IntersectionObserver' in window)) {
      setShouldMount(true)
      return
    }
    const el = sentinelRef.current
    if (!el) return

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setShouldMount(true)
          observer.disconnect()
        }
      },
      { rootMargin },
    )
    observer.observe(el)
    return () => observer.disconnect()
  }, [shouldMount, rootMargin])

  if (shouldMount) {
    return <>{children}</>
  }

  return (
    <div
      ref={sentinelRef}
      aria-label={placeholderLabel}
      className={`${minHeightClass} relative flex w-full flex-col justify-between bg-[var(--bg-primary)]`}
    >
      {placeholderAnchorIds?.map((anchorId) => (
        <div key={anchorId} id={anchorId} aria-hidden="true" data-deferred-anchor="true" />
      ))}
    </div>
  )
}
