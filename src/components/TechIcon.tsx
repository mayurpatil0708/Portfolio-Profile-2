import type { SimpleIcon } from 'simple-icons'
import {
  siAnsible,
  siDependencycheck,
  siDocker,
  siGithub,
  siGnubash,
  siGrafana,
  siJavascript,
  siJenkins,
  siKubernetes,
  siLinux,
  siNodedotjs,
  siOpenjdk,
  siPostman,
  siPrometheus,
  siReact,
  siSonarqubeserver,
  siTerraform,
  siTrivy,
  siTypescript,
} from 'simple-icons'
import type { TechSkillSpec } from '../types/portfolio'

const SIMPLE_ICON_MAP: Record<string, SimpleIcon> = {
  ansible: siAnsible,
  dependencycheck: siDependencycheck,
  docker: siDocker,
  github: siGithub,
  gnubash: siGnubash,
  grafana: siGrafana,
  javascript: siJavascript,
  jenkins: siJenkins,
  kubernetes: siKubernetes,
  linux: siLinux,
  nodedotjs: siNodedotjs,
  openjdk: siOpenjdk,
  postman: siPostman,
  prometheus: siPrometheus,
  react: siReact,
  sonarqubeserver: siSonarqubeserver,
  terraform: siTerraform,
  trivy: siTrivy,
  typescript: siTypescript,
}

export interface TechIconProps {
  iconSlug?: string
  fallbackGlyph: TechSkillSpec['fallbackGlyph']
  label?: string
  size?: number
  className?: string
}

function ArchitecturalGlyph({
  glyph,
  size,
  className,
}: {
  glyph: TechSkillSpec['fallbackGlyph']
  size: number
  className?: string
}) {
  const common = {
    width: size,
    height: size,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.75,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    className,
    'aria-hidden': true as const,
  }

  switch (glyph) {
    case 'cloud':
      return (
        <svg {...common}>
          <path d="M6.5 18.5h11.2a4.3 4.3 0 0 0 .8-8.52A5.5 5.5 0 0 0 7.7 8.4 3.9 3.9 0 0 0 6.5 18.5Z" />
          <path d="M9 14.5h6" />
        </svg>
      )
    case 'server':
      return (
        <svg {...common}>
          <rect x="3.5" y="4" width="17" height="6.5" rx="1.2" />
          <rect x="3.5" y="13.5" width="17" height="6.5" rx="1.2" />
          <circle cx="7" cy="7.25" r="0.8" fill="currentColor" stroke="none" />
          <circle cx="7" cy="16.75" r="0.8" fill="currentColor" stroke="none" />
          <path d="M11 7.25h6M11 16.75h6" />
        </svg>
      )
    case 'network':
      return (
        <svg {...common}>
          <rect x="9.5" y="3.5" width="5" height="4.5" rx="0.8" />
          <rect x="3" y="16" width="5" height="4.5" rx="0.8" />
          <rect x="16" y="16" width="5" height="4.5" rx="0.8" />
          <path d="M12 8v4M5.5 16v-2.5a1.5 1.5 0 0 1 1.5-1.5h10a1.5 1.5 0 0 1 1.5 1.5V16" />
        </svg>
      )
    case 'shield':
      return (
        <svg {...common}>
          <path d="M12 3.2 19 6v5.7c0 4.3-2.9 7.8-7 9.1-4.1-1.3-7-4.8-7-9.1V6l7-2.8Z" />
          <path d="m9.2 12.2 2 2 3.8-4" />
        </svg>
      )
    case 'terminal':
      return (
        <svg {...common}>
          <rect x="3.5" y="4.5" width="17" height="15" rx="1.5" />
          <path d="m7.5 9.5 3 2.5-3 2.5M12.5 14.5h4" />
        </svg>
      )
    case 'code':
      return (
        <svg {...common}>
          <path d="m8.5 7.5-4.5 4.5 4.5 4.5M15.5 7.5 20 12l-4.5 4.5M13.5 6l-3 12" />
        </svg>
      )
    case 'box':
      return (
        <svg {...common}>
          <path d="M12 3.2 19.5 7.5v9L12 20.8l-7.5-4.3v-9L12 3.2Z" />
          <path d="M4.5 7.5 12 11.8l7.5-4.3M12 11.8v9" />
        </svg>
      )
    case 'database':
      return (
        <svg {...common}>
          <ellipse cx="12" cy="6.2" rx="7.5" ry="2.7" />
          <path d="M4.5 6.2v5.8c0 1.49 3.36 2.7 7.5 2.7s7.5-1.21 7.5-2.7V6.2" />
          <path d="M4.5 12v5.8c0 1.49 3.36 2.7 7.5 2.7s7.5-1.21 7.5-2.7V12" />
        </svg>
      )
  }
}

export function TechIcon({
  iconSlug,
  fallbackGlyph,
  label,
  size = 18,
  className = '',
}: TechIconProps) {
  const icon = iconSlug ? SIMPLE_ICON_MAP[iconSlug] : undefined

  if (icon) {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="currentColor"
        className={className}
        aria-hidden="true"
        data-icon-source="simple-icons"
        data-icon-title={label ?? icon.title}
      >
        <path d={icon.path} />
      </svg>
    )
  }

  return <ArchitecturalGlyph glyph={fallbackGlyph} size={size} className={className} />
}
