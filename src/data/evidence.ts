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

const EKS_COMMIT = '1456f357eb4365960b82e7daefbe50775656fe4d'
const AWS_COMMIT = 'cd9af31fed647460a76e28ce7a2f5fb79549de29'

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
    sourceUrl: `https://github.com/mayurpatil0708/devsecops-netflix/blob/${EKS_COMMIT}/Kubernetes/deployment.yml#L1-L20`,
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
    sourceUrl: `https://github.com/mayurpatil0708/devsecops-netflix/blob/${EKS_COMMIT}/Dockerfile#L1-L16`,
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
    sourceUrl: `https://github.com/mayurpatil0708/devsecops-netflix/blob/${EKS_COMMIT}/README.md#step-9--security-scans`,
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
    sourceUrl: `https://github.com/mayurpatil0708/devsecops-netflix/blob/${EKS_COMMIT}/EKS_TERRAFORM/main.tf#L38-L98`,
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
    sourceUrl: `https://github.com/mayurpatil0708/devsecops-netflix/blob/${EKS_COMMIT}/netflix_deployment_proof/3%20SonarQube%20detailed%20project%20dashboard.png`,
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
    sourceUrl: `https://github.com/mayurpatil0708/devsecops-netflix/blob/${EKS_COMMIT}/README.md#step-9--security-scans`,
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
    sourceUrl: `https://github.com/mayurpatil0708/devsecops-netflix/blob/${EKS_COMMIT}/netflix_deployment_proof/1%20jenkins%201.png`,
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
    sourceUrl: `https://github.com/mayurpatil0708/devsecops-netflix/tree/${EKS_COMMIT}`,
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
    sourceUrl: `https://github.com/mayurpatil0708/devsecops-netflix/blob/${EKS_COMMIT}/netflix_deployment_proof/2%20grafana%20health%20dashboard.png`,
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
    sourceUrl: `https://github.com/mayurpatil0708/Production-Grade-3-Tier-Web-Application-on-AWS-with-Full-CI-CD-Automation/blob/${AWS_COMMIT}/README.md#-networking-design`,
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
    sourceUrl: `https://github.com/mayurpatil0708/Production-Grade-3-Tier-Web-Application-on-AWS-with-Full-CI-CD-Automation/blob/${AWS_COMMIT}/web-tier-user-data.txt#L53-L80`,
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
    sourceUrl: `https://github.com/mayurpatil0708/Production-Grade-3-Tier-Web-Application-on-AWS-with-Full-CI-CD-Automation/blob/${AWS_COMMIT}/backend/buildspec.yml#L1-L16`,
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
    sourceUrl: `https://github.com/mayurpatil0708/Production-Grade-3-Tier-Web-Application-on-AWS-with-Full-CI-CD-Automation/tree/${AWS_COMMIT}/Screenshots`,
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
    sourceUrl: `https://github.com/mayurpatil0708/Production-Grade-3-Tier-Web-Application-on-AWS-with-Full-CI-CD-Automation/blob/${AWS_COMMIT}/web-tier-user-data.txt#L13-L79`,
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
    sourceUrl: `https://github.com/mayurpatil0708/Production-Grade-3-Tier-Web-Application-on-AWS-with-Full-CI-CD-Automation/blob/${AWS_COMMIT}/README.md#-networking-design`,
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
