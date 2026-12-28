# Mayur Patil · Cloud & DevOps Portfolio

Interactive Cloud & DevOps engineering portfolio (**"The Living Infrastructure"**) built with Vite, React, TypeScript, Tailwind CSS, Framer Motion, and lazy-loaded Three.js spatial inspection.

## Local Development & Build

- `npm ci` — Install locked dependencies.
- `npm run dev` — Start the Vite development server.
- `npm run build` — Run TypeScript type checking (`tsc --noEmit`) and build the production bundle (`dist/`).
- `npm run preview` — Inspect the built production output locally.
- `npm run generate:sheet` — Render `/work/three-tier-aws/sheet` in headless Chrome (`google-chrome`) to regenerate the 1-page A4 landscape PDF (`public/Mayur-Patil-Three-Tier-AWS-Architecture.pdf`). After running `npm run generate:sheet`, run `npm run build` so `dist/` includes the updated PDF.

## Vercel Deployment

Import this repository into Vercel with the project root as the root directory:
- **Framework Preset**: Vite
- **Build Command**: `npm run build`
- **Output Directory**: `dist`
- **SPA Rewrite**: Defined in `vercel.json` so direct visits and browser refreshes on `/work/:slug`, `/work/three-tier-aws/sheet`, and `?node=` / `?mode=` / `?tour=` deep links serve `index.html`. No environment variables are required.

## Maintaining Content

- **Shared TypeScript Contracts**: Edit `src/types/portfolio.ts` for route state (`RouteState`), theme preferences, guided tour steps, technology constellation types, 3D spatial model props, and component interfaces.
- **Projects, Briefs & Guided Tours**: Edit `PROJECTS` in `src/data/projects.ts` (30-second briefs, 7-step `guidedTour` sequences, engineering notes, and case study details). `includeInResume` controls résumé/print inclusion independently of website rendering. Active featured projects: **DevSecOps on EKS** and **Three-tier AWS**.
- **Personal Details, Technology Constellation, Timeline & Credentials**: Edit `src/data/profile.ts` (`PROFILE`, `EDUCATION`, `EXTRACURRICULAR_ACTIVITIES`, `CREDENTIALS`, `EVIDENCE_SKILLS`, `TECH_CATEGORIES`, `TECH_SKILLS`, and `PORTRAIT_CONFIG`). Placing a verified current résumé PDF at `public/Mayur-Patil-Resume.pdf` and setting `PROFILE.resumePdfPath = '/Mayur-Patil-Resume.pdf'` enables the résumé download link in the Contact section.
- **Node-Linked Evidence Explorer**: Edit `NODE_EVIDENCE` and `getProjectEvidenceList()` in `src/data/evidence.ts` to update syntax-highlighted configuration excerpts, claims, and commit-pinned GitHub source links.
- **AWS Topology & One-Page PDF Architecture Sheet**: Normalized VPC/ALB/subnet topology data lives in `src/data/awsTopology.ts` and powers both the interactive AWS cutaway and the printable `/work/three-tier-aws/sheet` route.
- **3D Spatial Model Configuration**: Edit `CLOUD_LAYERS`, `CAMERA_PRESETS`, `RESTING_ROTATION`, `INSPECTION_POSES`, and `ROTATION_BOUNDS` in `src/components/hero/modelConfig.ts`.
- **Portrait & Focal Points**: Responsive portrait assets (`480w` and `682w` WebP and JPEG) live in `src/assets/portrait/`, with desktop and mobile focal points configured in `PORTRAIT_CONFIG` inside `src/data/profile.ts`. Placing `src/portrait.webp` (or `.jpg`, `.jpeg`, `.png`) overrides the bundled portrait automatically on rebuild.
