/**
 * Pure TypeScript shell-style command parser for the simulated Linux terminal.
 * Zero DOM/React dependencies and zero dynamic code execution.
 */

export interface ParsedSegment {
  raw: string
  command: string
  args: string[]
  tokens: string[]
  flags: Record<string, string | boolean>
  positionals: string[]
}

export interface ParseSuccess {
  ok: true
  raw: string
  empty: boolean
  segments: ParsedSegment[]
}

export interface ParseFailure {
  ok: false
  raw: string
  error: string
  hint?: string
}

export type ParseResult = ParseSuccess | ParseFailure

const MAX_COMMAND_LENGTH = 512

interface TokenPiece {
  value: string
  quoted: boolean
}

function tokenizeInput(raw: string): { ok: true; segments: TokenPiece[][] } | ParseFailure {
  const segments: TokenPiece[][] = []
  let currentSegment: TokenPiece[] = []
  let currentToken = ''
  let tokenStarted = false
  let tokenQuoted = false
  let quote: "'" | '"' | null = null

  const flushToken = () => {
    if (tokenStarted) {
      currentSegment.push({ value: currentToken, quoted: tokenQuoted })
      currentToken = ''
      tokenStarted = false
      tokenQuoted = false
    }
  }

  for (let i = 0; i < raw.length; i += 1) {
    const ch = raw[i]
    const next = raw[i + 1]

    if (quote === "'") {
      if (ch === "'") {
        quote = null
      } else {
        currentToken += ch
      }
      continue
    }

    if (quote === '"') {
      if (ch === '\\' && next !== undefined && (next === '"' || next === '\\' || next === '$' || next === '`')) {
        currentToken += next
        i += 1
        continue
      }
      if (ch === '"') {
        quote = null
        continue
      }
      if (ch === '$' && next === '(') {
        return {
          ok: false,
          raw,
          error: 'Command substitution `$(...)` is disabled in this simulated terminal.',
          hint: 'Run commands directly or connect supported read commands with a single pipe (`|`).',
        }
      }
      if (ch === '`') {
        return {
          ok: false,
          raw,
          error: 'Backtick command substitution is disabled in this simulated terminal.',
          hint: 'This browser-local terminal executes only allowlisted educational commands.',
        }
      }
      currentToken += ch
      continue
    }

    // Outside quotes
    if (ch === '\\') {
      if (next === undefined) {
        return {
          ok: false,
          raw,
          error: 'Trailing backslash escape at end of command.',
          hint: 'Add the escaped character or remove the trailing `\\`.',
        }
      }
      tokenStarted = true
      tokenQuoted = true
      currentToken += next
      i += 1
      continue
    }

    if (ch === "'" || ch === '"') {
      quote = ch
      tokenStarted = true
      tokenQuoted = true
      continue
    }

    if (ch === ' ' || ch === '\t' || ch === '\r' || ch === '\n') {
      flushToken()
      continue
    }

    if (ch === '|') {
      if (next === '|') {
        return {
          ok: false,
          raw,
          error: 'Logical chaining (`||`) is not supported in this simulated terminal.',
          hint: 'Run one command at a time or use a single pipe (`|`) for safe filtering.',
        }
      }
      flushToken()
      if (currentSegment.length === 0) {
        return {
          ok: false,
          raw,
          error: 'Unexpected pipe `|` with no command before it.',
          hint: 'Example: `cat skills.yaml | grep AWS`',
        }
      }
      segments.push(currentSegment)
      currentSegment = []
      continue
    }

    if (ch === '>' || ch === '<') {
      const op = next === ch ? `${ch}${ch}` : ch
      return {
        ok: false,
        raw,
        error: `I/O redirection (\`${op}\`) is disabled in this simulated terminal.`,
        hint: 'Read-only portfolio files cannot be overwritten. Use `mkdir` or `touch` to experiment safely, or `|` to filter output.',
      }
    }

    if (ch === ';' ) {
      return {
        ok: false,
        raw,
        error: 'Command chaining (`;`) is not supported in this simulated terminal.',
        hint: 'Run commands one at a time so each step stays easy to inspect.',
      }
    }

    if (ch === '&') {
      const op = next === '&' ? '&&' : '&'
      return {
        ok: false,
        raw,
        error:
          op === '&&'
            ? 'Conditional chaining (`&&`) is not supported in this simulated terminal.'
            : 'Background job execution (`&`) is disabled in this simulated terminal.',
        hint: 'Run commands one at a time inside this browser-local sandbox.',
      }
    }

    if (ch === '$' && next === '(') {
      return {
        ok: false,
        raw,
        error: 'Command substitution `$(...)` is disabled in this simulated terminal.',
        hint: 'This terminal does not evaluate subshells or host environment expressions.',
      }
    }

    if (ch === '`') {
      return {
        ok: false,
        raw,
        error: 'Backtick command substitution is disabled in this simulated terminal.',
        hint: 'Pass plain text or quoted strings instead.',
      }
    }

    if (ch === '(' || ch === ')' || ch === '{' || ch === '}') {
      return {
        ok: false,
        raw,
        error: `Subshell or brace syntax (\`${ch}\`) is not supported in this simulated terminal.`,
        hint: 'Use plain allowlisted commands such as `ls`, `cat`, `grep`, or `kubectl`.',
      }
    }

    tokenStarted = true
    currentToken += ch
  }

  if (quote !== null) {
    return {
      ok: false,
      raw,
      error: `Unclosed ${quote === "'" ? 'single' : 'double'} quote in command.`,
      hint: `Add a matching ${quote} to finish the quoted argument.`,
    }
  }

  flushToken()

  if (segments.length > 0 && currentSegment.length === 0) {
    return {
      ok: false,
      raw,
      error: 'Trailing pipe `|` with no command after it.',
      hint: 'Add a downstream filter command such as `grep AWS`, `head`, `tail`, or `wc -l`.',
    }
  }

  if (currentSegment.length > 0) {
    segments.push(currentSegment)
  }

  return { ok: true, segments }
}

