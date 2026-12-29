import type { InfraArchId } from './labTypes.ts'
import type { AwsRegionId } from '../aws-cost/pricingData.ts'
import { VALID_ARCH_IDS, VALID_REGIONS } from '../aws-cost/pricingData.ts'
import type { PodVersion } from './simulationTypes.ts'

export const SHARE_URL_MAX_LENGTH = 2048
export const SHARE_JSON_MAX_BYTES = 1400
export const SHARE_HASH_KEY = 'summary'
export const SHARE_V1_PREFIX = 'v1:'
export const SHARE_SELF_REPORTED_DISCLAIMER =
  'Self-reported browser-local simulation summary — not live production telemetry'

export const VALID_SHARE_SOURCES = [
  'demo',
  'lab',
  'aws-cost',
  'architecture',
  'incident',
] as const

export type ShareSummarySource = (typeof VALID_SHARE_SOURCES)[number]

export const VALID_PIPELINE_SHARE_STATUSES = [
  'idle',
  'running',
  'paused',
  'passed',
  'failed',
  'cancelled',
  'partial',
] as const

export type SharePipelineStatus = (typeof VALID_PIPELINE_SHARE_STATUSES)[number]

export const VALID_SHARE_CURRENCIES = ['USD', 'USD+INR'] as const
export type ShareSummaryCurrency = (typeof VALID_SHARE_CURRENCIES)[number]

export const VALID_RELEASE_VERSIONS: readonly PodVersion[] = ['v1', 'v2', 'v3'] as const

export interface ShareSummaryV1 {
  v: 1
  simulated: true
  selfReported: true
  generatedAt: string
  source: ShareSummarySource
  scenarioLabel: string
  architectureId?: InfraArchId
  region?: AwsRegionId
  monthlyCostUsd?: number
  currency?: ShareSummaryCurrency
  pricingNote?: string
  pipelineStatus?: SharePipelineStatus
  releaseVersion?: PodVersion
  readyReplicas?: number
  desiredReplicas?: number
  activeAlerts?: number
  incidentOutcome?: string
  ttrSec?: number
  completedChallengeCount?: number
}

export interface ShareSummaryInput {
  source?: ShareSummarySource | 'journey' | string
  scenarioLabel?: string
  generatedAt?: string
  architectureId?: InfraArchId | string
  region?: AwsRegionId | string
  monthlyCostUsd?: number
  currency?: ShareSummaryCurrency | string
  pricingNote?: string
  pipelineStatus?: SharePipelineStatus | string
  releaseVersion?: PodVersion | string
  readyReplicas?: number
  desiredReplicas?: number
  activeAlerts?: number
  incidentOutcome?: string
  ttrSec?: number
  completedChallengeCount?: number
}

export type EncodeShareSummaryResult =
  | {
      ok: true
      url: string
      fragment: string
      byteLength: number
    }
  | {
      ok: false
      reason: 'oversized'
      byteLength: number
      fallbackJson: string
    }

export type ParseShareSummaryResult =
  | { status: 'empty' }
  | { status: 'valid'; summary: ShareSummaryV1 }
  | { status: 'error'; reason: string }

function sanitizePlainText(raw: unknown, maxLen: number): string | undefined {
  if (typeof raw !== 'string') return undefined
  // Strip control chars and collapse excessive whitespace without HTML escaping
  const cleaned = raw
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  if (!cleaned) return undefined
  return cleaned.slice(0, maxLen)
}

function coerceSource(raw: unknown): ShareSummarySource {
  if (raw === 'journey') return 'lab'
  if (typeof raw === 'string' && VALID_SHARE_SOURCES.includes(raw as ShareSummarySource)) {
    return raw as ShareSummarySource
  }
  return 'lab'
}

function coerceFiniteNumber(
  raw: unknown,
  min: number,
  max: number,
  integer = false,
): number | undefined {
  if (typeof raw !== 'number' || !Number.isFinite(raw)) return undefined
  if (raw < min || raw > max) return undefined
  return integer ? Math.round(raw) : Math.round((raw + Number.EPSILON) * 100) / 100
}

function normalizeIsoTimestamp(raw: unknown): string {
  if (typeof raw === 'string' && raw.length <= 40) {
    const ms = Date.parse(raw)
    if (Number.isFinite(ms)) {
      return new Date(ms).toISOString()
    }
  }
  return new Date().toISOString()
}

function normalizeLabBasePath(basePath?: string): string {
  if (typeof basePath !== 'string' || !basePath.trim()) return '/lab'
  let clean = basePath.trim().split('#')[0].split('?')[0].replace(/\/+$/, '')
  if (!clean.startsWith('/')) clean = `/${clean}`
  if (clean === '/lab' || clean.startsWith('/lab/')) {
    return clean
  }
  return '/lab'
}

