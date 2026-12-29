import type { LabView } from '../types/portfolio'
import { EVIDENCE_SKILLS, TECH_SKILLS } from './profile.ts'
import { AWS_COMMIT, EKS_COMMIT, PROJECTS } from './projects.ts'

export type EvidenceArtifactKind =
  | 'manifest'
  | 'config'
  | 'terraform'
  | 'topology-spec'
  | 'proof-capture'

export interface NodeEvidenceRecord {
  projectSlug: 'devsecops-on-eks' | 'three-tier-aws'
  nodeId: string
  actionLabel: string
  artifactName: string
  artifactType: EvidenceArtifactKind
  establishes: string
  scopeQualification?: string
  whyItMatters: string
  excerpt?: {
    language: string
    lines: string[]
    highlightLines?: number[] // 1-based line numbers inside `lines`
    startLineNumber?: number
  }
  sourceRef: string
  sourceUrl: string
}

export type EvidenceKind = 'verified-repo' | 'learning-simulation'

export type EvidenceProjectFilter =
  | 'devsecops-on-eks'
  | 'three-tier-aws'
  | 'pgcp-itiss'
  | 'engineering-lab'

export interface EvidenceItem {
  id: string
  kind: EvidenceKind
  skill: string
  technologyId: string
  technologyLabel: string
  project: EvidenceProjectFilter
  projectLabel: string
  implementation: string
  artifactLabel: string
  diagramLabel?: string
  inspectLabel: string
  sourceUrl?: string
  caseStudyHref?: string
  targetProjectSlug?: 'devsecops-on-eks' | 'three-tier-aws'
  targetNode?: string
  targetHash?: string
  labView?: LabView
  labHref?: string
}

const EKS_REPO_BASE = 'https://github.com/mayurpatil0708/devsecops-netflix'
const AWS_REPO_BASE =
  'https://github.com/mayurpatil0708/Production-Grade-3-Tier-Web-Application-on-AWS-with-Full-CI-CD-Automation'

