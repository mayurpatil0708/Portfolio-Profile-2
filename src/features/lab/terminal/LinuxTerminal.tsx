import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  Check,
  Copy,
  HelpCircle,
  Maximize2,
  Minimize2,
  Minus,
  Plus,
  Terminal as TerminalIcon,
  Trash2,
} from 'lucide-react'
import { CommandReference } from './CommandReference'
import {
  appendCommandHistory,
  boundTerminalEntries,
  createCommandRegistry,
  executeCommandLine,
  getAutocompleteSuggestions,
  getWelcomeLines,
  type NavigationTarget,
  type TerminalMotionTarget,
  type TerminalOutputEntry,
  type TerminalThemeTarget,
} from './commandRegistry'
import {
  mergeTerminalPersistedState,
  readTerminalPersistedState,
  type ClusterBridge,
} from './kubectlAdapter'
import {
  TerminalChallenges,
  evaluateCompletedChallenges,
} from './TerminalChallenges'
import { TerminalInput } from './TerminalInput'
import { TerminalOutput } from './TerminalOutput'
import { VIRTUAL_HOME, VirtualFilesystem, formatPromptPath } from './virtualFilesystem'

export interface LinuxTerminalProps {
  clusterBridge: ClusterBridge
  renderClusterPanel?: () => React.ReactNode
  onNavigate: (target: NavigationTarget) => void
  onSetTheme: (t: TerminalThemeTarget) => void
  onSetMotionMode: (m: TerminalMotionTarget) => void
  onCommandExecuted?: (command: string, exitCode: number) => void
  reducedMotion: boolean
  initialFocusHelp?: boolean
}

const DEFAULT_SPLIT_PERCENT = 58
const MIN_SPLIT_PERCENT = 40
const MAX_SPLIT_PERCENT = 78

function clampSplitPercent(value: number): number {
  return Math.min(MAX_SPLIT_PERCENT, Math.max(MIN_SPLIT_PERCENT, Math.round(value)))
}

function makeWelcomeEntry(): TerminalOutputEntry {
  return {
    id: 'welcome-banner',
    kind: 'welcome',
    lines: getWelcomeLines(),
    timestamp: new Date().toISOString(),
  }
}

