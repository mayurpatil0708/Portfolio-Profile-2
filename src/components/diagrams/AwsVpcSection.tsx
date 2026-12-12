import { Suspense, lazy, useEffect, useRef, useState } from 'react'
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Box,
  FileCode2,
  Layers,
  Pause,
  Play,
  RotateCcw,
} from 'lucide-react'
import { useMediaQuery } from '../../hooks/useMediaQuery'
import { usePrefersReducedMotion } from '../../hooks/useMotionPreferences'
import { getNodeEvidence } from '../../data/evidence'
import { CLOUD_LAYERS, type CloudLayerId } from '../hero/modelConfig'
import { CloudModelPoster } from '../hero/CloudModelPoster'
import { InlineProse } from '../InlineProse'
import { AwsFailureSimulation } from './AwsFailureSimulation'
import { NodeEvidencePanel } from './NodeEvidencePanel'

const LazyCloudModelScene = lazy(() => import('../hero/CloudModelScene'))

export interface AwsHop {
  id: string
  stepNum: number
  label: string
  zone: string
  boundaryType: 'Public (IGW)' | 'Private subnet' | 'Isolated DB'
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
    boundaryType: 'Public (IGW)',
    infraSpec: 'VPC 192.168.0.0/16 · IGW attached strictly to public subnets',
    detail: 'Inbound user traffic enters the custom VPC strictly through the Internet Gateway.',
    artifactLabel: 'Read networking design',
    sourceUrl:
      'https://github.com/mayurpatil0708/Production-Grade-3-Tier-Web-Application-on-AWS-with-Full-CI-CD-Automation/blob/main/README.md#-networking-design',
    spatialLayer: 'ingress',
  },
  {
    id: 'external-alb',
    stepNum: 2,
    label: 'External ALB',
    zone: 'Public subnets (AZ-A & AZ-B)',
    boundaryType: 'Public (IGW)',
    infraSpec: '192.168.1.0/24 · 192.168.2.0/24 · NAT GW-A & NAT GW-B',
    detail:
      'Internet-facing Application Load Balancer distributes requests across private NGINX web instances in two Availability Zones.',
    artifactLabel: 'Inspect ALB & VPC captures',
    sourceUrl:
      'https://github.com/mayurpatil0708/Production-Grade-3-Tier-Web-Application-on-AWS-with-Full-CI-CD-Automation/tree/main/Screenshots',
    spatialLayer: 'ingress',
  },
  {
    id: 'web',
    stepNum: 3,
    label: 'NGINX Web Tier',
    zone: 'Private web subnets (AZ-A & AZ-B)',
    boundaryType: 'Private subnet',
    infraSpec: '192.168.3.0/24 · 192.168.4.0/24 · ASG (Min 1 / Desired 2 / Max 4 · 70% CPU)',
    detail:
      'Serves the React bundle from NGINX and proxies /api/ requests inward to the private Internal ALB.',
    artifactLabel: 'Open web-tier-user-data.txt',
    sourceUrl:
      'https://github.com/mayurpatil0708/Production-Grade-3-Tier-Web-Application-on-AWS-with-Full-CI-CD-Automation/blob/main/web-tier-user-data.txt',
    spatialLayer: 'compute',
  },
  {
    id: 'internal-alb',
    stepNum: 4,
    label: 'Internal ALB',
    zone: 'Private VPC routing (AZ-A & AZ-B)',
    boundaryType: 'Private subnet',
    infraSpec: 'SG rule: accepts inbound traffic solely from Web Tier Security Group',
    detail:
      'Private Application Load Balancer forwarding API requests from NGINX without exposing Node.js instances publicly.',
    artifactLabel: 'Inspect proxy_pass config',
    sourceUrl:
      'https://github.com/mayurpatil0708/Production-Grade-3-Tier-Web-Application-on-AWS-with-Full-CI-CD-Automation/blob/main/web-tier-user-data.txt',
    spatialLayer: 'compute',
  },
  {
    id: 'app',
    stepNum: 5,
    label: 'Node.js App Tier',
    zone: 'Private app subnets (AZ-A & AZ-B)',
    boundaryType: 'Private subnet',
    infraSpec: '192.168.5.0/24 · 192.168.6.0/24 · Express :3200 · SSM /nodeapp/db/*',
    detail:
      'Auto-scaled Node.js + Express backend reading database credentials from SSM Parameter Store.',
    artifactLabel: 'Open backend/buildspec.yml',
    sourceUrl:
      'https://github.com/mayurpatil0708/Production-Grade-3-Tier-Web-Application-on-AWS-with-Full-CI-CD-Automation/blob/main/backend/buildspec.yml',
    spatialLayer: 'compute',
  },
  {
    id: 'rds',
    stepNum: 6,
    label: 'Isolated RDS MySQL',
    zone: 'Isolated database subnets (AZ-A & AZ-B)',
    boundaryType: 'Isolated DB',
    infraSpec: '192.168.7.0/24 · 192.168.8.0/24 · No IGW/NAT route · Port 3306 from App SG',
    detail:
      'Managed MySQL inside isolated subnets with zero internet or NAT route, accepting connections solely from the App Tier.',
    artifactLabel: 'Read subnet & SG boundary',
    sourceUrl:
      'https://github.com/mayurpatil0708/Production-Grade-3-Tier-Web-Application-on-AWS-with-Full-CI-CD-Automation/blob/cd9af31fed647460a76e28ce7a2f5fb79549de29/README.md#-networking-design',
    spatialLayer: 'storage',
  },
]

export type AwsSectionMode = 'request' | 'infra' | 'simulate'

interface AwsVpcSectionProps {
  reducedMotion: boolean
  selectedNode?: string
  onSelectNode?: (nodeId: string) => void
  showSpatialTrigger?: boolean
  allowSimulation?: boolean
  initialMode?: AwsSectionMode
  onModeChange?: (mode: AwsSectionMode) => void
  showEvidenceInspector?: boolean
  initialEvidenceOpen?: boolean
  noteAnchorId?: string
  noteTitle?: string
  noteRelatedNode?: string
}

