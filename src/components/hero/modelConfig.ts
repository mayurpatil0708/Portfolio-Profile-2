import type { CameraPresetId, CloudLayerId } from '../../types/portfolio'

export type { CameraPresetId, CloudLayerId }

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

export interface CameraPresetSpec {
  id: CameraPresetId
  label: string
  yaw: number
  pitch: number
  separation?: number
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
    shortRole: 'Web & App Auto Scaling',
    detailRole:
      'Hosts private NGINX reverse-proxy and Node.js Express tiers across Availability Zones A and B behind the Internal ALB.',
    actionLabel: 'Inspect compute tier',
    targetSlug: 'three-tier-aws',
    targetNode: 'app',
    targetHref: '/work/three-tier-aws?node=app',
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

export const CAMERA_PRESETS: Record<CameraPresetId, CameraPresetSpec> = {
  isometric: {
    id: 'isometric',
    label: 'Isometric',
    yaw: -0.56,
    pitch: 0.44,
  },
  top: {
    id: 'top',
    label: 'Top-Down',
    yaw: -0.08,
    pitch: 0.84,
  },
  front: {
    id: 'front',
    label: 'Front',
    yaw: 0.0,
    pitch: 0.22,
  },
  side: {
    id: 'side',
    label: 'Exploded Side',
    yaw: -1.28,
    pitch: 0.3,
    separation: 0.72,
  },
}
