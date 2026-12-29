import { DEFAULT_SHARED_INFRA_CONFIG, type InfraArchId, type SharedInfraConfig } from '../shared/labTypes.ts'
import {
  EC2_INSTANCE_RATES,
  INFRA_LIMITS,
  PRICING_LEDGER_META,
  RDS_MYSQL_RATES,
  REGION_PRICING,
  SERVICE_UNIT_RATES,
  VALID_ARCH_IDS,
  VALID_AZ_COUNTS,
  VALID_EC2_TYPES,
  VALID_EKS_NODE_TYPES,
  VALID_RDS_TYPES,
  VALID_REGIONS,
  type PricingLedgerMeta,
} from './pricingData.ts'

export type CostLineCategory = 'hourly' | 'usage'

export interface CostLineItem {
  id: string
  service: string
  category: CostLineCategory
  quantityLabel: string
  unitRateLabel: string
  formula: string
  monthlyUsd: number
}

export interface CostDriverItem {
  id: string
  service: string
  category: CostLineCategory
  monthlyUsd: number
  sharePct: number
}

export interface CostOptimizationTip {
  id: string
  title: string
  detail: string
  estimatedSavingsUsd?: number
}

export interface AwsCostEstimate {
  config: SharedInfraConfig
  ledger: PricingLedgerMeta
  regionMultiplier: number
  monthlyTotalUsd: number
  annualTotalUsd: number
  hourlyInfraUsd: number
  usageBasedUsd: number
  lineItems: CostLineItem[]
  topDrivers: CostDriverItem[]
  optimizations: CostOptimizationTip[]
  warnings: string[]
  assumptions: string[]
}

export interface ServiceDiffItem {
  id: string
  service: string
  category: CostLineCategory
  monthlyAUsd: number
  monthlyBUsd: number
  deltaUsd: number
  deltaPct: number | null
}

export interface CostComparisonResult {
  estimateA: AwsCostEstimate
  estimateB: AwsCostEstimate
  deltaMonthlyUsd: number
  deltaAnnualUsd: number
  deltaPct: number | null
  perServiceDiff: ServiceDiffItem[]
}

function roundUsd(value: number): number {
  if (!Number.isFinite(value)) return 0
  return Math.round((value + Number.EPSILON) * 100) / 100
}

function roundPct(value: number): number {
  if (!Number.isFinite(value)) return 0
  return Math.round((value + Number.EPSILON) * 10) / 10
}

function formatRate(value: number, decimals = 4): string {
  return value.toFixed(decimals).replace(/0+$/, '').replace(/\.$/, '')
}

function clampFinite(
  raw: unknown,
  min: number,
  max: number,
  fallback: number,
  integer = false,
): number {
  const num = typeof raw === 'number' ? raw : typeof raw === 'string' && raw.trim() !== '' ? Number(raw) : NaN
  if (!Number.isFinite(num)) return fallback
  const bounded = Math.min(max, Math.max(min, num))
  return integer ? Math.round(bounded) : Math.round((bounded + Number.EPSILON) * 100) / 100
}

function pickOne<T extends string | number>(
  raw: unknown,
  allowed: readonly T[],
  fallback: T,
): T {
  return allowed.includes(raw as T) ? (raw as T) : fallback
}

