/**
 * Typed allowlisted command registry and pipeline executor for the
 * browser-local Linux terminal. Zero eval, zero dynamic code execution,
 * zero host OS access.
 */

import {
  getLastTokenForCompletion,
  parseCommandLine,
  suggestClosestCommand,
  type ParsedSegment,
} from './commandParser.ts'
import type { ClusterBridge } from './kubectlAdapter.ts'
import {
  executeKubectl,
  getKubectlCompletions,
  type TerminalLine,
} from './kubectlCommands.ts'
import {
  VIRTUAL_HOME,
  VIRTUAL_HOST,
  VIRTUAL_USER,
  VirtualFilesystem,
  formatPromptPath,
  resolveVirtualPath,
} from './virtualFilesystem.ts'

export type CommandCategory =
  | 'Portfolio'
  | 'Linux'
  | 'Kubernetes'
  | 'Navigation'
  | 'Preferences'
  | 'Utilities'

export type NavigationTarget =
  | 'home'
  | 'projects'
  | 'eks'
  | 'aws'
  | 'kubernetes'
  | 'lab'
  | 'education'
  | 'contact'
  | 'github'
  | 'pipeline'
  | 'monitoring'
  | 'architecture'
  | 'cost'
  | 'challenges'
  | 'technology'

export type TerminalThemeTarget = 'dark' | 'light' | 'system'
export type TerminalMotionTarget = 'system' | 'full' | 'reduced'

export type TerminalSideEffect =
  | { type: 'clear' }
  | { type: 'reset' }
  | { type: 'navigate'; target: NavigationTarget }
  | { type: 'theme'; value: TerminalThemeTarget }
  | { type: 'motion'; value: TerminalMotionTarget }
  | { type: 'open-external'; url: string; label: string }
  | { type: 'exit' }

export interface ExecutionContext {
  cwd: string
  vfs: VirtualFilesystem
  bridge: ClusterBridge
  history: string[]
  stdinLines?: TerminalLine[]
  isPipedOutput?: boolean
}

export interface CommandResult {
  lines: TerminalLine[]
  exitCode: number
  nextCwd?: string
  vfsChanged?: boolean
  effects: TerminalSideEffect[]
}

export interface CommandDefinition {
  name: string
  category: CommandCategory
  description: string
  usage: string
  examples: string[]
  autocomplete?: (completedArgs: string[], partial: string, ctx: ExecutionContext) => string[]
  execute: (segment: ParsedSegment, ctx: ExecutionContext) => CommandResult
}

export interface TerminalOutputEntry {
  id: string
  kind: 'welcome' | 'command' | 'output' | 'system'
  command?: string
  cwdDisplay?: string
  lines: TerminalLine[]
  exitCode?: number
  timestamp: string
}

export const MAX_TERMINAL_ENTRIES = 500
export const MAX_COMMAND_HISTORY = 100

export function boundTerminalEntries(
  entries: TerminalOutputEntry[],
  max: number = MAX_TERMINAL_ENTRIES,
): TerminalOutputEntry[] {
  if (entries.length <= max) return entries
  return entries.slice(entries.length - max)
}

export function appendCommandHistory(
  history: string[],
  command: string,
  max: number = MAX_COMMAND_HISTORY,
): string[] {
  const trimmed = command.trim()
  if (!trimmed) return history
  const next = history[history.length - 1] === trimmed ? [...history] : [...history, trimmed]
  return next.length > max ? next.slice(next.length - max) : next
}

function linesFromText(text: string, tone: TerminalLine['tone'] = 'plain'): TerminalLine[] {
  if (text.length === 0) return []
  return text.split('\n').map((line) => ({ text: line, tone }))
}

function ok(
  lines: TerminalLine[],
  extra?: Partial<Omit<CommandResult, 'lines' | 'exitCode' | 'effects'>> & {
    effects?: TerminalSideEffect[]
  },
): CommandResult {
  return {
    lines,
    exitCode: 0,
    nextCwd: extra?.nextCwd,
    vfsChanged: extra?.vfsChanged,
    effects: extra?.effects ?? [],
  }
}

function fail(text: string, hint?: string, tone: TerminalLine['tone'] = 'error'): CommandResult {
  const lines: TerminalLine[] = [{ text, tone }]
  if (hint) lines.push({ text: hint, tone: 'muted' })
  return { lines, exitCode: 1, effects: [] }
}

function parsePositiveCount(flags: Record<string, string | boolean>, fallback: number): number | null {
  const raw = flags.n
  if (raw === undefined) return fallback
  if (typeof raw !== 'string' || !/^\d+$/.test(raw)) return null
  const n = Number.parseInt(raw, 10)
  return n >= 0 && n <= 500 ? n : null
}

