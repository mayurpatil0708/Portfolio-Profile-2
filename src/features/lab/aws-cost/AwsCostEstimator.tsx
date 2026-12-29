import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { motion } from 'framer-motion'
import {
  AlertTriangle,
  ArrowRight,
  ChevronDown,
  ChevronUp,
  Download,
  ExternalLink,
  GitCompare,
  Info,
  Lightbulb,
  Printer,
  RotateCcw,
  Share2,
} from 'lucide-react'
import type { SharedInfraConfig } from '../shared/labTypes.ts'
import { getLabTransition } from '../LabMotion.ts'
import {
  COST_PRESETS,
  INFRA_LIMITS,
  PRICING_LEDGER_META,
  REGION_PRICING,
  VALID_EC2_TYPES,
  VALID_EKS_NODE_TYPES,
  VALID_RDS_TYPES,
  VALID_REGIONS,
  getCostPresetById,
  type CostPresetId,
} from './pricingData.ts'
import {
  calculateAwsCost,
  compareConfigs,
  exportCostCsv,
  exportCostJson,
  sanitizeInfraConfig,
} from './costEngine.ts'

export interface AwsCostEstimatorProps {
  config: SharedInfraConfig
  onChangeConfig: (c: SharedInfraConfig) => void
  onOpenArchitecture: () => void
  onEstimateEvaluated?: (monthlyUsd: number, config: SharedInfraConfig) => void
  onShareEstimate?: (monthlyUsd: number) => void
  reducedMotion: boolean
}

