import { Download, Printer } from 'lucide-react'
import type { ProjectRecord } from '../../data/projects'
import { PipelineSchematic } from './PipelineSchematic'
import { AwsVpcSection, type AwsSectionMode } from './AwsVpcSection'

interface ProjectDiagramProps {
  project: ProjectRecord
  reducedMotion: boolean
  selectedNode?: string
  onSelectNode?: (nodeId: string) => void
  showSpatialTrigger?: boolean
  allowSimulation?: boolean
  awsMode?: AwsSectionMode
  onAwsModeChange?: (mode: AwsSectionMode) => void
  showEvidenceInspector?: boolean
  initialEvidenceOpen?: boolean
  showSheetDownload?: boolean
  onOpenSheetView?: () => void
}

export function ProjectDiagram({
  project,
  reducedMotion,
  selectedNode,
  onSelectNode,
  showSpatialTrigger = true,
  allowSimulation = false,
  awsMode = 'request',
  onAwsModeChange,
  showEvidenceInspector = false,
  initialEvidenceOpen = false,
  showSheetDownload = false,
  onOpenSheetView,
}: ProjectDiagramProps) {
  return (
    <figure className="m-0 flex flex-col gap-3">
      {project.diagramType === 'pipeline' ? (
        <PipelineSchematic
          reducedMotion={reducedMotion}
          selectedNode={selectedNode}
          onSelectNode={onSelectNode}
          showEvidenceInspector={showEvidenceInspector}
          initialEvidenceOpen={initialEvidenceOpen}
          noteAnchorId={project.engineeringNote.anchorId}
          noteTitle={project.engineeringNote.title}
          noteRelatedNode={project.engineeringNote.relatedNode}
        />
      ) : (
        <AwsVpcSection
          reducedMotion={reducedMotion}
          selectedNode={selectedNode}
          onSelectNode={onSelectNode}
          showSpatialTrigger={showSpatialTrigger}
          allowSimulation={allowSimulation}
          initialMode={awsMode}
          onModeChange={onAwsModeChange}
          showEvidenceInspector={showEvidenceInspector}
          initialEvidenceOpen={initialEvidenceOpen}
          noteAnchorId={project.engineeringNote.anchorId}
          noteTitle={project.engineeringNote.title}
          noteRelatedNode={project.engineeringNote.relatedNode}
        />
      )}

      <div className="flex flex-wrap items-baseline justify-between gap-4">
        <figcaption className="max-w-[74ch] font-sans text-[14.5px] leading-[1.55] text-[var(--paper-muted)]">
          {project.architectureCaption}
        </figcaption>

        {showSheetDownload && project.slug === 'three-tier-aws' && (
          <div className="flex flex-wrap items-center gap-4">
            <a
              href="/Mayur-Patil-Three-Tier-AWS-Architecture.pdf"
              download="Mayur-Patil-Three-Tier-AWS-Architecture.pdf"
              className="inline-flex min-h-[38px] items-center gap-1.5 font-sans text-[13.5px] font-medium text-[var(--paper-ink)] underline decoration-[var(--paper-rule)] underline-offset-4 transition-colors duration-150 hover:text-[var(--vermilion-dark)] hover:decoration-[var(--vermilion-dark)]"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              Download architecture sheet
            </a>

            <a
              href="/work/three-tier-aws/sheet"
              onClick={(e) => {
                if (!onOpenSheetView || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return
                e.preventDefault()
                onOpenSheetView()
              }}
              className="inline-flex min-h-[38px] items-center gap-1.5 font-sans text-[13.5px] text-[var(--paper-muted)] underline decoration-[var(--paper-rule)] underline-offset-4 transition-colors duration-150 hover:text-[var(--paper-ink)]"
            >
              <Printer className="h-3.5 w-3.5" aria-hidden="true" />
              Print-friendly view
            </a>
          </div>
        )}
      </div>

      <p className="sr-only">{project.diagramAltText}</p>
    </figure>
  )
}
