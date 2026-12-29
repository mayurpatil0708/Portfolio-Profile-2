import { expect, test } from '@playwright/test'
import {
  attachErrorListeners,
  contrastRatio,
  gotoAndExpectOk,
  waitForPersistedDesiredReplicas,
} from './helpers'

test.describe('Section 1: Guided Walkthrough & Mobile Lab Entry (390×844)', () => {
  test.use({ viewport: { width: 390, height: 844 } })

  test('renders /lab guided entry above the fold and skip link moves focus into #lab-main-content', async ({
    page,
  }) => {
    const errors = attachErrorListeners(page)

    await gotoAndExpectOk(page, '/lab')

    // Skip link must read 'Skip to lab content' and target #lab-main-content
    const skipLink = page.locator('a.skip-link')
    await expect(skipLink).toHaveText('Skip to lab content')
    await expect(skipLink).toHaveAttribute('href', '#lab-main-content')

    await skipLink.focus()
    await skipLink.press('Enter')

    const focusInsideLabMain = await page.evaluate(() => {
      const main = document.getElementById('lab-main-content')
      const active = document.activeElement
      return Boolean(main && active && (active === main || main.contains(active)))
    })
    expect(focusInsideLabMain, 'Skip link should move focus into #lab-main-content').toBe(true)

    // Both guided entry triggers must be visible above the fold at 390x844
    const guidedSection = page.locator('section[aria-label="Guided deployment walkthrough"]')
    await expect(guidedSection).toBeVisible()

    const recruiterBtn = guidedSection.getByRole('button', { name: /Recruiter view/i })
    const engineerBtn = guidedSection.getByRole('button', { name: /Engineer view/i })
    await expect(recruiterBtn).toBeVisible()
    await expect(engineerBtn).toBeVisible()

    const recruiterBox = await recruiterBtn.boundingBox()
    const engineerBox = await engineerBtn.boundingBox()
    expect(recruiterBox).not.toBeNull()
    expect(engineerBox).not.toBeNull()
    expect(recruiterBox!.y + recruiterBox!.height).toBeLessThanOrEqual(844)
    expect(engineerBox!.y + engineerBox!.height).toBeLessThanOrEqual(844)

    errors.assertNone('/lab mobile guided entry & skip link')
  })

  test('Recruiter mode navigates steps 1->9, mutates real simulation state, opens Summary, and preserves prior workspace on Exit', async ({
    page,
  }) => {
    const errors = attachErrorListeners(page)

    // Seed prior normal workspace state: scale K8s replicas from 3 to 5
    await gotoAndExpectOk(page, '/lab/kubernetes')
    await expect(page.getByRole('heading', { level: 1, name: /Kubernetes Playground/i })).toBeVisible()
    const increaseBtn = page.getByRole('button', { name: 'Increase desired replicas' })
    await increaseBtn.click()
    await increaseBtn.click()
    await expect(page.locator('#lab-replica-input')).toHaveValue('5')
    await waitForPersistedDesiredReplicas(page, 5)

    // Go to /lab and start Recruiter walkthrough
    await gotoAndExpectOk(page, '/lab')
    await page
      .locator('section[aria-label="Guided deployment walkthrough"]')
      .getByRole('button', { name: /Recruiter view/i })
      .click()

    const journeyBar = page.locator('[aria-label="Guided deployment journey: From Commit to Recovery"]')
    await expect(journeyBar).toBeVisible()
    await expect(journeyBar).toHaveAttribute('data-journey-mode', 'recruiter')
    await expect(journeyBar).toHaveAttribute('data-journey-step', '1')
    await expect(page).toHaveURL(/\/lab\/pipeline/)

    const nextBtn = journeyBar.getByRole('button', { name: /Next journey step/i })

    // Step 2: Checks (pipeline executes — never idle)
    await nextBtn.click()
    await expect(journeyBar).toHaveAttribute('data-journey-step', '2')
    await expect(page).toHaveURL(/\/lab\/pipeline/)
    await expect(page.locator('section[aria-label="Pipeline controls"]')).not.toContainText('Idle', {
      timeout: 15_000,
    })

    // Step 3: Failure (enforcing quality gate fails)
    await nextBtn.click()
    await expect(journeyBar).toHaveAttribute('data-journey-step', '3')
    await expect(page).toHaveURL(/\/lab\/pipeline/)
    await expect(page.locator('section[aria-label="Pipeline controls"]')).toContainText(/Failed/i, {
      timeout: 15_000,
    })

    // Step 4: Fix (gate fixed & pipeline passes)
    await nextBtn.click()
    await expect(journeyBar).toHaveAttribute('data-journey-step', '4')
    await expect(page).toHaveURL(/\/lab\/pipeline/)
    await expect(page.locator('section[aria-label="Pipeline controls"]')).toContainText(/Passed/i, {
      timeout: 15_000,
    })

    // Step 5: Deploy
    await nextBtn.click()
    await expect(journeyBar).toHaveAttribute('data-journey-step', '5')
    await expect(page).toHaveURL(/\/lab\/pipeline/)

    // Step 6: Rollout -> auto-navigates to /lab/kubernetes
    await nextBtn.click()
    await expect(journeyBar).toHaveAttribute('data-journey-step', '6')
    await expect(page).toHaveURL(/\/lab\/kubernetes/)
    await expect(page.getByRole('heading', { level: 1, name: /Kubernetes Playground/i })).toBeVisible()
    await expect(page.locator('main')).toContainText(/v2/i, { timeout: 15_000 })

    // Step 7: Alert -> auto-navigates to /lab/monitoring with active alert
    await nextBtn.click()
    await expect(journeyBar).toHaveAttribute('data-journey-step', '7')
    await expect(page).toHaveURL(/\/lab\/monitoring/)
    await expect(page.getByRole('heading', { level: 1, name: /Monitoring Dashboard/i })).toBeVisible()
    await expect(page.locator('main')).toContainText(/alert|critical|warning|readiness/i, {
      timeout: 15_000,
    })

    // Step 8: Recover -> auto-navigates to /lab/terminal
    await nextBtn.click()
    await expect(journeyBar).toHaveAttribute('data-journey-step', '8')
    await expect(page).toHaveURL(/\/lab\/terminal/)
    await expect(page.getByRole('heading', { level: 1, name: /Linux Terminal/i })).toBeVisible()

    // Step 9: Summary -> auto-navigates to /lab home & enables Finish button
    await nextBtn.click()
    await expect(journeyBar).toHaveAttribute('data-journey-step', '9')
    await expect(page).toHaveURL(/\/lab\/?$/)
    await expect(page.getByRole('heading', { level: 1, name: /Engineering Lab/i })).toBeVisible()

    const finishBtn = journeyBar.getByRole('button', { name: /Finish and view summary/i })
    await expect(finishBtn).toBeVisible()
    await expect(finishBtn).toBeEnabled()
    await finishBtn.click()

    // Verify Summary modal displays real simulation outcomes (and full 8/8 completion, not Partial)
    const summaryDialog = page.getByRole('dialog', {
      name: /Simulated Delivery & Recovery Outcomes/i,
    })
    await expect(summaryDialog).toBeVisible()
    await expect(summaryDialog).toContainText(/v2|quality/i)
    await expect(summaryDialog).not.toContainText(/Partial summary/i)

    // Exit and verify prior normal workspace state (5 replicas) was preserved
    const exitBtn = summaryDialog.getByRole('button', { name: /Exit/i }).first()
    await exitBtn.click()
    await expect(summaryDialog).toBeHidden()
    await expect(journeyBar).toBeHidden()

    await gotoAndExpectOk(page, '/lab/kubernetes')
    await expect(page.locator('#lab-replica-input')).toHaveValue('5')

    errors.assertNone('Recruiter mode walkthrough')
  })

  test('Engineer mode does not falsely mark skipped steps completed and tracks real actions', async ({
    page,
  }) => {
    const errors = attachErrorListeners(page)

    await gotoAndExpectOk(page, '/lab')
    await page
      .locator('section[aria-label="Guided deployment walkthrough"]')
      .getByRole('button', { name: /Engineer view/i })
      .click()

    const journeyBar = page.locator('[aria-label="Guided deployment journey: From Commit to Recovery"]')
    await expect(journeyBar).toBeVisible()
    await expect(journeyBar).toHaveAttribute('data-journey-mode', 'engineer')
    await expect(journeyBar).toHaveAttribute('data-journey-step', '1')
    await expect(page).toHaveURL(/\/lab\/pipeline/)

    // Complete real Step 1 action if needed (select release/v2, v2, quality-gate-failure)
    const controls = page.locator('section[aria-label="Pipeline controls"]')
    const selects = controls.locator('select')
    await selects.nth(0).selectOption('release/v2')
    await selects.nth(1).selectOption('v2')
    await selects.nth(2).selectOption('quality-gate-failure')

    const nextBtn = journeyBar.getByRole('button', { name: /Next journey step/i })

    // Advance through steps 2 -> 9 WITHOUT completing step actions
    for (let step = 2; step <= 9; step++) {
      await nextBtn.click()
      await expect(journeyBar).toHaveAttribute('data-journey-step', String(step))
    }

    // Pipeline was never executed in step 2, so Step 9 Summary must mark the run Partial and offer Resume
    const finishBtn = journeyBar.getByRole('button', { name: /Finish and view summary/i })
    await expect(finishBtn).toBeEnabled()
    await finishBtn.click()

    const summaryDialog = page.getByRole('dialog', {
      name: /Simulated Delivery & Recovery Outcomes/i,
    })
    await expect(summaryDialog).toBeVisible()
    await expect(summaryDialog).toContainText(/Partial summary/i)
    const resumeBtn = summaryDialog.getByRole('button', { name: /Resume step/i })
    await expect(resumeBtn).toBeVisible()

    // Resume into incomplete step 2 and perform the real Run pipeline action
    await resumeBtn.click()
    await expect(summaryDialog).toBeHidden()
    await expect(page).toHaveURL(/\/lab\/pipeline/)

    await controls.getByRole('button', { name: /Run pipeline/i }).click()
    await expect(controls).toContainText(/Running|Failed|Passed/i, { timeout: 10_000 })

    errors.assertNone('Engineer mode walkthrough')
  })

  test('handles rapid clicks, Restart, Exit, repeated runs, and avoids duplicate history traps', async ({
    page,
  }) => {
    const errors = attachErrorListeners(page)

    await gotoAndExpectOk(page, '/lab')
    const initialHistoryLength = await page.evaluate(() => window.history.length)

    await page
      .locator('section[aria-label="Guided deployment walkthrough"]')
      .getByRole('button', { name: /Recruiter view/i })
      .click()

    const journeyBar = page.locator('[aria-label="Guided deployment journey: From Commit to Recovery"]')
    await expect(journeyBar).toBeVisible()

    const nextBtn = journeyBar.getByRole('button', { name: /Next journey step/i })
    const prevBtn = journeyBar.getByRole('button', { name: /Previous journey step/i })

    // Rapid clicks across pipeline steps should not crash or push duplicate /lab/pipeline entries
    await nextBtn.click()
    await nextBtn.click()
    await nextBtn.click()
    await prevBtn.click()
    await expect(page).toHaveURL(/\/lab\/pipeline/)

    const historyAfterSameToolSteps = await page.evaluate(() => window.history.length)
    expect(historyAfterSameToolSteps - initialHistoryLength).toBeLessThanOrEqual(2)

    // Restart resets cleanly to Step 1
    await journeyBar.getByRole('button', { name: 'Restart guided journey' }).click()
    await expect(journeyBar).toHaveAttribute('data-journey-step', '1')
    await expect(page).toHaveURL(/\/lab\/pipeline/)

    // Exit closes journey cleanly
    await journeyBar.getByRole('button', { name: 'Exit guided journey' }).click()
    await expect(journeyBar).toBeHidden()

    // Start a repeated run from /lab
    await gotoAndExpectOk(page, '/lab')
    await page
      .locator('section[aria-label="Guided deployment walkthrough"]')
      .getByRole('button', { name: /Recruiter view/i })
      .click()
    await expect(journeyBar).toBeVisible()
    await expect(journeyBar).toHaveAttribute('data-journey-step', '1')

    errors.assertNone('Rapid clicks, restart, exit, and repeated runs')
  })
})

