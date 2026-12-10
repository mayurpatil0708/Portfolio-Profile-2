export type DiagramType = 'pipeline' | 'vpc-section'

export interface HighlightedDecision {
  claim: string
  figureLocation: string
  explanation: string
  sourceRef: string
  sourceUrl: string
  focusNode: string
}

export interface SecondaryDetail {
  title: string
  detail: string
  sourceRef: string
  sourceUrl: string
}

export interface EvidenceArtifact {
  label: string
  detail: string
  sourceUrl: string
}

export interface ProjectRecord {
  slug: string
  title: string
  category: string
  includeInResume: boolean
  diagramType: DiagramType
  leadSentence: string
  architectureCaption: string
  diagramAltText: string
  repoUrl: string
  caseStudy: {
    summary: string
    problem: string
    personalBuild: string[]
    keyDecision: HighlightedDecision
    secondaryDecisions: SecondaryDetail[]
    evidence: EvidenceArtifact[]
    fullToolchain: string[]
  }
}

export const PROJECTS: ProjectRecord[] = [
  {
    slug: 'devsecops-on-eks',
    title: 'DevSecOps on EKS',
    category: 'Release pipeline',
    includeInResume: true,
    diagramType: 'pipeline',
    leadSentence:
      'I wired a Jenkins pipeline on AWS to check source quality, package an Alpine Nginx container, and roll the workload onto an Amazon EKS cluster.',
    architectureCaption:
      'Jenkins orchestrates GitHub checkout, a SonarQube Quality Gate, OWASP and Trivy vulnerability reports, multi-stage Docker build, and kubectl apply onto a Terraform-provisioned EKS cluster, while a separate EC2 host collects Prometheus and Grafana telemetry.',
    diagramAltText:
      'Pipeline illustration showing a continuous vermilion path from GitHub commit through Jenkins CI, SonarQube Quality Gate, Docker container build, and Amazon EKS workload. Separate branches depict OWASP Dependency-Check and Trivy filesystem/image reports plus out-of-band Prometheus and Grafana monitoring.',
    repoUrl: 'https://github.com/mayurpatil0708/devsecops-netflix',
    caseStudy: {
      summary:
        'An end-to-end containerized delivery setup separating Terraform EKS provisioning from Jenkins build stages, quality gating, vulnerability reporting, and Prometheus/Grafana telemetry.',
      problem:
        'Pushing application changes straight into container registries skips static quality checks, dependency audits, and runtime image inspection—while bundling EKS cluster creation into every application CI run risks unintended infrastructure mutations.',
      personalBuild: [
        'Authored the Terraform configuration under EKS_TERRAFORM/ (`main.tf`, `backend.tf`, `provider.tf`) to provision `EKS_CLUSTER`, the `Node-cloud` node group (`t2.medium`, min 1 / desired 1 / max 2), and dedicated IAM roles with S3 remote state in `ap-south-1`.',
        'Configured a declarative Jenkins pipeline (`:8080`) connecting GitHub checkout, SonarQube static analysis over `/sonarqube-webhook/`, OWASP Dependency-Check and Trivy filesystem reporting (`trivy fs .`), a two-stage `Dockerfile` (`node:20-alpine` into `nginx:stable-alpine`), Docker Hub push, Trivy image reporting, and `kubectl apply` using `Kubernetes/deployment.yml` and `service.yml`.',
        'Set up an independent monitoring EC2 host (`t2.medium`) running Prometheus (`:9090`), Node Exporter (`:9100`, Dashboard 1860), and Grafana (`:3000`, Jenkins Dashboard 9964), alongside Gmail SMTP build notifications attaching `trivyfs.txt` and `trivyimage.txt`.',
      ],
      keyDecision: {
        claim: 'Decouple EKS infrastructure provisioning from every application release',
        figureLocation: 'Right-hand EKS Deployment stage & Terraform Provisioner branch in the pipeline diagram',
        explanation:
          'Terraform runs in its own parameterized pipeline (`apply` / `destroy`) backed by remote S3 state rather than inside every application commit pipeline. That prevents CI builds from accidentally modifying cluster networking or IAM roles while keeping `kubectl apply` focused strictly on deploying the 2-replica `netflix-app` manifest.',
        sourceRef: 'EKS_TERRAFORM/main.tf & backend.tf',
        sourceUrl: 'https://github.com/mayurpatil0708/devsecops-netflix/blob/main/EKS_TERRAFORM/main.tf',
        focusNode: 'eks',
      },
      secondaryDecisions: [
        {
          title: 'SonarQube enforces a Quality Gate; OWASP and Trivy produce scan reports',
          detail:
            'SonarQube checks static analysis over `/sonarqube-webhook/` as a Quality Gate, while OWASP Dependency-Check and Trivy (`trivy fs .`, `trivy image`) write audit outputs (`trivyfs.txt`, `trivyimage.txt`) attached to Gmail SMTP build alerts rather than acting as hard `--exit-code 1` blockers in the documented setup.',
          sourceRef: 'README.md (Steps 8–10)',
          sourceUrl: 'https://github.com/mayurpatil0708/devsecops-netflix/blob/main/README.md#step-8--ci-pipeline-build--quality-gate',
        },
        {
          title: 'Two-stage Alpine Nginx Dockerfile',
          detail:
            'Builds the Vite React bundle inside `node:20-alpine` with `TMDB_V3_API_KEY` and copies only `dist/` into `nginx:stable-alpine`, leaving Node build tools out of the runtime pod.',
          sourceRef: 'Dockerfile (lines 1–16)',
          sourceUrl: 'https://github.com/mayurpatil0708/devsecops-netflix/blob/main/Dockerfile',
        },
        {
          title: 'Out-of-band monitoring EC2 host',
          detail:
            'Running Prometheus and Grafana on a dedicated `t2.medium` host keeps server CPU/memory and Jenkins pipeline telemetry readable even if build jobs fail or saturate the CI runner.',
          sourceRef: '2 grafana health dashboard.png',
          sourceUrl: 'https://github.com/mayurpatil0708/devsecops-netflix/blob/main/netflix_deployment_proof/2%20grafana%20health%20dashboard.png',
        },
      ],
      evidence: [
        {
          label: 'EKS_TERRAFORM/main.tf & backend.tf',
          detail: 'Terraform resource definitions for `EKS_CLUSTER`, `Node-cloud`, IAM roles (`AmazonEKSClusterPolicy`, `AmazonEKSWorkerNodePolicy`, `AmazonEKS_CNI_Policy`), and S3 backend.',
          sourceUrl: 'https://github.com/mayurpatil0708/devsecops-netflix/tree/main/EKS_TERRAFORM',
        },
        {
          label: 'Kubernetes/deployment.yml & service.yml',
          detail: '2-replica Deployment (`netflix-app`) listening on containerPort 80 behind a `LoadBalancer` Service (`nodePort: 30007`).',
          sourceUrl: 'https://github.com/mayurpatil0708/devsecops-netflix/blob/main/Kubernetes/deployment.yml',
        },
        {
          label: 'Dockerfile',
          detail: 'Multi-stage `node:20-alpine` builder into `nginx:stable-alpine` serving `/usr/share/nginx/html`.',
          sourceUrl: 'https://github.com/mayurpatil0708/devsecops-netflix/blob/main/Dockerfile',
        },
        {
          label: 'netflix_deployment_proof/ (5 captures)',
          detail: 'Captured screenshots for Jenkins stages, SonarQube dashboard, Terraform EKS build, running EKS pods/services, and Grafana health metrics. (The Jenkins pipeline configuration lives in Jenkins rather than a committed root Jenkinsfile.)',
          sourceUrl: 'https://github.com/mayurpatil0708/devsecops-netflix/tree/main/netflix_deployment_proof',
        },
      ],
      fullToolchain: [
        'Jenkins (Declarative Pipeline)',
        'Terraform (S3 Remote State)',
        'AWS EKS & EC2',
        'Docker & Docker Hub',
        'SonarQube (/sonarqube-webhook/)',
        'OWASP Dependency-Check',
        'Trivy (FS & Image Scan)',
        'Kubernetes (kubectl)',
        'Prometheus & Node Exporter',
        'Grafana (IDs 1860 & 9964)',
        'Gmail SMTP Email Extension',
      ],
    },
  },
  {
    slug: 'three-tier-aws',
    title: 'Three-tier AWS',
    category: 'Cloud architecture',
    includeInResume: true,
    diagramType: 'vpc-section',
    leadSentence:
      'I segmented a custom AWS VPC across two Availability Zones so public traffic stops at the external load balancer while application servers and RDS sit in private subnets.',
    architectureCaption:
      'Custom VPC (192.168.0.0/16) across AZ-A and AZ-B separating public load balancers from NGINX web instances, internal ALB routing, Node.js workers, and an isolated MySQL RDS tier.',
    diagramAltText:
      'Full-width AWS VPC 192.168.0.0/16 cutaway spanning Availability Zone A and Availability Zone B, tracing the user request from Internet through External ALB, private NGINX Web Tier, Internal ALB, private Node.js App Tier, and isolated Amazon RDS MySQL.',
    repoUrl: 'https://github.com/mayurpatil0708/Production-Grade-3-Tier-Web-Application-on-AWS-with-Full-CI-CD-Automation',
    caseStudy: {
      summary:
        'A multi-AZ three-tier AWS network and CI/CD layout isolating React/NGINX presentation, Node.js/Express application logic, and MySQL persistence behind dual load balancers and Security Group chaining.',
      problem:
        'Deploying full-stack web apps into flat public subnets exposes backend APIs and databases to direct internet scanning, creates single-AZ failure points, and often leaves database credentials inside committed `.env` files.',
      personalBuild: [
        'Partitioned a `192.168.0.0/16` VPC into 8 `/24` subnets across two Availability Zones: public edge (`192.168.1.0/24`, `192.168.2.0/24`), private NGINX web tier (`192.168.3.0/24`, `192.168.4.0/24`), private Node.js app tier (`192.168.5.0/24`, `192.168.6.0/24`), and isolated RDS MySQL (`192.168.7.0/24`, `192.168.8.0/24`).',
        'Wrote EC2 bootstrap scripts (`web-tier-user-data.txt` and `app-tier-user-data.txt`) configuring NGINX reverse proxying (`/api/` → Internal ALB DNS), `amazon-cloudwatch-agent` log collection, and CodeDeploy agents inside Auto Scaling Groups (`min 1 / desired 2 / max 4`, 70% CPU Target Tracking policy).',
        'Configured separate frontend and backend AWS CodePipeline → CodeBuild (`frontend/buildspec.yml`, `backend/buildspec.yml`) → private S3 artifact → CodeDeploy workflows resolving `/nodeapp/db/*` settings from SSM Parameter Store.',
      ],
      keyDecision: {
        claim: 'Isolate private compute and RDS behind dual Application Load Balancers and chained Security Groups',
        figureLocation: 'External ALB → Web Tier → Internal ALB → App Tier → Isolated RDS request path in the VPC cutaway',
        explanation:
          'Only the External ALB sits in internet-routed public subnets. NGINX forwards `/api/` traffic to a private Internal ALB, Node.js workers accept requests strictly from that Internal ALB Security Group, and RDS accepts port 3306 traffic strictly from the App Tier inside isolated subnets with no Internet Gateway or NAT route.',
        sourceRef: 'web-tier-user-data.txt & README.md',
        sourceUrl: 'https://github.com/mayurpatil0708/Production-Grade-3-Tier-Web-Application-on-AWS-with-Full-CI-CD-Automation/blob/main/web-tier-user-data.txt',
        focusNode: 'external-alb',
      },
      secondaryDecisions: [
        {
          title: 'SSM Parameter Store resolution inside backend CodeBuild',
          detail:
            '`backend/buildspec.yml` resolves `/nodeapp/db/hostname`, `port`, `user`, `name`, and `password` from SSM Parameter Store at build packaging time. (The repository README notes IAM permissions can be tightened further toward least privilege.)',
          sourceRef: 'backend/buildspec.yml',
          sourceUrl: 'https://github.com/mayurpatil0708/Production-Grade-3-Tier-Web-Application-on-AWS-with-Full-CI-CD-Automation/blob/main/backend/buildspec.yml',
        },
        {
          title: 'Independent frontend and backend CodeDeploy rollouts',
          detail:
            'Decoupled `frontend/buildspec.yml` and `backend/buildspec.yml` specs package `appspec.yml` and lifecycle hooks (`restart_nginx.sh`, `start_server.sh`) separately so UI updates do not restart the API tier unnecessarily.',
          sourceRef: 'frontend/buildspec.yml & appspec.yml',
          sourceUrl: 'https://github.com/mayurpatil0708/Production-Grade-3-Tier-Web-Application-on-AWS-with-Full-CI-CD-Automation/blob/main/frontend/buildspec.yml',
        },
      ],
      evidence: [
        {
          label: 'web-tier-user-data.txt & app-tier-user-data.txt',
          detail: 'EC2 bootstrap scripts installing NGINX (`/api/` proxy to Internal ALB), CloudWatch Log agent configuration, and CodeDeploy agent setup.',
          sourceUrl: 'https://github.com/mayurpatil0708/Production-Grade-3-Tier-Web-Application-on-AWS-with-Full-CI-CD-Automation/blob/main/web-tier-user-data.txt',
        },
        {
          label: 'backend/buildspec.yml & configs/db.js',
          detail: 'Node.js 20 build specification fetching `/nodeapp/db/*` from SSM Parameter Store for Express (`PORT 3200`) and RDS MySQL (`3306`).',
          sourceUrl: 'https://github.com/mayurpatil0708/Production-Grade-3-Tier-Web-Application-on-AWS-with-Full-CI-CD-Automation/blob/main/backend/buildspec.yml',
        },
        {
          label: 'frontend/buildspec.yml & scripts/',
          detail: 'React Vite build specification copying `appspec.yml` and `restart_nginx.sh` for CodeDeploy onto Web Tier ASG.',
          sourceUrl: 'https://github.com/mayurpatil0708/Production-Grade-3-Tier-Web-Application-on-AWS-with-Full-CI-CD-Automation/blob/main/frontend/buildspec.yml',
        },
        {
          label: 'Screenshots/ (17 AWS Console Captures)',
          detail: 'AWS console captures showing VPC subnets, route tables, NAT Gateway, External/Internal ALBs, ASG scaling policies, RDS isolation, SSM Parameter Store, and CodePipeline runs.',
          sourceUrl: 'https://github.com/mayurpatil0708/Production-Grade-3-Tier-Web-Application-on-AWS-with-Full-CI-CD-Automation/tree/main/Screenshots',
        },
      ],
      fullToolchain: [
        'Amazon VPC (192.168.0.0/16 · 8 Subnets)',
        'External & Internal ALB',
        'EC2 Auto Scaling (Min 1 / Desired 2 / Max 4 · 70% CPU)',
        'NGINX Reverse Proxy',
        'Node.js & Express (:3200)',
        'Amazon RDS MySQL (:3306)',
        'NAT Gateway & Internet Gateway',
        'AWS CodePipeline, CodeBuild & CodeDeploy',
        'SSM Parameter Store (/nodeapp/db/*)',
        'Amazon S3 & CloudWatch Logs',
      ],
    },
  },
]

export function getResumeProjects(): ProjectRecord[] {
  return PROJECTS.filter((p) => p.includeInResume)
}

export function getProjectBySlug(slug: string | undefined): ProjectRecord | undefined {
  if (!slug) return undefined
  return PROJECTS.find((p) => p.slug === slug)
}

export function getOtherProject(slug: string): ProjectRecord {
  return PROJECTS.find((p) => p.slug !== slug) ?? PROJECTS[0]
}
