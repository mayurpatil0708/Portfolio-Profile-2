import type { ProjectRecord } from '../data/projects'

export type ThemePreference = 'dark' | 'light' | 'system'
export type ResolvedTheme = 'dark' | 'light'
export type AwsSectionMode = 'request' | 'infra' | 'simulate'
export type CloudLayerId = 'ingress' | 'compute' | 'storage'
export type CameraPresetId = 'isometric' | 'top' | 'front' | 'side'
export type LabView =
  | 'home'
  | 'kubernetes'
  | 'terminal'
  | 'pipeline'
  | 'monitoring'
  | 'aws-cost'
  | 'architecture'
  | 'challenges'
  | 'technology'

export type LabToolId = Exclude<LabView, 'home'>

export type LabActionType =
  | 'start-k8s-tour'
  | 'simulate-pod-recovery'
  | 'simulate-rolling-update'
  | 'reset-k8s'
  | 'explore-linux-commands'
  | 'run-pipeline'
  | 'start-journey'
  | 'start-recruiter-demo'
  | 'open-terraform'
  | 'open-incident-monitoring'

export type RouteState =
  | { kind: 'home' }
  | { kind: 'aws-sheet' }
  | { kind: 'not-found'; pathname: string }
  | {
      kind: 'lab'
      view: LabView
      invalidPath?: string
      demoMode?: 'recruiter'
      initialTab?: 'terraform'
      initialArchId?: string
    }
  | {
      kind: 'case-study'
      slug: string
      node?: string
      mode?: AwsSectionMode
      tourStep?: number
    }

export interface GuidedTourStep {
  stepNumber: number
  title: string
  summary: string
  targetNode: string
  awsMode?: AwsSectionMode
  openEvidence?: boolean
  scrollTarget: 'diagram' | 'note'
}

export interface TechCategorySpec {
  id:
    | 'cloud-infrastructure'
    | 'devops-automation'
    | 'containers'
    | 'security-monitoring'
    | 'systems'
    | 'programming'
  label: string
  accent: 'signal' | 'steel' | 'healthy'
  skills: string[]
}

export interface TechSkillSpec {
  id: string
  label: string
  categoryId: TechCategorySpec['id']
  iconSlug?: string // simple-icons slug when available
  fallbackGlyph: 'cloud' | 'server' | 'network' | 'shield' | 'terminal' | 'code' | 'box' | 'database'
  evidence: string
  sourceLabel: string
  targetProjectSlug?: 'devsecops-on-eks' | 'three-tier-aws'
  targetNode?: string
  targetHash?: string
  connections: string[] // skill IDs
}

export interface CloudModelProps {
  isExploded: boolean
  isIsolated: boolean
  cameraPreset: CameraPresetId
  zoomFactor: number
  onZoomChange?: (zoom: number) => void
  selectedLayer: CloudLayerId | null
  onSelectLayer: (layer: CloudLayerId) => void
  resetSignal: number
  playIntro: boolean
  onIntroComplete?: () => void
  reducedMotion: boolean
  compact: boolean
}

export interface CloudModelPosterProps {
  isExploded: boolean
  isIsolated?: boolean
  cameraPreset?: CameraPresetId
  zoomFactor?: number
  selectedLayer: CloudLayerId | null
  onSelectLayer?: (layer: CloudLayerId) => void
  compact?: boolean
  className?: string
}

export interface UseThemeReturn {
  preference: ThemePreference
  resolvedTheme: ResolvedTheme
  setTheme: (pref: ThemePreference) => void
  cycleTheme: () => void
}

export interface OpenCaseStudyOptions {
  node?: string
  initiatorKey?: string
  mode?: AwsSectionMode
  tourStep?: number
  hash?: string
}

export type OpenCaseStudyFn = (slug: string, options?: OpenCaseStudyOptions) => void

export interface NavbarProps {
  onNavigateHome: (sectionHash?: string) => void
  onOpenLab?: (view?: LabView) => void
  activeRouteKind?: RouteState['kind']
  themePreference: ThemePreference
  resolvedTheme: ResolvedTheme
  onSetTheme: (pref: ThemePreference) => void
  onCycleTheme: () => void
  onOpenCommandPalette: () => void
}

export interface CommandPaletteProps {
  isOpen: boolean
  onOpenChange: (open: boolean) => void
  onNavigateHome: (sectionHash?: string) => void
  onOpenCaseStudy: OpenCaseStudyFn
  onOpenAwsSheet: () => void
  onOpenLab?: (view?: LabView, action?: LabActionType) => void
  activeLabView?: LabView
  themePreference: ThemePreference
  onSetTheme: (pref: ThemePreference) => void
  email: string
  githubUrl: string
  linkedinUrl: string
}

export interface LabPreviewProps {
  onOpenLab: (view?: LabView, action?: LabActionType) => void
  reducedMotion: boolean
}

export interface LabLiveSummary {
  activeVersion: 'v1' | 'v2' | 'v3'
  readyReplicas: number
  desiredReplicas: number
  rolloutStatus: string
  latestPipelineStatus: string
  latestPipelineRelease?: string
  activeAlerts: number
  completedChallenges: number
  totalChallenges: number
}

export interface LabNavigationProps {
  activeView: LabView
  onSelectView: (view: LabView) => void
  onBackHome: () => void
  favorites?: LabToolId[]
  collapsed?: boolean
  onToggleCollapse?: () => void
}

