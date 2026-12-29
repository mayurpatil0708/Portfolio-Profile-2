import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { AWS_TOPOLOGY_SPEC } from '../../../data/awsTopology.ts'
import {
  COST_PRESETS,
  EC2_INSTANCE_RATES,
  PRICING_LEDGER_META,
  RDS_MYSQL_RATES,
  REGION_PRICING,
  SERVICE_UNIT_RATES,
  getCostPresetById,
} from '../aws-cost/pricingData.ts'
import {
  calculateAwsCost,
  compareConfigs,
  exportCostCsv,
  exportCostJson,
  sanitizeInfraConfig,
} from '../aws-cost/costEngine.ts'
import {
  ARCHITECTURE_MODELS,
  FAILURE_SCENARIOS,
  TRADEOFF_CATEGORIES,
  getArchitectureModelById,
} from '../architecture/architectureModels.ts'
import type { InfraArchId, SharedInfraConfig } from '../shared/labTypes.ts'

describe('AWS Cost pricingData & costEngine', () => {
  it('marks pricing ledger explicitly as illustrative non-live sample rates', () => {
    assert.equal(PRICING_LEDGER_META.isLivePricing, false)
    assert.equal(PRICING_LEDGER_META.sourceUrl, 'https://aws.amazon.com/pricing/')
    assert.match(PRICING_LEDGER_META.note.toLowerCase(), /illustrative|not live/)
    assert.equal(PRICING_LEDGER_META.defaultUsdToInrRate, 84)
    assert.equal(COST_PRESETS.length, 5)
    assert.deepEqual(
      COST_PRESETS.map((p) => p.id),
      ['single-instance', 'three-tier-aws', 'eks-kubernetes', 'ha-multi-az', 'custom'],
    )
  })

  it('computes exact hourly and storage charges in us-east-1 baseline (1.0x)', () => {
    const cfg: SharedInfraConfig = {
      region: 'us-east-1',
      instanceType: 't3.medium',
      ec2Count: 2,
      operatingHours: 730,
      ebsGbPerInstance: 50,
      s3Gb: 100,
      albCount: 1,
      rdsEnabled: true,
      rdsInstanceType: 'db.t3.small',
      rdsMultiAz: true,
      rdsStorageGb: 100,
      azCount: 2,
      natGatewayCount: 1,
      dataTransferGb: 100,
      cloudwatchLogGb: 10,
      eksEnabled: false,
      eksNodeCount: 0,
      eksNodeType: 't3.medium',
    }

    const est = calculateAwsCost(cfg)
    const byId = new Map(est.lineItems.map((i) => [i.id, i]))

    const expectedEc2 = Math.round(2 * 730 * EC2_INSTANCE_RATES['t3.medium'].hourlyUsd * 100) / 100
    const expectedEbs = Math.round(2 * 50 * SERVICE_UNIT_RATES.ebsGp3PerGbMonthUsd * 100) / 100
    const expectedS3 = Math.round(100 * SERVICE_UNIT_RATES.s3StandardPerGbMonthUsd * 100) / 100
    const expectedAlbBase = Math.round(730 * SERVICE_UNIT_RATES.albHourlyUsd * 100) / 100
    const expectedAlbLcu =
      Math.round(730 * SERVICE_UNIT_RATES.albEstimatedLcuBaseHourlyUsd * 100) / 100
    const expectedRdsCompute =
      Math.round(2 * 730 * RDS_MYSQL_RATES['db.t3.small'].hourlyUsd * 100) / 100
    const expectedRdsStorage =
      Math.round(100 * 2 * SERVICE_UNIT_RATES.rdsGp3StoragePerGbMonthUsd * 100) / 100
    const expectedNatHr = Math.round(730 * SERVICE_UNIT_RATES.natGatewayHourlyUsd * 100) / 100
    const expectedNatData = Math.round(100 * SERVICE_UNIT_RATES.natGatewayPerGbProcessedUsd * 100) / 100
    const expectedDto = Math.round(100 * SERVICE_UNIT_RATES.dataTransferOutPerGbUsd * 100) / 100
    const expectedCw = Math.round(10 * SERVICE_UNIT_RATES.cloudwatchLogsPerGbUsd * 100) / 100

    assert.equal(byId.get('ec2-compute')?.monthlyUsd, expectedEc2)
    assert.equal(byId.get('ebs-gp3')?.monthlyUsd, expectedEbs)
    assert.equal(byId.get('s3-standard')?.monthlyUsd, expectedS3)
    assert.equal(byId.get('alb-hourly')?.monthlyUsd, expectedAlbBase)
    assert.equal(byId.get('alb-lcu')?.monthlyUsd, expectedAlbLcu)
    assert.equal(byId.get('rds-compute')?.monthlyUsd, expectedRdsCompute)
    assert.equal(byId.get('rds-storage')?.monthlyUsd, expectedRdsStorage)
    assert.equal(byId.get('nat-hourly')?.monthlyUsd, expectedNatHr)
    assert.equal(byId.get('nat-data')?.monthlyUsd, expectedNatData)
    assert.equal(byId.get('data-transfer-out')?.monthlyUsd, expectedDto)
    assert.equal(byId.get('cloudwatch-logs')?.monthlyUsd, expectedCw)

    // Sum of rounded line items matches totals with zero cent drift
    const lineSum =
      Math.round(est.lineItems.reduce((acc, item) => acc + item.monthlyUsd, 0) * 100) / 100
    assert.equal(est.monthlyTotalUsd, lineSum)
    assert.equal(
      est.monthlyTotalUsd,
      Math.round((est.hourlyInfraUsd + est.usageBasedUsd) * 100) / 100,
    )
    assert.equal(est.annualTotalUsd, Math.round(est.monthlyTotalUsd * 12 * 100) / 100)
  })

  it('applies region multipliers accurately across ap-south-1 and eu-west-1', () => {
    const base = getCostPresetById('single-instance').config
    const estUs = calculateAwsCost({ ...base, region: 'us-east-1' })
    const estAp = calculateAwsCost({ ...base, region: 'ap-south-1' })
    const estEu = calculateAwsCost({ ...base, region: 'eu-west-1' })

    assert.equal(estUs.regionMultiplier, REGION_PRICING['us-east-1'].multiplier)
    assert.equal(estAp.regionMultiplier, REGION_PRICING['ap-south-1'].multiplier)
    assert.equal(estEu.regionMultiplier, REGION_PRICING['eu-west-1'].multiplier)
    assert.ok(estAp.monthlyTotalUsd > estUs.monthlyTotalUsd)
    assert.ok(estEu.monthlyTotalUsd > estAp.monthlyTotalUsd)
  })

  it('handles zero quantities cleanly with zero total and no NaN values', () => {
    const zeroCfg: SharedInfraConfig = {
      region: 'us-east-1',
      instanceType: 't3.micro',
      ec2Count: 0,
      operatingHours: 0,
      ebsGbPerInstance: 0,
      s3Gb: 0,
      albCount: 0,
      rdsEnabled: false,
      rdsInstanceType: 'db.t3.micro',
      rdsMultiAz: false,
      rdsStorageGb: 0,
      azCount: 1,
      natGatewayCount: 0,
      dataTransferGb: 0,
      cloudwatchLogGb: 0,
      eksEnabled: false,
      eksNodeCount: 0,
      eksNodeType: 't3.medium',
    }
    const est = calculateAwsCost(zeroCfg)
    assert.equal(est.monthlyTotalUsd, 0)
    assert.equal(est.annualTotalUsd, 0)
    assert.equal(est.hourlyInfraUsd, 0)
    assert.equal(est.usageBasedUsd, 0)
    assert.equal(est.topDrivers.length, 0)
    assert.ok(est.warnings.some((w) => w.toLowerCase().includes('operating hours')))
  })

  it('sanitizes negative, NaN, Infinity, and invalid enum values safely', () => {
    const dirty = {
      region: 'mars-1',
      instanceType: 'c99.mega',
      ec2Count: -5,
      operatingHours: Number.POSITIVE_INFINITY,
      ebsGbPerInstance: Number.NaN,
      s3Gb: -400,
      albCount: 999,
      rdsEnabled: true,
      rdsInstanceType: 'oracle.xl',
      rdsMultiAz: true,
      rdsStorageGb: -10,
      azCount: 9,
      natGatewayCount: -2,
      dataTransferGb: Number.NaN,
      cloudwatchLogGb: -50,
      eksEnabled: false,
      eksNodeCount: 999,
      eksNodeType: 'g5.xlarge',
    } as unknown as SharedInfraConfig

    const clean = sanitizeInfraConfig(dirty)
    assert.equal(clean.region, 'ap-south-1')
    assert.equal(clean.instanceType, 't3.medium')
    assert.equal(clean.ec2Count, 0)
    assert.equal(clean.operatingHours, 730)
    assert.equal(clean.ebsGbPerInstance, 30)
    assert.equal(clean.s3Gb, 0)
    assert.equal(clean.albCount, 10)
    assert.equal(clean.rdsInstanceType, 'db.t3.small')
    assert.equal(clean.rdsStorageGb, 0)
    assert.equal(clean.azCount, 2)
    assert.equal(clean.natGatewayCount, 0)
    assert.equal(clean.dataTransferGb, 200)
    assert.equal(clean.cloudwatchLogGb, 0)
    assert.equal(clean.eksNodeCount, 50)
    assert.equal(clean.eksNodeType, 't3.medium')

    const est = calculateAwsCost(dirty)
    assert.ok(Number.isFinite(est.monthlyTotalUsd))
    assert.ok(est.monthlyTotalUsd >= 0)
  })

  it('prevents double-counting EC2 instances when EKS is enabled', () => {
    const eksWithoutEc2 = calculateAwsCost({
      ...getCostPresetById('eks-kubernetes').config,
      eksEnabled: true,
      eksNodeCount: 2,
      eksNodeType: 't3.medium',
      ec2Count: 0,
    })
    const eksWithLeftoverEc2 = calculateAwsCost({
      ...getCostPresetById('eks-kubernetes').config,
      eksEnabled: true,
      eksNodeCount: 2,
      eksNodeType: 't3.medium',
      ec2Count: 6,
    })

    // Exact same cost — leftover ec2Count is never double-counted!
    assert.equal(eksWithLeftoverEc2.monthlyTotalUsd, eksWithoutEc2.monthlyTotalUsd)
    assert.equal(
      eksWithLeftoverEc2.lineItems.some((l) => l.id === 'ec2-compute'),
      false,
    )
    assert.equal(
      eksWithLeftoverEc2.lineItems.some((l) => l.id === 'eks-control-plane'),
      true,
    )
    assert.equal(
      eksWithLeftoverEc2.lineItems.some((l) => l.id === 'eks-worker-nodes'),
      true,
    )
    assert.ok(
      eksWithLeftoverEc2.warnings.some((w) => w.toLowerCase().includes('double-count')),
    )
  })

  it('computes A/B comparison deltas and per-service diffs accurately', () => {
    const small = getCostPresetById('single-instance').config
    const ha = getCostPresetById('ha-multi-az').config
    const diff = compareConfigs(small, ha)

    assert.equal(
      diff.deltaMonthlyUsd,
      Math.round((diff.estimateB.monthlyTotalUsd - diff.estimateA.monthlyTotalUsd) * 100) / 100,
    )
    assert.equal(
      diff.deltaAnnualUsd,
      Math.round((diff.estimateB.annualTotalUsd - diff.estimateA.annualTotalUsd) * 100) / 100,
    )
    assert.ok(diff.deltaMonthlyUsd > 0)
    assert.ok(diff.deltaPct !== null && diff.deltaPct > 0)
    assert.ok(diff.perServiceDiff.length > 0)

    const identical = compareConfigs(small, small)
    assert.equal(identical.deltaMonthlyUsd, 0)
    assert.equal(identical.deltaPct, 0)
  })

  it('exports valid JSON and RFC-safe CSV with pricing disclaimer', () => {
    const cfg = getCostPresetById('three-tier-aws').config
    const est = calculateAwsCost(cfg)

    const jsonText = exportCostJson(cfg, est)
    const parsed = JSON.parse(jsonText)
    assert.equal(parsed.ledger.isLivePricing, false)
    assert.equal(parsed.summary.monthlyTotalUsd, est.monthlyTotalUsd)
    assert.equal(parsed.lineItems.length, est.lineItems.length)

    const csvText = exportCostCsv(cfg, est)
    const lines = csvText.split('\n')
    assert.ok(lines.length === est.lineItems.length + 2) // header + rows + TOTAL
    assert.match(lines[0], /^Service,Category,Quantity,Unit Rate,Formula,Monthly USD,Annual USD,Region,Pricing Disclaimer$/)
    assert.match(lines[lines.length - 1], /^TOTAL,/)
    assert.ok(lines[lines.length - 1].includes(est.monthlyTotalUsd.toFixed(2)))
  })
})