const VALUE_LONG_FLAGS = new Set(['replicas', 'output', 'namespace'])
const VALUE_SHORT_FLAGS = new Set(['o', 'n'])

function parseFlagsAndPositionals(command: string, args: string[]): {
  flags: Record<string, string | boolean>
  positionals: string[]
} {
  const flags: Record<string, string | boolean> = {}
  const positionals: string[] = []
  let stopFlags = false

  for (let i = 0; i < args.length; i += 1) {
    const token = args[i]
    if (stopFlags) {
      positionals.push(token)
      continue
    }
    if (token === '--') {
      stopFlags = true
      continue
    }
    if (token.startsWith('--') && token.length > 2) {
      const eqIdx = token.indexOf('=')
      if (eqIdx !== -1) {
        const key = token.slice(2, eqIdx)
        const val = token.slice(eqIdx + 1)
        flags[key] = val
      } else {
        const key = token.slice(2)
        const next = args[i + 1]
        if (VALUE_LONG_FLAGS.has(key) && next !== undefined && !next.startsWith('-')) {
          flags[key] = next
          i += 1
        } else {
          flags[key] = true
        }
      }
      continue
    }
    if (token.startsWith('-') && token.length > 1 && token !== '-') {
      // Negative numbers (e.g. `kubectl scale ... -1` or `echo -5`) should remain positional
      if (/^-\d+$/.test(token)) {
        positionals.push(token)
        continue
      }
      const chars = token.slice(1)
      if (chars.length === 1 && VALUE_SHORT_FLAGS.has(chars)) {
        const next = args[i + 1]
        if (next !== undefined && !next.startsWith('-')) {
          flags[chars] = next
          i += 1
        } else {
          flags[chars] = true
        }
      } else if (
        chars.length > 1 &&
        VALUE_SHORT_FLAGS.has(chars[0]) &&
        (command === 'kubectl' || command === 'head' || command === 'tail')
      ) {
        // e.g. `-oyaml` or `-n5`
        flags[chars[0]] = chars.slice(1)
      } else {
        for (const ch of chars) {
          flags[ch] = true
        }
      }
      continue
    }
    positionals.push(token)
  }

  return { flags, positionals }
}

