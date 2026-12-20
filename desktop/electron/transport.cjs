'use strict'

const { spawn } = require('node:child_process')
const { once } = require('node:events')
const { get, request: httpRequest } = require('node:http')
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
  delete env.LUMAPIER_CONTROL
  if (scratch) {
    env.LUMAPIER_HOME = join(scratch, 'data')
    env.LUMAPIER_HISTORY = env.LUMAPIER_WATCH = '0'
    delete env.LUMAPIER_TOKEN
    delete env.LUMAPIER_DENO
    env.DS_WORKERS_HOME = join(scratch, 'workers')
    env.DS_WORKERS_HUB = 'off'
    env.DENO_DIR = join(scratch, 'deno')
  }
  return env
}

// Reuse the same ownership handshake as the Windows host. We never send an
// HTTP shutdown request to another instance that was running before launch.
function service({ root, runtime, port, scratch, control }, lost) {
  const env = environment(port, scratch)
  env.LUMAPIER_CONTROL = control
  const child = spawn(runtime, ['desktop/service.mjs'], {
    cwd: root, env, windowsHide: true,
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
    const force = setTimeout(() => child.kill('SIGKILL'), 6500)
    child.stdin.end('stop\n')
    await done
    clearTimeout(force)
  }
  return { ready, stop }
}

// Never load scripts or HTML from the listening process, even in shared mode.
// Shared services only receive read-only requests, without cookies, proxies,
// custom request headers, redirections, or arbitrary URLs.
function readAPI(path, port, signal, compact) {
  return new Promise(resolve => {
    const type = path === '/api/stream' ? 'text/event-stream' : 'application/json'
    // A short, empty SSE response keeps native EventSource retries active
    // while the desktop process restarts a service that has disappeared.
    const unavailable = () => resolve(path === '/api/stream'
      ? new Response('retry: 600\n\n', { headers: { 'Content-Type': type } })
      : new Response(null, { status: 503 }))
    const req = get({ host: '127.0.0.1', port, path: compact ? path + '?compact=1' : path, agent: false, signal }, res => {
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

// The sole write route is available only on our own child. Reconstruct the
// request with fixed headers. Never forward cookies or follow redirects.
async function workersAPI(request, { origin, port, control, isOwner }) {
  if (!isOwner() || !control || request.headers.get('authorization') !== 'Bearer ' + control) {
    return new Response(null, { status: 401 })
  }
  if (request.headers.get('content-type')?.split(';')[0] !== 'application/json') {
    return new Response(null, { status: 415 })
  }
  const body = Buffer.from(await request.arrayBuffer())
  if (body.length > 8 * 1024 * 1024) return new Response(null, { status: 413 })
  if (!isOwner()) return new Response(null, { status: 401 })
  return new Promise(resolve => {
    const unavailable = () => resolve(new Response(null, { status: 503 }))
    const req = httpRequest({
      host: '127.0.0.1', port, path: '/api/workers', method: 'POST', agent: false,
      signal: request.signal, headers: {
        Origin: origin, 'Content-Type': 'application/json', 'Content-Length': body.length,
        Authorization: 'Bearer ' + control
      }
    }, res => {
      if ((res.statusCode !== 200 && res.statusCode < 400) ||
          res.headers['content-type']?.split(';')[0] !== 'application/json') {
        res.destroy()
        unavailable()
        return
      }
      resolve(new Response(Readable.toWeb(res), {
        status: res.statusCode, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }
      }))
    })
    req.on('error', unavailable)
    req.end(body)
  })
}

function confine(session, config) {
  const { root, origin, port } = config
  const types = { js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', html: 'text/html' }
  const policy = "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; " +
    "img-src 'self' data: blob:; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'"
  const trusted = url => url.startsWith(origin + '/')
  const permitRequest = ({method, url}) => method === 'GET' ? trusted(url)
    : method === 'POST' && url === origin + '/api/workers'
  const permit = (web, permission) => permission === 'clipboard-sanitized-write' &&
    !!web && !web.isDestroyed() && trusted(web.getURL())
  session.setPermissionRequestHandler((web, permission, callback) => callback(permit(web, permission)))
  session.setPermissionCheckHandler(permit)
  session.on('will-download', event => event.preventDefault())
  session.webRequest.onBeforeRequest((details, callback) => callback({
    cancel: !permitRequest(details)
  }))
  session.protocol.handle('http', async request => {
    if (!permitRequest(request)) return new Response(null, { status: 403 })
    if (request.method === 'POST') return workersAPI(request, config)
    const path = new URL(request.url).pathname
    if (['/api/stream', '/api/local', '/api/state'].includes(path)) return readAPI(path, port, request.signal, request.url === origin + '/api/stream?compact=1')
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
