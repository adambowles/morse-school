import { createServer } from 'node:http'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { resolve, extname } from 'node:path'
import { APP_VERSION } from '../version.mjs'

const types = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css',
  '.js': 'text/javascript',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.webmanifest': 'application/manifest+json'
}

export function app(store, root = 'dist') {
  // Only serve known build outputs. No URL is used as an on-disk path.
  const assets = new Map()
  if (existsSync(root)) {
    for (const file of readdirSync(root, { recursive: true })) {
      const type = types[extname(file)]
      if (type) assets.set('/' + file.replaceAll('\\', '/'), [type, readFileSync(resolve(root, file))])
    }
  }
  return createServer({ requestTimeout: 15000 }, async (req, res) => {
    const path = req.url.split('?')[0]
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'self'; style-src 'self' 'unsafe-inline'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'"
    )
    res.setHeader('Cache-Control', 'no-store')
    const json = (status, data) => {
      res.writeHead(status, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify(data))
    }
    try {
      if (req.method === 'GET' || req.method === 'HEAD') {
        if (path === '/api/health') {
          const ok = store.healthy()
          return json(ok ? 200 : 503, { ok, version: APP_VERSION })
        }
        if (path === '/api/state') return json(200, store.state())
        const asset = assets.get(path === '/' ? '/index.html' : path)
        if (asset) {
          if (path.startsWith('/assets/')) res.setHeader('Cache-Control', 'public,max-age=31536000,immutable')
          res.writeHead(200, { 'Content-Type': asset[0] })
          return res.end(asset[1])
        }
      }
      if (req.method === 'POST' && ['/api/settings', '/api/sessions'].includes(path)) {
        if (
          req.headers['sec-fetch-site'] === 'cross-site' ||
          !/^application\/json(?:;|$)/i.test(req.headers['content-type'] || '')
        ) {
          return json(403, { error: 'Use a same-origin JSON request.' })
        }
        const chunks = []
        let size = 0
        for await (const part of req) {
          if ((size += part.length) > 16384) return json(413, { error: 'Request too large' })
          chunks.push(part)
        }
        let body
        try {
          body = JSON.parse(Buffer.concat(chunks).toString())
        } catch {}
        if (!body || typeof body !== 'object' || Array.isArray(body))
          return json(400, { error: 'Invalid data' })
        if (path === '/api/settings') store.settings(body)
        else store.finish(body)
        return json(200, store.state())
      }
      json(404, { error: 'Not found' })
    } catch (err) {
      if (err instanceof RangeError) return json(400, { error: err.message })
      console.error('Request failed', err.code || err.name)
      json(500, { error: 'Storage unavailable. Check the server and try again.' })
    }
  })
}
