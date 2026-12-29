import type { InfraArchId, SharedInfraConfig } from '../shared/labTypes.ts'

export type AwsRegionId = SharedInfraConfig['region']
export type Ec2InstanceType = SharedInfraConfig['instanceType']
export type RdsInstanceType = SharedInfraConfig['rdsInstanceType']
export type EksNodeType = SharedInfraConfig['eksNodeType']
export type CostPresetId =
  | 'single-instance'
  | 'three-tier-aws'
  | 'eks-kubernetes'
  | 'ha-multi-az'
  | 'custom'

export interface PricingLedgerMeta {
  readonly isLivePricing: false
  readonly label: string
  readonly dateChecked: string
  readonly note: string
  readonly sourceUrl: string
  readonly sourceLabel: string
  readonly hoursPerMonth: number
  readonly maxHoursPerMonth: number
  readonly defaultUsdToInrRate: number
  readonly inrNote: string
}

export interface RegionPricingSpec {
  readonly id: AwsRegionId
  readonly label: string
  readonly shortLabel: string
  readonly cityLabel: string
  readonly multiplier: number
  readonly note: string
}

export interface ComputeRateSpec {
  readonly hourlyUsd: number
  readonly vcpu: number
  readonly memoryGiB: number
  readonly unitLabel: string
}

export interface CostPresetSpec {
  readonly id: CostPresetId
  readonly name: string
  readonly shortName: string
  readonly description: string
  readonly config: SharedInfraConfig
}

export const PRICING_LEDGER_META: PricingLedgerMeta = {
  isLivePricing: false,
  label: 'Illustrative sample pricing ledger',
  dateChecked: '2026-12-28',
  note: 'Illustrative sample rates for educational estimation only — not live AWS billing quotes.',
  sourceUrl: 'https://aws.amazon.com/pricing/',
  sourceLabel: 'AWS Pricing',
  hoursPerMonth: 730,
  maxHoursPerMonth: 744,
  defaultUsdToInrRate: 84,
  inrNote: 'Approximate editable USD → INR conversion rate (not a live FX quote).',
} as const

export const REGION_PRICING: Record<AwsRegionId, RegionPricingSpec> = {
  'us-east-1': {
    id: 'us-east-1',
    label: 'US East (N. Virginia)',
    shortLabel: 'us-east-1',
    cityLabel: 'N. Virginia',
    multiplier: 1.0,
    note: 'Baseline reference multiplier (1.00×).',
  },
  'ap-south-1': {
    id: 'ap-south-1',
    label: 'Asia Pacific (Mumbai)',
    shortLabel: 'ap-south-1',
    cityLabel: 'Mumbai',
    multiplier: 1.08,
    note: 'Illustrative regional adjustment (+8% vs us-east-1 baseline).',
  },
  'eu-west-1': {
    id: 'eu-west-1',
    label: 'Europe (Ireland)',
    shortLabel: 'eu-west-1',
    cityLabel: 'Ireland',
    multiplier: 1.09,
    note: 'Illustrative regional adjustment (+9% vs us-east-1 baseline).',
  },
} as const

export const EC2_INSTANCE_RATES: Record<Ec2InstanceType, ComputeRateSpec> = {
  't3.micro': {
    hourlyUsd: 0.0104,
    vcpu: 2,
    memoryGiB: 1,
    unitLabel: 'USD / instance-hr',
  },
  't3.small': {
    hourlyUsd: 0.0208,
    vcpu: 2,
    memoryGiB: 2,
    unitLabel: 'USD / instance-hr',
  },
  't3.medium': {
    hourlyUsd: 0.0416,
    vcpu: 2,
    memoryGiB: 4,
    unitLabel: 'USD / instance-hr',
  },
  'm6i.large': {
    hourlyUsd: 0.096,
    vcpu: 2,
    memoryGiB: 8,
    unitLabel: 'USD / instance-hr',
  },
} as const

