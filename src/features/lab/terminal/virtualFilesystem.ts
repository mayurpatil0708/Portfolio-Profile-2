/**
 * Pure TypeScript virtual filesystem rooted at `/home/mayur/` for the
 * browser-local Linux terminal. Contains strictly verified portfolio facts
 * from `src/data/profile.ts`, `src/data/projects.ts`, and `src/data/evidence.ts`.
 */

import type { VfsOverride } from './kubectlAdapter.ts'

export const VIRTUAL_HOME = '/home/mayur'
export const VIRTUAL_USER = 'mayur'
export const VIRTUAL_HOST = 'portfolio'

export interface VfsEntryInfo {
  name: string
  path: string
  type: 'dir' | 'file'
  protected: boolean
  size: number
  mode: string
  owner: string
  group: string
  modified: string
}

export type VfsActionResult<T = void> =
  | { ok: true; value: T }
  | { ok: false; error: string }

interface BaseNode {
  type: 'dir' | 'file'
  content?: string
}

const DEFAULT_MODIFIED = 'Jan 12 09:30'

const SEEDED_FILES: Record<string, string> = {
  '/home/mayur/README.txt': [
    "Mayur's Engineering Lab — Virtual Home Directory",
    '================================================',
    '',
    'This browser-local filesystem mirrors Mayur Patil\'s public portfolio facts.',
    'Nothing here connects to a host OS, private file, or live cloud account.',
    '',
    'Quick tour:',
    '  ls -la                  Inspect files in your home directory',
    '  cat profile.txt         Read role, focus, and programme summary',
    '  cat skills.yaml         Inspect verified tools & AWS capabilities',
    '  cd projects && ls       Explore the 2 public infrastructure projects',
    '  cat exercises/navigation.txt',
    '  kubectl get pods        Inspect the simulated EKS-style cluster',
    '',
    'Sandbox rules:',
    '  - Core portfolio files are read-only (protected).',
    '  - You can create new directories and empty files with `mkdir` and `touch`.',
    '  - Run `reset` at any time to restore the default sandbox.',
  ].join('\n'),

  '/home/mayur/profile.txt': [
    'Name:        Mayur Patil',
    'Role:        Cloud & DevOps Engineer',
    'Location:    Pune, Maharashtra, India',
    'Programme:   PGCP-ITISS at Sunbeam Pune (C-DAC) [2026-Present, Currently pursuing]',
    'Degree:      B.E. in Information Technology, Sinhgad College of Engineering, Pune [2022-2026]',
    '',
    'Summary:',
    '  I build the infrastructure that takes an application from commit to deployment.',
    '  I focus on the parts of a system that keep releases predictable: segmented AWS',
    '  networks, Linux hosts configured through repeatable scripts, and pipelines that',
    '  check code and images before they reach production.',
    '',
    '  Through building my EKS delivery pipeline and multi-AZ three-tier AWS setup,',
    '  I became most interested in how IAM roles, security groups, and build scripts',
    '  shape system reliability before a line of traffic arrives.',
    '',
    'Extracurricular Activities:',
    '  - Web Development Internship',
    '    Right Shift Infotech · Pune, Maharashtra (December 2024 - January 2025)',
    '    Built responsive interface components with HTML, CSS, and JavaScript and',
    '    contributed to frontend improvements.',
  ].join('\n'),

  '/home/mayur/skills.yaml': [
    'owner: Mayur Patil',
    'role: Cloud & DevOps Engineer',
    'categories:',
    '  cloud_infrastructure:',
    '    - AWS (VPC, EC2, ALB, Auto Scaling, EKS, RDS, S3, IAM, SSM Parameter Store, CloudWatch)',
    '    - OCI (Oracle Cloud Infrastructure)',
    '  devops_and_automation:',
    '    - Jenkins (Declarative Pipeline)',
    '    - Terraform (Remote S3 state)',
    '    - Ansible',
    '    - GitHub',
    '    - AWS CodePipeline',
    '    - AWS CodeBuild',
    '    - AWS CodeDeploy',
    '  containers:',
    '    - Docker (Multi-stage Alpine builds)',
    '    - Kubernetes (Deployments, Services, kubectl)',
    '  security_and_monitoring:',
    '    - SonarQube (/sonarqube-webhook/ Quality Gate)',
    '    - Trivy (FS & Container Image reports)',
    '    - OWASP Dependency-Check',
    '    - Prometheus (:9090) & Node Exporter (:9100)',
    '    - Grafana (:3000, Dashboards 1860 & 9964)',
    '  systems:',
    '    - Linux administration',
    '    - Bash scripting',
    '    - Networking (CIDR 192.168.0.0/16, NAT/IGW, Security Groups)',
    '    - System administration',
    '  programming:',
    '    - Java (JDK 17)',
    '    - JavaScript',
    '    - TypeScript',
    '    - React',
    '    - Node.js (Express)',
    '    - C++',
  ].join('\n'),

  '/home/mayur/education.txt': [
    'Education',
    '=========',
    '',
    '2026-Present | Currently pursuing',
    '  Post Graduate Certificate Programme in IT Infrastructure, Systems & Security (PGCP-ITISS)',
    '  Sunbeam Pune · C-DAC',
    '  Focus: Linux administration, computer networking, IT infrastructure,',
    '         cloud technologies, network security, and system administration.',
    '',
    '2022-2026',
    '  B.E. in Information Technology',
    '  Sinhgad College of Engineering, Pune',
    '  Focus: Operating systems, computer networks, and cloud architecture.',
    '',
    'Extracurricular Activities',
    '--------------------------',
    'December 2024 - January 2025',
    '  Web Development Internship — Right Shift Infotech · Pune, Maharashtra',
    '  Built responsive interface components with HTML, CSS, and JavaScript',
    '  and contributed to frontend improvements.',
  ].join('\n'),

  '/home/mayur/certifications.txt': [
    'Credentials & Training',
    '======================',
    '',
    '1. Oracle Cloud Infrastructure 2025 Certified Developer Professional',
    '   Issuer:         Oracle',
    '   Classification: Professional Certification',
    '   Date:           September 2025',
    '   Note:           Cloud-native application architecture, containers, and OCI developer tooling.',
    '',
    '2. AWS Cloud Practitioner Essentials',
    '   Issuer:         Amazon Web Services',
    '   Classification: Training Credential (Training)',
    '   Date:           January 2026',
    '   Note:           Core AWS compute, VPC networking, IAM, storage, and shared-responsibility foundations.',
    '',
    '3. Postman API Fundamentals Student Expert',
    '   Issuer:         Postman',
    '   Classification: Developer Credential',
    '   Note:           REST endpoint inspection, request workflows, and automated API testing.',
  ].join('\n'),

  '/home/mayur/contact.txt': [
    'Contact',
    '=======',
    'Email:    themayurbhagwatpatil@gmail.com',
    'GitHub:   https://github.com/mayurpatil0708',
    'LinkedIn: https://linkedin.com/in/mayur-patil-a0bb5125a',
    'Location: Pune, Maharashtra, India',
    '',
    'Tip: run `open contact` or `open github` to jump directly.',
  ].join('\n'),

  '/home/mayur/projects/devsecops-on-eks/README.md': [
    '# DevSecOps on EKS',
    '',
    'Category: Release pipeline',
    'Repo:     https://github.com/mayurpatil0708/devsecops-netflix',
    '',
    'Summary:',
    'I wired a Jenkins pipeline on AWS to check source quality, package an Alpine',
    'Nginx container, and roll the workload onto an Amazon EKS cluster.',
    '',
    'Key Engineering Decision:',
    'Separated `EKS_TERRAFORM/` provisioning (parameterized apply/destroy pipeline',
    'with remote S3 state in ap-south-1) from every application release commit.',
    'SonarQube `/sonarqube-webhook/` acts as the single hard Quality Gate; OWASP',
    'Dependency-Check and Trivy (`trivyfs.txt`, `trivyimage.txt`) produce audit reports.',
    '',
    'Manifest Facts:',
    '- Deployment: netflix-app (replicas: 2, containerPort: 80)',
    '- Service:    LoadBalancer (nodePort: 30007)',
    '- Dockerfile: node:20-alpine builder -> nginx:stable-alpine runtime',
  ].join('\n'),

  '/home/mayur/projects/devsecops-on-eks/architecture.txt': [
    'DevSecOps on EKS — Pipeline & Runtime Topology',
    '==============================================',
    '',
    '  GitHub (main)',
    '       |',
    '       v',
    '  Jenkins CI (:8080, JDK 17 + NodeJS tooling)',
    '       |-- SonarQube (/sonarqube-webhook/ Quality Gate [enforcing])',
    '       |-- OWASP Dependency-Check & Trivy FS (trivyfs.txt report)',
    '       |-- Docker multi-stage build (node:20-alpine -> nginx:stable-alpine)',
    '       |-- Trivy Image scan (trivyimage.txt report)',
    '       v',
    '  kubectl apply -> Kubernetes/deployment.yml & service.yml',
    '       v',
    '  Amazon EKS (EKS_CLUSTER · Node-cloud t2.medium, min 1 / desired 1 / max 2)',
    '    [netflix-app: 2 replicas, port 80] <- [LoadBalancer nodePort 30007]',
    '',
    'Separate Infrastructure Pipeline:',
    '  EKS_TERRAFORM/ (main.tf, backend.tf, provider.tf) -> S3 remote state (ap-south-1)',
    '  IAM policies: AmazonEKSClusterPolicy, AmazonEKSWorkerNodePolicy, AmazonEKS_CNI_Policy',
    '',
    'Out-of-Band Monitoring Host (t2.medium EC2):',
    '  Prometheus (:9090) <- Node Exporter (:9100) -> Grafana (:3000, IDs 1860 & 9964)',
  ].join('\n'),

  '/home/mayur/projects/devsecops-on-eks/technologies.txt': [
    '- Jenkins (Declarative Pipeline)',
    '- Terraform (S3 Remote State)',
    '- AWS EKS & EC2',
    '- Docker & Docker Hub',
    '- SonarQube (/sonarqube-webhook/)',
    '- OWASP Dependency-Check',
    '- Trivy (FS & Image Scan)',
    '- Kubernetes (kubectl)',
    '- Prometheus & Node Exporter',
    '- Grafana (Dashboards 1860 & 9964)',
    '- Gmail SMTP Email Extension',
  ].join('\n'),

  '/home/mayur/projects/three-tier-aws/README.md': [
    '# Three-tier AWS',
    '',
    'Category: Cloud architecture',
    'Repo:     https://github.com/mayurpatil0708/Production-Grade-3-Tier-Web-Application-on-AWS-with-Full-CI-CD-Automation',
    '',
    'Summary:',
    'I segmented a custom AWS VPC (192.168.0.0/16) across two Availability Zones',
    'so public traffic stops at the external load balancer while application servers',
    'and Amazon RDS MySQL sit in private/isolated subnets.',
    '',
    'Key Engineering Decision:',
    'Dual Application Load Balancers + chained Security Groups isolate compute and',
    'database tiers. CodePipeline -> CodeBuild -> CodeDeploy releases frontend and',
    'backend independently, resolving /nodeapp/db/* from SSM Parameter Store.',
  ].join('\n'),

  '/home/mayur/projects/three-tier-aws/architecture.txt': [
    'Three-tier AWS — VPC 192.168.0.0/16 (2 AZs · 8 /24 Subnets)',
    '===========================================================',
    '',
    '  Internet -> IGW',
    '       |',
    '  [Public Subnets]   192.168.1.0/24, 192.168.2.0/24',
    '    -> External ALB (+ NAT Gateways for outbound private updates)',
    '       |',
    '  [Web Tier Subnets] 192.168.3.0/24, 192.168.4.0/24',
    '    -> NGINX Reverse Proxy ASG (Min 1 / Desired 2 / Max 4, 70% CPU)',
    '       serves React SPA, /health (200 OK), proxies /api/ inward',
    '       |',
    '  [Internal ALB]     accepts inbound exclusively from Web Tier SG',
    '       |',
    '  [App Tier Subnets] 192.168.5.0/24, 192.168.6.0/24',
    '    -> Node.js 20 / Express API ASG (:3200)',
    '       SSM Parameter Store (/nodeapp/db/*) resolved during CodeBuild',
    '       |',
    '  [Database Subnets] 192.168.7.0/24, 192.168.8.0/24',
    '    -> Amazon RDS MySQL (:3306) — zero IGW/NAT route',
    '       accepts port 3306 strictly from App Tier SG',
    '',
    'Logging & Delivery:',
    '  amazon-cloudwatch-agent + AWS CodePipeline / CodeBuild / CodeDeploy',
  ].join('\n'),

  '/home/mayur/projects/three-tier-aws/technologies.txt': [
    '- Amazon VPC (192.168.0.0/16 · 8 Subnets)',
    '- External & Internal ALB',
    '- EC2 Auto Scaling (Min 1 / Desired 2 / Max 4 · 70% CPU)',
    '- NGINX Reverse Proxy',
    '- Node.js & Express (:3200)',
    '- Amazon RDS MySQL (:3306)',
    '- NAT Gateway & Internet Gateway',
    '- AWS CodePipeline, CodeBuild & CodeDeploy',
    '- SSM Parameter Store (/nodeapp/db/*)',
    '- Amazon S3 & CloudWatch Logs',
  ].join('\n'),

  '/home/mayur/lab/cluster.yaml': [
    '# Simulated Engineering Lab Cluster Configuration',
    'apiVersion: lab.mayur.dev/v1',
    'kind: SimulatedCluster',
    'metadata:',
    '  name: mayur-lab',
    '  namespace: demo',
    'spec:',
    '  mode: browser-local-simulation',
    '  realCloudResources: false',
    '  nodes:',
    '    - name: node-1',
    '      zone: ap-south-1a',
    '      capacity: 4',
    '    - name: node-2',
    '      zone: ap-south-1b',
    '      capacity: 4',
    '    - name: node-3',
    '      zone: ap-south-1c',
    '      capacity: 4',
  ].join('\n'),

  '/home/mayur/lab/deployment.yaml': [
    'apiVersion: apps/v1',
    'kind: Deployment',
    'metadata:',
    '  name: web-app',
    '  namespace: demo',
    'spec:',
    '  replicas: 3',
    '  selector:',
    '    matchLabels:',
    '      app: web-app',
    '  template:',
    '    metadata:',
    '      labels:',
    '        app: web-app',
    '        version: v1',
    '    spec:',
    '      containers:',
    '        - name: web-app',
    '          image: mayur-lab/web-app:v1',
    '          ports:',
    '            - containerPort: 80',
  ].join('\n'),

  '/home/mayur/lab/commands.txt': [
    'Essential Lab Commands',
    '======================',
    'kubectl get pods',
    'kubectl get nodes',
    'kubectl get services',
    'kubectl get deployments',
    'kubectl get replicasets',
    'kubectl get events',
    'kubectl describe deployment web-app',
    'kubectl get deployment web-app -o yaml',
    'kubectl scale deployment web-app --replicas=6',
    'kubectl rollout status deployment/web-app',
    'kubectl rollout history deployment/web-app',
    'kubectl rollout undo deployment/web-app',
    'kubectl rollout pause deployment/web-app',
    'kubectl rollout resume deployment/web-app',
    'kubectl delete pod <pod-name>',
  ].join('\n'),

  '/home/mayur/exercises/navigation.txt': [
    'Exercise Pack 1: Filesystem Navigation',
    '--------------------------------------',
    '1. Print your working directory:     pwd',
    '2. List files including hidden:      ls -la',
    '3. Enter the projects directory:     cd projects && ls',
    '   (Run one command per line here:   cd projects  then  ls)',
    '4. Return home using tilde:          cd ~',
  ].join('\n'),

  '/home/mayur/exercises/files.txt': [
    'Exercise Pack 2: Reading & Filtering Files',
    '------------------------------------------',
    '1. Read your skills manifest:        cat skills.yaml',
    '2. Filter AWS entries with grep:     cat skills.yaml | grep AWS',
    '3. Inspect first 5 lines of profile: cat profile.txt | head -n 5',
    '4. Count project directories:        ls projects | wc -l',
    '5. Create a sandbox folder & file:   mkdir notes  then  touch notes/todo.txt',
  ].join('\n'),

  '/home/mayur/exercises/kubernetes.txt': [
    'Exercise Pack 3: Simulated Kubernetes Operations',
    '------------------------------------------------',
    '1. List running pods:                kubectl get pods',
    '2. Inspect deployment YAML:          kubectl get deployment web-app -o yaml',
    '3. Scale deployment to 6 replicas:   kubectl scale deployment web-app --replicas=6',
    '4. Watch rollout status:             kubectl rollout status deployment/web-app',
    '5. Delete a pod & watch recovery:    kubectl delete pod <name-from-get-pods>',
  ].join('\n'),

  '/home/mayur/.lab_profile': [
    '# Simulated shell profile (safe browser-local environment)',
    'USER=mayur',
    'HOME=/home/mayur',
    'SHELL=/bin/simulated-sh',
    'KUBECONTEXT=mayur-lab',
    'NAMESPACE=demo',
  ].join('\n'),
}