export interface LabLayoutProps {
  activeView: LabView
  title: string
  subtitle: string
  contextSummary?: string
  onSelectView: (view: LabView, action?: LabActionType) => void
  onBackHome: () => void
  onOpenCommandPalette?: () => void
  onToggleTheme?: () => void
  resolvedTheme?: ResolvedTheme
  onToggleMotion?: () => void
  reducedMotion?: boolean
  onResetTool?: () => void
  resetLabel?: string
  relatedView?: LabToolId
  relatedLabel?: string
  focusMode?: boolean
  onToggleFocusMode?: () => void
  headerBanner?: import('react').ReactNode
  children: import('react').ReactNode
}

export interface LabHomeProps {
  onOpenView: (view: LabView, action?: LabActionType) => void
  onBackHome: () => void
  reducedMotion: boolean
  liveSummary?: LabLiveSummary
  lastOpenedTool?: LabToolId | null
  lastToolActivity?: Record<string, string>
  recentTools?: LabToolId[]
  favorites?: LabToolId[]
  onToggleFavorite?: (toolId: LabToolId) => void
  onResetSharedLab?: () => void
  onStartJourney?: (mode: 'recruiter' | 'engineer') => void
  journeyActive?: boolean
  journeyStep?: number
  onResumeJourney?: () => void
}

export interface LabRouteShellProps {
  view: LabView
  invalidPath?: string
  demoMode?: 'recruiter'
  initialTab?: 'terraform'
  initialArchId?: string
  pendingAction?: LabActionType
  onConsumePendingAction?: () => void
  onSelectView: (view: LabView, action?: LabActionType) => void
  onBackHome: () => void
  onNavigateHome: (sectionHash?: string) => void
  onOpenCaseStudy: OpenCaseStudyFn
  onSetTheme: (pref: ThemePreference) => void
  onCycleTheme?: () => void
  resolvedTheme?: ResolvedTheme
  onSetMotionMode: (mode: 'system' | 'full' | 'reduced') => void
  onOpenCommandPalette?: () => void
  reducedMotion: boolean
}

export interface SignalSpineProps {
  activeStageId?: string
  onNavigateSection: (hash: string) => void
}

export interface HeroCoverProps {
  playIntro: boolean
  onIntroComplete: () => void
  reducedMotion: boolean
  onNavigateSection: (hash: string) => void
  onOpenCaseStudy: OpenCaseStudyFn
}

export interface WorkIndexProps {
  onOpenCaseStudy: OpenCaseStudyFn
  reducedMotion: boolean
}

export interface TechConstellationProps {
  onOpenCaseStudy: OpenCaseStudyFn
  onNavigateSection: (hash: string) => void
  reducedMotion: boolean
}

export interface OtherCertsExpandRequest {
  seq: number
  focus: boolean
}

export interface CredentialsShowcaseProps {
  reducedMotion: boolean
  otherCertsExpandRequest?: OtherCertsExpandRequest | null
}

export interface AboutSectionProps {
  onOpenProject: OpenCaseStudyFn
  reducedMotion: boolean
  otherCertsExpandRequest?: OtherCertsExpandRequest | null
}

export interface ContactFooterProps {
  onBackToTop: () => void
  reducedMotion: boolean
}

export interface PipelineSchematicProps {
  reducedMotion: boolean
  selectedNode?: string
  onSelectNode?: (nodeId: string) => void
  showEvidenceInspector?: boolean
  initialEvidenceOpen?: boolean
  evidenceOpenNonce?: number
  noteAnchorId?: string
  noteTitle?: string
  noteRelatedNode?: string
}

export interface AwsVpcSectionProps {
  reducedMotion: boolean
  selectedNode?: string
  onSelectNode?: (nodeId: string) => void
  showSpatialTrigger?: boolean
  openSpatialNonce?: number
  onSpatialOpened?: () => void
  allowSimulation?: boolean
  initialMode?: AwsSectionMode
  onModeChange?: (mode: AwsSectionMode) => void
  showEvidenceInspector?: boolean
  initialEvidenceOpen?: boolean
  evidenceOpenNonce?: number
  noteAnchorId?: string
  noteTitle?: string
  noteRelatedNode?: string
}

export interface ProjectDiagramProps {
  project: ProjectRecord
  reducedMotion: boolean
  selectedNode?: string
  onSelectNode?: (nodeId: string) => void
  showSpatialTrigger?: boolean
  openSpatialNonce?: number
  onSpatialOpened?: () => void
  allowSimulation?: boolean
  awsMode?: AwsSectionMode
  onAwsModeChange?: (mode: AwsSectionMode) => void
  showEvidenceInspector?: boolean
  initialEvidenceOpen?: boolean
  evidenceOpenNonce?: number
  showSheetDownload?: boolean
  onOpenSheetView?: () => void
}

export interface CaseStudyPageProps {
  project: ProjectRecord
  selectedNode?: string
  initialAwsMode?: AwsSectionMode
  initialTourStep?: number
  openSpatialNonce?: number
  onSpatialOpened?: () => void
  onSelectNode: (nodeId: string) => void
  onChangeAwsMode: (mode: AwsSectionMode) => void
  onChangeTourStep: (step?: number) => void
  onBackToWork: () => void
  onOpenProject: OpenCaseStudyFn
  onOpenSheetView: () => void
  onGoContact: () => void
  reducedMotion: boolean
}
