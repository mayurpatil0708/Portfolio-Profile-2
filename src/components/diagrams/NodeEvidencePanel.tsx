import { useEffect, useState, type ReactNode } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Check,
  Copy,
  FileCode2,
  Maximize2,
  Minimize2,
  X,
} from 'lucide-react'
import { getProjectEvidenceList, type NodeEvidenceRecord } from '../../data/evidence'

interface NodeEvidencePanelProps {
  evidence: NodeEvidenceRecord
  onClose: () => void
  onSelectNode?: (nodeId: string) => void
  inlineCodeRenderer?: (text: string) => ReactNode
}

const ARTIFACT_TYPE_LABEL: Record<NodeEvidenceRecord['artifactType'], string> = {
  manifest: 'Kubernetes manifest',
  config: 'Configuration file',
  terraform: 'Terraform HCL',
  'topology-spec': 'Architecture specification',
  'proof-capture': 'Deployment proof',
}

interface Token {
  text: string
  colorVar?: string
  fontWeight?: number
}

const DOCKER_KEYWORDS = new Set([
  'FROM',
  'AS',
  'WORKDIR',
  'COPY',
  'RUN',
  'ARG',
  'ENV',
  'EXPOSE',
  'ENTRYPOINT',
  'CMD',
])

const HCL_KEYWORDS = new Set(['resource', 'data', 'provider', 'terraform', 'backend', 'variable', 'output'])

const NGINX_DIRECTIVES = new Set([
  'server',
  'listen',
  'root',
  'location',
  'return',
  'try_files',
  'proxy_pass',
  'proxy_set_header',
])

function tokenizeInlineValues(text: string): Token[] {
  // Deterministic regex splitting strings, CIDRs/ports/numbers, env vars, and plain text
  const pattern = /("[^"]*"|'[^']*'|\$\{?[A-Za-z0-9_]+\}?|\$[A-Za-z0-9_]+|\b\d{1,3}(?:\.\d{1,3}){3}(?:\/\d{1,2})?\b|:\d+\b|\b\d+(?:\.\d+)?\b)/g
  const tokens: Token[] = []
  let lastIndex = 0
  let match: RegExpExecArray | null

  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIndex) {
      tokens.push({ text: text.slice(lastIndex, match.index) })
    }
    const val = match[0]
    if (val.startsWith('"') || val.startsWith("'")) {
      tokens.push({ text: val, colorVar: 'var(--code-string)' })
    } else if (val.startsWith('$')) {
      tokens.push({ text: val, colorVar: 'var(--code-keyword)' })
    } else {
      tokens.push({ text: val, colorVar: 'var(--code-number)' })
    }
    lastIndex = pattern.lastIndex
  }

  if (lastIndex < text.length) {
    tokens.push({ text: text.slice(lastIndex) })
  }
  return tokens
}