const SEEDED_DIRS = new Set<string>([
  '/',
  '/home',
  '/home/mayur',
  '/home/mayur/projects',
  '/home/mayur/projects/devsecops-on-eks',
  '/home/mayur/projects/three-tier-aws',
  '/home/mayur/lab',
  '/home/mayur/exercises',
])

const BASE_NODES = new Map<string, BaseNode>()
for (const dir of SEEDED_DIRS) {
  BASE_NODES.set(dir, { type: 'dir' })
}
for (const [path, content] of Object.entries(SEEDED_FILES)) {
  BASE_NODES.set(path, { type: 'file', content })
}

export function normalizeAbsolutePath(input: string): string {
  const parts = input.split('/')
  const stack: string[] = []
  for (const part of parts) {
    if (!part || part === '.') continue
    if (part === '..') {
      if (stack.length > 0) stack.pop()
      continue
    }
    stack.push(part)
  }
  return stack.length === 0 ? '/' : `/${stack.join('/')}`
}

export function resolveVirtualPath(cwd: string, target?: string): string {
  if (!target || target === '~') return VIRTUAL_HOME
  if (target.startsWith('~/')) {
    return normalizeAbsolutePath(`${VIRTUAL_HOME}/${target.slice(2)}`)
  }
  if (target.startsWith('/')) {
    return normalizeAbsolutePath(target)
  }
  return normalizeAbsolutePath(`${cwd}/${target}`)
}

