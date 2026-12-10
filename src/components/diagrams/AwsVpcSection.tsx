import { Suspense, lazy, useEffect, useRef, useState } from 'react'
import { ArrowDown, ArrowUpRight, Box, Layers, Play, RotateCcw } from 'lucide-react'
import { useMediaQuery } from '../../hooks/useMediaQuery'
import { usePrefersReducedMotion } from '../../hooks/useMotionPreferences'
import { CLOUD_LAYERS, type CloudLayerId } from '../hero/modelConfig'
import { CloudModelPoster } from '../hero/CloudModelPoster'

const LazyCloudModelScene = lazy(() => import('../hero/CloudModelScene'))

export interface AwsHop {
  id: string
  stepNum: number
  label: string
  zone: string
  infraSpec: string
  detail: string
  artifactLabel: string
  sourceUrl: string
  spatialLayer: CloudLayerId
}

export const AWS_HOPS: AwsHop[] = [
  {
    id: 'ingress',
    stepNum: 1,
    label: 'Internet Ingress',
    zone: 'Public edge · Internet Gateway',
    infraSpec: 'VPC 192.168.0.0/16 · IGW attached to public subnets',
    detail: 'Inbound user traffic enters the custom VPC strictly through the Internet Gateway.',
    artifactLabel: 'Read networking design',
    sourceUrl: 'https://github.com/mayurpatil0708/Production-Grade-3-Tier-Web-Application-on-AWS-with-Full-CI-CD-Automation/blob/main/README.md#-networking-design',
    spatialLayer: 'ingress',
  },
  {
    id: 'external-alb',
    stepNum: 2,
    label: 'External ALB',
    zone: 'Public subnets (AZ-A & AZ-B)',
    infraSpec: '192.168.1.0/24 · 192.168.2.0/24 · NAT GW-A & GW-B',
    detail: 'Internet-facing Application Load Balancer balances requests across private NGINX web instances in two Availability Zones.',
    artifactLabel: 'Inspect ALB & VPC captures',
    sourceUrl: 'https://github.com/mayurpatil0708/Production-Grade-3-Tier-Web-Application-on-AWS-with-Full-CI-CD-Automation/tree/main/Screenshots',
    spatialLayer: 'ingress',
  },
  {
    id: 'web',
    stepNum: 3,
    label: 'NGINX Web Tier',
    zone: 'Private web subnets (AZ-A & AZ-B)',
    infraSpec: '192.168.3.0/24 · 192.168.4.0/24 · ASG (Min 1 / Desired 2 / Max 4 · 70% CPU)',
    detail: 'Serves the React bundle from NGINX and proxies /api/ requests inward to the Internal ALB.',
    artifactLabel: 'Open web-tier-user-data.txt',
    sourceUrl: 'https://github.com/mayurpatil0708/Production-Grade-3-Tier-Web-Application-on-AWS-with-Full-CI-CD-Automation/blob/main/web-tier-user-data.txt',
    spatialLayer: 'compute',
  },
  {
    id: 'internal-alb',
    stepNum: 4,
    label: 'Internal ALB',
    zone: 'Private VPC routing',
    infraSpec: 'Private SG rule: accepts inbound traffic solely from Web Tier SG',
    detail: 'Private Application Load Balancer forwarding API requests from NGINX without exposing Node.js instances publicly.',
    artifactLabel: 'Inspect proxy_pass config',
    sourceUrl: 'https://github.com/mayurpatil0708/Production-Grade-3-Tier-Web-Application-on-AWS-with-Full-CI-CD-Automation/blob/main/web-tier-user-data.txt',
    spatialLayer: 'compute',
  },
  {
    id: 'app',
    stepNum: 5,
    label: 'Node.js App Tier',
    zone: 'Private app subnets (AZ-A & AZ-B)',
    infraSpec: '192.168.5.0/24 · 192.168.6.0/24 · Express :3200 · SSM /nodeapp/db/*',
    detail: 'Auto-scaled Node.js + Express backend reading DB connection settings from SSM Parameter Store.',
    artifactLabel: 'Open backend/buildspec.yml',
    sourceUrl: 'https://github.com/mayurpatil0708/Production-Grade-3-Tier-Web-Application-on-AWS-with-Full-CI-CD-Automation/blob/main/backend/buildspec.yml',
    spatialLayer: 'compute',
  },
  {
    id: 'rds',
    stepNum: 6,
    label: 'Isolated RDS MySQL',
    zone: 'Isolated database subnets',
    infraSpec: '192.168.7.0/24 · 192.168.8.0/24 · No IGW/NAT route · Port 3306',
    detail: 'Managed MySQL instance inside isolated subnets, accepting connections solely from the App Tier security group.',
    artifactLabel: 'Open backend/configs/db.js',
    sourceUrl: 'https://github.com/mayurpatil0708/Production-Grade-3-Tier-Web-Application-on-AWS-with-Full-CI-CD-Automation/blob/main/backend/configs/db.js',
    spatialLayer: 'storage',
  },
]