function formatUsd(value: number): string {
  return `$${value.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
}

function formatInr(usd: number, rate: number): string {
  const inr = Math.round(usd * rate)
  return `₹${inr.toLocaleString('en-IN')}`
}

function configsMatchPreset(a: SharedInfraConfig, b: SharedInfraConfig): boolean {
  return (
    a.region === b.region &&
    a.instanceType === b.instanceType &&
    a.ec2Count === b.ec2Count &&
    a.operatingHours === b.operatingHours &&
    a.ebsGbPerInstance === b.ebsGbPerInstance &&
    a.s3Gb === b.s3Gb &&
    a.albCount === b.albCount &&
    a.rdsEnabled === b.rdsEnabled &&
    a.rdsInstanceType === b.rdsInstanceType &&
    a.rdsMultiAz === b.rdsMultiAz &&
    a.rdsStorageGb === b.rdsStorageGb &&
    a.azCount === b.azCount &&
    a.natGatewayCount === b.natGatewayCount &&
    a.dataTransferGb === b.dataTransferGb &&
    a.cloudwatchLogGb === b.cloudwatchLogGb &&
    a.eksEnabled === b.eksEnabled &&
    a.eksNodeCount === b.eksNodeCount &&
    a.eksNodeType === b.eksNodeType
  )
}

function triggerDownload(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}

export function AwsCostEstimator({
  config,
  onChangeConfig,
  onOpenArchitecture,
  onEstimateEvaluated,
  onShareEstimate,
  reducedMotion,
}: AwsCostEstimatorProps) {
  const idPrefix = useId()
  const [monthlyBudgetRaw, setMonthlyBudgetRaw] = useState<string>('')
  const [showInr, setShowInr] = useState(false)
  const [usdToInrRate, setUsdToInrRate] = useState<number>(PRICING_LEDGER_META.defaultUsdToInrRate)
  const [expandedLineIds, setExpandedLineIds] = useState<Record<string, boolean>>({})
  const [compareOpen, setCompareOpen] = useState(false)
  const [comparePresetId, setComparePresetId] = useState<CostPresetId>('single-instance')
  const lastReportedKeyRef = useRef<string>('')

  const sanitizedConfig = useMemo(() => sanitizeInfraConfig(config), [config])
  const estimate = useMemo(() => calculateAwsCost(sanitizedConfig), [sanitizedConfig])

  const activePresetId = useMemo<CostPresetId>(() => {
    const matched = COST_PRESETS.find(
      (preset) => preset.id !== 'custom' && configsMatchPreset(sanitizedConfig, preset.config),
    )
    return matched ? matched.id : 'custom'
  }, [sanitizedConfig])

  const comparePreset = useMemo(() => getCostPresetById(comparePresetId), [comparePresetId])
  const comparison = useMemo(
    () => (compareOpen ? compareConfigs(comparePreset.config, sanitizedConfig) : null),
    [compareOpen, comparePreset.config, sanitizedConfig],
  )

  const budgetUsd = useMemo(() => {
    if (!monthlyBudgetRaw.trim()) return null
    const parsed = Number(monthlyBudgetRaw)
    if (!Number.isFinite(parsed) || parsed <= 0) return null
    return Math.min(INFRA_LIMITS.monthlyBudgetUsd.max, parsed)
  }, [monthlyBudgetRaw])

  const budgetRatioPct =
    budgetUsd && budgetUsd > 0 ? (estimate.monthlyTotalUsd / budgetUsd) * 100 : 0
  const budgetDeltaUsd = budgetUsd ? estimate.monthlyTotalUsd - budgetUsd : 0

  const hourlySharePct =
    estimate.monthlyTotalUsd > 0
      ? Math.round((estimate.hourlyInfraUsd / estimate.monthlyTotalUsd) * 100)
      : 0
  const usageSharePct = estimate.monthlyTotalUsd > 0 ? 100 - hourlySharePct : 0

  const maxDriverUsd = estimate.topDrivers[0]?.monthlyUsd ?? 0

  useEffect(() => {
    if (!onEstimateEvaluated) return
    const key = JSON.stringify([estimate.monthlyTotalUsd, sanitizedConfig])
    if (lastReportedKeyRef.current === key) return
    lastReportedKeyRef.current = key
    onEstimateEvaluated(estimate.monthlyTotalUsd, sanitizedConfig)
  }, [estimate.monthlyTotalUsd, onEstimateEvaluated, sanitizedConfig])

  const updateField = <K extends keyof SharedInfraConfig>(
    field: K,
    value: SharedInfraConfig[K],
  ) => {
    const next = sanitizeInfraConfig({
      ...sanitizedConfig,
      [field]: value,
      sourceLabel: sanitizedConfig.sourceLabel,
    })
    onChangeConfig(next)
  }

  const handleSelectPreset = (presetId: CostPresetId) => {
    if (presetId === 'custom') {
      onChangeConfig({
        ...sanitizedConfig,
        sourceArchitectureId: undefined,
        sourceLabel: 'Custom configuration',
      })
      return
    }
    const preset = getCostPresetById(presetId)
    onChangeConfig({ ...preset.config })
    if (comparePresetId === presetId) {
      setComparePresetId(presetId === 'single-instance' ? 'three-tier-aws' : 'single-instance')
    }
  }

  const toggleLineItem = (lineId: string) => {
    setExpandedLineIds((prev) => ({ ...prev, [lineId]: !prev[lineId] }))
  }

  const handleDownloadJson = () => {
    triggerDownload(
      `aws-cost-estimate-${sanitizedConfig.region}.json`,
      exportCostJson(sanitizedConfig, estimate),
      'application/json;charset=utf-8',
    )
  }

  const handleDownloadCsv = () => {
    triggerDownload(
      `aws-cost-estimate-${sanitizedConfig.region}.csv`,
      exportCostCsv(sanitizedConfig, estimate),
      'text/csv;charset=utf-8',
    )
  }

  const handlePrint = () => {
    if (typeof window !== 'undefined' && typeof window.print === 'function') {
      window.print()
    }
  }

  const barTransition = getLabTransition(0.28, reducedMotion)

  return (
    <section
      aria-label="Illustrative AWS Cost Estimator"
      className="space-y-6"
    >
      {/* Top Disclosure Bar */}
      <div className="flex flex-col gap-3 border-b border-[var(--lab-border)] pb-4 md:flex-row md:items-center md:justify-between">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center rounded border border-[var(--lab-warning)] bg-[color-mix(in_srgb,var(--lab-warning)_12%,transparent)] px-2 py-0.5 font-mono text-[11px] font-medium uppercase tracking-[0.06em] text-[var(--lab-warning)]">
              Illustrative AWS cost estimate
            </span>
            {sanitizedConfig.sourceLabel && (
              <span className="inline-flex items-center rounded border border-[var(--lab-border)] bg-[var(--lab-raised)] px-2 py-0.5 font-mono text-[11px] text-[var(--lab-text-secondary)]">
                Source: {sanitizedConfig.sourceLabel}
              </span>
            )}
          </div>
          <p className="font-sans text-[13.5px] leading-[1.5] text-[var(--lab-text-secondary)]">
            {PRICING_LEDGER_META.note}{' '}
            <span className="font-mono text-[12px] text-[var(--lab-text-muted)]">
              Sample ledger checked {PRICING_LEDGER_META.dateChecked}.
            </span>{' '}
            <a
              href={PRICING_LEDGER_META.sourceUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 font-mono text-[12px] text-[var(--lab-accent)] underline underline-offset-4 hover:opacity-80"
            >
              AWS Pricing
              <ExternalLink className="h-3 w-3" aria-hidden="true" />
            </a>
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenArchitecture}
          className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-md border border-[var(--lab-border)] bg-[var(--lab-raised)] px-3.5 font-mono text-[12px] font-medium text-[var(--lab-text)] transition-colors hover:border-[var(--lab-accent)] hover:bg-[var(--lab-interactive)]"
        >
          <span>Compare architectures</span>
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>

      {/* Presets Bar */}
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-mono text-[11.5px] font-medium uppercase tracking-[0.07em] text-[var(--lab-text-muted)]">
            Architecture presets
          </h2>
          <button
            type="button"
            onClick={() => handleSelectPreset('three-tier-aws')}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded px-2 font-mono text-[11.5px] text-[var(--lab-text-secondary)] transition-colors hover:text-[var(--lab-text)]"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Reset default</span>
          </button>
        </div>
        <div
          className="flex flex-wrap gap-2"
          role="group"
          aria-label="Infrastructure cost presets"
        >
          {COST_PRESETS.map((preset) => {
            const isActive = activePresetId === preset.id
            return (
              <button
                key={preset.id}
                type="button"
                aria-pressed={isActive}
                onClick={() => handleSelectPreset(preset.id)}
                className={`min-h-[44px] rounded-md border px-3.5 text-left font-sans text-[13px] font-medium transition-colors ${
                  isActive
                    ? 'border-[var(--lab-vermilion)] bg-[color-mix(in_srgb,var(--lab-vermilion)_13%,var(--lab-surface))] text-[var(--lab-text)]'
                    : 'border-[var(--lab-border)] bg-[var(--lab-surface)] text-[var(--lab-text-secondary)] hover:border-[var(--lab-text-muted)] hover:text-[var(--lab-text)]'
                }`}
              >
                {preset.name}
              </button>
            )
          })}
        </div>
      </div>

      {/* Main Split Workspace */}
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] lg:items-start">
        {/* Left Column: Configuration Panel */}
        <div className="divide-y divide-[var(--lab-border)] rounded-lg border border-[var(--lab-border)] bg-[var(--lab-surface)]">
          {/* Group 1: Region, Budget & Currency */}
          <div className="space-y-4 p-4 sm:p-5">
            <h2 className="font-display text-[17px] font-semibold tracking-[-0.015em] text-[var(--lab-text)]">
              Region &amp; planning options
            </h2>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5 sm:col-span-2">
                <label
                  htmlFor={`${idPrefix}-region`}
                  className="block font-mono text-[11.5px] uppercase tracking-[0.05em] text-[var(--lab-text-secondary)]"
                >
                  AWS region
                </label>
                <select
                  id={`${idPrefix}-region`}
                  value={sanitizedConfig.region}
                  aria-label="AWS region"
                  aria-describedby={`${idPrefix}-region-helper`}
                  onChange={(e) =>
                    updateField('region', e.target.value as SharedInfraConfig['region'])
                  }
                  className="min-h-[44px] w-full rounded-md border border-[var(--lab-border)] bg-[var(--lab-raised)] px-3 font-mono text-[13px] text-[var(--lab-text)]"
                >
                  {VALID_REGIONS.map((regionId) => {
                    const spec = REGION_PRICING[regionId]
                    return (
                      <option key={regionId} value={regionId}>
                        {spec.cityLabel} · {spec.shortLabel}
                      </option>
                    )
                  })}
                </select>
                <p
                  id={`${idPrefix}-region-helper`}
                  className="font-mono text-[11.5px] text-[var(--lab-text-secondary)]"
                >
                  {REGION_PRICING[sanitizedConfig.region].label} ·{' '}
                  {REGION_PRICING[sanitizedConfig.region].multiplier.toFixed(2)}× multiplier ·{' '}
                  {REGION_PRICING[sanitizedConfig.region].note}
                </p>
              </div>

              <div className="space-y-1.5 sm:col-span-2">
                <label
                  htmlFor={`${idPrefix}-budget`}
                  className="block font-mono text-[11.5px] uppercase tracking-[0.05em] text-[var(--lab-text-secondary)]"
                >
                  Monthly budget (USD, optional)
                </label>
                <input
                  id={`${idPrefix}-budget`}
                  type="number"
                  min={0}
                  max={INFRA_LIMITS.monthlyBudgetUsd.max}
                  step={10}
                  inputMode="decimal"
                  placeholder="e.g. 250"
                  value={monthlyBudgetRaw}
                  onChange={(e) => setMonthlyBudgetRaw(e.target.value)}
                  className="min-h-[44px] w-full rounded-md border border-[var(--lab-border)] bg-[var(--lab-raised)] px-3 font-mono text-[13px] tabular-nums text-[var(--lab-text)] placeholder:text-[var(--lab-text-muted)]"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                aria-pressed={showInr}
                onClick={() => setShowInr((prev) => !prev)}
                className={`min-h-[44px] rounded-md border px-3 font-mono text-[12px] transition-colors ${
                  showInr
                    ? 'border-[var(--lab-accent)] bg-[color-mix(in_srgb,var(--lab-accent)_14%,var(--lab-raised))] text-[var(--lab-text)]'
                    : 'border-[var(--lab-border)] bg-[var(--lab-raised)] text-[var(--lab-text-secondary)] hover:text-[var(--lab-text)]'
                }`}
              >
                {showInr ? 'Showing USD + INR (approx.)' : 'Show approximate INR'}
              </button>

              {showInr && (
                <div className="flex items-center gap-2">
                  <label
                    htmlFor={`${idPrefix}-fx`}
                    className="font-mono text-[11.5px] text-[var(--lab-text-secondary)]"
                  >
                    1 USD ≈ ₹
                  </label>
                  <input
                    id={`${idPrefix}-fx`}
                    type="number"
                    min={INFRA_LIMITS.usdToInrRate.min}
                    max={INFRA_LIMITS.usdToInrRate.max}
                    step={0.5}
                    value={usdToInrRate}
                    onChange={(e) => {
                      const next = Number(e.target.value)
                      if (Number.isFinite(next) && next >= INFRA_LIMITS.usdToInrRate.min) {
                        setUsdToInrRate(Math.min(INFRA_LIMITS.usdToInrRate.max, next))
                      }
                    }}
                    className="min-h-[44px] w-20 rounded-md border border-[var(--lab-border)] bg-[var(--lab-raised)] px-2.5 font-mono text-[13px] tabular-nums text-[var(--lab-text)]"
                  />
                  <span className="font-mono text-[11px] text-[var(--lab-text-muted)]">
                    Editable · approx.
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* Group 2: Compute (EC2 or EKS — mutually exclusive billing) */}
          <div className="space-y-4 p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-[17px] font-semibold tracking-[-0.015em] text-[var(--lab-text)]">
                Compute &amp; storage
              </h2>
              <button
                type="button"
                role="switch"
                aria-checked={sanitizedConfig.eksEnabled}
                onClick={() => updateField('eksEnabled', !sanitizedConfig.eksEnabled)}
                className={`inline-flex min-h-[44px] items-center gap-2 rounded-md border px-3 font-mono text-[12px] font-medium transition-colors ${
                  sanitizedConfig.eksEnabled
                    ? 'border-[var(--lab-k8s-blue)] bg-[color-mix(in_srgb,var(--lab-k8s-blue)_15%,var(--lab-raised))] text-[var(--lab-text)]'
                    : 'border-[var(--lab-border)] bg-[var(--lab-raised)] text-[var(--lab-text-secondary)] hover:text-[var(--lab-text)]'
                }`}
              >
                <span
                  className={`h-2 w-2 rounded-full ${
                    sanitizedConfig.eksEnabled ? 'bg-[var(--lab-k8s-blue)]' : 'bg-[var(--lab-text-muted)]'
                  }`}
                  aria-hidden="true"
                />
                <span>{sanitizedConfig.eksEnabled ? 'EKS enabled' : 'Enable EKS'}</span>
              </button>
            </div>

            {sanitizedConfig.eksEnabled ? (
              <div className="space-y-3">
                <p className="rounded-md border border-[var(--lab-border)] bg-[var(--lab-raised)] px-3 py-2 font-sans text-[12.5px] leading-[1.45] text-[var(--lab-text-secondary)]">
                  EKS owns compute billing (control plane + worker nodes). Standalone EC2 count is excluded so instances are not double-counted.
                </p>
                {sanitizedConfig.ec2Count > 0 && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-[var(--lab-warning)] bg-[color-mix(in_srgb,var(--lab-warning)_10%,transparent)] px-3 py-2 font-mono text-[11.5px] text-[var(--lab-warning)]">
                    <span>Standalone ec2Count ({sanitizedConfig.ec2Count}) ignored while EKS is active.</span>
                    <button
                      type="button"
                      onClick={() => updateField('ec2Count', 0)}
                      className="min-h-[44px] rounded px-2 underline underline-offset-4 hover:opacity-80"
                    >
                      Set ec2Count to 0
                    </button>
                  </div>
                )}
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <label
                      htmlFor={`${idPrefix}-eks-type`}
                      className="block font-mono text-[11.5px] uppercase tracking-[0.05em] text-[var(--lab-text-secondary)]"
                    >
                      EKS worker node type
                    </label>
                    <select
                      id={`${idPrefix}-eks-type`}
                      value={sanitizedConfig.eksNodeType}
                      onChange={(e) =>
                        updateField('eksNodeType', e.target.value as SharedInfraConfig['eksNodeType'])
                      }
                      className="min-h-[44px] w-full rounded-md border border-[var(--lab-border)] bg-[var(--lab-raised)] px-3 font-mono text-[13px] text-[var(--lab-text)]"
                    >
                      {VALID_EKS_NODE_TYPES.map((t) => (
                        <option key={t} value={t}>
                          {t}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor={`${idPrefix}-eks-count`}
                      className="block font-mono text-[11.5px] uppercase tracking-[0.05em] text-[var(--lab-text-secondary)]"
                    >
                      EKS worker nodes (0–{INFRA_LIMITS.eksNodeCount.max})
                    </label>
                    <input
                      id={`${idPrefix}-eks-count`}
                      type="number"
                      min={INFRA_LIMITS.eksNodeCount.min}
                      max={INFRA_LIMITS.eksNodeCount.max}
                      step={1}
                      value={sanitizedConfig.eksNodeCount}
                      onChange={(e) => updateField('eksNodeCount', Number(e.target.value))}
                      className="min-h-[44px] w-full rounded-md border border-[var(--lab-border)] bg-[var(--lab-raised)] px-3 font-mono text-[13px] tabular-nums text-[var(--lab-text)]"
                    />
                  </div>
                </div>
              </div>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label
                    htmlFor={`${idPrefix}-ec2-type`}
                    className="block font-mono text-[11.5px] uppercase tracking-[0.05em] text-[var(--lab-text-secondary)]"
                  >
                    EC2 instance type
                  </label>
                  <select
                    id={`${idPrefix}-ec2-type`}
                    value={sanitizedConfig.instanceType}
                    onChange={(e) =>
                      updateField('instanceType', e.target.value as SharedInfraConfig['instanceType'])
                    }
                    className="min-h-[44px] w-full rounded-md border border-[var(--lab-border)] bg-[var(--lab-raised)] px-3 font-mono text-[13px] text-[var(--lab-text)]"
                  >
                    {VALID_EC2_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor={`${idPrefix}-ec2-count`}
                    className="block font-mono text-[11.5px] uppercase tracking-[0.05em] text-[var(--lab-text-secondary)]"
                  >
                    EC2 instance count (0–{INFRA_LIMITS.ec2Count.max})
                  </label>
                  <input
                    id={`${idPrefix}-ec2-count`}
                    type="number"
                    min={INFRA_LIMITS.ec2Count.min}
                    max={INFRA_LIMITS.ec2Count.max}
                    step={1}
                    value={sanitizedConfig.ec2Count}
                    onChange={(e) => updateField('ec2Count', Number(e.target.value))}
                    className="min-h-[44px] w-full rounded-md border border-[var(--lab-border)] bg-[var(--lab-raised)] px-3 font-mono text-[13px] tabular-nums text-[var(--lab-text)]"
                  />
                </div>
              </div>
            )}

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label
                  htmlFor={`${idPrefix}-hours`}
                  className="block font-mono text-[11.5px] uppercase tracking-[0.05em] text-[var(--lab-text-secondary)]"
                >
                  Operating hours / mo (0–744)
                </label>
                <input
                  id={`${idPrefix}-hours`}
                  type="number"
                  min={INFRA_LIMITS.operatingHours.min}
                  max={INFRA_LIMITS.operatingHours.max}
                  step={10}
                  value={sanitizedConfig.operatingHours}
                  onChange={(e) => updateField('operatingHours', Number(e.target.value))}
                  className="min-h-[44px] w-full rounded-md border border-[var(--lab-border)] bg-[var(--lab-raised)] px-3 font-mono text-[13px] tabular-nums text-[var(--lab-text)]"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor={`${idPrefix}-ebs`}
                  className="block font-mono text-[11.5px] uppercase tracking-[0.05em] text-[var(--lab-text-secondary)]"
                >
                  EBS gp3 / node (GB)
                </label>
                <input
                  id={`${idPrefix}-ebs`}
                  type="number"
                  min={INFRA_LIMITS.ebsGbPerInstance.min}
                  max={INFRA_LIMITS.ebsGbPerInstance.max}
                  step={10}
                  value={sanitizedConfig.ebsGbPerInstance}
                  onChange={(e) => updateField('ebsGbPerInstance', Number(e.target.value))}
                  className="min-h-[44px] w-full rounded-md border border-[var(--lab-border)] bg-[var(--lab-raised)] px-3 font-mono text-[13px] tabular-nums text-[var(--lab-text)]"
                />
              </div>
            </div>
          </div>

          {/* Group 3: Database (RDS MySQL) */}
          <div className="space-y-4 p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-[17px] font-semibold tracking-[-0.015em] text-[var(--lab-text)]">
                RDS MySQL database
              </h2>
              <button
                type="button"
                role="switch"
                aria-checked={sanitizedConfig.rdsEnabled}
                onClick={() => updateField('rdsEnabled', !sanitizedConfig.rdsEnabled)}
                className={`inline-flex min-h-[44px] items-center gap-2 rounded-md border px-3 font-mono text-[12px] font-medium transition-colors ${
                  sanitizedConfig.rdsEnabled
                    ? 'border-[var(--lab-healthy)] bg-[color-mix(in_srgb,var(--lab-healthy)_14%,var(--lab-raised))] text-[var(--lab-text)]'
                    : 'border-[var(--lab-border)] bg-[var(--lab-raised)] text-[var(--lab-text-secondary)] hover:text-[var(--lab-text)]'
                }`}
              >
                <span
                  className={`h-2 w-2 rounded-full ${
                    sanitizedConfig.rdsEnabled ? 'bg-[var(--lab-healthy)]' : 'bg-[var(--lab-text-muted)]'
                  }`}
                  aria-hidden="true"
                />
                <span>{sanitizedConfig.rdsEnabled ? 'RDS enabled' : 'RDS disabled'}</span>
              </button>
            </div>

            {sanitizedConfig.rdsEnabled && (
              <div className="space-y-3">
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <label
                      htmlFor={`${idPrefix}-rds-type`}
                      className="block font-mono text-[11.5px] uppercase tracking-[0.05em] text-[var(--lab-text-secondary)]"
                    >
                      DB instance class
                    </label>
                    <select
                      id={`${idPrefix}-rds-type`}
                      value={sanitizedConfig.rdsInstanceType}
                      onChange={(e) =>
                        updateField(
                          'rdsInstanceType',
                          e.target.value as SharedInfraConfig['rdsInstanceType'],
                        )
                      }
                      className="min-h-[44px] w-full rounded-md border border-[var(--lab-border)] bg-[var(--lab-raised)] px-3 font-mono text-[13px] text-[var(--lab-text)]"
                    >
                      {VALID_RDS_TYPES.map((t) => (
                        <option key={t} value={t}>
                          {t}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor={`${idPrefix}-rds-gb`}
                      className="block font-mono text-[11.5px] uppercase tracking-[0.05em] text-[var(--lab-text-secondary)]"
                    >
                      RDS gp3 storage (GB)
                    </label>
                    <input
                      id={`${idPrefix}-rds-gb`}
                      type="number"
                      min={INFRA_LIMITS.rdsStorageGb.min}
                      max={INFRA_LIMITS.rdsStorageGb.max}
                      step={20}
                      value={sanitizedConfig.rdsStorageGb}
                      onChange={(e) => updateField('rdsStorageGb', Number(e.target.value))}
                      className="min-h-[44px] w-full rounded-md border border-[var(--lab-border)] bg-[var(--lab-raised)] px-3 font-mono text-[13px] tabular-nums text-[var(--lab-text)]"
                    />
                  </div>
                </div>

                <button
                  type="button"
                  role="switch"
                  aria-checked={sanitizedConfig.rdsMultiAz}
                  onClick={() => updateField('rdsMultiAz', !sanitizedConfig.rdsMultiAz)}
                  className={`flex min-h-[44px] w-full items-center justify-between rounded-md border px-3.5 font-mono text-[12px] transition-colors ${
                    sanitizedConfig.rdsMultiAz
                      ? 'border-[var(--lab-healthy)] bg-[color-mix(in_srgb,var(--lab-healthy)_12%,var(--lab-raised))] text-[var(--lab-text)]'
                      : 'border-[var(--lab-border)] bg-[var(--lab-raised)] text-[var(--lab-text-secondary)]'
                  }`}
                >
                  <span>Multi-AZ standby (×2 instance &amp; storage)</span>
                  <span className="font-semibold">
                    {sanitizedConfig.rdsMultiAz ? 'ON' : 'OFF'}
                  </span>
                </button>
              </div>
            )}
          </div>

          {/* Group 4: Networking, Edge, Object Storage & Logs */}
          <div className="space-y-4 p-4 sm:p-5">
            <h2 className="font-display text-[17px] font-semibold tracking-[-0.015em] text-[var(--lab-text)]">
              Networking, S3 &amp; telemetry
            </h2>

            <div className="space-y-1.5">
              <span className="block font-mono text-[11.5px] uppercase tracking-[0.05em] text-[var(--lab-text-secondary)]">
                Availability Zones
              </span>
              <div className="grid grid-cols-3 gap-2" role="group" aria-label="Availability Zone count">
                {([1, 2, 3] as const).map((az) => (
                  <button
                    key={az}
                    type="button"
                    aria-pressed={sanitizedConfig.azCount === az}
                    onClick={() => updateField('azCount', az)}
                    className={`min-h-[44px] rounded-md border font-mono text-[12.5px] font-medium transition-colors ${
                      sanitizedConfig.azCount === az
                        ? 'border-[var(--lab-accent)] bg-[color-mix(in_srgb,var(--lab-accent)_14%,var(--lab-raised))] text-[var(--lab-text)]'
                        : 'border-[var(--lab-border)] bg-[var(--lab-raised)] text-[var(--lab-text-secondary)] hover:text-[var(--lab-text)]'
                    }`}
                  >
                    {az} AZ{az > 1 ? 's' : ''}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label
                  htmlFor={`${idPrefix}-alb`}
                  className="block font-mono text-[11.5px] uppercase tracking-[0.05em] text-[var(--lab-text-secondary)]"
                >
                  ALBs (0–{INFRA_LIMITS.albCount.max})
                </label>
                <input
                  id={`${idPrefix}-alb`}
                  type="number"
                  min={INFRA_LIMITS.albCount.min}
                  max={INFRA_LIMITS.albCount.max}
                  step={1}
                  value={sanitizedConfig.albCount}
                  onChange={(e) => updateField('albCount', Number(e.target.value))}
                  className="min-h-[44px] w-full rounded-md border border-[var(--lab-border)] bg-[var(--lab-raised)] px-3 font-mono text-[13px] tabular-nums text-[var(--lab-text)]"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor={`${idPrefix}-nat`}
                  className="block font-mono text-[11.5px] uppercase tracking-[0.05em] text-[var(--lab-text-secondary)]"
                >
                  NAT Gateways (0–{INFRA_LIMITS.natGatewayCount.max})
                </label>
                <input
                  id={`${idPrefix}-nat`}
                  type="number"
                  min={INFRA_LIMITS.natGatewayCount.min}
                  max={INFRA_LIMITS.natGatewayCount.max}
                  step={1}
                  value={sanitizedConfig.natGatewayCount}
                  onChange={(e) => updateField('natGatewayCount', Number(e.target.value))}
                  className="min-h-[44px] w-full rounded-md border border-[var(--lab-border)] bg-[var(--lab-raised)] px-3 font-mono text-[13px] tabular-nums text-[var(--lab-text)]"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor={`${idPrefix}-dto`}
                  className="block font-mono text-[11.5px] uppercase tracking-[0.05em] text-[var(--lab-text-secondary)]"
                >
                  Data transfer out (GB/mo)
                </label>
                <input
                  id={`${idPrefix}-dto`}
                  type="number"
                  min={INFRA_LIMITS.dataTransferGb.min}
                  max={INFRA_LIMITS.dataTransferGb.max}
                  step={25}
                  value={sanitizedConfig.dataTransferGb}
                  onChange={(e) => updateField('dataTransferGb', Number(e.target.value))}
                  className="min-h-[44px] w-full rounded-md border border-[var(--lab-border)] bg-[var(--lab-raised)] px-3 font-mono text-[13px] tabular-nums text-[var(--lab-text)]"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor={`${idPrefix}-s3`}
                  className="block font-mono text-[11.5px] uppercase tracking-[0.05em] text-[var(--lab-text-secondary)]"
                >
                  S3 Standard (GB-mo)
                </label>
                <input
                  id={`${idPrefix}-s3`}
                  type="number"
                  min={INFRA_LIMITS.s3Gb.min}
                  max={INFRA_LIMITS.s3Gb.max}
                  step={10}
                  value={sanitizedConfig.s3Gb}
                  onChange={(e) => updateField('s3Gb', Number(e.target.value))}
                  className="min-h-[44px] w-full rounded-md border border-[var(--lab-border)] bg-[var(--lab-raised)] px-3 font-mono text-[13px] tabular-nums text-[var(--lab-text)]"
                />
              </div>

              <div className="space-y-1.5 sm:col-span-2">
                <label
                  htmlFor={`${idPrefix}-cw`}
                  className="block font-mono text-[11.5px] uppercase tracking-[0.05em] text-[var(--lab-text-secondary)]"
                >
                  CloudWatch Logs ingestion (GB/mo)
                </label>
                <input
                  id={`${idPrefix}-cw`}
                  type="number"
                  min={INFRA_LIMITS.cloudwatchLogGb.min}
                  max={INFRA_LIMITS.cloudwatchLogGb.max}
                  step={5}
                  value={sanitizedConfig.cloudwatchLogGb}
                  onChange={(e) => updateField('cloudwatchLogGb', Number(e.target.value))}
                  className="min-h-[44px] w-full rounded-md border border-[var(--lab-border)] bg-[var(--lab-raised)] px-3 font-mono text-[13px] tabular-nums text-[var(--lab-text)]"
                />
              </div>
            </div>
          </div>
        </div>

        {/* Right Column: Results, Charts, Formula Inspector & Comparisons */}
        <div className="space-y-5">
          {/* Primary Totals & Hourly vs Usage Split */}
          <div className="rounded-lg border border-[var(--lab-border)] bg-[var(--lab-surface)] p-5">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <p className="font-mono text-[11px] uppercase tracking-[0.07em] text-[var(--lab-text-muted)]">
                  Estimated monthly total · {sanitizedConfig.region}
                </p>
                <p
                  className="mt-1 font-display font-bold tabular-nums tracking-[-0.03em] text-[var(--lab-text)]"
                  style={{ fontSize: 'clamp(2rem, 3.6vw, 2.8rem)', lineHeight: 1 }}
                  data-testid="monthly-total-usd"
                >
                  {formatUsd(estimate.monthlyTotalUsd)}
                  <span className="ml-1.5 font-mono text-[13px] font-normal text-[var(--lab-text-muted)]">
                    /mo
                  </span>
                </p>
                {showInr && (
                  <p className="mt-1.5 font-mono text-[13px] tabular-nums text-[var(--lab-text-secondary)]">
                    ≈ {formatInr(estimate.monthlyTotalUsd, usdToInrRate)}/mo{' '}
                    <span className="text-[11px] text-[var(--lab-text-muted)]">
                      (at editable ₹{usdToInrRate}/USD · approx.)
                    </span>
                  </p>
                )}
              </div>

              <div className="text-left sm:text-right">
                <p className="font-mono text-[11px] uppercase tracking-[0.07em] text-[var(--lab-text-muted)]">
                  Annual projection (×12)
                </p>
                <p className="mt-1 font-mono text-[20px] font-semibold tabular-nums text-[var(--lab-text)]">
                  {formatUsd(estimate.annualTotalUsd)}
                </p>
                {showInr && (
                  <p className="font-mono text-[12px] tabular-nums text-[var(--lab-text-muted)]">
                    ≈ {formatInr(estimate.annualTotalUsd, usdToInrRate)}/yr
                  </p>
                )}
              </div>
            </div>

            {/* Hourly vs Usage Split Bar */}
            <div className="mt-5 space-y-2 border-t border-[var(--lab-border)] pt-4">
              <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[12px] tabular-nums">
                <span className="inline-flex items-center gap-2 text-[var(--lab-text-secondary)]">
                  <span className="h-2 w-2 rounded-sm bg-[var(--lab-k8s-blue)]" aria-hidden="true" />
                  Hourly infra: <strong className="text-[var(--lab-text)]">{formatUsd(estimate.hourlyInfraUsd)}</strong> ({hourlySharePct}%)
                </span>
                <span className="inline-flex items-center gap-2 text-[var(--lab-text-secondary)]">
                  <span className="h-2 w-2 rounded-sm bg-[var(--lab-vermilion)]" aria-hidden="true" />
                  Usage-based: <strong className="text-[var(--lab-text)]">{formatUsd(estimate.usageBasedUsd)}</strong> ({usageSharePct}%)
                </span>
              </div>
              <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-[var(--lab-raised)]">
                <motion.div
                  initial={false}
                  animate={{ width: `${hourlySharePct}%` }}
                  transition={barTransition}
                  className="h-full bg-[var(--lab-k8s-blue)]"
                />
                <motion.div
                  initial={false}
                  animate={{ width: `${usageSharePct}%` }}
                  transition={barTransition}
                  className="h-full bg-[var(--lab-vermilion)]"
                />
              </div>
            </div>

            {/* Optional Budget Bar */}
            {budgetUsd !== null && (
              <div className="mt-4 space-y-2 border-t border-[var(--lab-border)] pt-4">
                <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[12px] tabular-nums">
                  <span className="text-[var(--lab-text-secondary)]">
                    Budget: {formatUsd(budgetUsd)}/mo ({budgetRatioPct.toFixed(0)}% used)
                  </span>
                  <span
                    className={
                      budgetDeltaUsd > 0
                        ? 'font-semibold text-[var(--lab-failure)]'
                        : budgetRatioPct >= 90
                          ? 'font-semibold text-[var(--lab-warning)]'
                          : 'font-semibold text-[var(--lab-healthy)]'
                    }
                  >
                    {budgetDeltaUsd > 0
                      ? `${formatUsd(budgetDeltaUsd)} over budget`
                      : `${formatUsd(Math.abs(budgetDeltaUsd))} under budget`}
                  </span>
                </div>
                <div
                  role="progressbar"
                  aria-valuenow={Math.round(budgetRatioPct)}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-label="Monthly budget usage"
                  className="h-2.5 w-full overflow-hidden rounded-full bg-[var(--lab-raised)]"
                >
                  <motion.div
                    initial={false}
                    animate={{ width: `${Math.min(100, budgetRatioPct)}%` }}
                    transition={barTransition}
                    className="h-full"
                    style={{
                      backgroundColor:
                        budgetDeltaUsd > 0
                          ? 'var(--lab-failure)'
                          : budgetRatioPct >= 90
                            ? 'var(--lab-warning)'
                            : 'var(--lab-healthy)',
                    }}
                  />
                </div>
              </div>
            )}

            {/* Action & Export Controls */}
            <div className="mt-5 flex flex-wrap gap-2 border-t border-[var(--lab-border)] pt-4">
              <button
                type="button"
                aria-expanded={compareOpen}
                onClick={() => setCompareOpen((prev) => !prev)}
                className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-md border px-3 font-mono text-[12px] transition-colors ${
                  compareOpen
                    ? 'border-[var(--lab-accent)] bg-[color-mix(in_srgb,var(--lab-accent)_14%,var(--lab-raised))] text-[var(--lab-text)]'
                    : 'border-[var(--lab-border)] bg-[var(--lab-raised)] text-[var(--lab-text)] hover:border-[var(--lab-accent)]'
                }`}
              >
                <GitCompare className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{compareOpen ? 'Hide A/B compare' : 'Compare with preset'}</span>
              </button>

              <button
                type="button"
                onClick={handleDownloadJson}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md border border-[var(--lab-border)] bg-[var(--lab-raised)] px-3 font-mono text-[12px] text-[var(--lab-text)] transition-colors hover:border-[var(--lab-text-muted)]"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                <span>JSON</span>
              </button>

              <button
                type="button"
                onClick={handleDownloadCsv}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md border border-[var(--lab-border)] bg-[var(--lab-raised)] px-3 font-mono text-[12px] text-[var(--lab-text)] transition-colors hover:border-[var(--lab-text-muted)]"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                <span>CSV</span>
              </button>

              <button
                type="button"
                onClick={handlePrint}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md border border-[var(--lab-border)] bg-[var(--lab-raised)] px-3 font-mono text-[12px] text-[var(--lab-text)] transition-colors hover:border-[var(--lab-text-muted)]"
              >
                <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Print</span>
              </button>

              {onShareEstimate ? (
                <button
                  type="button"
                  onClick={() => onShareEstimate(estimate.monthlyTotalUsd)}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md border border-[var(--lab-k8s-blue)]/50 bg-[var(--lab-raised)] px-3 font-mono text-[12px] text-[var(--lab-k8s-blue)] transition-colors hover:border-[var(--lab-k8s-blue)]"
                >
                  <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Share</span>
                </button>
              ) : null}
            </div>
          </div>

          {/* A/B Comparison Drawer */}
          {compareOpen && comparison && (
            <div className="space-y-4 rounded-lg border border-[var(--lab-accent)] bg-[var(--lab-surface)] p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="font-display text-[16px] font-semibold text-[var(--lab-text)]">
                    A/B cost comparison
                  </h3>
                  <p className="font-sans text-[12.5px] text-[var(--lab-text-secondary)]">
                    Baseline preset (A) vs. your current estimate (B).
                  </p>
                </div>
                <select
                  aria-label="Baseline preset for comparison"
                  value={comparePresetId}
                  onChange={(e) => setComparePresetId(e.target.value as CostPresetId)}
                  className="min-h-[44px] rounded-md border border-[var(--lab-border)] bg-[var(--lab-raised)] px-3 font-mono text-[12.5px] text-[var(--lab-text)]"
                >
                  {COST_PRESETS.filter((p) => p.id !== 'custom').map((preset) => (
                    <option key={preset.id} value={preset.id}>
                      Baseline A: {preset.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <div className="rounded-md border border-[var(--lab-border)] bg-[var(--lab-raised)] p-3">
                  <p className="font-mono text-[11px] uppercase text-[var(--lab-text-muted)]">
                    Baseline A
                  </p>
                  <p className="mt-1 font-mono text-[17px] font-semibold tabular-nums text-[var(--lab-text)]">
                    {formatUsd(comparison.estimateA.monthlyTotalUsd)}/mo
                  </p>
                </div>
                <div className="rounded-md border border-[var(--lab-border)] bg-[var(--lab-raised)] p-3">
                  <p className="font-mono text-[11px] uppercase text-[var(--lab-text-muted)]">
                    Current B
                  </p>
                  <p className="mt-1 font-mono text-[17px] font-semibold tabular-nums text-[var(--lab-text)]">
                    {formatUsd(comparison.estimateB.monthlyTotalUsd)}/mo
                  </p>
                </div>
                <div className="rounded-md border border-[var(--lab-border)] bg-[var(--lab-raised)] p-3">
                  <p className="font-mono text-[11px] uppercase text-[var(--lab-text-muted)]">
                    Delta (B − A)
                  </p>
                  <p
                    className={`mt-1 font-mono text-[17px] font-semibold tabular-nums ${
                      comparison.deltaMonthlyUsd > 0
                        ? 'text-[var(--lab-failure)]'
                        : comparison.deltaMonthlyUsd < 0
                          ? 'text-[var(--lab-healthy)]'
                          : 'text-[var(--lab-text)]'
                    }`}
                  >
                    {comparison.deltaMonthlyUsd >= 0 ? '+' : ''}
                    {formatUsd(comparison.deltaMonthlyUsd)}
                    {comparison.deltaPct !== null && (
                      <span className="ml-1.5 text-[12px] font-normal">
                        ({comparison.deltaPct >= 0 ? '+' : ''}
                        {comparison.deltaPct}%)
                      </span>
                    )}
                  </p>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full min-w-[440px] border-collapse font-mono text-[12px] tabular-nums">
                  <thead>
                    <tr className="border-b border-[var(--lab-border)] text-left text-[11px] uppercase text-[var(--lab-text-muted)]">
                      <th className="py-2 pr-3 font-medium">Service</th>
                      <th className="px-2 py-2 text-right font-medium">A (mo)</th>
                      <th className="px-2 py-2 text-right font-medium">B (mo)</th>
                      <th className="py-2 pl-2 text-right font-medium">Delta</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--lab-border)]">
                    {comparison.perServiceDiff.slice(0, 8).map((row) => (
                      <tr key={row.id}>
                        <td className="py-2 pr-3 text-[var(--lab-text)]">{row.service}</td>
                        <td className="px-2 py-2 text-right text-[var(--lab-text-secondary)]">
                          {formatUsd(row.monthlyAUsd)}
                        </td>
                        <td className="px-2 py-2 text-right text-[var(--lab-text)]">
                          {formatUsd(row.monthlyBUsd)}
                        </td>
                        <td
                          className={`py-2 pl-2 text-right font-medium ${
                            row.deltaUsd > 0
                              ? 'text-[var(--lab-failure)]'
                              : row.deltaUsd < 0
                                ? 'text-[var(--lab-healthy)]'
                                : 'text-[var(--lab-text-muted)]'
                          }`}
                        >
                          {row.deltaUsd > 0 ? '+' : ''}
                          {formatUsd(row.deltaUsd)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* SVG Horizontal Bar Cost Distribution Chart */}
          <div className="rounded-lg border border-[var(--lab-border)] bg-[var(--lab-surface)] p-4 sm:p-5">
            <div className="mb-3 flex items-center justify-between gap-2">
              <h3 className="font-display text-[16px] font-semibold text-[var(--lab-text)]">
                Cost distribution (top drivers)
              </h3>
              <span className="font-mono text-[11px] uppercase tracking-[0.06em] text-[var(--lab-text-muted)]">
                Monthly USD
              </span>
            </div>

            {estimate.topDrivers.length === 0 ? (
              <p className="py-4 font-mono text-[12.5px] text-[var(--lab-text-muted)]">
                All configured service quantities evaluate to $0.00/mo.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <svg
                  role="img"
                  aria-label="Horizontal bar chart of top monthly AWS cost drivers"
                  viewBox={`0 0 600 ${Math.max(120, estimate.topDrivers.slice(0, 7).length * 36 + 12)}`}
                  className="h-auto w-full min-w-[340px]"
                >
                  {estimate.topDrivers.slice(0, 7).map((driver, idx) => {
                    const y = idx * 36 + 8
                    const barTrackX = 216
                    const barTrackW = 268
                    const barW =
                      maxDriverUsd > 0
                        ? Math.max(4, Math.round((driver.monthlyUsd / maxDriverUsd) * barTrackW))
                        : 0
                    const fill =
                      driver.category === 'hourly' ? 'var(--lab-k8s-blue)' : 'var(--lab-vermilion)'
                    const shortLabel =
                      driver.service.length > 29
                        ? `${driver.service.slice(0, 27)}…`
                        : driver.service

                    return (
                      <g key={driver.id} transform={`translate(0, ${y})`}>
                        <text
                          x={0}
                          y={16}
                          fill="var(--lab-text-secondary)"
                          fontSize="11.5"
                          fontFamily="var(--font-mono)"
                        >
                          {shortLabel}
                        </text>
                        <rect
                          x={barTrackX}
                          y={4}
                          width={barTrackW}
                          height={16}
                          rx={3}
                          fill="var(--lab-raised)"
                        />
                        <rect
                          x={barTrackX}
                          y={4}
                          width={barW}
                          height={16}
                          rx={3}
                          fill={fill}
                        />
                        <text
                          x={598}
                          y={16}
                          textAnchor="end"
                          fill="var(--lab-text)"
                          fontSize="11.5"
                          fontFamily="var(--font-mono)"
                          style={{ fontVariantNumeric: 'tabular-nums' }}
                        >
                          {`${formatUsd(driver.monthlyUsd)} (${driver.sharePct}%)`}
                        </text>
                      </g>
                    )
                  })}
                </svg>
              </div>
            )}
          </div>

          {/* Line Items & Formula Inspector Accordion */}
          <div className="rounded-lg border border-[var(--lab-border)] bg-[var(--lab-surface)]">
            <div className="flex items-center justify-between border-b border-[var(--lab-border)] px-4 py-3 sm:px-5">
              <h3 className="font-display text-[16px] font-semibold text-[var(--lab-text)]">
                Line items &amp; formula inspector
              </h3>
              <span className="font-mono text-[11px] text-[var(--lab-text-muted)]">
                {estimate.lineItems.length} rows
              </span>
            </div>
            <div className="divide-y divide-[var(--lab-border)]">
              {estimate.lineItems.map((item) => {
                const isOpen = Boolean(expandedLineIds[item.id])
                const panelId = `${idPrefix}-formula-${item.id}`
                return (
                  <div key={item.id}>
                    <button
                      type="button"
                      aria-expanded={isOpen}
                      aria-controls={panelId}
                      onClick={() => toggleLineItem(item.id)}
                      className="flex min-h-[48px] w-full items-center justify-between gap-3 px-4 py-2.5 text-left transition-colors hover:bg-[var(--lab-raised)] sm:px-5"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-sans text-[13.5px] font-medium text-[var(--lab-text)]">
                            {item.service}
                          </span>
                          <span
                            className={`rounded px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-[0.06em] ${
                              item.category === 'hourly'
                                ? 'bg-[color-mix(in_srgb,var(--lab-k8s-blue)_14%,transparent)] text-[var(--lab-k8s-blue)]'
                                : 'bg-[color-mix(in_srgb,var(--lab-vermilion)_14%,transparent)] text-[var(--lab-vermilion)]'
                            }`}
                          >
                            {item.category}
                          </span>
                        </div>
                        <p className="mt-0.5 truncate font-mono text-[11.5px] text-[var(--lab-text-muted)]">
                          {item.quantityLabel}
                        </p>
                      </div>

                      <div className="flex shrink-0 items-center gap-2.5">
                        <div className="text-right">
                          <p className="font-mono text-[13.5px] font-semibold tabular-nums text-[var(--lab-text)]">
                            {formatUsd(item.monthlyUsd)}
                          </p>
                          {showInr && (
                            <p className="font-mono text-[10.5px] tabular-nums text-[var(--lab-text-muted)]">
                              ≈ {formatInr(item.monthlyUsd, usdToInrRate)}
                            </p>
                          )}
                        </div>
                        {isOpen ? (
                          <ChevronUp className="h-4 w-4 text-[var(--lab-text-muted)]" aria-hidden="true" />
                        ) : (
                          <ChevronDown className="h-4 w-4 text-[var(--lab-text-muted)]" aria-hidden="true" />
                        )}
                      </div>
                    </button>

                    {isOpen && (
                      <div
                        id={panelId}
                        className="space-y-1.5 border-t border-[var(--lab-border)] bg-[var(--lab-raised)] px-4 py-3 font-mono text-[12px] sm:px-5"
                      >
                        <div className="flex flex-wrap justify-between gap-2 text-[var(--lab-text-secondary)]">
                          <span>Unit rate:</span>
                          <span className="text-[var(--lab-text)]">{item.unitRateLabel}</span>
                        </div>
                        <div className="flex flex-wrap justify-between gap-2 text-[var(--lab-text-secondary)]">
                          <span>Formula:</span>
                          <span className="break-words text-[var(--lab-text)]">{item.formula}</span>
                        </div>
                        <div className="flex flex-wrap justify-between gap-2 text-[var(--lab-text-secondary)]">
                          <span>Annualized (×12):</span>
                          <span className="tabular-nums text-[var(--lab-text)]">
                            {formatUsd(item.monthlyUsd * 12)}/yr
                          </span>
                        </div>
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          </div>

          {/* Warnings */}
          {estimate.warnings.length > 0 && (
            <div className="space-y-2 rounded-lg border border-[var(--lab-warning)] bg-[color-mix(in_srgb,var(--lab-warning)_8%,var(--lab-surface))] p-4">
              <div className="flex items-center gap-2 font-mono text-[11.5px] font-semibold uppercase tracking-[0.06em] text-[var(--lab-warning)]">
                <AlertTriangle className="h-4 w-4" aria-hidden="true" />
                <span>Configuration notes</span>
              </div>
              <ul className="space-y-1.5 pl-5 font-sans text-[13px] leading-[1.5] text-[var(--lab-text-secondary)] list-disc">
                {estimate.warnings.map((warning, i) => (
                  <li key={i}>{warning}</li>
                ))}
              </ul>
            </div>
          )}

          {/* Optimization Tips */}
          {estimate.optimizations.length > 0 && (
            <div className="space-y-3 rounded-lg border border-[var(--lab-border)] bg-[var(--lab-surface)] p-4 sm:p-5">
              <div className="flex items-center gap-2">
                <Lightbulb className="h-4 w-4 text-[var(--lab-healthy)]" aria-hidden="true" />
                <h3 className="font-display text-[16px] font-semibold text-[var(--lab-text)]">
                  Cost optimization levers
                </h3>
              </div>
              <div className="space-y-2.5">
                {estimate.optimizations.map((tip) => (
                  <div
                    key={tip.id}
                    className="rounded-md border border-[var(--lab-border)] bg-[var(--lab-raised)] p-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="font-sans text-[13.5px] font-semibold text-[var(--lab-text)]">
                        {tip.title}
                      </p>
                      {typeof tip.estimatedSavingsUsd === 'number' && tip.estimatedSavingsUsd > 0 && (
                        <span className="rounded bg-[color-mix(in_srgb,var(--lab-healthy)_15%,transparent)] px-2 py-0.5 font-mono text-[11px] font-medium tabular-nums text-[var(--lab-healthy)]">
                          Save ~{formatUsd(tip.estimatedSavingsUsd)}/mo
                        </span>
                      )}
                    </div>
                    <p className="mt-1 font-sans text-[12.5px] leading-[1.5] text-[var(--lab-text-secondary)]">
                      {tip.detail}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Assumptions Accordion */}
          <details className="rounded-lg border border-[var(--lab-border)] bg-[var(--lab-surface)]">
            <summary className="cursor-pointer justify-between gap-2 px-4 py-2 font-mono text-[12px] font-medium text-[var(--lab-text-secondary)] hover:text-[var(--lab-text)] sm:px-5">
              <span className="inline-flex items-center gap-2">
                <Info className="h-4 w-4" aria-hidden="true" />
                Pricing ledger assumptions ({estimate.assumptions.length})
              </span>
            </summary>
            <ul className="space-y-1.5 border-t border-[var(--lab-border)] px-8 py-3 font-sans text-[12.5px] leading-[1.5] text-[var(--lab-text-secondary)] list-disc">
              {estimate.assumptions.map((item, idx) => (
                <li key={idx}>{item}</li>
              ))}
            </ul>
          </details>
        </div>
      </div>
    </section>
  )
}

export default AwsCostEstimator
