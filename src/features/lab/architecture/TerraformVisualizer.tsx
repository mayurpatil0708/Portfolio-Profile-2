import { useMemo, useState } from 'react'
import { ExternalLink, List, Network, RotateCcw, ZoomIn, ZoomOut } from 'lucide-react'
import type { InfraArchId } from '../shared/labTypes'

const EKS_COMMIT_URL =
  'https://github.com/mayurpatil0708/devsecops-netflix/blob/1456f357eb4365960b82e7daefbe50775656fe4d'

interface TfResourceNode {
  id: string
  type: string
  name: string
  label: string
  x: number
  y: number
  purpose: string
  rationale: string
  costNote: string
  dependsOn: string[]
  runtimeTo: string[]
  verifiedExcerpt: string
  sourceLabel?: string
  sourceUrl?: string
  relatedArchId: InfraArchId
}

interface TfTopology {
  id: 'devsecops-eks' | 'three-tier-aws'
  title: string
  verified: boolean
  badge: string
  note: string
  resources: TfResourceNode[]
}

const TF_TOPOLOGIES: readonly TfTopology[] = [
  {
    id: 'devsecops-eks',
    title: 'DevSecOps on EKS (Verified repo Terraform)',
    verified: true,
    badge: 'Verified Terraform excerpt',
    note: 'Curated directly from EKS_TERRAFORM/ (main.tf, backend.tf, provider.tf) in devsecops-netflix (commit 1456f35).',
    resources: [
      {
        id: 'backend-s3',
        type: 'terraform_backend',
        name: 's3_backend',
        label: 'S3 State Backend',
        x: 60,
        y: 60,
        purpose: 'Stores remote Terraform state in ap-south-1 outside the Jenkins host.',
        rationale: 'Prevents state loss when ephemeral CI runners or EC2 hosts are replaced.',
        costNote: 'Standard S3 storage pennies/month for small state JSON files.',
        dependsOn: [],
        runtimeTo: [],
        verifiedExcerpt: `terraform {\n  backend "s3" {\n    region = "ap-south-1"\n    key    = "EKS/terraform.tfstate"\n  }\n}`,
        sourceLabel: 'EKS_TERRAFORM/backend.tf',
        sourceUrl: `${EKS_COMMIT_URL}/EKS_TERRAFORM/backend.tf`,
        relatedArchId: 'eks-kubernetes',
      },
      {
        id: 'data-vpc',
        type: 'data.aws_vpc',
        name: 'default',
        label: 'VPC (data lookup)',
        x: 290,
        y: 60,
        purpose: 'References the target AWS VPC where EKS control plane ENIs and nodes attach.',
        rationale: 'Keeps the starter EKS module compact by reusing an existing VPC lookup.',
        costNote: 'No extra hourly charge for the VPC itself.',
        dependsOn: ['backend-s3'],
        runtimeTo: ['data-subnets'],
        verifiedExcerpt: `data "aws_vpc" "default" {\n  default = true\n}`,
        sourceLabel: 'EKS_TERRAFORM/main.tf',
        sourceUrl: `${EKS_COMMIT_URL}/EKS_TERRAFORM/main.tf`,
        relatedArchId: 'eks-kubernetes',
      },
      {
        id: 'data-subnets',
        type: 'data.aws_subnets',
        name: 'public',
        label: 'Subnets (public)',
        x: 520,
        y: 60,
        purpose: 'Supplies subnet IDs across Availability Zones for EKS cluster placement.',
        rationale: 'Production hardening should move worker nodes to private subnets with NAT.',
        costNote: 'Subnets have no direct charge; cross-AZ traffic may incur transfer fees.',
        dependsOn: ['data-vpc'],
        runtimeTo: ['eks-cluster', 'node-group'],
        verifiedExcerpt: `data "aws_subnets" "public" {\n  filter {\n    name   = "vpc-id"\n    values = [data.aws_vpc.default.id]\n  }\n}`,
        sourceLabel: 'EKS_TERRAFORM/main.tf',
        sourceUrl: `${EKS_COMMIT_URL}/EKS_TERRAFORM/main.tf`,
        relatedArchId: 'eks-kubernetes',
      },
      {
        id: 'iam-cluster',
        type: 'aws_iam_role',
        name: 'eks_cluster_role',
        label: 'IAM Role (Cluster)',
        x: 60,
        y: 220,
        purpose: 'Grants EKS control plane permissions (AmazonEKSClusterPolicy).',
        rationale: 'Separates control-plane trust identity from worker EC2 node permissions.',
        costNote: 'IAM roles and policies are free.',
        dependsOn: ['backend-s3'],
        runtimeTo: ['eks-cluster'],
        verifiedExcerpt: `resource "aws_iam_role_policy_attachment" "cluster_policy" {\n  policy_arn = "arn:aws:iam::aws:policy/AmazonEKSClusterPolicy"\n  role       = aws_iam_role.example.name\n}`,
        sourceLabel: 'EKS_TERRAFORM/main.tf',
        sourceUrl: `${EKS_COMMIT_URL}/EKS_TERRAFORM/main.tf`,
        relatedArchId: 'eks-kubernetes',
      },
      {
        id: 'iam-node',
        type: 'aws_iam_role',
        name: 'node_group_role',
        label: 'IAM Role (Nodes)',
        x: 290,
        y: 220,
        purpose: 'Attaches WorkerNode, CNI, and ECR read-only policies to worker instances.',
        rationale: 'Allows pods to schedule and pull container images without static node keys.',
        costNote: 'IAM roles are free.',
        dependsOn: ['backend-s3'],
        runtimeTo: ['node-group'],
        verifiedExcerpt: `# Policies attached to Node-cloud IAM role:\n# - AmazonEKSWorkerNodePolicy\n# - AmazonEKS_CNI_Policy\n# - AmazonEC2ContainerRegistryReadOnly`,
        sourceLabel: 'EKS_TERRAFORM/main.tf',
        sourceUrl: `${EKS_COMMIT_URL}/EKS_TERRAFORM/main.tf`,
        relatedArchId: 'eks-kubernetes',
      },
      {
        id: 'eks-cluster',
        type: 'aws_eks_cluster',
        name: 'EKS_CLUSTER',
        label: 'EKS_CLUSTER',
        x: 520,
        y: 220,
        purpose: 'Managed Kubernetes control plane hosting netflix-app Deployment & Service.',
        rationale: 'Isolated in its own Terraform pipeline so app commits never mutate cluster state.',
        costNote: 'EKS control plane incurs a fixed hourly fee (~$0.10/hr illustrative baseline).',
        dependsOn: ['iam-cluster', 'data-subnets'],
        runtimeTo: ['node-group'],
        verifiedExcerpt: `resource "aws_eks_cluster" "eks" {\n  name     = "EKS_CLUSTER"\n  role_arn = aws_iam_role.example.arn\n  vpc_config {\n    subnet_ids = data.aws_subnets.public.ids\n  }\n}`,
        sourceLabel: 'EKS_TERRAFORM/main.tf',
        sourceUrl: `${EKS_COMMIT_URL}/EKS_TERRAFORM/main.tf`,
        relatedArchId: 'eks-kubernetes',
      },
      {
        id: 'node-group',
        type: 'aws_eks_node_group',
        name: 'Node-cloud',
        label: 'Node-cloud (t2.medium)',
        x: 750,
        y: 220,
        purpose: 'Managed worker node group running 2-replica netflix-app pods (min 1, max 2).',
        rationale: 'Managed node groups simplify AMI updates and ASG lifecycle hooks.',
        costNote: 'Billed per EC2 worker instance hour plus attached EBS volumes.',
        dependsOn: ['eks-cluster', 'iam-node', 'data-subnets'],
        runtimeTo: [],
        verifiedExcerpt: `resource "aws_eks_node_group" "node" {\n  cluster_name    = aws_eks_cluster.eks.name\n  node_group_name = "Node-cloud"\n  instance_types  = ["t2.medium"]\n  scaling_config { desired_size = 1, max_size = 2, min_size = 1 }\n}`,
        sourceLabel: 'EKS_TERRAFORM/main.tf',
        sourceUrl: `${EKS_COMMIT_URL}/EKS_TERRAFORM/main.tf`,
        relatedArchId: 'eks-kubernetes',
      },
    ],
  },
  {
    id: 'three-tier-aws',
    title: 'Three-tier AWS VPC (Illustrative Terraform example)',
    verified: false,
    badge: 'Illustrative Terraform example',
    note: 'The Three-tier AWS project was built in AWS Console & CodePipeline (not Terraform). This graph is an illustrative HCL equivalent matching the documented 192.168.0.0/16 8-subnet design.',
    resources: [
      {
        id: 'vpc',
        type: 'aws_vpc',
        name: 'three_tier',
        label: 'VPC 192.168.0.0/16',
        x: 60,
        y: 60,
        purpose: 'Isolated virtual network enclosing 8 /24 subnets across 2 Availability Zones.',
        rationale: 'Prevents unintended cross-tier routing and allows strict SG chaining.',
        costNote: 'Free resource.',
        dependsOn: [],
        runtimeTo: ['igw', 'pub-sub', 'priv-web', 'priv-app', 'iso-db'],
        verifiedExcerpt: `# Illustrative Terraform example (not from repo)\nresource "aws_vpc" "three_tier" {\n  cidr_block = "192.168.0.0/16"\n}`,
        relatedArchId: 'three-tier-aws',
      },
      {
        id: 'igw',
        type: 'aws_internet_gateway',
        name: 'igw',
        label: 'Internet Gateway',
        x: 290,
        y: 60,
        purpose: 'Provides inbound/outbound internet path strictly for public subnets.',
        rationale: 'Never attached to private or isolated DB route tables.',
        costNote: 'Free; data transfer billed separately.',
        dependsOn: ['vpc'],
        runtimeTo: ['pub-sub', 'ext-alb'],
        verifiedExcerpt: `# Illustrative Terraform example\nresource "aws_internet_gateway" "igw" {\n  vpc_id = aws_vpc.three_tier.id\n}`,
        relatedArchId: 'three-tier-aws',
      },
      {
        id: 'pub-sub',
        type: 'aws_subnet',
        name: 'public_az_a_b',
        label: 'Public Subnets (2×)',
        x: 520,
        y: 60,
        purpose: 'Hosts External ALB and NAT Gateways (192.168.1.0/24, 192.168.2.0/24).',
        rationale: 'Limits public IP exposure strictly to edge load balancers and NAT.',
        costNote: 'Free resource.',
        dependsOn: ['vpc'],
        runtimeTo: ['nat', 'ext-alb'],
        verifiedExcerpt: `# Illustrative Terraform example\n# Public: 192.168.1.0/24 (AZ-a), 192.168.2.0/24 (AZ-b)`,
        relatedArchId: 'three-tier-aws',
      },
      {
        id: 'nat',
        type: 'aws_nat_gateway',
        name: 'nat_gw',
        label: 'NAT Gateways',
        x: 750,
        y: 60,
        purpose: 'Outbound-only package/agent internet access for private Web & App EC2s.',
        rationale: 'Blocks unsolicited inbound traffic from the public internet.',
        costNote: 'Hourly fee per NAT Gateway plus per-GB data processing.',
        dependsOn: ['pub-sub', 'igw'],
        runtimeTo: [],
        verifiedExcerpt: `# Illustrative Terraform example\n# One NAT GW per AZ removes cross-AZ single point of failure`,
        relatedArchId: 'three-tier-aws',
      },
      {
        id: 'ext-alb',
        type: 'aws_lb',
        name: 'external_alb',
        label: 'External ALB',
        x: 60,
        y: 220,
        purpose: 'Terminates public HTTP/HTTPS traffic and forwards to private Web Tier ASG.',
        rationale: 'Decouples public edge from auto-scaled NGINX instances.',
        costNote: 'Hourly ALB base charge plus LCU usage.',
        dependsOn: ['pub-sub', 'igw'],
        runtimeTo: ['priv-web'],
        verifiedExcerpt: `# Illustrative Terraform example\nresource "aws_lb" "external" {\n  internal = false\n  load_balancer_type = "application"\n}`,
        relatedArchId: 'three-tier-aws',
      },
      {
        id: 'priv-web',
        type: 'aws_autoscaling_group',
        name: 'web_tier',
        label: 'Web Tier EC2 / NGINX',
        x: 290,
        y: 220,
        purpose: 'Private subnets (192.168.3–4.0/24) serving React UI & proxying /api/.',
        rationale: 'Chained SG accepts traffic only from External ALB.',
        costNote: 'Billed per running EC2 instance (Min 1 / Desired 2 / Max 4).',
        dependsOn: ['vpc', 'nat'],
        runtimeTo: ['int-alb'],
        verifiedExcerpt: `# Illustrative Terraform example\n# SG ingress: 80 from external_alb SG only`,
        relatedArchId: 'three-tier-aws',
      },
      {
        id: 'int-alb',
        type: 'aws_lb',
        name: 'internal_alb',
        label: 'Internal ALB',
        x: 520,
        y: 220,
        purpose: 'Internal load balancer routing /api/ requests to private Node.js App Tier.',
        rationale: 'Keeps API endpoints unreachable from the public internet.',
        costNote: 'Hourly ALB base charge plus LCU usage.',
        dependsOn: ['priv-web'],
        runtimeTo: ['priv-app'],
        verifiedExcerpt: `# Illustrative Terraform example\nresource "aws_lb" "internal" {\n  internal = true\n}`,
        relatedArchId: 'three-tier-aws',
      },
      {
        id: 'priv-app',
        type: 'aws_autoscaling_group',
        name: 'app_tier',
        label: 'App Tier EC2 / Node.js',
        x: 750,
        y: 220,
        purpose: 'Private subnets (192.168.5–6.0/24) running Express API (:3200).',
        rationale: 'Isolated SG accepts only Internal ALB traffic and calls RDS :3306.',
        costNote: 'Billed per running EC2 instance.',
        dependsOn: ['vpc', 'nat'],
        runtimeTo: ['iso-db'],
        verifiedExcerpt: `# Illustrative Terraform example\n# Reads /nodeapp/db/* from SSM Parameter Store`,
        relatedArchId: 'three-tier-aws',
      },
      {
        id: 'iso-db',
        type: 'aws_db_instance',
        name: 'rds_mysql',
        label: 'RDS MySQL (Isolated)',
        x: 520,
        y: 365,
        purpose: 'Isolated DB subnets (192.168.7–8.0/24) accepting TCP 3306 only from App SG.',
        rationale: 'No route to IGW or NAT; strict least-privilege database isolation.',
        costNote: 'DB instance hour + gp3 storage (+2× if Multi-AZ enabled).',
        dependsOn: ['vpc'],
        runtimeTo: [],
        verifiedExcerpt: `# Illustrative Terraform example\n# SG ingress: TCP 3306 from app_tier SG only (never 0.0.0.0/0)`,
        relatedArchId: 'three-tier-aws',
      },
    ],
  },
]

