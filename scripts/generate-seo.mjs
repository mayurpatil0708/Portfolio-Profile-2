import fs from 'node:fs'
import path from 'node:path'

const DIST_DIR = path.resolve(process.cwd(), 'dist')
const BASE_HTML_PATH = path.join(DIST_DIR, 'index.html')

function resolveSiteOrigin() {
  const explicit = (process.env.SITE_ORIGIN || '').trim().replace(/\/+$/, '')
  if (explicit && /^https:\/\/[^/\s]+$/i.test(explicit)) return explicit
  const vercelHost = (process.env.VERCEL_PROJECT_PRODUCTION_URL || '').trim().replace(/\/+$/, '')
  if (vercelHost && !vercelHost.includes('localhost')) {
    return vercelHost.startsWith('https://') ? vercelHost : `https://${vercelHost}`
  }
  return ''
}

const PUBLIC_ROUTES = [
  {
    route: '/',
    title: 'Mayur Patil — Cloud & DevOps Engineer',
    description:
      'Mayur Patil — Cloud & DevOps engineer based in Pune, India. Explore verified DevSecOps on EKS and three-tier AWS architecture case studies plus browser-local engineering simulations.',
    image: '/og-preview.png',
    changefreq: 'monthly',
    priority: '1.0',
    jsonLd: (origin) => ({
      '@context': 'https://schema.org',
      '@type': 'Person',
      name: 'Mayur Patil',
      jobTitle: 'Cloud & DevOps Engineer',
      address: { '@type': 'PostalAddress', addressLocality: 'Pune', addressCountry: 'IN' },
      sameAs: [
        'https://github.com/mayurpatil0708',
        'https://linkedin.com/in/mayur-patil-a0bb5125a',
      ],
      hasCredential: [
        {
          '@type': 'EducationalOccupationalCredential',
          name: 'Oracle Cloud Infrastructure 2025 Certified Developer Professional',
          credentialCategory: 'Professional Certification',
          recognizedBy: { '@type': 'Organization', name: 'Oracle' },
        },
        {
          '@type': 'EducationalOccupationalCredential',
          name: 'Oracle Cloud Infrastructure 2025 Certified Foundations Associate',
          credentialCategory: 'Associate Certification',
          recognizedBy: { '@type': 'Organization', name: 'Oracle' },
        },
      ],
      ...(origin ? { url: origin } : {}),
    }),
  },
  {
    route: '/work/devsecops-on-eks',
    title: 'DevSecOps on EKS — Case Study | Mayur Patil',
    description:
      'Terraform-provisioned Amazon EKS cluster, Jenkins CI pipeline, SonarQube quality gate, OWASP/Trivy scans, Docker Alpine image, and Prometheus/Grafana monitoring.',
    image: '/og-eks.png',
    changefreq: 'monthly',
    priority: '0.9',
    jsonLd: (origin) => ({
      '@context': 'https://schema.org',
      '@type': 'SoftwareSourceCode',
      name: 'DevSecOps on EKS',
      codeRepository: 'https://github.com/mayurpatil0708/devsecops-netflix',
      programmingLanguage: ['HCL', 'Dockerfile', 'YAML', 'JavaScript'],
      author: { '@type': 'Person', name: 'Mayur Patil' },
      ...(origin ? { url: `${origin}/work/devsecops-on-eks` } : {}),
    }),
  },
  {
    route: '/work/three-tier-aws',
    title: 'Three-tier AWS Architecture — Case Study | Mayur Patil',
    description:
      'Segmented 192.168.0.0/16 VPC across 2 AZs and 8 subnets with dual ALBs, chained Security Groups, private Auto Scaling EC2 tiers, isolated RDS MySQL, and CodePipeline CI/CD.',
    image: '/og-three-tier-aws.png',
    changefreq: 'monthly',
    priority: '0.9',
    jsonLd: (origin) => ({
      '@context': 'https://schema.org',
      '@type': 'SoftwareSourceCode',
      name: 'Production-Grade 3-Tier Web Application on AWS',
      codeRepository:
        'https://github.com/mayurpatil0708/Production-Grade-3-Tier-Web-Application-on-AWS-with-Full-CI-CD-Automation',
      programmingLanguage: ['Shell', 'YAML', 'JavaScript'],
      author: { '@type': 'Person', name: 'Mayur Patil' },
      ...(origin ? { url: `${origin}/work/three-tier-aws` } : {}),
    }),
  },
  {
    route: '/lab',
    title: 'Engineering Lab — Browser-Local Cloud & DevOps Simulations | Mayur Patil',
    description:
      'Interactive browser-local simulations for CI/CD pipelines, Kubernetes rollouts, Linux/kubectl CLI, monitoring alerts, Terraform dependency graphs, and AWS cost estimation.',
    image: '/og-preview.png',
    changefreq: 'monthly',
    priority: '0.8',
    jsonLd: null,
  },
]