interface AwsVpcSectionProps {
  reducedMotion: boolean
  selectedNode?: string
  onSelectNode?: (nodeId: string) => void
  showSpatialTrigger?: boolean
}

export function AwsVpcSection({
  reducedMotion,
  selectedNode,
  onSelectNode,
  showSpatialTrigger = true,
}: AwsVpcSectionProps) {
  const isWide = useMediaQuery('(min-width: 768px)')
  const systemReduced = usePrefersReducedMotion()
  const effectiveReduced = reducedMotion || systemReduced

  const initialHop = AWS_HOPS.find((h) => h.id === selectedNode)?.stepNum ?? 2

  const [mode, setMode] = useState<'request' | 'infra'>('request')
  const [activeHop, setActiveHop] = useState<number>(initialHop)
  const [isTracing, setIsTracing] = useState(false)
  const [showSpatial, setShowSpatial] = useState(false)
  const [spatialLayer, setSpatialLayer] = useState<CloudLayerId | null>(null)
  const [spatialExploded, setSpatialExploded] = useState(false)
  const [resetSignal, setResetSignal] = useState(0)

  const timersRef = useRef<number[]>([])

  useEffect(() => {
    if (!selectedNode) return
    const match = AWS_HOPS.find((h) => h.id === selectedNode)
    if (match) setActiveHop(match.stepNum)
  }, [selectedNode])

  const selectHop = (hop: AwsHop) => {
    setActiveHop(hop.stepNum)
    setSpatialLayer(hop.spatialLayer)
    onSelectNode?.(hop.id)
  }

  const clearTimers = () => {
    for (const id of timersRef.current) window.clearTimeout(id)
    timersRef.current = []
  }

  useEffect(() => clearTimers, [])

  const startTrace = () => {
    clearTimers()
    setMode('request')
    if (effectiveReduced) {
      setIsTracing(false)
      selectHop(AWS_HOPS[5])
      return
    }
    setIsTracing(true)
    selectHop(AWS_HOPS[0])
    AWS_HOPS.slice(1).forEach((hop, idx) => {
      const id = window.setTimeout(() => {
        selectHop(hop)
        if (idx === AWS_HOPS.length - 2) setIsTracing(false)
      }, (idx + 1) * 440)
      timersRef.current.push(id)
    })
  }

  const handleSpatialTraySelect = (layer: CloudLayerId) => {
    setSpatialLayer((prev) => (prev === layer ? null : layer))
    // Selecting a conceptual tray highlights the corresponding real AWS tier in the 2D cutaway
    const targetHopId =
      layer === 'ingress' ? 'external-alb' : layer === 'compute' ? 'app' : 'rds'
    const hop = AWS_HOPS.find((h) => h.id === targetHopId)
    if (hop) {
      setActiveHop(hop.stepNum)
      onSelectNode?.(hop.id)
    }
  }

  const hopInfo = AWS_HOPS.find((h) => h.stepNum === activeHop) ?? AWS_HOPS[1]
  const hopReached = (n: number) => activeHop >= n

  return (
    <div className="flex flex-col gap-5">
      {/* Two Purposeful Modes + Trace Action */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={startTrace}
            className="inline-flex min-h-[40px] items-center gap-2 bg-[var(--paper-ink)] px-4 font-sans text-[13.5px] font-medium text-[var(--paper-raised)] transition-colors duration-150 hover:bg-[var(--vermilion-dark)]"
          >
            <Play className="h-3.5 w-3.5" aria-hidden="true" />
            {isTracing ? 'Tracing request…' : 'Trace a request'}
          </button>

          <div
            className="inline-flex border border-[var(--paper-rule)] bg-[var(--paper-raised)]"
            role="group"
            aria-label="Diagram inspection mode"
          >
            <button
              type="button"
              aria-pressed={mode === 'request'}
              onClick={() => setMode('request')}
              className={`min-h-[38px] px-3 font-sans text-[13px] transition-colors duration-150 ${
                mode === 'request'
                  ? 'bg-[var(--paper-sunken)] font-medium text-[var(--paper-ink)]'
                  : 'text-[var(--paper-muted)] hover:text-[var(--paper-ink)]'
              }`}
            >
              Request path
            </button>
            <span className="w-[1px] bg-[var(--paper-rule)]" aria-hidden="true" />
            <button
              type="button"
              aria-pressed={mode === 'infra'}
              onClick={() => setMode('infra')}
              className={`min-h-[38px] px-3 font-sans text-[13px] transition-colors duration-150 ${
                mode === 'infra'
                  ? 'bg-[var(--paper-sunken)] font-medium text-[var(--paper-ink)]'
                  : 'text-[var(--paper-muted)] hover:text-[var(--paper-ink)]'
              }`}
            >
              Inspect infrastructure
            </button>
          </div>
        </div>

        {/* Non-color boundary key */}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-mono text-[10px] text-[var(--paper-muted)]">
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-[2px] w-4 bg-[#1D1E1A]" aria-hidden="true" />
            Public (IGW)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block w-4 border-t-2 border-dashed border-[#33577A]" aria-hidden="true" />
            Private subnet
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-[4px] w-4 border-y border-[#1D1E1A]" aria-hidden="true" />
            Isolated DB
          </span>
        </div>
      </div>

      {/* Signature Full-Width Desktop Cutaway vs Vertical Phone Route */}
      {isWide ? (
        <div className="border-y border-[var(--paper-rule)] bg-[var(--paper-raised)] py-4 sm:px-4">
          <svg
            viewBox="0 0 920 448"
            className="h-auto w-full select-none"
            role="img"
            aria-label="Full-width AWS VPC cutaway showing Internet ingress, External ALB in public subnets, NGINX Web Tier across two Availability Zones, Internal ALB, Node.js App Tier, and isolated Amazon RDS MySQL."
          >
            <defs>
              <marker id="aws-req-arrow" markerWidth="7" markerHeight="7" refX="5.5" refY="3.5" orient="auto">
                <path d="M 0 0 L 7 3.5 L 0 7 z" fill="#FF6747" />
              </marker>
              <pattern id="aws-iso-hatch" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                <line x1="0" y1="0" x2="0" y2="8" stroke="rgba(29,30,26,0.06)" strokeWidth="1.5" />
              </pattern>
            </defs>

            {/* VPC Perimeter Header */}
            <text x="16" y="22" fontFamily="IBM Plex Mono, monospace" fontSize="10.5" fontWeight="500" fill="#1D1E1A">
              {mode === 'infra' ? 'AMAZON VPC · 192.168.0.0/16 · 8 SUBNETS ACROSS 2 AZs' : 'AMAZON VPC PERIMETER'}
            </text>

            {/* ① Internet Ingress */}
            <g onClick={() => selectHop(AWS_HOPS[0])} className="cursor-pointer">
              <rect
                x="382"
                y="4"
                width="156"
                height="26"
                fill={activeHop === 1 ? '#1D1E1A' : '#F2EFE7'}
                stroke={hopReached(1) ? '#FF6747' : '#1D1E1A'}
                strokeWidth="1.5"
              />
              <text
                x="460"
                y="21"
                textAnchor="middle"
                fontFamily="IBM Plex Sans, sans-serif"
                fontSize="11.5"
                fontWeight="600"
                fill={activeHop === 1 ? '#F2F0E9' : '#1D1E1A'}
              >
                1. Internet → IGW
              </text>
            </g>

            {/* Outer VPC Frame */}
            <rect x="16" y="38" width="888" height="398" fill="#F2EFE7" stroke="#1D1E1A" strokeWidth="1.5" />

            {/* Two Availability Zone Columns (quiet structural dividers) */}
            <rect x="34" y="50" width="414" height="374" fill="none" stroke="#D0CCC0" strokeWidth="1" />
            <text x="46" y="66" fontFamily="IBM Plex Mono, monospace" fontSize="9.5" fill="#56564E">
              AVAILABILITY ZONE A
            </text>

            <rect x="472" y="50" width="414" height="374" fill="none" stroke="#D0CCC0" strokeWidth="1" />
            <text x="874" y="66" textAnchor="end" fontFamily="IBM Plex Mono, monospace" fontSize="9.5" fill="#56564E">
              AVAILABILITY ZONE B
            </text>

            {/* BAND 1: PUBLIC SUBNETS */}
            <rect x="46" y="74" width="390" height="68" fill="#E9E5DA" stroke="#1D1E1A" strokeWidth="1.2" />
            <text x="58" y="90" fontFamily="IBM Plex Mono, monospace" fontSize="9" fill="#1D1E1A">
              {mode === 'infra' ? 'PUBLIC · 192.168.1.0/24 · NAT GW-A' : 'PUBLIC SUBNET'}
            </text>
            <rect x="484" y="74" width="390" height="68" fill="#E9E5DA" stroke="#1D1E1A" strokeWidth="1.2" />
            <text x="862" y="90" textAnchor="end" fontFamily="IBM Plex Mono, monospace" fontSize="9" fill="#1D1E1A">
              {mode === 'infra' ? 'PUBLIC · 192.168.2.0/24 · NAT GW-B' : 'PUBLIC SUBNET'}
            </text>

            {/* ② External ALB */}
            <g onClick={() => selectHop(AWS_HOPS[1])} className="cursor-pointer">
              <rect
                x="300"
                y="96"
                width="320"
                height="38"
                fill={activeHop === 2 ? '#1D1E1A' : '#F8F6F0'}
                stroke={hopReached(2) ? '#FF6747' : '#1D1E1A'}
                strokeWidth={hopReached(2) ? '2' : '1.3'}
              />
              <text
                x="460"
                y="119"
                textAnchor="middle"
                fontFamily="IBM Plex Sans, sans-serif"
                fontSize="12.5"
                fontWeight="600"
                fill={activeHop === 2 ? '#F2F0E9' : '#1D1E1A'}
              >
                2. External Application Load Balancer
              </text>
            </g>

            {/* BAND 2: WEB TIER PRIVATE SUBNETS */}
            <g onClick={() => selectHop(AWS_HOPS[2])} className="cursor-pointer">
              <rect
                x="46"
                y="156"
                width="390"
                height="74"
                fill="rgba(51, 87, 122, 0.06)"
                stroke="#33577A"
                strokeWidth="1.2"
                strokeDasharray="5 3"
              />
              <text x="58" y="172" fontFamily="IBM Plex Mono, monospace" fontSize="9" fill="#33577A">
                {mode === 'infra' ? 'WEB PRIVATE · 192.168.3.0/24 · ASG (1–4, 70% CPU)' : 'WEB TIER · PRIVATE'}
              </text>
              <rect
                x="484"
                y="156"
                width="390"
                height="74"
                fill="rgba(51, 87, 122, 0.06)"
                stroke="#33577A"
                strokeWidth="1.2"
                strokeDasharray="5 3"
              />
              <text x="862" y="172" textAnchor="end" fontFamily="IBM Plex Mono, monospace" fontSize="9" fill="#33577A">
                {mode === 'infra' ? 'WEB PRIVATE · 192.168.4.0/24 · ASG (1–4, 70% CPU)' : 'WEB TIER · PRIVATE'}
              </text>

              {[
                { x: 116, az: 'A' },
                { x: 564, az: 'B' },
              ].map(({ x, az }) => (
                <g key={az}>
                  <rect
                    x={x}
                    y="182"
                    width="240"
                    height="38"
                    fill={activeHop === 3 ? '#1D1E1A' : '#F8F6F0'}
                    stroke={hopReached(3) ? '#FF6747' : '#33577A'}
                    strokeWidth={hopReached(3) ? '2' : '1.2'}
                  />
                  <text
                    x={x + 120}
                    y="205"
                    textAnchor="middle"
                    fontFamily="IBM Plex Sans, sans-serif"
                    fontSize="12"
                    fontWeight="600"
                    fill={activeHop === 3 ? '#F2F0E9' : '#1D1E1A'}
                  >
                    3. NGINX Web Tier (AZ-{az})
                  </text>
                </g>
              ))}
            </g>

            {/* BAND 3: APP TIER PRIVATE SUBNETS + INTERNAL ALB */}
            <g>
              <rect
                x="46"
                y="252"
                width="390"
                height="94"
                fill="rgba(51, 87, 122, 0.09)"
                stroke="#33577A"
                strokeWidth="1.2"
                strokeDasharray="5 3"
              />
              <text x="58" y="268" fontFamily="IBM Plex Mono, monospace" fontSize="9" fill="#33577A">
                {mode === 'infra' ? 'APP PRIVATE · 192.168.5.0/24 · Express :3200' : 'APP TIER · PRIVATE'}
              </text>
              <rect
                x="484"
                y="252"
                width="390"
                height="94"
                fill="rgba(51, 87, 122, 0.09)"
                stroke="#33577A"
                strokeWidth="1.2"
                strokeDasharray="5 3"
              />
              <text x="862" y="268" textAnchor="end" fontFamily="IBM Plex Mono, monospace" fontSize="9" fill="#33577A">
                {mode === 'infra' ? 'APP PRIVATE · 192.168.6.0/24 · Express :3200' : 'APP TIER · PRIVATE'}
              </text>

              {/* ④ Internal ALB */}
              <g onClick={() => selectHop(AWS_HOPS[3])} className="cursor-pointer">
                <rect
                  x="324"
                  y="242"
                  width="272"
                  height="34"
                  fill={activeHop === 4 ? '#1D1E1A' : '#F8F6F0'}
                  stroke={hopReached(4) ? '#FF6747' : '#33577A'}
                  strokeWidth={hopReached(4) ? '2' : '1.3'}
                />
                <text
                  x="460"
                  y="263"
                  textAnchor="middle"
                  fontFamily="IBM Plex Sans, sans-serif"
                  fontSize="12"
                  fontWeight="600"
                  fill={activeHop === 4 ? '#F2F0E9' : '#1D1E1A'}
                >
                  4. Internal ALB
                </text>
              </g>

              {/* ⑤ Node.js App Tier */}
              <g onClick={() => selectHop(AWS_HOPS[4])} className="cursor-pointer">
                {[
                  { x: 116, az: 'A' },
                  { x: 564, az: 'B' },
                ].map(({ x, az }) => (
                  <g key={az}>
                    <rect
                      x={x}
                      y="294"
                      width="240"
                      height="38"
                      fill={activeHop === 5 ? '#1D1E1A' : '#F8F6F0'}
                      stroke={hopReached(5) ? '#FF6747' : '#33577A'}
                      strokeWidth={hopReached(5) ? '2' : '1.2'}
                    />
                    <text
                      x={x + 120}
                      y="317"
                      textAnchor="middle"
                      fontFamily="IBM Plex Sans, sans-serif"
                      fontSize="12"
                      fontWeight="600"
                      fill={activeHop === 5 ? '#F2F0E9' : '#1D1E1A'}
                    >
                      5. Node.js App Tier (AZ-{az})
                    </text>
                  </g>
                ))}
              </g>
            </g>

            {/* BAND 4: ISOLATED DATABASE BOUNDARY */}
            <g onClick={() => selectHop(AWS_HOPS[5])} className="cursor-pointer">
              <rect x="46" y="360" width="390" height="54" fill="url(#aws-iso-hatch)" stroke="#1D1E1A" strokeWidth="1.4" />
              <rect x="49" y="363" width="384" height="48" fill="none" stroke="#1D1E1A" strokeWidth="0.7" />
              <text x="58" y="378" fontFamily="IBM Plex Mono, monospace" fontSize="9" fill="#1D1E1A">
                {mode === 'infra' ? 'ISOLATED · 192.168.7.0/24 · No IGW/NAT' : 'ISOLATED DATABASE'}
              </text>

              <rect x="484" y="360" width="390" height="54" fill="url(#aws-iso-hatch)" stroke="#1D1E1A" strokeWidth="1.4" />
              <rect x="487" y="363" width="384" height="48" fill="none" stroke="#1D1E1A" strokeWidth="0.7" />
              <text x="862" y="378" textAnchor="end" fontFamily="IBM Plex Mono, monospace" fontSize="9" fill="#1D1E1A">
                {mode === 'infra' ? 'ISOLATED · 192.168.8.0/24 · No IGW/NAT' : 'ISOLATED DATABASE'}
              </text>

              <rect
                x="280"
                y="374"
                width="360"
                height="34"
                fill={activeHop === 6 ? '#1D1E1A' : '#F8F6F0'}
                stroke={hopReached(6) ? '#FF6747' : '#1D1E1A'}
                strokeWidth={hopReached(6) ? '2' : '1.4'}
              />
              <text
                x="460"
                y="395"
                textAnchor="middle"
                fontFamily="IBM Plex Sans, sans-serif"
                fontSize="12"
                fontWeight="600"
                fill={activeHop === 6 ? '#F2F0E9' : '#1D1E1A'}
              >
                6. Amazon RDS MySQL (Private Subnet Only)
              </text>
            </g>

            {/* PRIMARY REQUEST LINE (Always visible immediately without tooltip) */}
            <g fill="none" strokeLinecap="round" strokeLinejoin="round">
              <path
                d="M 460 30 L 460 92"
                stroke={hopReached(2) ? '#FF6747' : '#8D8B83'}
                strokeWidth="3"
                markerEnd={hopReached(2) ? 'url(#aws-req-arrow)' : undefined}
              />
              <path
                d="M 350 134 L 350 148 L 266 148 L 266 178"
                stroke={hopReached(3) ? '#FF6747' : '#8D8B83'}
                strokeWidth="2.8"
                markerEnd={hopReached(3) ? 'url(#aws-req-arrow)' : undefined}
              />
              <path
                d="M 570 134 L 570 148 L 654 148 L 654 178"
                stroke={hopReached(3) ? '#FF6747' : '#8D8B83'}
                strokeWidth="2.8"
                markerEnd={hopReached(3) ? 'url(#aws-req-arrow)' : undefined}
              />
              <path
                d="M 266 220 L 266 259 L 320 259"
                stroke={hopReached(4) ? '#FF6747' : '#8D8B83'}
                strokeWidth="2.8"
                markerEnd={hopReached(4) ? 'url(#aws-req-arrow)' : undefined}
              />
              <path
                d="M 654 220 L 654 259 L 600 259"
                stroke={hopReached(4) ? '#FF6747' : '#8D8B83'}
                strokeWidth="2.8"
                markerEnd={hopReached(4) ? 'url(#aws-req-arrow)' : undefined}
              />
              <path
                d="M 390 276 L 390 284 L 266 284 L 266 290"
                stroke={hopReached(5) ? '#FF6747' : '#8D8B83'}
                strokeWidth="2.8"
                markerEnd={hopReached(5) ? 'url(#aws-req-arrow)' : undefined}
              />
              <path
                d="M 530 276 L 530 284 L 654 284 L 654 290"
                stroke={hopReached(5) ? '#FF6747' : '#8D8B83'}
                strokeWidth="2.8"
                markerEnd={hopReached(5) ? 'url(#aws-req-arrow)' : undefined}
              />
              <path
                d="M 320 332 L 320 370"
                stroke={hopReached(6) ? '#FF6747' : '#8D8B83'}
                strokeWidth="2.8"
                markerEnd={hopReached(6) ? 'url(#aws-req-arrow)' : undefined}
              />
              <path
                d="M 600 332 L 600 370"
                stroke={hopReached(6) ? '#FF6747' : '#8D8B83'}
                strokeWidth="2.8"
                markerEnd={hopReached(6) ? 'url(#aws-req-arrow)' : undefined}
              />
            </g>
          </svg>
        </div>
      ) : (
        /* Phone vertical route — active hop, role, and explanation together without pinch-zoom */
        <div className="space-y-1.5" role="list" aria-label="AWS vertical request route">
          {AWS_HOPS.map((hop, idx) => {
            const isSel = activeHop === hop.stepNum
            return (
              <div key={hop.id} role="listitem">
                <button
                  type="button"
                  onClick={() => selectHop(hop)}
                  aria-pressed={isSel}
                  className={`w-full border p-3.5 text-left transition-colors duration-150 ${
                    isSel
                      ? 'border-[var(--vermilion-dark)] bg-[var(--paper-ink)] text-[var(--paper-raised)]'
                      : 'border-[var(--paper-rule)] bg-[var(--paper-raised)] text-[var(--paper-ink)]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 font-mono text-[10px]">
                    <span className={isSel ? 'text-[var(--vermilion)]' : 'text-[var(--vermilion-dark)]'}>
                      Hop {hop.stepNum}
                    </span>
                    <span className={isSel ? 'text-[#D0CCC0]' : 'text-[var(--paper-muted)]'}>
                      {hop.zone}
                    </span>
                  </div>
                  <div className="mt-1 font-sans text-[16px] font-semibold leading-snug">
                    {hop.label}
                  </div>
                  {(mode === 'infra' || isSel) && (
                    <div className={`mt-1.5 text-[13.5px] leading-[1.5] ${isSel ? 'text-[#DEDBD2]' : 'text-[var(--paper-muted)]'}`}>
                      {mode === 'infra' ? (
                        <p className="font-mono text-[11px]">{hop.infraSpec}</p>
                      ) : (
                        <p>{hop.detail}</p>
                      )}
                      {isSel && (
                        <a
                          href={hop.sourceUrl}
                          target="_blank"
                          rel="noreferrer"
                          onClick={(e) => e.stopPropagation()}
                          className="mt-2 inline-flex items-center gap-1 font-sans text-[13px] font-medium text-[var(--vermilion)] underline"
                        >
                          {hop.artifactLabel}
                          <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                        </a>
                      )}
                    </div>
                  )}
                </button>
                {idx < AWS_HOPS.length - 1 && (
                  <div className="flex justify-center py-0.5" aria-hidden="true">
                    <ArrowDown
                      className={`h-3.5 w-3.5 ${
                        hopReached(hop.stepNum + 1) ? 'text-[var(--vermilion-dark)]' : 'text-[var(--paper-rule)]'
                      }`}
                    />
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}

      {/* Desktop Hop Readout + Infrastructure Details */}
      {isWide && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <div
            className="border-l-2 border-[var(--vermilion-dark)] bg-[var(--paper-raised)] px-4 py-3.5 lg:col-span-8"
            role="status"
            aria-live="polite"
          >
            <div className="mb-1 flex flex-wrap items-baseline justify-between gap-2">
              <span className="font-sans text-[15px] font-semibold text-[var(--paper-ink)]">
                {hopInfo.stepNum}. {hopInfo.label}
              </span>
              <span className="font-mono text-[11px] text-[var(--paper-muted)]">
                {mode === 'infra' ? hopInfo.infraSpec : hopInfo.zone}
              </span>
            </div>
            <p className="font-sans text-[15px] leading-[1.55] text-[var(--paper-muted)]">
              {hopInfo.detail}
            </p>
            <a
              href={hopInfo.sourceUrl}
              target="_blank"
              rel="noreferrer"
              className="mt-2 inline-flex items-center gap-1 font-sans text-[14px] font-medium text-[var(--steel-dark)] underline decoration-[var(--paper-rule)] underline-offset-4 hover:text-[var(--vermilion-dark)]"
            >
              {hopInfo.artifactLabel}
              <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
            </a>
          </div>

          <div className="border-l border-[var(--paper-rule)] pl-4 font-sans text-[13.5px] leading-[1.55] text-[var(--paper-muted)] lg:col-span-4">
            <div className="mb-1 font-medium text-[var(--paper-ink)]">
              {mode === 'infra' ? 'Supporting CI/CD & Secrets' : 'Out-of-band services'}
            </div>
            <p>
              {mode === 'infra'
                ? 'Dual CodePipeline → CodeBuild → Private S3 → CodeDeploy flows; DB parameters stored in SSM (/nodeapp/db/*); logs streamed to CloudWatch.'
                : 'Switch to “Inspect infrastructure” to view all 8 subnet CIDRs, Auto Scaling limits, and CodePipeline/SSM details.'}
            </p>
          </div>
        </div>
      )}

      {/* Optional On-Demand Spatial 3D Model (static elevation at rest, loads Three.js on click) */}
      {showSpatialTrigger && (
        <div className="border-t border-[var(--paper-rule)] pt-5">
          <div className="bg-[var(--ink-black)] p-4 text-[var(--warm-white)] sm:p-5">
            {!showSpatial ? (
              <div className="grid grid-cols-1 items-center gap-4 sm:grid-cols-12">
                <div className="h-[130px] sm:col-span-5 sm:h-[150px]">
                  <CloudModelPoster
                    isExploded={false}
                    selectedLayer={spatialLayer}
                    compact
                  />
                </div>
                <div className="sm:col-span-7">
                  <div className="font-sans text-[15px] font-medium text-[var(--warm-white)]">
                    Conceptual 3-layer spatial view
                  </div>
                  <p className="mt-1 font-sans text-[13.5px] leading-[1.5] text-[var(--ash-muted)]">
                    Simplifies the multi-AZ AWS network into Ingress, Compute, and Storage trays; selecting a tray highlights its corresponding tier above.
                  </p>
                  <button
                    type="button"
                    onClick={() => setShowSpatial(true)}
                    aria-expanded={false}
                    className="mt-3 inline-flex min-h-[40px] items-center gap-2 border border-[var(--vermilion)] bg-[rgba(255,103,71,0.1)] px-4 font-sans text-[13.5px] font-medium text-[var(--warm-white)] transition-colors duration-150 hover:bg-[var(--vermilion)] hover:text-[var(--ink-black)]"
                  >
                    <Box className="h-4 w-4" aria-hidden="true" />
                    Inspect model
                  </button>
                </div>
              </div>
            ) : (
              <div>
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2 font-sans text-[13px] text-[var(--ash-muted)]">
                  <span>Conceptual model — select a tray to highlight its tier in the AWS cutaway</span>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setSpatialExploded((v) => !v)}
                      aria-pressed={spatialExploded}
                      className={`inline-flex min-h-[36px] items-center gap-1.5 border px-3 font-sans text-[12.5px] transition-colors duration-150 ${
                        spatialExploded
                          ? 'border-[var(--vermilion)] bg-[var(--vermilion)] font-medium text-[var(--ink-black)]'
                          : 'border-[var(--graphite-edge)] bg-[var(--graphite)] text-[var(--warm-white)] hover:border-[var(--vermilion)]'
                      }`}
                    >
                      <Layers className="h-3.5 w-3.5" aria-hidden="true" />
                      {spatialExploded ? 'Assemble layers' : 'Explode layers'}
                    </button>
                    {CLOUD_LAYERS.map((layer) => (
                      <button
                        key={layer.id}
                        type="button"
                        onClick={() => handleSpatialTraySelect(layer.id)}
                        aria-pressed={spatialLayer === layer.id}
                        className={`inline-flex min-h-[36px] items-center border px-2.5 font-sans text-[12.5px] transition-colors duration-150 ${
                          spatialLayer === layer.id
                            ? 'border-[var(--vermilion)] bg-[rgba(255,103,71,0.16)] text-[var(--vermilion)]'
                            : 'border-[var(--graphite-edge)] text-[var(--ash-muted)] hover:text-[var(--warm-white)]'
                        }`}
                      >
                        {layer.label}
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => {
                        setSpatialExploded(false)
                        setSpatialLayer(null)
                        setResetSignal((n) => n + 1)
                      }}
                      className="inline-flex min-h-[36px] items-center gap-1 border border-[var(--graphite-edge)] px-2.5 font-sans text-[12.5px] text-[var(--ash-muted)] hover:text-[var(--warm-white)]"
                      aria-label="Reset spatial model pose"
                    >
                      <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                      Reset
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowSpatial(false)}
                      aria-expanded={true}
                      className="inline-flex min-h-[36px] items-center border border-[var(--graphite-edge)] px-2.5 font-sans text-[12.5px] text-[var(--warm-white)] hover:border-[var(--vermilion)]"
                    >
                      Close
                    </button>
                  </div>
                </div>

                <div className="relative h-[260px] w-full sm:h-[360px] lg:h-[420px]">
                  <Suspense
                    fallback={
                      <CloudModelPoster
                        isExploded={spatialExploded}
                        selectedLayer={spatialLayer}
                        onSelectLayer={handleSpatialTraySelect}
                        compact={!isWide}
                      />
                    }
                  >
                    <LazyCloudModelScene
                      isExploded={spatialExploded}
                      selectedLayer={spatialLayer}
                      onSelectLayer={handleSpatialTraySelect}
                      resetSignal={resetSignal}
                      playIntro={false}
                      reducedMotion={effectiveReduced}
                      compact={!isWide}
                    />
                  </Suspense>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