function readTextSource(
  segment: ParsedSegment,
  ctx: ExecutionContext,
  fileArgIndex = 0,
): { ok: true; lines: TerminalLine[] } | { ok: false; result: CommandResult } {
  const fileArg = segment.positionals[fileArgIndex]
  if (ctx.stdinLines !== undefined && fileArg === undefined) {
    return { ok: true, lines: ctx.stdinLines }
  }
  if (!fileArg) {
    return {
      ok: false,
      result: fail(`${segment.command}: missing file operand`, `Usage: ${segment.command} <file>`),
    }
  }
  const read = ctx.vfs.readFile(ctx.cwd, fileArg)
  if (!read.ok) {
    return { ok: false, result: fail(read.error.replace(/^cat:/, `${segment.command}:`)) }
  }
  return { ok: true, lines: linesFromText(read.value, 'plain') }
}

function formatLongEntry(
  mode: string,
  owner: string,
  group: string,
  size: number,
  modified: string,
  name: string,
  isDir: boolean,
): TerminalLine {
  const suffix = isDir ? '/' : ''
  return {
    text: `${mode}  1 ${owner.padEnd(6)} ${group.padEnd(6)} ${String(size).padStart(5)}  ${modified}  ${name}${suffix}`,
    tone: isDir ? 'dir' : 'file',
  }
}

const OPEN_TARGETS: Record<string, { target: NavigationTarget; label: string }> = {
  home: { target: 'home', label: 'Portfolio home' },
  projects: { target: 'projects', label: 'Selected work (#work)' },
  eks: { target: 'eks', label: 'DevSecOps on EKS case study' },
  aws: { target: 'aws', label: 'Three-tier AWS case study' },
  kubernetes: { target: 'kubernetes', label: 'Kubernetes Playground (/lab/kubernetes)' },
  lab: { target: 'lab', label: 'Engineering Lab overview (/lab)' },
  pipeline: { target: 'pipeline', label: 'CI/CD Pipeline Simulator (/lab/pipeline)' },
  cicd: { target: 'pipeline', label: 'CI/CD Pipeline Simulator (/lab/pipeline)' },
  monitoring: { target: 'monitoring', label: 'Monitoring Dashboard (/lab/monitoring)' },
  metrics: { target: 'monitoring', label: 'Monitoring Dashboard (/lab/monitoring)' },
  architecture: { target: 'architecture', label: 'Architecture Studio (/lab/architecture)' },
  cost: { target: 'cost', label: 'AWS Cost Estimator (/lab/aws-cost)' },
  'aws-cost': { target: 'cost', label: 'AWS Cost Estimator (/lab/aws-cost)' },
  challenges: { target: 'challenges', label: 'Challenge Center (/lab/challenges)' },
  technology: { target: 'technology', label: 'Technology Explorer (/lab/technology)' },
  tech: { target: 'technology', label: 'Technology Explorer (/lab/technology)' },
  education: { target: 'education', label: 'Education & PGCP-ITISS (#education)' },
  contact: { target: 'contact', label: 'Contact section (#contact)' },
  github: { target: 'github', label: 'GitHub (github.com/mayurpatil0708)' },
}

const GITHUB_URL = 'https://github.com/mayurpatil0708'
const LINKEDIN_URL = 'https://linkedin.com/in/mayur-patil-a0bb5125a'

const CATEGORY_ORDER: CommandCategory[] = [
  'Portfolio',
  'Linux',
  'Kubernetes',
  'Navigation',
  'Preferences',
  'Utilities',
]

function buildHelpOutput(registry: Map<string, CommandDefinition>, topic?: string): CommandResult {
  if (topic) {
    const def = registry.get(topic.toLowerCase())
    if (!def) {
      const suggestion = suggestClosestCommand(topic, Array.from(registry.keys()))
      return fail(
        `help: no manual entry for '${topic}'.`,
        suggestion ? `Did you mean '${suggestion}'?` : 'Type `help` to list all allowlisted commands.',
      )
    }
    return ok([
      { text: `${def.name} — ${def.description}`, tone: 'header' },
      { text: `Category:  ${def.category}`, tone: 'muted' },
      { text: `Usage:     ${def.usage}` },
      { text: 'Examples:', tone: 'header' },
      ...def.examples.map((ex) => ({ text: `  ${ex}`, tone: 'accent' as const })),
    ])
  }

  const lines: TerminalLine[] = [
    { text: "Mayur's Engineering Lab — Allowlisted Command Reference", tone: 'header' },
    {
      text: 'Browser-local educational simulation. Arbitrary shell execution is disabled.',
      tone: 'muted',
    },
    { text: '' },
  ]
  for (const cat of CATEGORY_ORDER) {
    const cmds = Array.from(registry.values()).filter((c) => c.category === cat)
    lines.push({ text: `[${cat}]`, tone: 'accent' })
    for (const cmd of cmds) {
      lines.push({ text: `  ${cmd.name.padEnd(16)}${cmd.description}` })
    }
    lines.push({ text: '' })
  }
  lines.push({
    text: 'Tip: run `help <command>` for examples, or pipe text commands with `|` (e.g. `cat skills.yaml | grep AWS`).',
    tone: 'muted',
  })
  return ok(lines)
}