export function formatPromptPath(cwd: string): string {
  if (cwd === VIRTUAL_HOME) return '~'
  if (cwd.startsWith(`${VIRTUAL_HOME}/`)) {
    return `~/${cwd.slice(VIRTUAL_HOME.length + 1)}`
  }
  return cwd
}

export function parentDir(path: string): string {
  const norm = normalizeAbsolutePath(path)
  if (norm === '/') return '/'
  const idx = norm.lastIndexOf('/')
  return idx <= 0 ? '/' : norm.slice(0, idx)
}

export function baseName(path: string): string {
  const norm = normalizeAbsolutePath(path)
  if (norm === '/') return '/'
  const idx = norm.lastIndexOf('/')
  return norm.slice(idx + 1)
}

function isValidEntryName(name: string): boolean {
  if (!name || name === '.' || name === '..') return false
  if (name.includes('/') || name.includes('\0')) return false
  if (name.length > 64) return false
  return true
}

export class VirtualFilesystem {
  private overrides = new Map<string, VfsOverride>()

  constructor(initialOverrides?: Record<string, VfsOverride>) {
    if (initialOverrides) {
      this.loadOverrides(initialOverrides)
    }
  }

  loadOverrides(record: Record<string, VfsOverride>): void {
    this.overrides.clear()
    for (const [rawPath, entry] of Object.entries(record)) {
      const norm = normalizeAbsolutePath(rawPath)
      if (!norm.startsWith(`${VIRTUAL_HOME}/`) || BASE_NODES.has(norm)) continue
      if (entry.type === 'dir') {
        this.overrides.set(norm, { type: 'dir' })
      } else if (entry.type === 'file') {
        this.overrides.set(norm, {
          type: 'file',
          content: typeof entry.content === 'string' ? entry.content : '',
        })
      }
    }
  }