export function sanitizeInfraConfig(
  raw: Partial<SharedInfraConfig> | SharedInfraConfig | null | undefined,
): SharedInfraConfig {
  const source = raw ?? {}
  const def = DEFAULT_SHARED_INFRA_CONFIG

  const sourceArchitectureId: InfraArchId | undefined =
    typeof source.sourceArchitectureId === 'string' &&
    VALID_ARCH_IDS.includes(source.sourceArchitectureId as InfraArchId)
      ? (source.sourceArchitectureId as InfraArchId)
      : undefined

  const sourceLabel =
    typeof source.sourceLabel === 'string' && source.sourceLabel.trim().length > 0
      ? source.sourceLabel.trim().slice(0, 80)
      : undefined

  return {
    region: pickOne(source.region, VALID_REGIONS, def.region),
    instanceType: pickOne(source.instanceType, VALID_EC2_TYPES, def.instanceType),
    ec2Count: clampFinite(
      source.ec2Count,
      INFRA_LIMITS.ec2Count.min,
      INFRA_LIMITS.ec2Count.max,
      def.ec2Count,
      true,
    ),
    operatingHours: clampFinite(
      source.operatingHours,
      INFRA_LIMITS.operatingHours.min,
      INFRA_LIMITS.operatingHours.max,
      def.operatingHours,
      false,
    ),
    ebsGbPerInstance: clampFinite(
      source.ebsGbPerInstance,
      INFRA_LIMITS.ebsGbPerInstance.min,
      INFRA_LIMITS.ebsGbPerInstance.max,
      def.ebsGbPerInstance,
      false,
    ),
    s3Gb: clampFinite(source.s3Gb, INFRA_LIMITS.s3Gb.min, INFRA_LIMITS.s3Gb.max, def.s3Gb, false),
    albCount: clampFinite(
      source.albCount,
      INFRA_LIMITS.albCount.min,
      INFRA_LIMITS.albCount.max,
      def.albCount,
      true,
    ),
    rdsEnabled: typeof source.rdsEnabled === 'boolean' ? source.rdsEnabled : def.rdsEnabled,
    rdsInstanceType: pickOne(source.rdsInstanceType, VALID_RDS_TYPES, def.rdsInstanceType),
    rdsMultiAz: typeof source.rdsMultiAz === 'boolean' ? source.rdsMultiAz : def.rdsMultiAz,
    rdsStorageGb: clampFinite(
      source.rdsStorageGb,
      INFRA_LIMITS.rdsStorageGb.min,
      INFRA_LIMITS.rdsStorageGb.max,
      def.rdsStorageGb,
      false,
    ),
    azCount: pickOne(source.azCount, VALID_AZ_COUNTS, def.azCount),
    natGatewayCount: clampFinite(
      source.natGatewayCount,
      INFRA_LIMITS.natGatewayCount.min,
      INFRA_LIMITS.natGatewayCount.max,
      def.natGatewayCount,
      true,
    ),
    dataTransferGb: clampFinite(
      source.dataTransferGb,
      INFRA_LIMITS.dataTransferGb.min,
      INFRA_LIMITS.dataTransferGb.max,
      def.dataTransferGb,
      false,
    ),
    cloudwatchLogGb: clampFinite(
      source.cloudwatchLogGb,
      INFRA_LIMITS.cloudwatchLogGb.min,
      INFRA_LIMITS.cloudwatchLogGb.max,
      def.cloudwatchLogGb,
      false,
    ),
    eksEnabled: typeof source.eksEnabled === 'boolean' ? source.eksEnabled : def.eksEnabled,
    eksNodeCount: clampFinite(
      source.eksNodeCount,
      INFRA_LIMITS.eksNodeCount.min,
      INFRA_LIMITS.eksNodeCount.max,
      def.eksNodeCount,
      true,
    ),
    eksNodeType: pickOne(source.eksNodeType, VALID_EKS_NODE_TYPES, def.eksNodeType),
    ...(sourceArchitectureId ? { sourceArchitectureId } : {}),
    ...(sourceLabel ? { sourceLabel } : {}),
  }
}

