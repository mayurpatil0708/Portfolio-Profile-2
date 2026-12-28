import { spawn } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'

const ROOT = resolve(import.meta.dirname, '..')
const OUT_PDF = resolve(ROOT, 'public/Mayur-Patil-Three-Tier-AWS-Architecture.pdf')
const PORT = 4189
const BASE_URL = `http://127.0.0.1:${PORT}/work/three-tier-aws/sheet`

mkdirSync(resolve(ROOT, 'public'), { recursive: true })

// Serve built dist/ on localhost
const preview = spawn('node', ['./node_modules/vite/bin/vite.js', 'preview', '--port', String(PORT), '--host', '127.0.0.1', '--strictPort'], {
  cwd: ROOT,
  stdio: 'ignore',
})

const userDataDir = `/tmp/chrome-sheet-${Date.now()}`
const chrome = spawn(
  'google-chrome',
  [
    '--headless=new',
    '--no-sandbox',
    '--disable-gpu',
    '--remote-debugging-port=9235',
    `--user-data-dir=${userDataDir}`,
    'about:blank',
  ],
  { stdio: 'ignore' },
)

async function waitForServer(url) {
  for (let i = 0; i < 40; i++) {
    try {
      const res = await fetch(url)
      if (res.ok) return
    } catch {}
    await delay(150)
  }
  throw new Error(`Preview server did not start at ${url}`)
}

async function getWsUrl() {
  for (let i = 0; i < 40; i++) {
    try {
      const res = await fetch('http://127.0.0.1:9235/json/list')
      const pages = await res.json()
      const page = pages.find((p) => p.type === 'page')
      if (page?.webSocketDebuggerUrl) return page.webSocketDebuggerUrl
    } catch {}
    await delay(150)
  }
  throw new Error('Chrome CDP did not start')
}

try {
  await waitForServer(BASE_URL)
  const wsUrl = await getWsUrl()
  const ws = new WebSocket(wsUrl)
  await new Promise((res, rej) => {
    ws.addEventListener('open', res, { once: true })
    ws.addEventListener('error', rej, { once: true })
  })

  let id = 1
  const pending = new Map()
  ws.addEventListener('message', (ev) => {
    const msg = JSON.parse(ev.data)
    if (msg.id && pending.has(msg.id)) {
      const { resolve: r, reject: j } = pending.get(msg.id)
      pending.delete(msg.id)
      if (msg.error) j(new Error(msg.error.message))
      else r(msg.result)
    }
  })
  const send = (method, params = {}) =>
    new Promise((res, rej) => {
      const i = id++
      pending.set(i, { resolve: res, reject: rej })
      ws.send(JSON.stringify({ id: i, method, params }))
    })

  await send('Page.enable')
  await send('Emulation.setEmulatedMedia', { media: 'print' })
  await send('Page.navigate', { url: BASE_URL })
  await delay(1200)

  // Exact A4 landscape (297mm x 210mm -> 11.69in x 8.27in)
  const { data } = await send('Page.printToPDF', {
    landscape: true,
    printBackground: true,
    preferCSSPageSize: false,
    paperWidth: 11.69,
    paperHeight: 8.27,
    marginTop: 0.35,
    marginBottom: 0.35,
    marginLeft: 0.35,
    marginRight: 0.35,
    scale: 0.98,
  })

  writeFileSync(OUT_PDF, Buffer.from(data, 'base64'))
  console.log(`Generated ${OUT_PDF}`)
  ws.close()
} finally {
  chrome.kill('SIGKILL')
  preview.kill('SIGKILL')
}
