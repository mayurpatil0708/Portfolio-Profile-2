import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  Activity,
  ArrowUpRight,
  Boxes,
  Compass,
  Copy,
  DollarSign,
  Download,
  FileText,
  FolderGit2,
  GitBranch,
  Github,
  Layers,
  Linkedin,
  Monitor,
  Moon,
  Network,
  Search,
  ShieldAlert,
  Sun,
  Terminal,
  Trophy,
  X,
} from 'lucide-react'
import { TECH_SKILLS } from '../data/profile'
import { LAB_TOOL_REGISTRY, type LabToolIconKey } from '../features/lab/shared/labRegistry'
import type { CommandPaletteProps } from '../types/portfolio'

const RECENT_STORAGE_KEY = 'portfolio-recent-commands'
const MAX_RECENT = 4

type ActionGroup =
  | 'Current Tool'
  | 'Engineering Lab'
  | 'Guided Journeys'
  | 'Sections'
  | 'Case Studies & Tools'
  | 'Technical Skills'
  | 'Theme'
  | 'Quick Links'

interface PaletteCommand {
  id: string
  title: string
  subtitle: string
  group: ActionGroup
  keywords: string[]
  icon: typeof Search
  shortcutHint?: string
  destructive?: boolean
  confirmMessage?: string
  searchOnly?: boolean
  managesFocus?: boolean
  run: () => void
}

function getToolLucideIcon(key: LabToolIconKey): typeof Search {
  switch (key) {
    case 'git-branch':
      return GitBranch
    case 'boxes':
      return Boxes
    case 'terminal':
      return Terminal
    case 'activity':
      return Activity
    case 'layers':
      return Layers
    case 'dollar-sign':
      return DollarSign
    case 'trophy':
      return Trophy
    case 'network':
      return Network
  }
}

function readRecentIds(): string[] {
  if (typeof window === 'undefined') return []
  try {
    const raw = window.localStorage.getItem(RECENT_STORAGE_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed.filter((id): id is string => typeof id === 'string').slice(0, MAX_RECENT)
  } catch {
    return []
  }
}

function writeRecentId(id: string): string[] {
  const prev = readRecentIds().filter((item) => item !== id)
  const next = [id, ...prev].slice(0, MAX_RECENT)
  try {
    window.localStorage.setItem(RECENT_STORAGE_KEY, JSON.stringify(next))
  } catch {
    // Ignore storage restriction
  }
  return next
}

/**
 * Simple subsequence + substring fuzzy scorer.
 * Returns null if query characters do not match.
 */
function fuzzyScore(text: string, query: string): number | null {
  const hay = text.toLowerCase()
  const needle = query.trim().toLowerCase()
  if (!needle) return 0

  const exactIndex = hay.indexOf(needle)
  if (exactIndex !== -1) {
    return 100 - exactIndex * 0.5
  }

  // Word-start or subsequence fuzzy match
  let qi = 0
  let score = 0
  let lastMatch = -2

  for (let hi = 0; hi < hay.length && qi < needle.length; hi++) {
    if (hay[hi] === needle[qi]) {
      score += hi === lastMatch + 1 ? 6 : 2
      if (hi === 0 || hay[hi - 1] === ' ' || hay[hi - 1] === '-' || hay[hi - 1] === ':') {
        score += 4
      }
      lastMatch = hi
      qi++
    }
  }

  return qi === needle.length ? score : null
}

async function copyText(value: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(value)
      return true
    }
    throw new Error('Clipboard API unavailable')
  } catch {
    try {
      const ta = document.createElement('textarea')
      ta.value = value
      ta.setAttribute('readonly', '')
      ta.style.position = 'fixed'
      ta.style.left = '-9999px'
      document.body.appendChild(ta)
      ta.select()
      const ok = document.execCommand('copy')
      document.body.removeChild(ta)
      return ok
    } catch {
      return false
    }
  }
}

