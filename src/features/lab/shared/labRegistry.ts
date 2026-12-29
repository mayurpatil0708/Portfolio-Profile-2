import type { LabToolId, LabView } from '../../../types/portfolio.ts'

export type LabToolCategoryId = 'build' | 'operate' | 'design' | 'practice'

export type LabToolIconKey =
  | 'git-branch'
  | 'boxes'
  | 'terminal'
  | 'activity'
  | 'layers'
  | 'dollar-sign'
  | 'trophy'
  | 'network'

export interface LabToolCategory {
  id: LabToolCategoryId
  label: string
  shortLabel: string
  summary: string
}

export interface LabToolMeta {
  id: LabToolId
  route: string
  name: string
  shortName: string
  description: string
  category: LabToolCategoryId
  iconKey: LabToolIconKey
  keywords: string[]
  accentVar: string
  learningObjectives: string[]
  relatedProjectSlug?: 'devsecops-on-eks' | 'three-tier-aws'
  relatedProjectLabel?: string
  capabilities: string[]
}

export const LAB_TOOL_CATEGORIES: readonly LabToolCategory[] = [
  {
    id: 'build',
    label: 'Build & Deploy',
    shortLabel: 'Build',
    summary: 'Simulate CI/CD pipelines and roll workloads onto Kubernetes.',
  },
  {
    id: 'operate',
    label: 'Operate & Observe',
    shortLabel: 'Operate',
    summary: 'Inspect clusters through a browser shell and telemetry dashboard.',
  },
  {
    id: 'design',
    label: 'Design & Estimate',
    shortLabel: 'Design',
    summary: 'Compare AWS topologies and model illustrative monthly spend.',
  },
  {
    id: 'practice',
    label: 'Practice & Explore',
    shortLabel: 'Practice',
    summary: 'Complete validated scenarios and trace verified technical skills.',
  },
] as const