  exportOverrides(): Record<string, VfsOverride> {
    const out: Record<string, VfsOverride> = {}
    for (const [path, entry] of this.overrides.entries()) {
      out[path] = entry.type === 'dir' ? { type: 'dir' } : { type: 'file', content: entry.content ?? '' }
    }
    return out
  }

  reset(): void {
    this.overrides.clear()
  }

  private getNode(absPath: string): { type: 'dir' | 'file'; content?: string; isProtected: boolean } | null {
    const norm = normalizeAbsolutePath(absPath)
    const base = BASE_NODES.get(norm)
    if (base) {
      return { ...base, isProtected: true }
    }
    const over = this.overrides.get(norm)
    if (over) {
      return { ...over, isProtected: false }
    }
    return null
  }

  exists(cwd: string, target: string): boolean {
    return this.getNode(resolveVirtualPath(cwd, target)) !== null
  }

  isDirectory(cwd: string, target: string): boolean {
    const node = this.getNode(resolveVirtualPath(cwd, target))
    return node?.type === 'dir'
  }

  isProtected(cwd: string, target: string): boolean {
    const node = this.getNode(resolveVirtualPath(cwd, target))
    return Boolean(node?.isProtected)
  }

  stat(cwd: string, target: string): VfsEntryInfo | null {
    const abs = resolveVirtualPath(cwd, target)
    const node = this.getNode(abs)
    if (!node) return null
    const size = node.type === 'dir' ? 4096 : (node.content ?? '').length
    return {
      name: baseName(abs),
      path: abs,
      type: node.type,
      protected: node.isProtected,
      size,
      mode: node.type === 'dir' ? (node.isProtected ? 'drwxr-xr-x' : 'drwxrwxr-x') : node.isProtected ? '-r--r--r--' : '-rw-r--r--',
      owner: abs.startsWith(VIRTUAL_HOME) ? VIRTUAL_USER : 'root',
      group: abs.startsWith(VIRTUAL_HOME) ? VIRTUAL_USER : 'root',
      modified: DEFAULT_MODIFIED,
    }
  }

