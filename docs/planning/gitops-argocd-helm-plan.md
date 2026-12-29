# GitOps Continuous Delivery Plan: Argo CD, Helm, Kubernetes & GitHub Actions

> **Status:** Planning / Unpublished Draft (not published on portfolio or indexed in `sitemap.xml`)  
> **Draft Reference:** `src/data/unpublishedProjects.ts` (`UNPUBLISHED_GITOPS_DRAFT`, `published: false`)

---

## 1. Purpose & Boundary

This planning document defines the architecture, repository layout, promotion workflow, rollback mechanics, and evidence verification gates required before a **GitOps with Argo CD & Helm** project can be published as a verified portfolio case study.

Unlike push-based `kubectl apply` inside Jenkins, the planned architecture separates **CI (Build & Scan)** in GitHub Actions from **CD (Reconcile & Drift Control)** in Argo CD.

---

## 2. Repository Structure

Split application source and declarative deployment state into two repositories (or strictly isolated branches/directories with separate permissions):

```text
app-repo/
├── .github/workflows/ci.yml       # Lint, test, Trivy scan, build, push immutable SHA tag, open GitOps PR
├── Dockerfile                     # Multi-stage non-root runtime image
└── src/                           # Application source code

gitops-config-repo/
├── charts/
│   └── web-app/
│       ├── Chart.yaml
│       ├── values.yaml            # Shared defaults (probes, securityContext, resource requests/limits)
│       ├── values-dev.yaml        # Dev image tag & replica count
│       ├── values-staging.yaml    # Staging overrides
│       └── values-prod.yaml       # Prod HPA/PDB, ingress, immutable image tag
├── argocd/
│   ├── project.yaml               # AppProject RBAC & allowed namespaces/repos
│   ├── app-dev.yaml               # Auto-sync + selfHeal + prune for dev
│   ├── app-staging.yaml           # Auto-sync for staging
│   └── app-prod.yaml              # Manual sync or protected PR promotion for prod
└── README.md
```

---

## 3. CI Build & Immutable Image Versioning (GitHub Actions)

1. Trigger on push / pull request to `main` in `app-repo`.
2. Run unit tests and static checks.
3. Build container image tagged strictly with immutable Git SHA (`ghcr.io/<owner>/<app>:sha-<shortsha>`) and OCI metadata labels — **never** `:latest`.
4. Scan built image with Trivy (`--exit-code 1` on unaccepted `CRITICAL`/`HIGH` vulnerabilities).
5. Push signed/scanned image to container registry (`GHCR` or `ECR`).
6. Open or update a pull request in `gitops-config-repo` updating `image.tag` in `charts/web-app/values-dev.yaml` (using `yq` or `kustomize edit` / Helm values update).

---

## 4. Helm Chart Values & Environment Promotion

- **`values.yaml` (Base Contract):**
  - Enforces non-root `securityContext`, dropped Linux capabilities, `readOnlyRootFilesystem` where supported.
  - Defines `readinessProbe`, `livenessProbe`, and explicit CPU/memory `requests` and `limits`.
  - Parameterizes `replicaCount`, `image.repository`, `image.tag`, `service`, and `ingress`.
- **Promotion Flow (`dev → staging → prod`):**
  - Automated CI updates `values-dev.yaml` via PR.
  - Promotion to `values-staging.yaml` and `values-prod.yaml` happens exclusively via reviewed Git pull requests copying the verified `sha-<shortsha>` tag.
  - No CI runner holds `kubeconfig` or cluster-admin credentials for production clusters.

---

## 5. Argo CD GitOps Sync & Drift Detection

- **Pull-Based Reconciliation:** Argo CD runs inside the target cluster and polls/receives webhooks from `gitops-config-repo`.
- **Sync Policy (`dev` / `staging`):**
  - `automated.prune: true` — removes orphaned Kubernetes objects deleted from Git.
  - `automated.selfHeal: true` — reverts manual `kubectl edit` or `kubectl scale` drift back to declared Git state.
  - `syncOptions: [CreateNamespace=true]`
- **Sync Policy (`prod`):**
  - Drift detection remains continuously active (`OutOfSync` alert), with controlled sync window or manual sync approval after PR merge.
- **Sync Waves & Hooks:** Optional `argocd.argoproj.io/sync-wave` annotations for schema migrations (`PreSync`) before Deployment rollout.

---

## 6. Health Checks & Verification Signals

- Kubernetes `readinessProbe` (`/health`) gates Service endpoint membership so unhealthy pods never receive traffic.
- Argo CD tracks built-in Deployment/ReplicaSet/Pod health until `Progressing` completes and `Healthy` + `Synced` statuses converge.
- Out-of-band Prometheus metrics (`argocd_app_info`, `kube_deployment_status_replicas_available`) surface sync failures and degraded workloads.

---

## 7. Automated & Manual Rollback Strategy

1. **Git-Native Rollback (Primary):** `git revert <bad-promotion-commit>` in `gitops-config-repo` restores the previous immutable `image.tag` and chart values, keeping Git history and cluster state aligned without disabling `selfHeal`.
2. **Argo CD History Rollback (Emergency):** `argocd app rollback <app-name> <revision>` (requires temporarily pausing auto-sync if `selfHeal` is enabled, followed immediately by a matching Git revert).
3. **Helm Revision Inspection:** `helm history` / rendered manifest diff verification prior to re-enabling auto-sync.

---

## 8. Pre-Merge & Runtime Validation Checklist

- [ ] `helm lint charts/web-app -f charts/web-app/values-dev.yaml` passes with 0 warnings/errors
- [ ] `helm template` output passes schema validation (`kubeconform` / `kubectl apply --dry-run=server`)
- [ ] Zero `:latest` image tags anywhere in `values-*.yaml` or rendered manifests
- [ ] Readiness and liveness probes verified on running pods
- [ ] Drift test verified: manual `kubectl scale` in `dev` is automatically reconciled by Argo CD `selfHeal`
- [ ] Rollback test verified: reverting `values-*.yaml` tag restores previous healthy ReplicaSet

---

## 9. Evidence Verification Checklist Before Publishing to Portfolio

**Do not flip `published: true` or move this draft into `src/data/projects.ts` until ALL items below exist in public, commit-pinned repositories:**

1. [ ] Public GitHub repository URL(s) exist with verified commit SHA pinning (`<40-char-sha>`).
2. [ ] Committed `.github/workflows/ci.yml` showing immutable tag generation and scan step.
3. [ ] Committed Helm chart (`Chart.yaml`, `templates/*.yaml`, `values-*.yaml`) with probes & resource bounds.
4. [ ] Committed Argo CD `Application` / `AppProject` manifests showing sync policy and `selfHeal`.
5. [ ] Verifiable proof captures (Argo CD `Synced`/`Healthy` UI or CLI status, drift reconciliation log, and rollback verification) committed under a proof directory.
6. [ ] At least 2 Architecture Decision Records (ADRs) documenting trade-offs and known limits from real execution.