test.describe('Section 2: Midnight Infrastructure, Theme Contrast & Accessibility', () => {
  test('offers only Light, Dark, and System theme preferences in Navbar and Command Palette', async ({
    page,
  }) => {
    const errors = attachErrorListeners(page)
    await page.setViewportSize({ width: 1440, height: 900 })
    await gotoAndExpectOk(page, '/')

    const themeGroup = page.getByRole('group', { name: /Color theme/i })
    const themeButtons = themeGroup.getByRole('button')
    await expect(themeButtons).toHaveCount(3)
    await expect(themeButtons.nth(0)).toContainText('Dark')
    await expect(themeButtons.nth(1)).toContainText('Light')
    await expect(themeButtons.nth(2)).toContainText('System')

    // Command palette Theme commands should also only contain Dark, Light, System
    await page.keyboard.press('Control+k')
    const dialog = page.getByRole('dialog', { name: 'Command palette' })
    await expect(dialog).toBeVisible()
    const themeOptions = dialog.getByRole('option', { name: /^Theme:/i })
    await expect(themeOptions).toHaveCount(3)
    await page.keyboard.press('Escape')

    errors.assertNone('Theme preferences count')
  })

  test('renders Midnight Infrastructure Dark (#080D16 / #F1F5F9) and Light (#F3F6FA / #0F172A) on /lab with zero first-paint flash', async ({
    browser,
  }) => {
    for (const targetTheme of ['dark', 'light'] as const) {
      const oppositeScheme = targetTheme === 'light' ? 'dark' : 'light'
      const context = await browser.newContext({
        viewport: { width: 1440, height: 900 },
        colorScheme: oppositeScheme,
      })
      const page = await context.newPage()
      const errors = attachErrorListeners(page)

      // Seed theme and install mutation tracker before any page script executes
      await page.addInitScript((theme) => {
        window.localStorage.setItem('portfolio-theme', theme)
        ;(window as unknown as { __themeTransitions?: string[] }).__themeTransitions = []
        const observer = new MutationObserver((records) => {
          for (const rec of records) {
            if (rec.attributeName === 'data-theme' && document.documentElement) {
              ;(window as unknown as { __themeTransitions?: string[] }).__themeTransitions!.push(
                document.documentElement.dataset.theme ?? '',
              )
            }
          }
        })
        observer.observe(document, {
          attributes: true,
          subtree: true,
          attributeFilter: ['data-theme'],
        })
      }, targetTheme)

      await gotoAndExpectOk(page, '/lab')
      await expect(page.getByRole('heading', { level: 1, name: /Engineering Lab/i })).toBeVisible()

      const themeState = await page.evaluate(() => ({
        current: document.documentElement.dataset.theme,
        transitions: (window as unknown as { __themeTransitions?: string[] }).__themeTransitions ?? [],
      }))

      expect(themeState.current).toBe(targetTheme)
      for (const seen of themeState.transitions) {
        expect(seen, `Unexpected first-paint theme flash when seeded to ${targetTheme}`).toBe(
          targetTheme,
        )
      }

      const labStyles = await page.evaluate(() => {
        const el =
          document.querySelector<HTMLElement>('.lab-workspace .lab-workspace') ??
          document.querySelector<HTMLElement>('.lab-workspace') ??
          document.querySelector<HTMLElement>('#lab-main-content')
        if (!el) return null
        const cs = window.getComputedStyle(el)
        return {
          backgroundColor: cs.backgroundColor,
          color: cs.color,
        }
      })

      expect(labStyles).not.toBeNull()
      if (targetTheme === 'dark') {
        expect(labStyles!.backgroundColor).toBe('rgb(8, 13, 22)')
        expect(labStyles!.color).toBe('rgb(241, 245, 249)')
      } else {
        expect(labStyles!.backgroundColor).toBe('rgb(243, 246, 250)')
        expect(labStyles!.color).toBe('rgb(15, 23, 42)')
      }

      errors.assertNone(`/lab ${targetTheme} theme`)
      await context.close()
    }
  })

  test('ensures native <select> elements maintain >= 4.5:1 contrast in both Light and Dark themes', async ({
    browser,
  }) => {
    for (const theme of ['dark', 'light'] as const) {
      const context = await browser.newContext({ viewport: { width: 1440, height: 900 } })
      const page = await context.newPage()
      const errors = attachErrorListeners(page)

      await page.addInitScript((t) => {
        window.localStorage.setItem('portfolio-theme', t)
      }, theme)

      for (const entry of [
        { route: '/lab/pipeline', heading: /CI\/CD Pipeline Simulator/i },
        { route: '/lab/aws-cost', heading: /AWS Cost Estimator/i },
      ]) {
        await gotoAndExpectOk(page, entry.route)
        await expect(page.getByRole('heading', { level: 1, name: entry.heading })).toBeVisible()
        await expect(page.locator('select').first()).toBeVisible()

        const selectStyles = await page.evaluate(() => {
          return Array.from(document.querySelectorAll('select')).map((sel) => {
            const cs = window.getComputedStyle(sel)
            return {
              ariaLabel: sel.getAttribute('aria-label') || sel.id || 'select',
              color: cs.color,
              backgroundColor: cs.backgroundColor,
            }
          })
        })

        expect(selectStyles.length).toBeGreaterThan(0)
        for (const item of selectStyles) {
          const ratio = contrastRatio(item.color, item.backgroundColor)
          expect(
            ratio,
            `Insufficient contrast (${ratio.toFixed(2)}) for <select> "${item.ariaLabel}" on ${entry.route} in ${theme} theme (fg=${item.color}, bg=${item.backgroundColor})`,
          ).toBeGreaterThanOrEqual(4.5)
        }
      }

      errors.assertNone(`Native <select> contrast (${theme})`)
      await context.close()
    }
  })

  test('toggles reduced-motion cleanly and manages focus trap + Escape return in mobile Navbar drawer', async ({
    page,
  }) => {
    const errors = attachErrorListeners(page)
    await page.setViewportSize({ width: 390, height: 844 })

    // 1. Reduced-motion toggle inside Lab
    await gotoAndExpectOk(page, '/lab/pipeline')
    const actionsBtn = page.getByRole('button', { name: 'Lab actions menu' })
    await actionsBtn.click()
    const motionItem = page.getByRole('menuitem', { name: /Reduce motion|Enable motion/i })
    await expect(motionItem).toBeVisible()
    await motionItem.click()
    expect(await page.evaluate(() => window.localStorage.getItem('portfolio-motion'))).toBe(
      'reduced',
    )

    await actionsBtn.click()
    await page.getByRole('menuitem', { name: /Enable motion/i }).click()
    expect(await page.evaluate(() => window.localStorage.getItem('portfolio-motion'))).toBe('full')

    // 2. Navbar mobile drawer focus trap & Escape focus restoration
    await gotoAndExpectOk(page, '/')
    const openMenuBtn = page.getByRole('button', { name: 'Open navigation menu' })
    await expect(openMenuBtn).toBeVisible()
    await openMenuBtn.click()

    const mobileDrawer = page.locator('#mobile-atlas-nav')
    await expect(mobileDrawer).toBeVisible()
    await expect(mobileDrawer).toHaveAttribute('role', 'dialog')
    await expect(mobileDrawer).toHaveAttribute('aria-modal', 'true')

    // Focus should enter the drawer and stay inside across Tab presses
    await page.waitForFunction(() => {
      const drawer = document.getElementById('mobile-atlas-nav')
      return Boolean(drawer && drawer.contains(document.activeElement))
    })

    for (let i = 0; i < 12; i++) {
      await page.keyboard.press('Tab')
      const trapped = await page.evaluate(() => {
        const drawer = document.getElementById('mobile-atlas-nav')
        return Boolean(drawer && drawer.contains(document.activeElement))
      })
      expect(trapped, `Focus escaped #mobile-atlas-nav on Tab #${i + 1}`).toBe(true)
    }

    // Pressing Escape closes the drawer and returns focus to the trigger button
    await page.keyboard.press('Escape')
    await expect(mobileDrawer).toBeHidden()
    await expect(openMenuBtn).toBeFocused()

    errors.assertNone('Reduced motion & Navbar mobile drawer')
  })
})
