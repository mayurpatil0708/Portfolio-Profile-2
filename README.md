# Mayur Patil · Cloud & DevOps Portfolio

Interactive Cloud & DevOps engineering portfolio (**"The Living Infrastructure"**) featuring two verified portfolio case studies (**DevSecOps on Amazon EKS** and **Three-Tier AWS Architecture**) alongside **Engineering Lab 2.0**, a suite of eight browser-local infrastructure simulations.

Built with Vite, React 18, TypeScript, Tailwind CSS, Framer Motion, Lucide React, and lazy-loaded Three.js spatial inspection.

## Local Development, Tests & Build

- `npm ci` — Install locked dependencies.
- `npm run dev` — Start the Vite development server.
- `npm run test:lab` — Run Node 24 native TypeScript unit tests across all pure simulation engines (`src/features/lab/__tests__/*.test.ts`).
- `npm run build` — Run TypeScript type checking (`tsc --noEmit`) and build the production bundle (`dist/`).
- `npm run preview` — Inspect the built production output locally.
- `npm run generate:sheet` — Render `/work/three-tier-aws/sheet` in headless Chrome (`google-chrome`) to regenerate the 1-page A4 landscape PDF (`public/Mayur-Patil-Three-Tier-AWS-Architecture.pdf`). After running it, re-run `npm run build` so `dist/` includes the updated PDF.

## Routes

### Portfolio
- `/` — Homepage cover, selected systems (`DevSecOps on EKS`, `Three-tier AWS`), Engineering Lab preview, interactive technology constellation, timeline, education, credentials, and contact.
- `/work/devsecops-on-eks` — Interactive CI/CD pipeline diagram, evidence inspector, guided tour, and Lab links.
- `/work/three-tier-aws` — Interactive Multi-AZ VPC cutaway, request trace, unhealthy-target simulation, lazy-loaded 3D spatial model, evidence inspector, and guided tour.
- `/work/three-tier-aws/sheet` — Printable 1-page A4 landscape architecture sheet with a dedicated readable mobile presentation.

### Engineering Lab 2.0 (Browser-Local Simulations)
All Lab routes are registered in `src/features/lab/shared/labRegistry.ts` and independently code-split via `React.lazy()` inside `src/features/lab/LabRouteShell.tsx`:

- `/lab` — Engineering Lab workspace hub with live shared state summary (`Source → Pipeline → Kubernetes → Monitoring`), Continue Exploring card, favorites, recents, and the 9-scene **From Commit to Recovery** guided journey.
- `/lab/pipeline` — 10-stage CI/CD Pipeline Simulator with 8 failure/recovery scenarios, log inspection, corrective fixes, retries, run comparison, and gated **Deploy to Playground** promotion.
- `/lab/kubernetes` — Kubernetes Playground (`mayur-lab` / `demo` / `web-app`) with worker-node scheduling, replica scaling (`0–12`), pod deletion self-healing, readiness probe failures, rolling updates (`maxSurge` / `maxUnavailable`), rollback, live YAML, events, metrics, and guided challenges.
- `/lab/terminal` — Safe browser-local Linux Terminal with virtual `/home/mayur/` filesystem, text pipelines, portfolio commands, navigation commands (`open <tool>`), and live `kubectl` integration (`get`, `describe`, `scale`, `rollout`, `logs`, `top`).
- `/lab/monitoring` — Deterministic Monitoring Dashboard driven by cluster state with CPU/memory/RPS/latency/error SVG time-series charts, deployment markers, alert acknowledge vs. auto-resolve lifecycle, and JSON/CSV export.
- `/lab/architecture` — Side-by-side Architecture Comparison Studio covering 6 topologies (including verified `three-tier-aws` CIDRs and `eks-kubernetes`), qualitative trade-offs, animated failure scenarios, and handoff to the Cost Estimator.
- `/lab/aws-cost` — Illustrative AWS Cost Estimator with sample pricing rates (`isLivePricing: false`), USD/editable-INR display, formula inspector, A/B preset comparisons, EKS-vs-EC2 double-count protection, and JSON/CSV export.
- `/lab/challenges` — DevOps Challenge Center with 20 state-validated challenges, isolated workspace snapshot/restore sessions, anti-cheat transition tracking, progressive hints, and local progress persistence.
- `/lab/technology` — Interactive Technology Explorer reusing `TECH_CATEGORIES` and `TECH_SKILLS` from `src/data/profile.ts` with relationship map, accessible list view, case study proof links, and related Lab tools.