function highlightLine(line: string, language: string): Token[] {
  if (!line) return [{ text: ' ' }]
  const trimmed = line.trimStart()

  // Comments
  if (trimmed.startsWith('#')) {
    return [{ text: line, colorVar: 'var(--code-comment)' }]
  }

  if (language === 'markdown') {
    if (trimmed.startsWith('###') || trimmed.startsWith('##') || trimmed.startsWith('#')) {
      return [{ text: line, colorVar: 'var(--code-keyword)', fontWeight: 600 }]
    }
    if (trimmed.startsWith('|')) {
      const cells = line.split('|')
      const out: Token[] = []
      cells.forEach((cell, idx) => {
        if (idx > 0) out.push({ text: '|', colorVar: 'var(--code-comment)' })
        out.push(...tokenizeInlineValues(cell))
      })
      return out
    }
    if (trimmed.startsWith('- ')) {
      const dashIdx = line.indexOf('- ')
      return [
        { text: line.slice(0, dashIdx + 2), colorVar: 'var(--code-keyword)' },
        ...tokenizeInlineValues(line.slice(dashIdx + 2)),
      ]
    }
    return tokenizeInlineValues(line)
  }

  if (language === 'yaml') {
    const m = /^(\s*(?:-\s+)?)([A-Za-z0-9_-]+)(:)(.*)$/.exec(line)
    if (m) {
      const [, prefix, key, colon, rest] = m
      return [
        ...(prefix ? [{ text: prefix, colorVar: 'var(--code-keyword)' }] : []),
        { text: key, colorVar: 'var(--code-key)', fontWeight: 500 },
        { text: colon, colorVar: 'var(--code-comment)' },
        ...tokenizeInlineValues(rest),
      ]
    }
    return tokenizeInlineValues(line)
  }

  if (language === 'hcl') {
    const out: Token[] = []
    const assignMatch = /^(\s*)([A-Za-z0-9_]+)(\s*=\s*)(.*)$/.exec(line)
    if (assignMatch) {
      const [, indent, key, eq, rest] = assignMatch
      return [
        ...(indent ? [{ text: indent }] : []),
        { text: key, colorVar: 'var(--code-key)' },
        { text: eq, colorVar: 'var(--code-comment)' },
        ...tokenizeInlineValues(rest),
      ]
    }
    const words = line.split(/(\s+)/)
    for (const part of words) {
      if (HCL_KEYWORDS.has(part)) {
        out.push({ text: part, colorVar: 'var(--code-keyword)', fontWeight: 600 })
      } else {
        out.push(...tokenizeInlineValues(part))
      }
    }
    return out
  }

  if (language === 'dockerfile') {
    const m = /^(\s*)([A-Z]+)(.*)$/.exec(line)
    if (m && DOCKER_KEYWORDS.has(m[2])) {
      const [, indent, kw, rest] = m
      const asMatch = /\s+(AS)\s+(\S+)/.exec(rest)
      if (asMatch && kw === 'FROM') {
        const beforeAs = rest.slice(0, asMatch.index)
        const afterAs = rest.slice(asMatch.index + asMatch[0].length)
        return [
          ...(indent ? [{ text: indent }] : []),
          { text: kw, colorVar: 'var(--code-keyword)', fontWeight: 600 },
          ...tokenizeInlineValues(beforeAs),
          { text: ' AS ', colorVar: 'var(--code-keyword)', fontWeight: 600 },
          { text: asMatch[2], colorVar: 'var(--code-key)' },
          ...tokenizeInlineValues(afterAs),
        ]
      }
      return [
        ...(indent ? [{ text: indent }] : []),
        { text: kw, colorVar: 'var(--code-keyword)', fontWeight: 600 },
        ...tokenizeInlineValues(rest),
      ]
    }
    return tokenizeInlineValues(line)
  }

  if (language === 'nginx') {
    const m = /^(\s*)([a-z_]+)(.*)$/.exec(line)
    if (m && NGINX_DIRECTIVES.has(m[2])) {
      return [
        ...(m[1] ? [{ text: m[1] }] : []),
        { text: m[2], colorVar: 'var(--code-keyword)', fontWeight: 600 },
        ...tokenizeInlineValues(m[3]),
      ]
    }
    return tokenizeInlineValues(line)
  }

  return tokenizeInlineValues(line)
}

async function copyText(text: string): Promise<boolean> {
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text)
      return true
    }
  } catch {
    // Fall back to execCommand
  }
  try {
    const el = document.createElement('textarea')
    el.value = text
    el.setAttribute('readonly', '')
    el.style.position = 'fixed'
    el.style.top = '-9999px'
    document.body.appendChild(el)
    el.select()
    const ok = document.execCommand('copy')
    document.body.removeChild(el)
    return ok
  } catch {
    return false
  }
}

