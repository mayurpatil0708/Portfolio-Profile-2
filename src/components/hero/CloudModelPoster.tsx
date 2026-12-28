import { useId } from 'react'
import type { KeyboardEvent } from 'react'
import type { CameraPresetId, CloudLayerId, CloudModelPosterProps } from '../../types/portfolio'
import { CLOUD_LAYERS } from './modelConfig'

const LAYER_ORDER: CloudLayerId[] = ['ingress', 'compute', 'storage']

function getPresetLabel(preset: CameraPresetId): string {
  switch (preset) {
    case 'top':
      return 'Top-Down'
    case 'front':
      return 'Front'
    case 'side':
      return 'Exploded Side'
    default:
      return 'Isometric'
  }
}

export function CloudModelPoster({
  isExploded,
  isIsolated = false,
  cameraPreset = 'isometric',
  zoomFactor = 1,
  selectedLayer,
  onSelectLayer,
  compact = false,
  className = '',
}: CloudModelPosterProps) {
  const uid = useId().replace(/:/g, '')
  const shadowId = `poster-shadow-${uid}`
  const haloId = `signal-halo-${uid}`
  const glassId = `tray-glass-${uid}`
  const gridId = `poster-grid-${uid}`
  const fadeId = `grid-fade-${uid}`
  const maskId = `poster-grid-mask-${uid}`

  const effectiveExploded = isExploded || cameraPreset === 'side'
  const expandOffset = effectiveExploded ? 30 : selectedLayer ? 14 : 0
  const topShift = cameraPreset === 'top' ? -12 : -expandOffset
  const botShift = cameraPreset === 'top' ? 12 : expandOffset

  const horizontalSkew =
    cameraPreset === 'side' ? 18 : cameraPreset === 'front' ? 0 : cameraPreset === 'top' ? -8 : 0
  const topXShift = -horizontalSkew
  const botXShift = horizontalSkew

  const clampedZoom = Math.min(1.75, Math.max(0.65, zoomFactor))

  const isDimmed = (layer: CloudLayerId) =>
    Boolean(isIsolated && selectedLayer && selectedLayer !== layer)

  const layerOpacity = (layer: CloudLayerId) => (isDimmed(layer) ? 0.22 : 1)

  const edgeColor = (layer: CloudLayerId) => {
    if (selectedLayer === layer) return 'var(--accent-signal)'
    if (selectedLayer) return 'var(--border-hairline)'
    return layer === 'ingress' ? 'var(--text-primary)' : 'var(--text-secondary)'
  }

  const plateOpacity = (layer: CloudLayerId) => {
    if (isDimmed(layer)) return 0.14
    return selectedLayer === layer ? 0.68 : selectedLayer ? 0.34 : 0.5
  }

  const handleContainerKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (!onSelectLayer) return
    if (e.key === '1') {
      e.preventDefault()
      onSelectLayer('ingress')
      return
    }
    if (e.key === '2') {
      e.preventDefault()
      onSelectLayer('compute')
      return
    }
    if (e.key === '3') {
      e.preventDefault()
      onSelectLayer('storage')
      return
    }
    if (e.key === 'ArrowDown' || e.key === 'ArrowRight') {
      e.preventDefault()
      e.stopPropagation()
      const idx = selectedLayer ? LAYER_ORDER.indexOf(selectedLayer) : -1
      onSelectLayer(LAYER_ORDER[(idx + 1) % LAYER_ORDER.length])
      return
    }
    if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') {
      e.preventDefault()
      e.stopPropagation()
      const idx = selectedLayer ? LAYER_ORDER.indexOf(selectedLayer) : 0
      onSelectLayer(LAYER_ORDER[(idx - 1 + LAYER_ORDER.length) % LAYER_ORDER.length])
    }
  }

  const handleLayerKeyDown = (e: KeyboardEvent<SVGGElement>, layer: CloudLayerId) => {
    if (!onSelectLayer) return
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      e.stopPropagation()
      onSelectLayer(layer)
    }
  }

  const isInteractive = Boolean(onSelectLayer)
  const scaleYFactor = cameraPreset === 'top' ? 0.84 : cameraPreset === 'front' ? 0.94 : 1

  return (
    <div
      className={`relative h-full w-full select-none outline-none ${className}`}
      tabIndex={isInteractive ? 0 : undefined}
      role={isInteractive ? 'region' : undefined}
      aria-label={
        isInteractive
          ? `Interactive 2D spatial cloud model (${getPresetLabel(cameraPreset)} view). Use keys 1, 2, 3 or arrow keys to select Ingress, Compute, or Storage.`
          : undefined
      }
      onKeyDown={isInteractive ? handleContainerKeyDown : undefined}
    >
      <svg
        viewBox="0 0 640 500"
        className="h-full w-full select-none"
        role="img"
        aria-label="Conceptual cloud model showing three architectural trays — Ingress, Compute, and Storage — aligned around a central vertical spine with a vermilion deployment route."
      >
        <defs>
          <radialGradient id={shadowId} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="var(--text-primary)" stopOpacity="0.24" />
            <stop offset="55%" stopColor="var(--accent-steel)" stopOpacity="0.16" />
            <stop offset="100%" stopColor="var(--bg-primary)" stopOpacity="0" />
          </radialGradient>
          <radialGradient id={haloId} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="var(--accent-signal-bright)" stopOpacity="0.88" />
            <stop offset="45%" stopColor="var(--accent-signal-bright)" stopOpacity="0.3" />
            <stop offset="100%" stopColor="var(--accent-signal-bright)" stopOpacity="0" />
          </radialGradient>
          <linearGradient id={glassId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="var(--accent-steel)" stopOpacity="0.52" />
            <stop offset="100%" stopColor="var(--accent-steel)" stopOpacity="0.18" />
          </linearGradient>
          <pattern id={gridId} width="28" height="28" patternUnits="userSpaceOnUse">
            <path d="M 28 0 L 0 0 0 28" fill="none" stroke="var(--border-hairline)" strokeWidth="1" />
          </pattern>
          <radialGradient id={fadeId} cx="50%" cy="56%" r="48%">
            <stop offset="0%" stopColor="white" stopOpacity="1" />
            <stop offset="72%" stopColor="white" stopOpacity="0.38" />
            <stop offset="100%" stopColor="white" stopOpacity="0" />
          </radialGradient>
          <mask id={maskId}>
            <rect x="0" y="0" width="640" height="500" fill={`url(#${fadeId})`} />
          </mask>
        </defs>

        <g transform={`translate(320 250) scale(${clampedZoom}, ${clampedZoom * scaleYFactor}) translate(-320 -250)`}>
          <g mask={`url(#${maskId})`}>
            <rect
              x="40"
              y="235"
              width="560"
              height="240"
              fill={`url(#${gridId})`}
              transform="skewX(-18) translate(95,0)"
            />
          </g>

          {/* Contact shadow + reflected pool beneath Storage */}
          <ellipse cx={320 + botXShift} cy="416" rx="194" ry="48" fill={`url(#${shadowId})`} />

          {/* Central Spine & Corner Guide Pins */}
          <g strokeLinecap="round" opacity={isIsolated && selectedLayer ? 0.45 : 1}>
            <line
              x1={320 + topXShift}
              y1={148 + topShift}
              x2={320 + botXShift}
              y2={342 + botShift}
              stroke="var(--text-secondary)"
              strokeWidth="8"
              strokeOpacity="0.45"
            />
            <line
              x1={320 + topXShift}
              y1={148 + topShift}
              x2={320 + botXShift}
              y2={342 + botShift}
              stroke="var(--text-primary)"
              strokeWidth="1.8"
              strokeOpacity="0.55"
            />
            <line
              x1={156 + topXShift}
              y1={148 + topShift}
              x2={156 + botXShift}
              y2={336 + botShift}
              stroke="var(--text-secondary)"
              strokeWidth="2.2"
              strokeOpacity="0.6"
            />
            <line
              x1={484 + topXShift}
              y1={148 + topShift}
              x2={484 + botXShift}
              y2={336 + botShift}
              stroke="var(--text-secondary)"
              strokeWidth="2.2"
              strokeOpacity="0.6"
            />
          </g>

          {/* ─── TRAY 03: STORAGE (HEAVIER LOWER TRAY) ─── */}
          <g
            transform={`translate(${botXShift}, ${botShift})`}
            opacity={layerOpacity('storage')}
            onClick={() => onSelectLayer?.('storage')}
            onKeyDown={(e) => handleLayerKeyDown(e, 'storage')}
            role={isInteractive ? 'button' : undefined}
            tabIndex={isInteractive ? 0 : undefined}
            aria-label={isInteractive ? '03 Storage — Isolated database boundary' : undefined}
            aria-pressed={isInteractive ? selectedLayer === 'storage' : undefined}
            className={isInteractive ? 'cursor-pointer focus:outline-none' : undefined}
          >
            <polygon
              points="150,336 320,396 320,420 150,360"
              fill="var(--bg-elevated)"
              stroke={edgeColor('storage')}
              strokeWidth={selectedLayer === 'storage' ? '2.2' : '1.4'}
            />
            <polygon
              points="320,396 490,336 490,360 320,420"
              fill="var(--bg-surface)"
              stroke={edgeColor('storage')}
              strokeWidth={selectedLayer === 'storage' ? '2.2' : '1.4'}
            />
            <polygon
              points="320,276 490,336 320,396 150,336"
              fill="var(--bg-surface)"
              stroke={edgeColor('storage')}
              strokeWidth={selectedLayer === 'storage' ? '2.4' : '1.6'}
            />
            <polygon
              points="320,290 462,336 320,382 178,336"
              fill={`url(#${glassId})`}
              opacity={plateOpacity('storage')}
              stroke="var(--accent-steel)"
              strokeOpacity="0.6"
              strokeWidth="1"
            />
            {/* Cylindrical multi-platter storage volume */}
            <path
              d="M 272 316 L 272 346 A 42 17 0 0 0 356 346 L 356 316 Z"
              fill="var(--bg-elevated)"
              stroke="var(--text-secondary)"
              strokeWidth="1.4"
            />
            <ellipse
              cx="314"
              cy="316"
              rx="42"
              ry="17"
              fill="var(--bg-surface)"
              stroke="var(--text-primary)"
              strokeOpacity="0.65"
              strokeWidth="1.3"
            />
            <path
              d="M 272 326 A 42 17 0 0 0 356 326"
              fill="none"
              stroke="var(--text-secondary)"
              strokeOpacity="0.6"
              strokeWidth="1.1"
            />
            <path
              d="M 272 336 A 42 17 0 0 0 356 336"
              fill="none"
              stroke="var(--text-secondary)"
              strokeOpacity="0.6"
              strokeWidth="1.1"
            />
            <polygon
              points="382,322 406,313 426,322 402,331"
              fill="var(--bg-elevated)"
              stroke="var(--accent-steel)"
              strokeWidth="1.1"
            />
            <polygon
              points="382,322 402,331 402,349 382,340"
              fill="var(--bg-surface)"
              stroke="var(--text-secondary)"
              strokeWidth="1"
            />
            <polygon
              points="402,331 426,322 426,340 402,349"
              fill="var(--bg-primary)"
              stroke="var(--text-secondary)"
              strokeWidth="1"
            />
          </g>

          {/* Vertical vermilion spine conduit */}
          <path
            d={`M ${334 + topXShift} ${140 + topShift} L 334 246 M 334 252 L ${334 + botXShift} ${322 + botShift}`}
            stroke="var(--accent-signal-bright)"
            strokeWidth="2.6"
            strokeLinecap="round"
            opacity={isIsolated && selectedLayer ? 0.5 : 0.94}
          />

          {/* ─── TRAY 02: COMPUTE (MIDDLE) ─── */}
          <g
            opacity={layerOpacity('compute')}
            onClick={() => onSelectLayer?.('compute')}
            onKeyDown={(e) => handleLayerKeyDown(e, 'compute')}
            role={isInteractive ? 'button' : undefined}
            tabIndex={isInteractive ? 0 : undefined}
            aria-label={isInteractive ? '02 Compute — Web and App Auto Scaling' : undefined}
            aria-pressed={isInteractive ? selectedLayer === 'compute' : undefined}
            className={isInteractive ? 'cursor-pointer focus:outline-none' : undefined}
          >
            <polygon
              points="154,244 320,302 320,315 154,257"
              fill="var(--bg-elevated)"
              stroke={edgeColor('compute')}
              strokeWidth={selectedLayer === 'compute' ? '2.2' : '1.3'}
            />
            <polygon
              points="320,302 486,244 486,257 320,315"
              fill="var(--bg-surface)"
              stroke={edgeColor('compute')}
              strokeWidth={selectedLayer === 'compute' ? '2.2' : '1.3'}
            />
            <polygon
              points="320,186 486,244 320,302 154,244"
              fill="var(--bg-surface)"
              stroke={edgeColor('compute')}
              strokeWidth={selectedLayer === 'compute' ? '2.4' : '1.5'}
            />
            <polygon
              points="320,198 460,244 320,290 180,244"
              fill={`url(#${glassId})`}
              opacity={plateOpacity('compute')}
              stroke="var(--accent-steel)"
              strokeOpacity="0.56"
              strokeWidth="1"
            />
            {[
              { x: 256, y: 235, h: 19 },
              { x: 302, y: 221, h: 25 },
              { x: 348, y: 243, h: 17 },
            ].map((m, idx) => (
              <g key={idx}>
                <polygon
                  points={`${m.x},${m.y - m.h} ${m.x + 22},${m.y - m.h - 8} ${m.x + 44},${m.y - m.h} ${m.x + 22},${m.y - m.h + 8}`}
                  fill="var(--bg-elevated)"
                  stroke="var(--text-primary)"
                  strokeOpacity="0.65"
                  strokeWidth="1.2"
                />
                <polygon
                  points={`${m.x},${m.y - m.h} ${m.x + 22},${m.y - m.h + 8} ${m.x + 22},${m.y + 8} ${m.x},${m.y}`}
                  fill="var(--bg-surface)"
                  stroke="var(--text-secondary)"
                  strokeWidth="1"
                />
                <polygon
                  points={`${m.x + 22},${m.y - m.h + 8} ${m.x + 44},${m.y - m.h} ${m.x + 44},${m.y} ${m.x + 22},${m.y + 8}`}
                  fill="var(--bg-primary)"
                  stroke="var(--text-secondary)"
                  strokeWidth="1"
                />
              </g>
            ))}
            <path
              d="M 334 238 L 324 239 L 278 242 L 334 252"
              fill="none"
              stroke="var(--accent-signal-bright)"
              strokeWidth="2.4"
              strokeLinejoin="round"
            />
          </g>

          {/* ─── TRAY 01: INGRESS (THIN TOP TRAY) ─── */}
          <g
            transform={`translate(${topXShift}, ${topShift})`}
            opacity={layerOpacity('ingress')}
            onClick={() => onSelectLayer?.('ingress')}
            onKeyDown={(e) => handleLayerKeyDown(e, 'ingress')}
            role={isInteractive ? 'button' : undefined}
            tabIndex={isInteractive ? 0 : undefined}
            aria-label={isInteractive ? '01 Ingress — Edge routing and load balancing' : undefined}
            aria-pressed={isInteractive ? selectedLayer === 'ingress' : undefined}
            className={isInteractive ? 'cursor-pointer focus:outline-none' : undefined}
          >
            <polygon
              points="154,144 320,202 320,213 154,155"
              fill="var(--bg-elevated)"
              stroke={edgeColor('ingress')}
              strokeWidth={selectedLayer === 'ingress' ? '2.2' : '1.4'}
            />
            <polygon
              points="320,202 486,144 486,155 320,213"
              fill="var(--bg-surface)"
              stroke={edgeColor('ingress')}
              strokeWidth={selectedLayer === 'ingress' ? '2.2' : '1.4'}
            />
            <polygon
              points="320,86 486,144 320,202 154,144"
              fill="var(--bg-surface)"
              stroke={edgeColor('ingress')}
              strokeWidth={selectedLayer === 'ingress' ? '2.4' : '1.6'}
            />
            <polygon
              points="320,98 460,144 320,190 180,144"
              fill={`url(#${glassId})`}
              opacity={plateOpacity('ingress')}
              stroke="var(--text-primary)"
              strokeOpacity="0.45"
              strokeWidth="1"
            />
            <polygon
              points="338,132 372,120 398,129 364,141"
              fill="var(--bg-elevated)"
              stroke="var(--text-primary)"
              strokeOpacity="0.65"
              strokeWidth="1.2"
            />
            <polygon
              points="338,132 364,141 364,151 338,142"
              fill="var(--bg-surface)"
              stroke="var(--text-secondary)"
              strokeWidth="1"
            />
            <polygon
              points="364,141 398,129 398,139 364,151"
              fill="var(--bg-primary)"
              stroke="var(--text-secondary)"
              strokeWidth="1"
            />
            <path d="M 354 137 L 298 156 M 354 137 L 334 135" stroke="var(--accent-steel)" strokeWidth="2.2" />
            <path
              d="M 544 82 L 444 118 L 372 132 L 334 135"
              fill="none"
              stroke="var(--accent-signal-bright)"
              strokeWidth="2.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <circle cx="372" cy="132" r="14" fill={`url(#${haloId})`} />
            <circle
              cx="372"
              cy="132"
              r="4"
              fill="var(--bg-surface)"
              stroke="var(--accent-signal-bright)"
              strokeWidth="2"
            />
          </g>

          <g transform={`translate(${botXShift}, ${botShift})`} opacity={layerOpacity('storage')}>
            <circle cx="334" cy="319" r="4.5" fill="var(--accent-signal-bright)" />
          </g>

          {!compact && (
            <g fontFamily="IBM Plex Mono, monospace" fontSize="11.5" letterSpacing="1.2">
              <g transform={`translate(${topXShift}, ${topShift})`} opacity={layerOpacity('ingress')}>
                <circle cx="388" cy="132" r="3" fill="var(--accent-signal-bright)" />
                <polyline
                  points="388,132 500,108 528,108"
                  fill="none"
                  stroke="var(--text-secondary)"
                  strokeWidth="1.1"
                />
                <text
                  x="536"
                  y="112"
                  fill={selectedLayer === 'ingress' ? 'var(--accent-signal-ink, var(--accent-signal))' : 'var(--text-primary)'}
                  fontWeight={selectedLayer === 'ingress' ? '600' : '500'}
                >
                  INGRESS
                </text>
              </g>
              <g opacity={layerOpacity('compute')}>
                <circle cx="272" cy="230" r="3" fill="var(--accent-signal-bright)" />
                <polyline
                  points="272,230 124,230 100,230"
                  fill="none"
                  stroke="var(--text-secondary)"
                  strokeWidth="1.1"
                />
                <text
                  x="90"
                  y="234"
                  textAnchor="end"
                  fill={selectedLayer === 'compute' ? 'var(--accent-signal-ink, var(--accent-signal))' : 'var(--text-primary)'}
                  fontWeight={selectedLayer === 'compute' ? '600' : '500'}
                >
                  COMPUTE
                </text>
              </g>
              <g transform={`translate(${botXShift}, ${botShift})`} opacity={layerOpacity('storage')}>
                <circle cx="350" cy="328" r="3" fill="var(--accent-signal-bright)" />
                <polyline
                  points="350,328 500,348 528,348"
                  fill="none"
                  stroke="var(--text-secondary)"
                  strokeWidth="1.1"
                />
                <text
                  x="536"
                  y="352"
                  fill={selectedLayer === 'storage' ? 'var(--accent-signal-ink, var(--accent-signal))' : 'var(--text-primary)'}
                  fontWeight={selectedLayer === 'storage' ? '600' : '500'}
                >
                  STORAGE
                </text>
              </g>
            </g>
          )}
        </g>
      </svg>

      {isInteractive && !compact && (
        <div className="pointer-events-none absolute inset-x-3 bottom-2 flex flex-wrap items-center justify-between gap-2">
          <span className="border border-[var(--border-hairline)] bg-[var(--bg-surface)]/90 px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.08em] text-[var(--text-secondary)]">
            2D Spatial · {getPresetLabel(cameraPreset)} · {Math.round(clampedZoom * 100)}%
          </span>
          <div className="pointer-events-auto flex flex-wrap items-center gap-1.5" role="group" aria-label="2D spatial layer shortcuts">
            {CLOUD_LAYERS.map((layer, i) => {
              const active = selectedLayer === layer.id
              return (
                <button
                  key={layer.id}
                  type="button"
                  onClick={() => onSelectLayer?.(layer.id)}
                  aria-pressed={active}
                  className={`inline-flex min-h-[44px] items-center gap-1.5 border px-2.5 font-mono text-[11px] uppercase tracking-[0.06em] transition-colors duration-150 ${
                    active
                      ? 'border-[var(--accent-signal)] bg-[var(--bg-surface)] font-semibold text-[var(--accent-signal-ink,var(--accent-signal))]'
                      : 'border-[var(--border-hairline)] bg-[var(--bg-surface)]/90 text-[var(--text-primary)] hover:border-[var(--accent-signal)]'
                  }`}
                >
                  <span className="text-[var(--text-secondary)]">{i + 1}</span>
                  {layer.label}
                </button>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}
