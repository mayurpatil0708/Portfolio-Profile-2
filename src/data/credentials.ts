export type CredentialPlacement = 'featured' | 'other'
export type CredentialGroup = 'global-certification' | 'aws-training' | 'udemy-course'
export type CredentialTopic =
  | 'Kubernetes and Helm'
  | 'Infrastructure automation'
  | 'Delivery and containers'
  | 'Version control'

export type CredentialClassification =
  | 'Professional Certification'
  | 'Associate Certification'
  | 'Course Completion'

export interface CredentialRecord {
  readonly id: string
  readonly title: string
  readonly issuer: string
  readonly classification: CredentialClassification
  readonly group: CredentialGroup
  readonly placement: CredentialPlacement
  readonly topic?: CredentialTopic
  readonly issuedDate: string
  readonly validUntil?: string
  /** ISO YYYY-MM-DD for calendar-derived expiration status. */
  readonly validUntilIso?: string
  readonly duration?: string
  readonly instructors?: string
  readonly note: string
  /** Privacy-redacted, web-optimized preview stored under public/certificates/. */
  readonly previewImagePath: string
  /** Alt text describing the award, holder, issuer, and dates. */
  readonly previewAlt: string
  /** Optional official badge image (never counted as a separate credential). */
  readonly badgeImagePath?: string
  readonly badgeAlt?: string
  /** Verified source filename in local certificates/ (kept outside public/). */
  readonly sourceFilename: string
}

export const CREDENTIAL_TOPICS_ORDER: readonly CredentialTopic[] = [
  'Kubernetes and Helm',
  'Infrastructure automation',
  'Delivery and containers',
  'Version control',
] as const

