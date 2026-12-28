import {
  Component,
  Suspense,
  lazy,
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Box,
  Expand,
  Eye,
  FileCode2,
  Layers,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
  ZoomIn,
  ZoomOut,
} from 'lucide-react'
import { useMediaQuery } from '../../hooks/useMediaQuery'
import { usePrefersReducedMotion } from '../../hooks/useMotionPreferences'
import { getNodeEvidence } from '../../data/evidence'
import type {
  AwsSectionMode,
  AwsVpcSectionProps,
  CameraPresetId,
  CloudLayerId,
} from '../../types/portfolio'
import { CAMERA_PRESETS, CLOUD_LAYERS } from '../hero/modelConfig'
import { CloudModelPoster } from '../hero/CloudModelPoster'
import { InlineProse } from '../InlineProse'
import { AwsFailureSimulation } from './AwsFailureSimulation'
import { NodeEvidencePanel } from './NodeEvidencePanel'

const LazyCloudModelScene = lazy(() => import('../hero/CloudModelScene'))

export type { AwsSectionMode }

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
      'https://github.com/mayurpatil0708/Production-Grade-3-Tier-Web-Application-on-AWS-with-Full-CI-CD-Automation/blob/cd9af31fed647460a76e28ce7a2f5fb79549de29/README.md#-networking-design',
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
      'https://github.com/mayurpatil0708/Production-Grade-3-Tier-Web-Application-on-AWS-with-Full-CI-CD-Automation/tree/cd9af31fed647460a76e28ce7a2f5fb79549de29/Screenshots',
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
      'https://github.com/mayurpatil0708/Production-Grade-3-Tier-Web-Application-on-AWS-with-Full-CI-CD-Automation/blob/cd9af31fed647460a76e28ce7a2f5fb79549de29/web-tier-user-data.txt',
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
      'https://github.com/mayurpatil0708/Production-Grade-3-Tier-Web-Application-on-AWS-with-Full-CI-CD-Automation/blob/cd9af31fed647460a76e28ce7a2f5fb79549de29/web-tier-user-data.txt#L53-L80',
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
      'https://github.com/mayurpatil0708/Production-Grade-3-Tier-Web-Application-on-AWS-with-Full-CI-CD-Automation/blob/cd9af31fed647460a76e28ce7a2f5fb79549de29/backend/buildspec.yml',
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

function detectWebGLSupport(): boolean {
  if (typeof window === 'undefined' || typeof document === 'undefined') return false
  try {
    const canvas = document.createElement('canvas')
    return Boolean(
      window.WebGLRenderingContext &&
        (canvas.getContext('webgl2') || canvas.getContext('webgl') || canvas.getContext('experimental-webgl')),
    )
  } catch {
    return false
  }
}

class SceneErrorBoundary extends Component<
  { fallback: ReactNode; onError?: () => void; children: ReactNode },
  { hasError: boolean }
> {
  state = { hasError: false }

  static getDerivedStateFromError(): { hasError: boolean } {
    return { hasError: true }
  }

  componentDidCatch() {
    this.props.onError?.()
  }

  render() {
    if (this.state.hasError) return this.props.fallback
    return this.props.children
  }
}