export function CommandPalette({
  isOpen,
  onOpenChange,
  onNavigateHome,
  onOpenCaseStudy,
  onOpenAwsSheet,
  onOpenLab,
  activeLabView,
  themePreference,
  onSetTheme,
  email,
  githubUrl,
  linkedinUrl,
}: CommandPaletteProps) {
  const [query, setQuery] = useState('')
  const [activeIndex, setActiveIndex] = useState(0)
  const [recentIds, setRecentIds] = useState<string[]>(() => readRecentIds())
  const [statusMessage, setStatusMessage] = useState('')
  const [confirmingCmd, setConfirmingCmd] = useState<PaletteCommand | null>(null)

  const inputRef = useRef<HTMLInputElement>(null)
  const listRef = useRef<HTMLDivElement>(null)
  const dialogRef = useRef<HTMLDivElement>(null)
  const restoreFocusRef = useRef<HTMLElement | null>(null)

  const closePaletteOnly = useCallback(() => {
    restoreFocusRef.current = null
    onOpenChange(false)
  }, [onOpenChange])

  const closeAndRestoreFocus = useCallback(() => {
    onOpenChange(false)
    const saved = restoreFocusRef.current
    restoreFocusRef.current = null
    window.requestAnimationFrame(() => {
      const findVisibleTrigger = () =>
        Array.from(
          document.querySelectorAll<HTMLElement>('[data-command-palette-trigger="true"]'),
        ).find((el) => el.getClientRects().length > 0) ?? null

      const target =
        saved &&
        saved !== document.body &&
        saved.isConnected &&
        saved.getClientRects().length > 0
          ? saved
          : findVisibleTrigger()
      target?.focus({ preventScroll: true })
    })
  }, [onOpenChange])

  // Global Ctrl+K / Cmd+K shortcut, plus window-level Escape & Tab trap while open
  useEffect(() => {
    const onGlobalKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        if (isOpen) {
          closeAndRestoreFocus()
        } else {
          restoreFocusRef.current =
            document.activeElement instanceof HTMLElement ? document.activeElement : null
          onOpenChange(true)
        }
        return
      }

      if (!isOpen) return

      if (e.key === 'Escape') {
        e.preventDefault()
        closeAndRestoreFocus()
        return
      }

      if (e.key === 'Tab') {
        const container = dialogRef.current
        if (!container) return
        const focusables = Array.from(
          container.querySelectorAll<HTMLElement>(
            'a[href], button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])',
          ),
        ).filter((el) => el.getClientRects().length > 0)

        if (focusables.length === 0) {
          e.preventDefault()
          return
        }

        const first = focusables[0]
        const last = focusables[focusables.length - 1]
        if (e.shiftKey) {
          if (document.activeElement === first || !container.contains(document.activeElement)) {
            e.preventDefault()
            last.focus()
          }
        } else if (document.activeElement === last || !container.contains(document.activeElement)) {
          e.preventDefault()
          first.focus()
        }
      }
    }
    window.addEventListener('keydown', onGlobalKeyDown)
    return () => window.removeEventListener('keydown', onGlobalKeyDown)
  }, [isOpen, onOpenChange, closeAndRestoreFocus])

  // Capture focus if opened programmatically via button, reset query/status, and focus input
  useEffect(() => {
    if (!isOpen) return
    if (!restoreFocusRef.current && document.activeElement instanceof HTMLElement) {
      restoreFocusRef.current = document.activeElement
    }
    setQuery('')
    setActiveIndex(0)
    setStatusMessage('')
    setConfirmingCmd(null)
    setRecentIds(readRecentIds())

    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    const frameId = window.requestAnimationFrame(() => {
      inputRef.current?.focus()
    })

    return () => {
      window.cancelAnimationFrame(frameId)
      document.body.style.overflow = previousOverflow
    }
  }, [isOpen])

  const triggerDownloadPdf = useCallback(() => {
    const link = document.createElement('a')
    link.href = '/Mayur-Patil-Three-Tier-AWS-Architecture.pdf'
    link.download = 'Mayur-Patil-Three-Tier-AWS-Architecture.pdf'
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
  }, [])

  const commands: PaletteCommand[] = useMemo(
    () => [
      // 0. Current Tool contextual actions (when inside Engineering Lab)
      ...(onOpenLab && activeLabView && activeLabView !== 'home'
        ? ([
            ...(activeLabView === 'kubernetes'
              ? ([
                  {
                    id: 'ctx-k8s-tour',
                    title: 'Start Kubernetes guided tour',
                    subtitle: 'Walk through scheduling, readiness, rolling updates & self-healing',
                    group: 'Current Tool',
                    keywords: ['tour', 'guided', 'k8s', 'walkthrough'],
                    icon: Compass,
                    run: () => onOpenLab('kubernetes', 'start-k8s-tour'),
                  },
                  {
                    id: 'ctx-k8s-recovery',
                    title: 'Simulate pod recovery',
                    subtitle: 'Delete a managed pod and watch ReplicaSet self-healing',
                    group: 'Current Tool',
                    keywords: ['pod', 'delete', 'recovery', 'self-healing', 'k8s'],
                    icon: ShieldAlert,
                    run: () => onOpenLab('kubernetes', 'simulate-pod-recovery'),
                  },
                  {
                    id: 'ctx-k8s-rollout',
                    title: 'Simulate rolling update',
                    subtitle: 'Roll web-app forward with maxSurge / maxUnavailable controls',
                    group: 'Current Tool',
                    keywords: ['rolling', 'update', 'rollout', 'v2', 'deploy'],
                    icon: Layers,
                    run: () => onOpenLab('kubernetes', 'simulate-rolling-update'),
                  },
                  {
                    id: 'ctx-k8s-reset',
                    title: 'Reset Kubernetes simulation',
                    subtitle: 'Restore mayur-lab back to 3 ready v1 replicas',
                    group: 'Current Tool',
                    keywords: ['reset', 'cluster', 'kubernetes', 'restore'],
                    icon: ShieldAlert,
                    destructive: true,
                    confirmMessage:
                      'Reset mayur-lab cluster back to 3 ready v1 replicas? This clears current pods and cluster events.',
                    run: () => onOpenLab('kubernetes', 'reset-k8s'),
                  },
                ] satisfies PaletteCommand[])
              : []),
            ...(activeLabView === 'pipeline'
              ? ([
                  {
                    id: 'ctx-pipeline-run',
                    title: 'Run CI/CD Pipeline',
                    subtitle: 'Execute the current 10-stage simulated delivery scenario',
                    group: 'Current Tool',
                    keywords: ['run', 'pipeline', 'start', 'cicd', 'build'],
                    icon: GitBranch,
                    run: () => onOpenLab('pipeline', 'run-pipeline'),
                  },
                ] satisfies PaletteCommand[])
              : []),
            ...(activeLabView === 'terminal'
              ? ([
                  {
                    id: 'ctx-linux-help',
                    title: 'Explore Linux commands',
                    subtitle: 'Open terminal command reference & guided exercises',
                    group: 'Current Tool',
                    keywords: ['commands', 'linux', 'help', 'reference', 'man'],
                    icon: Terminal,
                    run: () => onOpenLab('terminal', 'explore-linux-commands'),
                  },
                ] satisfies PaletteCommand[])
              : []),
            {
              id: 'ctx-return-lab',
              title: 'Back to Engineering Lab overview',
              subtitle: 'Open the Lab hub without clearing your active tool (/lab)',
              group: 'Current Tool',
              keywords: ['lab', 'overview', 'hub', 'back'],
              icon: Compass,
              run: () => onOpenLab('home'),
            },
          ] satisfies PaletteCommand[])
        : []),

      // 1. Engineering Lab (driven directly from centralized LAB_TOOL_REGISTRY)
      ...(onOpenLab
        ? ([
            {
              id: 'lab-home',
              title: 'Open Engineering Lab',
              subtitle: 'Unified hub for all 8 interactive simulations & tools (/lab)',
              group: 'Engineering Lab',
              keywords: ['lab', 'engineering', 'playground', 'sandbox', 'simulation', 'hub'],
              icon: Compass,
              shortcutHint: activeLabView === 'home' ? 'Active' : undefined,
              run: () => onOpenLab('home'),
            },
            ...LAB_TOOL_REGISTRY.map(
              (tool): PaletteCommand => ({
                id: `lab-tool-${tool.id}`,
                title: tool.name,
                subtitle: `${tool.description.slice(0, 88)} (${tool.route})`,
                group: 'Engineering Lab',
                keywords: [...tool.keywords, tool.shortName.toLowerCase(), tool.category, 'lab'],
                icon: getToolLucideIcon(tool.iconKey),
                shortcutHint: activeLabView === tool.id ? 'Active' : undefined,
                run: () => onOpenLab(tool.id),
              }),
            ),
            {
              id: 'lab-k8s-reset',
              title: 'Reset Kubernetes simulation',
              subtitle: 'Restore mayur-lab back to 3 ready v1 replicas',
              group: 'Engineering Lab',
              keywords: ['reset', 'cluster', 'kubernetes', 'restore', 'k8s'],
              icon: ShieldAlert,
              destructive: true,
              searchOnly: true,
              confirmMessage:
                'Reset mayur-lab cluster back to 3 ready v1 replicas? This clears current pods and cluster events.',
              run: () => onOpenLab('kubernetes', 'reset-k8s'),
            },
            {
              id: 'lab-return-portfolio',
              title: 'Return to portfolio',
              subtitle: 'Go back to Mayur Patil portfolio homepage (/)',
              group: 'Engineering Lab',
              keywords: ['return', 'portfolio', 'home', 'exit', 'back'],
              icon: Compass,
              run: () => onNavigateHome('#top'),
            },
          ] satisfies PaletteCommand[])
        : []),

      // 2. Guided Journeys
      ...(onOpenLab
        ? ([
            {
              id: 'journey-commit-to-recovery',
              title: 'Start Journey: From Commit to Recovery',
              subtitle: '9-scene walkthrough across Pipeline, Kubernetes, Monitoring & Terminal',
              group: 'Guided Journeys',
              keywords: ['journey', 'guided', 'commit', 'recovery', 'walkthrough', 'tour', 'deployment'],
              icon: Compass,
              run: () => onOpenLab('pipeline', 'start-journey'),
            },
            {
              id: 'lab-k8s-tour',
              title: 'Start Kubernetes guided tour',
              subtitle: 'Walk through scheduling, readiness, rolling updates & self-healing',
              group: 'Guided Journeys',
              keywords: ['kubernetes', 'tour', 'guided', 'k8s', 'walkthrough'],
              icon: Boxes,
              run: () => onOpenLab('kubernetes', 'start-k8s-tour'),
            },
          ] satisfies PaletteCommand[])
        : []),

      // 3. Verified Technical Skills (search-only so default list stays crisp)
      ...TECH_SKILLS.map(
        (skill): PaletteCommand => ({
          id: `skill-${skill.id}`,
          title: `Skill: ${skill.label}`,
          subtitle: `${skill.sourceLabel} · ${skill.targetProjectSlug ? `Case study evidence` : 'Explore in Technology Explorer'}`,
          group: 'Technical Skills',
          keywords: [skill.label.toLowerCase(), skill.categoryId, skill.sourceLabel.toLowerCase(), 'skill', 'tech'],
          icon: Network,
          searchOnly: true,
          run: () => {
            if (skill.targetProjectSlug) {
              onOpenCaseStudy(skill.targetProjectSlug, { node: skill.targetNode })
            } else if (onOpenLab) {
              onOpenLab('technology')
            } else {
              onNavigateHome('#constellation')
            }
          },
        }),
      ),

      // 1. Sections
      {
        id: 'sec-top',
        title: 'Introduction',
        subtitle: 'Hero cover & 4-station delivery signal (#top)',
        group: 'Sections',
        keywords: ['hero', 'home', 'top', 'mayur', 'intro', 'signal'],
        icon: Compass,
        run: () => onNavigateHome('#top'),
      },
      {
        id: 'sec-work',
        title: 'Selected Systems / Projects',
        subtitle: 'DevSecOps on EKS & Three-tier AWS (#work)',
        group: 'Sections',
        keywords: ['projects', 'work', 'systems', 'eks', 'aws'],
        icon: Layers,
        run: () => onNavigateHome('#work'),
      },
      {
        id: 'sec-cloud',
        title: 'Cloud Architecture',
        subtitle: 'Three-tier AWS VPC cutaway & 3D spatial preview (#cloud-architecture)',
        group: 'Sections',
        keywords: ['vpc', 'cloud', 'architecture', 'aws', 'subnets'],
        icon: Layers,
        run: () => onNavigateHome('#cloud-architecture'),
      },
      {
        id: 'sec-constellation',
        title: 'Technology Constellation',
        subtitle: 'Interactive verified-skills topology & telemetry bridge (#constellation)',
        group: 'Sections',
        keywords: ['skills', 'tech', 'constellation', 'stack', 'tools', 'monitoring'],
        icon: Terminal,
        run: () => onNavigateHome('#constellation'),
      },
      {
        id: 'sec-about',
        title: 'About & Timeline',
        subtitle: 'Engineering background & scroll-linked timeline (#about)',
        group: 'Sections',
        keywords: ['about', 'timeline', 'background', 'experience', 'right shift'],
        icon: Compass,
        run: () => onNavigateHome('#about'),
      },
      {
        id: 'sec-education',
        title: 'Education',
        subtitle: 'PGCP-ITISS at Sunbeam Pune (2026–Present) & B.E. IT (#education)',
        group: 'Sections',
        keywords: ['education', 'pgcp', 'itiss', 'sunbeam', 'cdac', 'sinhgad', 'degree'],
        icon: Compass,
        run: () => onNavigateHome('#education'),
      },
      {
        id: 'sec-credentials',
        title: 'Certifications & Training',
        subtitle: '2 Oracle global certifications & AWS training (#credentials)',
        group: 'Sections',
        keywords: ['certifications', 'credentials', 'oracle', 'oci', 'aws', 'training'],
        icon: ShieldAlert,
        run: () => onNavigateHome('#credentials'),
      },
      {
        id: 'sec-other-certificates',
        title: 'Other Certificates (10)',
        subtitle: 'Udemy course completions — Kubernetes, Helm, Ansible, Terraform, Docker & Git',
        group: 'Sections',
        keywords: ['udemy', 'other certificates', 'helm', 'ansible', 'terraform', 'docker', 'git', 'courses'],
        icon: ShieldAlert,
        managesFocus: true,
        run: () => onNavigateHome('#other-certificates'),
      },
      {
        id: 'sec-contact',
        title: 'Contact',
        subtitle: 'Email, clipboard copy, GitHub & LinkedIn (#contact)',
        group: 'Sections',
        keywords: ['contact', 'email', 'hire', 'footer', 'reach'],
        icon: Compass,
        run: () => onNavigateHome('#contact'),
      },

      // 2. Case Studies & Tools
      {
        id: 'cs-eks',
        title: 'Open DevSecOps on EKS',
        subtitle: 'Jenkins, SonarQube gate, Trivy, Terraform & Kubernetes rollout',
        group: 'Case Studies & Tools',
        keywords: ['eks', 'devsecops', 'jenkins', 'sonarqube', 'trivy', 'docker', 'case study'],
        icon: FolderGit2,
        run: () => onOpenCaseStudy('devsecops-on-eks', { node: 'source' }),
      },
      {
        id: 'cs-eks-tour',
        title: 'Start Guided Tour: DevSecOps on EKS',
        subtitle: '7-step interactive walkthrough of pipeline & Terraform isolation',
        group: 'Case Studies & Tools',
        keywords: ['tour', 'guided', 'walkthrough', 'eks', 'devsecops'],
        icon: Compass,
        run: () => onOpenCaseStudy('devsecops-on-eks', { tourStep: 1 }),
      },
      {
        id: 'cs-aws',
        title: 'Open Three-tier AWS',
        subtitle: 'Multi-AZ 192.168.0.0/16 VPC, dual ALBs, NGINX, Node.js & RDS',
        group: 'Case Studies & Tools',
        keywords: ['aws', 'three-tier', 'vpc', 'alb', 'rds', 'case study'],
        icon: FolderGit2,
        run: () => onOpenCaseStudy('three-tier-aws', { node: 'ingress' }),
      },
      {
        id: 'cs-aws-tour',
        title: 'Start Guided Tour: Three-tier AWS',
        subtitle: '7-step interactive walkthrough from public ALB to isolated RDS',
        group: 'Case Studies & Tools',
        keywords: ['tour', 'guided', 'walkthrough', 'aws', 'three-tier'],
        icon: Compass,
        run: () => onOpenCaseStudy('three-tier-aws', { tourStep: 1 }),
      },
      {
        id: 'cs-aws-sim',
        title: 'Try Three-tier AWS Failure Simulation',
        subtitle: 'Deterministic browser-local unhealthy target routing simulation',
        group: 'Case Studies & Tools',
        keywords: ['simulate', 'failure', 'alb', 'unhealthy', 'aws', 'resilience'],
        icon: ShieldAlert,
        run: () =>
          onOpenCaseStudy('three-tier-aws', { mode: 'simulate', node: 'external-alb' }),
      },
      {
        id: 'cs-aws-3d',
        title: 'Open Three-tier AWS 3D Spatial Model',
        subtitle: 'Interactive layered Ingress / Compute / Storage inspection',
        group: 'Case Studies & Tools',
        keywords: ['3d', 'spatial', 'model', 'three.js', 'layers', 'aws'],
        icon: Layers,
        run: () =>
          onOpenCaseStudy('three-tier-aws', { mode: 'infra', node: 'external-alb', hash: '#spatial-model' }),
      },
      {
        id: 'cs-aws-sheet',
        title: 'View Printable AWS Architecture Sheet',
        subtitle: '1-page A4 landscape architecture print view',
        group: 'Case Studies & Tools',
        keywords: ['sheet', 'print', 'printable', 'a4', 'aws'],
        icon: FileText,
        run: () => onOpenAwsSheet(),
      },
      {
        id: 'cs-aws-pdf',
        title: 'Download AWS Architecture PDF',
        subtitle: 'Mayur-Patil-Three-Tier-AWS-Architecture.pdf (1-page A4)',
        group: 'Case Studies & Tools',
        keywords: ['pdf', 'download', 'architecture', 'aws', 'sheet'],
        icon: Download,
        run: () => triggerDownloadPdf(),
      },

      // 3. Theme
      {
        id: 'theme-dark',
        title: 'Theme: Dark',
        subtitle: themePreference === 'dark' ? 'Currently selected · Deep charcoal canvas' : 'Switch to Deep Charcoal dark canvas',
        group: 'Theme',
        keywords: ['dark', 'theme', 'mode', 'night', 'color'],
        icon: Moon,
        shortcutHint: themePreference === 'dark' ? 'Active' : undefined,
        run: () => onSetTheme('dark'),
      },
      {
        id: 'theme-light',
        title: 'Theme: Light',
        subtitle: themePreference === 'light' ? 'Currently selected · Warm editorial paper' : 'Switch to Warm Editorial Paper light canvas',
        group: 'Theme',
        keywords: ['light', 'theme', 'mode', 'paper', 'day', 'color'],
        icon: Sun,
        shortcutHint: themePreference === 'light' ? 'Active' : undefined,
        run: () => onSetTheme('light'),
      },
      {
        id: 'theme-system',
        title: 'Theme: System',
        subtitle: themePreference === 'system' ? 'Currently selected · Follows OS preference' : 'Follow operating system appearance preference',
        group: 'Theme',
        keywords: ['system', 'auto', 'theme', 'os', 'preference'],
        icon: Monitor,
        shortcutHint: themePreference === 'system' ? 'Active' : undefined,
        run: () => onSetTheme('system'),
      },

      // 4. Quick Links
      {
        id: 'link-email',
        title: `Copy Email (${email})`,
        subtitle: 'Copy direct contact email address to clipboard',
        group: 'Quick Links',
        keywords: ['email', 'copy', 'gmail', 'mail', 'contact'],
        icon: Copy,
        run: () => {
          void copyText(email).then((ok) => {
            setStatusMessage(ok ? `Copied ${email} to clipboard.` : 'Unable to copy automatically.')
          })
        },
      },
      {
        id: 'link-github',
        title: 'Open GitHub',
        subtitle: githubUrl,
        group: 'Quick Links',
        keywords: ['github', 'repo', 'repositories', 'code', 'profile'],
        icon: Github,
        shortcutHint: 'External',
        run: () => {
          window.open(githubUrl, '_blank', 'noopener,noreferrer')
        },
      },
      {
        id: 'link-linkedin',
        title: 'Open LinkedIn',
        subtitle: linkedinUrl,
        group: 'Quick Links',
        keywords: ['linkedin', 'profile', 'connect', 'network'],
        icon: Linkedin,
        shortcutHint: 'External',
        run: () => {
          window.open(linkedinUrl, '_blank', 'noopener,noreferrer')
        },
      },
    ],
    [
      email,
      githubUrl,
      linkedinUrl,
      onNavigateHome,
      onOpenAwsSheet,
      onOpenCaseStudy,
      onOpenLab,
      activeLabView,
      onSetTheme,
      themePreference,
      triggerDownloadPdf,
    ],
  )

  const commandMap = useMemo(() => {
    const map = new Map<string, PaletteCommand>()
    for (const cmd of commands) map.set(cmd.id, cmd)
    return map
  }, [commands])

  const { flatResults, sections } = useMemo(() => {
    const trimmed = query.trim()

    if (!trimmed) {
      const recentCommands = recentIds
        .map((id) => commandMap.get(id))
        .filter((cmd): cmd is PaletteCommand => Boolean(cmd))

      const grouped: Array<{ label: string; items: Array<PaletteCommand & { entryKey: string }> }> = []

      if (recentCommands.length > 0) {
        grouped.push({
          label: 'Recent',
          items: recentCommands.map((cmd) => ({ ...cmd, entryKey: `recent-${cmd.id}` })),
        })
      }

      const groupOrder: ActionGroup[] = [
        'Current Tool',
        'Engineering Lab',
        'Guided Journeys',
        'Sections',
        'Case Studies & Tools',
        'Theme',
        'Quick Links',
      ]

      for (const groupName of groupOrder) {
        const items = commands
          .filter((c) => c.group === groupName && !c.searchOnly)
          .map((cmd) => ({ ...cmd, entryKey: cmd.id }))
        if (items.length > 0) {
          grouped.push({ label: groupName, items })
        }
      }

      return {
        flatResults: grouped.flatMap((g) => g.items),
        sections: grouped,
      }
    }

    const scored = commands
      .map((cmd) => {
        const titleScore = fuzzyScore(cmd.title, trimmed)
        const subScore = fuzzyScore(cmd.subtitle, trimmed)
        const groupScore = fuzzyScore(cmd.group, trimmed)
        const kwScores = cmd.keywords
          .map((kw) => fuzzyScore(kw, trimmed))
          .filter((v): v is number => v !== null)
        const bestKw = kwScores.length > 0 ? Math.max(...kwScores) : null

        const best = [
          titleScore !== null ? titleScore * 1.4 : null,
          bestKw !== null ? bestKw * 1.15 : null,
          subScore !== null ? subScore * 0.9 : null,
          groupScore !== null ? groupScore * 0.7 : null,
        ].filter((v): v is number => v !== null)

        if (best.length === 0) return null
        return { cmd, score: Math.max(...best) }
      })
      .filter((entry): entry is { cmd: PaletteCommand; score: number } => entry !== null)
      .sort((a, b) => b.score - a.score)

    const items = scored.map((s) => ({ ...s.cmd, entryKey: `search-${s.cmd.id}` }))
    return {
      flatResults: items,
      sections: items.length > 0 ? [{ label: 'Matching commands', items }] : [],
    }
  }, [commandMap, commands, query, recentIds])

  useEffect(() => {
    setActiveIndex(0)
  }, [query])

  const clampedIndex =
    flatResults.length > 0 ? Math.min(activeIndex, flatResults.length - 1) : -1
  const activeEntry = clampedIndex >= 0 ? flatResults[clampedIndex] : undefined

  useEffect(() => {
    if (!activeEntry || !listRef.current) return
    const optionEl = listRef.current.querySelector<HTMLElement>(
      `[data-option-key="${activeEntry.entryKey}"]`,
    )
    optionEl?.scrollIntoView({ block: 'nearest' })
  }, [activeEntry])

  const executeCommand = useCallback(
    (cmd: PaletteCommand, confirmed = false) => {
      if (cmd.destructive && !confirmed) {
        setConfirmingCmd(cmd)
        return
      }
      setConfirmingCmd(null)
      setRecentIds(writeRecentId(cmd.id))
      const keepsOpen = cmd.id === 'link-email'
      if (cmd.managesFocus) {
        // Release palette & body scroll lock before navigation moves focus to the target disclosure
        closePaletteOnly()
        cmd.run()
        return
      }
      cmd.run()
      if (keepsOpen) {
        window.setTimeout(() => {
          closeAndRestoreFocus()
        }, 700)
      } else {
        closeAndRestoreFocus()
      }
    },
    [closeAndRestoreFocus, closePaletteOnly],
  )

  const handleDialogKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Escape') {
      e.preventDefault()
      if (confirmingCmd) {
        setConfirmingCmd(null)
      } else {
        closeAndRestoreFocus()
      }
      return
    }

    if (confirmingCmd) return

    if (flatResults.length === 0) return

    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setActiveIndex((prev) => (prev + 1) % flatResults.length)
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setActiveIndex((prev) => (prev - 1 + flatResults.length) % flatResults.length)
    } else if (e.key === 'Home') {
      e.preventDefault()
      setActiveIndex(0)
    } else if (e.key === 'End') {
      e.preventDefault()
      setActiveIndex(flatResults.length - 1)
    } else if (e.key === 'Enter' && activeEntry) {
      e.preventDefault()
      executeCommand(activeEntry)
    }
  }

  if (!isOpen) return null

  return (
    <div
      className="fixed inset-0 z-[80] flex items-start justify-center bg-black/65 px-3 pt-[10vh] backdrop-blur-sm sm:px-6 sm:pt-[12vh]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) {
          closeAndRestoreFocus()
        }
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label="Command palette"
        onKeyDown={handleDialogKeyDown}
        className="w-full max-w-[640px] overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-2xl"
      >
        {/* Search Header */}
        <div className="flex items-center gap-3 border-b border-[var(--border-hairline)] px-4 py-3">
          <Search className="h-4 w-4 shrink-0 text-[var(--accent-signal-ink)]" aria-hidden="true" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Jump to section, case study, guided tour, theme, or PDF..."
            role="combobox"
            aria-expanded="true"
            aria-controls="command-palette-listbox"
            aria-autocomplete="list"
            aria-activedescendant={activeEntry ? `cp-opt-${activeEntry.entryKey}` : undefined}
            aria-label="Search portfolio commands"
            className="min-h-[44px] w-full bg-transparent font-sans text-[15px] text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] focus:outline-none"
          />
          <button
            type="button"
            onClick={closeAndRestoreFocus}
            aria-label="Close command palette"
            className="inline-flex h-11 min-w-[44px] items-center justify-center rounded-md border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-2.5 font-mono text-[11.5px] text-[var(--text-secondary)] transition-colors duration-150 hover:border-[var(--accent-signal)] hover:text-[var(--text-primary)]"
          >
            <X className="h-4 w-4 sm:hidden" aria-hidden="true" />
            <span className="hidden sm:inline">ESC</span>
          </button>
        </div>

        {/* Inline Confirmation Prompt for Destructive Reset Commands */}
        {confirmingCmd ? (
          <div className="border-b border-[var(--border-hairline)] bg-[color-mix(in_srgb,var(--accent-signal)_10%,var(--bg-surface))] px-4 py-4">
            <p className="font-sans text-[14px] font-medium text-[var(--text-primary)]">
              Confirm action: {confirmingCmd.title}
            </p>
            <p className="mt-1 font-sans text-[13px] text-[var(--text-secondary)]">
              {confirmingCmd.confirmMessage ?? 'This action cannot be undone.'}
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => executeCommand(confirmingCmd, true)}
                className="inline-flex min-h-[44px] items-center rounded-md bg-[var(--accent-signal)] px-3.5 font-sans text-[13px] font-semibold text-[var(--accent-on-signal)] transition-opacity hover:opacity-90"
              >
                Confirm Reset
              </button>
              <button
                type="button"
                onClick={() => setConfirmingCmd(null)}
                className="inline-flex min-h-[44px] items-center rounded-md border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-3.5 font-sans text-[13px] text-[var(--text-primary)] hover:border-[var(--accent-signal)]"
              >
                Cancel
              </button>
            </div>
          </div>
        ) : null}

        {/* Results Listbox */}
        <div
          ref={listRef}
          id="command-palette-listbox"
          role="listbox"
          aria-label="Available commands"
          className="max-h-[min(60vh,460px)] overflow-y-auto p-2"
        >
          {sections.length === 0 ? (
            <div className="px-4 py-10 text-center">
              <p className="font-sans text-[14.5px] text-[var(--text-primary)]">
                No matching commands for “{query}”
              </p>
              <p className="mt-1 font-mono text-[12px] text-[var(--text-secondary)]">
                Try searching EKS, AWS, Tour, Simulation, 3D, PDF, Dark, or Email.
              </p>
            </div>
          ) : (
            sections.map((section) => (
              <div key={section.label} className="mb-2 last:mb-0">
                <div className="px-3 pb-1 pt-2 font-mono text-[11px] font-medium uppercase tracking-[0.08em] text-[var(--text-secondary)]">
                  {section.label}
                </div>
                {section.items.map((item) => {
                  const isActive = activeEntry?.entryKey === item.entryKey
                  const Icon = item.icon
                  return (
                    <button
                      key={item.entryKey}
                      id={`cp-opt-${item.entryKey}`}
                      data-option-key={item.entryKey}
                      type="button"
                      role="option"
                      aria-selected={isActive}
                      onMouseEnter={() => {
                        const idx = flatResults.findIndex((r) => r.entryKey === item.entryKey)
                        if (idx !== -1) setActiveIndex(idx)
                      }}
                      onClick={() => executeCommand(item)}
                      className={`flex min-h-[48px] w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-left transition-colors duration-100 ${
                        isActive
                          ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] ring-1 ring-[var(--accent-signal)]'
                          : 'text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]/70'
                      }`}
                    >
                      <span className="flex min-w-0 items-center gap-3">
                        <span
                          className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md border ${
                            isActive
                              ? 'border-[var(--accent-signal)] bg-[var(--bg-surface)] text-[var(--accent-signal-ink)]'
                              : 'border-[var(--border-hairline)] bg-[var(--bg-primary)] text-[var(--text-secondary)]'
                          }`}
                        >
                          <Icon className="h-4 w-4" aria-hidden="true" />
                        </span>
                        <span className="min-w-0">
                          <span className="block truncate font-sans text-[14px] font-medium">
                            {item.title}
                          </span>
                          <span className="block truncate font-mono text-[11.5px] text-[var(--text-secondary)]">
                            {item.subtitle}
                          </span>
                        </span>
                      </span>

                      <span className="flex shrink-0 items-center gap-2 font-mono text-[11px] text-[var(--text-secondary)]">
                        {item.shortcutHint && (
                          <span className="rounded border border-[var(--border-hairline)] bg-[var(--bg-primary)] px-1.5 py-0.5">
                            {item.shortcutHint}
                          </span>
                        )}
                        {item.shortcutHint === 'External' ? (
                          <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                        ) : null}
                      </span>
                    </button>
                  )
                })}
              </div>
            ))
          )}
        </div>

        {/* Footer Hints & Live Status */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-4 py-2.5 font-mono text-[11px] text-[var(--text-secondary)]">
          <div className="flex flex-wrap items-center gap-3">
            <span>↑↓ Navigate</span>
            <span>↵ Execute</span>
            <span>Home / End Jump</span>
            <span>Esc Close</span>
          </div>
          <span role="status" aria-live="polite" className="text-[var(--accent-healthy)]">
            {statusMessage}
          </span>
        </div>
      </div>
    </div>
  )
}