export function calculateAwsCost(rawConfig: SharedInfraConfig): AwsCostEstimate {
  const config = sanitizeInfraConfig(rawConfig)
  const region = REGION_PRICING[config.region]
  const mult = region.multiplier
  const multLabel = mult === 1 ? '1.00×' : `${mult.toFixed(2)}×`

  const lineItems: CostLineItem[] = []
  const warnings: string[] = []
  const optimizations: CostOptimizationTip[] = []
  const assumptions: string[] = [
    `${PRICING_LEDGER_META.note} Sample rates checked ${PRICING_LEDGER_META.dateChecked}.`,
    `Region ${region.shortLabel} (${region.label}) applies an illustrative ${multLabel} multiplier to base sample rates.`,
    'Monthly hours default to 730 hr/mo; annual projection multiplies the monthly estimate by 12 with no Reserved Instance or Savings Plan discounts.',
    'ALB includes a separate illustrative baseline LCU usage line; real LCU charges depend on connections, bandwidth, and rules.',
    'Data Transfer Out uses a flat illustrative blended rate ($0.09/GB base) without tiered volume discounts or AWS free tier credits.',
  ]

  // Compute: EKS owns compute when enabled — never double-count standalone EC2!
  if (config.eksEnabled) {
    const eksControlMonthly = roundUsd(
      config.operatingHours * SERVICE_UNIT_RATES.eksControlPlaneHourlyUsd * mult,
    )
    lineItems.push({
      id: 'eks-control-plane',
      service: 'EKS Control Plane',
      category: 'hourly',
      quantityLabel: `1 cluster · ${config.operatingHours} hr`,
      unitRateLabel: `$${formatRate(SERVICE_UNIT_RATES.eksControlPlaneHourlyUsd)}/hr × ${multLabel}`,
      formula: `1 × ${config.operatingHours} hr × $${formatRate(SERVICE_UNIT_RATES.eksControlPlaneHourlyUsd)} × ${multLabel} = $${eksControlMonthly.toFixed(2)}`,
      monthlyUsd: eksControlMonthly,
    })

    const nodeRate = EC2_INSTANCE_RATES[config.eksNodeType]
    const eksNodesMonthly = roundUsd(
      config.eksNodeCount * config.operatingHours * nodeRate.hourlyUsd * mult,
    )
    lineItems.push({
      id: 'eks-worker-nodes',
      service: `EKS Worker Nodes (${config.eksNodeType})`,
      category: 'hourly',
      quantityLabel: `${config.eksNodeCount} nodes · ${config.operatingHours} hr`,
      unitRateLabel: `$${formatRate(nodeRate.hourlyUsd)}/node-hr × ${multLabel}`,
      formula: `${config.eksNodeCount} × ${config.operatingHours} hr × $${formatRate(nodeRate.hourlyUsd)} × ${multLabel} = $${eksNodesMonthly.toFixed(2)}`,
      monthlyUsd: eksNodesMonthly,
    })

    const ebsTotalGb = config.eksNodeCount * config.ebsGbPerInstance
    const ebsMonthly = roundUsd(ebsTotalGb * SERVICE_UNIT_RATES.ebsGp3PerGbMonthUsd * mult)
    lineItems.push({
      id: 'ebs-gp3',
      service: 'EBS gp3 (EKS Worker Nodes)',
      category: 'hourly',
      quantityLabel: `${ebsTotalGb} GB (${config.eksNodeCount} × ${config.ebsGbPerInstance} GB)`,
      unitRateLabel: `$${formatRate(SERVICE_UNIT_RATES.ebsGp3PerGbMonthUsd)}/GB-mo × ${multLabel}`,
      formula: `${config.eksNodeCount} × ${config.ebsGbPerInstance} GB × $${formatRate(SERVICE_UNIT_RATES.ebsGp3PerGbMonthUsd)} × ${multLabel} = $${ebsMonthly.toFixed(2)}`,
      monthlyUsd: ebsMonthly,
    })

    assumptions.push(
      `EKS owns compute capacity (${config.eksNodeCount} × ${config.eksNodeType} worker nodes). Standalone EC2 instance count is excluded to prevent double-counting.`,
    )

    if (config.ec2Count > 0) {
      warnings.push(
        `Standalone EC2 count (${config.ec2Count}) is excluded while EKS is enabled so worker nodes and EC2 instances are never double-counted.`,
      )
    }

    if (config.eksNodeCount <= 1) {
      optimizations.push({
        id: 'eks-control-plane-share',
        title: 'Right-size EKS overhead for small workloads',
        detail:
          'With 0–1 worker nodes, the fixed EKS control plane accounts for a large share of total spend. Consider a single EC2 host or managed containers for very small dev apps.',
      })
    }
  } else {
    const ec2Rate = EC2_INSTANCE_RATES[config.instanceType]
    const ec2Monthly = roundUsd(
      config.ec2Count * config.operatingHours * ec2Rate.hourlyUsd * mult,
    )
    lineItems.push({
      id: 'ec2-compute',
      service: `EC2 Instances (${config.instanceType})`,
      category: 'hourly',
      quantityLabel: `${config.ec2Count} instances · ${config.operatingHours} hr`,
      unitRateLabel: `$${formatRate(ec2Rate.hourlyUsd)}/instance-hr × ${multLabel}`,
      formula: `${config.ec2Count} × ${config.operatingHours} hr × $${formatRate(ec2Rate.hourlyUsd)} × ${multLabel} = $${ec2Monthly.toFixed(2)}`,
      monthlyUsd: ec2Monthly,
    })

    const ebsTotalGb = config.ec2Count * config.ebsGbPerInstance
    const ebsMonthly = roundUsd(ebsTotalGb * SERVICE_UNIT_RATES.ebsGp3PerGbMonthUsd * mult)
    lineItems.push({
      id: 'ebs-gp3',
      service: 'EBS gp3 (EC2 Volumes)',
      category: 'hourly',
      quantityLabel: `${ebsTotalGb} GB (${config.ec2Count} × ${config.ebsGbPerInstance} GB)`,
      unitRateLabel: `$${formatRate(SERVICE_UNIT_RATES.ebsGp3PerGbMonthUsd)}/GB-mo × ${multLabel}`,
      formula: `${config.ec2Count} × ${config.ebsGbPerInstance} GB × $${formatRate(SERVICE_UNIT_RATES.ebsGp3PerGbMonthUsd)} × ${multLabel} = $${ebsMonthly.toFixed(2)}`,
      monthlyUsd: ebsMonthly,
    })
  }

  // S3 Standard Storage
  const s3Monthly = roundUsd(config.s3Gb * SERVICE_UNIT_RATES.s3StandardPerGbMonthUsd * mult)
  lineItems.push({
    id: 's3-standard',
    service: 'S3 Standard Storage',
    category: 'usage',
    quantityLabel: `${config.s3Gb} GB-mo`,
    unitRateLabel: `$${formatRate(SERVICE_UNIT_RATES.s3StandardPerGbMonthUsd)}/GB-mo × ${multLabel}`,
    formula: `${config.s3Gb} GB × $${formatRate(SERVICE_UNIT_RATES.s3StandardPerGbMonthUsd)} × ${multLabel} = $${s3Monthly.toFixed(2)}`,
    monthlyUsd: s3Monthly,
  })

  // Application Load Balancer (base hourly + estimated LCU usage)
  const albBaseMonthly = roundUsd(
    config.albCount * config.operatingHours * SERVICE_UNIT_RATES.albHourlyUsd * mult,
  )
  lineItems.push({
    id: 'alb-hourly',
    service: 'Application Load Balancer (base)',
    category: 'hourly',
    quantityLabel: `${config.albCount} ALB · ${config.operatingHours} hr`,
    unitRateLabel: `$${formatRate(SERVICE_UNIT_RATES.albHourlyUsd)}/ALB-hr × ${multLabel}`,
    formula: `${config.albCount} × ${config.operatingHours} hr × $${formatRate(SERVICE_UNIT_RATES.albHourlyUsd)} × ${multLabel} = $${albBaseMonthly.toFixed(2)}`,
    monthlyUsd: albBaseMonthly,
  })

  const albLcuMonthly = roundUsd(
    config.albCount *
      config.operatingHours *
      SERVICE_UNIT_RATES.albEstimatedLcuBaseHourlyUsd *
      mult,
  )
  lineItems.push({
    id: 'alb-lcu',
    service: 'ALB Estimated LCU Baseline',
    category: 'usage',
    quantityLabel: `${config.albCount} ALB · ${config.operatingHours} hr (1 LCU base)`,
    unitRateLabel: `$${formatRate(SERVICE_UNIT_RATES.albEstimatedLcuBaseHourlyUsd)}/LCU-hr × ${multLabel}`,
    formula: `${config.albCount} × ${config.operatingHours} hr × $${formatRate(SERVICE_UNIT_RATES.albEstimatedLcuBaseHourlyUsd)} × ${multLabel} = $${albLcuMonthly.toFixed(2)}`,
    monthlyUsd: albLcuMonthly,
  })

  // RDS MySQL (optional)
  if (config.rdsEnabled) {
    const rdsAzMultiplier = config.rdsMultiAz ? 2 : 1
    const rdsRate = RDS_MYSQL_RATES[config.rdsInstanceType]
    const rdsComputeMonthly = roundUsd(
      rdsAzMultiplier * config.operatingHours * rdsRate.hourlyUsd * mult,
    )
    lineItems.push({
      id: 'rds-compute',
      service: `RDS MySQL (${config.rdsInstanceType} · ${config.rdsMultiAz ? 'Multi-AZ' : 'Single-AZ'})`,
      category: 'hourly',
      quantityLabel: `${rdsAzMultiplier} instance${rdsAzMultiplier > 1 ? 's' : ''} · ${config.operatingHours} hr`,
      unitRateLabel: `$${formatRate(rdsRate.hourlyUsd)}/DB-hr × ${multLabel}`,
      formula: `${rdsAzMultiplier} × ${config.operatingHours} hr × $${formatRate(rdsRate.hourlyUsd)} × ${multLabel} = $${rdsComputeMonthly.toFixed(2)}`,
      monthlyUsd: rdsComputeMonthly,
    })

    const rdsStorageMonthly = roundUsd(
      config.rdsStorageGb * rdsAzMultiplier * SERVICE_UNIT_RATES.rdsGp3StoragePerGbMonthUsd * mult,
    )
    lineItems.push({
      id: 'rds-storage',
      service: `RDS gp3 Storage (${config.rdsMultiAz ? 'Multi-AZ ×2' : 'Single-AZ'})`,
      category: 'hourly',
      quantityLabel: `${config.rdsStorageGb * rdsAzMultiplier} GB provisioned`,
      unitRateLabel: `$${formatRate(SERVICE_UNIT_RATES.rdsGp3StoragePerGbMonthUsd)}/GB-mo × ${multLabel}`,
      formula: `${config.rdsStorageGb} GB × ${rdsAzMultiplier} × $${formatRate(SERVICE_UNIT_RATES.rdsGp3StoragePerGbMonthUsd)} × ${multLabel} = $${rdsStorageMonthly.toFixed(2)}`,
      monthlyUsd: rdsStorageMonthly,
    })

    if (config.rdsMultiAz) {
      const standbySavings = roundUsd(rdsComputeMonthly / 2 + rdsStorageMonthly / 2)
      optimizations.push({
        id: 'rds-single-az-dev',
        title: 'Use Single-AZ RDS only for non-production',
        detail:
          'Multi-AZ doubles DB compute and storage for standby failover. Keep Multi-AZ in production, and switch dev/staging databases to Single-AZ to halve RDS spend.',
        estimatedSavingsUsd: standbySavings,
      })
    } else if (config.azCount >= 2) {
      warnings.push(
        `App spans ${config.azCount} AZs while RDS is Single-AZ — the database remains a single-AZ dependency during an AZ interruption.`,
      )
    }
  }

  // NAT Gateway (hourly + per-GB data processing)
  const natHourlyMonthly = roundUsd(
    config.natGatewayCount * config.operatingHours * SERVICE_UNIT_RATES.natGatewayHourlyUsd * mult,
  )
  lineItems.push({
    id: 'nat-hourly',
    service: 'NAT Gateway (hourly)',
    category: 'hourly',
    quantityLabel: `${config.natGatewayCount} NAT GW · ${config.operatingHours} hr`,
    unitRateLabel: `$${formatRate(SERVICE_UNIT_RATES.natGatewayHourlyUsd)}/NAT-hr × ${multLabel}`,
    formula: `${config.natGatewayCount} × ${config.operatingHours} hr × $${formatRate(SERVICE_UNIT_RATES.natGatewayHourlyUsd)} × ${multLabel} = $${natHourlyMonthly.toFixed(2)}`,
    monthlyUsd: natHourlyMonthly,
  })

  const natProcessedGb = config.natGatewayCount > 0 ? config.dataTransferGb : 0
  const natDataMonthly = roundUsd(
    natProcessedGb * SERVICE_UNIT_RATES.natGatewayPerGbProcessedUsd * mult,
  )
  lineItems.push({
    id: 'nat-data',
    service: 'NAT Gateway (data processing)',
    category: 'usage',
    quantityLabel: `${natProcessedGb} GB processed`,
    unitRateLabel: `$${formatRate(SERVICE_UNIT_RATES.natGatewayPerGbProcessedUsd)}/GB × ${multLabel}`,
    formula: `${natProcessedGb} GB × $${formatRate(SERVICE_UNIT_RATES.natGatewayPerGbProcessedUsd)} × ${multLabel} = $${natDataMonthly.toFixed(2)}`,
    monthlyUsd: natDataMonthly,
  })

  if (config.natGatewayCount > 0) {
    assumptions.push(
      `NAT Gateway data processing assumes outbound traffic equal to Data Transfer Out (${config.dataTransferGb} GB) traverses NAT; internal VPC endpoints reduce this.`,
    )
  }

  // Data Transfer Out (Internet)
  const dtoMonthly = roundUsd(
    config.dataTransferGb * SERVICE_UNIT_RATES.dataTransferOutPerGbUsd * mult,
  )
  lineItems.push({
    id: 'data-transfer-out',
    service: 'Data Transfer Out (Internet)',
    category: 'usage',
    quantityLabel: `${config.dataTransferGb} GB egress`,
    unitRateLabel: `$${formatRate(SERVICE_UNIT_RATES.dataTransferOutPerGbUsd)}/GB × ${multLabel}`,
    formula: `${config.dataTransferGb} GB × $${formatRate(SERVICE_UNIT_RATES.dataTransferOutPerGbUsd)} × ${multLabel} = $${dtoMonthly.toFixed(2)}`,
    monthlyUsd: dtoMonthly,
  })

  // CloudWatch Logs ingestion
  const cwMonthly = roundUsd(
    config.cloudwatchLogGb * SERVICE_UNIT_RATES.cloudwatchLogsPerGbUsd * mult,
  )
  lineItems.push({
    id: 'cloudwatch-logs',
    service: 'CloudWatch Logs Ingestion',
    category: 'usage',
    quantityLabel: `${config.cloudwatchLogGb} GB ingested`,
    unitRateLabel: `$${formatRate(SERVICE_UNIT_RATES.cloudwatchLogsPerGbUsd)}/GB × ${multLabel}`,
    formula: `${config.cloudwatchLogGb} GB × $${formatRate(SERVICE_UNIT_RATES.cloudwatchLogsPerGbUsd)} × ${multLabel} = $${cwMonthly.toFixed(2)}`,
    monthlyUsd: cwMonthly,
  })

  // Totals derived from rounded line items so displayed rows sum cleanly with zero cent drift
  const hourlyInfraUsd = roundUsd(
    lineItems
      .filter((item) => item.category === 'hourly')
      .reduce((sum, item) => sum + item.monthlyUsd, 0),
  )
  const usageBasedUsd = roundUsd(
    lineItems
      .filter((item) => item.category === 'usage')
      .reduce((sum, item) => sum + item.monthlyUsd, 0),
  )
  const monthlyTotalUsd = roundUsd(hourlyInfraUsd + usageBasedUsd)
  const annualTotalUsd = roundUsd(monthlyTotalUsd * 12)

  const topDrivers: CostDriverItem[] = lineItems
    .filter((item) => item.monthlyUsd > 0)
    .map((item) => ({
      id: item.id,
      service: item.service,
      category: item.category,
      monthlyUsd: item.monthlyUsd,
      sharePct: monthlyTotalUsd > 0 ? roundPct((item.monthlyUsd / monthlyTotalUsd) * 100) : 0,
    }))
    .sort((a, b) => b.monthlyUsd - a.monthlyUsd)

  // Warnings & optimization recommendations
  if (config.operatingHours === 0) {
    warnings.push(
      'Operating hours are set to 0 hr/mo; hourly compute, ALB, RDS, EKS, and NAT charges calculate to $0.00 while storage and data items still apply.',
    )
  }

  if (config.azCount > 1 && config.natGatewayCount === 1) {
    warnings.push(
      `Using 1 NAT Gateway across ${config.azCount} AZs saves hourly cost but introduces cross-AZ egress traffic and a single-AZ outbound dependency.`,
    )
  }

  if (config.natGatewayCount > 1) {
    const singleNatSavings = roundUsd(
      (config.natGatewayCount - 1) *
        config.operatingHours *
        SERVICE_UNIT_RATES.natGatewayHourlyUsd *
        mult,
    )
    optimizations.push({
      id: 'single-nat-dev',
      title: 'Single NAT Gateway in non-production',
      detail: `Reducing from ${config.natGatewayCount} to 1 NAT Gateway removes redundant hourly charges in dev/staging (keep 1 per AZ for production fault isolation).`,
      estimatedSavingsUsd: singleNatSavings,
    })
  }

  const activeNodeCount = config.eksEnabled ? config.eksNodeCount : config.ec2Count
  const activeNodeType = config.eksEnabled ? config.eksNodeType : config.instanceType

  if (config.operatingHours > 500 && activeNodeCount > 0) {
    const offHoursFraction = (config.operatingHours - 260) / config.operatingHours
    const hourlyComputeUsd =
      (config.eksEnabled
        ? lineItems.find((l) => l.id === 'eks-worker-nodes')?.monthlyUsd ?? 0
        : lineItems.find((l) => l.id === 'ec2-compute')?.monthlyUsd ?? 0) +
      (config.rdsEnabled && !config.rdsMultiAz
        ? lineItems.find((l) => l.id === 'rds-compute')?.monthlyUsd ?? 0
        : 0)
    const schedSavings = roundUsd(hourlyComputeUsd * offHoursFraction)
    if (schedSavings > 1) {
      optimizations.push({
        id: 'stop-idle-nonprod',
        title: 'Schedule idle non-prod environments off-hours',
        detail:
          'Stopping dev/staging compute outside business hours (~260 hr/mo instead of 730 hr/mo) significantly reduces hourly charges without affecting production.',
        estimatedSavingsUsd: schedSavings,
      })
    }
  }

  if (activeNodeType === 'm6i.large' && activeNodeCount > 0) {
    const diffPerHr =
      EC2_INSTANCE_RATES['m6i.large'].hourlyUsd - EC2_INSTANCE_RATES['t3.medium'].hourlyUsd
    const rightsizeSavings = roundUsd(activeNodeCount * config.operatingHours * diffPerHr * mult)
    optimizations.push({
      id: 'rightsize-compute',
      title: 'Evaluate rightsizing m6i.large → t3.medium',
      detail:
        'If sustained CPU and memory stay well below 8 GiB RAM, burstable t3.medium instances can cover steady web/staging workloads at lower cost.',
      estimatedSavingsUsd: rightsizeSavings,
    })
  }

  if (config.albCount >= 2) {
    optimizations.push({
      id: 'consolidate-alb',
      title: 'Review dual ALB necessity in non-prod',
      detail:
        'Separate external and internal ALBs improve tier isolation (as in the verified 3-tier VPC), whereas path-based routing on a single ALB lowers baseline load balancer cost in lower environments.',
    })
  }

  if (config.cloudwatchLogGb >= 20) {
    optimizations.push({
      id: 'cloudwatch-filtering',
      title: 'Filter noisy logs and set retention policies',
      detail:
        'Reducing verbose debug/health-check access logs and setting 14–30 day retention keeps CloudWatch Logs ingestion and storage predictable.',
    })
  }

  return {
    config,
    ledger: PRICING_LEDGER_META,
    regionMultiplier: mult,
    monthlyTotalUsd,
    annualTotalUsd,
    hourlyInfraUsd,
    usageBasedUsd,
    lineItems,
    topDrivers,
    optimizations,
    warnings,
    assumptions,
  }
}

