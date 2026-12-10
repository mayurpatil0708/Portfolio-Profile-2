export type CloudLayerId = 'ingress' | 'compute' | 'storage'

export interface CloudLayerSpec {
  id: CloudLayerId
  indexLabel: string
  label: string
  shortRole: string
  detailRole: string
  actionLabel: string
  targetSlug: string
  targetNode: string
  targetHref: string
}

export const CLOUD_LAYERS: CloudLayerSpec[] = [
  {
    id: 'ingress',
    indexLabel: '01',
    label: 'Ingress',
    shortRole: 'Edge routing & load balancing',
    detailRole:
      'Receives external requests at the public edge and distributes traffic across Availability Zones before reaching private workloads.',
    actionLabel: 'Follow a request',
    targetSlug: 'three-tier-aws',
    targetNode: 'external-alb',
    targetHref: '/work/three-tier-aws?node=external-alb',
  },
  {
    id: 'compute',
    indexLabel: '02',
    label: 'Compute',
    shortRole: 'Containerized pods & rollout',
    detailRole:
      'Runs containerized workloads inside managed EKS worker nodes fed by tested Docker images from the delivery pipeline.',
    actionLabel: 'Follow a deployment',
    targetSlug: 'devsecops-on-eks',
    targetNode: 'eks',
    targetHref: '/work/devsecops-on-eks?node=eks',
  },
  {
    id: 'storage',
    indexLabel: '03',
    label: 'Storage',
    shortRole: 'Isolated database boundary',
    detailRole:
      'Persists relational data inside isolated subnets with zero internet gateway route, reachable solely from the app tier.',
    actionLabel: 'Inspect the data boundary',
    targetSlug: 'three-tier-aws',
    targetNode: 'rds',
    targetHref: '/work/three-tier-aws?node=rds',
  },
]

export const RESTING_ROTATION = {
  yaw: -0.56,
  pitch: 0.44,
} as const

export const INSPECTION_POSES: Record<CloudLayerId, { yaw: number; pitch: number; separation: number }> = {
  ingress: { yaw: -0.44, pitch: 0.34, separation: 0.42 },
  compute: { yaw: -0.66, pitch: 0.38, separation: 0.62 },
  storage: { yaw: -0.52, pitch: 0.52, separation: 0.46 },
}

export const ROTATION_BOUNDS = {
  minYaw: -1.35,
  maxYaw: 0.22,
  minPitch: 0.18,
  maxPitch: 0.86,
} as const