export function createCommandRegistry(): Map<string, CommandDefinition> {
  const registry = new Map<string, CommandDefinition>()

  const register = (def: CommandDefinition) => {
    registry.set(def.name, def)
  }

  // Portfolio commands
  register({
    name: 'help',
    category: 'Portfolio',
    description: 'List allowlisted commands or show details for one command',
    usage: 'help [command]',
    examples: ['help', 'help kubectl', 'help grep'],
    autocomplete: (completed, partial) =>
      completed.length === 0 ? Array.from(registry.keys()).filter((k) => k.startsWith(partial)) : [],
    execute: (seg) => buildHelpOutput(registry, seg.positionals[0]),
  })

  register({
    name: 'man',
    category: 'Linux',
    description: 'Display command documentation (alias of help)',
    usage: 'man <command>',
    examples: ['man ls', 'man kubectl'],
    autocomplete: (completed, partial) =>
      completed.length === 0 ? Array.from(registry.keys()).filter((k) => k.startsWith(partial)) : [],
    execute: (seg) => buildHelpOutput(registry, seg.positionals[0]),
  })

  register({
    name: 'whoami',
    category: 'Portfolio',
    description: 'Print current user and concise engineer identity',
    usage: 'whoami',
    examples: ['whoami'],
    execute: () =>
      ok([
        { text: VIRTUAL_USER, tone: 'success' },
        { text: 'Mayur Patil — Cloud & DevOps Engineer · Pune, India', tone: 'plain' },
        { text: 'Currently pursuing PGCP-ITISS at Sunbeam Pune (C-DAC)', tone: 'muted' },
      ]),
  })

  register({
    name: 'about',
    category: 'Portfolio',
    description: 'Show Mayur Patil profile summary',
    usage: 'about',
    examples: ['about'],
    execute: (_seg, ctx) => {
      const read = ctx.vfs.readFile(VIRTUAL_HOME, 'profile.txt')
      return read.ok ? ok(linesFromText(read.value)) : fail(read.error)
    },
  })

  register({
    name: 'skills',
    category: 'Portfolio',
    description: 'Show verified Cloud, DevOps, Containers, Security & Systems skills',
    usage: 'skills',
    examples: ['skills', 'skills | grep AWS'],
    execute: (_seg, ctx) => {
      const read = ctx.vfs.readFile(VIRTUAL_HOME, 'skills.yaml')
      return read.ok ? ok(linesFromText(read.value)) : fail(read.error)
    },
  })

  register({
    name: 'projects',
    category: 'Portfolio',
    description: 'List the two verified public engineering projects',
    usage: 'projects',
    examples: ['projects'],
    execute: () =>
      ok([
        { text: 'Public Engineering Projects (2)', tone: 'header' },
        { text: '' },
        { text: '1. devsecops-on-eks  —  DevSecOps on EKS (Release pipeline)', tone: 'dir' },
        { text: '   Jenkins CI/CD, SonarQube gate, OWASP/Trivy reports, Docker, Terraform & EKS' },
        { text: '   Inspect: `cat projects/devsecops-on-eks/architecture.txt` or `open eks`', tone: 'muted' },
        { text: '' },
        { text: '2. three-tier-aws    —  Three-tier AWS (Cloud architecture)', tone: 'dir' },
        { text: '   Multi-AZ VPC 192.168.0.0/16, dual ALBs, NGINX, Node.js, isolated RDS MySQL' },
        { text: '   Inspect: `cat projects/three-tier-aws/architecture.txt` or `open aws`', tone: 'muted' },
      ]),
  })

  register({
    name: 'education',
    category: 'Portfolio',
    description: 'Display academic background and extracurricular activities',
    usage: 'education',
    examples: ['education'],
    execute: (_seg, ctx) => {
      const read = ctx.vfs.readFile(VIRTUAL_HOME, 'education.txt')
      return read.ok ? ok(linesFromText(read.value)) : fail(read.error)
    },
  })

  register({
    name: 'certifications',
    category: 'Portfolio',
    description: 'Display global certifications, AWS training, and Udemy course completions',
    usage: 'certifications',
    examples: ['certifications'],
    execute: (_seg, ctx) => {
      const read = ctx.vfs.readFile(VIRTUAL_HOME, 'certifications.txt')
      return read.ok ? ok(linesFromText(read.value)) : fail(read.error)
    },
  })

  register({
    name: 'contact',
    category: 'Portfolio',
    description: 'Show email, GitHub, LinkedIn, and location',
    usage: 'contact',
    examples: ['contact'],
    execute: (_seg, ctx) => {
      const read = ctx.vfs.readFile(VIRTUAL_HOME, 'contact.txt')
      return read.ok ? ok(linesFromText(read.value)) : fail(read.error)
    },
  })

  register({
    name: 'github',
    category: 'Portfolio',
    description: 'Show GitHub profile link',
    usage: 'github',
    examples: ['github'],
    execute: () =>
      ok(
        [
          { text: `GitHub: ${GITHUB_URL}`, tone: 'accent' },
          { text: 'Tip: run `open github` to launch in a new tab.', tone: 'muted' },
        ],
        { effects: [] },
      ),
  })

  register({
    name: 'linkedin',
    category: 'Portfolio',
    description: 'Show LinkedIn profile link',
    usage: 'linkedin',
    examples: ['linkedin'],
    execute: () =>
      ok([
        { text: `LinkedIn: ${LINKEDIN_URL}`, tone: 'accent' },
        { text: 'Copy the URL above or visit from the Contact section (`open contact`).', tone: 'muted' },
      ]),
  })

  register({
    name: 'resume',
    category: 'Portfolio',
    description: 'Report current résumé PDF availability honestly',
    usage: 'resume',
    examples: ['resume'],
    execute: () =>
      ok([
        { text: 'Résumé PDF: not yet published in this build.', tone: 'warning' },
        {
          text: 'A verified current PDF containing only active projects and Sunbeam PGCP-ITISS is pending upload.',
          tone: 'muted',
        },
        {
          text: 'Meanwhile, inspect `profile.txt`, `skills.yaml`, `education.txt`, `certifications.txt`, or `projects`.',
          tone: 'plain',
        },
      ]),
  })

  // Linux commands
  register({
    name: 'pwd',
    category: 'Linux',
    description: 'Print current virtual working directory',
    usage: 'pwd',
    examples: ['pwd'],
    execute: (_seg, ctx) => ok([{ text: ctx.cwd }]),
  })

  register({
    name: 'ls',
    category: 'Linux',
    description: 'List directory contents (supports -l and -a)',
    usage: 'ls [-l] [-a] [path]',
    examples: ['ls', 'ls -la', 'ls projects'],
    autocomplete: (_completed, partial, ctx) => ctx.vfs.getPathCompletions(ctx.cwd, partial, false),
    execute: (seg, ctx) => {
      const showHidden = Boolean(seg.flags.a || seg.flags.all)
      const longFormat = Boolean(seg.flags.l)
      const target = seg.positionals[0]
      const listed = ctx.vfs.listDir(ctx.cwd, target, showHidden)
      if (!listed.ok) return fail(listed.error)

      const entries = listed.value
      if (entries.length === 0) {
        return ok([{ text: '' }])
      }
      if (longFormat) {
        const lines: TerminalLine[] = [{ text: `total ${entries.length}`, tone: 'muted' }]
        for (const e of entries) {
          lines.push(
            formatLongEntry(e.mode, e.owner, e.group, e.size, e.modified, e.name, e.type === 'dir'),
          )
        }
        return ok(lines)
      }
      return ok(
        entries.map((e) => ({
          text: e.type === 'dir' ? `${e.name}/` : e.name,
          tone: e.type === 'dir' ? 'dir' : 'file',
        })),
      )
    },
  })

  register({
    name: 'cd',
    category: 'Linux',
    description: 'Change current virtual working directory',
    usage: 'cd [directory]',
    examples: ['cd projects', 'cd ..', 'cd ~'],
    autocomplete: (_completed, partial, ctx) => ctx.vfs.getPathCompletions(ctx.cwd, partial, true),
    execute: (seg, ctx) => {
      const target = seg.positionals[0] ?? '~'
      const resolved = resolveVirtualPath(ctx.cwd, target)
      if (!ctx.vfs.exists(ctx.cwd, resolved)) {
        return fail(`cd: ${target}: No such file or directory`)
      }
      if (!ctx.vfs.isDirectory(ctx.cwd, resolved)) {
        return fail(`cd: ${target}: Not a directory`)
      }
      return ok([], { nextCwd: resolved })
    },
  })

  register({
    name: 'cat',
    category: 'Linux',
    description: 'Read and print virtual file contents',
    usage: 'cat <file> [file...]',
    examples: ['cat README.txt', 'cat skills.yaml', 'cat projects/devsecops-on-eks/architecture.txt'],
    autocomplete: (_completed, partial, ctx) => ctx.vfs.getPathCompletions(ctx.cwd, partial, false),
    execute: (seg, ctx) => {
      if (seg.positionals.length === 0) {
        if (ctx.stdinLines !== undefined) return ok(ctx.stdinLines)
        return fail('cat: missing file operand', 'Try `cat README.txt` or `cat skills.yaml`.')
      }
      const lines: TerminalLine[] = []
      for (const file of seg.positionals) {
        const res = ctx.vfs.readFile(ctx.cwd, file)
        if (!res.ok) return fail(res.error)
        lines.push(...linesFromText(res.value))
      }
      return ok(lines)
    },
  })

  register({
    name: 'echo',
    category: 'Linux',
    description: 'Print text arguments to terminal output',
    usage: 'echo [text...]',
    examples: ['echo hello world', 'echo "Engineering Lab"'],
    execute: (seg) => ok([{ text: seg.positionals.join(' ') }]),
  })

  register({
    name: 'date',
    category: 'Linux',
    description: 'Print the current browser local date and time',
    usage: 'date',
    examples: ['date'],
    execute: () => ok([{ text: new Date().toString() }]),
  })

  register({
    name: 'uname',
    category: 'Linux',
    description: 'Print simulated system information (supports -a)',
    usage: 'uname [-a|-s|-n|-r|-m]',
    examples: ['uname', 'uname -a'],
    execute: (seg) => {
      if (seg.flags.a) {
        return ok([
          {
            text: `SimLinux ${VIRTUAL_HOST} 6.6.0-mayur-lab #1 SMP browser-local wasm/ts x86_64 GNU/Sim`,
          },
        ])
      }
      if (seg.flags.n) return ok([{ text: VIRTUAL_HOST }])
      if (seg.flags.r) return ok([{ text: '6.6.0-mayur-lab' }])
      if (seg.flags.m) return ok([{ text: 'browser-sandbox' }])
      return ok([{ text: 'SimLinux' }])
    },
  })

  register({
    name: 'hostname',
    category: 'Linux',
    description: 'Print the simulated lab hostname',
    usage: 'hostname',
    examples: ['hostname'],
    execute: () => ok([{ text: VIRTUAL_HOST }]),
  })

  register({
    name: 'tree',
    category: 'Linux',
    description: 'Display virtual directory hierarchy',
    usage: 'tree [directory]',
    examples: ['tree', 'tree projects'],
    autocomplete: (_completed, partial, ctx) => ctx.vfs.getPathCompletions(ctx.cwd, partial, true),
    execute: (seg, ctx) => {
      const target = seg.positionals[0]
      const res = ctx.vfs.renderTree(ctx.cwd, target, 3)
      if (!res.ok) return fail(res.error)
      return ok(
        res.value.map((item) => ({
          text: item.text,
          tone: item.isDir ? 'dir' : 'plain',
        })),
      )
    },
  })

  register({
    name: 'mkdir',
    category: 'Linux',
    description: 'Create a directory inside your /home/mayur/ sandbox',
    usage: 'mkdir [-p] <directory>',
    examples: ['mkdir notes', 'mkdir -p lab-notes/k8s'],
    autocomplete: (_completed, partial, ctx) => ctx.vfs.getPathCompletions(ctx.cwd, partial, true),
    execute: (seg, ctx) => {
      if (seg.positionals.length === 0) {
        return fail('mkdir: missing operand', 'Usage: mkdir [-p] <directory>')
      }
      const recursive = Boolean(seg.flags.p)
      let changed = false
      for (const dir of seg.positionals) {
        const res = ctx.vfs.mkdir(ctx.cwd, dir, recursive)
        if (!res.ok) return fail(res.error)
        changed = true
      }
      return ok(
        [{ text: `Created director${seg.positionals.length === 1 ? 'y' : 'ies'}: ${seg.positionals.join(', ')}`, tone: 'success' }],
        { vfsChanged: changed },
      )
    },
  })

  register({
    name: 'touch',
    category: 'Linux',
    description: 'Create an empty sandbox file (protected files are read-only)',
    usage: 'touch <file>',
    examples: ['touch notes.txt', 'touch notes/checklist.md'],
    autocomplete: (_completed, partial, ctx) => ctx.vfs.getPathCompletions(ctx.cwd, partial, false),
    execute: (seg, ctx) => {
      if (seg.positionals.length === 0) {
        return fail('touch: missing file operand', 'Usage: touch <file>')
      }
      let createdAny = false
      const msgs: TerminalLine[] = []
      for (const file of seg.positionals) {
        const res = ctx.vfs.touch(ctx.cwd, file)
        if (!res.ok) return fail(res.error)
        if (res.value.created) {
          createdAny = true
          msgs.push({ text: `Created file: ${file}`, tone: 'success' })
        } else {
          msgs.push({ text: `Updated sandbox file: ${file}`, tone: 'muted' })
        }
      }
      return ok(msgs, { vfsChanged: createdAny })
    },
  })

  register({
    name: 'head',
    category: 'Linux',
    description: 'Output the first lines of a file or piped stream',
    usage: 'head [-n count] [file]',
    examples: ['head -n 5 profile.txt', 'cat profile.txt | head -n 5'],
    autocomplete: (_completed, partial, ctx) => ctx.vfs.getPathCompletions(ctx.cwd, partial, false),
    execute: (seg, ctx) => {
      const count = parsePositiveCount(seg.flags, 10)
      if (count === null) return fail('head: invalid line count for -n (use 0-500).')
      const source = readTextSource(seg, ctx, 0)
      if (!source.ok) return source.result
      return ok(source.lines.slice(0, count))
    },
  })

  register({
    name: 'tail',
    category: 'Linux',
    description: 'Output the last lines of a file or piped stream',
    usage: 'tail [-n count] [file]',
    examples: ['tail -n 5 skills.yaml', 'cat skills.yaml | tail'],
    autocomplete: (_completed, partial, ctx) => ctx.vfs.getPathCompletions(ctx.cwd, partial, false),
    execute: (seg, ctx) => {
      const count = parsePositiveCount(seg.flags, 10)
      if (count === null) return fail('tail: invalid line count for -n (use 0-500).')
      const source = readTextSource(seg, ctx, 0)
      if (!source.ok) return source.result
      return ok(count === 0 ? [] : source.lines.slice(-count))
    },
  })

  register({
    name: 'wc',
    category: 'Linux',
    description: 'Count lines, words, and characters (supports -l, -w, -c)',
    usage: 'wc [-l|-w|-c] [file]',
    examples: ['wc -l skills.yaml', 'ls projects | wc -l'],
    autocomplete: (_completed, partial, ctx) => ctx.vfs.getPathCompletions(ctx.cwd, partial, false),
    execute: (seg, ctx) => {
      const source = readTextSource(seg, ctx, 0)
      if (!source.ok) return source.result
      const nonEmpty =
        source.lines.length === 1 && source.lines[0].text === '' ? [] : source.lines
      const joined = nonEmpty.map((l) => l.text).join('\n')
      const lineCount = nonEmpty.length
      const wordCount = joined.trim() ? joined.trim().split(/\s+/).length : 0
      const byteCount = joined.length
      const suffix = seg.positionals[0] ? ` ${seg.positionals[0]}` : ''

      if (seg.flags.l && !seg.flags.w && !seg.flags.c) {
        return ok([{ text: `${lineCount}${suffix}` }])
      }
      if (seg.flags.w && !seg.flags.l && !seg.flags.c) {
        return ok([{ text: `${wordCount}${suffix}` }])
      }
      if (seg.flags.c && !seg.flags.l && !seg.flags.w) {
        return ok([{ text: `${byteCount}${suffix}` }])
      }
      return ok([{ text: `${String(lineCount).padStart(4)} ${String(wordCount).padStart(5)} ${String(byteCount).padStart(6)}${suffix}` }])
    },
  })

  register({
    name: 'grep',
    category: 'Linux',
    description: 'Search text lines using literal matching (supports -i, -n, -v, -c)',
    usage: 'grep [-i] [-n] [-v] [-c] <pattern> [file]',
    examples: ['grep AWS skills.yaml', 'cat skills.yaml | grep -i aws'],
    autocomplete: (completed, partial, ctx) =>
      completed.length >= 1 ? ctx.vfs.getPathCompletions(ctx.cwd, partial, false) : [],
    execute: (seg, ctx) => {
      const pattern = seg.positionals[0]
      if (pattern === undefined || pattern.length === 0) {
        return fail('grep: missing search pattern', 'Usage: grep [-i|-n|-v|-c] <pattern> [file]')
      }
      const ignoreCase = Boolean(seg.flags.i)
      const showLineNumbers = Boolean(seg.flags.n)
      const invert = Boolean(seg.flags.v)
      const countOnly = Boolean(seg.flags.c)
      const needle = ignoreCase ? pattern.toLowerCase() : pattern

      const source = readTextSource(seg, ctx, 1)
      if (!source.ok) return source.result

      const matched: TerminalLine[] = []
      source.lines.forEach((line, idx) => {
        const hay = ignoreCase ? line.text.toLowerCase() : line.text
        const isMatch = hay.includes(needle)
        if (invert ? !isMatch : isMatch) {
          matched.push({
            text: showLineNumbers ? `${idx + 1}:${line.text}` : line.text,
            tone: line.tone === 'error' ? 'error' : 'accent',
          })
        }
      })

      if (countOnly) {
        return ok([{ text: String(matched.length) }])
      }
      if (matched.length === 0) {
        return { lines: [], exitCode: 1, effects: [] }
      }
      return ok(matched)
    },
  })

  register({
    name: 'history',
    category: 'Linux',
    description: 'Show commands executed in this session',
    usage: 'history',
    examples: ['history'],
    execute: (_seg, ctx) => {
      if (ctx.history.length === 0) {
        return ok([{ text: 'No commands recorded yet.', tone: 'muted' }])
      }
      return ok(
        ctx.history.map((cmd, idx) => ({
          text: `${String(idx + 1).padStart(3)}  ${cmd}`,
        })),
      )
    },
  })

  register({
    name: 'clear',
    category: 'Linux',
    description: 'Clear terminal display output (Ctrl+L)',
    usage: 'clear',
    examples: ['clear'],
    execute: () => ok([], { effects: [{ type: 'clear' }] }),
  })

  // Kubernetes
  register({
    name: 'kubectl',
    category: 'Kubernetes',
    description: 'Inspect and control the shared simulated Kubernetes cluster',
    usage: 'kubectl <get|describe|scale|rollout|delete> ...',
    examples: [
      'kubectl get pods',
      'kubectl get nodes',
      'kubectl logs <pod> --tail=10',
      'kubectl top pods',
      'kubectl top nodes',
      'kubectl get deployment web-app -o yaml',
      'kubectl scale deployment web-app --replicas=6',
      'kubectl rollout status deployment/web-app',
    ],
    autocomplete: (completed, partial, ctx) =>
      getKubectlCompletions(completed, partial, ctx.bridge),
    execute: (seg, ctx) => {
      const res = executeKubectl(seg, ctx.bridge)
      return { lines: res.lines, exitCode: res.exitCode, effects: [] }
    },
  })

  // Navigation
  register({
    name: 'open',
    category: 'Navigation',
    description: 'Navigate to portfolio sections, case studies, or Engineering Lab tools',
    usage:
      'open <projects|eks|aws|kubernetes|lab|pipeline|monitoring|architecture|cost|challenges|technology|education|contact|github>',
    examples: [
      'open projects',
      'open eks',
      'open kubernetes',
      'open pipeline',
      'open monitoring',
      'open cost',
    ],
    autocomplete: (completed, partial) =>
      completed.length === 0
        ? Object.keys(OPEN_TARGETS).filter((t) => t.startsWith(partial))
        : [],
    execute: (seg) => {
      const key = seg.positionals[0]?.toLowerCase()
      if (!key || !OPEN_TARGETS[key]) {
        return fail(
          `open: unknown destination '${key ?? ''}'.`,
          `Available: ${Object.keys(OPEN_TARGETS).join(', ')}`,
        )
      }
      const dest = OPEN_TARGETS[key]
      return ok([{ text: `Opening ${dest.label}...`, tone: 'success' }], {
        effects: [{ type: 'navigate', target: dest.target }],
      })
    },
  })

  // Preferences
  register({
    name: 'theme',
    category: 'Preferences',
    description: 'Switch portfolio color theme (dark, light, system)',
    usage: 'theme <dark|light|system>',
    examples: ['theme dark', 'theme light', 'theme system'],
    autocomplete: (completed, partial) =>
      completed.length === 0
        ? ['dark', 'light', 'system'].filter((t) => t.startsWith(partial))
        : [],
    execute: (seg) => {
      const val = seg.positionals[0]?.toLowerCase()
      if (val !== 'dark' && val !== 'light' && val !== 'system') {
        return fail('theme: specify dark, light, or system.', 'Example: `theme dark`')
      }
      return ok([{ text: `Theme preference set to '${val}'.`, tone: 'success' }], {
        effects: [{ type: 'theme', value: val }],
      })
    },
  })

  register({
    name: 'motion',
    category: 'Preferences',
    description: 'Set portfolio animation preference (reduced, full, system)',
    usage: 'motion <reduced|full|system>',
    examples: ['motion reduced', 'motion full'],
    autocomplete: (completed, partial) =>
      completed.length === 0
        ? ['reduced', 'full', 'system'].filter((m) => m.startsWith(partial))
        : [],
    execute: (seg) => {
      const val = seg.positionals[0]?.toLowerCase()
      if (val !== 'reduced' && val !== 'full' && val !== 'system') {
        return fail('motion: specify reduced, full, or system.', 'Example: `motion reduced`')
      }
      return ok([{ text: `Motion preference set to '${val}'.`, tone: 'success' }], {
        effects: [{ type: 'motion', value: val }],
      })
    },
  })

  // Utilities
  register({
    name: 'reset',
    category: 'Utilities',
    description: 'Reset the virtual filesystem sandbox and working directory',
    usage: 'reset',
    examples: ['reset'],
    execute: (_seg, ctx) => {
      ctx.vfs.reset()
      return ok(
        [
          {
            text: 'Sandbox filesystem reset to default verified portfolio files.',
            tone: 'success',
          },
          { text: `Working directory restored to ${VIRTUAL_HOME}.`, tone: 'muted' },
        ],
        {
          nextCwd: VIRTUAL_HOME,
          vfsChanged: true,
          effects: [{ type: 'reset' }],
        },
      )
    },
  })

  register({
    name: 'exit',
    category: 'Utilities',
    description: 'Return to the Engineering Lab overview',
    usage: 'exit',
    examples: ['exit'],
    execute: () =>
      ok([{ text: 'Returning to Engineering Lab overview...', tone: 'muted' }], {
        effects: [{ type: 'exit' }],
      }),
  })

  return registry
}