describe('Architecture models & failure scenario integrity', () => {
  const expectedIds: InfraArchId[] = [
    'single-instance',
    'three-tier-aws',
    'ha-multi-az',
    'containerized',
    'eks-kubernetes',
    'serverless',
  ]

  it('defines all 6 architectures with accurate project badges and 9 qualitative trade-offs', () => {
    assert.equal(ARCHITECTURE_MODELS.length, 6)
    assert.deepEqual(
      ARCHITECTURE_MODELS.map((m) => m.id),
      expectedIds,
    )

    for (const model of ARCHITECTURE_MODELS) {
      if (model.id === 'three-tier-aws' || model.id === 'eks-kubernetes') {
        assert.equal(model.badge, 'Verified project')
        assert.ok(model.relatedProjectSlug)
      } else {
        assert.equal(model.badge, 'Reference model')
      }

      for (const { key } of TRADEOFF_CATEGORIES) {
        const text = model.tradeoffs[key]
        assert.equal(typeof text, 'string')
        assert.ok(text.trim().length >= 20, `${model.id}.tradeoffs.${key} should be descriptive`)
        // No fake uptime SLA percentages
        assert.equal(/99\.\d+%/.test(text), false, `Fake uptime SLA found in ${model.id}.${key}`)
      }
      // No ITISS Companion mentions
      assert.equal(/itiss/i.test(JSON.stringify(model)), false)
    }
  })

  it('preserves verified three-tier-aws VPC CIDR and all 8 /24 subnets', () => {
    const threeTier = getArchitectureModelById('three-tier-aws')
    assert.equal(threeTier.vpcCidr, AWS_TOPOLOGY_SPEC.vpcCidr)
    assert.equal(threeTier.vpcCidr, '192.168.0.0/16')
    assert.ok(threeTier.subnets)
    assert.equal(threeTier.subnets.length, 8)
    assert.deepEqual(
      threeTier.subnets.map((s) => s.cidr),
      AWS_TOPOLOGY_SPEC.subnets.map((s) => s.cidr),
    )

    const nodeText = threeTier.nodes.map((n) => `${n.sublabel} ${n.subnetCidr ?? ''}`).join(' ')
    for (const subnet of AWS_TOPOLOGY_SPEC.subnets) {
      assert.ok(nodeText.includes(subnet.cidr), `Missing verified subnet CIDR ${subnet.cidr}`)
    }
  })

  it('validates all edge endpoints and all 5 failure scenarios reference existing nodes/edges', () => {
    assert.equal(FAILURE_SCENARIOS.length, 5)
    for (const model of ARCHITECTURE_MODELS) {
      const nodeIds = new Set(model.nodes.map((n) => n.id))
      const edgeIds = new Set(model.edges.map((e) => e.id))
      assert.equal(nodeIds.size, model.nodes.length, `Duplicate node ID in ${model.id}`)
      assert.equal(edgeIds.size, model.edges.length, `Duplicate edge ID in ${model.id}`)

      for (const edge of model.edges) {
        assert.ok(nodeIds.has(edge.from), `${model.id} edge ${edge.id} missing from=${edge.from}`)
        assert.ok(nodeIds.has(edge.to), `${model.id} edge ${edge.id} missing to=${edge.to}`)
      }

      for (const scenario of FAILURE_SCENARIOS) {
        const resp = model.failureResponses[scenario.id]
        assert.ok(resp, `${model.id} missing scenario ${scenario.id}`)
        assert.equal(resp.scenarioId, scenario.id)
        assert.ok(['contained', 'degraded', 'outage'].includes(resp.impactLevel))
        assert.ok(resp.steps.length >= 2, `${model.id}/${scenario.id} should include ordered steps`)

        for (const nid of [...resp.affectedNodeIds, ...resp.degradedNodeIds, ...resp.reroutedNodeIds]) {
          assert.ok(nodeIds.has(nid), `${model.id}/${scenario.id} references unknown node ${nid}`)
        }
        for (const eid of [...resp.affectedEdgeIds, ...resp.reroutedEdgeIds]) {
          assert.ok(edgeIds.has(eid), `${model.id}/${scenario.id} references unknown edge ${eid}`)
        }
      }
    }
  })

  it('produces valid Cost Estimator handoff configs for every architecture model', () => {
    for (const model of ARCHITECTURE_MODELS) {
      const clean = sanitizeInfraConfig(model.defaultCostConfig)
      assert.equal(clean.sourceArchitectureId, model.id)
      const est = calculateAwsCost(model.defaultCostConfig)
      assert.ok(Number.isFinite(est.monthlyTotalUsd))
      assert.ok(est.monthlyTotalUsd >= 0)
      if (model.id === 'eks-kubernetes') {
        assert.equal(clean.eksEnabled, true)
        assert.equal(clean.ec2Count, 0)
      }
    }
  })
})
