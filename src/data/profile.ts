import type { TechCategorySpec, TechSkillSpec } from '../types/portfolio'

export interface CredentialEntry {
  issuer: string
  title: string
  classification: 'Professional Certification' | 'Training Credential' | 'Developer Credential'
  date?: string
  note: string
}

export interface EvidenceSkill {
  skill: string
  evidence: string
  targetProjectSlug?: string
  targetNode?: string
  targetHash?: string
  sourceLabel: string
}

export interface SkillGroup {
  category: string
  items: string[]
}

export const PORTRAIT_CONFIG = {
  alt: 'Portrait of Mayur Patil',
  captionName: 'Mayur Patil',
  captionLocation: 'Pune, Maharashtra, India',
  width: 682,
  height: 1024,
  /**
   * Focal points tuned for the supplied formal portrait (682x1024):
   * preserves complete hairline, both eyes, chin, shirt collar, and tie knot
   * inside a vertical 4:5 frame while trimming excess lower torso first.
   */
  desktopFocalPoint: '50% 18%',
  mobileFocalPoint: '50% 14%',
} as const

export const PROFILE = {
  name: 'Mayur Patil',
  role: 'Cloud & DevOps Engineer',
  location: 'Pune, India',
  programmeShort: 'PGCP-ITISS at Sunbeam Pune (C\u2011DAC)',
  heroSummary:
    'I build AWS infrastructure and automate deployments with Terraform, Jenkins and Kubernetes.',
  aboutParagraphs: [
    'I focus on the parts of a system that keep releases predictable: segmented AWS networks, Linux hosts configured through repeatable scripts, and pipelines that check code and images before they reach production.',
    'Through building my EKS delivery pipeline and multi-AZ three-tier AWS setup, I became most interested in how IAM roles, security groups, and build scripts shape system reliability before a line of traffic arrives.',
  ],
  email: 'themayurbhagwatpatil@gmail.com',
  githubUrl: 'https://github.com/mayurpatil0708',
  githubHandle: 'github.com/mayurpatil0708',
  linkedinUrl: 'https://linkedin.com/in/mayur-patil-a0bb5125a',
  linkedinHandle: 'linkedin.com/in/mayur-patil-a0bb5125a',
  /**
   * Expected asset path for a verified, current résumé PDF (`public/Mayur-Patil-Resume.pdf`).
   * Keep `null` until a verified current PDF containing only the active projects and Sunbeam
   * PGCP-ITISS education is placed in `public/`.
   */
  resumePdfPath: null as string | null,
} as const

export const EDUCATION = {
  currentProgramme: {
    period: '2026–Present',
    status: 'Currently pursuing',
    title: 'Post Graduate Certificate Programme in IT Infrastructure, Systems & Security (PGCP-ITISS)',
    institution: 'Sunbeam Pune · C-DAC',
    summary:
      'Focused on Linux administration, computer networking, IT infrastructure, cloud technologies, network security, and system administration.',
  },
  degree: {
    period: '2022–2026',
    title: 'B.E. in Information Technology',
    institution: 'Sinhgad College of Engineering, Pune',
    summary:
      'Undergraduate engineering studies covering operating systems, computer networks, and cloud architecture.',
  },
} as const

export interface ExtracurricularActivity {
  title: string
  organization: string
  period: string
  summary: string
}

export const EXTRACURRICULAR_ACTIVITIES: ExtracurricularActivity[] = [
  {
    title: 'Web Development Internship',
    organization: 'Right Shift Infotech · Pune, Maharashtra',
    period: 'December 2024 – January 2025',
    summary:
      'Built responsive interface components with HTML, CSS, and JavaScript and contributed to frontend improvements.',
  },
]

export const CREDENTIALS: CredentialEntry[] = [
  {
    issuer: 'Oracle',
    title: 'Oracle Cloud Infrastructure 2025 Certified Developer Professional',
    classification: 'Professional Certification',
    date: 'September 2025',
    note: 'Cloud-native application architecture, containers, and OCI developer tooling.',
  },
  {
    issuer: 'Amazon Web Services',
    title: 'AWS Cloud Practitioner Essentials',
    classification: 'Training Credential',
    date: 'January 2026',
    note: 'Core AWS compute, VPC networking, IAM, storage, and shared-responsibility foundations.',
  },
  {
    issuer: 'Postman',
    title: 'Postman API Fundamentals Student Expert',
    classification: 'Developer Credential',
    date: undefined,
    note: 'REST endpoint inspection, request workflows, and automated API testing.',
  },
]