  listDir(cwd: string, target?: string, showHidden = false): VfsActionResult<VfsEntryInfo[]> {
    const abs = resolveVirtualPath(cwd, target)
    const node = this.getNode(abs)
    if (!node) {
      return { ok: false, error: `ls: cannot access '${target ?? abs}': No such file or directory` }
    }
    if (node.type === 'file') {
      const info = this.stat(cwd, abs)
      return { ok: true, value: info ? [info] : [] }
    }

    const prefix = abs === '/' ? '/' : `${abs}/`
    const names = new Set<string>()
    const collect = (path: string) => {
      if (!path.startsWith(prefix) || path === abs) return
      const rest = path.slice(prefix.length)
      const slashIdx = rest.indexOf('/')
      const child = slashIdx === -1 ? rest : rest.slice(0, slashIdx)
      if (!child) return
      if (!showHidden && child.startsWith('.')) return
      names.add(child)
    }

    for (const key of BASE_NODES.keys()) collect(key)
    for (const key of this.overrides.keys()) collect(key)

    const entries: VfsEntryInfo[] = []
    for (const childName of Array.from(names).sort((a, b) => a.localeCompare(b))) {
      const childPath = abs === '/' ? `/${childName}` : `${abs}/${childName}`
      const info = this.stat(cwd, childPath)
      if (info) entries.push(info)
    }
    return { ok: true, value: entries }
  }