export function compareConfigs(
  a: SharedInfraConfig,
  b: SharedInfraConfig,
): CostComparisonResult {
  const estimateA = calculateAwsCost(a)
  const estimateB = calculateAwsCost(b)
  const deltaMonthlyUsd = roundUsd(estimateB.monthlyTotalUsd - estimateA.monthlyTotalUsd)
  const deltaAnnualUsd = roundUsd(estimateB.annualTotalUsd - estimateA.annualTotalUsd)
  const deltaPct =
    estimateA.monthlyTotalUsd > 0
      ? roundPct((deltaMonthlyUsd / estimateA.monthlyTotalUsd) * 100)
      : deltaMonthlyUsd === 0
        ? 0
        : null

  const mapA = new Map(estimateA.lineItems.map((item) => [item.id, item]))
  const mapB = new Map(estimateB.lineItems.map((item) => [item.id, item]))
  const allIds = new Set<string>([...mapA.keys(), ...mapB.keys()])

  const perServiceDiff: ServiceDiffItem[] = Array.from(allIds)
    .map((id) => {
      const itemA = mapA.get(id)
      const itemB = mapB.get(id)
      const monthlyAUsd = itemA?.monthlyUsd ?? 0
      const monthlyBUsd = itemB?.monthlyUsd ?? 0
      const deltaUsd = roundUsd(monthlyBUsd - monthlyAUsd)
      const pct =
        monthlyAUsd > 0 ? roundPct((deltaUsd / monthlyAUsd) * 100) : deltaUsd === 0 ? 0 : null

      return {
        id,
        service: (itemB ?? itemA)?.service ?? id,
        category: (itemB ?? itemA)?.category ?? 'hourly',
        monthlyAUsd,
        monthlyBUsd,
        deltaUsd,
        deltaPct: pct,
      }
    })
    .sort((x, y) => Math.abs(y.deltaUsd) - Math.abs(x.deltaUsd))

  return {
    estimateA,
    estimateB,
    deltaMonthlyUsd,
    deltaAnnualUsd,
    deltaPct,
    perServiceDiff,
  }
}

