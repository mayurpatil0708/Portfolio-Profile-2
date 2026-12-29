import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ClipboardEvent,
  type KeyboardEvent,
} from 'react'
import { CornerDownLeft, Search, X } from 'lucide-react'
import { formatPromptPath } from './virtualFilesystem'

export interface TerminalInputProps {
  value: string
  onChange: (next: string) => void
  onSubmit: (command: string) => void
  onClear: () => void
  onCancel: (currentText: string) => void
  onAutocomplete: (input: string) => {
    matches: string[]
    commonPrefix: string | null
    replacePrefix: string
    partial: string
  }
  cwd: string
  history: string[]
  fontSize: number
  reducedMotion: boolean
  inputRef: React.RefObject<HTMLInputElement>
  onRequestHelp?: () => void
}

const QUICK_SUGGESTIONS = [
  'whoami',
  'ls',
  'cat skills.yaml',
  'kubectl get pods',
  'open projects',
]

type DiscoveryCategory = 'Portfolio' | 'Linux' | 'Kubectl' | 'Navigate'

const DISCOVERY_COMMANDS: Record<DiscoveryCategory, string[]> = {
  Portfolio: ['whoami', 'about', 'skills', 'projects', 'education', 'certifications', 'contact'],
  Linux: ['pwd', 'ls -la', 'tree', 'cat skills.yaml | grep AWS', 'mkdir notes', 'head -n 5 profile.txt'],
  Kubectl: [
    'kubectl get pods',
    'kubectl get nodes',
    'kubectl top pods',
    'kubectl top nodes',
    'kubectl logs web-app',
    'kubectl scale deployment web-app --replicas=6',
    'kubectl rollout status deployment/web-app',
  ],
  Navigate: [
    'open pipeline',
    'open monitoring',
    'open architecture',
    'open cost',
    'open challenges',
    'open technology',
    'open kubernetes',
  ],
}

const DISCOVERY_ORDER: DiscoveryCategory[] = ['Portfolio', 'Linux', 'Kubectl', 'Navigate']

