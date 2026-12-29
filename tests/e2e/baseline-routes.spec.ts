import { expect, test } from '@playwright/test'
import { attachErrorListeners, gotoAndExpectOk, waitForPersistedDesiredReplicas } from './helpers'

interface PreservedRouteSpec {
  path: string
  headingPattern: RegExp
}

const PRESERVED_ROUTES: readonly PreservedRouteSpec[] = [
  { path: '/', headingPattern: /Mayur Patil/i },
  { path: '/work/devsecops-on-eks', headingPattern: /DevSecOps on EKS/i },
  { path: '/work/three-tier-aws', headingPattern: /Three-tier AWS/i },
  { path: '/work/three-tier-aws/sheet', headingPattern: /Three-tier AWS Architecture/i },
  { path: '/lab', headingPattern: /Engineering Lab/i },
  { path: '/lab/pipeline', headingPattern: /CI\/CD Pipeline Simulator/i },
  { path: '/lab/kubernetes', headingPattern: /Kubernetes Playground/i },
  { path: '/lab/terminal', headingPattern: /Linux Terminal/i },
  { path: '/lab/monitoring', headingPattern: /Monitoring Dashboard/i },
  { path: '/lab/architecture', headingPattern: /Architecture Comparison/i },
  { path: '/lab/aws-cost', headingPattern: /AWS Cost Estimator/i },
  { path: '/lab/challenges', headingPattern: /DevOps Challenge Center/i },
  { path: '/lab/technology', headingPattern: /Technology Explorer/i },
]

