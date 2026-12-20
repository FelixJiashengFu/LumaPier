'use strict'

const { spawn } = require('node:child_process')
const { once } = require('node:events')
const { get } = require('node:http')
const { createServer } = require('node:net')
const { join } = require('node:path')
const { readFile } = require('node:fs/promises')
const { Readable } = require('node:stream')
const { createInterface } = require('node:readline')

async function freePort() {
  const server = createServer()
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const port = server.address().port
  await new Promise(resolve => server.close(resolve))
  return port
}

function environment(port, scratch) {
  const env = { ...process.env, LUMAPIER_PORT: String(port) }
  for (const key of ['NODE_OPTIONS', 'NODE_PATH', 'NODE_REPL_HISTORY', 'ELECTRON_RUN_AS_NODE']) delete env[key]
  if (scratch) {
    env.LUMAPIER_HOME = join(scratch, 'data')
    env.LUMAPIER_HISTORY = env.LUMAPIER_WATCH = '0'
    delete env.LUMAPIER_TOKEN
  }
  return env
}

// Reuse the same ownership handshake as the Windows host. We never send an
// HTTP shutdown request to another instance that was running before launch.
function service({ root, runtime, port, scratch }, lost) {
  const child = spawn(runtime, ['desktop/service.mjs'], {
    cwd: root, env: environment(port, scratch), windowsHide: true,
    stdio: ['pipe', 'pipe', 'ignore']
  })
  child.stdin.on('error', () => {})
  const lines = createInterface({ input: child.stdout })
  let active = false
  const ready = new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Service startup timed out')), 15000)
    lines.once('line', line => {
      clearTimeout(timer)
      const owned = line === 'READY owned ' + port
      if (!owned && (scratch || line !== 'READY shared ' + port)) {
        reject(new Error(line === 'ERROR port' ? 'Port ' + port + ' is in use' : 'Could not start LumaPier service'))
        return
      }
      active = true
      resolve(owned)
    })
    child.once('error', () => reject(new Error('Bundled Node.js runtime did not start')))
    child.once('close', () => {
      clearTimeout(timer)
      if (active) lost()
      else reject(new Error('Service closed during startup'))
    })
  })
  async function stop() {
    active = false
    if (child.exitCode !== null || child.signalCode !== null || !child.pid) return
    const done = once(child, 'close').catch(() => {})
    const force = setTimeout(() => child.kill('SIGKILL'), 3500)
    child.stdin.end('stop\n')
    await done
    clearTimeout(force)
  }
  return { ready, stop }
}

// Never load scripts or HTML from the listening process, even in shared mode.
// Only the UI's read-only endpoints are forwarded, without cookies, proxies,
// custom request headers, redirections, or arbitrary URLs.
function readAPI(path, port, signal) {
  return new Promise(resolve => {
    const type = path === '/api/stream' ? 'text/event-stream' : 'application/json'
    // A short, empty SSE response keeps native EventSource retries active
    // while the desktop process restarts a service that has disappeared.
    const unavailable = () => resolve(path === '/api/stream'
      ? new Response('retry: 2500\n\n', { headers: { 'Content-Type': type } })
      : new Response(null, { status: 503 }))
    const req = get({ host: '127.0.0.1', port, path, agent: false, signal }, res => {
      if (res.statusCode !== 200 || res.headers['content-type']?.split(';')[0] !== type) {
        res.destroy()
        unavailable()
        return
      }
      resolve(new Response(Readable.toWeb(res), {
        headers: { 'Content-Type': type + '; charset=utf-8', 'Cache-Control': 'no-store' }
      }))
    })
    req.setTimeout(35000, () => req.destroy())
    req.on('error', unavailable)
  })
}

function confine(session, { root, origin, port }) {
  const types = { js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', html: 'text/html' }
  const policy = "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; " +
    "img-src 'self' data: blob:; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'"
  const trusted = url => url.startsWith(origin + '/')
  const permit = (web, permission) => permission === 'clipboard-sanitized-write' &&
    !!web && !web.isDestroyed() && trusted(web.getURL())
  session.setPermissionRequestHandler((web, permission, callback) => callback(permit(web, permission)))
  session.setPermissionCheckHandler(permit)
  session.on('will-download', event => event.preventDefault())
  session.webRequest.onBeforeRequest((details, callback) => callback({
    cancel: !trusted(details.url) || details.method !== 'GET'
  }))
  session.protocol.handle('http', async request => {
    if (request.method !== 'GET' || !trusted(request.url)) return new Response(null, { status: 403 })
    const path = new URL(request.url).pathname
    if (['/api/stream', '/api/local', '/api/state'].includes(path)) return readAPI(path, port, request.signal)
    const file = path === '/' ? 'index.html' : path.slice(1)
    if (/^[a-z][a-z0-9-]*\.(?:js|css|svg|html)$/.test(file)) {
      try {
        const bytes = await readFile(join(root, 'public', file))
        return new Response(bytes, { headers: {
          'Content-Type': types[file.split('.').pop()] + '; charset=utf-8',
          'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': policy,
          'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer'
        } })
      } catch { /* A missing resource must not fall through to the network. */ }
    }
    return new Response(null, { status: 404 })
  })
}

module.exports = { freePort, environment, service, confine }