  readFile(cwd: string, target: string): VfsActionResult<string> {
    const abs = resolveVirtualPath(cwd, target)
    const node = this.getNode(abs)
    if (!node) {
      return { ok: false, error: `cat: ${target}: No such file or directory` }
    }
    if (node.type === 'dir') {
      return { ok: false, error: `cat: ${target}: Is a directory` }
    }
    return { ok: true, value: node.content ?? '' }
  }

  mkdir(cwd: string, target: string, recursive = false): VfsActionResult<string> {
    const abs = resolveVirtualPath(cwd, target)
    if (abs === '/' || abs === '/home' || abs === VIRTUAL_HOME) {
      if (recursive) return { ok: true, value: abs }
      return { ok: false, error: `mkdir: cannot create directory '${target}': File exists` }
    }
    if (!abs.startsWith(`${VIRTUAL_HOME}/`)) {
      return {
        ok: false,
        error: `mkdir: cannot create directory '${target}': Permission denied (sandbox is limited to /home/mayur/)`,
      }
    }
    const existing = this.getNode(abs)
    if (existing) {
      if (recursive && existing.type === 'dir') return { ok: true, value: abs }
      return { ok: false, error: `mkdir: cannot create directory '${target}': File exists` }
    }

    const name = baseName(abs)
    if (!isValidEntryName(name)) {
      return { ok: false, error: `mkdir: invalid directory name '${name}'` }
    }

    const parent = parentDir(abs)
    const parentNode = this.getNode(parent)
    if (!parentNode) {
      if (!recursive) {
        return { ok: false, error: `mkdir: cannot create directory '${target}': No such file or directory` }
      }
      const created = this.mkdir(cwd, parent, true)
      if (!created.ok) return created
    } else if (parentNode.type !== 'dir') {
      return { ok: false, error: `mkdir: cannot create directory '${target}': Not a directory` }
    }

    if (this.overrides.size >= 64) {
      return { ok: false, error: 'mkdir: sandbox entry limit reached (64 items). Run `reset` to clear.' }
    }

    this.overrides.set(abs, { type: 'dir' })
    return { ok: true, value: abs }
  }