export interface ExecutionSummary {
  lines: TerminalLine[]
  exitCode: number
  nextCwd: string
  vfsChanged: boolean
  effects: TerminalSideEffect[]
  segments: ParsedSegment[]
  commandName: string
  empty: boolean
}

export function executeCommandLine(
  input: string,
  registry: Map<string, CommandDefinition>,
  ctx: ExecutionContext,
): ExecutionSummary {
  const parsed = parseCommandLine(input)
  if (!parsed.ok) {
    const lines: TerminalLine[] = [{ text: `syntax error: ${parsed.error}`, tone: 'error' }]
    if (parsed.hint) lines.push({ text: parsed.hint, tone: 'muted' })
    return {
      lines,
      exitCode: 2,
      nextCwd: ctx.cwd,
      vfsChanged: false,
      effects: [],
      segments: [],
      commandName: '',
      empty: false,
    }
  }

  if (parsed.empty) {
    return {
      lines: [],
      exitCode: 0,
      nextCwd: ctx.cwd,
      vfsChanged: false,
      effects: [],
      segments: [],
      commandName: '',
      empty: true,
    }
  }

  const commandNames = Array.from(registry.keys())
  let currentCwd = ctx.cwd
  let vfsChanged = false
  let effects: TerminalSideEffect[] = []
  let pipeLines: TerminalLine[] | undefined = undefined
  let lastExitCode = 0

  for (let i = 0; i < parsed.segments.length; i += 1) {
    const seg = parsed.segments[i]
    const def = registry.get(seg.command)
    if (!def) {
      const suggestion = suggestClosestCommand(seg.command, commandNames)
      const lines: TerminalLine[] = [
        { text: `command not found: ${seg.command}`, tone: 'error' },
      ]
      if (suggestion) {
        lines.push({ text: `Did you mean '${suggestion}'?`, tone: 'warning' })
      } else {
        lines.push({ text: "Type 'help' to list available commands.", tone: 'muted' })
      }
      return {
        lines,
        exitCode: 127,
        nextCwd: currentCwd,
        vfsChanged,
        effects,
        segments: parsed.segments,
        commandName: seg.command,
        empty: false,
      }
    }

    const res = def.execute(seg, {
      ...ctx,
      cwd: currentCwd,
      stdinLines: pipeLines,
      isPipedOutput: i < parsed.segments.length - 1,
    })

    if (res.nextCwd) currentCwd = res.nextCwd
    if (res.vfsChanged) vfsChanged = true
    if (res.effects.length > 0) effects = [...effects, ...res.effects]
    pipeLines = res.lines
    lastExitCode = res.exitCode

    // Short-circuit pipeline if a non-final stage errored
    if (res.exitCode !== 0 && i < parsed.segments.length - 1) {
      return {
        lines: res.lines,
        exitCode: res.exitCode,
        nextCwd: currentCwd,
        vfsChanged,
        effects,
        segments: parsed.segments,
        commandName: parsed.segments[0].command,
        empty: false,
      }
    }
  }

  return {
    lines: pipeLines ?? [],
    exitCode: lastExitCode,
    nextCwd: currentCwd,
    vfsChanged,
    effects,
    segments: parsed.segments,
    commandName: parsed.segments[0].command,
    empty: false,
  }
}