export const NODE_EVIDENCE: Record<string, NodeEvidenceRecord> = {
  'devsecops-on-eks:eks': {
    projectSlug: 'devsecops-on-eks',
    nodeId: 'eks',
    actionLabel: 'Inspect manifest',
    artifactName: 'Kubernetes/deployment.yml',
    artifactType: 'manifest',
    establishes:
      'Declares a 2-replica Deployment (`netflix-app`) listening on `containerPort: 80` alongside a `LoadBalancer` Service on `nodePort: 30007`.',
    scopeQualification:
      'This manifest establishes desired Kubernetes configuration only; a manifest alone does not prove two pods were healthy at runtime.',
    whyItMatters:
      'Separates runtime workload scheduling from the Terraform cluster pipeline so `kubectl apply` updates pods without touching cluster IAM or VPC resources.',
    excerpt: {
      language: 'yaml',
      startLineNumber: 1,
      highlightLines: [4, 6, 14, 16],
      lines: [
        'apiVersion: apps/v1',
        'kind: Deployment',
        'metadata:',
        '  name: netflix-app',
        'spec:',
        '  replicas: 2',
        '  selector:',
        '    matchLabels:',
        '      app: netflix-app',
        '  template:',
        '    spec:',
        '      containers:',
        '      - name: netflix-app',
        '        image: trainerreyaz/netflix:latest',
        '        ports:',
        '        - containerPort: 80',
      ],
    },
    sourceRef: 'Kubernetes/deployment.yml (lines 1–20)',
    sourceUrl: `${EKS_REPO_BASE}/blob/${EKS_COMMIT}/Kubernetes/deployment.yml#L1-L20`,
  },

  'devsecops-on-eks:docker': {
    projectSlug: 'devsecops-on-eks',
    nodeId: 'docker',
    actionLabel: 'Inspect Dockerfile',
    artifactName: 'Dockerfile',
    artifactType: 'config',
    establishes:
      'Defines a two-stage container build: `node:20-alpine` compiles `dist/`, then `nginx:stable-alpine` serves static assets on port 80.',
    whyItMatters:
      'Keeps Node.js build dependencies and Yarn caches out of the runtime container shipped to Docker Hub and EKS.',
    excerpt: {
      language: 'dockerfile',
      startLineNumber: 1,
      highlightLines: [1, 10, 12, 15, 16],
      lines: [
        'FROM node:20-alpine AS builder',
        'WORKDIR /app',
        'COPY ./package.json .',
        'COPY ./yarn.lock .',
        'RUN yarn install',
        'COPY . .',
        'ARG TMDB_V3_API_KEY',
        'ENV VITE_APP_TMDB_V3_API_KEY=${TMDB_V3_API_KEY}',
        'ENV VITE_APP_API_ENDPOINT_URL="https://api.themoviedb.org/3"',
        'RUN yarn build',
        '',
        'FROM nginx:stable-alpine',
        'WORKDIR /usr/share/nginx/html',
        'RUN rm -rf ./* && COPY --from=builder /app/dist .',
        'EXPOSE 80',
        'ENTRYPOINT ["nginx", "-g", "daemon off;"]',
      ],
    },
    sourceRef: 'Dockerfile (lines 1–16)',
    sourceUrl: `${EKS_REPO_BASE}/blob/${EKS_COMMIT}/Dockerfile#L1-L16`,
  },

  'devsecops-on-eks:image-scan': {
    projectSlug: 'devsecops-on-eks',
    nodeId: 'image-scan',
    actionLabel: 'Inspect image scan proof',
    artifactName: 'README.md (Trivy Image Inspection · trivyimage.txt)',
    artifactType: 'proof-capture',
    establishes:
      'Runs `trivy image` against the built `nginx:stable-alpine` container image after Docker packaging, writing `trivyimage.txt` attached to Jenkins build notifications.',
    scopeQualification:
      'Configured as an audit report attached to Gmail SMTP build alerts rather than an `--exit-code 1` blocker in the documented pipeline.',
    whyItMatters:
      'Inspects the final runtime OS and layer packages—after Node build tools are stripped in the multi-stage Dockerfile—before `kubectl apply` rolls the image onto EKS.',
    sourceRef: 'README.md (Steps 9–10 · Trivy Image Scan)',
    sourceUrl: `${EKS_REPO_BASE}/blob/${EKS_COMMIT}/README.md#step-9--security-scans`,
  },

  'devsecops-on-eks:terraform': {
    projectSlug: 'devsecops-on-eks',
    nodeId: 'terraform',
    actionLabel: 'Inspect Terraform',
    artifactName: 'EKS_TERRAFORM/main.tf',
    artifactType: 'terraform',
    establishes:
      'Provisions `EKS_CLUSTER` and managed node group `Node-cloud` (`t2.medium`, min 1 / desired 1 / max 2) with explicit EKS IAM policy attachments.',
    whyItMatters:
      'Isolating infrastructure provisioning into its own parameterized pipeline prevents application commits from mutating cluster IAM or node groups.',
    excerpt: {
      language: 'hcl',
      startLineNumber: 38,
      highlightLines: [2, 9, 10, 11],
      lines: [
        'resource "aws_eks_cluster" "example" {',
        '  name     = "EKS_CLUSTER"',
        '  role_arn = aws_iam_role.example.arn',
        '  vpc_config { subnet_ids = data.aws_subnets.public.ids }',
        '}',
        '',
        'resource "aws_eks_node_group" "example" {',
        '  cluster_name    = aws_eks_cluster.example.name',
        '  node_group_name = "Node-cloud"',
        '  scaling_config { desired_size = 1  max_size = 2  min_size = 1 }',
        '  instance_types  = ["t2.medium"]',
        '}',
      ],
    },
    sourceRef: 'EKS_TERRAFORM/main.tf (lines 38–98)',
    sourceUrl: `${EKS_REPO_BASE}/blob/${EKS_COMMIT}/EKS_TERRAFORM/main.tf#L38-L98`,
  },

  'devsecops-on-eks:sonarqube': {
    projectSlug: 'devsecops-on-eks',
    nodeId: 'sonarqube',
    actionLabel: 'Inspect quality gate proof',
    artifactName: 'netflix_deployment_proof/3 SonarQube detailed project dashboard.png',
    artifactType: 'proof-capture',
    establishes:
      'Documents the SonarQube static-analysis pass and `/sonarqube-webhook/` gate step configured in the Jenkins pipeline.',
    scopeQualification:
      'The Jenkins pipeline script lives inside the Jenkins job configuration rather than a committed root Jenkinsfile; the README and dashboard capture document the webhook gate.',
    whyItMatters:
      'Provides the single hard quality gate that blocks a failing release before image packaging.',
    sourceRef: 'README.md (Step 8) & SonarQube dashboard capture',
    sourceUrl: `${EKS_REPO_BASE}/blob/${EKS_COMMIT}/netflix_deployment_proof/3%20SonarQube%20detailed%20project%20dashboard.png`,
  },

  'devsecops-on-eks:scans': {
    projectSlug: 'devsecops-on-eks',
    nodeId: 'scans',
    actionLabel: 'Inspect scan evidence',
    artifactName: 'README.md (Security scans)',
    artifactType: 'proof-capture',
    establishes:
      'Records OWASP Dependency-Check and Trivy filesystem scan (`trivy fs .`) outputting `trivyfs.txt` attached to Gmail SMTP alerts.',
    scopeQualification:
      'Configured as audit reporting rather than `--exit-code 1` build blockers in the documented run.',
    whyItMatters:
      'Distinguishes informational vulnerability reporting from enforcing pipeline gates.',
    sourceRef: 'README.md (Steps 9–10)',
    sourceUrl: `${EKS_REPO_BASE}/blob/${EKS_COMMIT}/README.md#step-9--security-scans`,
  },

  'devsecops-on-eks:jenkins': {
    projectSlug: 'devsecops-on-eks',
    nodeId: 'jenkins',
    actionLabel: 'Inspect Jenkins proof',
    artifactName: 'netflix_deployment_proof/1 jenkins 1.png',
    artifactType: 'proof-capture',
    establishes:
      'Shows the multi-stage Jenkins build run connecting GitHub checkout, analysis, Docker build/push, and EKS deployment.',
    whyItMatters:
      'Keeps scoped credentials (`sonar-token`, Docker Hub, `k8s`, SMTP) in Jenkins credential storage rather than source control.',
    sourceRef: 'netflix_deployment_proof/1 jenkins 1.png',
    sourceUrl: `${EKS_REPO_BASE}/blob/${EKS_COMMIT}/netflix_deployment_proof/1%20jenkins%201.png`,
  },

  'devsecops-on-eks:source': {
    projectSlug: 'devsecops-on-eks',
    nodeId: 'source',
    actionLabel: 'Inspect repository state',
    artifactName: 'devsecops-netflix (main)',
    artifactType: 'proof-capture',
    establishes:
      'Commit-pinned source repository containing the Vite React application, `Dockerfile`, `Kubernetes/` manifests, and `EKS_TERRAFORM/` configuration.',
    whyItMatters:
      'Every downstream stage builds from this revision without manual file edits on the cluster.',
    sourceRef: 'Repository commit 1456f35',
    sourceUrl: `${EKS_REPO_BASE}/tree/${EKS_COMMIT}`,
  },

  'devsecops-on-eks:monitoring': {
    projectSlug: 'devsecops-on-eks',
    nodeId: 'monitoring',
    actionLabel: 'Inspect Grafana proof',
    artifactName: 'netflix_deployment_proof/2 grafana health dashboard.png',
    artifactType: 'proof-capture',
    establishes:
      'Captures Grafana metrics collected out-of-band via Prometheus (`:9090`) and Node Exporter (`:9100`, Dashboard 1860; Jenkins Dashboard 9964).',
    whyItMatters:
      'Running telemetry on a separate EC2 host keeps host and CI metrics readable even if build runners stall.',
    sourceRef: 'netflix_deployment_proof/2 grafana health dashboard.png',
    sourceUrl: `${EKS_REPO_BASE}/blob/${EKS_COMMIT}/netflix_deployment_proof/2%20grafana%20health%20dashboard.png`,
  },

  'three-tier-aws:rds': {
    projectSlug: 'three-tier-aws',
    nodeId: 'rds',
    actionLabel: 'Inspect boundary evidence',
    artifactName: 'README.md · Networking & Security Design (with Console Captures)',
    artifactType: 'topology-spec',
    establishes:
      'Documents the isolated database subnets (`192.168.7.0/24`, `192.168.8.0/24`) with no public route and Security Group rule restricting port `3306` exclusively to the App Tier Security Group.',
    scopeQualification:
      'Subnet isolation and Security Group boundaries are established by the VPC/SG design specification and AWS console captures (`Screenshots/`); application code such as `backend/configs/db.js` only shows MySQL connection parameters and cannot establish network isolation.',
    whyItMatters:
      'Ensures neither internet traffic nor the web presentation tier can reach MySQL directly.',
    excerpt: {
      language: 'markdown',
      startLineNumber: 55,
      highlightLines: [5, 8, 9, 10],
      lines: [
        '### Subnets (VPC 192.168.0.0/16)',
        '| Public      | 192.168.1.0/24, 192.168.2.0/24 |',
        '| Web Tier    | 192.168.3.0/24, 192.168.4.0/24 |',
        '| App Tier    | 192.168.5.0/24, 192.168.6.0/24 |',
        '| Database    | 192.168.7.0/24, 192.168.8.0/24 |',
        '',
        '### Security Design (Chained Security Groups)',
        '- Web ALB -> Web Servers -> App ALB -> App Servers -> Database',
        '- Database: Not publicly accessible',
        '- Database: Only accessible from App Tier',
      ],
    },
    sourceRef: 'README.md (Networking & Security Design)',
    sourceUrl: `${AWS_REPO_BASE}/blob/${AWS_COMMIT}/README.md#-networking-design`,
  },

  'three-tier-aws:web': {
    projectSlug: 'three-tier-aws',
    nodeId: 'web',
    actionLabel: 'Inspect NGINX boundary',
    artifactName: 'web-tier-user-data.txt',
    artifactType: 'config',
    establishes:
      'Configures NGINX inside private web subnets to serve `/health` (200 OK), serve the React SPA, and `proxy_pass` `/api/` inward to the private Internal ALB.',
    whyItMatters:
      'Stops public browser traffic at NGINX so Node.js application instances never receive direct internet connections.',
    excerpt: {
      language: 'nginx',
      startLineNumber: 53,
      highlightLines: [6, 10, 12, 13],
      lines: [
        'server {',
        '    listen 80;',
        '    root /usr/share/nginx/html;',
        '',
        '    # Health check endpoint',
        '    location /health {',
        '        return 200 "<!DOCTYPE html><p>Health check endpoint</p>\\n";',
        '    }',
        '',
        '    location / { try_files $uri /index.html; }',
        '',
        '    location /api/ {',
        '        proxy_pass $APP_TIER_ALB_URL;',
        '        proxy_set_header X-Real-IP $remote_addr;',
        '        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;',
        '    }',
        '}',
      ],
    },
    sourceRef: 'web-tier-user-data.txt (lines 53–80)',
    sourceUrl: `${AWS_REPO_BASE}/blob/${AWS_COMMIT}/web-tier-user-data.txt#L53-L80`,
  },

  'three-tier-aws:app': {
    projectSlug: 'three-tier-aws',
    nodeId: 'app',
    actionLabel: 'Inspect buildspec & SSM',
    artifactName: 'backend/buildspec.yml',
    artifactType: 'config',
    establishes:
      'Configures Node.js 20 (`PORT: "3200"`) and resolves `/nodeapp/db/*` settings from AWS SSM Parameter Store during CodeBuild packaging.',
    scopeQualification:
      'Secret resolution runs in CodeBuild; the repository README notes IAM policies can be tightened further toward least privilege.',
    whyItMatters:
      'Avoids committing database credentials into application source control.',
    excerpt: {
      language: 'yaml',
      startLineNumber: 1,
      highlightLines: [5, 6, 7, 8, 9, 10, 11],
      lines: [
        'version: 0.2',
        'env:',
        '  variables:',
        '    NODE_ENV: "production"',
        '    PORT: "3200"',
        '  parameter-store:',
        '    DB_PASSWORD: "/nodeapp/db/password"',
        '    DB_HOST: "/nodeapp/db/hostname"',
        '    DB_PORT: "/nodeapp/db/port"',
        '    DB_USER: "/nodeapp/db/user"',
        '    DB_NAME: "/nodeapp/db/name"',
      ],
    },
    sourceRef: 'backend/buildspec.yml (lines 1–16)',
    sourceUrl: `${AWS_REPO_BASE}/blob/${AWS_COMMIT}/backend/buildspec.yml#L1-L16`,
  },

  'three-tier-aws:external-alb': {
    projectSlug: 'three-tier-aws',
    nodeId: 'external-alb',
    actionLabel: 'Inspect edge evidence',
    artifactName: 'Screenshots/ (VPC, Subnets & ALB Console Captures)',
    artifactType: 'proof-capture',
    establishes:
      'Shows the External ALB placed in public subnets (`192.168.1.0/24`, `192.168.2.0/24`) forwarding to the private Web Tier Auto Scaling Group (`Min 1 / Desired 2 / Max 4`, 70% CPU).',
    whyItMatters:
      'Terminates public ingress at the edge tier while keeping all EC2 compute instances inside private subnets.',
    sourceRef: 'Screenshots/ directory (17 AWS console captures)',
    sourceUrl: `${AWS_REPO_BASE}/tree/${AWS_COMMIT}/Screenshots`,
  },

  'three-tier-aws:internal-alb': {
    projectSlug: 'three-tier-aws',
    nodeId: 'internal-alb',
    actionLabel: 'Inspect internal routing',
    artifactName: 'web-tier-user-data.txt & Security Design',
    artifactType: 'topology-spec',
    establishes:
      'NGINX proxies `/api/` traffic to the private Internal ALB (`internal-application-tier-ASG-...elb.amazonaws.com`), whose Security Group accepts inbound traffic solely from the Web Tier.',
    whyItMatters:
      'Decouples frontend scaling from backend Auto Scaling without exposing an API endpoint publicly.',
    sourceRef: 'web-tier-user-data.txt (line 13 & 73)',
    sourceUrl: `${AWS_REPO_BASE}/blob/${AWS_COMMIT}/web-tier-user-data.txt#L13-L79`,
  },

  'three-tier-aws:ingress': {
    projectSlug: 'three-tier-aws',
    nodeId: 'ingress',
    actionLabel: 'Inspect VPC design',
    artifactName: 'README.md · Networking Design',
    artifactType: 'topology-spec',
    establishes:
      'Defines custom VPC `192.168.0.0/16` with an Internet Gateway attached strictly to the two public subnets and NAT Gateways providing outbound-only updates for private compute tiers.',
    whyItMatters:
      'Prevents inbound internet traffic from bypassing the External ALB.',
    sourceRef: 'README.md (Networking Design)',
    sourceUrl: `${AWS_REPO_BASE}/blob/${AWS_COMMIT}/README.md#-networking-design`,
  },
}

