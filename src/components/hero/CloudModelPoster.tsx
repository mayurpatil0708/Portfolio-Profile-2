import type { CloudLayerId } from './modelConfig'

interface CloudModelPosterProps {
  isExploded: boolean
  selectedLayer: CloudLayerId | null
  onSelectLayer?: (layer: CloudLayerId) => void
  compact?: boolean
  className?: string
}

export function CloudModelPoster({
  isExploded,
  selectedLayer,
  onSelectLayer,
  compact = false,
  className = '',
}: CloudModelPosterProps) {
  const expandOffset = isExploded ? 26 : selectedLayer ? 14 : 0
  const topShift = -expandOffset
  const botShift = expandOffset

  const edgeColor = (layer: CloudLayerId) => {
    if (selectedLayer === layer) return '#FF6747'
    if (selectedLayer) return '#484D46'
    return layer === 'ingress' ? '#B9B7AF' : '#73796F'
  }

  const plateOpacity = (layer: CloudLayerId) =>
    selectedLayer === layer ? 0.58 : selectedLayer ? 0.24 : 0.4

  return (
    <svg
      viewBox="0 0 640 500"
      className={`h-full w-full select-none ${className}`}
      role="img"
      aria-label="Conceptual cloud model showing three architectural trays — Ingress, Compute, and Storage — aligned around a central vertical spine with a vermilion deployment route."
    >
      <defs>
        <radialGradient id="poster-shadow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#050605" stopOpacity="0.88" />
          <stop offset="55%" stopColor="#3B4F62" stopOpacity="0.22" />
          <stop offset="100%" stopColor="#101110" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="signal-halo" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#FF6747" stopOpacity="0.85" />
          <stop offset="45%" stopColor="#FF6747" stopOpacity="0.28" />
          <stop offset="100%" stopColor="#FF6747" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="tray-glass" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#7EA0C0" stopOpacity="0.54" />
          <stop offset="100%" stopColor="#354C61" stopOpacity="0.32" />
        </linearGradient>
        <pattern id="poster-grid" width="28" height="28" patternUnits="userSpaceOnUse">
          <path d="M 28 0 L 0 0 0 28" fill="none" stroke="rgba(242,240,233,0.065)" strokeWidth="1" />
        </pattern>
        <radialGradient id="grid-fade" cx="50%" cy="56%" r="48%">
          <stop offset="0%" stopColor="white" stopOpacity="1" />
          <stop offset="72%" stopColor="white" stopOpacity="0.38" />
          <stop offset="100%" stopColor="white" stopOpacity="0" />
        </radialGradient>
        <mask id="poster-grid-mask">
          <rect x="0" y="0" width="640" height="500" fill="url(#grid-fade)" />
        </mask>
      </defs>

      <g mask="url(#poster-grid-mask)">
        <rect x="40" y="235" width="560" height="240" fill="url(#poster-grid)" transform="skewX(-18) translate(95,0)" />
      </g>

      {/* Contact shadow + subtle reflected light beneath Storage */}
      <ellipse cx="320" cy="416" rx="194" ry="48" fill="url(#poster-shadow)" />

      {/* Central Spine & 4 Corner Guide Pins */}
      <g strokeLinecap="round">
        <line x1="320" y1={148 + topShift} x2="320" y2={342 + botShift} stroke="#50554D" strokeWidth="8.5" />
        <line x1="320" y1={148 + topShift} x2="320" y2={342 + botShift} stroke="#9BA196" strokeWidth="2" opacity="0.65" />
        <line x1="156" y1={148 + topShift} x2="156" y2={336 + botShift} stroke="#595E55" strokeWidth="2.4" />
        <line x1="484" y1={148 + topShift} x2="484" y2={336 + botShift} stroke="#595E55" strokeWidth="2.4" />
        <line x1="320" y1={90 + topShift} x2="320" y2={280 + botShift} stroke="#3D413B" strokeWidth="1.8" />
        <line x1="320" y1={206 + topShift} x2="320" y2={394 + botShift} stroke="#696F65" strokeWidth="2.4" />
      </g>

      {/* ─── TRAY 03: STORAGE (HEAVIER LOWER TRAY) ─── */}
      <g
        transform={`translate(0, ${botShift})`}
        onClick={() => onSelectLayer?.('storage')}
        className={onSelectLayer ? 'cursor-pointer' : undefined}
      >
        <polygon points="150,336 320,396 320,420 150,360" fill="#1C1F1B" stroke={edgeColor('storage')} strokeWidth="1.4" />
        <polygon points="320,396 490,336 490,360 320,420" fill="#131512" stroke={edgeColor('storage')} strokeWidth="1.4" />
        <polygon points="320,276 490,336 320,396 150,336" fill="#212420" stroke={edgeColor('storage')} strokeWidth="1.6" />
        <polygon
          points="320,290 462,336 320,382 178,336"
          fill="url(#tray-glass)"
          opacity={plateOpacity('storage')}
          stroke="#7EA0C0"
          strokeOpacity="0.55"
          strokeWidth="1"
        />
        {/* Cylindrical multi-platter storage volume */}
        <path d="M 272 316 L 272 346 A 42 17 0 0 0 356 346 L 356 316 Z" fill="#272A25" stroke="#858B80" strokeWidth="1.3" />
        <ellipse cx="314" cy="316" rx="42" ry="17" fill="#31352F" stroke="#9EA498" strokeWidth="1.3" />
        <path d="M 272 326 A 42 17 0 0 0 356 326" fill="none" stroke="#646A60" strokeWidth="1.1" />
        <path d="M 272 336 A 42 17 0 0 0 356 336" fill="none" stroke="#646A60" strokeWidth="1.1" />
        <polygon points="382,322 406,313 426,322 402,331" fill="#2D312B" stroke="#7EA0C0" strokeWidth="1" />
        <polygon points="382,322 402,331 402,349 382,340" fill="#1F221E" stroke="#5A5F56" strokeWidth="1" />
        <polygon points="402,331 426,322 426,340 402,349" fill="#171916" stroke="#50554D" strokeWidth="1" />
      </g>

      {/* Vertical vermilion spine conduit */}
      <path
        d={`M 334 ${140 + topShift} L 334 246 M 334 252 L 334 ${322 + botShift}`}
        stroke="#FF6747"
        strokeWidth="2.6"
        strokeLinecap="round"
        opacity="0.94"
      />

      {/* ─── TRAY 02: COMPUTE (MIDDLE) ─── */}
      <g
        onClick={() => onSelectLayer?.('compute')}
        className={onSelectLayer ? 'cursor-pointer' : undefined}
      >
        <polygon points="154,244 320,302 320,315 154,257" fill="#1C1E1B" stroke={edgeColor('compute')} strokeWidth="1.3" />
        <polygon points="320,302 486,244 486,257 320,315" fill="#141613" stroke={edgeColor('compute')} strokeWidth="1.3" />
        <polygon points="320,186 486,244 320,302 154,244" fill="#20231F" stroke={edgeColor('compute')} strokeWidth="1.5" />
        <polygon
          points="320,198 460,244 320,290 180,244"
          fill="url(#tray-glass)"
          opacity={plateOpacity('compute')}
          stroke="#7EA0C0"
          strokeOpacity="0.52"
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
              fill="#30342E"
              stroke="#979D92"
              strokeWidth="1.2"
            />
            <polygon
              points={`${m.x},${m.y - m.h} ${m.x + 22},${m.y - m.h + 8} ${m.x + 22},${m.y + 8} ${m.x},${m.y}`}
              fill="#222520"
              stroke="#686E64"
              strokeWidth="1"
            />
            <polygon
              points={`${m.x + 22},${m.y - m.h + 8} ${m.x + 44},${m.y - m.h} ${m.x + 44},${m.y} ${m.x + 22},${m.y + 8}`}
              fill="#171916"
              stroke="#535850"
              strokeWidth="1"
            />
          </g>
        ))}
        <path
          d="M 334 238 L 324 239 L 278 242 L 334 252"
          fill="none"
          stroke="#FF6747"
          strokeWidth="2.4"
          strokeLinejoin="round"
        />
      </g>

      {/* ─── TRAY 01: INGRESS (THIN PALE-EDGED TOP TRAY) ─── */}
      <g
        transform={`translate(0, ${topShift})`}
        onClick={() => onSelectLayer?.('ingress')}
        className={onSelectLayer ? 'cursor-pointer' : undefined}
      >
        <polygon points="154,144 320,202 320,213 154,155" fill="#232622" stroke={edgeColor('ingress')} strokeWidth="1.4" />
        <polygon points="320,202 486,144 486,155 320,213" fill="#181A17" stroke={edgeColor('ingress')} strokeWidth="1.4" />
        <polygon points="320,86 486,144 320,202 154,144" fill="#232622" stroke={edgeColor('ingress')} strokeWidth="1.6" />
        <polygon
          points="320,98 460,144 320,190 180,144"
          fill="url(#tray-glass)"
          opacity={plateOpacity('ingress')}
          stroke="#C8C5BC"
          strokeOpacity="0.65"
          strokeWidth="1"
        />
        <polygon points="338,132 372,120 398,129 364,141" fill="#323630" stroke="#A4A89F" strokeWidth="1.2" />
        <polygon points="338,132 364,141 364,151 338,142" fill="#21241F" stroke="#6B7066" strokeWidth="1" />
        <polygon points="364,141 398,129 398,139 364,151" fill="#171916" stroke="#535850" strokeWidth="1" />
        <path d="M 354 137 L 298 156 M 354 137 L 334 135" stroke="#7EA0C0" strokeWidth="2.2" />
        <path
          d="M 544 82 L 444 118 L 372 132 L 334 135"
          fill="none"
          stroke="#FF6747"
          strokeWidth="2.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="372" cy="132" r="14" fill="url(#signal-halo)" />
        <circle cx="372" cy="132" r="4" fill="#F2F0E9" stroke="#FF6747" strokeWidth="2" />
      </g>

      <g transform={`translate(0, ${botShift})`}>
        <circle cx="334" cy="319" r="4.5" fill="#FF6747" />
      </g>

      {!compact && (
        <g fontFamily="IBM Plex Mono, monospace" fontSize="11" letterSpacing="1.2">
          <g transform={`translate(0, ${topShift})`}>
            <circle cx="388" cy="132" r="3" fill="#FF6747" />
            <polyline points="388,132 500,108 528,108" fill="none" stroke="#9B9991" strokeWidth="1" />
            <text x="536" y="112" fill={selectedLayer === 'ingress' ? '#FF6747' : '#F2F0E9'}>
              INGRESS
            </text>
          </g>
          <g>
            <circle cx="272" cy="230" r="3" fill="#FF6747" />
            <polyline points="272,230 124,230 100,230" fill="none" stroke="#9B9991" strokeWidth="1" />
            <text x="90" y="234" textAnchor="end" fill={selectedLayer === 'compute' ? '#FF6747' : '#F2F0E9'}>
              COMPUTE
            </text>
          </g>
          <g transform={`translate(0, ${botShift})`}>
            <circle cx="350" cy="328" r="3" fill="#FF6747" />
            <polyline points="350,328 500,348 528,348" fill="none" stroke="#9B9991" strokeWidth="1" />
            <text x="536" y="352" fill={selectedLayer === 'storage' ? '#FF6747' : '#F2F0E9'}>
              STORAGE
            </text>
          </g>
        </g>
      )}
    </svg>
  )
}