export const LAB_TOOL_REGISTRY: readonly LabToolMeta[] = [
  {
    id: 'pipeline',
    route: '/lab/pipeline',
    name: 'CI/CD Pipeline Simulator',
    shortName: 'CI/CD Pipeline',
    description:
      'Execute a 10-stage delivery graph with failure injection, logs, fixes, retries, and Deploy-to-Kubernetes handoff.',
    category: 'build',
    iconKey: 'git-branch',
    keywords: ['cicd', 'pipeline', 'jenkins', 'build', 'deploy', 'sonar', 'trivy', 'docker', 'release'],
    accentVar: 'var(--lab-vermilion)',
    learningObjectives: [
      'Distinguish enforcing quality gates from audit scan reports',
      'Diagnose and resolve build, dependency, and readiness failures',
      'Promote a passing artifact into the shared Kubernetes simulation',
    ],
    relatedProjectSlug: 'devsecops-on-eks',
    relatedProjectLabel: 'DevSecOps on Amazon EKS',
    capabilities: ['10-stage graph', '8 failure/recovery scenarios', 'Shared K8s deploy'],
  },
  {
    id: 'kubernetes',
    route: '/lab/kubernetes',
    name: 'Kubernetes Playground',
    shortName: 'Kubernetes',
    description:
      'Scale replicas, trigger pod deletions or failed readiness checks, run rolling updates, roll back, and inspect live YAML.',
    category: 'build',
    iconKey: 'boxes',
    keywords: ['kubernetes', 'k8s', 'pods', 'nodes', 'deployment', 'replicaset', 'yaml', 'rollout', 'scale'],
    accentVar: 'var(--lab-k8s-blue)',
    learningObjectives: [
      'Observe scheduler placement, capacity limits, and Pending pods',
      'Contrast pod deletion self-healing with readiness probe exclusion',
      'Control rolling updates with maxSurge, maxUnavailable, and rollback',
    ],
    relatedProjectSlug: 'devsecops-on-eks',
    relatedProjectLabel: 'DevSecOps on Amazon EKS',
    capabilities: ['Live cluster canvas', 'Synced YAML & events', 'kubectl bridge'],
  },
  {
    id: 'terminal',
    route: '/lab/terminal',
    name: 'Linux Terminal',
    shortName: 'Terminal',
    description:
      'Explore a safe virtual /home/mayur/ filesystem, text pipelines, and simulated kubectl commands linked to the live cluster.',
    category: 'operate',
    iconKey: 'terminal',
    keywords: ['linux', 'terminal', 'shell', 'bash', 'kubectl', 'cli', 'logs', 'grep', 'filesystem'],
    accentVar: 'var(--lab-healthy)',
    learningObjectives: [
      'Navigate virtual Linux directories and compose safe text pipelines',
      'Inspect deployments, logs, and resource metrics via simulated kubectl',
      'Verify live GUI synchronization across split-view sessions',
    ],
    capabilities: ['Allowlisted parser', 'Virtual filesystem', 'Split-view cluster'],
  },
  {
    id: 'monitoring',
    route: '/lab/monitoring',
    name: 'Monitoring Dashboard',
    shortName: 'Monitoring',
    description:
      'Track deterministic CPU, memory, RPS, error rate, latency, deployment markers, and alert acknowledge vs. resolve workflows.',
    category: 'operate',
    iconKey: 'activity',
    keywords: ['monitoring', 'observability', 'metrics', 'prometheus', 'grafana', 'alerts', 'cpu', 'latency'],
    accentVar: 'var(--lab-warning)',
    learningObjectives: [
      'Connect deployment rollouts and pod losses to latency and error spikes',
      'Distinguish alert acknowledgment from underlying condition recovery',
      'Export bounded simulation time series as JSON or CSV',
    ],
    relatedProjectSlug: 'devsecops-on-eks',
    relatedProjectLabel: 'DevSecOps on Amazon EKS',
    capabilities: ['Time-series SVG charts', 'Alert lifecycle', 'JSON / CSV export'],
  },
  {
    id: 'architecture',
    route: '/lab/architecture',
    name: 'Architecture Comparison',
    shortName: 'Architecture',
    description:
      'Compare two cloud topologies side by side under failure scenarios and send consistent service quantities to the Cost Estimator.',
    category: 'design',
    iconKey: 'layers',
    keywords: ['architecture', 'compare', 'aws', 'vpc', 'multi-az', 'serverless', 'eks', 'tradeoffs', 'az', 'terraform'],
    accentVar: 'var(--lab-k8s-blue)',
    learningObjectives: [
      'Evaluate single-instance, 3-tier AWS, HA, containerized, EKS, and serverless trade-offs',
      'Trace traffic impact during instance, DB, AZ, traffic, and deploy failures',
      'Hand off exact architecture configuration to cost modeling',
    ],
    relatedProjectSlug: 'three-tier-aws',
    relatedProjectLabel: 'Three-Tier AWS Architecture',
    capabilities: ['6 reference topologies', 'Failure path animation', 'Cost handoff'],
  },
  {
    id: 'aws-cost',
    route: '/lab/aws-cost',
    name: 'AWS Cost Estimator',
    shortName: 'AWS Cost',
    description:
      'Model illustrative monthly and annual AWS estimates with transparent formulas, budget comparison, A/B comparison, and exports.',
    category: 'design',
    iconKey: 'dollar-sign',
    keywords: ['aws', 'cost', 'pricing', 'estimator', 'budget', 'ec2', 'rds', 'eks', 'nat', 'finops'],
    accentVar: 'var(--lab-healthy)',
    learningObjectives: [
      'Inspect hourly vs. usage-based pricing formulas without double-counting',
      'Identify major spend drivers such as NAT Gateways, Multi-AZ RDS, and EKS',
      'Compare baseline vs. optimized architectures against a target budget',
    ],
    relatedProjectSlug: 'three-tier-aws',
    relatedProjectLabel: 'Three-Tier AWS Architecture',
    capabilities: ['Sample rate ledger', 'Formula inspector', 'JSON / CSV / print'],
  },
  {
    id: 'challenges',
    route: '/lab/challenges',
    name: 'DevOps Challenge Center',
    shortName: 'Challenges',
    description:
      'Tackle 20 state-validated engineering scenarios across Linux, Kubernetes, CI/CD, monitoring, architecture, and cloud cost.',
    category: 'practice',
    iconKey: 'trophy',
    keywords: ['challenges', 'exercises', 'practice', 'incidents', 'learning', 'quiz', 'scenarios', 'guided'],
    accentVar: 'var(--lab-vermilion)',
    learningObjectives: [
      'Validate understanding against actual simulation state and command history',
      'Practice inside isolated challenge sessions without losing workspace state',
      'Build cross-tool incident diagnosis and recovery fluency',
    ],
    capabilities: ['20 unified scenarios', 'Isolated sessions', 'Progressive hints'],
  },
  {
    id: 'technology',
    route: '/lab/technology',
    name: 'Technology Explorer',
    shortName: 'Technology',
    description:
      'Inspect verified portfolio technologies as an interactive relationship map or accessible categorized list linked to proof and Labs.',
    category: 'practice',
    iconKey: 'network',
    keywords: ['technology', 'skills', 'stack', 'constellation', 'map', 'tools', 'evidence', 'graph'],
    accentVar: 'var(--lab-v3)',
    learningObjectives: [
      'Trace dependencies from source control through CI/CD, containers, and telemetry',
      'Inspect verified evidence directly from both published projects',
      'Jump from any technology into its related Lab simulation',
    ],
    capabilities: ['Relationship map', 'Categorized list', 'Lab & evidence links'],
  },
] as const

export function isLabToolId(value: string): value is LabToolId {
  return LAB_TOOL_REGISTRY.some((tool) => tool.id === value)
}

export function getLabToolById(id: LabToolId): LabToolMeta {
  return LAB_TOOL_REGISTRY.find((tool) => tool.id === id) ?? LAB_TOOL_REGISTRY[0]
}

export function getLabRoute(view: LabView): string {
  if (view === 'home') return '/lab'
  return `/lab/${view}`
}

export function parseLabView(pathname: string): { view: LabView; invalidPath?: string } | null {
  const clean = pathname.replace(/\/+$/, '') || '/'
  if (clean === '/lab') return { view: 'home' }
  if (!clean.startsWith('/lab/')) return null
  const segment = clean.slice('/lab/'.length)
  if (LAB_TOOL_REGISTRY.some((tool) => tool.id === segment)) {
    return { view: segment as LabToolId }
  }
  return { view: 'home', invalidPath: clean }
}

export function getLabPageTitle(view: LabView, invalidPath?: string): string {
  if (invalidPath) return 'Lab route not found'
  if (view === 'home') return 'Engineering Lab'
  return getLabToolById(view).name
}