export function getNodeEvidence(
  projectSlug: string,
  nodeId: string | undefined,
): NodeEvidenceRecord | undefined {
  if (!nodeId) return undefined
  return NODE_EVIDENCE[`${projectSlug}:${nodeId}`]
}

const ORDERED_NODE_IDS: Record<'devsecops-on-eks' | 'three-tier-aws', string[]> = {
  'devsecops-on-eks': [
    'source',
    'jenkins',
    'sonarqube',
    'scans',
    'docker',
    'image-scan',
    'eks',
    'terraform',
    'monitoring',
  ],
  'three-tier-aws': ['ingress', 'external-alb', 'web', 'internal-alb', 'app', 'rds'],
}

export function getProjectEvidenceList(
  projectSlug: 'devsecops-on-eks' | 'three-tier-aws' | string,
): NodeEvidenceRecord[] {
  if (projectSlug !== 'devsecops-on-eks' && projectSlug !== 'three-tier-aws') {
    return []
  }
  const orderedIds = ORDERED_NODE_IDS[projectSlug]
  return orderedIds
    .map((id) => NODE_EVIDENCE[`${projectSlug}:${id}`])
    .filter((rec): rec is NodeEvidenceRecord => Boolean(rec))
}

/**
 * Consolidated typed evidence unifying `EVIDENCE_SKILLS`, `TECH_SKILLS`,
 * `NODE_EVIDENCE`, and verified project artifacts with explicit separation
 * between `verified-repo` evidence and `learning-simulation` exercises.
 */