export const EVIDENCE_SKILLS: EvidenceSkill[] = [
  {
    skill: 'Terraform & Amazon EKS',
    evidence: 'Provisioned EKS_CLUSTER, Node-cloud t2.medium worker group, and IAM trust roles with remote S3 state.',
    targetProjectSlug: 'devsecops-on-eks',
    targetNode: 'eks',
    sourceLabel: 'DevSecOps on EKS',
  },
  {
    skill: 'Amazon VPC & Load Balancing',
    evidence: 'Segmented 192.168.0.0/16 across 2 AZs and 8 subnets with external and internal ALBs.',
    targetProjectSlug: 'three-tier-aws',
    targetNode: 'external-alb',
    sourceLabel: 'Three-tier AWS',
  },
  {
    skill: 'Jenkins, SonarQube & Trivy',
    evidence: 'Paired SonarQube webhook quality gating with OWASP dependency and Trivy FS/image scan reports.',
    targetProjectSlug: 'devsecops-on-eks',
    targetNode: 'sonarqube',
    sourceLabel: 'DevSecOps on EKS',
  },
  {
    skill: 'NGINX, Node.js & SSM',
    evidence: 'Configured NGINX reverse proxy user-data and SSM Parameter Store resolution inside CodeBuild.',
    targetProjectSlug: 'three-tier-aws',
    targetNode: 'web',
    sourceLabel: 'Three-tier AWS',
  },
  {
    skill: 'Linux & Network Defense',
    evidence: 'Hands-on Linux administration, systemd services, firewalling, and network troubleshooting.',
    targetHash: '#education',
    sourceLabel: 'PGCP-ITISS · Sunbeam',
  },
]

export const SKILL_GROUPS: SkillGroup[] = [
  {
    category: 'Cloud & Network',
    items: ['AWS VPC', 'EC2', 'ALB', 'Auto Scaling', 'EKS', 'RDS', 'S3', 'IAM', 'SSM Parameter Store', 'OCI'],
  },
  {
    category: 'Containers & Delivery',
    items: ['Docker', 'Kubernetes', 'Jenkins', 'AWS CodePipeline', 'CodeBuild', 'CodeDeploy'],
  },
  {
    category: 'IaC, Security & Telemetry',
    items: ['Terraform', 'SonarQube', 'Trivy', 'OWASP Dependency-Check', 'Prometheus', 'Grafana', 'CloudWatch'],
  },
  {
    category: 'Systems & Languages',
    items: ['Linux', 'Bash', 'JavaScript', 'Node.js', 'React', 'Java', 'C++'],
  },
]

export const TECH_CATEGORIES: TechCategorySpec[] = [
  {
    id: 'cloud-infrastructure',
    label: 'Cloud Infrastructure',
    accent: 'steel',
    skills: ['aws', 'ec2', 'vpc', 'iam', 's3', 'rds', 'eks', 'cloudwatch'],
  },
  {
    id: 'devops-automation',
    label: 'DevOps and Automation',
    accent: 'signal',
    skills: ['jenkins', 'terraform', 'ansible', 'github', 'aws-codepipeline', 'codebuild', 'codedeploy'],
  },
  {
    id: 'containers',
    label: 'Containers',
    accent: 'signal',
    skills: ['docker', 'kubernetes'],
  },
  {
    id: 'security-monitoring',
    label: 'Security and Monitoring',
    accent: 'healthy',
    skills: ['sonarqube', 'trivy', 'owasp-dependency-check', 'prometheus', 'grafana'],
  },
  {
    id: 'systems',
    label: 'Systems',
    accent: 'steel',
    skills: ['linux', 'bash', 'networking', 'system-administration'],
  },
  {
    id: 'programming',
    label: 'Programming',
    accent: 'signal',
    skills: ['java', 'javascript', 'typescript', 'react', 'nodejs'],
  },
]

