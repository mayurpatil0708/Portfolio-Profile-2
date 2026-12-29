import { useMemo, useState } from 'react'
import { Check, Copy, Download, Search } from 'lucide-react'

export interface YamlViewerProps {
  yaml: string
  filename: string
  changedFields?: string[]
}

function renderHighlightedValue(rawValue: string) {
  const trimmed = rawValue.trim()
  if (trimmed === '') return rawValue
  if (/^#/.test(trimmed)) {
    return <span style={{ color: 'var(--code-comment)' }}>{rawValue}</span>
  }
  if (/^(true|false|null)$/i.test(trimmed) || /^-?\d+(\.\d+)?$/.test(trimmed)) {
    return <span style={{ color: 'var(--code-number)' }}>{rawValue}</span>
  }
  if (/^["'].*["']$/.test(trimmed)) {
    return <span style={{ color: 'var(--code-string)' }}>{rawValue}</span>
  }
  return <span style={{ color: 'var(--code-string)' }}>{rawValue}</span>
}

function renderYamlLine(line: string) {
  if (/^\s*#/.test(line)) {
    return <span style={{ color: 'var(--code-comment)' }}>{line}</span>
  }
  const kvMatch = line.match(/^(\s*(?:-\s*)?)([A-Za-z0-9_./-]+)(:)(.*)$/)
  if (kvMatch) {
    const [, prefix, key, colon, rest] = kvMatch
    return (
      <>
        <span>{prefix}</span>
        <span style={{ color: 'var(--code-key)' }}>{key}</span>
        <span style={{ color: 'var(--lab-text-secondary)' }}>{colon}</span>
        {renderHighlightedValue(rest)}
      </>
    )
  }
  const listMatch = line.match(/^(\s*-\s+)(.*)$/)
  if (listMatch) {
    const [, bullet, val] = listMatch
    return (
      <>
        <span style={{ color: 'var(--code-keyword)' }}>{bullet}</span>
        {renderHighlightedValue(val)}
      </>
    )
  }
  return <span>{line}</span>
}

function isLineHighlightedAsChanged(line: string, changedFields: string[]): boolean {
  if (changedFields.length === 0) return false
  const trimmed = line.trim()
  for (const field of changedFields) {
    const leaf = field.split('.').pop()?.replace(/\[\d+\]/g, '') ?? ''
    if (!leaf) continue
    if (trimmed.startsWith(`${leaf}:`)) {
      // Avoid matching status.replicas when only spec.replicas changed
      if (field === 'spec.replicas' && line.startsWith('  replicas:')) return true
      if (field === 'spec.replicas' && !line.startsWith('  replicas:')) return false
      return true
    }
  }
  return false
}

export function YamlViewer({ yaml, filename, changedFields = [] }: YamlViewerProps) {
  const [query, setQuery] = useState('')
  const [copied, setCopied] = useState(false)

  const lines = useMemo(() => yaml.replace(/\n$/, '').split('\n'), [yaml])
  const needle = query.trim().toLowerCase()

  const matchCount = useMemo(() => {
    if (!needle) return 0
    return lines.filter((line) => line.toLowerCase().includes(needle)).length
  }, [lines, needle])

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(yaml)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1600)
    } catch {
      setCopied(false)
    }
  }

  const handleDownload = () => {
    const blob = new Blob([yaml], { type: 'application/x-yaml;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = filename.endsWith('.yaml') ? filename : `${filename}.yaml`
    a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-1.5">
        <label className="relative min-w-[140px] flex-1">
          <span className="sr-only">Search YAML lines</span>
          <Search
            className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--lab-text-secondary)]"
            aria-hidden="true"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter YAML…"
            className="h-[36px] w-full border border-[var(--border-hairline)] bg-[var(--lab-canvas)] pl-7 pr-2 font-mono text-[11px] text-[var(--lab-text)] placeholder:text-[var(--lab-text-secondary)]"
          />
        </label>

        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex min-h-[36px] items-center gap-1 border border-[var(--border-hairline)] bg-[var(--lab-raised)] px-2.5 font-mono text-[10.5px] text-[var(--lab-text)] hover:border-[var(--lab-k8s-blue)]"
        >
          {copied ? (
            <>
              <Check className="h-3 w-3 text-[var(--lab-healthy)]" aria-hidden="true" />
              <span>Copied</span>
            </>
          ) : (
            <>
              <Copy className="h-3 w-3" aria-hidden="true" />
              <span>Copy</span>
            </>
          )}
        </button>

        <button
          type="button"
          onClick={handleDownload}
          className="inline-flex min-h-[36px] items-center gap-1 border border-[var(--border-hairline)] bg-[var(--lab-raised)] px-2.5 font-mono text-[10.5px] text-[var(--lab-text)] hover:border-[var(--lab-k8s-blue)]"
        >
          <Download className="h-3 w-3" aria-hidden="true" />
          <span>.yaml</span>
        </button>
      </div>

      {needle && (
        <div className="font-mono text-[10px] text-[var(--lab-text-secondary)]">
          {matchCount} matching line{matchCount === 1 ? '' : 's'}
        </div>
      )}

      <div className="max-h-[360px] overflow-auto border border-[var(--border-hairline)] bg-[var(--lab-canvas)]">
        <pre className="m-0 py-2 font-mono text-[11px] leading-[1.55] text-[var(--lab-text)]">
          <code>
            {lines.map((line, index) => {
              const isMatch = needle !== '' && line.toLowerCase().includes(needle)
              const isChanged = isLineHighlightedAsChanged(line, changedFields)
              return (
                <div
                  key={index}
                  className="flex px-2"
                  style={{
                    backgroundColor: isMatch
                      ? 'rgba(237, 186, 92, 0.22)'
                      : isChanged
                        ? 'rgba(255, 101, 66, 0.14)'
                        : undefined,
                    borderLeft: isChanged
                      ? '2px solid var(--lab-vermilion)'
                      : '2px solid transparent',
                  }}
                >
                  <span
                    className="mr-3 w-6 shrink-0 select-none text-right tabular-nums text-[var(--lab-text-secondary)] opacity-60"
                    aria-hidden="true"
                  >
                    {index + 1}
                  </span>
                  <span className="whitespace-pre">{renderYamlLine(line)}</span>
                </div>
              )
            })}
          </code>
        </pre>
      </div>

      {changedFields.length > 0 && (
        <div className="font-mono text-[10px] text-[var(--lab-vermilion)]">
          Updated fields: {changedFields.join(', ')}
        </div>
      )}
    </div>
  )
}