export function parseCommandLine(input: string): ParseResult {
  const raw = input
  if (raw.length > MAX_COMMAND_LENGTH) {
    return {
      ok: false,
      raw,
      error: `Input exceeds ${MAX_COMMAND_LENGTH} characters.`,
      hint: 'Keep simulated commands short and focused.',
    }
  }

  const trimmed = raw.trim()
  if (trimmed.length === 0) {
    return { ok: true, raw, empty: true, segments: [] }
  }

  const tokenized = tokenizeInput(raw)
  if (!tokenized.ok) {
    return tokenized
  }

  if (tokenized.segments.length === 0) {
    return { ok: true, raw, empty: true, segments: [] }
  }

  if (tokenized.segments.length > 4) {
    return {
      ok: false,
      raw,
      error: 'Too many pipe segments (maximum 4 per command).',
      hint: 'Example: `cat skills.yaml | grep AWS | wc -l`',
    }
  }

  const segments: ParsedSegment[] = tokenized.segments.map((pieceList) => {
    const tokens = pieceList.map((p) => p.value)
    const command = tokens[0] ?? ''
    const args = tokens.slice(1)
    const { flags, positionals } = parseFlagsAndPositionals(command, args)
    return {
      raw: tokens.join(' '),
      command,
      args,
      tokens,
      flags,
      positionals,
    }
  })

  return { ok: true, raw, empty: false, segments }
}

export function getLastTokenForCompletion(input: string): {
  prefix: string
  partial: string
  inQuotes: boolean
  segmentTokens: string[]
  tokenIndex: number
} {
  let quote: "'" | '"' | null = null
  let lastPipeIdx = -1
  for (let i = 0; i < input.length; i += 1) {
    const ch = input[i]
    if (quote === "'") {
      if (ch === "'") quote = null
    } else if (quote === '"') {
      if (ch === '\\') i += 1
      else if (ch === '"') quote = null
    } else {
      if (ch === '\\') i += 1
      else if (ch === "'" || ch === '"') quote = ch
      else if (ch === '|') lastPipeIdx = i
    }
  }

  const segmentStart = lastPipeIdx === -1 ? 0 : lastPipeIdx + 1
  const segmentRaw = input.slice(segmentStart)
  const trailingSpace = /\s$/.test(segmentRaw)

  const tokens: string[] = []
  let token = ''
  let started = false
  let tokenStartOffset = segmentRaw.length
  let q: "'" | '"' | null = null

  for (let i = 0; i < segmentRaw.length; i += 1) {
    const ch = segmentRaw[i]
    if (q === "'") {
      if (ch === "'") q = null
      else token += ch
    } else if (q === '"') {
      if (ch === '\\' && i + 1 < segmentRaw.length) {
        token += segmentRaw[i + 1]
        i += 1
      } else if (ch === '"') q = null
      else token += ch
    } else if (ch === '\\' && i + 1 < segmentRaw.length) {
      if (!started) {
        started = true
        tokenStartOffset = i
      }
      token += segmentRaw[i + 1]
      i += 1
    } else if (ch === "'" || ch === '"') {
      if (!started) {
        started = true
        tokenStartOffset = i
      }
      q = ch
    } else if (/\s/.test(ch)) {
      if (started) {
        tokens.push(token)
        token = ''
        started = false
      }
    } else {
      if (!started) {
        started = true
        tokenStartOffset = i
      }
      token += ch
    }
  }

  if (trailingSpace) {
    if (started) tokens.push(token)
    return {
      prefix: input,
      partial: '',
      inQuotes: false,
      segmentTokens: tokens,
      tokenIndex: tokens.length,
    }
  }

  const partial = started ? token : ''
  const prefix = started ? input.slice(0, segmentStart + tokenStartOffset) : input
  return {
    prefix,
    partial,
    inQuotes: q !== null,
    segmentTokens: started ? [...tokens, partial] : tokens,
    tokenIndex: tokens.length,
  }
}

export function levenshteinDistance(a: string, b: string): number {
  const m = a.length
  const n = b.length
  if (m === 0) return n
  if (n === 0) return m

  const prev = new Array<number>(n + 1)
  const curr = new Array<number>(n + 1)
  for (let j = 0; j <= n; j += 1) prev[j] = j

  for (let i = 1; i <= m; i += 1) {
    curr[0] = i
    for (let j = 1; j <= n; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost)
    }
    for (let j = 0; j <= n; j += 1) prev[j] = curr[j]
  }
  return prev[n]
}

export function suggestClosestCommand(unknown: string, candidates: string[]): string | null {
  const target = unknown.toLowerCase()
  if (target.length === 0) return null
  let best: string | null = null
  let bestDist = Infinity
  for (const candidate of candidates) {
    const dist = levenshteinDistance(target, candidate.toLowerCase())
    if (dist < bestDist) {
      bestDist = dist
      best = candidate
    }
  }
  const maxAllowed = target.length <= 3 ? 1 : target.length <= 6 ? 2 : 3
  return best !== null && bestDist <= maxAllowed ? best : null
}