export const TECH_SKILLS: TechSkillSpec[] = [
  // Cloud Infrastructure (8)
  {
    id: 'aws',
    label: 'AWS',
    categoryId: 'cloud-infrastructure',
    fallbackGlyph: 'cloud',
    evidence: 'Primary cloud platform across both production architectures and AWS Cloud Practitioner Essentials training.',
    sourceLabel: 'Three-tier AWS',
    targetProjectSlug: 'three-tier-aws',
    targetNode: 'ingress',
    connections: ['ec2', 'vpc', 'iam', 's3', 'rds', 'eks', 'cloudwatch', 'aws-codepipeline'],
  },
  {
    id: 'ec2',
    label: 'EC2',
    categoryId: 'cloud-infrastructure',
    fallbackGlyph: 'server',
    evidence: 'Auto Scaling web and app compute tiers (Min 1 / Desired 2 / Max 4) plus dedicated Jenkins and monitoring t2.medium hosts.',
    sourceLabel: 'Three-tier AWS',
    targetProjectSlug: 'three-tier-aws',
    targetNode: 'web',
    connections: ['aws', 'vpc', 'cloudwatch', 'codedeploy', 'linux'],
  },
  {
    id: 'vpc',
    label: 'VPC',
    categoryId: 'cloud-infrastructure',
    fallbackGlyph: 'network',
    evidence: 'Segmented custom VPC 192.168.0.0/16 across 2 Availability Zones and 8 /24 subnets with IGW and NAT Gateways.',
    sourceLabel: 'Three-tier AWS',
    targetProjectSlug: 'three-tier-aws',
    targetNode: 'ingress',
    connections: ['aws', 'ec2', 'rds', 'networking'],
  },
  {
    id: 'iam',
    label: 'IAM',
    categoryId: 'cloud-infrastructure',
    fallbackGlyph: 'shield',
    evidence: 'Configured EKS cluster/node IAM roles (AmazonEKSClusterPolicy, AmazonEKSWorkerNodePolicy) and CodePipeline service roles.',
    sourceLabel: 'DevSecOps on EKS',
    targetProjectSlug: 'devsecops-on-eks',
    targetNode: 'terraform',
    connections: ['aws', 'eks', 's3', 'terraform', 'codebuild'],
  },
  {
    id: 's3',
    label: 'S3',
    categoryId: 'cloud-infrastructure',
    fallbackGlyph: 'database',
    evidence: 'Remote Terraform state backend in ap-south-1 (EKS_TERRAFORM/backend.tf) and CodePipeline artifact storage.',
    sourceLabel: 'DevSecOps on EKS',
    targetProjectSlug: 'devsecops-on-eks',
    targetNode: 'terraform',
    connections: ['aws', 'terraform', 'iam', 'aws-codepipeline', 'codebuild'],
  },
  {
    id: 'rds',
    label: 'RDS',
    categoryId: 'cloud-infrastructure',
    fallbackGlyph: 'database',
    evidence: 'Isolated Amazon RDS MySQL inside 192.168.7.0/24 and 192.168.8.0/24 accepting port 3306 strictly from the App Tier SG.',
    sourceLabel: 'Three-tier AWS',
    targetProjectSlug: 'three-tier-aws',
    targetNode: 'rds',
    connections: ['aws', 'vpc', 'nodejs', 'codebuild'],
  },
  {
    id: 'eks',
    label: 'EKS',
    categoryId: 'cloud-infrastructure',
    fallbackGlyph: 'box',
    evidence: 'Provisioned EKS_CLUSTER and Node-cloud t2.medium worker group via Terraform to host the 2-replica netflix-app deployment.',
    sourceLabel: 'DevSecOps on EKS',
    targetProjectSlug: 'devsecops-on-eks',
    targetNode: 'eks',
    connections: ['aws', 'iam', 'kubernetes', 'terraform', 'docker'],
  },
  {
    id: 'cloudwatch',
    label: 'CloudWatch',
    categoryId: 'cloud-infrastructure',
    fallbackGlyph: 'terminal',
    evidence: 'Installed amazon-cloudwatch-agent in web-tier-user-data.txt and app-tier-user-data.txt for centralized EC2 log shipping.',
    sourceLabel: 'Three-tier AWS',
    targetProjectSlug: 'three-tier-aws',
    targetNode: 'web',
    connections: ['aws', 'ec2', 'prometheus', 'grafana'],
  },

  // DevOps and Automation (7)
  {
    id: 'jenkins',
    label: 'Jenkins',
    categoryId: 'devops-automation',
    iconSlug: 'jenkins',
    fallbackGlyph: 'server',
    evidence: 'Declarative Jenkins CI (:8080) orchestrating GitHub checkout, SonarQube webhook gating, OWASP/Trivy scans, Docker push, and kubectl apply.',
    sourceLabel: 'DevSecOps on EKS',
    targetProjectSlug: 'devsecops-on-eks',
    targetNode: 'jenkins',
    connections: ['github', 'sonarqube', 'trivy', 'owasp-dependency-check', 'docker', 'kubernetes', 'grafana'],
  },
  {
    id: 'terraform',
    label: 'Terraform',
    categoryId: 'devops-automation',
    iconSlug: 'terraform',
    fallbackGlyph: 'box',
    evidence: 'Authored EKS_TERRAFORM/ (main.tf, backend.tf, provider.tf) with remote S3 state in an isolated apply/destroy pipeline.',
    sourceLabel: 'DevSecOps on EKS',
    targetProjectSlug: 'devsecops-on-eks',
    targetNode: 'terraform',
    connections: ['eks', 'iam', 's3', 'aws'],
  },
  {
    id: 'ansible',
    label: 'Ansible',
    categoryId: 'devops-automation',
    iconSlug: 'ansible',
    fallbackGlyph: 'terminal',
    evidence: 'Studied configuration automation, repeatable host provisioning, and infrastructure management workflows under PGCP-ITISS.',
    sourceLabel: 'PGCP-ITISS · Sunbeam',
    targetHash: '#education',
    connections: ['linux', 'bash', 'system-administration'],
  },
  {
    id: 'github',
    label: 'GitHub',
    categoryId: 'devops-automation',
    iconSlug: 'github',
    fallbackGlyph: 'code',
    evidence: 'Source revision origin for both devsecops-netflix and Production-Grade-3-Tier-Web-Application-on-AWS pipelines.',
    sourceLabel: 'DevSecOps on EKS',
    targetProjectSlug: 'devsecops-on-eks',
    targetNode: 'source',
    connections: ['jenkins', 'aws-codepipeline', 'terraform'],
  },
  {
    id: 'aws-codepipeline',
    label: 'AWS CodePipeline',
    categoryId: 'devops-automation',
    fallbackGlyph: 'cloud',
    evidence: 'Orchestrated independent frontend and backend AWS CodePipeline release pipelines from GitHub through S3 to EC2 Auto Scaling.',
    sourceLabel: 'Three-tier AWS',
    targetProjectSlug: 'three-tier-aws',
    targetNode: 'app',
    connections: ['aws', 'github', 'codebuild', 'codedeploy', 's3'],
  },
  {
    id: 'codebuild',
    label: 'CodeBuild',
    categoryId: 'devops-automation',
    fallbackGlyph: 'server',
    evidence: 'Authored frontend/buildspec.yml and backend/buildspec.yml resolving /nodeapp/db/* parameters from SSM Parameter Store.',
    sourceLabel: 'Three-tier AWS',
    targetProjectSlug: 'three-tier-aws',
    targetNode: 'app',
    connections: ['aws-codepipeline', 's3', 'iam', 'rds', 'nodejs', 'react'],
  },
  {
    id: 'codedeploy',
    label: 'CodeDeploy',
    categoryId: 'devops-automation',
    fallbackGlyph: 'server',
    evidence: 'Configured appspec.yml and lifecycle hooks (restart_nginx.sh, start_server.sh) for rolling updates onto private Web and App ASGs.',
    sourceLabel: 'Three-tier AWS',
    targetProjectSlug: 'three-tier-aws',
    targetNode: 'web',
    connections: ['aws-codepipeline', 'ec2', 'bash', 'linux'],
  },

  // Containers (2)
  {
    id: 'docker',
    label: 'Docker',
    categoryId: 'containers',
    iconSlug: 'docker',
    fallbackGlyph: 'box',
    evidence: 'Two-stage Dockerfile compiling Vite React inside node:20-alpine and serving dist/ from nginx:stable-alpine via Docker Hub.',
    sourceLabel: 'DevSecOps on EKS',
    targetProjectSlug: 'devsecops-on-eks',
    targetNode: 'docker',
    connections: ['jenkins', 'kubernetes', 'eks', 'trivy', 'react'],
  },
  {
    id: 'kubernetes',
    label: 'Kubernetes',
    categoryId: 'containers',
    iconSlug: 'kubernetes',
    fallbackGlyph: 'box',
    evidence: 'Defined Kubernetes/deployment.yml (2 replicas, port 80) and service.yml (LoadBalancer, nodePort 30007) applied via kubectl.',
    sourceLabel: 'DevSecOps on EKS',
    targetProjectSlug: 'devsecops-on-eks',
    targetNode: 'eks',
    connections: ['docker', 'eks', 'jenkins', 'prometheus'],
  },

  // Security and Monitoring (5)
  {
    id: 'sonarqube',
    label: 'SonarQube',
    categoryId: 'security-monitoring',
    iconSlug: 'sonarqubeserver',
    fallbackGlyph: 'shield',
    evidence: 'Configured enforcing static analysis and /sonarqube-webhook/ Quality Gate blocking failing builds before Docker packaging.',
    sourceLabel: 'DevSecOps on EKS',
    targetProjectSlug: 'devsecops-on-eks',
    targetNode: 'sonarqube',
    connections: ['jenkins', 'owasp-dependency-check', 'trivy'],
  },
  {
    id: 'trivy',
    label: 'Trivy',
    categoryId: 'security-monitoring',
    iconSlug: 'trivy',
    fallbackGlyph: 'shield',
    evidence: 'Executed filesystem (trivy fs .) and container image (trivy image) vulnerability scans generating trivyfs.txt and trivyimage.txt.',
    sourceLabel: 'DevSecOps on EKS',
    targetProjectSlug: 'devsecops-on-eks',
    targetNode: 'image-scan',
    connections: ['jenkins', 'docker', 'sonarqube', 'owasp-dependency-check'],
  },
  {
    id: 'owasp-dependency-check',
    label: 'OWASP Dependency-Check',
    categoryId: 'security-monitoring',
    iconSlug: 'dependencycheck',
    fallbackGlyph: 'shield',
    evidence: 'Integrated OWASP Dependency-Check inside Jenkins security scan stages to audit third-party package vulnerabilities.',
    sourceLabel: 'DevSecOps on EKS',
    targetProjectSlug: 'devsecops-on-eks',
    targetNode: 'scans',
    connections: ['jenkins', 'sonarqube', 'trivy'],
  },
  {
    id: 'prometheus',
    label: 'Prometheus',
    categoryId: 'security-monitoring',
    iconSlug: 'prometheus',
    fallbackGlyph: 'terminal',
    evidence: 'Deployed Prometheus (:9090) and Node Exporter (:9100) on an independent t2.medium EC2 host for out-of-band metrics scraping.',
    sourceLabel: 'DevSecOps on EKS',
    targetProjectSlug: 'devsecops-on-eks',
    targetNode: 'monitoring',
    connections: ['grafana', 'kubernetes', 'cloudwatch', 'linux'],
  },
  {
    id: 'grafana',
    label: 'Grafana',
    categoryId: 'security-monitoring',
    iconSlug: 'grafana',
    fallbackGlyph: 'terminal',
    evidence: 'Configured Grafana (:3000) with Node Exporter Dashboard 1860 and Jenkins Pipeline Dashboard 9964.',
    sourceLabel: 'DevSecOps on EKS',
    targetProjectSlug: 'devsecops-on-eks',
    targetNode: 'monitoring',
    connections: ['prometheus', 'jenkins', 'cloudwatch'],
  },

  // Systems (4)
  {
    id: 'linux',
    label: 'Linux',
    categoryId: 'systems',
    iconSlug: 'linux',
    fallbackGlyph: 'terminal',
    evidence: 'Linux administration, systemd service supervision, firewalling, and EC2 host setup across AWS projects and PGCP-ITISS.',
    sourceLabel: 'PGCP-ITISS · Sunbeam',
    targetHash: '#education',
    connections: ['bash', 'networking', 'system-administration', 'ansible', 'ec2', 'codedeploy', 'prometheus'],
  },
  {
    id: 'bash',
    label: 'Bash',
    categoryId: 'systems',
    iconSlug: 'gnubash',
    fallbackGlyph: 'terminal',
    evidence: 'Authored EC2 bootstrap user-data scripts (web-tier-user-data.txt, app-tier-user-data.txt) and CodeDeploy shell hooks.',
    sourceLabel: 'Three-tier AWS',
    targetProjectSlug: 'three-tier-aws',
    targetNode: 'web',
    connections: ['linux', 'codedeploy', 'ansible', 'system-administration'],
  },
  {
    id: 'networking',
    label: 'Networking',
    categoryId: 'systems',
    fallbackGlyph: 'network',
    evidence: 'CIDR subnetting (192.168.0.0/16), route tables, NAT/IGW gateways, chained Security Groups, and PGCP-ITISS network security.',
    sourceLabel: 'Three-tier AWS',
    targetProjectSlug: 'three-tier-aws',
    targetNode: 'ingress',
    connections: ['vpc', 'linux', 'system-administration'],
  },
  {
    id: 'system-administration',
    label: 'System administration',
    categoryId: 'systems',
    fallbackGlyph: 'server',
    evidence: 'Host configuration, routing and firewall rules, service supervision, and secure deployment focus in PGCP-ITISS at Sunbeam Pune.',
    sourceLabel: 'PGCP-ITISS · Sunbeam',
    targetHash: '#education',
    connections: ['linux', 'bash', 'networking', 'ansible'],
  },

  // Programming (5)
  {
    id: 'java',
    label: 'Java',
    categoryId: 'programming',
    iconSlug: 'openjdk',
    fallbackGlyph: 'code',
    evidence: 'JDK 17 runtime configured in Jenkins CI tooling and undergraduate object-oriented systems coursework.',
    sourceLabel: 'DevSecOps on EKS',
    targetProjectSlug: 'devsecops-on-eks',
    targetNode: 'jenkins',
    connections: ['javascript', 'typescript', 'jenkins'],
  },
  {
    id: 'javascript',
    label: 'JavaScript',
    categoryId: 'programming',
    iconSlug: 'javascript',
    fallbackGlyph: 'code',
    evidence: 'Used across the Three-tier AWS Node.js/Express API tier, Vite React builds, and Right Shift Infotech UI components.',
    sourceLabel: 'Three-tier AWS',
    targetProjectSlug: 'three-tier-aws',
    targetNode: 'app',
    connections: ['typescript', 'react', 'nodejs', 'java'],
  },
  {
    id: 'typescript',
    label: 'TypeScript',
    categoryId: 'programming',
    iconSlug: 'typescript',
    fallbackGlyph: 'code',
    evidence: 'Typed interactive system diagrams, deterministic failure simulation, and portfolio architecture.',
    sourceLabel: 'Selected Systems',
    targetHash: '#work',
    connections: ['javascript', 'react', 'nodejs', 'java'],
  },
  {
    id: 'react',
    label: 'React',
    categoryId: 'programming',
    iconSlug: 'react',
    fallbackGlyph: 'code',
    evidence: 'Vite React SPA packaged into nginx:stable-alpine on EKS and deployed to the NGINX Web Tier on AWS.',
    sourceLabel: 'DevSecOps on EKS',
    targetProjectSlug: 'devsecops-on-eks',
    targetNode: 'docker',
    connections: ['javascript', 'typescript', 'docker', 'codebuild'],
  },
  {
    id: 'nodejs',
    label: 'Node.js',
    categoryId: 'programming',
    iconSlug: 'nodedotjs',
    fallbackGlyph: 'code',
    evidence: 'Node.js 20 Express API tier (:3200) reading SSM DB parameters on AWS and node:20-alpine builder stage in Docker.',
    sourceLabel: 'Three-tier AWS',
    targetProjectSlug: 'three-tier-aws',
    targetNode: 'app',
    connections: ['javascript', 'typescript', 'codebuild', 'rds'],
  },
]