const PRESET_LIST = Object.values(CAMERA_PRESETS)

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
  // Default to Hop 1 ('ingress') when selectedNode is omitted
  const initialHop = validSelectedHop?.stepNum ?? 1

  const safeInitialMode: AwsSectionMode =
    initialMode === 'simulate' && !allowSimulation ? 'request' : initialMode

  const [mode, setMode] = useState<AwsSectionMode>(safeInitialMode)
  const [activeHop, setActiveHop] = useState<number>(initialHop)
  const [traceState, setTraceState] = useState<'idle' | 'playing' | 'paused'>('idle')
  const [evidenceOpen, setEvidenceOpen] = useState<boolean>(initialEvidenceOpen)

  // Spatial Inspection state
  const [showSpatial, setShowSpatial] = useState(false)
  const [webglAvailable] = useState<boolean>(() => detectWebGLSupport())
  const [spatialViewMode, setSpatialViewMode] = useState<'3d' | '2d'>(() =>
    detectWebGLSupport() && !effectiveReduced ? '3d' : '2d',
  )
  const [spatialLayer, setSpatialLayer] = useState<CloudLayerId | null>(
    validSelectedHop?.spatialLayer ?? null,
  )
  const [spatialExploded, setSpatialExploded] = useState(false)
  const [spatialIsolated, setSpatialIsolated] = useState(false)
  const [cameraPreset, setCameraPreset] = useState<CameraPresetId>('isometric')
  const [zoomFactor, setZoomFactor] = useState<number>(1)
  const [resetSignal, setResetSignal] = useState(0)
  const [expandedOpen, setExpandedOpen] = useState(false)

  const timerRef = useRef<number | null>(null)
  const figureTopRef = useRef<HTMLDivElement>(null)
  const desktopEvidenceBtnRef = useRef<HTMLButtonElement>(null)
  const mobileEvidenceBtnRef = useRef<HTMLButtonElement>(null)
  const expandTriggerRef = useRef<HTMLButtonElement>(null)
  const expandedCloseBtnRef = useRef<HTMLButtonElement>(null)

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

  // Escape closes expanded spatial modal & restores focus
  useEffect(() => {
    if (!expandedOpen) return
    expandedCloseBtnRef.current?.focus()
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        setExpandedOpen(false)
        expandTriggerRef.current?.focus()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [expandedOpen])

  const clearTraceTimer = () => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current)
      timerRef.current = null
    }
  }

  useEffect(() => clearTraceTimer, [])

  const switchMode = (nextMode: AwsSectionMode) => {
    clearTraceTimer()
    setTraceState('idle')
    setMode(nextMode)
    onModeChange?.(nextMode)
  }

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
      const nextHop = AWS_HOPS[activeHop]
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
    onModeChange?.('request')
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

  const handleSpatialTraySelect = useCallback(
    (layer: CloudLayerId, jumpToDiagram = false) => {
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
    },
    [effectiveReduced, onSelectNode],
  )

  const handleZoomStep = (delta: number) => {
    setZoomFactor((prev) => {
      const next = Math.min(1.6, Math.max(0.7, Number((prev + delta).toFixed(2))))
      return next
    })
  }

  const handleResetSpatial = () => {
    setSpatialExploded(false)
    setSpatialIsolated(false)
    setCameraPreset('isometric')
    setZoomFactor(1)
    setSpatialLayer(null)
    setResetSignal((n) => n + 1)
  }

  const hopInfo = AWS_HOPS.find((h) => h.stepNum === activeHop) ?? AWS_HOPS[0]
  const hopReached = (n: number) => activeHop >= n
  const isCurrentSegment = (n: number) => activeHop === n
  const activeSpatialSpec =
    CLOUD_LAYERS.find((l) => l.id === (spatialLayer ?? 'ingress')) ?? CLOUD_LAYERS[0]
  const activeEvidence = showEvidenceInspector
    ? getNodeEvidence('three-tier-aws', hopInfo.id)
    : undefined

  const renderSpatialCanvas = (isModal: boolean) => {
    const posterFallback = (
      <CloudModelPoster
        isExploded={spatialExploded}
        isIsolated={spatialIsolated}
        cameraPreset={cameraPreset}
        zoomFactor={zoomFactor}
        selectedLayer={spatialLayer}
        onSelectLayer={(l) => handleSpatialTraySelect(l)}
        compact={!isWide && !isModal}
      />
    )

    if (spatialViewMode === '2d' || !webglAvailable || effectiveReduced) {
      return posterFallback
    }

    return (
      <SceneErrorBoundary
        fallback={posterFallback}
        onError={() => setSpatialViewMode('2d')}
      >
        <Suspense fallback={posterFallback}>
          <LazyCloudModelScene
            isExploded={spatialExploded}
            isIsolated={spatialIsolated}
            cameraPreset={cameraPreset}
            zoomFactor={zoomFactor}
            onZoomChange={(z) => setZoomFactor(Number(z.toFixed(2)))}
            selectedLayer={spatialLayer}
            onSelectLayer={(l) => handleSpatialTraySelect(l)}
            resetSignal={resetSignal}
            playIntro={!effectiveReduced}
            reducedMotion={effectiveReduced}
            compact={!isWide && !isModal}
          />
        </Suspense>
      </SceneErrorBoundary>
    )
  }

  const renderSpatialToolbar = (isModal: boolean) => (
    <div className="mb-3 flex flex-col gap-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2 font-sans text-[13px] text-[var(--text-secondary)]">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--accent-signal)]">
            Spatial Inspection
          </span>
          <span aria-hidden="true">·</span>
          <span>
            {spatialViewMode === '3d' && webglAvailable && !effectiveReduced
              ? 'Drag to orbit, pinch or use +/- to zoom, or press 1–3'
              : '2D architectural projection — click layers or press 1–3 / arrow keys'}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Explicit 3D / 2D Fallback Toggle */}
          <div
            className="inline-flex border border-[var(--border-hairline)] bg-[var(--bg-primary)]"
            role="group"
            aria-label="Spatial rendering mode"
          >
            <button
              type="button"
              disabled={!webglAvailable || effectiveReduced}
              aria-pressed={spatialViewMode === '3d' && webglAvailable && !effectiveReduced}
              onClick={() => setSpatialViewMode('3d')}
              className={`min-h-[44px] px-3 font-mono text-[11.5px] transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-45 ${
                spatialViewMode === '3d' && webglAvailable && !effectiveReduced
                  ? 'bg-[var(--accent-signal)] font-semibold text-[var(--accent-on-signal)]'
                  : 'text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]'
              }`}
            >
              3D View
            </button>
            <span className="w-[1px] bg-[var(--border-hairline)]" aria-hidden="true" />
            <button
              type="button"
              aria-pressed={spatialViewMode === '2d' || !webglAvailable || effectiveReduced}
              onClick={() => setSpatialViewMode('2d')}
              className={`min-h-[44px] px-3 font-mono text-[11.5px] transition-colors duration-150 ${
                spatialViewMode === '2d' || !webglAvailable || effectiveReduced
                  ? 'bg-[var(--accent-signal)] font-semibold text-[var(--accent-on-signal)]'
                  : 'text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]'
              }`}
            >
              2D Fallback
            </button>
          </div>

          {!isModal ? (
            <button
              ref={expandTriggerRef}
              type="button"
              onClick={() => setExpandedOpen(true)}
              className="inline-flex min-h-[44px] items-center gap-1.5 border border-[var(--border-hairline)] bg-[var(--bg-primary)] px-3 font-sans text-[12.5px] font-medium text-[var(--text-primary)] transition-colors duration-150 hover:border-[var(--accent-signal)] hover:text-[var(--accent-signal)]"
            >
              <Expand className="h-3.5 w-3.5" aria-hidden="true" />
              Expand view
            </button>
          ) : (
            <button
              ref={expandedCloseBtnRef}
              type="button"
              onClick={() => {
                setExpandedOpen(false)
                expandTriggerRef.current?.focus()
              }}
              className="inline-flex min-h-[44px] items-center gap-1.5 border border-[var(--border-hairline)] bg-[var(--bg-primary)] px-3.5 font-sans text-[12.5px] font-medium text-[var(--text-primary)] transition-colors duration-150 hover:border-[var(--accent-signal)] hover:text-[var(--accent-signal)]"
            >
              <Minimize2 className="h-3.5 w-3.5" aria-hidden="true" />
              Exit expanded
            </button>
          )}

          {!isModal && (
            <button
              type="button"
              onClick={() => setShowSpatial(false)}
              aria-expanded={true}
              className="inline-flex min-h-[44px] items-center border border-[var(--border-hairline)] bg-[var(--bg-primary)] px-3 font-sans text-[12.5px] text-[var(--text-primary)] hover:border-[var(--accent-signal)]"
            >
              Close
            </button>
          )}
        </div>
      </div>

      {/* Assembly, Isolation, Camera Presets, Zoom & Layer Select Controls */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setSpatialExploded((v) => !v)}
          aria-pressed={spatialExploded}
          className={`inline-flex min-h-[44px] items-center gap-1.5 border px-3 font-sans text-[12.5px] transition-colors duration-150 ${
            spatialExploded
              ? 'border-[var(--accent-signal)] bg-[var(--accent-signal)] font-semibold text-[var(--accent-on-signal)]'
              : 'border-[var(--border-hairline)] bg-[var(--bg-elevated)] text-[var(--text-primary)] hover:border-[var(--accent-signal)]'
          }`}
        >
          <Layers className="h-3.5 w-3.5" aria-hidden="true" />
          {spatialExploded ? 'Assemble layers' : 'Separate layers'}
        </button>

        <button
          type="button"
          onClick={() => setSpatialIsolated((v) => !v)}
          aria-pressed={spatialIsolated}
          className={`inline-flex min-h-[44px] items-center gap-1.5 border px-3 font-sans text-[12.5px] transition-colors duration-150 ${
            spatialIsolated
              ? 'border-[var(--accent-steel)] bg-[var(--accent-steel)] font-semibold text-[var(--bg-primary)]'
              : 'border-[var(--border-hairline)] bg-[var(--bg-elevated)] text-[var(--text-primary)] hover:border-[var(--accent-steel)]'
          }`}
        >
          <Eye className="h-3.5 w-3.5" aria-hidden="true" />
          {spatialIsolated ? 'Show all layers' : 'Isolate active layer'}
        </button>

        {/* Camera Presets */}
        <div
          className="inline-flex flex-wrap border border-[var(--border-hairline)] bg-[var(--bg-primary)]"
          role="group"
          aria-label="Camera presets"
        >
          {PRESET_LIST.map((preset, idx) => (
            <button
              key={preset.id}
              type="button"
              aria-pressed={cameraPreset === preset.id}
              onClick={() => {
                setCameraPreset(preset.id)
                if (preset.id === 'side') setSpatialExploded(true)
              }}
              className={`min-h-[44px] px-2.5 font-mono text-[11px] transition-colors duration-150 ${
                idx > 0 ? 'border-l border-[var(--border-hairline)]' : ''
              } ${
                cameraPreset === preset.id
                  ? 'bg-[var(--bg-elevated)] font-semibold text-[var(--accent-signal)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              {preset.label}
            </button>
          ))}
        </div>

        {/* Zoom - / + Buttons */}
        <div className="inline-flex items-center border border-[var(--border-hairline)] bg-[var(--bg-primary)]">
          <button
            type="button"
            onClick={() => handleZoomStep(-0.15)}
            aria-label="Zoom out spatial model"
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]"
          >
            <ZoomOut className="h-4 w-4" aria-hidden="true" />
          </button>
          <span className="border-x border-[var(--border-hairline)] px-2.5 font-mono text-[11px] text-[var(--text-secondary)]">
            {Math.round(zoomFactor * 100)}%
          </span>
          <button
            type="button"
            onClick={() => handleZoomStep(0.15)}
            aria-label="Zoom in spatial model"
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]"
          >
            <ZoomIn className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Layer selection pills */}
        {CLOUD_LAYERS.map((layer) => (
          <button
            key={layer.id}
            type="button"
            onClick={() => handleSpatialTraySelect(layer.id)}
            aria-pressed={spatialLayer === layer.id}
            className={`inline-flex min-h-[44px] items-center border px-3 font-sans text-[12.5px] transition-colors duration-150 ${
              spatialLayer === layer.id
                ? 'border-[var(--accent-signal)] bg-[var(--bg-elevated)] font-semibold text-[var(--accent-signal)]'
                : 'border-[var(--border-hairline)] bg-[var(--bg-primary)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            {layer.label}
          </button>
        ))}

        <button
          type="button"
          onClick={handleResetSpatial}
          className="inline-flex min-h-[44px] items-center gap-1.5 border border-[var(--border-hairline)] bg-[var(--bg-primary)] px-3 font-sans text-[12.5px] text-[var(--text-secondary)] hover:border-[var(--text-primary)] hover:text-[var(--text-primary)]"
          aria-label="Reset spatial model pose"
        >
          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
          Reset
        </button>
      </div>
    </div>
  )

  return (
    <div ref={figureTopRef} className="flex flex-col gap-4">
      {/* Mode Group + Focused Hop Controls */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-2.5">
          <div
            className="inline-flex flex-wrap border border-[var(--border-hairline)] bg-[var(--bg-surface)]"
            role="group"
            aria-label="AWS diagram mode"
          >
            <button
              type="button"
              aria-pressed={mode === 'request'}
              onClick={() => switchMode('request')}
              className={`min-h-[44px] px-3.5 font-sans text-[13.5px] transition-colors duration-150 ${
                mode === 'request'
                  ? 'bg-[var(--text-primary)] font-medium text-[var(--bg-primary)]'
                  : 'text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]'
              }`}
            >
              Request path
            </button>
            <span className="w-[1px] bg-[var(--border-hairline)]" aria-hidden="true" />
            <button
              type="button"
              aria-pressed={mode === 'infra'}
              onClick={() => switchMode('infra')}
              className={`min-h-[44px] px-3.5 font-sans text-[13.5px] transition-colors duration-150 ${
                mode === 'infra'
                  ? 'bg-[var(--text-primary)] font-medium text-[var(--bg-primary)]'
                  : 'text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]'
              }`}
            >
              Infrastructure
            </button>
            {allowSimulation && (
              <>
                <span className="w-[1px] bg-[var(--border-hairline)]" aria-hidden="true" />
                <button
                  type="button"
                  aria-pressed={mode === 'simulate'}
                  onClick={() => switchMode('simulate')}
                  className={`min-h-[44px] px-3.5 font-sans text-[13.5px] transition-colors duration-150 ${
                    mode === 'simulate'
                      ? 'bg-[var(--accent-signal)] font-semibold text-[var(--accent-on-signal)]'
                      : 'text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]'
                  }`}
                >
                  Simulate failure
                </button>
              </>
            )}
          </div>

          {mode !== 'simulate' && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handlePlayPauseTrace}
                className="inline-flex min-h-[44px] min-w-[144px] items-center justify-center gap-2 bg-[var(--accent-signal)] px-4 font-sans text-[13.5px] font-semibold text-[var(--accent-on-signal)] transition-opacity duration-150 hover:opacity-90"
              >
                {traceState === 'playing' ? (
                  <>
                    <Pause className="h-4 w-4" aria-hidden="true" />
                    Pause trace
                  </>
                ) : traceState === 'paused' ? (
                  <>
                    <Play className="h-4 w-4" aria-hidden="true" />
                    Resume trace
                  </>
                ) : (
                  <>
                    <Play className="h-4 w-4" aria-hidden="true" />
                    Trace a request
                  </>
                )}
              </button>

              <div className="inline-flex items-center border border-[var(--border-hairline)] bg-[var(--bg-surface)]">
                <button
                  type="button"
                  onClick={() => stepHop(-1)}
                  className="inline-flex min-h-[44px] items-center gap-1 px-3 font-sans text-[13.5px] text-[var(--text-primary)] transition-colors duration-150 hover:bg-[var(--bg-elevated)]"
                  aria-label="Previous request hop"
                >
                  <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                  Previous
                </button>
                <span className="h-6 w-[1px] bg-[var(--border-hairline)]" aria-hidden="true" />
                <button
                  type="button"
                  onClick={() => stepHop(1)}
                  className="inline-flex min-h-[44px] items-center gap-1 px-3 font-sans text-[13.5px] text-[var(--text-primary)] transition-colors duration-150 hover:bg-[var(--bg-elevated)]"
                  aria-label="Next request hop"
                >
                  Next
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>

              <span className="px-1 font-mono text-[12px] text-[var(--text-secondary)]">
                Hop {hopInfo.stepNum} of {AWS_HOPS.length}
              </span>
            </div>
          )}
        </div>

        {/* Non-color boundary key */}
        {mode !== 'simulate' && (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-sans text-[12px] text-[var(--text-secondary)]">
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block h-[2px] w-4 bg-[var(--text-primary)]" aria-hidden="true" />
              Public (IGW)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block w-4 border-t-2 border-dashed border-[var(--accent-steel)]" aria-hidden="true" />
              Private subnet
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block h-[4px] w-4 border-y border-[var(--text-primary)]" aria-hidden="true" />
              Isolated DB
            </span>
          </div>
        )}
      </div>

      {/* Simulation Mode vs Desktop Architectural Cutaway vs Phone Vertical Route */}
      {mode === 'simulate' && allowSimulation ? (
        <AwsFailureSimulation reducedMotion={effectiveReduced} />
      ) : isWide ? (
        <div className="border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-4 sm:px-5">
          <svg
            viewBox="0 0 980 536"
            className="h-auto w-full select-none"
            role="img"
            aria-label="Full-width AWS VPC architectural cutaway showing Internet ingress, External ALB in public subnets, NGINX Web Tier across Availability Zones A and B, Internal ALB, Node.js App Tier, isolated Amazon RDS MySQL, and supporting CodePipeline/SSM/CloudWatch services."
          >
            <defs>
              <marker id="aws-req-arrow" markerWidth="7" markerHeight="7" refX="5.5" refY="3.5" orient="auto">
                <path d="M 0 0 L 7 3.5 L 0 7 z" fill="var(--accent-signal-bright)" />
              </marker>
              <marker id="aws-dim-arrow" markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto">
                <path d="M 0 0 L 6 3 L 0 6 z" fill="var(--text-secondary)" />
              </marker>
              <pattern id="aws-iso-hatch" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                <line x1="0" y1="0" x2="0" y2="8" stroke="var(--border-hairline)" strokeWidth="1.5" />
              </pattern>
            </defs>

            {/* VPC Perimeter Header */}
            <text
              x="16"
              y="26"
              fontFamily="IBM Plex Mono, monospace"
              fontSize="11"
              fontWeight="600"
              fill="var(--text-primary)"
            >
              {mode === 'infra'
                ? 'VPC · 192.168.0.0/16 · 8 SUBNETS · 2 AZs'
                : 'AMAZON VPC · MULTI-AZ TOPOLOGY'}
            </text>

            {/* ① Internet Ingress (height >= 36px hit rect) */}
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
                x="304"
                y="2"
                width="184"
                height="36"
                fill={activeHop === 1 ? 'var(--bg-elevated)' : 'var(--bg-primary)'}
                stroke={activeHop === 1 || hopReached(1) ? 'var(--accent-signal)' : 'var(--text-primary)'}
                strokeWidth={activeHop === 1 ? '2.4' : '1.5'}
              />
              <text
                x="396"
                y="24"
                textAnchor="middle"
                fontFamily="IBM Plex Sans, sans-serif"
                fontSize="12"
                fontWeight="600"
                fill="var(--text-primary)"
              >
                1. Internet → IGW
              </text>
            </g>

            {/* Main VPC Perimeter */}
            <rect
              x="16"
              y="46"
              width="756"
              height="478"
              fill="var(--bg-primary)"
              stroke="var(--text-primary)"
              strokeWidth="1.6"
            />

            {/* Two Availability Zone Columns (AZ-A & AZ-B) */}
            <rect
              x="30"
              y="58"
              width="356"
              height="454"
              fill="none"
              stroke="var(--border-hairline)"
              strokeWidth="1.1"
            />
            <text
              x="42"
              y="74"
              fontFamily="IBM Plex Mono, monospace"
              fontSize="10.5"
              fontWeight="600"
              fill="var(--text-secondary)"
            >
              AVAILABILITY ZONE A
            </text>

            <rect
              x="402"
              y="58"
              width="356"
              height="454"
              fill="none"
              stroke="var(--border-hairline)"
              strokeWidth="1.1"
            />
            <text
              x="746"
              y="74"
              textAnchor="end"
              fontFamily="IBM Plex Mono, monospace"
              fontSize="10.5"
              fontWeight="600"
              fill="var(--text-secondary)"
            >
              AVAILABILITY ZONE B
            </text>

            {/* ── BAND 1: PUBLIC SUBNETS ── */}
            <rect
              x="40"
              y="82"
              width="336"
              height="82"
              fill="var(--bg-surface)"
              stroke="var(--text-primary)"
              strokeWidth="1.2"
            />
            <text
              x="50"
              y="99"
              fontFamily="IBM Plex Mono, monospace"
              fontSize="10.5"
              fill="var(--text-primary)"
            >
              {mode === 'infra' ? 'PUBLIC · 192.168.1.0/24 · NAT-A' : 'PUBLIC SUBNET'}
            </text>

            <rect
              x="412"
              y="82"
              width="336"
              height="82"
              fill="var(--bg-surface)"
              stroke="var(--text-primary)"
              strokeWidth="1.2"
            />
            <text
              x="738"
              y="99"
              textAnchor="end"
              fontFamily="IBM Plex Mono, monospace"
              fontSize="10.5"
              fill="var(--text-primary)"
            >
              {mode === 'infra' ? 'PUBLIC · 192.168.2.0/24 · NAT-B' : 'PUBLIC SUBNET'}
            </text>

            {mode === 'infra' && (
              <g fontFamily="IBM Plex Mono, monospace" fontSize="10.5" fill="var(--text-secondary)">
                <rect x="50" y="114" width="90" height="28" fill="var(--bg-elevated)" stroke="var(--text-secondary)" strokeWidth="1" />
                <text x="95" y="132" textAnchor="middle">NAT GW-A</text>
                <rect x="648" y="114" width="90" height="28" fill="var(--bg-elevated)" stroke="var(--text-secondary)" strokeWidth="1" />
                <text x="693" y="132" textAnchor="middle">NAT GW-B</text>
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
                x="240"
                y="110"
                width="312"
                height="44"
                fill={activeHop === 2 ? 'var(--bg-elevated)' : 'var(--bg-primary)'}
                stroke={hopReached(2) ? 'var(--accent-signal)' : 'var(--text-primary)'}
                strokeWidth={activeHop === 2 ? '2.5' : hopReached(2) ? '1.9' : '1.4'}
              />
              <text
                x="396"
                y="136"
                textAnchor="middle"
                fontFamily="IBM Plex Sans, sans-serif"
                fontSize="12.5"
                fontWeight="600"
                fill="var(--text-primary)"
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
                x="40"
                y="178"
                width="336"
                height="86"
                fill="var(--bg-surface)"
                stroke="var(--accent-steel)"
                strokeWidth="1.3"
                strokeDasharray="5 3"
              />
              <text x="50" y="196" fontFamily="IBM Plex Mono, monospace" fontSize="10.5" fill="var(--accent-steel)">
                {mode === 'infra' ? 'WEB · 192.168.3.0/24 · ASG (1–4)' : 'WEB TIER · PRIVATE'}
              </text>

              <rect
                x="412"
                y="178"
                width="336"
                height="86"
                fill="var(--bg-surface)"
                stroke="var(--accent-steel)"
                strokeWidth="1.3"
                strokeDasharray="5 3"
              />
              <text x="738" y="196" textAnchor="end" fontFamily="IBM Plex Mono, monospace" fontSize="10.5" fill="var(--accent-steel)">
                {mode === 'infra' ? 'WEB · 192.168.4.0/24 · ASG (1–4)' : 'WEB TIER · PRIVATE'}
              </text>

              {[
                { x: 96, az: 'A' },
                { x: 472, az: 'B' },
              ].map(({ x, az }) => (
                <g key={az}>
                  <rect
                    x={x}
                    y="208"
                    width="224"
                    height="44"
                    fill={activeHop === 3 ? 'var(--bg-elevated)' : 'var(--bg-primary)'}
                    stroke={hopReached(3) ? 'var(--accent-signal)' : 'var(--accent-steel)'}
                    strokeWidth={activeHop === 3 ? '2.5' : hopReached(3) ? '1.8' : '1.3'}
                  />
                  <text
                    x={x + 112}
                    y="234"
                    textAnchor="middle"
                    fontFamily="IBM Plex Sans, sans-serif"
                    fontSize="12"
                    fontWeight="600"
                    fill="var(--text-primary)"
                  >
                    3. NGINX Web Tier (AZ-{az})
                  </text>
                </g>
              ))}
            </g>

            {/* ── BAND 3: INTERNAL ALB + PRIVATE APP TIER ── */}
            <g>
              <rect
                x="40"
                y="314"
                width="336"
                height="92"
                fill="var(--bg-surface)"
                stroke="var(--accent-steel)"
                strokeWidth="1.3"
                strokeDasharray="5 3"
              />
              <text x="50" y="331" fontFamily="IBM Plex Mono, monospace" fontSize="10.5" fill="var(--accent-steel)">
                {mode === 'infra' ? 'APP · 192.168.5.0/24 · :3200' : 'APP TIER · PRIVATE'}
              </text>

              <rect
                x="412"
                y="314"
                width="336"
                height="92"
                fill="var(--bg-surface)"
                stroke="var(--accent-steel)"
                strokeWidth="1.3"
                strokeDasharray="5 3"
              />
              <text x="738" y="331" textAnchor="end" fontFamily="IBM Plex Mono, monospace" fontSize="10.5" fill="var(--accent-steel)">
                {mode === 'infra' ? 'APP · 192.168.6.0/24 · :3200' : 'APP TIER · PRIVATE'}
              </text>

              {/* ④ Internal ALB */}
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
                  x="262"
                  y="270"
                  width="268"
                  height="38"
                  fill={activeHop === 4 ? 'var(--bg-elevated)' : 'var(--bg-primary)'}
                  stroke={hopReached(4) ? 'var(--accent-signal)' : 'var(--accent-steel)'}
                  strokeWidth={activeHop === 4 ? '2.5' : hopReached(4) ? '1.8' : '1.4'}
                />
                <text
                  x="396"
                  y="293"
                  textAnchor="middle"
                  fontFamily="IBM Plex Sans, sans-serif"
                  fontSize="12"
                  fontWeight="600"
                  fill="var(--text-primary)"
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
                      y="348"
                      width="224"
                      height="44"
                      fill={activeHop === 5 ? 'var(--bg-elevated)' : 'var(--bg-primary)'}
                      stroke={hopReached(5) ? 'var(--accent-signal)' : 'var(--accent-steel)'}
                      strokeWidth={activeHop === 5 ? '2.5' : hopReached(5) ? '1.8' : '1.3'}
                    />
                    <text
                      x={x + 112}
                      y="374"
                      textAnchor="middle"
                      fontFamily="IBM Plex Sans, sans-serif"
                      fontSize="12"
                      fontWeight="600"
                      fill="var(--text-primary)"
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
              <rect x="40" y="422" width="336" height="78" fill="url(#aws-iso-hatch)" stroke="var(--text-primary)" strokeWidth="1.6" />
              <rect x="44" y="426" width="328" height="70" fill="none" stroke="var(--text-primary)" strokeWidth="0.8" />
              <text x="52" y="442" fontFamily="IBM Plex Mono, monospace" fontSize="10.5" fill="var(--text-primary)">
                {mode === 'infra' ? 'ISOLATED · 192.168.7.0/24' : 'ISOLATED DB SUBNET'}
              </text>

              <rect x="412" y="422" width="336" height="78" fill="url(#aws-iso-hatch)" stroke="var(--text-primary)" strokeWidth="1.6" />
              <rect x="416" y="426" width="328" height="70" fill="none" stroke="var(--text-primary)" strokeWidth="0.8" />
              <text x="738" y="442" textAnchor="end" fontFamily="IBM Plex Mono, monospace" fontSize="10.5" fill="var(--text-primary)">
                {mode === 'infra' ? 'ISOLATED · 192.168.8.0/24' : 'ISOLATED DB SUBNET'}
              </text>

              <rect
                x="208"
                y="450"
                width="376"
                height="40"
                fill={activeHop === 6 ? 'var(--bg-elevated)' : 'var(--bg-primary)'}
                stroke={hopReached(6) ? 'var(--accent-signal)' : 'var(--text-primary)'}
                strokeWidth={activeHop === 6 ? '2.5' : hopReached(6) ? '1.9' : '1.5'}
              />
              <text
                x="396"
                y="475"
                textAnchor="middle"
                fontFamily="IBM Plex Sans, sans-serif"
                fontSize="12.5"
                fontWeight="600"
                fill="var(--text-primary)"
              >
                6. Amazon RDS MySQL (:3306 · App SG Only)
              </text>
            </g>

            {/* ── SUPPORTING OUT-OF-BAND INFRASTRUCTURE RAIL (High Contrast >= 10.5px) ── */}
            <g opacity={mode === 'infra' ? 1 : 0.92}>
              <rect
                x="786"
                y="46"
                width="178"
                height="478"
                fill="var(--bg-primary)"
                stroke={mode === 'infra' ? 'var(--accent-steel)' : 'var(--border-hairline)'}
                strokeWidth="1.4"
                strokeDasharray="4 3"
              />
              <text
                x="798"
                y="68"
                fontFamily="IBM Plex Mono, monospace"
                fontSize="10.5"
                fontWeight="600"
                fill="var(--accent-steel)"
              >
                SUPPORTING SERVICES
              </text>

              {/* AWS CI/CD */}
              <rect x="798" y="84" width="154" height="108" fill="var(--bg-surface)" stroke="var(--border-hairline)" strokeWidth="1.2" />
              <text x="808" y="104" fontFamily="IBM Plex Sans, sans-serif" fontSize="12" fontWeight="600" fill="var(--text-primary)">
                AWS CI/CD
              </text>
              <text x="808" y="124" fontFamily="IBM Plex Mono, monospace" fontSize="10.5" fill="var(--text-secondary)">
                CodePipeline
              </text>
              <text x="808" y="141" fontFamily="IBM Plex Mono, monospace" fontSize="10.5" fill="var(--text-secondary)">
                CodeBuild (Node 20)
              </text>
              <text x="808" y="158" fontFamily="IBM Plex Mono, monospace" fontSize="10.5" fill="var(--text-secondary)">
                Private S3 Artifacts
              </text>
              <text x="808" y="175" fontFamily="IBM Plex Mono, monospace" fontSize="10.5" fill="var(--text-secondary)">
                CodeDeploy Agent
              </text>
              <line x1="798" y1="162" x2="754" y2="224" stroke="var(--text-secondary)" strokeWidth="1.1" strokeDasharray="3 3" />
              <line x1="798" y1="178" x2="754" y2="362" stroke="var(--text-secondary)" strokeWidth="1.1" strokeDasharray="3 3" />

              {/* SSM Parameter Store */}
              <rect x="798" y="210" width="154" height="92" fill="var(--bg-surface)" stroke="var(--accent-steel)" strokeWidth="1.2" />
              <text x="808" y="230" fontFamily="IBM Plex Sans, sans-serif" fontSize="12" fontWeight="600" fill="var(--text-primary)">
                SSM Store
              </text>
              <text x="808" y="250" fontFamily="IBM Plex Mono, monospace" fontSize="10.5" fill="var(--accent-steel)">
                /nodeapp/db/*
              </text>
              <text x="808" y="268" fontFamily="IBM Plex Mono, monospace" fontSize="10.5" fill="var(--text-secondary)">
                CodeBuild resolved
              </text>
              <text x="808" y="286" fontFamily="IBM Plex Mono, monospace" fontSize="10.5" fill="var(--text-secondary)">
                No committed .env
              </text>

              {/* CloudWatch Logs */}
              <rect x="798" y="320" width="154" height="84" fill="var(--bg-surface)" stroke="var(--border-hairline)" strokeWidth="1.2" />
              <text x="808" y="340" fontFamily="IBM Plex Sans, sans-serif" fontSize="12" fontWeight="600" fill="var(--text-primary)">
                CloudWatch
              </text>
              <text x="808" y="360" fontFamily="IBM Plex Mono, monospace" fontSize="10.5" fill="var(--text-secondary)">
                NGINX + App Logs
              </text>
              <text x="808" y="378" fontFamily="IBM Plex Mono, monospace" fontSize="10.5" fill="var(--text-secondary)">
                EC2 Log Agent
              </text>

              {/* Security Group Chaining summary */}
              <rect x="798" y="422" width="154" height="84" fill="var(--bg-surface)" stroke="var(--text-primary)" strokeWidth="1.1" />
              <text x="808" y="443" fontFamily="IBM Plex Sans, sans-serif" fontSize="12" fontWeight="600" fill="var(--text-primary)">
                SG Chaining
              </text>
              <text x="808" y="464" fontFamily="IBM Plex Mono, monospace" fontSize="10.5" fill="var(--text-secondary)">
                Ext → Web → Int ALB
              </text>
              <text x="808" y="484" fontFamily="IBM Plex Mono, monospace" fontSize="10.5" fontWeight="600" fill="var(--accent-signal)">
                → App → RDS :3306
              </text>
            </g>

            {/* ── PRIMARY REQUEST ROUTE ── */}
            <g fill="none" strokeLinecap="round" strokeLinejoin="round">
              <path
                d="M 396 38 L 396 105"
                stroke={hopReached(2) ? 'var(--accent-signal-bright)' : 'var(--text-secondary)'}
                strokeWidth={isCurrentSegment(2) ? '3.8' : hopReached(2) ? '2.8' : '2.2'}
                markerEnd={hopReached(2) ? 'url(#aws-req-arrow)' : 'url(#aws-dim-arrow)'}
              />

              <path
                d="M 296 154 L 296 168 L 266 168 L 266 203"
                stroke={hopReached(3) ? 'var(--accent-signal-bright)' : 'var(--text-secondary)'}
                strokeWidth={isCurrentSegment(3) ? '3.6' : hopReached(3) ? '2.6' : '2.1'}
                markerEnd={hopReached(3) ? 'url(#aws-req-arrow)' : 'url(#aws-dim-arrow)'}
              />
              <path
                d="M 496 154 L 496 168 L 526 168 L 526 203"
                stroke={hopReached(3) ? 'var(--accent-signal-bright)' : 'var(--text-secondary)'}
                strokeWidth={isCurrentSegment(3) ? '3.6' : hopReached(3) ? '2.6' : '2.1'}
                markerEnd={hopReached(3) ? 'url(#aws-req-arrow)' : 'url(#aws-dim-arrow)'}
              />

              <path
                d="M 208 252 L 208 289 L 257 289"
                stroke={hopReached(4) ? 'var(--accent-signal-bright)' : 'var(--text-secondary)'}
                strokeWidth={isCurrentSegment(4) ? '3.6' : hopReached(4) ? '2.6' : '2.1'}
                markerEnd={hopReached(4) ? 'url(#aws-req-arrow)' : 'url(#aws-dim-arrow)'}
              />
              <path
                d="M 584 252 L 584 289 L 535 289"
                stroke={hopReached(4) ? 'var(--accent-signal-bright)' : 'var(--text-secondary)'}
                strokeWidth={isCurrentSegment(4) ? '3.6' : hopReached(4) ? '2.6' : '2.1'}
                markerEnd={hopReached(4) ? 'url(#aws-req-arrow)' : 'url(#aws-dim-arrow)'}
              />

              <path
                d="M 332 308 L 332 329 L 266 329 L 266 343"
                stroke={hopReached(5) ? 'var(--accent-signal-bright)' : 'var(--text-secondary)'}
                strokeWidth={isCurrentSegment(5) ? '3.6' : hopReached(5) ? '2.6' : '2.1'}
                markerEnd={hopReached(5) ? 'url(#aws-req-arrow)' : 'url(#aws-dim-arrow)'}
              />
              <path
                d="M 460 308 L 460 329 L 526 329 L 526 343"
                stroke={hopReached(5) ? 'var(--accent-signal-bright)' : 'var(--text-secondary)'}
                strokeWidth={isCurrentSegment(5) ? '3.6' : hopReached(5) ? '2.6' : '2.1'}
                markerEnd={hopReached(5) ? 'url(#aws-req-arrow)' : 'url(#aws-dim-arrow)'}
              />

              <path
                d="M 266 392 L 266 445"
                stroke={hopReached(6) ? 'var(--accent-signal-bright)' : 'var(--text-secondary)'}
                strokeWidth={isCurrentSegment(6) ? '3.6' : hopReached(6) ? '2.6' : '2.1'}
                markerEnd={hopReached(6) ? 'url(#aws-req-arrow)' : 'url(#aws-dim-arrow)'}
              />
              <path
                d="M 526 392 L 526 445"
                stroke={hopReached(6) ? 'var(--accent-signal-bright)' : 'var(--text-secondary)'}
                strokeWidth={isCurrentSegment(6) ? '3.6' : hopReached(6) ? '2.6' : '2.1'}
                markerEnd={hopReached(6) ? 'url(#aws-req-arrow)' : 'url(#aws-dim-arrow)'}
              />
            </g>
          </svg>
        </div>
      ) : (
        /* Phone Vertical HTML Presentation */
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
                  className={`min-h-[44px] w-full border p-3.5 text-left transition-colors duration-150 ${
                    isSel
                      ? 'border-[var(--accent-signal)] bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                      : isDb
                        ? 'border-2 border-[var(--text-primary)] bg-[var(--bg-surface)] text-[var(--text-primary)]'
                        : 'border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-primary)]'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[10.5px]">
                    <span className="text-[var(--accent-signal)]">
                      Hop {hop.stepNum} · {hop.boundaryType}
                    </span>
                    <span className="text-[var(--text-secondary)]">
                      {hop.zone}
                    </span>
                  </div>
                  <div className="mt-1 font-sans text-[16px] font-semibold leading-snug">
                    {hop.label}
                  </div>
                  {isDb && !isSel && (
                    <div className="mt-1 font-mono text-[11px] text-[var(--accent-signal)]">
                      Isolated boundary · No Internet Gateway or NAT route · Port 3306 from App SG only
                    </div>
                  )}
                  {(mode === 'infra' || isSel) && (
                    <div className="mt-1.5 text-[13.5px] leading-[1.5] text-[var(--text-secondary)]">
                      {mode === 'infra' ? (
                        <p className="font-mono text-[11px] text-[var(--text-primary)]">{hop.infraSpec}</p>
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
                              className="inline-flex min-h-[44px] items-center gap-1.5 border border-[var(--accent-signal)] bg-[var(--bg-surface)] px-3.5 font-sans text-[13px] font-medium text-[var(--text-primary)]"
                            >
                              <FileCode2 className="h-4 w-4" aria-hidden="true" />
                              {evidenceOpen ? 'Hide evidence' : activeEvidence.actionLabel}
                            </button>
                          )}
                          <a
                            href={hop.sourceUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex min-h-[44px] items-center gap-1 font-sans text-[13.5px] font-medium text-[var(--accent-signal)] underline underline-offset-4"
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
                    onSelectNode={(nodeId) => {
                      const target = AWS_HOPS.find((h) => h.id === nodeId)
                      if (target) selectHop(target, true)
                    }}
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
                        hopReached(hop.stepNum + 1) ? 'text-[var(--accent-signal)]' : 'text-[var(--border-hairline)]'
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
        <div className="border-l-2 border-[var(--accent-signal)] bg-[var(--bg-surface)] px-4 py-3.5">
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            <div className="min-h-[96px] lg:col-span-8" role="status" aria-live="polite">
              <div className="mb-1 flex flex-wrap items-baseline justify-between gap-2">
                <span className="font-sans text-[15.5px] font-semibold text-[var(--text-primary)]">
                  {hopInfo.stepNum}. {hopInfo.label}
                </span>
                <span className="font-mono text-[11px] text-[var(--text-secondary)]">
                  {mode === 'infra' ? hopInfo.infraSpec : hopInfo.zone}
                </span>
              </div>
              <p className="max-w-[66ch] font-sans text-[15px] leading-[1.55] text-[var(--text-secondary)]">
                {hopInfo.detail}
              </p>
              <div className="mt-2.5 flex flex-wrap items-center gap-4">
                {showEvidenceInspector && activeEvidence && (
                  <button
                    ref={desktopEvidenceBtnRef}
                    type="button"
                    aria-expanded={evidenceOpen}
                    onClick={() => setEvidenceOpen((open) => !open)}
                    className="inline-flex min-h-[44px] items-center gap-1.5 border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-3.5 font-sans text-[13.5px] font-medium text-[var(--text-primary)] transition-colors duration-150 hover:border-[var(--accent-signal)] hover:text-[var(--accent-signal)]"
                  >
                    <FileCode2 className="h-4 w-4" aria-hidden="true" />
                    {evidenceOpen ? 'Hide evidence' : activeEvidence.actionLabel}
                  </button>
                )}

                <a
                  href={hopInfo.sourceUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex min-h-[44px] items-center gap-1 font-sans text-[14px] font-medium text-[var(--accent-steel)] underline decoration-[var(--border-hairline)] underline-offset-4 hover:text-[var(--accent-signal)]"
                >
                  {hopInfo.artifactLabel}
                  <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                </a>

                {noteAnchorId &&
                  noteTitle &&
                  (hopInfo.id === noteRelatedNode || hopInfo.id === 'web' || hopInfo.id === 'external-alb') && (
                    <a
                      href={`#${noteAnchorId}`}
                      className="inline-flex min-h-[44px] items-center font-sans text-[13.5px] text-[var(--text-secondary)] underline decoration-[var(--border-hairline)] underline-offset-4 hover:text-[var(--text-primary)]"
                    >
                      Engineering note: {noteTitle} ↓
                    </a>
                  )}
              </div>
            </div>

            <div className="border-l border-[var(--border-hairline)] pl-4 font-sans text-[13.5px] leading-[1.55] text-[var(--text-secondary)] lg:col-span-4">
              <div className="mb-1 font-medium text-[var(--text-primary)]">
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
              onSelectNode={(nodeId) => {
                const target = AWS_HOPS.find((h) => h.id === nodeId)
                if (target) selectHop(target, true)
              }}
              inlineCodeRenderer={(txt) => <InlineProse text={txt} />}
              onClose={() => {
                setEvidenceOpen(false)
                desktopEvidenceBtnRef.current?.focus()
              }}
            />
          )}
        </div>
      )}

      {/* Spatial Inspection (3D WebGL + 2D Fallback + Expanded View Modal) */}
      {showSpatialTrigger && mode !== 'simulate' && (
        <div className="border-t border-[var(--border-hairline)] pt-5">
          <div className="border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 text-[var(--text-primary)] sm:p-5">
            {!showSpatial ? (
              <div className="grid grid-cols-1 items-center gap-4 sm:grid-cols-12">
                <div className="h-[150px] bg-[var(--bg-primary)] sm:col-span-5 sm:h-[170px]">
                  <CloudModelPoster
                    isExploded={false}
                    isIsolated={false}
                    cameraPreset="isometric"
                    zoomFactor={1}
                    selectedLayer={spatialLayer}
                    compact
                  />
                </div>
                <div className="sm:col-span-7">
                  <div className="font-mono text-[10.5px] uppercase tracking-[0.08em] text-[var(--text-secondary)]">
                    Spatial Inspection · 3D &amp; 2D Fallback
                  </div>
                  <div className="mt-1 font-sans text-[16px] font-semibold text-[var(--text-primary)]">
                    Three-layer spatial model (Ingress, Compute, Storage)
                  </div>
                  <p className="mt-1 font-sans text-[13.5px] leading-[1.5] text-[var(--text-secondary)]">
                    Separates the AWS architecture into an upper Ingress plate, dense Compute modules, and an isolated Storage tray. Selecting a layer highlights its node in the VPC diagram above.
                  </p>
                  <button
                    type="button"
                    onClick={() => setShowSpatial(true)}
                    aria-expanded={false}
                    className="mt-3 inline-flex min-h-[44px] items-center gap-2 border border-[var(--accent-signal)] bg-[var(--bg-elevated)] px-4 font-sans text-[13.5px] font-medium text-[var(--text-primary)] transition-colors duration-150 hover:bg-[var(--accent-signal)] hover:text-[var(--accent-on-signal)]"
                  >
                    <Box className="h-4 w-4" aria-hidden="true" />
                    View spatial model
                  </button>
                </div>
              </div>
            ) : (
              <div>
                {renderSpatialToolbar(false)}

                <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:items-center">
                  <div className="relative h-[280px] w-full border border-[var(--border-hairline)] bg-[var(--bg-primary)] sm:h-[360px] lg:col-span-8 lg:h-[410px]">
                    {renderSpatialCanvas(false)}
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
                              ? 'border-[var(--accent-signal)] bg-[var(--bg-elevated)]'
                              : 'border-[var(--border-hairline)] bg-[var(--bg-primary)]'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <button
                              type="button"
                              onClick={() => handleSpatialTraySelect(layer.id)}
                              aria-pressed={isActive}
                              className="inline-flex min-h-[44px] items-center text-left font-sans text-[14px] font-semibold text-[var(--text-primary)] hover:text-[var(--accent-signal)]"
                            >
                              <span className="mr-1.5 font-mono text-[11px] text-[var(--accent-signal)]">
                                {layer.indexLabel}
                              </span>
                              {layer.label}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleSpatialTraySelect(layer.id, true)}
                              className="inline-flex min-h-[44px] items-center font-mono text-[11px] text-[var(--text-secondary)] underline underline-offset-4 hover:text-[var(--accent-signal)]"
                            >
                              Locate in VPC ↑
                            </button>
                          </div>
                          <p className="mt-1 font-sans text-[12.5px] leading-[1.45] text-[var(--text-secondary)]">
                            {layer.detailRole}
                          </p>
                        </div>
                      )
                    })}

                    <div className="pt-1 font-mono text-[11px] text-[var(--text-secondary)]">
                      Active tray:{' '}
                      <span className="text-[var(--text-primary)]">{activeSpatialSpec.label}</span> →{' '}
                      <span className="text-[var(--accent-signal)]">{hopInfo.label}</span>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Expanded Spatial Inspection Modal (Escape exits & restores focus) */}
      {expandedOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Expanded Three-layer AWS Spatial Model"
          className="fixed inset-0 z-50 flex flex-col bg-[var(--bg-primary)] p-4 sm:p-6"
        >
          <div className="mx-auto flex h-full w-full max-w-[1440px] flex-col gap-3">
            {renderSpatialToolbar(true)}
            <div className="relative min-h-0 flex-1 border border-[var(--border-hairline)] bg-[var(--bg-surface)]">
              {renderSpatialCanvas(true)}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