function utf8ToBytes(text: string): Uint8Array {
  return new TextEncoder().encode(text)
}

function bytesToUtf8(bytes: Uint8Array): string {
  return new TextDecoder('utf-8', { fatal: true }).decode(bytes)
}

function encodeBase64Url(bytes: Uint8Array): string {
  let binary = ''
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i])
  }
  const base64 = btoa(binary)
  return base64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function decodeBase64Url(encoded: string): Uint8Array | null {
  if (!encoded || !/^[A-Za-z0-9\-_]+$/.test(encoded)) {
    return null
  }
  const padLen = (4 - (encoded.length % 4)) % 4
  const base64 = encoded.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat(padLen)
  try {
    const binary = atob(base64)
    const out = new Uint8Array(binary.length)
    for (let i = 0; i < binary.length; i += 1) {
      out[i] = binary.charCodeAt(i)
    }
    return out
  } catch {
    return null
  }
}

/**
 * Constructs a strictly allowlisted ShareSummaryV1 object.
 * Explicitly excludes terminalHistory, logs, vfsOverrides, local files, secrets, or PII.
 */
export function buildShareSummary(input: ShareSummaryInput | Record<string, unknown> = {}): ShareSummaryV1 {
  const raw = input as Record<string, unknown>
  const source = coerceSource(raw.source)
  const scenarioLabel =
    sanitizePlainText(raw.scenarioLabel, 140) ?? 'Engineering Lab Simulation Summary'
  const generatedAt = normalizeIsoTimestamp(raw.generatedAt)

  const summary: ShareSummaryV1 = {
    v: 1,
    simulated: true,
    selfReported: true,
    generatedAt,
    source,
    scenarioLabel,
  }

  if (
    typeof raw.architectureId === 'string' &&
    VALID_ARCH_IDS.includes(raw.architectureId as InfraArchId)
  ) {
    summary.architectureId = raw.architectureId as InfraArchId
  }

  if (typeof raw.region === 'string' && VALID_REGIONS.includes(raw.region as AwsRegionId)) {
    summary.region = raw.region as AwsRegionId
  }

  const monthlyCostUsd = coerceFiniteNumber(raw.monthlyCostUsd, 0, 1_000_000, false)
  if (monthlyCostUsd !== undefined) {
    summary.monthlyCostUsd = monthlyCostUsd
  }

  if (
    typeof raw.currency === 'string' &&
    VALID_SHARE_CURRENCIES.includes(raw.currency as ShareSummaryCurrency)
  ) {
    summary.currency = raw.currency as ShareSummaryCurrency
  }

  const pricingNote = sanitizePlainText(raw.pricingNote, 180)
  if (pricingNote) {
    summary.pricingNote = pricingNote
  }

  if (
    typeof raw.pipelineStatus === 'string' &&
    VALID_PIPELINE_SHARE_STATUSES.includes(raw.pipelineStatus as SharePipelineStatus)
  ) {
    summary.pipelineStatus = raw.pipelineStatus as SharePipelineStatus
  }

  if (
    typeof raw.releaseVersion === 'string' &&
    VALID_RELEASE_VERSIONS.includes(raw.releaseVersion as PodVersion)
  ) {
    summary.releaseVersion = raw.releaseVersion as PodVersion
  }

  const readyReplicas = coerceFiniteNumber(raw.readyReplicas, 0, 50, true)
  if (readyReplicas !== undefined) {
    summary.readyReplicas = readyReplicas
  }

  const desiredReplicas = coerceFiniteNumber(raw.desiredReplicas, 0, 50, true)
  if (desiredReplicas !== undefined) {
    summary.desiredReplicas = desiredReplicas
  }

  const activeAlerts = coerceFiniteNumber(raw.activeAlerts, 0, 100, true)
  if (activeAlerts !== undefined) {
    summary.activeAlerts = activeAlerts
  }

  const incidentOutcome = sanitizePlainText(raw.incidentOutcome, 140)
  if (incidentOutcome) {
    summary.incidentOutcome = incidentOutcome
  }

  const ttrSec = coerceFiniteNumber(raw.ttrSec, 0, 86400, false)
  if (ttrSec !== undefined) {
    summary.ttrSec = ttrSec
  }

  const completedChallengeCount = coerceFiniteNumber(raw.completedChallengeCount, 0, 100, true)
  if (completedChallengeCount !== undefined) {
    summary.completedChallengeCount = completedChallengeCount
  }

  return summary
}

export function serializeShareSummaryJson(summary: ShareSummaryV1): string {
  return JSON.stringify(buildShareSummary(summary), null, 2)
}

