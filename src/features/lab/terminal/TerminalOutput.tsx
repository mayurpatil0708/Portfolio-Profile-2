import { useCallback, useEffect, useRef, useState } from 'react'
import { ArrowDown, X } from 'lucide-react'
import type { TerminalOutputEntry } from './commandRegistry'
import type { TerminalTone } from './kubectlCommands'

function isStructuredLine(text: string): boolean {
  return (
    /\s{2,}/.test(text) ||
    /[├└│]/.test(text) ||
    /^(apiVersion|kind|metadata|spec|status):/.test(text)
  )
}

function lineWrapClass(text: string, tone: TerminalTone | undefined, isWelcome: boolean): string {
  if (isWelcome) {
    // Keep the MP ASCII monogram rigid; wrap prose and quick-start lines on narrow screens.
    return tone === 'accent' ? 'whitespace-pre' : 'whitespace-pre-wrap break-words'
  }
  return isStructuredLine(text) ? 'whitespace-pre' : 'whitespace-pre-wrap break-words'
}

export interface TerminalOutputProps {
  entries: TerminalOutputEntry[]
  fontSize: number
  welcomeDismissed: boolean
  onDismissWelcome: () => void
  onRequestFocusInput?: () => void
}

function toneClassName(tone: TerminalTone | undefined): string {
  switch (tone) {
    case 'dir':
      return 'text-[#73A7FF] font-medium'
    case 'file':
      return 'text-[#E6EBF2]'
    case 'success':
      return 'text-[#65D6A2]'
    case 'warning':
      return 'text-[#EDBA5C]'
    case 'error':
      return 'text-[#F77979]'
    case 'accent':
      return 'text-[#FF8566]'
    case 'info':
      return 'text-[#8EC0FA]'
    case 'header':
      return 'text-[#F4F6F8] font-semibold'
    case 'muted':
      return 'text-[#929DA9]'
    default:
      return 'text-[#D8DEE6]'
  }
}

export function TerminalOutput({
  entries,
  fontSize,
  welcomeDismissed,
  onDismissWelcome,
  onRequestFocusInput,
}: TerminalOutputProps) {
  const scrollRef = useRef<HTMLDivElement>(null)
  const stickToBottomRef = useRef(true)
  const [showJumpButton, setShowJumpButton] = useState(false)

  const handleScroll = useCallback(() => {
    const el = scrollRef.current
    if (!el) return
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight
    const nearBottom = distanceFromBottom <= 48
    stickToBottomRef.current = nearBottom
    setShowJumpButton(!nearBottom)
  }, [])

  useEffect(() => {
    const el = scrollRef.current
    if (!el) return
    if (stickToBottomRef.current) {
      el.scrollTop = el.scrollHeight
      setShowJumpButton(false)
    } else if (entries.length > 0) {
      setShowJumpButton(true)
    }
  }, [entries])

  const jumpToBottom = useCallback(() => {
    const el = scrollRef.current
    if (!el) return
    stickToBottomRef.current = true
    el.scrollTop = el.scrollHeight
    setShowJumpButton(false)
    onRequestFocusInput?.()
  }, [onRequestFocusInput])

  const handleContainerClick = useCallback(() => {
    if (typeof window !== 'undefined') {
      const sel = window.getSelection()
      if (sel && sel.toString().length > 0) return
    }
    onRequestFocusInput?.()
  }, [onRequestFocusInput])

  return (
    <div className="relative flex-1 min-h-0 flex flex-col">
      <div
        ref={scrollRef}
        onScroll={handleScroll}
        onClick={handleContainerClick}
        role="log"
        aria-live="polite"
        aria-relevant="additions text"
        aria-label="Terminal output"
        className="flex-1 min-h-0 overflow-y-auto overflow-x-auto px-4 py-3 font-mono select-text cursor-text focus-within:outline-none"
        style={{
          fontSize: `${fontSize}px`,
          lineHeight: 1.55,
        }}
      >
        {entries.length === 0 && (
          <div className="text-[#929DA9] italic py-2">
            Terminal cleared. Type <span className="text-[#FF8566] not-italic">help</span> to list available commands.
          </div>
        )}

        {entries.map((entry) => {
          if (entry.kind === 'welcome' && welcomeDismissed) {
            return null
          }

          if (entry.kind === 'welcome') {
            return (
              <div
                key={entry.id}
                className="mb-4 pb-3 border-b border-white/10 relative pr-8"
              >
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation()
                    onDismissWelcome()
                  }}
                  aria-label="Dismiss welcome banner"
                  title="Dismiss welcome banner"
                  className="absolute right-0 top-0 inline-flex items-center justify-center w-7 h-7 rounded text-[#929DA9] hover:text-[#F4F6F8] hover:bg-white/10 transition-colors"
                >
                  <X className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
                {entry.lines.map((line, i) => (
                  <pre
                    key={`${entry.id}-${i}`}
                    className={`m-0 font-mono ${lineWrapClass(line.text, line.tone, true)} ${toneClassName(line.tone)}`}
                  >
                    {line.text || ' '}
                  </pre>
                ))}
              </div>
            )
          }

          if (entry.kind === 'command') {
            return (
              <div key={entry.id} className="mt-2.5 first:mt-0">
                <div className="flex flex-wrap items-baseline gap-x-2 break-all">
                  <span className="text-[#65D6A2] shrink-0">
                    mayur@portfolio
                    <span className="text-[#929DA9]">:</span>
                    <span className="text-[#73A7FF]">{entry.cwdDisplay ?? '~'}</span>
                    <span className="text-[#929DA9]">$</span>
                  </span>
                  <span className="text-[#F4F6F8] whitespace-pre-wrap">{entry.command}</span>
                </div>
                {entry.lines.length > 0 && (
                  <div className="mt-1 pl-0">
                    {entry.lines.map((line, idx) => (
                      <pre
                        key={`${entry.id}-l-${idx}`}
                        className={`m-0 font-mono ${lineWrapClass(line.text, line.tone, false)} ${toneClassName(line.tone)}`}
                      >
                        {line.text || ' '}
                      </pre>
                    ))}
                  </div>
                )}
              </div>
            )
          }

          return (
            <div key={entry.id} className="mt-1.5">
              {entry.lines.map((line, idx) => (
                <pre
                  key={`${entry.id}-o-${idx}`}
                  className={`m-0 font-mono ${lineWrapClass(line.text, line.tone, false)} ${toneClassName(line.tone)}`}
                >
                  {line.text || ' '}
                </pre>
              ))}
            </div>
          )
        })}
      </div>

      {showJumpButton && (
        <button
          type="button"
          onClick={jumpToBottom}
          className="absolute bottom-3 right-4 inline-flex items-center gap-1.5 px-3 min-h-[34px] rounded-full bg-[#1C232D] border border-white/15 text-[#F1F3F5] text-xs font-mono shadow-lg hover:bg-[#26303D] transition-colors"
        >
          <ArrowDown className="w-3.5 h-3.5 text-[#FF8566]" aria-hidden="true" />
          Jump to latest
        </button>
      )}
    </div>
  )
}
