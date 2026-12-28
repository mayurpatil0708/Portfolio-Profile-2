import type { GuidedTourStep } from '../types/portfolio'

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

export interface ProjectBrief {
  whatIBuilt: string
  personalContribution: string
  proofLabel: string
  proofNode: string
  proofHref: string
}

export interface EngineeringNote {
  anchorId: string
  title: string
  paragraphs: string[]
  relatedNode: string
  relatedNodeLabel: string
  sources: Array<{ label: string; url: string }>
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
  brief: ProjectBrief
  engineeringNote: EngineeringNote
  guidedTour: GuidedTourStep[]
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
    brief: {
      whatIBuilt:
        'A Jenkins CI/CD release pipeline packaging a React app into a two-stage Alpine Nginx container and deploying it onto Amazon EKS.',
      personalContribution:
        'Separated `EKS_TERRAFORM/` provisioning from Jenkins app stages, wired SonarQube gating, OWASP/Trivy reports, and out-of-band Prometheus/Grafana monitoring.',
      proofLabel: 'Inspect Kubernetes/deployment.yml',
      proofNode: 'eks',
      proofHref: '/work/devsecops-on-eks?node=eks',
    },
    guidedTour: [
      {
        stepNumber: 1,
        title: 'Commit trigger & source revision',
        summary:
          'Pushing to the main branch in devsecops-netflix initiates workspace checkout so every downstream build and scan derives from a single Git revision.',
        targetNode: 'source',
        openEvidence: false,
        scrollTarget: 'diagram',
      },
      {
        stepNumber: 2,
        title: 'Jenkins CI orchestration',
        summary:
          'Jenkins (:8080) coordinates JDK 17, NodeJS tooling, and scoped credentials (sonar-token, docker, k8s, mail) stored outside Git.',
        targetNode: 'jenkins',
        openEvidence: true,
        scrollTarget: 'diagram',
      },
      {
        stepNumber: 3,
        title: 'Enforcing SonarQube Quality Gate',
        summary:
          'SonarQube static analysis blocks on /sonarqube-webhook/—the single hard gate configured to halt a failing release before container packaging.',
        targetNode: 'sonarqube',
        openEvidence: true,
        scrollTarget: 'diagram',
      },
      {
        stepNumber: 4,
        title: 'Two-stage Alpine container packaging',
        summary:
          'Dockerfile compiles the Vite React bundle in node:20-alpine and copies only dist/ into nginx:stable-alpine before pushing to Docker Hub.',
        targetNode: 'docker',
        openEvidence: true,
        scrollTarget: 'diagram',
      },
      {
        stepNumber: 5,
        title: 'Container image inspection (Trivy)',
        summary:
          'Trivy scans the built runtime image (trivy image) and emits trivyimage.txt alongside OWASP/Trivy FS reports for audit visibility.',
        targetNode: 'image-scan',
        openEvidence: true,
        scrollTarget: 'diagram',
      },
      {
        stepNumber: 6,
        title: 'Decoupled Terraform cluster provisioning',
        summary:
          'EKS_TERRAFORM/ runs in its own parameterized pipeline with S3 remote state, keeping ordinary app commits away from cluster IAM and node-group mutations.',
        targetNode: 'terraform',
        openEvidence: true,
        scrollTarget: 'note',
      },
      {
        stepNumber: 7,
        title: 'EKS rollout & out-of-band telemetry',
        summary:
          'kubectl apply rolls out 2 netflix-app replicas onto EKS_CLUSTER while an independent t2.medium EC2 host tracks Prometheus (:9090) and Grafana (:3000) metrics.',
        targetNode: 'eks',
        openEvidence: true,
        scrollTarget: 'diagram',
      },
    ],
    engineeringNote: {
      anchorId: 'engineering-note',
      title: 'Why I separated cluster provisioning from application releases',
      paragraphs: [
        'In this repository, `EKS_TERRAFORM/` runs inside its own parameterized Jenkins pipeline (`apply` / `destroy`) backed by remote S3 state, whereas every application commit triggers checkout, SonarQube `/sonarqube-webhook/` gating, OWASP and Trivy scan reports, the two-stage Docker build, and `kubectl apply` against `Kubernetes/deployment.yml`.',
        'Separating the two lifecycles makes cluster IAM roles (`AmazonEKSClusterPolicy`, `AmazonEKSWorkerNodePolicy`) and the `Node-cloud` `t2.medium` worker group safer to govern because ordinary frontend commits never invoke `terraform apply`. It also clarifies failure attribution: CI checks either pass the quality gate and ship a container or halt without risking cluster state.',
        'The trade-off is maintaining two pipelines and remembering to provision the cluster before running application deployments, which is manageable here because cluster topology changes far less frequently than application code.',
      ],
      relatedNode: 'terraform',
      relatedNodeLabel: 'Terraform provisioner node',
      sources: [
        {
          label: 'EKS_TERRAFORM/main.tf',
          url: 'https://github.com/mayurpatil0708/devsecops-netflix/blob/1456f357eb4365960b82e7daefbe50775656fe4d/EKS_TERRAFORM/main.tf',
        },
        {
          label: 'Kubernetes/deployment.yml',
          url: 'https://github.com/mayurpatil0708/devsecops-netflix/blob/1456f357eb4365960b82e7daefbe50775656fe4d/Kubernetes/deployment.yml',
        },
        {
          label: 'README.md (CI & Quality Gate)',
          url: 'https://github.com/mayurpatil0708/devsecops-netflix/blob/1456f357eb4365960b82e7daefbe50775656fe4d/README.md#step-8--ci-pipeline-build--quality-gate',
        },
      ],
    },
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
    brief: {
      whatIBuilt:
        'A multi-AZ three-tier AWS VPC (`192.168.0.0/16`) isolating NGINX web servers, Node.js API workers, and RDS MySQL behind dual load balancers.',
      personalContribution:
        'Segmented 8 `/24` subnets across two AZs, wrote EC2 bootstrap/NGINX proxy scripts (`web-tier-user-data.txt`), and wired SSM-backed CodePipeline/CodeDeploy flows.',
      proofLabel: 'Inspect RDS & subnet boundary',
      proofNode: 'rds',
      proofHref: '/work/three-tier-aws?node=rds',
    },
    guidedTour: [
      {
        stepNumber: 1,
        title: 'Custom VPC & multi-AZ segmentation',
        summary:
          'VPC 192.168.0.0/16 is divided into 8 /24 subnets across AZ-A and AZ-B, attaching the Internet Gateway strictly to public edge subnets.',
        targetNode: 'ingress',
        awsMode: 'infra',
        openEvidence: true,
        scrollTarget: 'diagram',
      },
      {
        stepNumber: 2,
        title: 'Public edge: External Application Load Balancer',
        summary:
          'Only the External ALB sits in internet-routed public subnets (192.168.1.0/24, 192.168.2.0/24), forwarding browser requests into private compute tiers.',
        targetNode: 'external-alb',
        awsMode: 'request',
        openEvidence: true,
        scrollTarget: 'diagram',
      },
      {
        stepNumber: 3,
        title: 'Private NGINX Web Tier',
        summary:
          'Auto-scaled NGINX instances in private subnets (192.168.3.0/24, 192.168.4.0/24) serve the React bundle, /health, and proxy /api/ calls inward.',
        targetNode: 'web',
        awsMode: 'request',
        openEvidence: true,
        scrollTarget: 'diagram',
      },
      {
        stepNumber: 4,
        title: 'Internal ALB chained Security Group',
        summary:
          'The private Internal ALB accepts inbound API traffic exclusively from the Web Tier Security Group so Node.js instances stay unreachable from the internet.',
        targetNode: 'internal-alb',
        awsMode: 'request',
        openEvidence: true,
        scrollTarget: 'diagram',
      },
      {
        stepNumber: 5,
        title: 'Node.js App Tier & SSM Parameter Store',
        summary:
          'Private Express workers (:3200) run inside 192.168.5.0/24 and 192.168.6.0/24, packaged via CodeBuild resolving /nodeapp/db/* from SSM Parameter Store.',
        targetNode: 'app',
        awsMode: 'infra',
        openEvidence: true,
        scrollTarget: 'diagram',
      },
      {
        stepNumber: 6,
        title: 'Isolated Amazon RDS MySQL boundary',
        summary:
          'RDS sits inside 192.168.7.0/24 and 192.168.8.0/24 with zero IGW or NAT Gateway route, allowing port 3306 strictly from the App Tier Security Group.',
        targetNode: 'rds',
        awsMode: 'infra',
        openEvidence: true,
        scrollTarget: 'note',
      },
      {
        stepNumber: 7,
        title: 'Interactive ALB failure simulation',
        summary:
          'Switch to Simulation mode to mark Target A or B unhealthy and observe deterministic browser-local routing exclusion and recovery.',
        targetNode: 'external-alb',
        awsMode: 'simulate',
        openEvidence: false,
        scrollTarget: 'diagram',
      },
    ],
    engineeringNote: {
      anchorId: 'engineering-note',
      title: 'Why I kept the database outside the public request path',
      paragraphs: [
        'Only the External ALB sits in the internet-routed public subnets (`192.168.1.0/24`, `192.168.2.0/24`). Incoming browser requests stop at private NGINX web instances (`192.168.3.0/24`, `192.168.4.0/24`), which forward `/api/` calls inward to a private Internal ALB that reaches the Node.js Express tier (`192.168.5.0/24`, `192.168.6.0/24`).',
        'Amazon RDS MySQL resides in dedicated database subnets (`192.168.7.0/24`, `192.168.8.0/24`) with no public accessibility and a Security Group allowing port `3306` exclusively from the App Tier. That boundary is established by the VPC subnet/Security Group design and AWS console captures (`Screenshots/`), whereas application files such as `backend/configs/db.js` only demonstrate client connection configuration.',
        'The trade-off is extra hop configuration—an Internal ALB DNS target in NGINX and NAT Gateways for private outbound updates—in exchange for removing direct database reachability from the public edge.',
      ],
      relatedNode: 'rds',
      relatedNodeLabel: 'Isolated RDS boundary node',
      sources: [
        {
          label: 'README.md (Networking & Security Design)',
          url: 'https://github.com/mayurpatil0708/Production-Grade-3-Tier-Web-Application-on-AWS-with-Full-CI-CD-Automation/blob/cd9af31fed647460a76e28ce7a2f5fb79549de29/README.md#-networking-design',
        },
        {
          label: 'web-tier-user-data.txt',
          url: 'https://github.com/mayurpatil0708/Production-Grade-3-Tier-Web-Application-on-AWS-with-Full-CI-CD-Automation/blob/cd9af31fed647460a76e28ce7a2f5fb79549de29/web-tier-user-data.txt#L53-L80',
        },
        {
          label: 'Screenshots/ (VPC & ALB captures)',
          url: 'https://github.com/mayurpatil0708/Production-Grade-3-Tier-Web-Application-on-AWS-with-Full-CI-CD-Automation/tree/cd9af31fed647460a76e28ce7a2f5fb79549de29/Screenshots',
        },
      ],
    },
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