export function encodeShareSummaryUrl(
  input: ShareSummaryV1 | ShareSummaryInput,
  basePath = '/lab',
  origin = '',
): EncodeShareSummaryResult {
  const clean = buildShareSummary(input)
  const compactJson = JSON.stringify(clean)
  const bytes = utf8ToBytes(compactJson)
  const fallbackJson = JSON.stringify(clean, null, 2)

  if (bytes.length > SHARE_JSON_MAX_BYTES) {
    return {
      ok: false,
      reason: 'oversized',
      byteLength: bytes.length,
      fallbackJson,
    }
  }

  const normalizedPath = normalizeLabBasePath(basePath)
  const encoded = encodeBase64Url(bytes)
  const fragment = `#${SHARE_HASH_KEY}=${SHARE_V1_PREFIX}${encoded}`
  const cleanOrigin = origin ? origin.replace(/\/+$/, '') : ''
  const url = `${cleanOrigin}${normalizedPath}${fragment}`

  if (url.length > SHARE_URL_MAX_LENGTH) {
    return {
      ok: false,
      reason: 'oversized',
      byteLength: bytes.length,
      fallbackJson,
    }
  }

  return {
    ok: true,
    url,
    fragment,
    byteLength: bytes.length,
  }
}

export function parseShareSummary(rawHashOrFragment: string): ParseShareSummaryResult {
  try {
    if (typeof rawHashOrFragment !== 'string') {
      return { status: 'empty' }
    }
    const trimmed = rawHashOrFragment.trim()
    if (!trimmed) return { status: 'empty' }

    const summaryIdx = trimmed.indexOf(`${SHARE_HASH_KEY}=`)
    if (summaryIdx === -1) {
      return { status: 'empty' }
    }

    if (trimmed.length > SHARE_URL_MAX_LENGTH) {
      return {
        status: 'error',
        reason: `Shared summary URL fragment exceeds maximum allowed length (${SHARE_URL_MAX_LENGTH} characters).`,
      }
    }

    let payload = trimmed.slice(summaryIdx + SHARE_HASH_KEY.length + 1)
    const ampIdx = payload.indexOf('&')
    if (ampIdx !== -1) {
      payload = payload.slice(0, ampIdx)
    }

    if (!payload) {
      return { status: 'error', reason: 'Shared summary payload is empty.' }
    }

    if (!payload.startsWith(SHARE_V1_PREFIX)) {
      return {
        status: 'error',
        reason: 'Unsupported shared summary format. Expected v1 summary payload.',
      }
    }

    const encodedPart = payload.slice(SHARE_V1_PREFIX.length)
    const bytes = decodeBase64Url(encodedPart)
    if (!bytes) {
      return {
        status: 'error',
        reason: 'Shared summary payload is malformed or contains invalid encoding.',
      }
    }

    if (bytes.length > SHARE_JSON_MAX_BYTES) {
      return {
        status: 'error',
        reason: `Decoded summary payload exceeds ${SHARE_JSON_MAX_BYTES} bytes.`,
      }
    }

    const jsonText = bytesToUtf8(bytes)
    const parsed: unknown = JSON.parse(jsonText)

    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { status: 'error', reason: 'Shared summary payload must be a JSON object.' }
    }

    const rec = parsed as Record<string, unknown>

    if (rec.v !== 1) {
      return { status: 'error', reason: 'Unsupported shared summary schema version.' }
    }
    if (rec.simulated !== true) {
      return {
        status: 'error',
        reason: 'Shared summary rejected because simulated flag is not true.',
      }
    }
    if (rec.selfReported !== true) {
      return {
        status: 'error',
        reason: 'Shared summary rejected because selfReported flag is not true.',
      }
    }
    if (
      typeof rec.source !== 'string' ||
      !VALID_SHARE_SOURCES.includes(rec.source as ShareSummarySource)
    ) {
      return { status: 'error', reason: 'Shared summary contains an unrecognized source.' }
    }

    const scenarioLabel = sanitizePlainText(rec.scenarioLabel, 140)
    if (!scenarioLabel) {
      return { status: 'error', reason: 'Shared summary is missing a valid scenarioLabel.' }
    }

    if (typeof rec.generatedAt !== 'string' || rec.generatedAt.length > 40 || !Number.isFinite(Date.parse(rec.generatedAt))) {
      return { status: 'error', reason: 'Shared summary has an invalid generatedAt timestamp.' }
    }

    // Validate optional fields strictly when present so invalid types fail cleanly rather than silently passing
    if (
      rec.architectureId !== undefined &&
      (typeof rec.architectureId !== 'string' ||
        !VALID_ARCH_IDS.includes(rec.architectureId as InfraArchId))
    ) {
      return { status: 'error', reason: 'Shared summary has an unrecognized architectureId.' }
    }

    if (
      rec.region !== undefined &&
      (typeof rec.region !== 'string' || !VALID_REGIONS.includes(rec.region as AwsRegionId))
    ) {
      return { status: 'error', reason: 'Shared summary has an unrecognized AWS region.' }
    }

    if (
      rec.monthlyCostUsd !== undefined &&
      coerceFiniteNumber(rec.monthlyCostUsd, 0, 1_000_000, false) === undefined
    ) {
      return { status: 'error', reason: 'Shared summary has an out-of-range monthlyCostUsd.' }
    }

    if (
      rec.currency !== undefined &&
      (typeof rec.currency !== 'string' ||
        !VALID_SHARE_CURRENCIES.includes(rec.currency as ShareSummaryCurrency))
    ) {
      return { status: 'error', reason: 'Shared summary has an unsupported currency.' }
    }

    if (
      rec.pipelineStatus !== undefined &&
      (typeof rec.pipelineStatus !== 'string' ||
        !VALID_PIPELINE_SHARE_STATUSES.includes(rec.pipelineStatus as SharePipelineStatus))
    ) {
      return { status: 'error', reason: 'Shared summary has an unrecognized pipelineStatus.' }
    }

    if (
      rec.releaseVersion !== undefined &&
      (typeof rec.releaseVersion !== 'string' ||
        !VALID_RELEASE_VERSIONS.includes(rec.releaseVersion as PodVersion))
    ) {
      return { status: 'error', reason: 'Shared summary has an unrecognized releaseVersion.' }
    }

    if (
      rec.readyReplicas !== undefined &&
      coerceFiniteNumber(rec.readyReplicas, 0, 50, true) === undefined
    ) {
      return { status: 'error', reason: 'Shared summary has invalid readyReplicas.' }
    }

    if (
      rec.desiredReplicas !== undefined &&
      coerceFiniteNumber(rec.desiredReplicas, 0, 50, true) === undefined
    ) {
      return { status: 'error', reason: 'Shared summary has invalid desiredReplicas.' }
    }

    if (
      rec.activeAlerts !== undefined &&
      coerceFiniteNumber(rec.activeAlerts, 0, 100, true) === undefined
    ) {
      return { status: 'error', reason: 'Shared summary has invalid activeAlerts.' }
    }

    if (rec.ttrSec !== undefined && coerceFiniteNumber(rec.ttrSec, 0, 86400, false) === undefined) {
      return { status: 'error', reason: 'Shared summary has invalid ttrSec.' }
    }

    if (
      rec.completedChallengeCount !== undefined &&
      coerceFiniteNumber(rec.completedChallengeCount, 0, 100, true) === undefined
    ) {
      return {
        status: 'error',
        reason: 'Shared summary has invalid completedChallengeCount.',
      }
    }

    const summary = buildShareSummary(rec)
    return { status: 'valid', summary }
  } catch {
    return {
      status: 'error',
      reason: 'Unable to decode shared simulation summary payload.',
    }
  }
}