export const CONSOLIDATED_EVIDENCE: readonly EvidenceItem[] = [
  // Verified Repository Evidence — DevSecOps on EKS
  {
    id: 'ev-eks-kubernetes',
    kind: 'verified-repo',
    skill: 'Kubernetes manifests & EKS deployment',
    technologyId: 'kubernetes',
    technologyLabel: 'Kubernetes',
    project: 'devsecops-on-eks',
    projectLabel: 'DevSecOps on EKS',
    implementation:
      'Declared 2-replica `netflix-app` Deployment (`containerPort: 80`) and LoadBalancer Service (`nodePort: 30007`) deployed via `kubectl apply`.',
    artifactLabel: 'Kubernetes/deployment.yml & service.yml',
    diagramLabel: 'Pipeline node: EKS Deployment (`eks`)',
    inspectLabel: 'Inspect evidence',
    sourceUrl: `${EKS_REPO_BASE}/blob/${EKS_COMMIT}/Kubernetes/deployment.yml`,
    caseStudyHref: '/work/devsecops-on-eks?node=eks',
    targetProjectSlug: 'devsecops-on-eks',
    targetNode: 'eks',
  },
  {
    id: 'ev-eks-terraform',
    kind: 'verified-repo',
    skill: 'Terraform EKS & S3 remote state',
    technologyId: 'terraform',
    technologyLabel: 'Terraform',
    project: 'devsecops-on-eks',
    projectLabel: 'DevSecOps on EKS',
    implementation:
      'Provisioned `EKS_CLUSTER`, `Node-cloud` (`t2.medium` min 1 / desired 1 / max 2), and cluster/node IAM policies in a separate parameterized pipeline backed by S3 state in `ap-south-1`.',
    artifactLabel: 'EKS_TERRAFORM/main.tf, backend.tf, provider.tf',
    diagramLabel: 'Pipeline node: Terraform (`terraform`)',
    inspectLabel: 'Inspect evidence',
    sourceUrl: `${EKS_REPO_BASE}/blob/${EKS_COMMIT}/EKS_TERRAFORM/main.tf`,
    caseStudyHref: '/work/devsecops-on-eks?node=terraform',
    targetProjectSlug: 'devsecops-on-eks',
    targetNode: 'terraform',
  },
  {
    id: 'ev-eks-jenkins',
    kind: 'verified-repo',
    skill: 'Jenkins CI orchestration & quality gate',
    technologyId: 'jenkins',
    technologyLabel: 'Jenkins',
    project: 'devsecops-on-eks',
    projectLabel: 'DevSecOps on EKS',
    implementation:
      'Configured declarative Jenkins (`:8080`) connecting GitHub checkout, SonarQube `/sonarqube-webhook/` gating, OWASP/Trivy reports, Docker Hub push, and Gmail SMTP alerts (pipeline lives in Jenkins job config).',
    artifactLabel: 'netflix_deployment_proof/1 jenkins 1.png & README.md',
    diagramLabel: 'Pipeline node: Jenkins CI (`jenkins`)',
    inspectLabel: 'Inspect evidence',
    sourceUrl: NODE_EVIDENCE['devsecops-on-eks:jenkins'].sourceUrl,
    caseStudyHref: '/work/devsecops-on-eks?node=jenkins',
    targetProjectSlug: 'devsecops-on-eks',
    targetNode: 'jenkins',
  },
  {
    id: 'ev-eks-sonarqube-trivy',
    kind: 'verified-repo',
    skill: 'SonarQube gating, OWASP & Trivy scanning',
    technologyId: 'sonarqube',
    technologyLabel: 'SonarQube & Trivy',
    project: 'devsecops-on-eks',
    projectLabel: 'DevSecOps on EKS',
    implementation:
      'Enforced SonarQube Quality Gate over `/sonarqube-webhook/` and generated OWASP Dependency-Check plus Trivy FS (`trivyfs.txt`) and image (`trivyimage.txt`) audit reports.',
    artifactLabel: 'SonarQube dashboard capture & README.md (Steps 8–10)',
    diagramLabel: 'Pipeline nodes: Quality Gate (`sonarqube`) & Scans (`scans`, `image-scan`)',
    inspectLabel: 'Inspect evidence',
    sourceUrl: NODE_EVIDENCE['devsecops-on-eks:sonarqube'].sourceUrl,
    caseStudyHref: '/work/devsecops-on-eks?node=sonarqube',
    targetProjectSlug: 'devsecops-on-eks',
    targetNode: 'sonarqube',
  },
  {
    id: 'ev-eks-docker',
    kind: 'verified-repo',
    skill: 'Multi-stage Alpine container build',
    technologyId: 'docker',
    technologyLabel: 'Docker',
    project: 'devsecops-on-eks',
    projectLabel: 'DevSecOps on EKS',
    implementation:
      'Built Vite React assets inside `node:20-alpine` and copied only `dist/` into `nginx:stable-alpine` on port 80, keeping Node build tools out of the runtime container.',
    artifactLabel: 'Dockerfile (lines 1–16)',
    diagramLabel: 'Pipeline node: Container Build (`docker`)',
    inspectLabel: 'Inspect evidence',
    sourceUrl: NODE_EVIDENCE['devsecops-on-eks:docker'].sourceUrl,
    caseStudyHref: '/work/devsecops-on-eks?node=docker',
    targetProjectSlug: 'devsecops-on-eks',
    targetNode: 'docker',
  },
  {
    id: 'ev-eks-monitoring',
    kind: 'verified-repo',
    skill: 'Prometheus & Grafana out-of-band monitoring',
    technologyId: 'prometheus',
    technologyLabel: 'Prometheus & Grafana',
    project: 'devsecops-on-eks',
    projectLabel: 'DevSecOps on EKS',
    implementation:
      'Deployed Prometheus (`:9090`), Node Exporter (`:9100`), and Grafana (`:3000`, dashboards `1860` and `9964`) on an independent `t2.medium` EC2 host.',
    artifactLabel: 'netflix_deployment_proof/2 grafana health dashboard.png',
    diagramLabel: 'Pipeline node: Out-of-band Telemetry (`monitoring`)',
    inspectLabel: 'Inspect evidence',
    sourceUrl: NODE_EVIDENCE['devsecops-on-eks:monitoring'].sourceUrl,
    caseStudyHref: '/work/devsecops-on-eks?node=monitoring',
    targetProjectSlug: 'devsecops-on-eks',
    targetNode: 'monitoring',
  },

  // Verified Repository Evidence — Three-tier AWS
  {
    id: 'ev-aws-vpc',
    kind: 'verified-repo',
    skill: 'Multi-AZ VPC segmentation & dual ALBs',
    technologyId: 'vpc',
    technologyLabel: 'Amazon VPC',
    project: 'three-tier-aws',
    projectLabel: 'Three-tier AWS',
    implementation:
      'Segmented `192.168.0.0/16` across 2 AZs and 8 `/24` subnets with IGW on public edge (`.1.0`, `.2.0`), NAT Gateways, External ALB, and Internal ALB.',
    artifactLabel: 'README.md (Networking Design) & Screenshots/',
    diagramLabel: 'VPC cutaway: Ingress (`ingress`) & External ALB (`external-alb`)',
    inspectLabel: 'Inspect evidence',
    sourceUrl: NODE_EVIDENCE['three-tier-aws:ingress'].sourceUrl,
    caseStudyHref: '/work/three-tier-aws?node=ingress',
    targetProjectSlug: 'three-tier-aws',
    targetNode: 'ingress',
  },
  {
    id: 'ev-aws-rds-isolation',
    kind: 'verified-repo',
    skill: 'Isolated RDS MySQL & chained Security Groups',
    technologyId: 'rds',
    technologyLabel: 'Amazon RDS',
    project: 'three-tier-aws',
    projectLabel: 'Three-tier AWS',
    implementation:
      'Placed MySQL inside isolated subnets (`192.168.7.0/24`, `192.168.8.0/24`) with zero IGW/NAT route and port `3306` restricted strictly to the App Tier Security Group.',
    artifactLabel: 'README.md · Security Design & Console Captures',
    diagramLabel: 'VPC cutaway: Isolated RDS (`rds`)',
    inspectLabel: 'Inspect evidence',
    sourceUrl: NODE_EVIDENCE['three-tier-aws:rds'].sourceUrl,
    caseStudyHref: '/work/three-tier-aws?node=rds',
    targetProjectSlug: 'three-tier-aws',
    targetNode: 'rds',
  },
  {
    id: 'ev-aws-nginx-web',
    kind: 'verified-repo',
    skill: 'NGINX reverse proxy & EC2 Auto Scaling',
    technologyId: 'ec2',
    technologyLabel: 'EC2 & NGINX',
    project: 'three-tier-aws',
    projectLabel: 'Three-tier AWS',
    implementation:
      'Bootstrapped private NGINX instances (`192.168.3.0/24`, `192.168.4.0/24`) serving `/health`, React SPA, CloudWatch Logs agent, and `/api/` proxy to the Internal ALB.',
    artifactLabel: 'web-tier-user-data.txt & app-tier-user-data.txt',
    diagramLabel: 'VPC cutaway: Web Tier (`web`) & Internal ALB (`internal-alb`)',
    inspectLabel: 'Inspect evidence',
    sourceUrl: NODE_EVIDENCE['three-tier-aws:web'].sourceUrl,
    caseStudyHref: '/work/three-tier-aws?node=web',
    targetProjectSlug: 'three-tier-aws',
    targetNode: 'web',
  },
  {
    id: 'ev-aws-cicd-ssm',
    kind: 'verified-repo',
    skill: 'CodePipeline, CodeBuild, CodeDeploy & SSM',
    technologyId: 'codebuild',
    technologyLabel: 'AWS CI/CD & SSM',
    project: 'three-tier-aws',
    projectLabel: 'Three-tier AWS',
    implementation:
      'Configured decoupled frontend/backend CodePipeline → CodeBuild (`Node 20`, `PORT 3200`) → S3 → CodeDeploy (`appspec.yml`) resolving `/nodeapp/db/*` from SSM Parameter Store.',
    artifactLabel: 'backend/buildspec.yml, frontend/buildspec.yml, appspec.yml',
    diagramLabel: 'VPC cutaway: App Tier (`app`)',
    inspectLabel: 'Inspect evidence',
    sourceUrl: NODE_EVIDENCE['three-tier-aws:app'].sourceUrl,
    caseStudyHref: '/work/three-tier-aws?node=app',
    targetProjectSlug: 'three-tier-aws',
    targetNode: 'app',
  },

  // Verified Systems Study — PGCP-ITISS
  {
    id: 'ev-pgcp-linux',
    kind: 'verified-repo',
    skill: 'Linux administration & network defense',
    technologyId: 'linux',
    technologyLabel: 'Linux & Networking',
    project: 'pgcp-itiss',
    projectLabel: 'PGCP-ITISS · Sunbeam',
    implementation:
      'Hands-on Linux system administration, systemd service control, host firewalling, routing, and Ansible configuration fundamentals in PGCP-ITISS.',
    artifactLabel: 'Education record · Sunbeam Pune (C-DAC)',
    inspectLabel: 'Inspect evidence',
    targetHash: '#education',
  },

  // Learning Simulations — Engineering Lab 2.0 (Explicitly separated from repo evidence)
  {
    id: 'ev-sim-pipeline',
    kind: 'learning-simulation',
    skill: 'CI/CD quality gate failure & recovery simulation',
    technologyId: 'jenkins',
    technologyLabel: 'Jenkins / CI Simulation',
    project: 'engineering-lab',
    projectLabel: 'Engineering Lab 2.0',
    implementation:
      'Browser-local 10-stage pipeline simulation distinguishing enforcing SonarQube Quality Gates from audit scan reports, with fix injection, retry, and K8s deploy handoff.',
    artifactLabel: 'Interactive Simulation · /lab/pipeline',
    diagramLabel: 'Lab: CI/CD Pipeline Simulator',
    inspectLabel: 'Inspect evidence',
    labView: 'pipeline',
    labHref: '/lab/pipeline',
  },
  {
    id: 'ev-sim-kubernetes',
    kind: 'learning-simulation',
    skill: 'Kubernetes scheduling, rolling update & incident drills',
    technologyId: 'kubernetes',
    technologyLabel: 'Kubernetes Simulation',
    project: 'engineering-lab',
    projectLabel: 'Engineering Lab 2.0',
    implementation:
      'Deterministic browser-local cluster modeling replica scaling (0–12), Pending scheduling limits, readiness probes, CrashLoopBackOff/ImagePullBackOff recovery, and rollbacks.',
    artifactLabel: 'Interactive Simulation · /lab/kubernetes',
    diagramLabel: 'Lab: Kubernetes Playground',
    inspectLabel: 'Inspect evidence',
    labView: 'kubernetes',
    labHref: '/lab/kubernetes',
  },
  {
    id: 'ev-sim-monitoring',
    kind: 'learning-simulation',
    skill: 'Telemetry correlation & alert lifecycle simulation',
    technologyId: 'prometheus',
    technologyLabel: 'Monitoring Simulation',
    project: 'engineering-lab',
    projectLabel: 'Engineering Lab 2.0',
    implementation:
      'Deterministic CPU, memory, RPS, latency, and error SVG time-series driven by simulated cluster state with alert acknowledgment vs. auto-resolution.',
    artifactLabel: 'Interactive Simulation · /lab/monitoring',
    diagramLabel: 'Lab: Monitoring Dashboard',
    inspectLabel: 'Inspect evidence',
    labView: 'monitoring',
    labHref: '/lab/monitoring',
  },
  {
    id: 'ev-sim-terraform-arch',
    kind: 'learning-simulation',
    skill: 'VPC failure paths & Terraform resource graph',
    technologyId: 'terraform',
    technologyLabel: 'Terraform & VPC Simulation',
    project: 'engineering-lab',
    projectLabel: 'Engineering Lab 2.0',
    implementation:
      'Side-by-side AWS topology comparison, verified EKS Terraform graph vs. illustrative Three-tier AWS Terraform example, and interactive ALB target failure modeling.',
    artifactLabel: 'Interactive Simulation · /lab/architecture?view=terraform',
    diagramLabel: 'Lab: Architecture Studio & Terraform Visualizer',
    inspectLabel: 'Inspect evidence',
    labView: 'architecture',
    labHref: '/lab/architecture?view=terraform',
  },
] as const

/**
 * Helper to verify that every verified-repo URL in CONSOLIDATED_EVIDENCE and PROJECTS
 * is commit-pinned rather than pointing at mutable `/blob/main/` or `/tree/main/`.
 */
export function findUnpinnedProjectUrls(): string[] {
  const unpinned: string[] = []
  const check = (url: string | undefined) => {
    if (!url) return
    if (url.includes('/blob/main/') || url.includes('/tree/main/')) {
      unpinned.push(url)
    }
  }

  for (const item of CONSOLIDATED_EVIDENCE) {
    check(item.sourceUrl)
  }
  for (const rec of Object.values(NODE_EVIDENCE)) {
    check(rec.sourceUrl)
  }
  for (const proj of PROJECTS) {
    proj.engineeringNote.sources.forEach((s) => check(s.url))
    check(proj.caseStudy.keyDecision.sourceUrl)
    proj.caseStudy.secondaryDecisions.forEach((s) => check(s.sourceUrl))
    proj.caseStudy.evidence.forEach((e) => check(e.sourceUrl))
    proj.adrs.forEach((adr) => adr.supportingEvidence.forEach((s) => check(s.url)))
  }
  return unpinned
}

export { EVIDENCE_SKILLS, TECH_SKILLS }
