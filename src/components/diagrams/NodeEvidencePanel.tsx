import { ArrowUpRight, FileCode2, X } from 'lucide-react'
import type { NodeEvidenceRecord } from '../../data/evidence'

interface NodeEvidencePanelProps {
  evidence: NodeEvidenceRecord
  onClose: () => void
  inlineCodeRenderer?: (text: string) => React.ReactNode
}

const ARTIFACT_TYPE_LABEL: Record<NodeEvidenceRecord['artifactType'], string> = {
  manifest: 'Kubernetes manifest',
  config: 'Configuration file',
  terraform: 'Terraform HCL',
  'topology-spec': 'Architecture specification',
  'proof-capture': 'Deployment proof',
}

export function NodeEvidencePanel({
  evidence,
  onClose,
  inlineCodeRenderer,
}: NodeEvidencePanelProps) {
  const renderText = (text: string) => (inlineCodeRenderer ? inlineCodeRenderer(text) : text)
  const startLine = evidence.excerpt?.startLineNumber ?? 1
  const highlightSet = new Set(evidence.excerpt?.highlightLines ?? [])

  return (
    <div
      className="mt-3 border border-[var(--paper-rule)] border-l-2 border-l-[var(--vermilion-dark)] bg-[var(--paper)] p-4"
      role="region"
      aria-label={`Evidence inspector for ${evidence.artifactName}`}
    >
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--paper-rule)] pb-2.5">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <FileCode2 className="h-4 w-4 shrink-0 text-[var(--vermilion-dark)]" aria-hidden="true" />
            <span className="break-all font-mono text-[12.5px] font-medium text-[var(--paper-ink)]">
              {evidence.artifactName}
            </span>
            <span className="border border-[var(--paper-rule)] bg-[var(--paper-raised)] px-2 py-0.5 font-mono text-[10.5px] text-[var(--paper-muted)]">
              {ARTIFACT_TYPE_LABEL[evidence.artifactType]}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <a
            href={evidence.sourceUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex min-h-[36px] items-center gap-1 font-sans text-[13px] font-medium text-[var(--vermilion-dark)] underline decoration-[var(--paper-rule)] underline-offset-4 hover:text-[var(--paper-ink)]"
          >
            Open source
            <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
          </a>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close evidence inspector"
            className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center border border-[var(--paper-rule)] bg-[var(--paper-raised)] text-[var(--paper-ink)] transition-colors duration-150 hover:border-[var(--vermilion-dark)] hover:text-[var(--vermilion-dark)]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      <div className="mt-3 space-y-2 font-sans text-[14px] leading-[1.55] text-[var(--paper-ink)]">
        <p>{renderText(evidence.establishes)}</p>
        <p className="text-[var(--paper-muted)]">
          <strong className="font-medium text-[var(--paper-ink)]">Why it matters:</strong>{' '}
          {renderText(evidence.whyItMatters)}
        </p>
        {evidence.scopeQualification && (
          <p className="border-l-2 border-[var(--steel-dark)] pl-3 text-[13.5px] text-[var(--steel-dark)]">
            {renderText(evidence.scopeQualification)}
          </p>
        )}
      </div>

      {evidence.excerpt && evidence.excerpt.lines.length > 0 && (
        <div className="mt-3 overflow-x-auto border border-[var(--paper-rule)] bg-[var(--paper-raised)] py-2 font-mono text-[12px] leading-[1.6]">
          <pre className="m-0 min-w-max select-text">
            <code>
              {evidence.excerpt.lines.map((line, index) => {
                const lineNum = startLine + index
                const isHighlighted = highlightSet.has(index + 1)
                return (
                  <div
                    key={lineNum}
                    className={`flex px-3 ${
                      isHighlighted
                        ? 'border-l-2 border-[var(--vermilion-dark)] bg-[rgba(255,103,71,0.12)] font-medium text-[var(--paper-ink)]'
                        : 'text-[var(--paper-muted)]'
                    }`}
                  >
                    <span
                      className="mr-4 w-6 shrink-0 select-none text-right text-[11px] text-[#8A877E]"
                      aria-hidden="true"
                    >
                      {lineNum}
                    </span>
                    <span className="whitespace-pre text-[var(--paper-ink)]">{line || ' '}</span>
                  </div>
                )
              })}
            </code>
          </pre>
        </div>
      )}
    </div>
  )
}