function escapeHtml(str) {
  return str
    .replaceAll('&', '&amp;')
    .replaceAll('"', '&quot;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
}

function replaceMeta(html, pattern, replacement) {
  return pattern.test(html) ? html.replace(pattern, replacement) : html
}

function injectRouteMeta(baseHtml, spec, origin) {
  const imageUrl = origin ? `${origin}${spec.image}` : spec.image
  let html = baseHtml
  html = replaceMeta(html, /<title>[\s\S]*?<\/title>/i, `<title>${escapeHtml(spec.title)}</title>`)
  html = replaceMeta(
    html,
    /<meta\s+name="description"\s+content="[\s\S]*?"\s*\/?>/i,
    `<meta name="description" content="${escapeHtml(spec.description)}" />`,
  )
  html = replaceMeta(
    html,
    /<meta\s+property="og:title"\s+content="[\s\S]*?"\s*\/?>/i,
    `<meta property="og:title" content="${escapeHtml(spec.title)}" />`,
  )
  html = replaceMeta(
    html,
    /<meta\s+property="og:description"\s+content="[\s\S]*?"\s*\/?>/i,
    `<meta property="og:description" content="${escapeHtml(spec.description)}" />`,
  )
  html = replaceMeta(
    html,
    /<meta\s+property="og:image"\s+content="[\s\S]*?"\s*\/?>/i,
    `<meta property="og:image" content="${escapeHtml(imageUrl)}" />`,
  )
  html = replaceMeta(
    html,
    /<meta\s+name="twitter:title"\s+content="[\s\S]*?"\s*\/?>/i,
    `<meta name="twitter:title" content="${escapeHtml(spec.title)}" />`,
  )
  html = replaceMeta(
    html,
    /<meta\s+name="twitter:description"\s+content="[\s\S]*?"\s*\/?>/i,
    `<meta name="twitter:description" content="${escapeHtml(spec.description)}" />`,
  )
  html = replaceMeta(
    html,
    /<meta\s+name="twitter:image"\s+content="[\s\S]*?"\s*\/?>/i,
    `<meta name="twitter:image" content="${escapeHtml(imageUrl)}" />`,
  )

  const extraTags = []
  // Remove any previously injected canonical, og:url, or ld+json to guarantee zero duplicates
  html = html.replace(/\s*<link\s+rel="canonical"[^>]*\/?>/gi, '')
  html = html.replace(/\s*<meta\s+property="og:url"[^>]*\/?>/gi, '')
  html = html.replace(/\s*<script\s+type="application\/ld\+json">[\s\S]*?<\/script>/gi, '')

  if (origin) {
    const canonical = `${origin}${spec.route === '/' ? '/' : spec.route}`
    extraTags.push(`<link rel="canonical" href="${escapeHtml(canonical)}" />`)
    extraTags.push(`<meta property="og:url" content="${escapeHtml(canonical)}" />`)
  }
  const ld = spec.jsonLd ? spec.jsonLd(origin) : null
  if (ld) {
    extraTags.push(
      `<script type="application/ld+json">${JSON.stringify(ld).replaceAll('</script>', '<\\/script>')}</script>`,
    )
  }

  if (extraTags.length > 0) {
    html = html.replace('</head>', `    ${extraTags.join('\n    ')}\n  </head>`)
  }
  return html
}

function main() {
  if (!fs.existsSync(BASE_HTML_PATH)) {
    console.error('generate-seo: dist/index.html not found. Run vite build first.')
    process.exit(1)
  }

  const origin = resolveSiteOrigin()
  const baseHtml = fs.readFileSync(BASE_HTML_PATH, 'utf-8')

  for (const spec of PUBLIC_ROUTES) {
    const rendered = injectRouteMeta(baseHtml, spec, origin)
    if (spec.route === '/') {
      fs.writeFileSync(BASE_HTML_PATH, rendered, 'utf-8')
    } else {
      const targetDir = path.join(DIST_DIR, spec.route.replace(/^\/+/, ''))
      fs.mkdirSync(targetDir, { recursive: true })
      fs.writeFileSync(path.join(targetDir, 'index.html'), rendered, 'utf-8')
    }
  }

  const sitemapEntries = PUBLIC_ROUTES.map((spec) => {
    const loc = origin ? `${origin}${spec.route === '/' ? '/' : spec.route}` : spec.route
    return `  <url>\n    <loc>${escapeHtml(loc)}</loc>\n    <changefreq>${spec.changefreq}</changefreq>\n    <priority>${spec.priority}</priority>\n  </url>`
  })
  const sitemapXml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${sitemapEntries.join('\n')}\n</urlset>\n`
  fs.writeFileSync(path.join(DIST_DIR, 'sitemap.xml'), sitemapXml, 'utf-8')

  const robotsLines = ['User-agent: *', 'Allow: /']
  if (origin) {
    robotsLines.push(`Sitemap: ${origin}/sitemap.xml`)
  }
  fs.writeFileSync(path.join(DIST_DIR, 'robots.txt'), `${robotsLines.join('\n')}\n`, 'utf-8')

  if (!origin) {
    console.log(
      'generate-seo: generated route HTML, sitemap.xml, and robots.txt (relative paths; set SITE_ORIGIN=https://<your-domain> for absolute canonical/OG URLs).',
    )
  } else {
    console.log(`generate-seo: generated SEO artifacts for origin ${origin}.`)
  }
}

main()