export const ALL_CREDENTIALS: readonly CredentialRecord[] = [
  // Featured 1 — Global certification (Professional)
  {
    id: 'oci-2025-developer-professional',
    title: 'Oracle Cloud Infrastructure 2025 Certified Developer Professional',
    issuer: 'Oracle',
    classification: 'Professional Certification',
    group: 'global-certification',
    placement: 'featured',
    issuedDate: 'September 26, 2025',
    validUntil: 'September 26, 2027',
    validUntilIso: '2027-09-26',
    note: 'Cloud-native application architecture, containers, and OCI developer tooling.',
    previewImagePath: '/certificates/oci-developer-professional.webp',
    previewAlt:
      'Oracle University Certificate of Recognition awarded to Mayur Patil for Oracle Cloud Infrastructure 2025 Certified Developer Professional. Issued September 26, 2025. Valid until September 26, 2027. Candidate identifier and signature redacted for privacy.',
    badgeImagePath: '/certificates/oci-developer-badge.webp',
    badgeAlt: 'Oracle Certified Professional 2025 OCI Developer badge',
    sourceFilename: 'Oracle Cloud Infrastructure 2025 Certified Developer Professional.pdf',
  },
  // Featured 2 — Global certification (Associate)
  {
    id: 'oci-2025-foundations-associate',
    title: 'Oracle Cloud Infrastructure 2025 Certified Foundations Associate',
    issuer: 'Oracle',
    classification: 'Associate Certification',
    group: 'global-certification',
    placement: 'featured',
    issuedDate: 'August 24, 2025',
    validUntil: 'August 24, 2027',
    validUntilIso: '2027-08-24',
    note: 'Foundational Oracle Cloud Infrastructure services, networking, compute, security, and governance concepts.',
    previewImagePath: '/certificates/oci-foundations-associate.webp',
    previewAlt:
      'Oracle University Certificate of Recognition awarded to Mayur Patil for Oracle Cloud Infrastructure 2025 Certified Foundations Associate. Issued August 24, 2025. Valid until August 24, 2027. Candidate identifier and signature redacted for privacy.',
    sourceFilename: 'Oracle Certified Foundations Associate.pdf',
  },
  // Featured 3 — AWS training course completion (NOT an exam certification)
  {
    id: 'aws-cloud-practitioner-essentials',
    title: 'AWS Cloud Practitioner Essentials',
    issuer: 'AWS Training and Certification',
    classification: 'Course Completion',
    group: 'aws-training',
    placement: 'featured',
    issuedDate: 'February 16, 2026',
    note: 'Official AWS Training and Certification course completion covering core AWS compute, VPC networking, IAM, storage, and shared-responsibility foundations.',
    previewImagePath: '/certificates/aws-cloud-practitioner-essentials.webp',
    previewAlt:
      'AWS Training and Certification Completion Certificate awarded to Mayur Patil for AWS Cloud Practitioner Essentials. Completed February 16, 2026. Signature redacted for privacy.',
    sourceFilename: 'aws cloud practionor essential.pdf',
  },

  // Other Certificates (10) — Udemy course completions grouped by topic in exact order
  // Kubernetes and Helm (4)
  {
    id: 'udemy-supercourse-advanced-k8s',
    title: 'Supercourse - Ultimate Advanced Kubernetes Bootcamp',
    issuer: 'Udemy',
    classification: 'Course Completion',
    group: 'udemy-course',
    placement: 'other',
    topic: 'Kubernetes and Helm',
    issuedDate: 'Jan. 4, 2026',
    duration: '23.5 total hours',
    instructors: 'Gourav J. Shah, School of Devops',
    note: 'Advanced Kubernetes cluster architecture, operations, and production patterns.',
    previewImagePath: '/certificates/udemy-supercourse-advanced-k8s.webp',
    previewAlt:
      'Udemy Certificate of Completion for Supercourse - Ultimate Advanced Kubernetes Bootcamp awarded to Mayur Patil on Jan. 4, 2026 (23.5 total hours). Certificate number and URL redacted.',
    sourceFilename: 'Supercourse  Ultimate Advanced Kubernetes Bootcamp.pdf',
  },
  {
    id: 'udemy-k8s-beyond-basics',
    title: 'Kubernetes beyond the Basics with hands-on labs',
    issuer: 'Udemy',
    classification: 'Course Completion',
    group: 'udemy-course',
    placement: 'other',
    topic: 'Kubernetes and Helm',
    issuedDate: 'Jan. 4, 2026',
    duration: '4.5 total hours',
    instructors: 'Wissem Khrarib',
    note: 'Hands-on labs covering Kubernetes workloads, networking, storage, and cluster workflows.',
    previewImagePath: '/certificates/udemy-k8s-beyond-basics.webp',
    previewAlt:
      'Udemy Certificate of Completion for Kubernetes beyond the Basics with hands-on labs awarded to Mayur Patil on Jan. 4, 2026 (4.5 total hours). Certificate number and URL redacted.',
    sourceFilename: 'Kubernetes beyond the Basics with hands-on labs.pdf',
  },
  {
    id: 'udemy-k8s-beginners',
    title: 'Kubernetes for absolute beginners',
    issuer: 'Udemy',
    classification: 'Course Completion',
    group: 'udemy-course',
    placement: 'other',
    topic: 'Kubernetes and Helm',
    issuedDate: 'Jan. 4, 2026',
    duration: '2 total hours',
    instructors: 'Wissem Khrarib',
    note: 'Foundational pods, deployments, services, and YAML manifest concepts.',
    previewImagePath: '/certificates/udemy-k8s-beginners.webp',
    previewAlt:
      'Udemy Certificate of Completion for Kubernetes for absolute beginners awarded to Mayur Patil on Jan. 4, 2026 (2 total hours). Certificate number and URL redacted.',
    sourceFilename: 'Kubernetes for absolute beginners.pdf',
  },
  {
    id: 'udemy-helm-beginners',
    title: 'Helm for absolute beginners',
    issuer: 'Udemy',
    classification: 'Course Completion',
    group: 'udemy-course',
    placement: 'other',
    topic: 'Kubernetes and Helm',
    issuedDate: 'Jan. 4, 2026',
    duration: '2 total hours',
    instructors: 'Wissem Khrarib',
    note: 'Kubernetes package templating, chart structure, and release management.',
    previewImagePath: '/certificates/udemy-helm-beginners.webp',
    previewAlt:
      'Udemy Certificate of Completion for Helm for absolute beginners awarded to Mayur Patil on Jan. 4, 2026 (2 total hours). Certificate number and URL redacted.',
    sourceFilename: 'Helm for absolute beginners.pdf',
  },

  // Infrastructure automation (2)
  {
    id: 'udemy-ansible-bootcamp',
    title: 'Ultimate Ansible Bootcamp by School of Devops®',
    issuer: 'Udemy',
    classification: 'Course Completion',
    group: 'udemy-course',
    placement: 'other',
    topic: 'Infrastructure automation',
    issuedDate: 'Jan. 4, 2026',
    duration: '8 total hours',
    instructors: 'School of Devops, Gourav J. Shah',
    note: 'Playbooks, roles, inventories, and idempotent host configuration automation.',
    previewImagePath: '/certificates/udemy-ansible-bootcamp.webp',
    previewAlt:
      'Udemy Certificate of Completion for Ultimate Ansible Bootcamp by School of Devops awarded to Mayur Patil on Jan. 4, 2026 (8 total hours). Certificate number and URL redacted.',
    sourceFilename: 'Ultimate Ansible Bootcamp by School of Devops.pdf',
  },
  {
    id: 'udemy-terraform-beginners',
    title: 'Terraform for absolute beginners',
    issuer: 'Udemy',
    classification: 'Course Completion',
    group: 'udemy-course',
    placement: 'other',
    topic: 'Infrastructure automation',
    issuedDate: 'Jan. 4, 2026',
    duration: '2 total hours',
    instructors: 'Wissem Khrarib',
    note: 'Infrastructure as Code fundamentals: providers, resources, state, and plans.',
    previewImagePath: '/certificates/udemy-terraform-beginners.webp',
    previewAlt:
      'Udemy Certificate of Completion for Terraform for absolute beginners awarded to Mayur Patil on Jan. 4, 2026 (2 total hours). Certificate number and URL redacted.',
    sourceFilename: 'Terraform for absolute beginners.pdf',
  },

  // Delivery and containers (3)
  {
    id: 'udemy-cicd-jenkins-docker',
    title: 'CI/CD with Jenkins and Docker',
    issuer: 'Udemy',
    classification: 'Course Completion',
    group: 'udemy-course',
    placement: 'other',
    topic: 'Delivery and containers',
    issuedDate: 'Jan. 4, 2026',
    duration: '3.5 total hours',
    instructors: 'School of Devops, Gourav J. Shah',
    note: 'Continuous integration pipelines pairing Jenkins automation with Docker container builds.',
    previewImagePath: '/certificates/udemy-cicd-jenkins-docker.webp',
    previewAlt:
      'Udemy Certificate of Completion for CI/CD with Jenkins and Docker awarded to Mayur Patil on Jan. 4, 2026 (3.5 total hours). Certificate number and URL redacted.',
    sourceFilename: 'CICD with Jenkins and Docker.pdf',
  },
  {
    id: 'udemy-docker-deep-dive',
    title: 'Docker Deep Dive: Build, Ship, and Run Containers',
    issuer: 'Udemy',
    classification: 'Course Completion',
    group: 'udemy-course',
    placement: 'other',
    topic: 'Delivery and containers',
    issuedDate: 'Jan. 4, 2026',
    duration: '2.5 total hours',
    instructors: 'Anton Voroniuk, Oleksii Osypenko',
    note: 'Image layering, multi-stage builds, networking, volumes, and container runtime workflows.',
    previewImagePath: '/certificates/udemy-docker-deep-dive.webp',
    previewAlt:
      'Udemy Certificate of Completion for Docker Deep Dive: Build, Ship, and Run Containers awarded to Mayur Patil on Jan. 4, 2026 (2.5 total hours). Certificate number and URL redacted.',
    sourceFilename: 'Docker Deep Dive Build Ship and Run Containers certificate.pdf',
  },
  {
    id: 'udemy-docker-beginners',
    title: 'Docker For Absolute Beginners',
    issuer: 'Udemy',
    classification: 'Course Completion',
    group: 'udemy-course',
    placement: 'other',
    topic: 'Delivery and containers',
    issuedDate: 'Jan. 4, 2026',
    duration: '2 total hours',
    instructors: 'Wissem Khrarib',
    note: 'Foundational containerization, Dockerfiles, registries, and CLI operations.',
    previewImagePath: '/certificates/udemy-docker-beginners.webp',
    previewAlt:
      'Udemy Certificate of Completion for Docker For Absolute Beginners awarded to Mayur Patil on Jan. 4, 2026 (2 total hours). Certificate number and URL redacted.',
    sourceFilename: 'Docker For Absolute Beginners.pdf',
  },

  // Version control (1)
  {
    id: 'udemy-git-gitlab-github',
    title: 'GIT, GitLab, GitHub Fundamentals for Software Developers',
    issuer: 'Udemy',
    classification: 'Course Completion',
    group: 'udemy-course',
    placement: 'other',
    topic: 'Version control',
    issuedDate: 'Jan. 4, 2026',
    duration: '1 total hour',
    instructors: 'MTF Institute of Management, Technology and Finance, Nikolai Priakhin',
    note: 'Git branching, pull requests, and collaboration fundamentals across GitLab and GitHub.',
    previewImagePath: '/certificates/udemy-git-gitlab-github.webp',
    previewAlt:
      'Udemy Certificate of Completion for GIT, GitLab, GitHub Fundamentals for Software Developers awarded to Mayur Patil on Jan. 4, 2026 (1 total hour). Certificate number and URL redacted.',
    sourceFilename: 'GIT  GitLab GitHub Fundamentals for Software Developers.pdf',
  },
] as const

