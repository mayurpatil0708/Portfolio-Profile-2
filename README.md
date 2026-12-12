# Mayur Patil · Cloud & DevOps Portfolio

Run `npm ci` and `npm run dev` to start the Vite development server. Run `npm run build` for TypeScript type checking and the production bundle (`dist/`), and `npm run preview` to inspect the built output locally.

## Vercel Deployment

Import this repository into Vercel with the root directory as the project root:
- **Framework Preset**: Vite
- **Build Command**: `npm run build`
- **Output Directory**: `dist`
- **SPA Rewrite**: Defined in `vercel.json` so direct visits and refreshes on `/work/:slug` (and `?node=...` deep links) serve `index.html`. No environment variables are required.

## Maintaining Content

- **Projects & Résumé Selection**: Edit `PROJECTS` in `src/data/projects.ts` (includes 30-second briefs and engineering notes). `includeInResume` controls résumé/print inclusion independently of website rendering. Current featured projects: **DevSecOps on EKS** and **Three-tier AWS**.
- **Node-Linked Evidence Inspector**: Edit `NODE_EVIDENCE` in `src/data/evidence.ts` to update curated local excerpts, claims, and commit-pinned source links.
- **AWS Topology & One-Page PDF Architecture Sheet**: Normalized topology data lives in `src/data/awsTopology.ts` and powers the printable route `/work/three-tier-aws/sheet`. To regenerate `public/Mayur-Patil-Three-Tier-AWS-Architecture.pdf`, run `npm run build && npm run generate:sheet` and rebuild (`npm run build`) so `dist/` includes the updated PDF.
- **Personal Details, Education, Extracurricular Activities, & Credentials**: Edit `src/data/profile.ts`. Placing a verified current résumé PDF at `public/Mayur-Patil-Resume.pdf` and setting `PROFILE.resumePdfPath = '/Mayur-Patil-Resume.pdf'` enables the secondary résumé download link near Contact.
- **Portrait & Focal Points**: Responsive portrait assets (`480w` and `682w` WebP and JPEG) live in `src/assets/portrait/`, with desktop and mobile focal points tuned in `PORTRAIT_CONFIG` inside `src/data/profile.ts`. Placing `src/portrait.webp` (or `.jpg`, `.jpeg`, `.png`) overrides the bundled portrait automatically on rebuild.
