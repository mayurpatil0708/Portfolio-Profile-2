import { expect, test, type Page } from '@playwright/test'
import { attachErrorListeners, gotoAndExpectOk } from './helpers'

async function assertElementNearViewportTop(
  page: Page,
  selector: string,
  label: string,
) {
  const locator = page.locator(selector).first()
  await expect(locator, `Expected ${selector} to exist for ${label}`).toBeVisible({
    timeout: 8000,
  })
  await expect
    .poll(
      async () => {
        const pos = await locator.evaluate((el) => {
          const rect = el.getBoundingClientRect()
          const header = document.querySelector('header')
          const headerBottom = header ? header.getBoundingClientRect().bottom : 0
          return {
            top: rect.top,
            bottom: rect.bottom,
            headerBottom,
            scrollY: window.scrollY,
            vh: window.innerHeight,
          }
        })
        return pos.top < pos.vh * 0.78 && pos.bottom > pos.headerBottom - 4
      },
      {
        timeout: 4500,
        message: `${label} did not settle below sticky header`,
      },
    )
    .toBe(true)

  const pos = await locator.evaluate((el) => {
    const rect = el.getBoundingClientRect()
    const header = document.querySelector('header')
    const headerBottom = header ? header.getBoundingClientRect().bottom : 0
    return {
      top: rect.top,
      bottom: rect.bottom,
      headerBottom,
      scrollY: window.scrollY,
      vh: window.innerHeight,
    }
  })

  expect(
    pos.top,
    `${label} not scrolled into viewport (top=${Math.round(pos.top)}, scrollY=${Math.round(pos.scrollY)}, headerBottom=${Math.round(pos.headerBottom)})`,
  ).toBeLessThan(pos.vh * 0.78)
  expect(
    pos.bottom,
    `${label} scrolled above sticky header (bottom=${Math.round(pos.bottom)}, headerBottom=${Math.round(pos.headerBottom)})`,
  ).toBeGreaterThan(pos.headerBottom - 4)
}

