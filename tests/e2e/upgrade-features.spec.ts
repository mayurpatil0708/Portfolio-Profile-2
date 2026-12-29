import { expect, test } from '@playwright/test'
import { attachErrorListeners, gotoAndExpectOk, waitForPersistedDesiredReplicas } from './helpers'

test.describe('Upgraded Features: Credentials, Demo, Incidents, Terraform, Share, ADRs, Mobile & SEO', () => {
  test('curated Certifications & Training shows 3 featured, collapsed Other Certificates (10), zero Postman, and lazy redacted WebP previews', async ({
    page,
    request,
  }) => {
    const errors = attachErrorListeners(page)
    const certRequests: string[] = []
    page.on('request', (req) => {
      if (req.url().includes('/certificates/')) {
        certRequests.push(req.url())
      }
    })

    await gotoAndExpectOk(page, '/')
    const creds = page.locator('#credentials')
    await creds.scrollIntoViewIfNeeded()
    await expect(creds.getByRole('heading', { name: 'Certifications & Training' })).toBeVisible()

    // Zero Postman credential anywhere on homepage
    await expect(page.locator('body')).not.toContainText(/Postman API Fundamentals/i)

    // Featured grid has strictly 3 entries: 2 global certs + 1 AWS training
    const featuredCards = creds.locator('[data-testid="featured-credentials-grid"] article')
    await expect(featuredCards).toHaveCount(3)
    await expect(creds.locator('[data-credential-group="global-certification"]')).toHaveCount(2)
    await expect(creds.locator('[data-credential-group="aws-training"]')).toHaveCount(1)

    // Exact Oracle validity dates and corrected AWS completion date (no January 2026)
    await expect(featuredCards.nth(0)).toContainText('Oracle Cloud Infrastructure 2025 Certified Developer Professional')
    await expect(featuredCards.nth(0)).toContainText('September 26, 2025')
    await expect(featuredCards.nth(0)).toContainText('September 26, 2027')
    await expect(featuredCards.nth(0).locator('img')).toHaveCount(1) // Official Pro badge only

    await expect(featuredCards.nth(1)).toContainText('Oracle Cloud Infrastructure 2025 Certified Foundations Associate')
    await expect(featuredCards.nth(1)).toContainText('August 24, 2025')
    await expect(featuredCards.nth(1)).toContainText('August 24, 2027')
    await expect(featuredCards.nth(1).locator('img')).toHaveCount(0) // Never reuse Pro badge

    await expect(featuredCards.nth(2)).toContainText('AWS Cloud Practitioner Essentials')
    await expect(featuredCards.nth(2)).toContainText('February 16, 2026')
    await expect(featuredCards.nth(2)).not.toContainText(/January 2026/i)
    await expect(featuredCards.nth(2)).toContainText('Course Completion')

    // Zero full certificate preview documents fetched before opening a modal (only optional tiny badge image allowed)
    const fullPreviewFetchesBeforeModal = certRequests.filter((u) => !u.includes('badge'))
    expect(fullPreviewFetchesBeforeModal).toEqual([])

    // Featured modal cycling stays strictly across 3 featured items & Escape restores focus
    const firstBtn = featuredCards.nth(0).getByRole('button', { name: /View certificate/i })
    await firstBtn.click()
    const dialog = page.getByRole('dialog')
    await expect(dialog).toBeVisible()
    await expect(dialog).toContainText('Featured Evidence · 1 of 3')
    await expect(dialog.locator('img')).toBeVisible()
    await page.keyboard.press('ArrowRight')
    await expect(dialog).toContainText('Featured Evidence · 2 of 3')
    await page.keyboard.press('ArrowRight')
    await expect(dialog).toContainText('Featured Evidence · 3 of 3')
    await page.keyboard.press('ArrowRight')
    await expect(dialog).toContainText('Featured Evidence · 1 of 3')
    await page.keyboard.press('Escape')
    await expect(dialog).toBeHidden()
    await expect(firstBtn).toBeFocused()

    // Collapsed Other Certificates (10) opens via keyboard and groups topics in order
    const otherToggle = creds.getByRole('button', { name: /Other Certificates \(10\)/i })
    await expect(otherToggle).toHaveAttribute('aria-expanded', 'false')
    await otherToggle.focus()
    await page.keyboard.press('Enter')
    await expect(otherToggle).toHaveAttribute('aria-expanded', 'true')
    await expect(creds).toContainText('Udemy course completions')

    const topicHeadings = await creds.locator('#other-certificates h4').allTextContents()
    expect(topicHeadings).toEqual([
      'Kubernetes and Helm (4)',
      'Infrastructure automation (2)',
      'Delivery and containers (3)',
      'Version control (1)',
    ])

    // Opening a secondary Udemy certificate omits featured Prev/Next navigation
    await creds.locator('#other-certificates li').first().getByRole('button', { name: /View certificate/i }).click()
    await expect(dialog).toBeVisible()
    await expect(dialog).not.toContainText('Featured Evidence')
    await expect(dialog.getByRole('button', { name: 'Next' })).toHaveCount(0)
    await page.keyboard.press('Escape')

    // All 14 WebP assets (13 previews + 1 badge) serve HTTP 200 with real image/webp MIME
    const assetPaths = [
      '/certificates/oci-developer-professional.webp',
      '/certificates/oci-foundations-associate.webp',
      '/certificates/oci-developer-badge.webp',
      '/certificates/aws-cloud-practitioner-essentials.webp',
      '/certificates/udemy-supercourse-advanced-k8s.webp',
      '/certificates/udemy-k8s-beyond-basics.webp',
      '/certificates/udemy-k8s-beginners.webp',
      '/certificates/udemy-helm-beginners.webp',
      '/certificates/udemy-ansible-bootcamp.webp',
      '/certificates/udemy-terraform-beginners.webp',
      '/certificates/udemy-cicd-jenkins-docker.webp',
      '/certificates/udemy-docker-deep-dive.webp',
      '/certificates/udemy-docker-beginners.webp',
      '/certificates/udemy-git-gitlab-github.webp',
    ]
    for (const p of assetPaths) {
      const res = await request.get(p)
      expect(res.status(), `Expected 200 for ${p}`).toBe(200)
      expect(res.headers()['content-type'] ?? '').toContain('webp')
      expect((await res.body()).byteLength).toBeGreaterThan(2000)
    }

    errors.assertNone('Certifications & Training')
  })

  test('demo seek reports seek-snapshot honestly (not uninterrupted run) and preserves workspace on exit', async ({
    page,
  }) => {
    const errors = attachErrorListeners(page)

    // Seed non-default workspace state: scale K8s replicas to 5
    await gotoAndExpectOk(page, '/lab/kubernetes')
    const inc = page.getByRole('button', { name: 'Increase desired replicas' })
    await inc.click()
    await inc.click()
    await waitForPersistedDesiredReplicas(page, 5)

    // Direct demo route must start ready (no auto-play on reload)
    await gotoAndExpectOk(page, '/lab/pipeline?demo=recruiter')
    const demoBanner = page.locator('section[aria-label="Automated 90-second deployment demo"]')
    await expect(demoBanner).toBeVisible()
    await expect(demoBanner).toHaveAttribute('data-demo-status', 'ready')

    // Jump straight to scene 9 via seek -> summary must disclose seeked snapshot preview
    await demoBanner.getByRole('button', { name: /Jump to scene 3:/i }).click()
    await expect(demoBanner).toHaveAttribute('data-demo-scene', '3')
    await demoBanner.getByRole('button', { name: /Jump to scene 9:/i }).click()
    await expect(demoBanner).toHaveAttribute('data-demo-scene', '9')

    const summaryDialog = page.getByRole('dialog', {
      name: /90-second deployment demo summary/i,
    })
    await expect(summaryDialog).toBeVisible()
    await expect(summaryDialog.locator('[data-demo-outcome]')).toHaveAttribute(
      'data-demo-outcome',
      'seek-snapshot',
    )
    await expect(summaryDialog).toContainText(/Seeked snapshot preview/i)

    await summaryDialog.getByRole('button', { name: /Exit & restore/i }).click()
    await expect(demoBanner).toBeHidden()

    await gotoAndExpectOk(page, '/lab/kubernetes')
    await expect(page.locator('#lab-replica-input')).toHaveValue('5')

    errors.assertNone('Demo seek honesty & isolation')
  })

  test('all 6 incident scenarios prevent false completion on healthy state and require observe -> fix -> resolve', async ({
    page,
  }) => {
    const errors = attachErrorListeners(page)

    await gotoAndExpectOk(page, '/lab/challenges')
    const incidents = page.locator('section[aria-label="Incident response scenarios"]')
    await expect(incidents).toBeVisible()

    // On fresh load, EVERY scenario must be Not started — zero false completion!
    for (const label of [
      'CrashLoopBackOff',
      'ImagePullBackOff',
      'High CPU saturation',
      'Failed readiness probe',
      'Database connectivity (VPC / SG)',
      'Failed deployment rollout',
    ]) {
      await expect(incidents.getByRole('button', { name: label })).toHaveAttribute(
        'data-incident-phase',
        'not-started',
      )
    }
    await expect(incidents).not.toContainText(/Post-incident summary:/i)

    // 1. DB connectivity rejects 0.0.0.0/0 & sg-web-tier, passes strictly on sg-app-tier:3306
    const sgSelect = incidents.getByLabel('Database ingress source security group')
    const portSelect = incidents.getByLabel('Database ingress port')
    await sgSelect.selectOption('0.0.0.0/0')
    await portSelect.selectOption('3306')
    await expect(incidents).toContainText(/Rejected 0\.0\.0\.0\/0/i)
    await expect(incidents).not.toContainText(/Post-incident summary:/i)

    await sgSelect.selectOption('sg-web-tier')
    await expect(incidents).toContainText(/Rejected sg-web-tier/i)
    await sgSelect.selectOption('sg-app-tier')
    await expect(incidents.locator('[data-testid="active-incident-phase"]')).toHaveText('Resolved')
    await expect(incidents).toContainText(/Post-incident summary:/i)

    // Reset returns to Not started and hides post-incident summary
    await incidents.getByRole('button', { name: 'Reset scenario' }).click()
    await expect(incidents.locator('[data-testid="active-incident-phase"]')).toHaveText('Not started')
    await expect(incidents).not.toContainText(/Post-incident summary:/i)

    // 2. CrashLoopBackOff
    await incidents.getByRole('button', { name: /CrashLoopBackOff/i }).click()
    await incidents.getByRole('button', { name: 'Start incident' }).click()
    await expect(incidents.locator('[data-testid="active-incident-phase"]')).toHaveText('Active')
    await incidents.getByRole('button', { name: 'Patch config' }).click()
    await expect(incidents.locator('[data-testid="active-incident-phase"]')).toHaveText('Resolved')

    // 3. ImagePullBackOff
    await incidents.getByRole('button', { name: /ImagePullBackOff/i }).click()
    await incidents.getByRole('button', { name: 'Start incident' }).click()
    await expect(incidents.locator('[data-testid="active-incident-phase"]')).toHaveText('Active')
    await incidents.getByRole('button', { name: 'Set valid image v2' }).click()
    await expect(incidents.locator('[data-testid="active-incident-phase"]')).toHaveText('Resolved')

    // 4. High CPU
    await incidents.getByRole('button', { name: /High CPU saturation/i }).click()
    await incidents.getByRole('button', { name: 'Start incident' }).click()
    await expect(incidents.locator('[data-testid="active-incident-phase"]')).toHaveText('Active')
    await incidents.getByRole('button', { name: 'Stabilize load' }).click()
    await expect(incidents.locator('[data-testid="active-incident-phase"]')).toHaveText('Resolved')

    // 5. Failed readiness probe
    await incidents.getByRole('button', { name: /Failed readiness probe/i }).click()
    await incidents.getByRole('button', { name: 'Start incident' }).click()
    await expect(incidents.locator('[data-testid="active-incident-phase"]')).toHaveText('Active')
    await incidents.getByRole('button', { name: 'Repair readiness probe' }).click()
    await expect(incidents.locator('[data-testid="active-incident-phase"]')).toHaveText('Resolved')

    // 6. Failed deployment rollout
    await incidents.getByRole('button', { name: /Failed deployment rollout/i }).click()
    await incidents.getByRole('button', { name: 'Start incident' }).click()
    await expect(incidents.locator('[data-testid="active-incident-phase"]')).toHaveText('Active')
    await incidents.getByRole('button', { name: 'Roll back revision' }).click()
    await expect(incidents.locator('[data-testid="active-incident-phase"]')).toHaveText('Resolved')

    errors.assertNone('All 6 incident scenarios')
  })

  test('Terraform resource graph deep link displays verified EKS vs illustrative 3-Tier and list parity', async ({
    page,
  }) => {
    const errors = attachErrorListeners(page)

    await gotoAndExpectOk(page, '/lab/architecture?view=terraform')
    const tfSection = page.locator('section[aria-label="Terraform resource dependency visualizer"]')
    await expect(tfSection).toBeVisible()
    await expect(tfSection).toContainText(/Verified Terraform excerpt/i)

    const graphNodes = await tfSection.locator('svg [role="button"]').count()
    await tfSection.getByRole('button', { name: 'List' }).click()
    const listItems = await tfSection.locator('button[aria-pressed]').count()
    expect(listItems - 4).toBe(graphNodes)

    await tfSection.getByRole('button', { name: /3-Tier \(illustrative\)/i }).click()
    await expect(tfSection).toContainText(/Illustrative Terraform example/i)

    errors.assertNone('Terraform resource visualizer')
  })

  test('clean-context share summary round-trip, malformed rejection, and clipboard denial fallback', async ({
    browser,
  }) => {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } })
    const page = await ctx.newPage()
    const errors = attachErrorListeners(page)

    // Stub clipboard denial explicitly
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'clipboard', {
        value: { writeText: () => Promise.reject(new Error('Permission denied')) },
        configurable: true,
      })
    })

    const payload = {
      v: 1,
      simulated: true,
      selfReported: true,
      generatedAt: '2026-12-29T10:00:00.000Z',
      source: 'demo',
      scenarioLabel: 'Clean Context Summary',
      pipelineStatus: 'passed',
      releaseVersion: 'v2',
      readyReplicas: 3,
      desiredReplicas: 3,
    }
    const encoded = Buffer.from(JSON.stringify(payload), 'utf-8').toString('base64url')
    await page.goto(`/lab#summary=v1:${encoded}`, { waitUntil: 'domcontentloaded' })
    const dialog = page.getByRole('dialog')
    await expect(dialog).toBeVisible()
    await expect(dialog).toContainText('Clean Context Summary')
    await expect(dialog).toContainText(/Self-reported browser-local simulation summary/i)

    await dialog.getByRole('button', { name: 'Copy text' }).click()
    await expect(dialog.getByRole('alert')).toContainText(/Could not access clipboard/i)
    await dialog.getByRole('button', { name: 'Close summary dialog' }).click()

    // Malformed payload rejected safely
    await page.goto('/lab#summary=v1:!!!not-valid!!!', { waitUntil: 'domcontentloaded' })
    await expect(page.getByRole('dialog')).toContainText(/Unable to open shared summary/i)

    errors.assertNone('Shared summary isolation & clipboard fallback')
    await ctx.close()
  })

  test('case studies render breadcrumbs, back-to-top, ADRs, and Technology Explorer omits future roadmap', async ({
    page,
  }) => {
    const errors = attachErrorListeners(page)

    await gotoAndExpectOk(page, '/work/devsecops-on-eks')
    const breadcrumb = page.getByRole('navigation', { name: 'Breadcrumb' })
    await expect(breadcrumb).toBeVisible()
    await expect(breadcrumb).toContainText('Home')
    await expect(breadcrumb).toContainText('Projects')
    await expect(breadcrumb).toContainText('DevSecOps on EKS')

    const adrSection = page.locator('section[aria-labelledby="q5-adrs"]')
    await expect(adrSection).toBeVisible()
    await adrSection.locator('summary').first().click()
    await expect(adrSection).toContainText(/Recommended production improvements/i)

    // Scroll down to verify discreet Back to top button appears
    await page.evaluate(() => window.scrollTo(0, 900))
    const topBtn = page.getByRole('button', { name: 'Back to top' })
    await expect(topBtn).toBeVisible()

    // Technology Explorer keeps Evidence Index visible and OMITS future roadmap publicly
    await gotoAndExpectOk(page, '/lab/technology')
    await expect(page.locator('section[aria-label="Consolidated evidence index"]')).toBeVisible()
    await expect(page.locator('section[aria-label="Planned learning roadmap"]')).toHaveCount(0)
    await expect(page.locator('main')).not.toContainText(/Planned Exploration \/ Roadmap/i)

    errors.assertNone('Breadcrumbs, ADRs, back-to-top, evidence-only explorer')
  })

  test('AWS Cost Estimator region select is concise with helper text and zero horizontal overflow at 390px', async ({
    page,
  }) => {
    const errors = attachErrorListeners(page)
    await page.setViewportSize({ width: 390, height: 844 })
    await gotoAndExpectOk(page, '/lab/aws-cost')

    const regionSelect = page.getByLabel('AWS region')
    await regionSelect.selectOption('ap-south-1')
    const selectedText = await regionSelect.locator('option:checked').textContent()
    expect(selectedText?.trim()).toBe('Mumbai · ap-south-1')
    await expect(page.locator('main')).toContainText(/1\.08× multiplier/i)

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    )
    expect(overflow).toBeLessThanOrEqual(2)

    errors.assertNone('Mobile AWS Cost Estimator region select')
  })

  test('serves distinct OG social preview images, sitemap, robots, and non-duplicate raw HTML metadata', async ({
    request,
  }) => {
    const ogHome = await request.get('/og-preview.png')
    const ogEks = await request.get('/og-eks.png')
    const ogAws = await request.get('/og-three-tier-aws.png')
    expect(ogHome.status()).toBe(200)
    expect(ogEks.status()).toBe(200)
    expect(ogAws.status()).toBe(200)
    const homeBuf = await ogHome.body()
    const eksBuf = await ogEks.body()
    const awsBuf = await ogAws.body()
    expect(homeBuf.equals(eksBuf)).toBe(false)
    expect(eksBuf.equals(awsBuf)).toBe(false)
    expect(homeBuf.equals(awsBuf)).toBe(false)

    const sitemap = await request.get('/sitemap.xml')
    expect(sitemap.status()).toBe(200)
    expect(await sitemap.text()).toContain('/work/devsecops-on-eks')

    const robots = await request.get('/robots.txt')
    expect(robots.status()).toBe(200)
    expect(await robots.text()).toContain('Allow: /')

    const eksHtml = await (await request.get('/work/devsecops-on-eks')).text()
    expect(eksHtml).toContain('<title>DevSecOps on EKS — Case Study | Mayur Patil</title>')
    expect(eksHtml).toContain('property="og:image" content="/og-eks.png"')
    expect(eksHtml).toContain('name="twitter:image" content="/og-eks.png"')
    expect(eksHtml.match(/property="og:image"/g)?.length).toBe(1)

    const awsHtml = await (await request.get('/work/three-tier-aws')).text()
    expect(awsHtml).toContain('property="og:image" content="/og-three-tier-aws.png"')
    expect(awsHtml).toContain('name="twitter:image" content="/og-three-tier-aws.png"')
  })
})
