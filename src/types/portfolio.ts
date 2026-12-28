import type { ProjectRecord } from '../data/projects'

export type ThemePreference = 'dark' | 'light' | 'system'
export type ResolvedTheme = 'dark' | 'light'
export type AwsSectionMode = 'request' | 'infra' | 'simulate'
export type CloudLayerId = 'ingress' | 'compute' | 'storage'
export type CameraPresetId = 'isometric' | 'top' | 'front' | 'side'

export type RouteState =
  | { kind: 'home' }
  | { kind: 'aws-sheet' }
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
  themePreference: ThemePreference
  onSetTheme: (pref: ThemePreference) => void
  email: string
  githubUrl: string
  linkedinUrl: string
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

export interface CredentialsShowcaseProps {
  reducedMotion: boolean
}

export interface AboutSectionProps {
  onOpenProject: OpenCaseStudyFn
  reducedMotion: boolean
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
