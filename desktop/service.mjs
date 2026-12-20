// Child of the desktop host. Keep stdout reserved for a single startup result.
import { get } from 'node:http'
import { existsSync } from 'node:fs'
import { dirname, delimiter, join } from 'node:path'
import { launch } from '../src/server.mjs'

// Finder and desktop launchers need not inherit the user's shell PATH. The
// packaged math runtime invokes Node by name, adjacent to the pinned Deno.
const bin = dirname(process.execPath)
const deno = join(bin, process.platform === 'win32' ? 'deno.exe' : 'deno')
if (existsSync(deno)) {
  process.env.LUMAPIER_DENO ||= deno
  process.env.PATH = [bin, process.env.PATH].filter(Boolean).join(delimiter)
}

const port = Number(process.env.LUMAPIER_PORT || 47631)
const control = process.env.LUMAPIER_CONTROL
delete process.env.LUMAPIER_CONTROL
let finish
const closed = new Promise(resolve => { finish = resolve })
let closing = false
function shutdown(code = 0) {
  if (closing) return
  closing = true
  finish(code)
  // Do not leave a detached watcher if startup or a filesystem operation hangs.
  setTimeout(() => process.exit(code), 6000).unref()
}

for (const signal of ['SIGTERM', 'SIGINT', 'SIGHUP']) process.once(signal, () => shutdown())
for (const event of ['end', 'close', 'error']) process.stdin.once(event, () => shutdown())
process.stdout.on('error', () => shutdown())
let line = ''
process.stdin.setEncoding('utf8')
process.stdin.on('data', text => {
  for (const chunk of text.split(/(?<=\n)/)) {
    line = (line + chunk).slice(0, 64)
    if (!chunk.endsWith('\n')) continue
    if (line.trim() === 'stop') shutdown()
    line = ''
  }
})

// A direct loopback request with no proxies, credentials or redirect following.
function readJSON(path, maxBytes) {
  return new Promise((resolve, reject) => {
    const req = get({
      host: '127.0.0.1', port, path, agent: false, signal: AbortSignal.timeout(1800)
    }, response => {
      response.on('error', reject)
      if (response.statusCode !== 200 || !/^application\/json\b/i.test(response.headers['content-type'] || '')) {
        response.destroy()
        reject(new Error('Unexpected service'))
        return
      }
      const chunks = []
      let size = 0
      response.on('data', chunk => {
        size += chunk.length
        if (size > maxBytes) response.destroy(new Error('Oversized response'))
        else chunks.push(chunk)
      })
      response.on('end', () => {
        try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8'))) }
        catch (error) { reject(error) }
      })
    })
    req.on('error', reject)
  })
}

async function checkHealth() {
  const health = await readJSON('/health', 4096)
  if (health?.service !== 'lumapier' || health.ok !== true) throw new Error('Wrong service')
}

async function checkExisting() {
  await checkHealth()
  const state = await readJSON('/api/state', 512 * 1024)
  if (!Array.isArray(state?.agents) || !Array.isArray(state?.history) ||
      typeof state.watch !== 'boolean' || typeof state.scanError !== 'boolean') {
    throw new Error('Incompatible service')
  }
}

async function main() {
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Invalid port')
  let app
  // Probe first so sharing an existing service never rewrites its history.
  try {
    await checkExisting()
  } catch (probeError) {
    if (probeError.code !== 'ECONNREFUSED') throw new Error('port')
    if (closing) return 0
    try {
      app = await launch({ port, control })
    } catch (error) {
      if (error.code !== 'EADDRINUSE') throw error
      // Another host may have acquired the port between the probe and listen.
      try { await checkExisting() } catch { throw new Error('port') }
    }
  }
  if (!closing) process.stdout.write('READY ' + (app ? 'owned' : 'shared') + ' ' + port + '\n')
  const monitor = setInterval(async () => {
    try { await checkHealth() }
    catch { shutdown(2) }
  }, 12000)
  const code = await closed
  clearInterval(monitor)
  // Never use /api/stop. Only close the in-process server that this host owns.
  if (app) await app.stop().catch(() => {})
  return code
}

try {
  process.exit(await main())
} catch (error) {
  const reason = error.message === 'port' ? 'port' : 'startup'
  if (!closing) await new Promise(resolve => process.stdout.write('ERROR ' + reason + '\n', resolve))
  process.exit(closing ? 0 : 1)
}