export function AwsVpcSection({
  reducedMotion,
  selectedNode,
  onSelectNode,
  showSpatialTrigger = true,
  allowSimulation = false,
  initialMode = 'request',
  onModeChange,
  showEvidenceInspector = false,
  initialEvidenceOpen = false,
  noteAnchorId,
  noteTitle,
  noteRelatedNode,
}: AwsVpcSectionProps) {
  const isWide = useMediaQuery('(min-width: 768px)')
  const systemReduced = usePrefersReducedMotion()
  const effectiveReduced = reducedMotion || systemReduced

  const validSelectedHop = AWS_HOPS.find((h) => h.id === selectedNode)
  const initialHop = validSelectedHop?.stepNum ?? 2

  const safeInitialMode: AwsSectionMode =
    initialMode === 'simulate' && !allowSimulation ? 'request' : initialMode

  const [mode, setMode] = useState<AwsSectionMode>(safeInitialMode)
  const [activeHop, setActiveHop] = useState<number>(initialHop)
  const [traceState, setTraceState] = useState<'idle' | 'playing' | 'paused'>('idle')
  const [evidenceOpen, setEvidenceOpen] = useState<boolean>(initialEvidenceOpen)
  const [showSpatial, setShowSpatial] = useState(false)
  const [spatialLayer, setSpatialLayer] = useState<CloudLayerId | null>(null)
  const [spatialExploded, setSpatialExploded] = useState(false)
  const [resetSignal, setResetSignal] = useState(0)

  const timerRef = useRef<number | null>(null)
  const figureTopRef = useRef<HTMLDivElement>(null)
  const desktopEvidenceBtnRef = useRef<HTMLButtonElement>(null)
  const mobileEvidenceBtnRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    setMode(initialMode === 'simulate' && !allowSimulation ? 'request' : initialMode)
  }, [initialMode, allowSimulation])

  useEffect(() => {
    if (initialEvidenceOpen) setEvidenceOpen(true)
  }, [initialEvidenceOpen])

  useEffect(() => {
    if (!selectedNode) return
    const match = AWS_HOPS.find((h) => h.id === selectedNode)
    if (match) {
      setActiveHop(match.stepNum)
      setSpatialLayer(match.spatialLayer)
    }
  }, [selectedNode])

  const switchMode = (nextMode: AwsSectionMode) => {
    clearTraceTimer()
    setTraceState('idle')
    setMode(nextMode)
    onModeChange?.(nextMode)
  }

  const clearTraceTimer = () => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current)
      timerRef.current = null
    }
  }

  useEffect(() => clearTraceTimer, [])

  const selectHop = (hop: AwsHop, fromUser = true) => {
    if (fromUser) {
      clearTraceTimer()
      setTraceState('idle')
    }
    setActiveHop(hop.stepNum)
    setSpatialLayer(hop.spatialLayer)
    onSelectNode?.(hop.id)
  }

  useEffect(() => {
    if (traceState !== 'playing') return
    clearTraceTimer()

    if (effectiveReduced) {
      setTraceState('idle')
      const last = AWS_HOPS[AWS_HOPS.length - 1]
      setActiveHop(last.stepNum)
      setSpatialLayer(last.spatialLayer)
      onSelectNode?.(last.id)
      return
    }

    if (activeHop >= AWS_HOPS.length) {
      setTraceState('idle')
      return
    }

    timerRef.current = window.setTimeout(() => {
      const nextHop = AWS_HOPS[activeHop] // 1-indexed activeHop equals next 0-based index
      if (!nextHop) {
        setTraceState('idle')
        return
      }
      setActiveHop(nextHop.stepNum)
      setSpatialLayer(nextHop.spatialLayer)
      onSelectNode?.(nextHop.id)
    }, 520)

    return clearTraceTimer
  }, [traceState, activeHop, effectiveReduced, onSelectNode])

  const handlePlayPauseTrace = () => {
    setMode('request')
    if (effectiveReduced) {
      clearTraceTimer()
      setTraceState('idle')
      selectHop(AWS_HOPS[5], false)
      return
    }

    if (traceState === 'playing') {
      clearTraceTimer()
      setTraceState('paused')
      return
    }

    if (traceState === 'paused' && activeHop < AWS_HOPS.length) {
      setTraceState('playing')
      return
    }

    // Start from Hop 1
    setActiveHop(AWS_HOPS[0].stepNum)
    setSpatialLayer(AWS_HOPS[0].spatialLayer)
    onSelectNode?.(AWS_HOPS[0].id)
    setTraceState('playing')
  }

  const stepHop = (delta: number) => {
    const nextIdx = (activeHop - 1 + delta + AWS_HOPS.length) % AWS_HOPS.length
    selectHop(AWS_HOPS[nextIdx], true)
  }

  const handleSvgKeyDown = (e: React.KeyboardEvent, hop: AwsHop) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      selectHop(hop, true)
    }
  }

  const handleSpatialTraySelect = (layer: CloudLayerId, jumpToDiagram = false) => {
    setSpatialLayer(layer)
    const targetHopId =
      layer === 'ingress' ? 'external-alb' : layer === 'compute' ? 'app' : 'rds'
    const hop = AWS_HOPS.find((h) => h.id === targetHopId)
    if (hop) {
      clearTraceTimer()
      setTraceState('idle')
      setActiveHop(hop.stepNum)
      onSelectNode?.(hop.id)
    }
    if (jumpToDiagram && figureTopRef.current) {
      figureTopRef.current.scrollIntoView({
        behavior: effectiveReduced ? 'auto' : 'smooth',
        block: 'start',
      })
    }
  }

  const hopInfo = AWS_HOPS.find((h) => h.stepNum === activeHop) ?? AWS_HOPS[1]
  const hopReached = (n: number) => activeHop >= n
  const isCurrentSegment = (n: number) => activeHop === n
  const activeSpatialSpec = CLOUD_LAYERS.find((l) => l.id === (spatialLayer ?? 'ingress')) ?? CLOUD_LAYERS[0]
  const activeEvidence = showEvidenceInspector
    ? getNodeEvidence('three-tier-aws', hopInfo.id)
    : undefined

  return (
    <div ref={figureTopRef} className="flex flex-col gap-4">
      {/* Reworked Toolbar: One Mode Group + Focused Controls */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-2.5">
          {/* Unified Mode Selection Group */}
          <div
            className="inline-flex flex-wrap border border-[var(--paper-rule)] bg-[var(--paper-raised)]"
            role="group"
            aria-label="AWS diagram mode"
          >
            <button
              type="button"
              aria-pressed={mode === 'request'}
              onClick={() => switchMode('request')}
              className={`min-h-[44px] px-3.5 font-sans text-[13.5px] transition-colors duration-150 ${
                mode === 'request'
                  ? 'bg-[var(--paper-ink)] font-medium text-[var(--paper-raised)]'
                  : 'text-[var(--paper-ink)] hover:bg-[var(--paper-sunken)]'
              }`}
            >
              Request path
            </button>
            <span className="w-[1px] bg-[var(--paper-rule)]" aria-hidden="true" />
            <button
              type="button"
              aria-pressed={mode === 'infra'}
              onClick={() => switchMode('infra')}
              className={`min-h-[44px] px-3.5 font-sans text-[13.5px] transition-colors duration-150 ${
                mode === 'infra'
                  ? 'bg-[var(--paper-ink)] font-medium text-[var(--paper-raised)]'
                  : 'text-[var(--paper-ink)] hover:bg-[var(--paper-sunken)]'
              }`}
            >
              Infrastructure
            </button>
            {allowSimulation && (
              <>
                <span className="w-[1px] bg-[var(--paper-rule)]" aria-hidden="true" />
                <button
                  type="button"
                  aria-pressed={mode === 'simulate'}
                  onClick={() => switchMode('simulate')}
                  className={`min-h-[44px] px-3.5 font-sans text-[13.5px] transition-colors duration-150 ${
                    mode === 'simulate'
                      ? 'bg-[var(--vermilion-dark)] font-medium text-[var(--paper-raised)]'
                      : 'text-[var(--paper-ink)] hover:bg-[var(--paper-sunken)]'
                  }`}
                >
                  Simulate failure
                </button>
              </>
            )}
          </div>

          {/* Trace controls shown only in Request / Infrastructure modes */}
          {mode !== 'simulate' && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handlePlayPauseTrace}
                className="inline-flex min-h-[44px] min-w-[144px] items-center justify-center gap-2 bg-[var(--paper-ink)] px-4 font-sans text-[13.5px] font-medium text-[var(--paper-raised)] transition-colors duration-150 hover:bg-[var(--vermilion-dark)]"
              >
                {traceState === 'playing' ? (
                  <>
                    <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                    Pause trace
                  </>
                ) : traceState === 'paused' ? (
                  <>
                    <Play className="h-3.5 w-3.5" aria-hidden="true" />
                    Resume trace
                  </>
                ) : (
                  <>
                    <Play className="h-3.5 w-3.5" aria-hidden="true" />
                    Trace a request
                  </>
                )}
              </button>

              <div className="inline-flex items-center border border-[var(--paper-rule)] bg-[var(--paper-raised)]">
                <button
                  type="button"
                  onClick={() => stepHop(-1)}
                  className="inline-flex min-h-[42px] items-center gap-1 px-3 font-sans text-[13.5px] text-[var(--paper-ink)] transition-colors duration-150 hover:bg-[var(--paper-sunken)]"
                  aria-label="Previous request hop"
                >
                  <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                  Previous
                </button>
                <span className="h-5 w-[1px] bg-[var(--paper-rule)]" aria-hidden="true" />
                <button
                  type="button"
                  onClick={() => stepHop(1)}
                  className="inline-flex min-h-[42px] items-center gap-1 px-3 font-sans text-[13.5px] text-[var(--paper-ink)] transition-colors duration-150 hover:bg-[var(--paper-sunken)]"
                  aria-label="Next request hop"
                >
                  Next
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>

              <span className="px-1 font-sans text-[13px] text-[var(--paper-muted)]">
                Hop {hopInfo.stepNum} of {AWS_HOPS.length}
              </span>
            </div>
          )}
        </div>

        {/* Non-color boundary key (when not in simulation) */}
        {mode !== 'simulate' && (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-sans text-[12px] text-[var(--paper-muted)]">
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
        )}
      </div>

      {/* Simulation Mode vs Desktop Architectural Cutaway vs Phone Vertical Route */}
      {mode === 'simulate' && allowSimulation ? (
        <AwsFailureSimulation reducedMotion={effectiveReduced} />
      ) : isWide ? (
        <div className="border-y border-[var(--paper-rule)] bg-[var(--paper-raised)] px-3 py-4 sm:px-5">
          <svg
            viewBox="0 0 960 520"
            className="h-auto w-full select-none"
            role="img"
            aria-label="Full-width AWS VPC architectural cutaway showing Internet ingress, External ALB in public subnets, NGINX Web Tier across Availability Zones A and B, Internal ALB, Node.js App Tier, isolated Amazon RDS MySQL, and supporting CodePipeline/SSM/CloudWatch services."
          >
            <defs>
              <marker id="aws-req-arrow" markerWidth="7" markerHeight="7" refX="5.5" refY="3.5" orient="auto">
                <path d="M 0 0 L 7 3.5 L 0 7 z" fill="#FF6747" />
              </marker>
              <marker id="aws-dim-arrow" markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto">
                <path d="M 0 0 L 6 3 L 0 6 z" fill="#9D998F" />
              </marker>
              <pattern id="aws-iso-hatch" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                <line x1="0" y1="0" x2="0" y2="8" stroke="rgba(29,30,26,0.065)" strokeWidth="1.5" />
              </pattern>
            </defs>

            {/* VPC Perimeter Header */}
            <text x="18" y="23" fontFamily="IBM Plex Mono, monospace" fontSize="10" fontWeight="500" fill="#1D1E1A">
              {mode === 'infra'
                ? 'VPC · 192.168.0.0/16 · 8 SUBNETS · 2 AZs'
                : 'AMAZON VPC · MULTI-AZ TOPOLOGY'}
            </text>

            {/* ① Internet Ingress (outside VPC frame) */}
            <g
              role="button"
              tabIndex={0}
              aria-label="Hop 1: Internet Ingress via Internet Gateway"
              aria-pressed={activeHop === 1}
              onClick={() => selectHop(AWS_HOPS[0])}
              onKeyDown={(e) => handleSvgKeyDown(e, AWS_HOPS[0])}
              className="cursor-pointer focus:outline-none"
            >
              <rect
                x="312"
                y="4"
                width="168"
                height="28"
                fill={activeHop === 1 ? '#1D1E1A' : '#F2EFE7'}
                stroke={hopReached(1) ? '#FF6747' : '#1D1E1A'}
                strokeWidth={activeHop === 1 ? '2.2' : '1.5'}
              />
              <text
                x="396"
                y="22"
                textAnchor="middle"
                fontFamily="IBM Plex Sans, sans-serif"
                fontSize="11.5"
                fontWeight="600"
                fill={activeHop === 1 ? '#F2F0E9' : '#1D1E1A'}
              >
                1. Internet → IGW
              </text>
            </g>

            {/* Main VPC Perimeter (left 756px) + Supporting Out-of-band Rail (right 176px) */}
            <rect x="18" y="40" width="756" height="466" fill="#F2EFE7" stroke="#1D1E1A" strokeWidth="1.6" />

            {/* Two Availability Zone Columns (AZ-A & AZ-B) */}
            <rect x="32" y="52" width="356" height="442" fill="none" stroke="#D0CCC0" strokeWidth="1" />
            <text x="44" y="68" fontFamily="IBM Plex Mono, monospace" fontSize="9.5" fontWeight="500" fill="#56564E">
              AVAILABILITY ZONE A
            </text>

            <rect x="404" y="52" width="356" height="442" fill="none" stroke="#D0CCC0" strokeWidth="1" />
            <text x="748" y="68" textAnchor="end" fontFamily="IBM Plex Mono, monospace" fontSize="9.5" fontWeight="500" fill="#56564E">
              AVAILABILITY ZONE B
            </text>

            {/* ── BAND 1: PUBLIC SUBNETS ── */}
            <rect x="42" y="76" width="336" height="78" fill="#E9E5DA" stroke="#1D1E1A" strokeWidth="1.2" />
            <text x="52" y="92" fontFamily="IBM Plex Mono, monospace" fontSize="9" fill="#1D1E1A">
              {mode === 'infra' ? 'PUBLIC · 192.168.1.0/24 · NAT GW-A' : 'PUBLIC SUBNET'}
            </text>

            <rect x="414" y="76" width="336" height="78" fill="#E9E5DA" stroke="#1D1E1A" strokeWidth="1.2" />
            <text x="740" y="92" textAnchor="end" fontFamily="IBM Plex Mono, monospace" fontSize="9" fill="#1D1E1A">
              {mode === 'infra' ? 'PUBLIC · 192.168.2.0/24 · NAT GW-B' : 'PUBLIC SUBNET'}
            </text>

            {/* NAT Gateways revealed cleanly in infra mode */}
            {mode === 'infra' && (
              <g fontFamily="IBM Plex Mono, monospace" fontSize="8.5" fill="#56564E">
                <rect x="52" y="106" width="84" height="24" fill="#F2EFE7" stroke="#56564E" strokeWidth="1" />
                <text x="94" y="121" textAnchor="middle">NAT GW-A</text>
                <rect x="656" y="106" width="84" height="24" fill="#F2EFE7" stroke="#56564E" strokeWidth="1" />
                <text x="698" y="121" textAnchor="middle">NAT GW-B</text>
              </g>
            )}

            {/* ② External Application Load Balancer */}
            <g
              role="button"
              tabIndex={0}
              aria-label="Hop 2: External Application Load Balancer"
              aria-pressed={activeHop === 2}
              onClick={() => selectHop(AWS_HOPS[1])}
              onKeyDown={(e) => handleSvgKeyDown(e, AWS_HOPS[1])}
              className="cursor-pointer focus:outline-none"
            >
              <rect
                x="246"
                y="102"
                width="300"
                height="40"
                fill={activeHop === 2 ? '#1D1E1A' : '#F8F6F0'}
                stroke={hopReached(2) ? '#FF6747' : '#1D1E1A'}
                strokeWidth={activeHop === 2 ? '2.4' : hopReached(2) ? '1.9' : '1.3'}
              />
              <text
                x="396"
                y="126"
                textAnchor="middle"
                fontFamily="IBM Plex Sans, sans-serif"
                fontSize="12.5"
                fontWeight="600"
                fill={activeHop === 2 ? '#F2F0E9' : '#1D1E1A'}
              >
                2. External Application Load Balancer
              </text>
            </g>

            {/* ── BAND 2: PRIVATE WEB TIER ── */}
            <g
              role="button"
              tabIndex={0}
              aria-label="Hop 3: NGINX Web Tier across AZ-A and AZ-B"
              aria-pressed={activeHop === 3}
              onClick={() => selectHop(AWS_HOPS[2])}
              onKeyDown={(e) => handleSvgKeyDown(e, AWS_HOPS[2])}
              className="cursor-pointer focus:outline-none"
            >
              <rect
                x="42"
                y="170"
                width="336"
                height="84"
                fill="rgba(51, 87, 122, 0.06)"
                stroke="#33577A"
                strokeWidth="1.2"
                strokeDasharray="5 3"
              />
              <text x="52" y="186" fontFamily="IBM Plex Mono, monospace" fontSize="8.8" fill="#33577A">
                {mode === 'infra' ? 'WEB · 192.168.3.0/24 · ASG (1–4)' : 'WEB TIER · PRIVATE'}
              </text>

              <rect
                x="414"
                y="170"
                width="336"
                height="84"
                fill="rgba(51, 87, 122, 0.06)"
                stroke="#33577A"
                strokeWidth="1.2"
                strokeDasharray="5 3"
              />
              <text x="740" y="186" textAnchor="end" fontFamily="IBM Plex Mono, monospace" fontSize="8.8" fill="#33577A">
                {mode === 'infra' ? 'WEB · 192.168.4.0/24 · ASG (1–4)' : 'WEB TIER · PRIVATE'}
              </text>

              {[
                { x: 96, az: 'A' },
                { x: 472, az: 'B' },
              ].map(({ x, az }) => (
                <g key={az}>
                  <rect
                    x={x}
                    y="198"
                    width="224"
                    height="42"
                    fill={activeHop === 3 ? '#1D1E1A' : '#F8F6F0'}
                    stroke={hopReached(3) ? '#FF6747' : '#33577A'}
                    strokeWidth={activeHop === 3 ? '2.4' : hopReached(3) ? '1.8' : '1.2'}
                  />
                  <text
                    x={x + 112}
                    y="223"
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

            {/* ── BAND 3: INTERNAL ALB + PRIVATE APP TIER ── */}
            <g>
              <rect
                x="42"
                y="302"
                width="336"
                height="92"
                fill="rgba(51, 87, 122, 0.09)"
                stroke="#33577A"
                strokeWidth="1.2"
                strokeDasharray="5 3"
              />
              <text x="52" y="318" fontFamily="IBM Plex Mono, monospace" fontSize="8.8" fill="#33577A">
                {mode === 'infra' ? 'APP · 192.168.5.0/24 · :3200' : 'APP TIER · PRIVATE'}
              </text>

              <rect
                x="414"
                y="302"
                width="336"
                height="92"
                fill="rgba(51, 87, 122, 0.09)"
                stroke="#33577A"
                strokeWidth="1.2"
                strokeDasharray="5 3"
              />
              <text x="740" y="318" textAnchor="end" fontFamily="IBM Plex Mono, monospace" fontSize="8.8" fill="#33577A">
                {mode === 'infra' ? 'APP · 192.168.6.0/24 · :3200' : 'APP TIER · PRIVATE'}
              </text>

              {/* ④ Internal ALB cleanly between Web and App bands */}
              <g
                role="button"
                tabIndex={0}
                aria-label="Hop 4: Internal Application Load Balancer"
                aria-pressed={activeHop === 4}
                onClick={() => selectHop(AWS_HOPS[3])}
                onKeyDown={(e) => handleSvgKeyDown(e, AWS_HOPS[3])}
                className="cursor-pointer focus:outline-none"
              >
                <rect
                  x="266"
                  y="258"
                  width="260"
                  height="36"
                  fill={activeHop === 4 ? '#1D1E1A' : '#F8F6F0'}
                  stroke={hopReached(4) ? '#FF6747' : '#33577A'}
                  strokeWidth={activeHop === 4 ? '2.4' : hopReached(4) ? '1.8' : '1.3'}
                />
                <text
                  x="396"
                  y="280"
                  textAnchor="middle"
                  fontFamily="IBM Plex Sans, sans-serif"
                  fontSize="12"
                  fontWeight="600"
                  fill={activeHop === 4 ? '#F2F0E9' : '#1D1E1A'}
                >
                  4. Internal ALB (/api/*)
                </text>
              </g>

              {/* ⑤ Node.js App Tier */}
              <g
                role="button"
                tabIndex={0}
                aria-label="Hop 5: Node.js App Tier across AZ-A and AZ-B"
                aria-pressed={activeHop === 5}
                onClick={() => selectHop(AWS_HOPS[4])}
                onKeyDown={(e) => handleSvgKeyDown(e, AWS_HOPS[4])}
                className="cursor-pointer focus:outline-none"
              >
                {[
                  { x: 96, az: 'A' },
                  { x: 472, az: 'B' },
                ].map(({ x, az }) => (
                  <g key={az}>
                    <rect
                      x={x}
                      y="336"
                      width="224"
                      height="42"
                      fill={activeHop === 5 ? '#1D1E1A' : '#F8F6F0'}
                      stroke={hopReached(5) ? '#FF6747' : '#33577A'}
                      strokeWidth={activeHop === 5 ? '2.4' : hopReached(5) ? '1.8' : '1.2'}
                    />
                    <text
                      x={x + 112}
                      y="361"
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

            {/* ── BAND 4: ISOLATED DATABASE BOUNDARY ── */}
            <g
              role="button"
              tabIndex={0}
              aria-label="Hop 6: Isolated Amazon RDS MySQL database boundary"
              aria-pressed={activeHop === 6}
              onClick={() => selectHop(AWS_HOPS[5])}
              onKeyDown={(e) => handleSvgKeyDown(e, AWS_HOPS[5])}
              className="cursor-pointer focus:outline-none"
            >
              <rect x="42" y="408" width="336" height="72" fill="url(#aws-iso-hatch)" stroke="#1D1E1A" strokeWidth="1.5" />
              <rect x="46" y="412" width="328" height="64" fill="none" stroke="#1D1E1A" strokeWidth="0.7" />
              <text x="54" y="427" fontFamily="IBM Plex Mono, monospace" fontSize="9" fill="#1D1E1A">
                {mode === 'infra' ? 'ISOLATED · 192.168.7.0/24 · No IGW/NAT' : 'ISOLATED DB SUBNET'}
              </text>

              <rect x="414" y="408" width="336" height="72" fill="url(#aws-iso-hatch)" stroke="#1D1E1A" strokeWidth="1.5" />
              <rect x="418" y="412" width="328" height="64" fill="none" stroke="#1D1E1A" strokeWidth="0.7" />
              <text x="740" y="427" textAnchor="end" fontFamily="IBM Plex Mono, monospace" fontSize="9" fill="#1D1E1A">
                {mode === 'infra' ? 'ISOLATED · 192.168.8.0/24 · No IGW/NAT' : 'ISOLATED DB SUBNET'}
              </text>

              <rect
                x="216"
                y="434"
                width="360"
                height="36"
                fill={activeHop === 6 ? '#1D1E1A' : '#F8F6F0'}
                stroke={hopReached(6) ? '#FF6747' : '#1D1E1A'}
                strokeWidth={activeHop === 6 ? '2.4' : hopReached(6) ? '1.9' : '1.4'}
              />
              <text
                x="396"
                y="456"
                textAnchor="middle"
                fontFamily="IBM Plex Sans, sans-serif"
                fontSize="12"
                fontWeight="600"
                fill={activeHop === 6 ? '#F2F0E9' : '#1D1E1A'}
              >
                6. Amazon RDS MySQL (:3306 · App SG Only)
              </text>
            </g>

            {/* ── SUPPORTING OUT-OF-BAND INFRASTRUCTURE RAIL (same topology across modes) ── */}
            <g opacity={mode === 'infra' ? 1 : 0.62}>
              <rect
                x="788"
                y="40"
                width="156"
                height="466"
                fill={mode === 'infra' ? '#EAE6DB' : '#F2EFE7'}
                stroke={mode === 'infra' ? '#33577A' : '#D0CCC0'}
                strokeWidth="1.2"
                strokeDasharray="4 3"
              />
              <text x="800" y="62" fontFamily="IBM Plex Mono, monospace" fontSize="9.5" fontWeight="600" fill="#33577A">
                SUPPORTING SERVICES
              </text>

              {/* CodePipeline / CodeDeploy */}
              <rect x="800" y="84" width="132" height="106" fill="#F8F6F0" stroke="#56564E" strokeWidth="1.1" />
              <text x="810" y="103" fontFamily="IBM Plex Sans, sans-serif" fontSize="11.5" fontWeight="600" fill="#1D1E1A">
                AWS CI/CD
              </text>
              <text x="810" y="121" fontFamily="IBM Plex Mono, monospace" fontSize="8.5" fill="#56564E">
                CodePipeline
              </text>
              <text x="810" y="136" fontFamily="IBM Plex Mono, monospace" fontSize="8.5" fill="#56564E">
                CodeBuild (Node 20)
              </text>
              <text x="810" y="151" fontFamily="IBM Plex Mono, monospace" fontSize="8.5" fill="#56564E">
                Private S3 Artifacts
              </text>
              <text x="810" y="166" fontFamily="IBM Plex Mono, monospace" fontSize="8.5" fill="#56564E">
                CodeDeploy Agent
              </text>
              <line x1="800" y1="158" x2="754" y2="218" stroke="#56564E" strokeWidth="1" strokeDasharray="3 3" />
              <line x1="800" y1="176" x2="754" y2="348" stroke="#56564E" strokeWidth="1" strokeDasharray="3 3" />

              {/* SSM Parameter Store */}
              <rect x="800" y="218" width="132" height="84" fill="#F8F6F0" stroke="#33577A" strokeWidth="1.1" />
              <text x="810" y="238" fontFamily="IBM Plex Sans, sans-serif" fontSize="11.5" fontWeight="600" fill="#1D1E1A">
                SSM Store
              </text>
              <text x="810" y="256" fontFamily="IBM Plex Mono, monospace" fontSize="8.5" fill="#33577A">
                /nodeapp/db/*
              </text>
              <text x="810" y="272" fontFamily="IBM Plex Mono, monospace" fontSize="8.5" fill="#56564E">
                Resolved in CodeBuild
              </text>
              <text x="810" y="287" fontFamily="IBM Plex Mono, monospace" fontSize="8.5" fill="#56564E">
                No committed .env
              </text>

              {/* CloudWatch Logs */}
              <rect x="800" y="330" width="132" height="76" fill="#F8F6F0" stroke="#56564E" strokeWidth="1.1" />
              <text x="810" y="350" fontFamily="IBM Plex Sans, sans-serif" fontSize="11.5" fontWeight="600" fill="#1D1E1A">
                CloudWatch
              </text>
              <text x="810" y="368" fontFamily="IBM Plex Mono, monospace" fontSize="8.5" fill="#56564E">
                NGINX + App Logs
              </text>
              <text x="810" y="384" fontFamily="IBM Plex Mono, monospace" fontSize="8.5" fill="#56564E">
                EC2 Log Agent
              </text>

              {/* Security Group Chaining summary */}
              <rect x="800" y="426" width="132" height="62" fill="#F8F6F0" stroke="#1D1E1A" strokeWidth="1" />
              <text x="810" y="444" fontFamily="IBM Plex Sans, sans-serif" fontSize="11" fontWeight="600" fill="#1D1E1A">
                SG Chaining
              </text>
              <text x="810" y="460" fontFamily="IBM Plex Mono, monospace" fontSize="8" fill="#56564E">
                Ext → Web → Int ALB
              </text>
              <text x="810" y="473" fontFamily="IBM Plex Mono, monospace" fontSize="8" fill="#C43E22">
                → App → RDS :3306
              </text>
            </g>

            {/* ── PRIMARY REQUEST ROUTE (Full route always visible; active segment emphasized) ── */}
            <g fill="none" strokeLinecap="round" strokeLinejoin="round">
              {/* Segment 1->2: Internet -> External ALB */}
              <path
                d="M 396 32 L 396 97"
                stroke={hopReached(2) ? '#FF6747' : '#9D998F'}
                strokeWidth={isCurrentSegment(2) ? '3.8' : hopReached(2) ? '2.8' : '2.2'}
                markerEnd={hopReached(2) ? 'url(#aws-req-arrow)' : 'url(#aws-dim-arrow)'}
              />

              {/* Segment 2->3: External ALB -> Web Tier (AZ-A & AZ-B, routed clear of subnet labels) */}
              <path
                d="M 296 142 L 296 156 L 266 156 L 266 193"
                stroke={hopReached(3) ? '#FF6747' : '#9D998F'}
                strokeWidth={isCurrentSegment(3) ? '3.6' : hopReached(3) ? '2.6' : '2.1'}
                markerEnd={hopReached(3) ? 'url(#aws-req-arrow)' : 'url(#aws-dim-arrow)'}
              />
              <path
                d="M 496 142 L 496 156 L 526 156 L 526 193"
                stroke={hopReached(3) ? '#FF6747' : '#9D998F'}
                strokeWidth={isCurrentSegment(3) ? '3.6' : hopReached(3) ? '2.6' : '2.1'}
                markerEnd={hopReached(3) ? 'url(#aws-req-arrow)' : 'url(#aws-dim-arrow)'}
              />

              {/* Segment 3->4: Web Tier -> Internal ALB */}
              <path
                d="M 208 240 L 208 276 L 261 276"
                stroke={hopReached(4) ? '#FF6747' : '#9D998F'}
                strokeWidth={isCurrentSegment(4) ? '3.6' : hopReached(4) ? '2.6' : '2.1'}
                markerEnd={hopReached(4) ? 'url(#aws-req-arrow)' : 'url(#aws-dim-arrow)'}
              />
              <path
                d="M 584 240 L 584 276 L 531 276"
                stroke={hopReached(4) ? '#FF6747' : '#9D998F'}
                strokeWidth={isCurrentSegment(4) ? '3.6' : hopReached(4) ? '2.6' : '2.1'}
                markerEnd={hopReached(4) ? 'url(#aws-req-arrow)' : 'url(#aws-dim-arrow)'}
              />

              {/* Segment 4->5: Internal ALB -> App Tier (routed clear of subnet labels) */}
              <path
                d="M 332 294 L 332 316 L 266 316 L 266 331"
                stroke={hopReached(5) ? '#FF6747' : '#9D998F'}
                strokeWidth={isCurrentSegment(5) ? '3.6' : hopReached(5) ? '2.6' : '2.1'}
                markerEnd={hopReached(5) ? 'url(#aws-req-arrow)' : 'url(#aws-dim-arrow)'}
              />
              <path
                d="M 460 294 L 460 316 L 526 316 L 526 331"
                stroke={hopReached(5) ? '#FF6747' : '#9D998F'}
                strokeWidth={isCurrentSegment(5) ? '3.6' : hopReached(5) ? '2.6' : '2.1'}
                markerEnd={hopReached(5) ? 'url(#aws-req-arrow)' : 'url(#aws-dim-arrow)'}
              />

              {/* Segment 5->6: App Tier -> Isolated RDS */}
              <path
                d="M 266 378 L 266 429"
                stroke={hopReached(6) ? '#FF6747' : '#9D998F'}
                strokeWidth={isCurrentSegment(6) ? '3.6' : hopReached(6) ? '2.6' : '2.1'}
                markerEnd={hopReached(6) ? 'url(#aws-req-arrow)' : 'url(#aws-dim-arrow)'}
              />
              <path
                d="M 526 378 L 526 429"
                stroke={hopReached(6) ? '#FF6747' : '#9D998F'}
                strokeWidth={isCurrentSegment(6) ? '3.6' : hopReached(6) ? '2.6' : '2.1'}
                markerEnd={hopReached(6) ? 'url(#aws-req-arrow)' : 'url(#aws-dim-arrow)'}
              />
            </g>
          </svg>
        </div>
      ) : (
        /* Phone Vertical HTML Presentation: service names, zone cues, boundary & explanation inline */
        <div className="space-y-1.5" role="list" aria-label="AWS vertical request route">
          {AWS_HOPS.map((hop, idx) => {
            const isSel = activeHop === hop.stepNum
            const isDb = hop.id === 'rds'
            return (
              <div key={hop.id} role="listitem">
                <button
                  type="button"
                  onClick={() => selectHop(hop, true)}
                  aria-pressed={isSel}
                  className={`w-full border p-3.5 text-left transition-colors duration-150 ${
                    isSel
                      ? 'border-[var(--vermilion-dark)] bg-[var(--paper-ink)] text-[var(--paper-raised)]'
                      : isDb
                        ? 'border-2 border-[var(--paper-ink)] bg-[#EAE6DB] text-[var(--paper-ink)]'
                        : 'border-[var(--paper-rule)] bg-[var(--paper-raised)] text-[var(--paper-ink)]'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[10px]">
                    <span className={isSel ? 'text-[var(--vermilion)]' : 'text-[var(--vermilion-dark)]'}>
                      Hop {hop.stepNum} · {hop.boundaryType}
                    </span>
                    <span className={isSel ? 'text-[#D0CCC0]' : 'text-[var(--paper-muted)]'}>
                      {hop.zone}
                    </span>
                  </div>
                  <div className="mt-1 font-sans text-[16px] font-semibold leading-snug">
                    {hop.label}
                  </div>
                  {isDb && !isSel && (
                    <div className="mt-1 font-mono text-[11px] text-[var(--vermilion-dark)]">
                      Isolated boundary · No Internet Gateway or NAT route · Port 3306 from App SG only
                    </div>
                  )}
                  {(mode === 'infra' || isSel) && (
                    <div
                      className={`mt-1.5 text-[13.5px] leading-[1.5] ${
                        isSel ? 'text-[#DEDBD2]' : 'text-[var(--paper-muted)]'
                      }`}
                    >
                      {mode === 'infra' ? (
                        <p className="font-mono text-[11px]">{hop.infraSpec}</p>
                      ) : (
                        <p>{hop.detail}</p>
                      )}
                      {isSel && mode === 'infra' && <p className="mt-1">{hop.detail}</p>}
                      {isSel && (
                        <div className="mt-2.5 flex flex-wrap items-center gap-3" onClick={(e) => e.stopPropagation()}>
                          {showEvidenceInspector && activeEvidence && (
                            <button
                              ref={mobileEvidenceBtnRef}
                              type="button"
                              aria-expanded={evidenceOpen}
                              onClick={() => setEvidenceOpen((open) => !open)}
                              className="inline-flex min-h-[38px] items-center gap-1.5 border border-[var(--vermilion)] bg-[rgba(255,103,71,0.14)] px-3 font-sans text-[13px] font-medium text-[var(--warm-white)]"
                            >
                              <FileCode2 className="h-3.5 w-3.5" aria-hidden="true" />
                              {evidenceOpen ? 'Hide evidence' : activeEvidence.actionLabel}
                            </button>
                          )}
                          <a
                            href={hop.sourceUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 font-sans text-[13px] font-medium text-[var(--vermilion)] underline"
                          >
                            {hop.artifactLabel}
                            <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                          </a>
                        </div>
                      )}
                    </div>
                  )}
                </button>
                {isSel && showEvidenceInspector && evidenceOpen && activeEvidence && (
                  <NodeEvidencePanel
                    evidence={activeEvidence}
                    inlineCodeRenderer={(txt) => <InlineProse text={txt} />}
                    onClose={() => {
                      setEvidenceOpen(false)
                      mobileEvidenceBtnRef.current?.focus()
                    }}
                  />
                )}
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

      {/* Desktop Hop Readout, Inline Evidence Inspector & Infrastructure Details */}
      {mode !== 'simulate' && isWide && (
        <div className="border-l-2 border-[var(--vermilion-dark)] bg-[var(--paper-raised)] px-4 py-3.5">
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            <div className="min-h-[96px] lg:col-span-8" role="status" aria-live="polite">
              <div className="mb-1 flex flex-wrap items-baseline justify-between gap-2">
                <span className="font-sans text-[15.5px] font-semibold text-[var(--paper-ink)]">
                  {hopInfo.stepNum}. {hopInfo.label}
                </span>
                <span className="font-mono text-[11px] text-[var(--paper-muted)]">
                  {mode === 'infra' ? hopInfo.infraSpec : hopInfo.zone}
                </span>
              </div>
              <p className="max-w-[66ch] font-sans text-[15px] leading-[1.55] text-[var(--paper-muted)]">
                {hopInfo.detail}
              </p>
              <div className="mt-2.5 flex flex-wrap items-center gap-4">
                {showEvidenceInspector && activeEvidence && (
                  <button
                    ref={desktopEvidenceBtnRef}
                    type="button"
                    aria-expanded={evidenceOpen}
                    onClick={() => setEvidenceOpen((open) => !open)}
                    className="inline-flex min-h-[38px] items-center gap-1.5 border border-[var(--paper-ink)] bg-[var(--paper)] px-3.5 font-sans text-[13.5px] font-medium text-[var(--paper-ink)] transition-colors duration-150 hover:border-[var(--vermilion-dark)] hover:text-[var(--vermilion-dark)]"
                  >
                    <FileCode2 className="h-3.5 w-3.5" aria-hidden="true" />
                    {evidenceOpen ? 'Hide evidence' : activeEvidence.actionLabel}
                  </button>
                )}

                <a
                  href={hopInfo.sourceUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex min-h-[38px] items-center gap-1 font-sans text-[14px] font-medium text-[var(--steel-dark)] underline decoration-[var(--paper-rule)] underline-offset-4 hover:text-[var(--vermilion-dark)]"
                >
                  {hopInfo.artifactLabel}
                  <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                </a>

                {noteAnchorId &&
                  noteTitle &&
                  (hopInfo.id === noteRelatedNode || hopInfo.id === 'web' || hopInfo.id === 'external-alb') && (
                    <a
                      href={`#${noteAnchorId}`}
                      className="inline-flex min-h-[38px] items-center font-sans text-[13.5px] text-[var(--paper-muted)] underline decoration-[var(--paper-rule)] underline-offset-4 hover:text-[var(--paper-ink)]"
                    >
                      Engineering note: {noteTitle} ↓
                    </a>
                  )}
              </div>
            </div>

            <div className="border-l border-[var(--paper-rule)] pl-4 font-sans text-[13.5px] leading-[1.55] text-[var(--paper-muted)] lg:col-span-4">
              <div className="mb-1 font-medium text-[var(--paper-ink)]">
                {mode === 'infra' ? 'Supporting CI/CD & Secrets' : 'Infrastructure details'}
              </div>
              <p>
                {mode === 'infra'
                  ? 'Separate frontend/backend CodePipeline → CodeBuild → Private S3 → CodeDeploy flows; DB credentials resolved from SSM (/nodeapp/db/*); logs streamed to CloudWatch.'
                  : 'Switch to “Infrastructure” to view all 8 subnet CIDRs, NAT Gateways, Auto Scaling rules, and supporting CI/CD services.'}
              </p>
            </div>
          </div>

          {showEvidenceInspector && evidenceOpen && activeEvidence && (
            <NodeEvidencePanel
              evidence={activeEvidence}
              inlineCodeRenderer={(txt) => <InlineProse text={txt} />}
              onClose={() => {
                setEvidenceOpen(false)
                desktopEvidenceBtnRef.current?.focus()
              }}
            />
          )}
        </div>
      )}

      {/* Optional On-Demand Spatial 3D Model (static view at rest, choreographed assembly on opt-in) */}
      {showSpatialTrigger && mode !== 'simulate' && (
        <div className="border-t border-[var(--paper-rule)] pt-5">
          <div className="bg-[var(--ink-black)] p-4 text-[var(--warm-white)] sm:p-5">
            {!showSpatial ? (
              <div className="grid grid-cols-1 items-center gap-4 sm:grid-cols-12">
                <div className="h-[140px] sm:col-span-5 sm:h-[160px]">
                  <CloudModelPoster
                    isExploded={false}
                    selectedLayer={spatialLayer}
                    compact
                  />
                </div>
                <div className="sm:col-span-7">
                  <div className="font-mono text-[10.5px] uppercase tracking-[0.08em] text-[var(--ash-muted)]">
                    Conceptual 3D Inspection
                  </div>
                  <div className="mt-1 font-sans text-[16px] font-medium text-[var(--warm-white)]">
                    Three-layer spatial model (Ingress, Compute, Storage)
                  </div>
                  <p className="mt-1 font-sans text-[13.5px] leading-[1.5] text-[var(--ash-muted)]">
                    Separates the AWS architecture into an upper Ingress plate, dense Compute modules, and a heavy Storage tray. Selecting a layer highlights its node in the diagram above.
                  </p>
                  <button
                    type="button"
                    onClick={() => setShowSpatial(true)}
                    aria-expanded={false}
                    className="mt-3 inline-flex min-h-[42px] items-center gap-2 border border-[var(--vermilion)] bg-[rgba(255,103,71,0.12)] px-4 font-sans text-[13.5px] font-medium text-[var(--warm-white)] transition-colors duration-150 hover:bg-[var(--vermilion)] hover:text-[var(--ink-black)]"
                  >
                    <Box className="h-4 w-4" aria-hidden="true" />
                    View spatial model
                  </button>
                </div>
              </div>
            ) : (
              <div>
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2 font-sans text-[13px] text-[var(--ash-muted)]">
                  <div>
                    <span className="font-mono text-[10.5px] uppercase tracking-[0.08em] text-[var(--vermilion)]">
                      Conceptual Model
                    </span>
                    <span className="mx-2 text-[var(--graphite-edge)]">·</span>
                    <span>Drag to rotate, click or use 1–3 / arrow keys to inspect</span>
                  </div>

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
                      {spatialExploded ? 'Assemble layers' : 'Separate layers'}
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

                <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:items-center">
                  <div className="relative h-[270px] w-full sm:h-[360px] lg:col-span-8 lg:h-[400px]">
                    {effectiveReduced ? (
                      <CloudModelPoster
                        isExploded={spatialExploded}
                        selectedLayer={spatialLayer}
                        onSelectLayer={(l) => handleSpatialTraySelect(l)}
                        compact={!isWide}
                      />
                    ) : (
                      <Suspense
                        fallback={
                          <CloudModelPoster
                            isExploded={spatialExploded}
                            selectedLayer={spatialLayer}
                            onSelectLayer={(l) => handleSpatialTraySelect(l)}
                            compact={!isWide}
                          />
                        }
                      >
                        <LazyCloudModelScene
                          isExploded={spatialExploded}
                          selectedLayer={spatialLayer}
                          onSelectLayer={(l) => handleSpatialTraySelect(l)}
                          resetSignal={resetSignal}
                          playIntro={!effectiveReduced}
                          reducedMotion={effectiveReduced}
                          compact={!isWide}
                        />
                      </Suspense>
                    )}
                  </div>

                  {/* Three layers and descriptions always accessible in stable HTML */}
                  <div className="space-y-2.5 lg:col-span-4">
                    {CLOUD_LAYERS.map((layer) => {
                      const isActive = spatialLayer === layer.id
                      return (
                        <div
                          key={layer.id}
                          className={`border p-3 transition-colors duration-150 ${
                            isActive
                              ? 'border-[var(--vermilion)] bg-[var(--graphite)]'
                              : 'border-[var(--graphite-edge)] bg-[rgba(27,29,26,0.55)]'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <button
                              type="button"
                              onClick={() => handleSpatialTraySelect(layer.id)}
                              aria-pressed={isActive}
                              className="text-left font-sans text-[14px] font-semibold text-[var(--warm-white)] hover:text-[var(--vermilion)]"
                            >
                              <span className="mr-1.5 font-mono text-[11px] text-[var(--vermilion)]">
                                {layer.indexLabel}
                              </span>
                              {layer.label}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleSpatialTraySelect(layer.id, true)}
                              className="font-mono text-[10.5px] text-[var(--ash-muted)] underline underline-offset-4 hover:text-[var(--vermilion)]"
                            >
                              Locate in VPC ↑
                            </button>
                          </div>
                          <p className="mt-1 font-sans text-[12.5px] leading-[1.45] text-[var(--ash-muted)]">
                            {layer.detailRole}
                          </p>
                        </div>
                      )
                    })}

                    <div className="pt-1 font-mono text-[11px] text-[var(--ash-muted)]">
                      Active tray: <span className="text-[var(--warm-white)]">{activeSpatialSpec.label}</span> →{' '}
                      <span className="text-[var(--vermilion)]">{hopInfo.label}</span>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