export function exportCostJson(
  config: SharedInfraConfig,
  estimate: AwsCostEstimate,
): string {
  const sanitized = sanitizeInfraConfig(config)
  return JSON.stringify(
    {
      disclaimer: estimate.ledger.note,
      ledger: {
        label: estimate.ledger.label,
        isLivePricing: estimate.ledger.isLivePricing,
        dateChecked: estimate.ledger.dateChecked,
        sourceUrl: estimate.ledger.sourceUrl,
      },
      config: sanitized,
      summary: {
        region: sanitized.region,
        regionMultiplier: estimate.regionMultiplier,
        monthlyTotalUsd: estimate.monthlyTotalUsd,
        annualTotalUsd: estimate.annualTotalUsd,
        hourlyInfraUsd: estimate.hourlyInfraUsd,
        usageBasedUsd: estimate.usageBasedUsd,
      },
      lineItems: estimate.lineItems,
      topDrivers: estimate.topDrivers,
      optimizations: estimate.optimizations,
      warnings: estimate.warnings,
      assumptions: estimate.assumptions,
    },
    null,
    2,
  )
}

function escapeCsvCell(value: string | number): string {
  const raw = String(value)
  const needsFormulaGuard =
    typeof value === 'string' && /^[=+\-@\t\r]/.test(raw)
  const safe = needsFormulaGuard ? `'${raw}` : raw
  if (/[",\n\r]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`
  }
  return safe
}

export function exportCostCsv(
  config: SharedInfraConfig,
  estimate: AwsCostEstimate,
): string {
  const sanitized = sanitizeInfraConfig(config)
  const header = [
    'Service',
    'Category',
    'Quantity',
    'Unit Rate',
    'Formula',
    'Monthly USD',
    'Annual USD',
    'Region',
    'Pricing Disclaimer',
  ]

  const rows = estimate.lineItems.map((item) => [
    escapeCsvCell(item.service),
    escapeCsvCell(item.category),
    escapeCsvCell(item.quantityLabel),
    escapeCsvCell(item.unitRateLabel),
    escapeCsvCell(item.formula),
    escapeCsvCell(item.monthlyUsd.toFixed(2)),
    escapeCsvCell(roundUsd(item.monthlyUsd * 12).toFixed(2)),
    escapeCsvCell(sanitized.region),
    escapeCsvCell('Illustrative sample rate — not live AWS billing quote'),
  ])

  rows.push([
    escapeCsvCell('TOTAL'),
    escapeCsvCell('all'),
    escapeCsvCell(`Hourly $${estimate.hourlyInfraUsd.toFixed(2)} + Usage $${estimate.usageBasedUsd.toFixed(2)}`),
    escapeCsvCell(`${estimate.regionMultiplier.toFixed(2)}x region`),
    escapeCsvCell('Sum of rounded line items'),
    escapeCsvCell(estimate.monthlyTotalUsd.toFixed(2)),
    escapeCsvCell(estimate.annualTotalUsd.toFixed(2)),
    escapeCsvCell(sanitized.region),
    escapeCsvCell(estimate.ledger.note),
  ])

  return [header.map(escapeCsvCell).join(','), ...rows.map((r) => r.join(','))].join('\n')
}
