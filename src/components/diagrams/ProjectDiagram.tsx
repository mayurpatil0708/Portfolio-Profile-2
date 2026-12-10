import type { ProjectRecord } from '../../data/projects'
import { PipelineSchematic } from './PipelineSchematic'
import { AwsVpcSection } from './AwsVpcSection'

interface ProjectDiagramProps {
  project: ProjectRecord
  reducedMotion: boolean
  selectedNode?: string
  onSelectNode?: (nodeId: string) => void
  showSpatialTrigger?: boolean
}

export function ProjectDiagram({
  project,
  reducedMotion,
  selectedNode,
  onSelectNode,
  showSpatialTrigger = true,
}: ProjectDiagramProps) {
  return (
    <figure className="m-0 flex flex-col gap-3">
      {project.diagramType === 'pipeline' ? (
        <PipelineSchematic
          reducedMotion={reducedMotion}
          selectedNode={selectedNode}
          onSelectNode={onSelectNode}
        />
      ) : (
        <AwsVpcSection
          reducedMotion={reducedMotion}
          selectedNode={selectedNode}
          onSelectNode={onSelectNode}
          showSpatialTrigger={showSpatialTrigger}
        />
      )}

      <figcaption className="max-w-[74ch] font-sans text-[14.5px] leading-[1.55] text-[var(--paper-muted)]">
        {project.architectureCaption}
      </figcaption>
      <p className="sr-only">{project.diagramAltText}</p>
    </figure>
  )
}
