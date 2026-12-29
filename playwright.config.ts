import fs from 'node:fs'
import { chromium, defineConfig, devices, firefox, webkit } from '@playwright/test'

const PORT = Number(process.env.PLAYWRIGHT_PORT || 4173)
const BASE_URL = process.env.PLAYWRIGHT_BASE_URL || `http://localhost:${PORT}`

const FALLBACK_CHROMIUM_CANDIDATES = [
  '/home/mayur/.cache/ms-playwright/chromium-1260/chrome-linux64/chrome',
  '/home/mayur/.cache/ms-playwright/chromium_headless_shell-1260/chrome-headless-shell-linux64/chrome-headless-shell',
  '/usr/bin/google-chrome',
]

function resolveChromiumExecutablePath(): string | undefined {
  if (process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH) {
    return process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH
  }
  try {
    const defaultPath = chromium.executablePath()
    if (defaultPath && fs.existsSync(defaultPath)) {
      return undefined
    }
  } catch {
    // Fall through to cached binary candidates
  }
  return FALLBACK_CHROMIUM_CANDIDATES.find((candidate) => fs.existsSync(candidate))
}

function hasPlaywrightBrowserBinary(browserType: typeof firefox | typeof webkit): boolean {
  try {
    const binPath = browserType.executablePath()
    return Boolean(binPath && fs.existsSync(binPath))
  } catch {
    return false
  }
}

const chromiumExecutablePath = resolveChromiumExecutablePath()
const chromiumLaunchOptions = chromiumExecutablePath
  ? { executablePath: chromiumExecutablePath }
  : undefined

// Firefox / WebKit projects are conditionally enabled only when local binaries exist
// (currently Chromium 1260 is cached under ~/.cache/ms-playwright; Firefox & WebKit are absent).
const projects = [
  {
    name: 'chromium-desktop',
    use: {
      ...devices['Desktop Chrome'],
      viewport: { width: 1440, height: 900 },
      ...(chromiumLaunchOptions ? { launchOptions: chromiumLaunchOptions } : {}),
    },
  },
  {
    name: 'chromium-mobile',
    use: {
      ...devices['Pixel 5'],
      viewport: { width: 390, height: 844 },
      ...(chromiumLaunchOptions ? { launchOptions: chromiumLaunchOptions } : {}),
    },
  },
  ...(hasPlaywrightBrowserBinary(firefox)
    ? [
        {
          name: 'firefox-desktop',
          use: {
            ...devices['Desktop Firefox'],
            viewport: { width: 1440, height: 900 },
          },
        },
      ]
    : []),
  ...(hasPlaywrightBrowserBinary(webkit)
    ? [
        {
          name: 'webkit-desktop',
          use: {
            ...devices['Desktop Safari'],
            viewport: { width: 1440, height: 900 },
          },
        },
      ]
    : []),
]

export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : undefined,
  outputDir: 'test-results',
  reporter: [
    ['list'],
    ['html', { outputFolder: 'playwright-report', open: 'never' }],
  ],
  use: {
    baseURL: BASE_URL,
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
  },
  projects,
  webServer: {
    command: `npm run preview -- --port ${PORT} --strictPort`,
    url: BASE_URL,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
})
