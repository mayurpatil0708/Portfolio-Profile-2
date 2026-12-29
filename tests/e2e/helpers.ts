import { expect, type Page } from '@playwright/test'

export interface CapturedErrors {
  consoleErrors: string[]
  pageErrors: string[]
  assertNone: (contextLabel?: string) => void
}

export function attachErrorListeners(page: Page): CapturedErrors {
  const consoleErrors: string[] = []
  const pageErrors: string[] = []

  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      consoleErrors.push(msg.text())
    }
  })

  page.on('pageerror', (err) => {
    pageErrors.push(err instanceof Error ? err.message : String(err))
  })

  return {
    consoleErrors,
    pageErrors,
    assertNone(contextLabel = 'page') {
      expect(
        consoleErrors,
        `Unexpected console.error on ${contextLabel}: ${consoleErrors.join(' | ')}`,
      ).toEqual([])
      expect(
        pageErrors,
        `Unexpected pageerror on ${contextLabel}: ${pageErrors.join(' | ')}`,
      ).toEqual([])
    },
  }
}

export async function gotoAndExpectOk(page: Page, path: string): Promise<void> {
  const response = await page.goto(path, { waitUntil: 'domcontentloaded' })
  expect(response, `Expected HTTP response for ${path}`).not.toBeNull()
  expect(response!.status(), `Expected HTTP 200 for ${path}`).toBe(200)
  await expect(page.locator('#root')).not.toBeEmpty()
}

export async function assertNoHorizontalOverflow(page: Page): Promise<void> {
  const dims = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }))
  expect(
    dims.scrollWidth,
    `Horizontal overflow detected: scrollWidth=${dims.scrollWidth}, innerWidth=${dims.innerWidth}`,
  ).toBeLessThanOrEqual(dims.innerWidth)
}

export async function waitForPersistedDesiredReplicas(
  page: Page,
  expectedReplicas: number,
): Promise<void> {
  await expect
    .poll(async () => {
      return page.evaluate(() => {
        const raw = window.localStorage.getItem('mayur-lab-state-v1')
        if (!raw) return null
        try {
          const parsed = JSON.parse(raw) as { cluster?: { desiredReplicas?: number } }
          return parsed.cluster?.desiredReplicas ?? null
        } catch {
          return null
        }
      })
    })
    .toBe(expectedReplicas)
}

export interface RgbTuple {
  r: number
  g: number
  b: number
  a: number
}

export function parseCssColor(color: string): RgbTuple | null {
  const match = color
    .trim()
    .match(/^rgba?\(\s*(\d+(?:\.\d+)?)\s*,\s*(\d+(?:\.\d+)?)\s*,\s*(\d+(?:\.\d+)?)(?:\s*[,/]\s*(\d+(?:\.\d+)?))?\s*\)$/i)
  if (!match) return null
  return {
    r: Number(match[1]),
    g: Number(match[2]),
    b: Number(match[3]),
    a: match[4] !== undefined ? Number(match[4]) : 1,
  }
}

function channelLuminance(channel255: number): number {
  const srgb = channel255 / 255
  return srgb <= 0.03928 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4
}

export function relativeLuminance(rgb: RgbTuple): number {
  return (
    0.2126 * channelLuminance(rgb.r) +
    0.7152 * channelLuminance(rgb.g) +
    0.0722 * channelLuminance(rgb.b)
  )
}

export function contrastRatio(fg: string, bg: string): number {
  const fgRgb = parseCssColor(fg)
  const bgRgb = parseCssColor(bg)
  if (!fgRgb || !bgRgb) {
    throw new Error(`Unable to parse CSS colors: fg="${fg}", bg="${bg}"`)
  }
  const l1 = relativeLuminance(fgRgb)
  const l2 = relativeLuminance(bgRgb)
  const lighter = Math.max(l1, l2)
  const darker = Math.min(l1, l2)
  return (lighter + 0.05) / (darker + 0.05)
}