export function TerminalInput({
  value,
  onChange,
  onSubmit,
  onClear,
  onCancel,
  onAutocomplete,
  cwd,
  history,
  fontSize,
  reducedMotion,
  inputRef,
}: TerminalInputProps) {
  const [historyIndex, setHistoryIndex] = useState<number | null>(null)
  const [draft, setDraft] = useState('')
  const [suggestions, setSuggestions] = useState<string[]>([])
  const [replacePrefix, setReplacePrefix] = useState('')
  const [reverseSearchOpen, setReverseSearchOpen] = useState(false)
  const [reverseQuery, setReverseQuery] = useState('')
  const [reverseOffset, setReverseOffset] = useState(0)
  const [activeDiscovery, setActiveDiscovery] = useState<DiscoveryCategory | null>(null)
  const searchInputRef = useRef<HTMLInputElement>(null)

  const reverseMatches = useMemo(() => {
    if (!reverseSearchOpen) return []
    const q = reverseQuery.toLowerCase()
    const seen = new Set<string>()
    const matches: string[] = []
    for (let i = history.length - 1; i >= 0; i -= 1) {
      const cmd = history[i]
      if ((!q || cmd.toLowerCase().includes(q)) && !seen.has(cmd)) {
        seen.add(cmd)
        matches.push(cmd)
      }
    }
    return matches
  }, [history, reverseQuery, reverseSearchOpen])

  const activeReverseMatch =
    reverseMatches.length > 0 ? reverseMatches[reverseOffset % reverseMatches.length] : ''

  useEffect(() => {
    if (reverseSearchOpen) {
      searchInputRef.current?.focus()
    }
  }, [reverseSearchOpen])

  const clearSuggestions = useCallback(() => {
    setSuggestions([])
    setReplacePrefix('')
  }, [])

  const applySuggestion = useCallback(
    (suggestion: string) => {
      const needsSpace = !suggestion.endsWith('/') && !suggestion.includes(' ')
      const next = `${replacePrefix}${suggestion}${needsSpace ? ' ' : ''}`
      onChange(next)
      clearSuggestions()
      inputRef.current?.focus()
    },
    [clearSuggestions, inputRef, onChange, replacePrefix],
  )

  const handlePaste = useCallback(
    (e: ClipboardEvent<HTMLInputElement>) => {
      const text = e.clipboardData?.getData('text')
      if (!text) return
      // Keep pasted text inert on a single editable line until Enter is pressed.
      if (/[\r\n]/.test(text)) {
        e.preventDefault()
        const sanitized = text.replace(/[\r\n]+/g, ' ').trim()
        const el = e.currentTarget
        const start = el.selectionStart ?? value.length
        const end = el.selectionEnd ?? value.length
        const next = `${value.slice(0, start)}${sanitized}${value.slice(end)}`.slice(0, 512)
        onChange(next)
      }
    },
    [onChange, value],
  )

  const handleKeyDown = useCallback(
    (e: KeyboardEvent<HTMLInputElement>) => {
      // Never intercept Ctrl/Cmd+K so the portfolio Command Palette opens normally.
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        return
      }

      if (e.ctrlKey && e.key.toLowerCase() === 'l') {
        e.preventDefault()
        clearSuggestions()
        onClear()
        return
      }

      if (e.ctrlKey && e.key.toLowerCase() === 'c') {
        e.preventDefault()
        clearSuggestions()
        setHistoryIndex(null)
        onCancel(value)
        onChange('')
        return
      }

      if (e.ctrlKey && e.key.toLowerCase() === 'r') {
        e.preventDefault()
        clearSuggestions()
        setReverseSearchOpen(true)
        setReverseQuery('')
        setReverseOffset(0)
        return
      }

      if (e.key === 'Tab') {
        e.preventDefault()
        const res = onAutocomplete(value)
        if (res.matches.length === 0) {
          clearSuggestions()
          return
        }
        if (res.matches.length === 1) {
          const single = res.matches[0]
          const suffix = single.endsWith('/') ? '' : ' '
          onChange(`${res.replacePrefix}${single}${suffix}`)
          clearSuggestions()
          return
        }
        if (res.commonPrefix && res.commonPrefix.length > res.partial.length) {
          onChange(`${res.replacePrefix}${res.commonPrefix}`)
        }
        setReplacePrefix(res.replacePrefix)
        setSuggestions(res.matches)
        return
      }

      if (e.key === 'ArrowUp') {
        if (history.length === 0) return
        e.preventDefault()
        clearSuggestions()
        if (historyIndex === null) {
          setDraft(value)
          const nextIdx = history.length - 1
          setHistoryIndex(nextIdx)
          onChange(history[nextIdx])
        } else if (historyIndex > 0) {
          const nextIdx = historyIndex - 1
          setHistoryIndex(nextIdx)
          onChange(history[nextIdx])
        }
        return
      }

      if (e.key === 'ArrowDown') {
        if (historyIndex === null) return
        e.preventDefault()
        clearSuggestions()
        if (historyIndex < history.length - 1) {
          const nextIdx = historyIndex + 1
          setHistoryIndex(nextIdx)
          onChange(history[nextIdx])
        } else {
          setHistoryIndex(null)
          onChange(draft)
        }
        return
      }

      if (e.key === 'Escape') {
        clearSuggestions()
        return
      }

      if (e.key === 'Enter') {
        e.preventDefault()
        const cmd = value
        clearSuggestions()
        setHistoryIndex(null)
        setDraft('')
        onChange('')
        onSubmit(cmd)
      }
    },
    [
      clearSuggestions,
      draft,
      history,
      historyIndex,
      onAutocomplete,
      onCancel,
      onChange,
      onClear,
      onSubmit,
      value,
    ],
  )

  const handleReverseKeyDown = useCallback(
    (e: KeyboardEvent<HTMLInputElement>) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        return
      }
      if (e.key === 'Escape' || (e.ctrlKey && e.key.toLowerCase() === 'c')) {
        e.preventDefault()
        setReverseSearchOpen(false)
        inputRef.current?.focus()
        return
      }
      if (e.ctrlKey && e.key.toLowerCase() === 'r') {
        e.preventDefault()
        if (reverseMatches.length > 0) {
          setReverseOffset((prev) => (prev + 1) % reverseMatches.length)
        }
        return
      }
      if (e.key === 'Tab' || e.key === 'ArrowRight') {
        if (activeReverseMatch) {
          e.preventDefault()
          onChange(activeReverseMatch)
          setReverseSearchOpen(false)
          inputRef.current?.focus()
        }
        return
      }
      if (e.key === 'Enter') {
        e.preventDefault()
        const chosen = activeReverseMatch
        setReverseSearchOpen(false)
        if (chosen) {
          onChange('')
          onSubmit(chosen)
        } else {
          inputRef.current?.focus()
        }
      }
    },
    [activeReverseMatch, inputRef, onChange, onSubmit, reverseMatches.length],
  )

  const promptPath = formatPromptPath(cwd)

  return (
    <div className="border-t border-white/10 bg-[#0B0F14] px-3 sm:px-4 pt-2.5 pb-2.5 shrink-0">
      {suggestions.length > 1 && (
        <div
          role="listbox"
          aria-label="Autocomplete suggestions"
          className="flex flex-wrap gap-1.5 mb-2 pb-2 border-b border-white/10"
        >
          {suggestions.slice(0, 14).map((item) => (
            <button
              key={item}
              type="button"
              role="option"
              aria-selected={false}
              onClick={() => applySuggestion(item)}
              className="px-2.5 py-1 min-h-[30px] rounded bg-[#18202B] border border-white/10 text-xs font-mono text-[#8EC0FA] hover:bg-[#222E3D] hover:text-[#F4F6F8] transition-colors"
            >
              {item}
            </button>
          ))}
        </div>
      )}

      {reverseSearchOpen && (
        <div className="flex flex-wrap items-center gap-2 mb-2 px-2.5 py-2 rounded bg-[#141B24] border border-[#6495FF]/35 font-mono text-xs text-[#E6EBF2]">
          <Search className="w-3.5 h-3.5 text-[#73A7FF] shrink-0" aria-hidden="true" />
          <span className="text-[#929DA9] shrink-0">(reverse-i-search):</span>
          <input
            ref={searchInputRef}
            type="text"
            value={reverseQuery}
            onChange={(e) => {
              setReverseQuery(e.target.value)
              setReverseOffset(0)
            }}
            onKeyDown={handleReverseKeyDown}
            aria-label="Reverse history search query"
            placeholder="type to search history..."
            className="flex-1 min-w-[120px] bg-transparent text-[#F4F6F8] placeholder-[#6B7785] outline-none font-mono text-xs"
          />
          {activeReverseMatch ? (
            <button
              type="button"
              onClick={() => {
                onChange(activeReverseMatch)
                setReverseSearchOpen(false)
                inputRef.current?.focus()
              }}
              className="text-[#65D6A2] hover:underline truncate max-w-[220px]"
              title="Use matched command"
            >
              {activeReverseMatch}
            </button>
          ) : (
            <span className="text-[#F77979]">no match</span>
          )}
          <button
            type="button"
            onClick={() => {
              setReverseSearchOpen(false)
              inputRef.current?.focus()
            }}
            aria-label="Close reverse search"
            className="p-1 text-[#929DA9] hover:text-[#F4F6F8]"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      )}

      <div
        className="flex items-center gap-2 font-mono"
        style={{ fontSize: `${fontSize}px`, lineHeight: 1.5 }}
      >
        <label
          htmlFor="mayur-terminal-input"
          className="text-[#65D6A2] shrink-0 select-none cursor-text"
        >
          mayur@portfolio
          <span className="text-[#929DA9]">:</span>
          <span className="text-[#73A7FF]">{promptPath}</span>
          <span className="text-[#929DA9]">$</span>
        </label>

        <div className="relative flex-1 min-w-0 flex items-center">
          <input
            ref={inputRef}
            id="mayur-terminal-input"
            type="text"
            value={value}
            onChange={(e) => {
              onChange(e.target.value)
              setHistoryIndex(null)
              if (suggestions.length > 0) clearSuggestions()
            }}
            onKeyDown={handleKeyDown}
            onPaste={handlePaste}
            autoCapitalize="none"
            autoCorrect="off"
            autoComplete="off"
            spellCheck={false}
            placeholder="Type help or try kubectl get pods"
            aria-label="Terminal command input"
            className="w-full bg-transparent text-[#F4F6F8] placeholder-[#5F6C7A] outline-none font-mono caret-[#FF6542]"
            style={{
              fontSize: `${fontSize}px`,
            }}
          />
          {!value && (
            <span
              aria-hidden="true"
              className={`pointer-events-none hidden sm:inline-block w-[7px] h-[1.1em] bg-[#FF6542]/75 ml-0.5 shrink-0 ${
                reducedMotion ? 'opacity-60' : 'animate-pulse'
              }`}
            />
          )}
        </div>

        <button
          type="button"
          onClick={() => {
            const cmd = value
            clearSuggestions()
            setHistoryIndex(null)
            onChange('')
            onSubmit(cmd)
            inputRef.current?.focus()
          }}
          aria-label="Run command"
          title="Run command (Enter)"
          className="inline-flex items-center justify-center min-w-[36px] min-h-[36px] sm:min-w-[30px] sm:min-h-[30px] rounded bg-[#18202B] border border-white/10 text-[#929DA9] hover:text-[#F4F6F8] hover:border-[#FF6542]/50 transition-colors shrink-0"
        >
          <CornerDownLeft className="w-3.5 h-3.5" aria-hidden="true" />
        </button>
      </div>

      {/* Wrapped quick suggestion chips & categorized discovery pills (never auto-executes) */}
      <div
        className="pt-2.5 mt-2 border-t border-white/[0.06] space-y-2"
        aria-label="Suggested commands"
      >
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] font-mono text-[#7C8794] shrink-0 mr-0.5">Try:</span>
          {QUICK_SUGGESTIONS.map((cmd) => (
            <button
              key={cmd}
              type="button"
              onClick={() => {
                onChange(cmd)
                clearSuggestions()
                inputRef.current?.focus()
              }}
              className="px-2.5 py-1 min-h-[36px] sm:min-h-[28px] rounded bg-[#151C25] border border-white/10 text-[11px] font-mono text-[#C6D0DC] hover:bg-[#1E2836] hover:border-[#FF6542]/45 hover:text-[#FFFFFF] transition-colors"
            >
              {cmd}
            </button>
          ))}
          <span
            aria-hidden="true"
            className="hidden sm:inline-block w-px h-4 bg-white/10 mx-1"
          />
          {DISCOVERY_ORDER.map((category) => {
            const active = activeDiscovery === category
            return (
              <button
                key={category}
                type="button"
                aria-expanded={active}
                onClick={() =>
                  setActiveDiscovery((prev) => (prev === category ? null : category))
                }
                className={`px-2.5 py-1 min-h-[36px] sm:min-h-[28px] rounded border text-[11px] font-mono transition-colors ${
                  active
                    ? 'bg-[#FF6542]/20 border-[#FF6542]/60 text-[#FFD0C4]'
                    : 'bg-[#10161E] border-white/10 text-[#9FB0C4] hover:text-[#F4F6F8] hover:border-white/25'
                }`}
              >
                {category}
              </button>
            )
          })}
          <span className="hidden xl:inline text-[11px] font-mono text-[#6E7A88] ml-auto shrink-0 pl-2">
            Tab · ↑↓ · Ctrl+R · Ctrl+L
          </span>
        </div>

        {activeDiscovery && (
          <div
            role="group"
            aria-label={`${activeDiscovery} command suggestions`}
            className="flex flex-wrap items-center gap-1.5 pt-1.5 border-t border-white/[0.05]"
          >
            {DISCOVERY_COMMANDS[activeDiscovery].map((cmd) => (
              <button
                key={cmd}
                type="button"
                onClick={() => {
                  onChange(cmd)
                  clearSuggestions()
                  inputRef.current?.focus()
                }}
                className="px-2.5 py-1 min-h-[36px] sm:min-h-[28px] rounded bg-[#141D29] border border-[#6495FF]/25 text-[11px] font-mono text-[#9BC0FF] hover:bg-[#1C2A3B] hover:border-[#6495FF]/55 hover:text-[#FFFFFF] transition-colors"
              >
                {cmd}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
