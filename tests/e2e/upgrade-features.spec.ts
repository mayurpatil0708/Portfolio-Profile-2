import { expect, test } from '@playwright/test'
import { attachErrorListeners, gotoAndExpectOk, waitForPersistedDesiredReplicas } from './helpers'

test.describe('Upgraded Features: Demo, Incidents, Terraform, Share, ADRs, Mobile & SEO', () => {
  test('automated 90s demo starts ready, seeks scenes, and preserves workspace on exit', async ({
    page,
  }) => {
    const errors = attachErrorListeners(page)

    // Seed non-default workspace state: scale K8s replicas to 5
    await gotoAndExpectOk(page, '/lab/kubernetes')
    const inc = page.getByRole('button', { name: 'Increase desired replicas' })
    await inc.click()
    await inc.click()
    await waitForPersistedDesiredReplicas(page, 5)

    // Navigate to direct demo route — must start ready (no auto-play on reload)
    await gotoAndExpectOk(page, '/lab/pipeline?demo=recruiter')
    const demoBanner = page.locator('section[aria-label="Automated 90-second deployment demo"]')
    await expect(demoBanner).toBeVisible()
    await expect(demoBanner).toHaveAttribute('data-demo-status', 'ready')

    // Step forward through scenes and jump to summary
    await demoBanner.getByRole('button', { name: /Jump to scene 3:/i }).click()
    await expect(demoBanner).toHaveAttribute('data-demo-scene', '3')
    await demoBanner.getByRole('button', { name: /Jump to scene 9:/i }).click()
    await expect(demoBanner).toHaveAttribute('data-demo-scene', '9')

    const summaryDialog = page.getByRole('dialog', {
      name: /90-second deployment demo summary/i,
    })
    await expect(summaryDialog).toBeVisible()
    await summaryDialog.getByRole('button', { name: /Exit & restore/i }).click()
    await expect(demoBanner).toBeHidden()

    // Confirm prior K8s workspace state (5 replicas) survived intact
    await gotoAndExpectOk(page, '/lab/kubernetes')
    await expect(page.locator('#lab-replica-input')).toHaveValue('5')

    errors.assertNone('Automated 90s demo isolation')
  })

  test('incident scenarios validate DB SG least-privilege rules and CrashLoop remediation', async ({
    page,
  }) => {
    const errors = attachErrorListeners(page)

    await gotoAndExpectOk(page, '/lab/challenges')
    const incidents = page.locator('section[aria-label="Incident response scenarios"]')
    await expect(incidents).toBeVisible()

    // Reject public 0.0.0.0/0
    const sgSelect = incidents.getByLabel('Database ingress source security group')
    const portSelect = incidents.getByLabel('Database ingress port')
    await sgSelect.selectOption('0.0.0.0/0')
    await portSelect.selectOption('3306')
    await expect(incidents).toContainText(/Rejected 0\.0\.0\.0\/0/i)
    await expect(incidents).toContainText(/App → DB status: timeout/i)

    // Reject wrong tier sg-web-tier
    await sgSelect.selectOption('sg-web-tier')
    await expect(incidents).toContainText(/Rejected sg-web-tier/i)

    // Allow strictly sg-app-tier on TCP 3306 -> connected
    await sgSelect.selectOption('sg-app-tier')
    await expect(incidents).toContainText(/App → DB status: connected/i)
    await expect(incidents).toContainText(/Validated healthy/i)

    // Seed & remediate CrashLoopBackOff
    await incidents.getByRole('button', { name: /CrashLoopBackOff/i }).click()
    await incidents.getByRole('button', { name: 'Seed CrashLoopBackOff' }).click()
    await expect(incidents).toContainText(/Needs remediation/i)
    await incidents.getByRole('button', { name: 'Patch config' }).click()
    await expect(incidents).toContainText(/Validated healthy/i)

    errors.assertNone('Incident scenarios')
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
    // Subtract topology (2) and view mode (2) buttons
    expect(listItems - 4).toBe(graphNodes)

    // Switch to Three-tier AWS illustrative topology
    await tfSection.getByRole('button', { name: /3-Tier \(illustrative\)/i }).click()
    await expect(tfSection).toContainText(/Illustrative Terraform example/i)

    errors.assertNone('Terraform resource visualizer')
  })

  test('read-only shared summary modal handles valid hash and malformed hash safely', async ({
    page,
  }) => {
    const errors = attachErrorListeners(page)

    // Valid v1 payload (base64url encoded JSON)
    const payload = {
      v: 1,
      simulated: true,
      selfReported: true,
      generatedAt: '2026-12-29T10:00:00.000Z',
      source: 'demo',
      scenarioLabel: 'E2E Verified Summary',
      pipelineStatus: 'passed',
      releaseVersion: 'v2',
      readyReplicas: 3,
      desiredReplicas: 3,
    }
    const encoded = Buffer.from(JSON.stringify(payload), 'utf-8').toString('base64url')
    await page.goto(`/lab#summary=v1:${encoded}`, { waitUntil: 'domcontentloaded' })
    const dialog = page.getByRole('dialog')
    await expect(dialog).toBeVisible()
    await expect(dialog).toContainText('E2E Verified Summary')
    await expect(dialog).toContainText(/Self-reported browser-local simulation summary/i)
    await dialog.getByRole('button', { name: 'Close summary dialog' }).click()

    // Malformed payload must reject cleanly without crashing
    await page.goto('/lab#summary=v1:!!!not-valid!!!', { waitUntil: 'domcontentloaded' })
    await expect(page.getByRole('dialog')).toContainText(/Unable to open shared summary/i)

    errors.assertNone('Shared summary import')
  })

  test('case studies render Architecture Decision Records (ADRs) and Technology Explorer shows Evidence & Roadmap', async ({
    page,
  }) => {
    const errors = attachErrorListeners(page)

    await gotoAndExpectOk(page, '/work/devsecops-on-eks')
    const adrSection = page.locator('section[aria-labelledby="q5-adrs"]')
    await expect(adrSection).toBeVisible()
    await adrSection.locator('summary').first().click()
    await expect(adrSection).toContainText(/Recommended production improvements/i)

    await gotoAndExpectOk(page, '/lab/technology')
    await expect(page.locator('section[aria-label="Consolidated evidence index"]')).toBeVisible()
    await expect(page.locator('section[aria-label="Planned learning roadmap"]')).toBeVisible()

    errors.assertNone('ADRs, evidence index, and roadmap')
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

  test('serves SEO sitemap, robots.txt, and unique raw HTML metadata for public case studies', async ({
    request,
  }) => {
    const sitemap = await request.get('/sitemap.xml')
    expect(sitemap.status()).toBe(200)
    expect(await sitemap.text()).toContain('/work/devsecops-on-eks')

    const robots = await request.get('/robots.txt')
    expect(robots.status()).toBe(200)
    expect(await robots.text()).toContain('Allow: /')

    const eksHtml = await request.get('/work/devsecops-on-eks')
    expect(eksHtml.status()).toBe(200)
    expect(await eksHtml.text()).toContain('<title>DevSecOps on EKS — Case Study | Mayur Patil</title>')
  })
})