export const FEATURED_CREDENTIALS: readonly CredentialRecord[] = ALL_CREDENTIALS.filter(
  (c) => c.placement === 'featured',
)

export const GLOBAL_CERTIFICATIONS: readonly CredentialRecord[] = ALL_CREDENTIALS.filter(
  (c) => c.group === 'global-certification',
)

export const FEATURED_AWS_TRAINING: readonly CredentialRecord[] = ALL_CREDENTIALS.filter(
  (c) => c.group === 'aws-training',
)

export const OTHER_CREDENTIALS: readonly CredentialRecord[] = ALL_CREDENTIALS.filter(
  (c) => c.placement === 'other',
)

export function isCredentialExpired(
  cred: Pick<CredentialRecord, 'validUntilIso'>,
  now: Date = new Date(),
): boolean {
  if (!cred.validUntilIso) return false
  const todayIso = now.toISOString().slice(0, 10)
  return todayIso > cred.validUntilIso
}

export function formatCredentialsText(): string {
  const lines: string[] = [
    'Certifications & Training',
    '=========================',
    '',
    `Global Certifications (${GLOBAL_CERTIFICATIONS.length})`,
    '-------------------------',
  ]
  GLOBAL_CERTIFICATIONS.forEach((c, idx) => {
    lines.push(`${idx + 1}. ${c.title}`)
    lines.push(`   Issuer:         ${c.issuer}`)
    lines.push(`   Classification: ${c.classification}`)
    lines.push(`   Issued:         ${c.issuedDate}`)
    if (c.validUntil) {
      lines.push(`   Valid until:    ${c.validUntil}${isCredentialExpired(c) ? ' (Expired)' : ''}`)
    }
    lines.push(`   Note:           ${c.note}`)
    lines.push('')
  })

  lines.push(`AWS Training (${FEATURED_AWS_TRAINING.length})`)
  lines.push('---------------')
  FEATURED_AWS_TRAINING.forEach((c) => {
    lines.push(`- ${c.title}`)
    lines.push(`  Issuer:         ${c.issuer}`)
    lines.push(`  Classification: ${c.classification} (training, not an exam certification)`)
    lines.push(`  Completed:      ${c.issuedDate}`)
    lines.push(`  Note:           ${c.note}`)
    lines.push('')
  })

  lines.push(`Other Certificates (${OTHER_CREDENTIALS.length}) — Udemy course completions`)
  lines.push('------------------------------------------------')
  for (const topic of CREDENTIAL_TOPICS_ORDER) {
    const items = OTHER_CREDENTIALS.filter((c) => c.topic === topic)
    if (items.length === 0) continue
    lines.push(`[${topic}]`)
    for (const item of items) {
      lines.push(`  - ${item.title} (${item.issuedDate}${item.duration ? `, ${item.duration}` : ''})`)
    }
  }
  return lines.join('\n')
}