export const RDS_MYSQL_RATES: Record<RdsInstanceType, ComputeRateSpec> = {
  'db.t3.micro': {
    hourlyUsd: 0.017,
    vcpu: 2,
    memoryGiB: 1,
    unitLabel: 'USD / DB instance-hr (Single-AZ)',
  },
  'db.t3.small': {
    hourlyUsd: 0.034,
    vcpu: 2,
    memoryGiB: 2,
    unitLabel: 'USD / DB instance-hr (Single-AZ)',
  },
  'db.t3.medium': {
    hourlyUsd: 0.068,
    vcpu: 2,
    memoryGiB: 4,
    unitLabel: 'USD / DB instance-hr (Single-AZ)',
  },
  'db.r6g.large': {
    hourlyUsd: 0.26,
    vcpu: 2,
    memoryGiB: 16,
    unitLabel: 'USD / DB instance-hr (Single-AZ)',
  },
} as const

export const SERVICE_UNIT_RATES = {
  ebsGp3PerGbMonthUsd: 0.08,
  s3StandardPerGbMonthUsd: 0.023,
  albHourlyUsd: 0.0225,
  albEstimatedLcuBaseHourlyUsd: 0.008,
  rdsGp3StoragePerGbMonthUsd: 0.115,
  natGatewayHourlyUsd: 0.045,
  natGatewayPerGbProcessedUsd: 0.045,
  dataTransferOutPerGbUsd: 0.09,
  cloudwatchLogsPerGbUsd: 0.5,
  eksControlPlaneHourlyUsd: 0.1,
} as const

export const INFRA_LIMITS = {
  ec2Count: { min: 0, max: 50 },
  operatingHours: { min: 0, max: 744 },
  ebsGbPerInstance: { min: 0, max: 4000 },
  s3Gb: { min: 0, max: 100000 },
  albCount: { min: 0, max: 10 },
  rdsStorageGb: { min: 0, max: 16000 },
  natGatewayCount: { min: 0, max: 10 },
  dataTransferGb: { min: 0, max: 100000 },
  cloudwatchLogGb: { min: 0, max: 50000 },
  eksNodeCount: { min: 0, max: 50 },
  usdToInrRate: { min: 1, max: 500 },
  monthlyBudgetUsd: { min: 0, max: 1000000 },
} as const

export const VALID_REGIONS: readonly AwsRegionId[] = ['ap-south-1', 'us-east-1', 'eu-west-1'] as const
export const VALID_EC2_TYPES: readonly Ec2InstanceType[] = [
  't3.micro',
  't3.small',
  't3.medium',
  'm6i.large',
] as const
export const VALID_RDS_TYPES: readonly RdsInstanceType[] = [
  'db.t3.micro',
  'db.t3.small',
  'db.t3.medium',
  'db.r6g.large',
] as const
export const VALID_EKS_NODE_TYPES: readonly EksNodeType[] = ['t3.medium', 'm6i.large'] as const
export const VALID_AZ_COUNTS: readonly SharedInfraConfig['azCount'][] = [1, 2, 3] as const
export const VALID_ARCH_IDS: readonly InfraArchId[] = [
  'single-instance',
  'three-tier-aws',
  'ha-multi-az',
  'containerized',
  'eks-kubernetes',
  'serverless',
] as const