export interface TerraformVisualizerProps {
  onOpenInCostEstimator?: (archId: InfraArchId) => void
}

export function TerraformVisualizer({ onOpenInCostEstimator }: TerraformVisualizerProps) {
  const [topologyId, setTopologyId] = useState<'devsecops-eks' | 'three-tier-aws'>('devsecops-eks')
  const [selectedId, setSelectedId] = useState<string>('eks-cluster')
  const [zoom, setZoom] = useState<number>(1)
  const [viewMode, setViewMode] = useState<'graph' | 'list'>('graph')

  const topology = useMemo(
    () => TF_TOPOLOGIES.find((t) => t.id === topologyId) ?? TF_TOPOLOGIES[0]!,
    [topologyId],
  )

  const selected = useMemo(
    () => topology.resources.find((r) => r.id === selectedId) ?? topology.resources[0]!,
    [topology, selectedId],
  )

  const nodeMap = useMemo(() => {
    const map = new Map<string, TfResourceNode>()
    for (const r of topology.resources) map.set(r.id, r)
    return map
  }, [topology])

  const relatedIds = useMemo(() => {
    const set = new Set<string>([selected.id])
    for (const d of selected.dependsOn) set.add(d)
    for (const rt of selected.runtimeTo) set.add(rt)
    for (const other of topology.resources) {
      if (other.dependsOn.includes(selected.id) || other.runtimeTo.includes(selected.id)) {
        set.add(other.id)
      }
    }
    return set
  }, [selected, topology])

  const provisioningEdges = useMemo(
    () =>
      topology.resources.flatMap((target) =>
        target.dependsOn
          .map((srcId) => {
            const src = nodeMap.get(srcId)
            return src ? { from: src, to: target, id: `dep-${src.id}-${target.id}` } : null
          })
          .filter((e): e is { from: TfResourceNode; to: TfResourceNode; id: string } => e !== null),
      ),
    [topology, nodeMap],
  )

  const runtimeEdges = useMemo(
    () =>
      topology.resources.flatMap((src) =>
        src.runtimeTo
          .map((targetId) => {
            const target = nodeMap.get(targetId)
            return target ? { from: src, to: target, id: `run-${src.id}-${target.id}` } : null
          })
          .filter((e): e is { from: TfResourceNode; to: TfResourceNode; id: string } => e !== null),
      ),
    [topology, nodeMap],
  )

  const switchTopology = (next: 'devsecops-eks' | 'three-tier-aws') => {
    setTopologyId(next)
    setSelectedId(next === 'devsecops-eks' ? 'eks-cluster' : 'vpc')
    setZoom(1)
  }

  return (
    <section aria-label="Terraform resource dependency visualizer" className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[var(--lab-border)] bg-[var(--lab-surface)] p-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-display text-[19px] font-bold tracking-[-0.015em] text-[var(--lab-text)]">
              Terraform Resource Graph
            </h2>
            <span
              className={`rounded-full border px-2.5 py-0.5 font-mono text-[11px] font-semibold ${
                topology.verified
                  ? 'border-[var(--lab-healthy)]/50 bg-[color-mix(in_srgb,var(--lab-healthy)_12%,transparent)] text-[var(--lab-healthy)]'
                  : 'border-[var(--lab-warning)]/50 bg-[color-mix(in_srgb,var(--lab-warning)_12%,transparent)] text-[var(--lab-warning)]'
              }`}
            >
              {topology.badge}
            </span>
          </div>
          <p className="font-sans text-[13px] text-[var(--lab-text-secondary)]">{topology.note}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-md border border-[var(--lab-border)] bg-[var(--lab-canvas)] p-0.5">
            <button
              type="button"
              onClick={() => switchTopology('devsecops-eks')}
              aria-pressed={topologyId === 'devsecops-eks'}
              className={`min-h-[38px] rounded px-3 font-mono text-[11.5px] transition-colors ${
                topologyId === 'devsecops-eks'
                  ? 'bg-[var(--lab-k8s-blue)] font-semibold text-[#080D16]'
                  : 'text-[var(--lab-text-secondary)] hover:text-[var(--lab-text)]'
              }`}
            >
              EKS (verified)
            </button>
            <button
              type="button"
              onClick={() => switchTopology('three-tier-aws')}
              aria-pressed={topologyId === 'three-tier-aws'}
              className={`min-h-[38px] rounded px-3 font-mono text-[11.5px] transition-colors ${
                topologyId === 'three-tier-aws'
                  ? 'bg-[var(--lab-warning)] font-semibold text-[#080D16]'
                  : 'text-[var(--lab-text-secondary)] hover:text-[var(--lab-text)]'
              }`}
            >
              3-Tier (illustrative)
            </button>
          </div>

          <div className="inline-flex rounded-md border border-[var(--lab-border)] bg-[var(--lab-canvas)] p-0.5">
            <button
              type="button"
              onClick={() => setViewMode('graph')}
              aria-pressed={viewMode === 'graph'}
              className={`inline-flex min-h-[38px] items-center gap-1 rounded px-2.5 font-mono text-[11.5px] ${
                viewMode === 'graph'
                  ? 'bg-[var(--lab-raised)] text-[var(--lab-text)]'
                  : 'text-[var(--lab-text-muted)]'
              }`}
            >
              <Network className="h-3.5 w-3.5" aria-hidden="true" />
              Graph
            </button>
            <button
              type="button"
              onClick={() => setViewMode('list')}
              aria-pressed={viewMode === 'list'}
              className={`inline-flex min-h-[38px] items-center gap-1 rounded px-2.5 font-mono text-[11.5px] ${
                viewMode === 'list'
                  ? 'bg-[var(--lab-raised)] text-[var(--lab-text)]'
                  : 'text-[var(--lab-text-muted)]'
              }`}
            >
              <List className="h-3.5 w-3.5" aria-hidden="true" />
              List
            </button>
          </div>
        </div>
      </div>

      {/* Legend + zoom */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-1 font-mono text-[11.5px] text-[var(--lab-text-secondary)]">
        <div className="flex flex-wrap items-center gap-4">
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-0.5 w-5 border-t-2 border-dashed border-[var(--lab-k8s-blue)]" />
            Provisioning dependency (`depends_on` / ref)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-0.5 w-5 bg-[var(--lab-healthy)]" />
            Runtime network / traffic path
          </span>
        </div>
        {viewMode === 'graph' ? (
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              aria-label="Zoom out Terraform graph"
              onClick={() => setZoom((z) => Math.max(0.7, Number((z - 0.15).toFixed(2))))}
              className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded border border-[var(--lab-border)] bg-[var(--lab-surface)] text-[var(--lab-text)]"
            >
              <ZoomOut className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
            <span className="min-w-[44px] text-center tabular-nums">{Math.round(zoom * 100)}%</span>
            <button
              type="button"
              aria-label="Zoom in Terraform graph"
              onClick={() => setZoom((z) => Math.min(1.5, Number((z + 0.15).toFixed(2))))}
              className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded border border-[var(--lab-border)] bg-[var(--lab-surface)] text-[var(--lab-text)]"
            >
              <ZoomIn className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              aria-label="Reset Terraform graph zoom"
              onClick={() => setZoom(1)}
              className="inline-flex min-h-[36px] items-center gap-1 rounded border border-[var(--lab-border)] bg-[var(--lab-surface)] px-2 text-[11px] text-[var(--lab-text)]"
            >
              <RotateCcw className="h-3 w-3" aria-hidden="true" />
              Fit
            </button>
          </div>
        ) : null}
      </div>

      <div className="grid gap-4 lg:grid-cols-12">
        <div className="lg:col-span-8">
          {viewMode === 'graph' ? (
            <div className="overflow-auto rounded-lg border border-[var(--lab-border)] bg-[var(--lab-canvas)] p-3">
              <svg
                viewBox="0 0 960 470"
                role="group"
                aria-label={`${topology.title} dependency graph`}
                className="w-full min-w-[680px]"
                style={{ transform: `scale(${zoom})`, transformOrigin: 'top left' }}
              >
                {/* Provisioning dependency edges (dashed cyan) */}
                {provisioningEdges.map((edge) => {
                  const highlighted =
                    relatedIds.has(edge.from.id) && relatedIds.has(edge.to.id)
                  return (
                    <line
                      key={edge.id}
                      x1={edge.from.x + 85}
                      y1={edge.from.y + 34}
                      x2={edge.to.x + 85}
                      y2={edge.to.y + 34}
                      stroke="var(--lab-k8s-blue)"
                      strokeWidth={highlighted ? 2 : 1.2}
                      strokeDasharray="6 4"
                      opacity={highlighted ? 0.9 : 0.25}
                    />
                  )
                })}
                {/* Runtime traffic edges (solid emerald) */}
                {runtimeEdges.map((edge) => {
                  const highlighted =
                    relatedIds.has(edge.from.id) && relatedIds.has(edge.to.id)
                  return (
                    <line
                      key={edge.id}
                      x1={edge.from.x + 85}
                      y1={edge.from.y + 44}
                      x2={edge.to.x + 85}
                      y2={edge.to.y + 44}
                      stroke="var(--lab-healthy)"
                      strokeWidth={highlighted ? 2.2 : 1.2}
                      opacity={highlighted ? 0.9 : 0.22}
                    />
                  )
                })}
                {/* Resource nodes */}
                {topology.resources.map((node) => {
                  const isSelected = node.id === selected.id
                  const isDimmed = !relatedIds.has(node.id)
                  return (
                    <g
                      key={node.id}
                      transform={`translate(${node.x}, ${node.y})`}
                      role="button"
                      tabIndex={0}
                      aria-pressed={isSelected}
                      aria-label={`${node.label} (${node.type})`}
                      onClick={() => setSelectedId(node.id)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault()
                          setSelectedId(node.id)
                        }
                      }}
                      className="cursor-pointer focus:outline-none"
                      opacity={isDimmed ? 0.45 : 1}
                    >
                      <rect
                        width="170"
                        height="68"
                        rx="8"
                        fill={isSelected ? 'var(--lab-raised)' : 'var(--lab-surface)'}
                        stroke={
                          isSelected
                            ? 'var(--lab-k8s-blue)'
                            : topology.verified
                              ? 'var(--lab-border)'
                              : 'var(--lab-warning)'
                        }
                        strokeWidth={isSelected ? 2.2 : 1.2}
                      />
                      <text
                        x="12"
                        y="24"
                        fill="var(--lab-text-muted)"
                        fontSize="10.5"
                        fontFamily="IBM Plex Mono, monospace"
                      >
                        {node.type.length > 21 ? `${node.type.slice(0, 20)}…` : node.type}
                      </text>
                      <text
                        x="12"
                        y="46"
                        fill="var(--lab-text)"
                        fontSize="12.5"
                        fontWeight="600"
                        fontFamily="IBM Plex Sans, sans-serif"
                      >
                        {node.label.length > 20 ? `${node.label.slice(0, 19)}…` : node.label}
                      </text>
                    </g>
                  )
                })}
              </svg>
            </div>
          ) : (
            <div className="divide-y divide-[var(--lab-border)] rounded-lg border border-[var(--lab-border)] bg-[var(--lab-surface)]">
              {topology.resources.map((res) => {
                const active = res.id === selected.id
                return (
                  <button
                    key={res.id}
                    type="button"
                    onClick={() => setSelectedId(res.id)}
                    aria-pressed={active}
                    className={`flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors ${
                      active ? 'bg-[var(--lab-raised)]' : 'hover:bg-[var(--lab-raised)]/50'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="font-mono text-[11px] text-[var(--lab-k8s-blue)]">
                        {res.type}.{res.name}
                      </div>
                      <div className="font-sans text-[14px] font-semibold text-[var(--lab-text)]">
                        {res.label}
                      </div>
                    </div>
                    <span className="shrink-0 font-mono text-[11px] text-[var(--lab-text-muted)]">
                      {res.dependsOn.length} dep · {res.runtimeTo.length} runtime
                    </span>
                  </button>
                )
              })}
            </div>
          )}
        </div>

        {/* Resource detail panel */}
        <aside
          aria-label="Selected Terraform resource details"
          className="space-y-3 rounded-lg border border-[var(--lab-border)] bg-[var(--lab-surface)] p-4 lg:col-span-4"
        >
          <div className="border-b border-[var(--lab-border)] pb-2.5">
            <div className="font-mono text-[11px] text-[var(--lab-k8s-blue)]">
              {selected.type}.{selected.name}
            </div>
            <h3 className="mt-0.5 font-display text-[18px] font-bold text-[var(--lab-text)]">
              {selected.label}
            </h3>
          </div>

          <p className="font-sans text-[13px] leading-[1.5] text-[var(--lab-text-secondary)]">
            <strong className="text-[var(--lab-text)]">Purpose:</strong> {selected.purpose}
          </p>
          <p className="font-sans text-[13px] leading-[1.5] text-[var(--lab-text-secondary)]">
            <strong className="text-[var(--lab-text)]">Rationale:</strong> {selected.rationale}
          </p>
          <p className="font-sans text-[13px] leading-[1.5] text-[var(--lab-text-secondary)]">
            <strong className="text-[var(--lab-text)]">Cost note:</strong> {selected.costNote}
          </p>

          <div>
            <div className="mb-1 font-mono text-[10.5px] uppercase tracking-[0.05em] text-[var(--lab-text-muted)]">
              {topology.verified ? 'Verified HCL excerpt' : 'Illustrative HCL example'}
            </div>
            <pre className="max-h-44 overflow-auto rounded-md border border-[var(--lab-border)] bg-[var(--lab-canvas)] p-2.5 font-mono text-[11px] leading-[1.45] text-[var(--lab-text)]">
              {selected.verifiedExcerpt}
            </pre>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            {selected.sourceUrl ? (
              <a
                href={selected.sourceUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex min-h-[38px] items-center gap-1 rounded-md border border-[var(--lab-border)] bg-[var(--lab-raised)] px-3 font-mono text-[11.5px] text-[var(--lab-k8s-blue)] hover:border-[var(--lab-k8s-blue)]"
              >
                {selected.sourceLabel ?? 'Source file'}
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              </a>
            ) : null}
            {onOpenInCostEstimator ? (
              <button
                type="button"
                onClick={() => onOpenInCostEstimator(selected.relatedArchId)}
                className="inline-flex min-h-[38px] items-center rounded-md border border-[var(--lab-border)] bg-[var(--lab-raised)] px-3 font-mono text-[11.5px] text-[var(--lab-text)] hover:border-[var(--lab-k8s-blue)]"
              >
                Open cost estimate →
              </button>
            ) : null}
          </div>
        </aside>
      </div>
    </section>
  )
}