test.describe('Baseline Routes & Preservation Contracts', () => {
  for (const route of PRESERVED_ROUTES) {
    test(`loads ${route.path} directly and on reload without console or page errors`, async ({
      page,
    }) => {
      const errors = attachErrorListeners(page)

      await gotoAndExpectOk(page, route.path)
      await expect(page.getByRole('heading', { level: 1, name: route.headingPattern })).toBeVisible()

      const reloadResponse = await page.reload({ waitUntil: 'domcontentloaded' })
      expect(reloadResponse, `Expected HTTP response on reload of ${route.path}`).not.toBeNull()
      expect(reloadResponse!.status(), `Expected HTTP 200 on reload of ${route.path}`).toBe(200)
      await expect(page.getByRole('heading', { level: 1, name: route.headingPattern })).toBeVisible()

      errors.assertNone(route.path)
    })
  }

  test('preserves browser Back and Forward history across home, case study, and lab', async ({
    page,
  }) => {
    const errors = attachErrorListeners(page)

    await gotoAndExpectOk(page, '/')
    await expect(page.getByRole('heading', { level: 1, name: /Mayur Patil/i })).toBeVisible()

    // Navigate to DevSecOps case study (use the WorkIndex card link visible on both desktop & mobile)
    const eksLink = page.locator('a[data-case-link="work-devsecops-on-eks"]')
    await eksLink.click()
    await expect(page).toHaveURL(/\/work\/devsecops-on-eks/)
    await expect(page.getByRole('heading', { level: 1, name: /DevSecOps on EKS/i })).toBeVisible()

    // Navigate to Engineering Lab via Command Palette so it works at both desktop and mobile widths
    await page.keyboard.press('Control+k')
    const dialog = page.getByRole('dialog', { name: 'Command palette' })
    await expect(dialog).toBeVisible()
    await dialog.getByRole('option', { name: /Open Engineering Lab/i }).first().click()
    await expect(page).toHaveURL(/\/lab$/)
    await expect(page.getByRole('heading', { level: 1, name: /Engineering Lab/i })).toBeVisible()

    // Back -> case study -> Back -> home -> Forward -> case study
    await page.goBack()
    await expect(page).toHaveURL(/\/work\/devsecops-on-eks/)
    await expect(page.getByRole('heading', { level: 1, name: /DevSecOps on EKS/i })).toBeVisible()

    await page.goBack()
    await expect(page).toHaveURL(/\/(#.*)?$/)
    await expect(page.getByRole('heading', { level: 1, name: /Mayur Patil/i })).toBeVisible()

    await page.goForward()
    await expect(page).toHaveURL(/\/work\/devsecops-on-eks/)
    await expect(page.getByRole('heading', { level: 1, name: /DevSecOps on EKS/i })).toBeVisible()

    errors.assertNone('Back/Forward navigation')
  })

  test('supports ?node=... deep links on case studies', async ({ page }) => {
    const errors = attachErrorListeners(page)

    await gotoAndExpectOk(page, '/work/devsecops-on-eks?node=sonarqube')
    await expect(page.getByRole('heading', { level: 1, name: /DevSecOps on EKS/i })).toBeVisible()
    await expect(page.getByText(/Code quality analysis|Quality Gate/i).first()).toBeVisible()

    await gotoAndExpectOk(page, '/work/three-tier-aws?node=rds')
    await expect(page.getByRole('heading', { level: 1, name: /Three-tier AWS/i })).toBeVisible()
    await expect(page.getByText(/Isolated RDS MySQL/i).first()).toBeVisible()

    errors.assertNone('?node deep links')
  })

  test('supports AWS request, infra, and simulate mode toggles', async ({ page }) => {
    const errors = attachErrorListeners(page)

    await gotoAndExpectOk(page, '/work/three-tier-aws')
    const modeGroup = page.getByRole('group', { name: 'AWS diagram mode' })
    await expect(modeGroup).toBeVisible()

    const requestBtn = modeGroup.getByRole('button', { name: 'Request path' })
    const infraBtn = modeGroup.getByRole('button', { name: 'Infrastructure' })
    const simulateBtn = modeGroup.getByRole('button', { name: 'Simulate failure' })

    await expect(requestBtn).toHaveAttribute('aria-pressed', 'true')

    await infraBtn.click()
    await expect(infraBtn).toHaveAttribute('aria-pressed', 'true')
    await expect(page).toHaveURL(/mode=infra/)

    await simulateBtn.click()
    await expect(simulateBtn).toHaveAttribute('aria-pressed', 'true')
    await expect(page).toHaveURL(/mode=simulate/)

    await requestBtn.click()
    await expect(requestBtn).toHaveAttribute('aria-pressed', 'true')

    errors.assertNone('AWS mode toggles')
  })

  test('supports guided tour steps and exit on case study', async ({ page }) => {
    const errors = attachErrorListeners(page)

    await gotoAndExpectOk(page, '/work/devsecops-on-eks')
    const startTourBtn = page.getByRole('button', { name: /Take a guided tour/i })
    await startTourBtn.click()

    const tourRegion = page.getByRole('region', { name: /guided tour/i })
    await expect(tourRegion).toBeVisible()
    await expect(tourRegion.getByText('Step 1 of 7')).toBeVisible()

    await tourRegion.getByRole('button', { name: 'Next' }).click()
    await expect(tourRegion.getByText('Step 2 of 7')).toBeVisible()
    await expect(page).toHaveURL(/tour=2/)

    await tourRegion.getByRole('button', { name: 'Exit tour' }).click()
    await expect(tourRegion).toBeHidden()

    errors.assertNone('Case study guided tour')
  })

  test('opens Command Palette via Ctrl+K, navigates to a tool, and closes on Escape', async ({
    page,
  }) => {
    const errors = attachErrorListeners(page)

    await gotoAndExpectOk(page, '/')
    await page.keyboard.press('Control+k')

    const dialog = page.getByRole('dialog', { name: 'Command palette' })
    await expect(dialog).toBeVisible()
    const searchInput = dialog.getByRole('combobox', { name: 'Search portfolio commands' })
    await expect(searchInput).toBeFocused()

    await searchInput.fill('Kubernetes Playground')
    await dialog.getByRole('option', { name: /Kubernetes Playground/i }).first().click()

    await expect(dialog).toBeHidden()
    await expect(page).toHaveURL(/\/lab\/kubernetes/)
    await expect(page.getByRole('heading', { level: 1, name: /Kubernetes Playground/i })).toBeVisible()

    // Re-open and close with Escape
    await page.keyboard.press('Control+k')
    await expect(dialog).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(dialog).toBeHidden()

    errors.assertNone('Command Palette')
  })

  test('serves Architecture PDF with HTTP 200', async ({ request }) => {
    const res = await request.get('/Mayur-Patil-Three-Tier-AWS-Architecture.pdf')
    expect(res.status()).toBe(200)
    const contentType = res.headers()['content-type'] ?? ''
    expect(contentType.toLowerCase()).toContain('pdf')
    const body = await res.body()
    expect(body.subarray(0, 4).toString('ascii')).toBe('%PDF')
  })

  test('renders recovery UI on /lab/invalid', async ({ page }) => {
    const errors = attachErrorListeners(page)

    await page.goto('/lab/invalid', { waitUntil: 'domcontentloaded' })
    await expect(page.getByRole('heading', { level: 1, name: /Lab route not found/i })).toBeVisible()
    await expect(page.locator('#lab-main-content').getByRole('link', { name: 'Lab Overview' })).toBeVisible()
    await expect(page.locator('#lab-main-content').getByRole('link', { name: 'Back to Portfolio' })).toBeVisible()

    errors.assertNone('/lab/invalid')
  })

  test('handles malformed URL /work/%E0%A4%A safely with 404 UI and no URIError crash', async ({
    page,
  }) => {
    const errors = attachErrorListeners(page)

    await page.goto('/work/%E0%A4%A', { waitUntil: 'domcontentloaded' })
    await expect(page.getByRole('heading', { level: 1, name: /Project not found/i })).toBeVisible()
    await expect(page.getByRole('link', { name: /Return to projects/i })).toBeVisible()

    errors.assertNone('/work/%E0%A4%A')
  })

  test('survives corrupt localStorage[mayur-lab-state-v1] and preserves valid state across reload', async ({
    page,
  }) => {
    const errors = attachErrorListeners(page)

    // 1. Corrupt JSON must not crash app and must not be silently overwritten
    await page.addInitScript(() => {
      if (!window.sessionStorage.getItem('e2e-seeded-corrupt')) {
        window.localStorage.setItem('mayur-lab-state-v1', '{corrupt-json!!!')
        window.sessionStorage.setItem('e2e-seeded-corrupt', '1')
      }
    })

    await gotoAndExpectOk(page, '/lab/kubernetes')
    await expect(page.getByRole('heading', { level: 1, name: /Kubernetes Playground/i })).toBeVisible()
    const rawAfterCorruptBoot = await page.evaluate(() =>
      window.localStorage.getItem('mayur-lab-state-v1'),
    )
    expect(rawAfterCorruptBoot).toBe('{corrupt-json!!!')

    // 2. Valid user changes persist across reload
    await page.evaluate(() => {
      window.localStorage.removeItem('mayur-lab-state-v1')
    })
    await page.reload({ waitUntil: 'domcontentloaded' })
    await expect(page.getByRole('heading', { level: 1, name: /Kubernetes Playground/i })).toBeVisible()

    const increaseBtn = page.getByRole('button', { name: 'Increase desired replicas' })
    await increaseBtn.click()
    await increaseBtn.click()

    const replicaInput = page.locator('#lab-replica-input')
    await expect(replicaInput).toHaveValue('5')
    await waitForPersistedDesiredReplicas(page, 5)

    await page.reload({ waitUntil: 'domcontentloaded' })
    await expect(page.locator('#lab-replica-input')).toHaveValue('5')

    errors.assertNone('localStorage persistence')
  })
})
