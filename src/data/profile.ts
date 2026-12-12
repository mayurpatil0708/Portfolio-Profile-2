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
    'I build the infrastructure that takes an application from commit to deployment.',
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
    status: 'Currently pursuing',
    title: 'Post Graduate Certificate Programme in IT Infrastructure, Systems & Security (PGCP-ITISS)',
    institution: 'Sunbeam Pune · C-DAC',
    summary:
      'Focused on Linux administration, networking, cloud infrastructure, and network defense, including host configuration, routing and firewall rules, service supervision, and secure system deployment.',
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
