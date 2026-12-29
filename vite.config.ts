import fs from 'node:fs'
import path from 'node:path'
import { defineConfig, type Plugin } from 'vite'

function isMalformedRequestPath(rawUrl: string | undefined): boolean {
  if (!rawUrl) return false
  const pathname = rawUrl.split('?')[0]
  try {
    decodeURIComponent(pathname)
    return false
  } catch (err) {
    return err instanceof URIError
  }
}

function malformedUriFallbackPlugin(): Plugin {
  return {
    name: 'malformed-uri-spa-fallback',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        if (
          (req.method === 'GET' || req.method === 'HEAD') &&
          isMalformedRequestPath(req.url)
        ) {
          try {
            const indexPath = path.resolve(server.config.root, 'index.html')
            const rawHtml = fs.readFileSync(indexPath, 'utf-8')
            const transformed = await server.transformIndexHtml('/index.html', rawHtml)
            res.statusCode = 200
            res.setHeader('Content-Type', 'text/html; charset=utf-8')
            res.end(req.method === 'HEAD' ? undefined : transformed)
            return
          } catch (err) {
            return next(err)
          }
        }
        next()
      })
    },
    configurePreviewServer(server) {
      server.middlewares.use((req, res, next) => {
        if (req.method !== 'GET' && req.method !== 'HEAD') {
          return next()
        }
        const outDir = path.resolve(server.config.root, server.config.build.outDir)
        if (isMalformedRequestPath(req.url)) {
          const indexPath = path.join(outDir, 'index.html')
          if (fs.existsSync(indexPath)) {
            res.statusCode = 200
            res.setHeader('Content-Type', 'text/html; charset=utf-8')
            res.end(req.method === 'HEAD' ? undefined : fs.readFileSync(indexPath, 'utf-8'))
            return
          }
          return next()
        }
        const rawPath = (req.url || '/').split('?')[0].replace(/\/+$/, '')
        if (rawPath && rawPath !== '/' && !path.extname(rawPath)) {
          const safeRel = rawPath.replace(/^\/+/, '')
          const candidate = path.resolve(outDir, safeRel, 'index.html')
          if (candidate.startsWith(outDir + path.sep) && fs.existsSync(candidate)) {
            res.statusCode = 200
            res.setHeader('Content-Type', 'text/html; charset=utf-8')
            res.end(req.method === 'HEAD' ? undefined : fs.readFileSync(candidate, 'utf-8'))
            return
          }
        }
        next()
      })
    },
  }
}

export default defineConfig({
  plugins: [malformedUriFallbackPlugin()],
})