export function NodeEvidencePanel({
  evidence,
  onClose,
  onSelectNode,
  inlineCodeRenderer,
}: NodeEvidencePanelProps) {
  const [copied, setCopied] = useState(false)
  const [expanded, setExpanded] = useState(false)

  useEffect(() => {
    setCopied(false)
    setExpanded(false)
  }, [evidence.projectSlug, evidence.nodeId])

  useEffect(() => {
    if (!copied) return
    const timer = window.setTimeout(() => setCopied(false), 2000)
    return () => window.clearTimeout(timer)
  }, [copied])

  const renderText = (text: string) => (inlineCodeRenderer ? inlineCodeRenderer(text) : text)
  const startLine = evidence.excerpt?.startLineNumber ?? 1
  const highlightSet = new Set(evidence.excerpt?.highlightLines ?? [])
  const evidenceList = getProjectEvidenceList(evidence.projectSlug)
  const currentIdx = evidenceList.findIndex((item) => item.nodeId === evidence.nodeId)
  const hasCarousel = evidenceList.length > 1 && currentIdx !== -1

  const cycleArtifact = (delta: number) => {
    if (!hasCarousel) return
    const nextIdx = (currentIdx + delta + evidenceList.length) % evidenceList.length
    const nextRecord = evidenceList[nextIdx]
    if (nextRecord) {
      onSelectNode?.(nextRecord.nodeId)
    }
  }

  const handleCopyCode = async () => {
    if (!evidence.excerpt) return
    const codeText = evidence.excerpt.lines.join('\n')
    const ok = await copyText(codeText)
    if (ok) setCopied(true)
  }

  return (
    <div
      className="mt-3 border border-[var(--border-hairline)] border-l-2 border-l-[var(--accent-signal)] bg-[var(--bg-primary)] p-4"
      role="region"
      aria-label={`Evidence inspector for ${evidence.artifactName}`}
    >
      {/* Header: Artifact Title, Type, GitHub link & Close */}
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--border-hairline)] pb-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <FileCode2 className="h-4 w-4 shrink-0 text-[var(--accent-signal)]" aria-hidden="true" />
            <span className="break-all font-mono text-[12.5px] font-medium text-[var(--text-primary)]">
              {evidence.artifactName}
            </span>
            <span className="border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 py-0.5 font-mono text-[10.5px] text-[var(--text-secondary)]">
              {ARTIFACT_TYPE_LABEL[evidence.artifactType]}
            </span>
            {hasCarousel && (
              <span className="font-mono text-[10.5px] text-[var(--text-secondary)]">
                Artifact {currentIdx + 1} of {evidenceList.length}
              </span>
            )}
          </div>
          <div className="mt-1 font-mono text-[11px] text-[var(--text-secondary)]">
            {evidence.sourceRef}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <a
            href={evidence.sourceUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex min-h-[44px] items-center gap-1.5 border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 font-sans text-[13px] font-medium text-[var(--accent-signal)] transition-colors duration-150 hover:border-[var(--accent-signal)] hover:text-[var(--text-primary)]"
          >
            Open on GitHub
            <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
          </a>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close evidence inspector"
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-primary)] transition-colors duration-150 hover:border-[var(--accent-signal)] hover:text-[var(--accent-signal)]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Explanatory Body */}
      <div className="mt-3 space-y-2 font-sans text-[14px] leading-[1.55] text-[var(--text-primary)]">
        <p>{renderText(evidence.establishes)}</p>
        <p className="text-[var(--text-secondary)]">
          <strong className="font-medium text-[var(--text-primary)]">Why it matters:</strong>{' '}
          {renderText(evidence.whyItMatters)}
        </p>
        {evidence.scopeQualification && (
          <p className="border-l-2 border-[var(--accent-steel)] pl-3 text-[13.5px] text-[var(--accent-steel)]">
            {renderText(evidence.scopeQualification)}
          </p>
        )}
      </div>

      {/* Syntax-Highlighted Excerpt */}
      {evidence.excerpt && evidence.excerpt.lines.length > 0 && (
        <div className="mt-3 border border-[var(--border-hairline)] bg-[var(--bg-surface)]">
          {/* Code Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-3 py-1.5">
            <div className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.05em] text-[var(--text-secondary)]">
              <span>{evidence.excerpt.language}</span>
              {highlightSet.size > 0 && (
                <span>· {highlightSet.size} highlighted lines</span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleCopyCode}
                className="inline-flex min-h-[44px] items-center gap-1.5 border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 font-sans text-[12.5px] font-medium text-[var(--text-primary)] transition-colors duration-150 hover:border-[var(--accent-signal)] hover:text-[var(--accent-signal)]"
              >
                {copied ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-[var(--accent-healthy)]" aria-hidden="true" />
                    <span className="text-[var(--accent-healthy)]">Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                    Copy code
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => setExpanded((prev) => !prev)}
                aria-expanded={expanded}
                className="inline-flex min-h-[44px] items-center gap-1.5 border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 font-sans text-[12.5px] font-medium text-[var(--text-primary)] transition-colors duration-150 hover:border-[var(--accent-signal)] hover:text-[var(--accent-signal)]"
              >
                {expanded ? (
                  <>
                    <Minimize2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Collapse
                  </>
                ) : (
                  <>
                    <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Expand
                  </>
                )}
              </button>
            </div>
          </div>

          <div
            className={`overflow-x-auto py-2 font-mono text-[12px] leading-[1.6] ${
              expanded ? 'max-h-none' : 'max-h-[210px] overflow-y-auto'
            }`}
          >
            <pre className="m-0 min-w-max select-text">
              <code>
                {evidence.excerpt.lines.map((line, index) => {
                  const lineNum = startLine + index
                  const isHighlighted = highlightSet.has(index + 1)
                  const tokens = highlightLine(line, evidence.excerpt!.language)

                  return (
                    <div
                      key={lineNum}
                      style={
                        isHighlighted
                          ? { backgroundColor: 'color-mix(in srgb, var(--accent-signal) 13%, transparent)' }
                          : undefined
                      }
                      className={`flex px-3 ${
                        isHighlighted
                          ? 'border-l-2 border-[var(--accent-signal)] font-medium'
                          : ''
                      }`}
                    >
                      <span
                        className="mr-4 w-7 shrink-0 select-none text-right text-[11px] text-[var(--text-secondary)]"
                        aria-hidden="true"
                      >
                        {lineNum}
                      </span>
                      <span className="whitespace-pre text-[var(--text-primary)]">
                        {tokens.map((tok, ti) => (
                          <span
                            key={ti}
                            style={{
                              color: tok.colorVar,
                              fontWeight: tok.fontWeight,
                            }}
                          >
                            {tok.text}
                          </span>
                        ))}
                      </span>
                    </div>
                  )
                })}
              </code>
            </pre>
          </div>
        </div>
      )}

      {/* Previous / Next Artifact Cycling Footer */}
      {hasCarousel && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-hairline)] pt-3">
          <div className="font-mono text-[11px] text-[var(--text-secondary)]" role="status" aria-live="polite">
            {copied ? 'Code excerpt copied to clipboard.' : 'Cycle evidence artifacts to sync diagram node.'}
          </div>

          <div className="inline-flex items-center border border-[var(--border-hairline)] bg-[var(--bg-surface)]">
            <button
              type="button"
              onClick={() => cycleArtifact(-1)}
              className="inline-flex min-h-[44px] items-center gap-1.5 px-3.5 font-sans text-[13px] font-medium text-[var(--text-primary)] transition-colors duration-150 hover:bg-[var(--bg-elevated)] hover:text-[var(--accent-signal)]"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              Previous artifact
            </button>
            <span className="h-6 w-[1px] bg-[var(--border-hairline)]" aria-hidden="true" />
            <button
              type="button"
              onClick={() => cycleArtifact(1)}
              className="inline-flex min-h-[44px] items-center gap-1.5 px-3.5 font-sans text-[13px] font-medium text-[var(--text-primary)] transition-colors duration-150 hover:bg-[var(--bg-elevated)] hover:text-[var(--accent-signal)]"
            >
              Next artifact
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