export function LinuxTerminal({
  clusterBridge,
  renderClusterPanel,
  onNavigate,
  onSetTheme,
  onSetMotionMode,
  onCommandExecuted,
  reducedMotion,
  initialFocusHelp = false,
}: LinuxTerminalProps) {
  const initialPersisted = useMemo(() => readTerminalPersistedState(), [])
  const registry = useMemo(() => createCommandRegistry(), [])
  const commandList = useMemo(() => Array.from(registry.values()), [registry])
  const vfsRef = useRef<VirtualFilesystem | null>(null)
  if (vfsRef.current === null) {
    vfsRef.current = new VirtualFilesystem(initialPersisted.vfsOverrides)
  }

  const inputRef = useRef<HTMLInputElement>(null)
  const splitRowRef = useRef<HTMLDivElement>(null)
  const draggingSplitRef = useRef(false)
  const entryCounterRef = useRef(1)
  const bridgeRef = useRef(clusterBridge)
  bridgeRef.current = clusterBridge

  const [entries, setEntries] = useState<TerminalOutputEntry[]>(() => [makeWelcomeEntry()])
  const [cwd, setCwd] = useState(VIRTUAL_HOME)
  const [inputValue, setInputValue] = useState('')
  const [history, setHistory] = useState<string[]>(() => initialPersisted.terminalHistory ?? [])
  const [fontSize, setFontSize] = useState<number>(() => initialPersisted.terminalFontSize ?? 13)
  const [completedChallenges, setCompletedChallenges] = useState<string[]>(
    () => initialPersisted.completedTerminalChallenges ?? [],
  )
  const [welcomeDismissed, setWelcomeDismissed] = useState(false)
  const [helpOpen, setHelpOpen] = useState(initialFocusHelp)
  const [fullscreen, setFullscreen] = useState(false)
  const [copied, setCopied] = useState(false)
  const [mobilePane, setMobilePane] = useState<'terminal' | 'cluster'>('terminal')
  const [splitPercent, setSplitPercent] = useState(DEFAULT_SPLIT_PERCENT)
  const [viewportHeight, setViewportHeight] = useState<number | null>(null)

  useEffect(() => {
    if (typeof window === 'undefined' || !window.visualViewport) return
    const vv = window.visualViewport
    const syncViewport = () => {
      setViewportHeight(vv.height)
      if (document.activeElement === inputRef.current) {
        inputRef.current?.scrollIntoView({ block: 'nearest' })
      }
    }
    syncViewport()
    vv.addEventListener('resize', syncViewport)
    return () => {
      vv.removeEventListener('resize', syncViewport)
    }
  }, [])

  const updateSplitFromClientX = useCallback((clientX: number) => {
    const row = splitRowRef.current
    if (!row) return
    const rect = row.getBoundingClientRect()
    if (rect.width <= 0) return
    const pct = ((clientX - rect.left) / rect.width) * 100
    setSplitPercent(clampSplitPercent(pct))
  }, [])

  useEffect(() => {
    const onPointerMove = (e: PointerEvent) => {
      if (!draggingSplitRef.current) return
      updateSplitFromClientX(e.clientX)
    }
    const onPointerUp = () => {
      if (!draggingSplitRef.current) return
      draggingSplitRef.current = false
      document.body.style.userSelect = ''
      document.body.style.cursor = ''
    }
    window.addEventListener('pointermove', onPointerMove)
    window.addEventListener('pointerup', onPointerUp)
    window.addEventListener('pointercancel', onPointerUp)
    return () => {
      window.removeEventListener('pointermove', onPointerMove)
      window.removeEventListener('pointerup', onPointerUp)
      window.removeEventListener('pointercancel', onPointerUp)
    }
  }, [updateSplitFromClientX])

  const handleSplitPointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (e.button !== 0) return
      e.preventDefault()
      draggingSplitRef.current = true
      document.body.style.userSelect = 'none'
      document.body.style.cursor = 'col-resize'
      updateSplitFromClientX(e.clientX)
    },
    [updateSplitFromClientX],
  )

  const handleSplitKeyDown = useCallback((e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'ArrowLeft') {
      e.preventDefault()
      setSplitPercent((prev) => clampSplitPercent(prev - 2))
    } else if (e.key === 'ArrowRight') {
      e.preventDefault()
      setSplitPercent((prev) => clampSplitPercent(prev + 2))
    } else if (e.key === 'Home') {
      e.preventDefault()
      setSplitPercent(MIN_SPLIT_PERCENT)
    } else if (e.key === 'End') {
      e.preventDefault()
      setSplitPercent(MAX_SPLIT_PERCENT)
    }
  }, [])

  useEffect(() => {
    mergeTerminalPersistedState({ lastOpenedLab: 'terminal' })
  }, [])

  useEffect(() => {
    if (initialFocusHelp) {
      setHelpOpen(true)
    }
  }, [initialFocusHelp])

  useEffect(() => {
    if (!fullscreen) return
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !helpOpen) {
        setFullscreen(false)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => {
      document.body.style.overflow = prevOverflow
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [fullscreen, helpOpen])

  const focusInput = useCallback(() => {
    inputRef.current?.focus()
  }, [])

  const pushEntry = useCallback((entry: Omit<TerminalOutputEntry, 'id' | 'timestamp'>) => {
    const id = `entry-${entryCounterRef.current}`
    entryCounterRef.current += 1
    setEntries((prev) =>
      boundTerminalEntries([
        ...prev,
        {
          ...entry,
          id,
          timestamp: new Date().toISOString(),
        },
      ]),
    )
  }, [])

  const handleClear = useCallback(() => {
    setEntries([])
    setWelcomeDismissed(true)
  }, [])

  const handleCancel = useCallback(
    (currentText: string) => {
      pushEntry({
        kind: 'command',
        command: `${currentText}^C`,
        cwdDisplay: formatPromptPath(cwd),
        lines: [],
        exitCode: 130,
      })
    },
    [cwd, pushEntry],
  )

  const handleFontChange = useCallback((delta: number) => {
    setFontSize((prev) => {
      const next = Math.min(18, Math.max(11, prev + delta))
      mergeTerminalPersistedState({ terminalFontSize: next })
      return next
    })
  }, [])

  const handleCopyOutput = useCallback(async () => {
    const text = entries
      .filter((e) => !(e.kind === 'welcome' && welcomeDismissed))
      .map((entry) => {
        const body = entry.lines.map((l) => l.text).join('\n')
        if (entry.kind === 'command') {
          const head = `mayur@portfolio:${entry.cwdDisplay ?? '~'}$ ${entry.command ?? ''}`
          return body ? `${head}\n${body}` : head
        }
        return body
      })
      .join('\n')
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1600)
    } catch {
      // Clipboard API unavailable in restricted contexts
    }
  }, [entries, welcomeDismissed])

  const handleInsertCommand = useCallback((example: string) => {
    setInputValue(example)
    setMobilePane('terminal')
    window.requestAnimationFrame(() => {
      inputRef.current?.focus()
    })
  }, [])

  const handleAutocomplete = useCallback(
    (currentInput: string) =>
      getAutocompleteSuggestions(currentInput, registry, {
        cwd,
        vfs: vfsRef.current!,
        bridge: bridgeRef.current,
        history,
      }),
    [cwd, history, registry],
  )

  const handleSubmit = useCallback(
    (rawCommand: string) => {
      const promptDisplay = formatPromptPath(cwd)
      const trimmed = rawCommand.trim()
      if (!trimmed) {
        pushEntry({
          kind: 'command',
          command: '',
          cwdDisplay: promptDisplay,
          lines: [],
          exitCode: 0,
        })
        return
      }

      const nextHistory = appendCommandHistory(history, trimmed)
      setHistory(nextHistory)
      mergeTerminalPersistedState({ terminalHistory: nextHistory })

      const summary = executeCommandLine(trimmed, registry, {
        cwd,
        vfs: vfsRef.current!,
        bridge: bridgeRef.current,
        history: nextHistory,
      })

      if (summary.nextCwd !== cwd) {
        setCwd(summary.nextCwd)
      }
      if (summary.vfsChanged) {
        mergeTerminalPersistedState({ vfsOverrides: vfsRef.current!.exportOverrides() })
      }

      const clearRequested = summary.effects.some((ef) => ef.type === 'clear')
      if (clearRequested) {
        setEntries([])
        setWelcomeDismissed(true)
      } else {
        pushEntry({
          kind: 'command',
          command: trimmed,
          cwdDisplay: promptDisplay,
          lines: summary.lines,
          exitCode: summary.exitCode,
        })
      }

      setCompletedChallenges((prev) => {
        const next = evaluateCompletedChallenges(summary, prev)
        if (next !== prev) {
          mergeTerminalPersistedState({ completedTerminalChallenges: next })
        }
        return next
      })

      onCommandExecuted?.(trimmed, summary.exitCode)

      for (const effect of summary.effects) {
        if (effect.type === 'navigate') {
          onNavigate(effect.target)
        } else if (effect.type === 'theme') {
          onSetTheme(effect.value)
        } else if (effect.type === 'motion') {
          onSetMotionMode(effect.value)
        } else if (effect.type === 'exit') {
          onNavigate('lab')
        } else if (effect.type === 'reset') {
          mergeTerminalPersistedState({ vfsOverrides: {} })
        }
      }
    },
    [cwd, history, onCommandExecuted, onNavigate, onSetMotionMode, onSetTheme, pushEntry, registry],
  )

  const handleSkipChallenge = useCallback((id: string) => {
    setCompletedChallenges((prev) => {
      if (prev.includes(id)) return prev
      const next = [...prev, id]
      mergeTerminalPersistedState({ completedTerminalChallenges: next })
      return next
    })
  }, [])

  const handleRestartChallenges = useCallback(() => {
    setCompletedChallenges([])
    mergeTerminalPersistedState({ completedTerminalChallenges: [] })
  }, [])

  const hasClusterPanel = Boolean(renderClusterPanel)
  const shellClass = fullscreen
    ? 'fixed inset-0 z-50 flex flex-col bg-[var(--lab-canvas)] p-2 sm:p-4'
    : 'flex flex-col w-full'

  return (
    <div
      className={shellClass}
      style={
        fullscreen && viewportHeight !== null
          ? { height: `${Math.round(viewportHeight)}px` }
          : undefined
      }
    >
      <div
        className={`flex flex-col rounded-lg border border-[var(--border-hairline)] bg-[var(--lab-surface)] overflow-hidden shadow-sm ${
          fullscreen ? 'flex-1 min-h-0' : 'min-h-[560px] lg:h-[660px] xl:h-[700px]'
        }`}
      >
        {/* Terminal chrome header */}
        <header className="flex flex-wrap items-center justify-between gap-2 px-3 sm:px-4 py-2 border-b border-[var(--border-hairline)] bg-[var(--lab-raised)] shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <TerminalIcon
              className="w-4 h-4 text-[var(--lab-vermilion)] shrink-0"
              aria-hidden="true"
            />
            <span className="text-xs font-mono font-semibold text-[var(--lab-text)] shrink-0">
              mayur-lab
            </span>
            <span
              aria-hidden="true"
              className="text-[var(--lab-text-secondary)] text-xs font-mono hidden sm:inline"
            >
              ·
            </span>
            <span
              className="text-xs font-mono text-[var(--lab-k8s-blue)] truncate hidden sm:inline"
              title={cwd}
            >
              {formatPromptPath(cwd)}
            </span>
          </div>

          <div className="flex items-center gap-1 flex-wrap">
            {/* Font size controls */}
            <div
              className="inline-flex items-center rounded border border-[var(--border-hairline)] bg-[var(--lab-surface)] mr-1"
              role="group"
              aria-label="Terminal font size"
            >
              <button
                type="button"
                onClick={() => handleFontChange(-1)}
                disabled={fontSize <= 11}
                aria-label="Decrease terminal font size"
                title="Decrease font size"
                className="inline-flex items-center justify-center min-w-[34px] min-h-[34px] text-[var(--lab-text-secondary)] hover:text-[var(--lab-text)] disabled:opacity-40 transition-colors"
              >
                <Minus className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
              <span className="px-1.5 text-[11px] font-mono text-[var(--lab-text-secondary)] select-none">
                {fontSize}
              </span>
              <button
                type="button"
                onClick={() => handleFontChange(1)}
                disabled={fontSize >= 18}
                aria-label="Increase terminal font size"
                title="Increase font size"
                className="inline-flex items-center justify-center min-w-[34px] min-h-[34px] text-[var(--lab-text-secondary)] hover:text-[var(--lab-text)] disabled:opacity-40 transition-colors"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>

            <button
              type="button"
              onClick={handleCopyOutput}
              aria-label="Copy terminal output"
              title="Copy output"
              className="inline-flex items-center gap-1 px-2.5 min-h-[34px] rounded border border-transparent hover:border-[var(--border-hairline)] hover:bg-[var(--lab-interactive)] text-xs font-mono text-[var(--lab-text-secondary)] hover:text-[var(--lab-text)] transition-colors"
            >
              {copied ? (
                <>
                  <Check className="w-3.5 h-3.5 text-[var(--lab-healthy)]" aria-hidden="true" />
                  <span className="hidden md:inline text-[var(--lab-healthy)]">Copied</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                  <span className="hidden md:inline">Copy</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                handleClear()
                focusInput()
              }}
              aria-label="Clear terminal output"
              title="Clear (Ctrl+L)"
              className="inline-flex items-center gap-1 px-2.5 min-h-[34px] rounded border border-transparent hover:border-[var(--border-hairline)] hover:bg-[var(--lab-interactive)] text-xs font-mono text-[var(--lab-text-secondary)] hover:text-[var(--lab-text)] transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="hidden md:inline">Clear</span>
            </button>

            <button
              type="button"
              onClick={() => setFullscreen((prev) => !prev)}
              aria-label={fullscreen ? 'Exit fullscreen' : 'Toggle fullscreen'}
              title={fullscreen ? 'Exit fullscreen (Esc)' : 'Fullscreen'}
              className="inline-flex items-center justify-center min-w-[34px] min-h-[34px] rounded border border-transparent hover:border-[var(--border-hairline)] hover:bg-[var(--lab-interactive)] text-[var(--lab-text-secondary)] hover:text-[var(--lab-text)] transition-colors"
            >
              {fullscreen ? (
                <Minimize2 className="w-3.5 h-3.5" aria-hidden="true" />
              ) : (
                <Maximize2 className="w-3.5 h-3.5" aria-hidden="true" />
              )}
            </button>

            <button
              type="button"
              onClick={() => setHelpOpen((prev) => !prev)}
              aria-pressed={helpOpen}
              aria-label="Toggle command reference help"
              className={`inline-flex items-center gap-1 px-2.5 min-h-[34px] rounded border text-xs font-mono transition-colors ${
                helpOpen
                  ? 'bg-[var(--lab-vermilion)] text-[var(--accent-on-signal)] border-transparent font-medium'
                  : 'border-[var(--border-hairline)] bg-[var(--lab-surface)] text-[var(--lab-text)] hover:bg-[var(--lab-interactive)]'
              }`}
            >
              <HelpCircle className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Help</span>
            </button>
          </div>
        </header>

        {/* Mobile segmented switcher when split cluster panel is present */}
        {hasClusterPanel && (
          <div
            role="tablist"
            aria-label="Lab workspace view"
            className="flex lg:hidden border-b border-[var(--border-hairline)] bg-[var(--lab-raised)] p-1.5 gap-1.5 shrink-0"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mobilePane === 'terminal'}
              onClick={() => setMobilePane('terminal')}
              className={`flex-1 min-h-[44px] rounded font-mono text-xs font-medium transition-colors ${
                mobilePane === 'terminal'
                  ? 'bg-[var(--lab-surface)] text-[var(--lab-text)] border border-[var(--border-hairline)] shadow-sm'
                  : 'text-[var(--lab-text-secondary)] hover:text-[var(--lab-text)]'
              }`}
            >
              Terminal
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mobilePane === 'cluster'}
              onClick={() => setMobilePane('cluster')}
              className={`flex-1 min-h-[44px] rounded font-mono text-xs font-medium transition-colors ${
                mobilePane === 'cluster'
                  ? 'bg-[var(--lab-surface)] text-[var(--lab-text)] border border-[var(--border-hairline)] shadow-sm'
                  : 'text-[var(--lab-text-secondary)] hover:text-[var(--lab-text)]'
              }`}
            >
              Cluster
            </button>
          </div>
        )}

        {/* Main workspace: Desktop Split View (Terminal left, resizable divider, Cluster right) + optional Help drawer */}
        <div
          ref={splitRowRef}
          className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden"
          style={{ '--term-split': `${splitPercent}%` } as React.CSSProperties}
        >
          {/* Terminal viewport (always crisp dark charcoal) */}
          <div
            className={`min-w-0 min-h-[420px] lg:min-h-0 flex-col bg-[#0A0D12] text-[#E6EBF2] ${
              hasClusterPanel && !helpOpen ? 'lg:w-[var(--term-split)] lg:flex-none' : 'flex-1'
            } ${
              hasClusterPanel && mobilePane === 'cluster' ? 'hidden lg:flex' : 'flex'
            }`}
          >
            <TerminalOutput
              entries={entries}
              fontSize={fontSize}
              welcomeDismissed={welcomeDismissed}
              onDismissWelcome={() => setWelcomeDismissed(true)}
              onRequestFocusInput={focusInput}
            />
            <TerminalInput
              value={inputValue}
              onChange={setInputValue}
              onSubmit={handleSubmit}
              onClear={handleClear}
              onCancel={handleCancel}
              onAutocomplete={handleAutocomplete}
              cwd={cwd}
              history={history}
              fontSize={fontSize}
              reducedMotion={reducedMotion}
              inputRef={inputRef}
              onRequestHelp={() => setHelpOpen(true)}
            />
          </div>

          {/* Optional interactive Command Reference drawer */}
          {helpOpen && (
            <CommandReference
              commands={commandList}
              onInsertCommand={handleInsertCommand}
              onClose={() => {
                setHelpOpen(false)
                focusInput()
              }}
            />
          )}

          {/* Resizable keyboard-accessible divider on desktop split view */}
          {hasClusterPanel && !helpOpen && (
            <div
              role="separator"
              aria-orientation="vertical"
              aria-label="Resize terminal and cluster panels"
              aria-valuemin={MIN_SPLIT_PERCENT}
              aria-valuemax={MAX_SPLIT_PERCENT}
              aria-valuenow={splitPercent}
              tabIndex={0}
              title="Drag or use Left/Right arrows to resize (double-click to reset)"
              onPointerDown={handleSplitPointerDown}
              onKeyDown={handleSplitKeyDown}
              onDoubleClick={() => setSplitPercent(DEFAULT_SPLIT_PERCENT)}
              className="hidden lg:flex w-2 shrink-0 cursor-col-resize items-center justify-center bg-[var(--lab-raised)] border-l border-r border-[var(--border-hairline)] hover:bg-[var(--lab-interactive)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--lab-vermilion)] transition-colors select-none touch-none"
            >
              <span className="h-10 w-[2px] rounded-full bg-[var(--lab-text-secondary)]/45" aria-hidden="true" />
            </div>
          )}

          {/* Live simulated cluster slot */}
          {hasClusterPanel && (
            <aside
              aria-label="Live simulated Kubernetes cluster"
              className={`min-w-0 min-h-0 bg-[var(--lab-canvas)] overflow-y-auto p-3 sm:p-4 border-t lg:border-t-0 ${
                helpOpen
                  ? 'lg:w-[36%] xl:w-[34%] lg:border-l border-[var(--border-hairline)]'
                  : 'lg:flex-1 border-[var(--border-hairline)]'
              } ${
                mobilePane === 'terminal' ? 'hidden lg:block' : 'block'
              }`}
            >
              {renderClusterPanel?.()}
            </aside>
          )}
        </div>

        {/* Guided 8-exercise challenge bar */}
        <TerminalChallenges
          completedIds={completedChallenges}
          onSkipChallenge={handleSkipChallenge}
          onRestartChallenges={handleRestartChallenges}
          onInsertExample={handleInsertCommand}
        />
      </div>
    </div>
  )
}