export const COST_PRESETS: readonly CostPresetSpec[] = [
  {
    id: 'single-instance',
    name: 'Small web app',
    shortName: 'Small web app',
    description: 'Single EC2 instance in 1 AZ with EBS, S3 assets, and no NAT Gateway or RDS.',
    config: {
      region: 'ap-south-1',
      instanceType: 't3.small',
      ec2Count: 1,
      operatingHours: 730,
      ebsGbPerInstance: 30,
      s3Gb: 20,
      albCount: 0,
      rdsEnabled: false,
      rdsInstanceType: 'db.t3.micro',
      rdsMultiAz: false,
      rdsStorageGb: 20,
      azCount: 1,
      natGatewayCount: 0,
      dataTransferGb: 50,
      cloudwatchLogGb: 5,
      eksEnabled: false,
      eksNodeCount: 0,
      eksNodeType: 't3.medium',
      sourceArchitectureId: 'single-instance',
      sourceLabel: 'Small web app',
    },
  },
  {
    id: 'three-tier-aws',
    name: 'Three-tier AWS architecture',
    shortName: 'Three-tier AWS',
    description:
      'Matches the verified 2-AZ VPC (192.168.0.0/16) with dual ALBs, 4 EC2 instances, 2 NAT Gateways, and Multi-AZ RDS MySQL.',
    config: {
      region: 'ap-south-1',
      instanceType: 't3.medium',
      ec2Count: 4,
      operatingHours: 730,
      ebsGbPerInstance: 30,
      s3Gb: 50,
      albCount: 2,
      rdsEnabled: true,
      rdsInstanceType: 'db.t3.small',
      rdsMultiAz: true,
      rdsStorageGb: 100,
      azCount: 2,
      natGatewayCount: 2,
      dataTransferGb: 200,
      cloudwatchLogGb: 15,
      eksEnabled: false,
      eksNodeCount: 2,
      eksNodeType: 't3.medium',
      sourceArchitectureId: 'three-tier-aws',
      sourceLabel: 'Three-tier AWS architecture',
    },
  },
  {
    id: 'eks-kubernetes',
    name: 'Kubernetes on EKS',
    shortName: 'EKS Kubernetes',
    description:
      'Managed EKS control plane plus worker nodes (EKS owns compute; standalone EC2 count is not double-counted), ALB ingress, and logs.',
    config: {
      region: 'ap-south-1',
      instanceType: 't3.medium',
      ec2Count: 0,
      operatingHours: 730,
      ebsGbPerInstance: 30,
      s3Gb: 40,
      albCount: 1,
      rdsEnabled: false,
      rdsInstanceType: 'db.t3.small',
      rdsMultiAz: false,
      rdsStorageGb: 50,
      azCount: 2,
      natGatewayCount: 1,
      dataTransferGb: 150,
      cloudwatchLogGb: 20,
      eksEnabled: true,
      eksNodeCount: 2,
      eksNodeType: 't3.medium',
      sourceArchitectureId: 'eks-kubernetes',
      sourceLabel: 'Kubernetes on EKS',
    },
  },
  {
    id: 'ha-multi-az',
    name: 'High availability demo',
    shortName: 'HA Multi-AZ',
    description:
      '3-AZ topology with larger compute, dual ALBs, 3 NAT Gateways, and Multi-AZ RDS MySQL (db.t3.medium).',
    config: {
      region: 'ap-south-1',
      instanceType: 'm6i.large',
      ec2Count: 6,
      operatingHours: 730,
      ebsGbPerInstance: 50,
      s3Gb: 200,
      albCount: 2,
      rdsEnabled: true,
      rdsInstanceType: 'db.t3.medium',
      rdsMultiAz: true,
      rdsStorageGb: 200,
      azCount: 3,
      natGatewayCount: 3,
      dataTransferGb: 500,
      cloudwatchLogGb: 40,
      eksEnabled: false,
      eksNodeCount: 0,
      eksNodeType: 'm6i.large',
      sourceArchitectureId: 'ha-multi-az',
      sourceLabel: 'High availability demo',
    },
  },
  {
    id: 'custom',
    name: 'Custom configuration',
    shortName: 'Custom',
    description: 'Tune every region, compute, storage, database, and networking parameter manually.',
    config: {
      region: 'us-east-1',
      instanceType: 't3.small',
      ec2Count: 2,
      operatingHours: 730,
      ebsGbPerInstance: 30,
      s3Gb: 25,
      albCount: 1,
      rdsEnabled: true,
      rdsInstanceType: 'db.t3.micro',
      rdsMultiAz: false,
      rdsStorageGb: 40,
      azCount: 2,
      natGatewayCount: 1,
      dataTransferGb: 100,
      cloudwatchLogGb: 10,
      eksEnabled: false,
      eksNodeCount: 2,
      eksNodeType: 't3.medium',
      sourceLabel: 'Custom configuration',
    },
  },
] as const

export function getCostPresetById(id: CostPresetId): CostPresetSpec {
  return COST_PRESETS.find((preset) => preset.id === id) ?? COST_PRESETS[1]
}