export function formatShareSummaryText(summary: ShareSummaryV1): string {
  const clean = buildShareSummary(summary)
  const lines: string[] = [
    SHARE_SELF_REPORTED_DISCLAIMER,
    `Scenario: ${clean.scenarioLabel}`,
    `Source: ${clean.source}`,
    `Generated: ${clean.generatedAt}`,
  ]

  if (clean.architectureId) {
    lines.push(`Architecture: ${clean.architectureId}`)
  }
  if (clean.region) {
    lines.push(`Region: ${clean.region}`)
  }
  if (typeof clean.monthlyCostUsd === 'number') {
    lines.push(
      `Estimated monthly cost: $${clean.monthlyCostUsd.toFixed(2)}/mo (${clean.currency ?? 'USD'})${
        clean.pricingNote ? ` — ${clean.pricingNote}` : ''
      }`,
    )
  } else if (clean.pricingNote) {
    lines.push(`Pricing note: ${clean.pricingNote}`)
  }
  if (clean.pipelineStatus) {
    lines.push(
      `Pipeline status: ${clean.pipelineStatus}${
        clean.releaseVersion ? ` (${clean.releaseVersion})` : ''
      }`,
    )
  } else if (clean.releaseVersion) {
    lines.push(`Release version: ${clean.releaseVersion}`)
  }
  if (typeof clean.readyReplicas === 'number' || typeof clean.desiredReplicas === 'number') {
    lines.push(
      `Kubernetes replicas: ${clean.readyReplicas ?? 0}/${clean.desiredReplicas ?? 0} ready`,
    )
  }
  if (typeof clean.activeAlerts === 'number') {
    lines.push(`Active alerts: ${clean.activeAlerts}`)
  }
  if (clean.incidentOutcome) {
    lines.push(`Incident outcome: ${clean.incidentOutcome}`)
  }
  if (typeof clean.ttrSec === 'number') {
    lines.push(`Simulated TTR: ${clean.ttrSec}s`)
  }
  if (typeof clean.completedChallengeCount === 'number') {
    lines.push(`Completed challenges: ${clean.completedChallengeCount}`)
  }

  return lines.join('\n')
}