  touch(cwd: string, target: string): VfsActionResult<{ path: string; created: boolean }> {
    const abs = resolveVirtualPath(cwd, target)
    if (!abs.startsWith(`${VIRTUAL_HOME}/`)) {
      return {
        ok: false,
        error: `touch: cannot touch '${target}': Permission denied (sandbox is limited to /home/mayur/)`,
      }
    }

    const existing = this.getNode(abs)
    if (existing) {
      if (existing.isProtected) {
        return {
          ok: false,
          error: `touch: cannot modify protected portfolio file '${target}'. Try creating a new file in ~/notes.txt or a directory made with mkdir.`,
        }
      }
      return { ok: true, value: { path: abs, created: false } }
    }

    const name = baseName(abs)
    if (!isValidEntryName(name)) {
      return { ok: false, error: `touch: invalid file name '${name}'` }
    }

    const parent = parentDir(abs)
    const parentNode = this.getNode(parent)
    if (!parentNode) {
      return { ok: false, error: `touch: cannot touch '${target}': No such file or directory` }
    }
    if (parentNode.type !== 'dir') {
      return { ok: false, error: `touch: cannot touch '${target}': Not a directory` }
    }
    if (this.overrides.size >= 64) {
      return { ok: false, error: 'touch: sandbox entry limit reached (64 items). Run `reset` to clear.' }
    }

    this.overrides.set(abs, { type: 'file', content: '' })
    return { ok: true, value: { path: abs, created: true } }
  }

