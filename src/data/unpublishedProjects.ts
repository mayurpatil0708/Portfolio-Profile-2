/**
 * Private / unpublished project drafts.
 * IMPORTANT: Never import this module from `src/data/projects.ts`, `App.tsx`,
 * `WorkIndex.tsx`, `CommandPalette.tsx`, or `scripts/generate-seo.mjs` until
 * verified repository artifacts exist and the entry is ready to publish.
 */

export interface UnpublishedProjectDraft {
  slug: string
  title: string
  category: string
  published: false
  status: 'Planning / Draft'
  planningDocPath: string
  stack: string[]
  summary: string
  intendedProblem: string
  verificationCriteria: string[]
}

export const UNPUBLISHED_GITOPS_DRAFT: UnpublishedProjectDraft = {
  slug: 'gitops-argocd-helm',
  title: 'GitOps Continuous Delivery with Argo CD & Helm',
  category: 'GitOps & Kubernetes delivery',
  published: false,
  status: 'Planning / Draft',
  planningDocPath: 'docs/planning/gitops-argocd-helm-plan.md',
  stack: ['Argo CD', 'Helm', 'Kubernetes', 'GitHub Actions'],
  summary:
    'Planned GitOps delivery workflow pairing GitHub Actions CI immutable image builds with Helm chart environment promotion and Argo CD reconciliation.',
  intendedProblem:
    'Eliminate imperative `kubectl apply` scripts from CI runners by making a dedicated Git configuration repository the single source of truth for Kubernetes cluster state and drift detection.',
  verificationCriteria: [
    'Public source and GitOps config repositories committed with pinned revision links',
    'Verified Helm chart (`Chart.yaml`, `values-*.yaml`) passing `helm lint` and template validation',
    'Immutable image tag promotion (`sha-<short>`) via automated PR without `:latest` tags',
    'Documented Argo CD Application sync, self-heal drift test, and rollback proof captures',
  ],
}