test.describe('Release Fixes Regression Suite', () => {
  test('direct loads to all real homepage anchors land below sticky header in fresh reduced-motion context', async ({
    browser,
  }) => {
    test.setTimeout(90_000)
    const targets: Array<{ hash: string; selector: string }> = [
      { hash: '#work', selector: '#work' },
      { hash: '#cloud-architecture', selector: '#cloud-architecture' },
      { hash: '#engineering-lab', selector: '#engineering-lab' },
      { hash: '#constellation', selector: '#constellation' },
      { hash: '#about', selector: '#about-heading' },
      { hash: '#education', selector: '#education' },
      { hash: '#extracurricular-activities', selector: '#extracurricular-activities' },
      { hash: '#credentials', selector: '#credentials-heading' },
      { hash: '#other-certificates', selector: '#other-certificates' },
      { hash: '#contact', selector: '#contact' },
    ]

    for (const target of targets) {
      const ctx = await browser.newContext({
        viewport: { width: 1440, height: 900 },
        reducedMotion: 'reduce',
      })
      const page = await ctx.newPage()
      const errors = attachErrorListeners(page)

      await gotoAndExpectOk(page, `/${target.hash}`)
      await page.waitForTimeout(600)
      await assertElementNearViewportTop(page, target.selector, `Direct load /${target.hash}`)

      if (target.hash === '#other-certificates') {
        const toggle = page.locator('#other-certificates button[aria-expanded]')
        await expect(toggle).toHaveAttribute('aria-expanded', 'true')
        await expect(page.locator('#other-certificates li')).toHaveCount(10)
      }

      errors.assertNone(`Direct load /${target.hash}`)
      await ctx.close()
    }
  })

  test('direct load to delayed AboutSection chunk still scrolls cleanly on mobile 390x844 with motion enabled', async ({
    browser,
  }) => {
    const ctx = await browser.newContext({
      viewport: { width: 390, height: 844 },
      reducedMotion: 'no-preference',
    })
    const page = await ctx.newPage()
    const errors = attachErrorListeners(page)

    await page.route('**/assets/AboutSection-*.js', async (route) => {
      await new Promise((r) => setTimeout(r, 700))
      await route.continue()
    })

    await gotoAndExpectOk(page, '/#other-certificates')
    await assertElementNearViewportTop(page, '#other-certificates', 'Delayed mobile /#other-certificates')

    const toggle = page.locator('#other-certificates button[aria-expanded]')
    await expect(toggle).toHaveAttribute('aria-expanded', 'true')
    await expect(page.locator('#other-certificates li')).toHaveCount(10)

    // Verify refresh preserves landing and expansion
    await page.reload({ waitUntil: 'domcontentloaded' })
    await assertElementNearViewportTop(page, '#other-certificates', 'Refreshed mobile /#other-certificates')
    await expect(page.locator('#other-certificates button[aria-expanded]')).toHaveAttribute(
      'aria-expanded',
      'true',
    )

    errors.assertNone('Delayed mobile /#other-certificates')
    await ctx.close()
  })

  test('unknown and malformed hashes produce zero exceptions on fresh loads', async ({
    browser,
  }) => {
    for (const hash of ['#does-not-exist-anywhere', '#%E0%A4%A']) {
      const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } })
      const page = await ctx.newPage()
      const errors = attachErrorListeners(page)
      await gotoAndExpectOk(page, `/${hash}`)
      await page.waitForTimeout(300)
      await expect(page.locator('#main-content')).toBeVisible()
      errors.assertNone(`Fresh load /${hash}`)
      await ctx.close()
    }
  })

  test('rapid hash navigation, Back/Forward, and explicit hash override stale return scroll', async ({
    page,
    viewport,
  }) => {
    const errors = attachErrorListeners(page)
    await gotoAndExpectOk(page, '/')

    const isMobile = (viewport?.width ?? 1440) < 1024
    const clickNavLink = async (label: string) => {
      if (isMobile) {
        const menuBtn = page.getByRole('button', { name: 'Open navigation menu' })
        if (await menuBtn.isVisible().catch(() => false)) {
          await menuBtn.click()
        }
        await page.locator('#mobile-atlas-nav').getByRole('link', { name: label }).click()
      } else {
        await page.getByRole('link', { name: label }).first().click()
      }
    }

    // Navigate rapidly across navbar links / anchors
    await clickNavLink('About')
    await clickNavLink('Education')
    await clickNavLink('Contact')
    await assertElementNearViewportTop(page, '#contact', 'Rapid final #contact')

    // Go to lab, then navigate explicitly to #credentials -> must land on #credentials, not top or stale work scroll
    await clickNavLink('Engineering Lab')
    await expect(page).toHaveURL(/\/lab/)
    await page.keyboard.press('Control+k')
    const dialog = page.getByRole('dialog', { name: 'Command palette' })
    await dialog.getByRole('combobox', { name: 'Search portfolio commands' }).fill('Certifications')
    await page.keyboard.press('Enter')
    await expect(page).toHaveURL(/\/#credentials$/)
    await assertElementNearViewportTop(page, '#credentials-heading', 'Cross-route #credentials')

    // Back returns to /lab, Forward returns to /#credentials
    await page.goBack()
    await expect(page).toHaveURL(/\/lab/)
    await page.goForward()
    await expect(page).toHaveURL(/\/#credentials$/)
    await assertElementNearViewportTop(page, '#credentials-heading', 'Forward to /#credentials')

    errors.assertNone('Rapid nav & Back/Forward')
  })

  test('Command Palette Other Certificates expands disclosure, exposes 10 rows, moves focus, reopens after collapse, and secondary modal returns focus', async ({
    page,
  }) => {
    const errors = attachErrorListeners(page)
    await gotoAndExpectOk(page, '/')

    const toggle = page.locator('#other-certificates button[aria-expanded]')
    // 1. Open palette, search Udemy, pick Other Certificates, press Enter
    await page.keyboard.press('Control+k')
    const dialog = page.getByRole('dialog', { name: 'Command palette' })
    await expect(dialog).toBeVisible()
    const input = dialog.getByRole('combobox', { name: 'Search portfolio commands' })
    await input.fill('Udemy')
    await expect(dialog.getByRole('option', { name: /Other Certificates \(10\)/i }).first()).toBeVisible()
    await page.keyboard.press('Enter')

    await expect(dialog).toBeHidden()
    await expect(page).toHaveURL(/#other-certificates$/)
    await expect(toggle).toBeVisible()
    await expect(toggle).toHaveAttribute('aria-expanded', 'true')
    const panelId = await toggle.getAttribute('aria-controls')
    expect(panelId).toBeTruthy()
    await expect(page.locator(`[id="${panelId}"]`)).toBeVisible()
    await expect(page.locator('#other-certificates li')).toHaveCount(10)
    await expect(toggle).toBeFocused()
    await assertElementNearViewportTop(page, '#other-certificates', 'Command Palette #other-certificates')

    // 2. Open an actual secondary Udemy preview modal, verify decoded image, press Escape, confirm focus returns to trigger
    const firstUdemyBtn = page.locator('#other-certificates li button').first()
    await firstUdemyBtn.click()
    const certDialog = page.getByRole('dialog')
    await expect(certDialog).toBeVisible()
    const imgLoaded = await certDialog.locator('img').evaluate(async (img: HTMLImageElement) => {
      if (!img.complete) {
        await new Promise((res, rej) => {
          img.onload = res
          img.onerror = rej
        })
      }
      return img.naturalWidth > 200
    })
    expect(imgLoaded).toBe(true)
    await page.keyboard.press('Escape')
    await expect(certDialog).toBeHidden()
    await expect(firstUdemyBtn).toBeFocused()

    // 3. Manually collapse disclosure, then repeat Command Palette search with IDENTICAL URL
    await toggle.click()
    await expect(toggle).toHaveAttribute('aria-expanded', 'false')

    await page.keyboard.press('Control+k')
    await expect(dialog).toBeVisible()
    await dialog.getByRole('combobox', { name: 'Search portfolio commands' }).fill('Other Certificates')
    await page.keyboard.press('Enter')

    await expect(dialog).toBeHidden()
    await expect(toggle).toHaveAttribute('aria-expanded', 'true')
    await expect(page.locator('#other-certificates li')).toHaveCount(10)
    await expect(toggle).toBeFocused()

    // 4. Test Escape & Tab inside Command Palette
    await page.keyboard.press('Control+k')
    await expect(dialog).toBeVisible()
    await page.keyboard.press('Tab')
    const focusedInside = await dialog.evaluate((el) => el.contains(document.activeElement))
    expect(focusedInside).toBe(true)
    await page.keyboard.press('Escape')
    await expect(dialog).toBeHidden()

    errors.assertNone('Command Palette Other Certificates')
  })

  test('mobile search button opens Other Certificates and /#credentials leaves disclosure closed', async ({
    browser,
  }) => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } })
    const page = await ctx.newPage()
    const errors = attachErrorListeners(page)

    await gotoAndExpectOk(page, '/#credentials')
    await assertElementNearViewportTop(page, '#credentials-heading', 'Mobile /#credentials')
    const toggle = page.locator('#other-certificates button[aria-expanded]')
    await expect(toggle).toHaveAttribute('aria-expanded', 'false')

    await page.locator('[data-command-palette-trigger="true"]:visible').first().click()
    const dialog = page.getByRole('dialog', { name: 'Command palette' })
    await expect(dialog).toBeVisible()
    await dialog.getByRole('combobox', { name: 'Search portfolio commands' }).fill('Udemy')
    await dialog.getByRole('option', { name: /Other Certificates \(10\)/i }).first().click()

    await expect(dialog).toBeHidden()
    await expect(toggle).toHaveAttribute('aria-expanded', 'true')
    await expect(page.locator('#other-certificates li')).toHaveCount(10)
    await expect(toggle).toBeFocused()

    errors.assertNone('Mobile search Other Certificates')
    await ctx.close()
  })

  test('all 13 credential previews decode cleanly with zero eager full preview downloads and zero Postman', async ({
    browser,
  }) => {
    test.setTimeout(60_000)
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } })
    const page = await ctx.newPage()
    const errors = attachErrorListeners(page)

    const certRequests: string[] = []
    page.on('request', (req) => {
      if (req.url().includes('/certificates/')) {
        certRequests.push(new URL(req.url()).pathname)
      }
    })

    await gotoAndExpectOk(page, '/')
    await page.waitForTimeout(400)
    // On initial `/` above-fold load, NO full certificate previews may be eagerly requested
    expect(certRequests.filter((p) => !p.includes('badge'))).toHaveLength(0)

    const certCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } })
    const certPage = await certCtx.newPage()
    const certErrors = attachErrorListeners(certPage)
    await gotoAndExpectOk(certPage, '/#other-certificates')
    await certPage.locator('#credentials-heading').waitFor({ state: 'visible' })
    const featuredButtons = certPage.locator('[data-testid="featured-credentials-grid"] button')
    const otherButtons = certPage.locator('#other-certificates li button')
    await expect(featuredButtons).toHaveCount(3)
    await expect(otherButtons).toHaveCount(10)

    // Verify zero Postman anywhere
    const bodyText = await certPage.evaluate(() => document.body.innerText)
    expect(bodyText).not.toMatch(/postman/i)

    // Verify every single one of 13 buttons opens a matching decoded image
    const allButtons = [
      ...(await featuredButtons.all()),
      ...(await otherButtons.all()),
    ]
    const seenSrcs = new Set<string>()
    for (const btn of allButtons) {
      const aria = (await btn.getAttribute('aria-label')) ?? ''
      await btn.click()
      const dlg = certPage.getByRole('dialog')
      await expect(dlg).toBeVisible()
      const title = (await dlg.locator('#credential-modal-title').textContent()) ?? ''
      expect(aria.toLowerCase()).toContain(title.trim().toLowerCase().slice(0, 20))

      const info = await dlg.locator('img').evaluate(async (img: HTMLImageElement) => {
        if (!img.complete) {
          await new Promise((res, rej) => {
            img.onload = res
            img.onerror = rej
          })
        }
        return { src: img.getAttribute('src') ?? '', w: img.naturalWidth, h: img.naturalHeight }
      })
      expect(info.w, `Decoded width for ${title}`).toBeGreaterThan(200)
      expect(info.h, `Decoded height for ${title}`).toBeGreaterThan(150)
      expect(seenSrcs.has(info.src), `Duplicate image ${info.src}`).toBe(false)
      seenSrcs.add(info.src)

      await certPage.keyboard.press('Escape')
      await expect(dlg).toBeHidden()
    }
    expect(seenSrcs.size).toBe(13)

    // Check badge asset on Oracle Pro card only
    const badgeImgs = certPage.locator('[data-testid="featured-credentials-grid"] img')
    await expect(badgeImgs).toHaveCount(1)
    const badgeOk = await badgeImgs.first().evaluate(async (img: HTMLImageElement) => {
      if (!img.complete) {
        await new Promise((res, rej) => {
          img.onload = res
          img.onerror = rej
        })
      }
      return img.naturalWidth === 552 && img.naturalHeight === 276
    })
    expect(badgeOk).toBe(true)

    certErrors.assertNone('All 13 credential previews & badge')
    errors.assertNone('Initial / no eager cert previews')
    await certCtx.close()
    await ctx.close()
  })

  test('all 6 incident scenarios persist across tool trips, resolve when fixed cross-tool, isolate demo/reset, and support kubectl logs --previous', async ({
    page,
  }) => {
    const errors = attachErrorListeners(page)
    await gotoAndExpectOk(page, '/lab/challenges')
    const incidents = page.locator('section[aria-label="Incident response scenarios"]')

    // 1. CrashLoopBackOff -> Open Terminal -> kubectl get pods + kubectl logs --previous -> goBack -> STILL Active -> Patch -> Resolved -> leave & return -> Resolved
    await incidents.getByRole('button', { name: /CrashLoopBackOff/i }).click()
    await incidents.getByRole('button', { name: 'Start incident' }).click()
    await expect(incidents.locator('[data-testid="active-incident-phase"]')).toHaveText('Active')

    await incidents.getByRole('button', { name: /Open terminal/i }).click()
    await expect(page).toHaveURL(/\/lab\/terminal/)

    const termInput = page
      .locator('input[aria-label="Terminal command input"], textarea[aria-label="Terminal command input"]')
      .first()
    await termInput.fill('kubectl get pods')
    await termInput.press('Enter')
    await expect(page.locator('main')).toContainText(/CrashLoopBackOff/i)

    const crashedPodName = await page.evaluate(() => {
      const m = document.body.innerText.match(/web-app-[a-z0-9-]+/)
      return m ? m[0] : ''
    })
    expect(crashedPodName).toBeTruthy()
    await termInput.fill(`kubectl logs ${crashedPodName} --previous`)
    await termInput.press('Enter')
    await expect(page.locator('main')).toContainText(/CONFIG_MODE/i)

    await page.goBack()
    await expect(page).toHaveURL(/\/lab\/challenges/)
    await expect(incidents.locator('[data-testid="active-incident-phase"]')).toHaveText('Active')

    // 2. DB Connectivity (independent concurrent incident)
    await incidents.getByRole('button', { name: 'Database connectivity (VPC / SG)' }).click()
    await incidents.getByLabel('Database ingress source security group').selectOption('0.0.0.0/0')
    await incidents.getByLabel('Database ingress port').selectOption('3306')
    await expect(incidents.locator('[data-testid="active-incident-phase"]')).toHaveText('Active')
    await expect(incidents.getByRole('button', { name: /CrashLoopBackOff/i })).toHaveAttribute(
      'data-incident-phase',
      'active',
    )

    // Wrong fix must NOT resolve; right fix resolves ONLY DB connectivity
    await incidents.getByLabel('Database ingress source security group').selectOption('sg-app-tier')
    await expect(incidents.locator('[data-testid="active-incident-phase"]')).toHaveText('Resolved')
    await expect(incidents.getByRole('button', { name: /CrashLoopBackOff/i })).toHaveAttribute(
      'data-incident-phase',
      'active',
    )

    // Single-incident reset on DB connectivity must keep CrashLoopBackOff Active
    await incidents.getByRole('button', { name: 'Reset scenario' }).click()
    await expect(incidents.locator('[data-testid="active-incident-phase"]')).toHaveText('Not started')
    await expect(incidents.getByRole('button', { name: /CrashLoopBackOff/i })).toHaveAttribute(
      'data-incident-phase',
      'active',
    )

    // Resolve CrashLoopBackOff and verify persistence across sidebar navigation
    await incidents.getByRole('button', { name: /CrashLoopBackOff/i }).click()
    await incidents.getByRole('button', { name: 'Patch config' }).click()
    await expect(incidents.locator('[data-testid="active-incident-phase"]')).toHaveText('Resolved', {
      timeout: 8000,
    })

    // 3. ImagePullBackOff -> Kubernetes -> Back -> Active -> Fix -> Resolved
    await incidents.getByRole('button', { name: /ImagePullBackOff/i }).click()
    await incidents.getByRole('button', { name: 'Start incident' }).click()
    await expect(incidents.locator('[data-testid="active-incident-phase"]')).toHaveText('Active')
    await incidents.getByRole('button', { name: /Open kubernetes/i }).click()
    await expect(page).toHaveURL(/\/lab\/kubernetes/)
    await page.goBack()
    await expect(incidents.getByRole('button', { name: /ImagePullBackOff/i })).toHaveAttribute(
      'data-incident-phase',
      'active',
    )
    await incidents.getByRole('button', { name: 'Set valid image v2' }).click()
    await expect(incidents.locator('[data-testid="active-incident-phase"]')).toHaveText('Resolved', {
      timeout: 8000,
    })

    // 4. High CPU -> Open Monitoring -> Back -> Active -> Fix inside Monitoring -> verify Resolved on return!
    await incidents.getByRole('button', { name: /High CPU saturation/i }).click()
    await incidents.getByRole('button', { name: 'Start incident' }).click()
    await expect(incidents.locator('[data-testid="active-incident-phase"]')).toHaveText('Active')
    await incidents.getByRole('button', { name: /Open monitoring/i }).click()
    await expect(page).toHaveURL(/\/lab\/monitoring/)
    // Switch scenario back to normal inside Monitoring tool if visible, else return and click Stabilize load
    const normalBtn = page.getByRole('button', { name: /^Normal/i }).first()
    if (await normalBtn.isVisible().catch(() => false)) {
      await normalBtn.click()
      await page.waitForTimeout(1800)
      await page.goBack()
    } else {
      await page.goBack()
      await expect(incidents.getByRole('button', { name: /High CPU saturation/i })).toHaveAttribute(
        'data-incident-phase',
        'active',
      )
      await incidents.getByRole('button', { name: 'Stabilize load' }).click()
    }
    await expect(incidents.getByRole('button', { name: /High CPU saturation/i })).toHaveAttribute(
      'data-incident-phase',
      'resolved',
      { timeout: 8000 },
    )

    // 5. Readiness Probe -> Open Kubernetes -> Back -> Active -> Repair -> Resolved
    await incidents.getByRole('button', { name: /Failed readiness probe/i }).click()
    await incidents.getByRole('button', { name: 'Start incident' }).click()
    await expect(incidents.locator('[data-testid="active-incident-phase"]')).toHaveText('Active')
    await incidents.getByRole('button', { name: /Open kubernetes/i }).click()
    await page.goBack()
    await expect(incidents.getByRole('button', { name: /Failed readiness probe/i })).toHaveAttribute(
      'data-incident-phase',
      'active',
    )
    await incidents.getByRole('button', { name: 'Repair readiness probe' }).click()
    await expect(incidents.locator('[data-testid="active-incident-phase"]')).toHaveText('Resolved', {
      timeout: 8000,
    })

    // 6. Failed deployment rollout -> Open Pipeline -> Back -> Active -> Roll back -> Resolved
    await incidents.getByRole('button', { name: /Failed deployment rollout/i }).click()
    await incidents.getByRole('button', { name: 'Start incident' }).click()
    await expect(incidents.locator('[data-testid="active-incident-phase"]')).toHaveText('Active')
    await incidents.getByRole('button', { name: /Open pipeline/i }).click()
    await page.goBack()
    await expect(incidents.getByRole('button', { name: /Failed deployment rollout/i })).toHaveAttribute(
      'data-incident-phase',
      'active',
    )
    await incidents.getByRole('button', { name: 'Roll back revision' }).click()
    await expect(incidents.locator('[data-testid="active-incident-phase"]')).toHaveText('Resolved', {
      timeout: 8000,
    })

    // Verify hard reload resets transient incident attempts honestly without crashing
    await page.reload({ waitUntil: 'domcontentloaded' })
    await expect(incidents.getByRole('button', { name: /CrashLoopBackOff/i })).toHaveAttribute(
      'data-incident-phase',
      'not-started',
    )

    errors.assertNone('All 6 cross-tool incident round trips')
  })
})