  writeFile(cwd: string, target: string, content: string): VfsActionResult<string> {
    const abs = resolveVirtualPath(cwd, target)
    if (!abs.startsWith(`${VIRTUAL_HOME}/`)) {
      return {
        ok: false,
        error: `write: cannot modify '${target}': Permission denied (sandbox is limited to /home/mayur/)`,
      }
    }
    const existing = this.getNode(abs)
    if (existing?.isProtected) {
      return {
        ok: false,
        error: `write: '${target}' is a protected read-only educational file and cannot be overwritten.`,
      }
    }
    if (existing?.type === 'dir') {
      return { ok: false, error: `write: '${target}' is a directory.` }
    }
    const parent = parentDir(abs)
    const parentNode = this.getNode(parent)
    if (!parentNode || parentNode.type !== 'dir') {
      return { ok: false, error: `write: parent directory does not exist for '${target}'.` }
    }
    if (!existing && this.overrides.size >= 64) {
      return { ok: false, error: 'write: sandbox entry limit reached (64 items). Run `reset` to clear.' }
    }
    this.overrides.set(abs, { type: 'file', content: content.slice(0, 8192) })
    return { ok: true, value: abs }
  }

  renderTree(cwd: string, target?: string, maxDepth = 3): VfsActionResult<Array<{ text: string; isDir: boolean }>> {
    const abs = resolveVirtualPath(cwd, target)
    const rootNode = this.getNode(abs)
    if (!rootNode) {
      return { ok: false, error: `${target ?? abs} [error opening dir]` }
    }
    if (rootNode.type === 'file') {
      return { ok: true, value: [{ text: target ?? baseName(abs), isDir: false }] }
    }

    const lines: Array<{ text: string; isDir: boolean }> = [
      { text: target ?? formatPromptPath(abs), isDir: true },
    ]
    let dirCount = 0
    let fileCount = 0

    const walk = (dirPath: string, prefix: string, depth: number) => {
      if (depth >= maxDepth) return
      const res = this.listDir(dirPath, dirPath, false)
      if (!res.ok) return
      const items = res.value
      items.forEach((item, idx) => {
        const isLast = idx === items.length - 1
        const branch = isLast ? '└── ' : '├── '
        lines.push({
          text: `${prefix}${branch}${item.name}${item.type === 'dir' ? '/' : ''}`,
          isDir: item.type === 'dir',
        })
        if (item.type === 'dir') {
          dirCount += 1
          walk(item.path, `${prefix}${isLast ? '    ' : '│   '}`, depth + 1)
        } else {
          fileCount += 1
        }
      })
    }

    walk(abs, '', 0)
    lines.push({ text: '', isDir: false })
    lines.push({
      text: `${dirCount} director${dirCount === 1 ? 'y' : 'ies'}, ${fileCount} file${fileCount === 1 ? '' : 's'}`,
      isDir: false,
    })
    return { ok: true, value: lines }
  }

  getPathCompletions(cwd: string, partial: string, dirsOnly = false): string[] {
    const lastSlash = partial.lastIndexOf('/')
    let dirPrefix = ''
    let namePrefix = partial
    let searchDir = cwd

    if (lastSlash !== -1) {
      dirPrefix = partial.slice(0, lastSlash + 1)
      namePrefix = partial.slice(lastSlash + 1)
      searchDir = resolveVirtualPath(cwd, dirPrefix || '/')
    } else if (partial === '~') {
      return ['~/']
    }

    const listed = this.listDir(cwd, searchDir, namePrefix.startsWith('.'))
    if (!listed.ok) return []

    const matches = listed.value
      .filter((entry) => {
        if (dirsOnly && entry.type !== 'dir') return false
        return entry.name.startsWith(namePrefix)
      })
      .map((entry) => `${dirPrefix}${entry.name}${entry.type === 'dir' ? '/' : ''}`)

    return matches.sort((a, b) => a.localeCompare(b))
  }
}