export interface AutocompleteResult {
  matches: string[]
  commonPrefix: string | null
  replacePrefix: string
  partial: string
}

function longestCommonPrefix(items: string[]): string {
  if (items.length === 0) return ''
  let prefix = items[0]
  for (let i = 1; i < items.length; i += 1) {
    let j = 0
    while (j < prefix.length && j < items[i].length && prefix[j] === items[i][j]) {
      j += 1
    }
    prefix = prefix.slice(0, j)
    if (!prefix) break
  }
  return prefix
}

export function getAutocompleteSuggestions(
  input: string,
  registry: Map<string, CommandDefinition>,
  ctx: ExecutionContext,
): AutocompleteResult {
  const info = getLastTokenForCompletion(input)
  const { prefix, partial, segmentTokens, tokenIndex } = info

  if (tokenIndex === 0) {
    const matches = Array.from(registry.keys())
      .filter((cmd) => cmd.startsWith(partial))
      .sort((a, b) => a.localeCompare(b))
    return {
      matches,
      commonPrefix: matches.length > 0 ? longestCommonPrefix(matches) : null,
      replacePrefix: prefix,
      partial,
    }
  }

  const commandName = segmentTokens[0]
  const def = registry.get(commandName)
  if (!def || !def.autocomplete) {
    return { matches: [], commonPrefix: null, replacePrefix: prefix, partial }
  }

  const completedArgs = segmentTokens.slice(1, tokenIndex)
  const matches = def.autocomplete(completedArgs, partial, ctx)
  return {
    matches,
    commonPrefix: matches.length > 0 ? longestCommonPrefix(matches) : null,
    replacePrefix: prefix,
    partial,
  }
}

export function formatPromptString(cwd: string): string {
  return `${VIRTUAL_USER}@${VIRTUAL_HOST}:${formatPromptPath(cwd)}$`
}

export function getWelcomeLines(): TerminalLine[] {
  return [
    { text: ' __  __ ____  ', tone: 'accent' },
    { text: '|  \\/  |  _ \\ ', tone: 'accent' },
    { text: '| |\\/| | |_) |', tone: 'accent' },
    { text: '| |  | |  __/ ', tone: 'accent' },
    { text: '|_|  |_|_|    ', tone: 'accent' },
    { text: '' },
    {
      text: "Welcome to Mayur's Engineering Lab. Type help to explore available commands.",
      tone: 'header',
    },
    {
      text: 'Browser-local simulated shell · Allowlisted commands only · Zero host OS access.',
      tone: 'muted',
    },
    { text: '' },
    {
      text: 'Quick start:  whoami  ·  ls -la  ·  cat skills.yaml  ·  kubectl get pods',
      tone: 'info',
    },
  ]
}