## Shared Simulation Architecture & Persistence

- **Separate React Contexts (`src/features/lab/shared/SimulationProvider.tsx`)**: Cluster, Pipeline, Monitoring, and Lab metadata contexts are split so frequent ticks do not rerender unrelated panels.
- **Pure Zero-DOM Engines**: Core reducers live under `pipeline/pipelineEngine.ts`, `kubernetes/simulationEngine.ts`, `monitoring/monitoringEngine.ts`, `aws-cost/costEngine.ts`, `architecture/architectureModels.ts`, `challenges/challengeEvaluator.ts`, and `terminal/commandRegistry.ts` using explicit `.ts` relative imports so Node 24 tests run directly without bundlers.
- **Browser-Local Safety**: Zero host shell execution, zero `eval` or `new Function`, zero AWS credentials, and zero live cloud API calls. Terminal paste is strictly inert, and `Ctrl+K` / `Cmd+K` always bubbles to the global Command Palette.
- **Versioned Persistence (`src/features/lab/shared/persistence.ts`)**: Envelope key `mayur-lab-state-v1` migrates schema `v1 → v2` cleanly, validates stored payloads defensively, isolates temporary challenge sessions from saved workspace state, and supports scoped resets. Visiting `/lab` never overwrites `lastOpenedTool`.

## Cost Pricing Assumptions & Maintenance

`src/features/lab/aws-cost/pricingData.ts` ships an **illustrative, local sample pricing ledger** (`isLivePricing: false`). No live AWS Pricing API requests are made at runtime. All estimates are labeled as illustrative sample calculations, USD is primary with an optional editable approximate INR multiplier (default `84`), and official AWS pricing is linked for verification (`https://aws.amazon.com/pricing/`). To refresh sample rates, update `pricingData.ts`, update `dateChecked`, and re-run `npm run test:lab`.

## Authoring Challenges & Adding New Lab Tools

- **Add a Challenge**: Append a typed `ChallengeDefinition` to `CHALLENGE_REGISTRY` in `src/features/lab/challenges/challengeRegistry.ts` and add its transition evaluator branch in `src/features/lab/challenges/challengeEvaluator.ts` plus unit tests in `src/features/lab/__tests__/challenges.test.ts`.
- **Add a Lab Tool**:
  1. Add its ID to `LabView` in `src/types/portfolio.ts`.
  2. Register its route, icon, category, description, and keywords in `LAB_TOOL_REGISTRY` (`src/features/lab/shared/labRegistry.ts`).
  3. Add a `React.lazy()` branch inside `src/features/lab/LabRouteShell.tsx` (navigation, URL parsing, page titles, and Command Palette entries automatically derive from `LAB_TOOL_REGISTRY`).

## Vercel Deployment

Import this repository into Vercel with the project root as the root directory:
- **Framework Preset**: Vite
- **Build Command**: `npm run build`
- **Output Directory**: `dist`
- **SPA Rewrite**: Defined in `vercel.json` so direct visits and refreshes on `/`, `/work/:slug`, `/work/three-tier-aws/sheet`, and every `/lab/*` route serve `index.html`. No environment variables are required.

## Maintaining Portfolio Content

- **Projects, Briefs & Guided Tours**: Edit `PROJECTS` in `src/data/projects.ts` (active verified projects: **DevSecOps on EKS** and **Three-tier AWS**).
- **Profile, Skills, Timeline & Credentials**: Edit `src/data/profile.ts` (`PROFILE`, `EDUCATION`, `EXTRACURRICULAR_ACTIVITIES`, `CREDENTIALS`, `EVIDENCE_SKILLS`, `TECH_CATEGORIES`, `TECH_SKILLS`, and `PORTRAIT_CONFIG`). Note: keep `Right Shift Infotech` exclusively under Extracurricular Activities and keep `AWS Cloud Practitioner Essentials` classified as training.
- **Verified Evidence & Topology**: Edit `src/data/evidence.ts` and `src/data/awsTopology.ts`.
