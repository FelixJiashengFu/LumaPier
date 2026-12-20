// One lazy MCP connection per local studio. Retain the process across calls:
// it owns live worktrees, review acknowledgements and the research workbench.
import { spawn } from 'node:child_process'
import { accessSync, constants, statSync } from 'node:fs'
import { delimiter, dirname, isAbsolute, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const entry = fileURLToPath(new URL('./orchestrator/server/main.ts', import.meta.url))
const windows = process.platform === 'win32'
const MiB = 1024 * 1024

function launchOptions(source, deno) {
  const env = Object.fromEntries(Object.entries(source).filter(([key]) => !/^(LUMAPIER_|PATH$)/i.test(key)))
  const paths = (source.PATH || source.Path || '').split(delimiter).filter(isAbsolute)
  // Finder and desktop launchers often pass a minimal PATH. Never search the
  // current project, even when PATH includes an empty or relative component.
  const home = source.USERPROFILE || source.HOME
  if (home && isAbsolute(home)) paths.push(join(home, '.deno', 'bin'), join(home, '.local', 'bin'))
  if (!windows) paths.push('/opt/homebrew/bin', '/usr/local/bin', '/usr/bin', '/bin')
  env.PATH = [...new Set(paths)].join(delimiter)
  env.DENO_NO_UPDATE_CHECK = '1'
  // The native board uses stdio. Start the additional HTTP panel only
  // when the user opens it, unless they explicitly opt into auto-start.
  env.DS_WORKERS_PANEL ??= '0'
  env.DS_WORKERS_PANEL_OPEN ??= '0'
  env.DS_WORKERS_PANEL_PORT ??= '0'
  const override = deno || source.LUMAPIER_DENO || 'deno'
  const name = windows && override === 'deno' ? 'deno.exe' : override
  const candidates = isAbsolute(name) ? [name] : paths.map(path => join(path, name))
  const bin = candidates.find(path => {
    try {
      accessSync(path, constants.X_OK)
      return statSync(path).isFile()
    } catch { return false }
  })
  if (!bin) throw new Error('Deno 2 not found. Install Deno or set LUMAPIER_DENO to its absolute path.')
  return { bin, env }
}

function connect(source, deno, changed) {
  const { bin, env } = launchOptions(source, deno)
  const child = spawn(bin, ['run', '-A', '--cached-only', '--no-config', '--no-lock', entry], {
    env, cwd: dirname(entry), windowsHide: true, stdio: ['pipe', 'pipe', 'ignore']
  })
  const pending = new Map()
  let failure, next = 0, killTimer
  const closed = new Promise(resolve => child.once('close', () => {
    clearTimeout(killTimer)
    fail(new Error('Worker Orchestrator exited. Check Deno 2 and DS_WORKERS_HUB settings.'))
    resolve()
  }))
  function fail(error) {
    failure ??= error
    for (const { reject, timer } of pending.values()) {
      clearTimeout(timer)
      reject(failure)
    }
    pending.clear()
  }
  function stop(error = new Error('Worker Orchestrator closed')) {
    if (!failure) {
      fail(error)
      // EOF invokes upstream shutdown for this session only. A shared Hub
      // keeps working after our proxy exits.
      child.stdin.end()
      killTimer = setTimeout(() => child.kill('SIGKILL'), 4000)
    }
    return closed
  }
  child.once('error', () => stop(new Error('Could not start Deno 2 for Worker Orchestrator.')))
  child.stdin.on('error', () => stop(new Error('Worker Orchestrator input closed')))
  child.stdout.on('error', () => stop(new Error('Worker Orchestrator output closed')))

  function receive(reply) {
    if (!failure && reply?.method === 'lumapier/changed' && reply.id === undefined) return changed()
    const p = pending.get(reply?.id)
    if (!p) return // Notification or late reply. Never replay timed-out operations.
    clearTimeout(p.timer)
    pending.delete(reply.id)
    if (reply.error) p.reject(new Error(reply.error.message || 'Worker Orchestrator RPC error'))
    else p.resolve(reply.result)
  }
  let frame = '', size = 0
  child.stdout.setEncoding('utf8').on('data', chunk => {
    const lines = chunk.split('\n')
    for (const [index, part] of lines.entries()) {
      size += Buffer.byteLength(part)
      if (frame !== null && size > 16 * MiB) {
        // Upstream writes the numeric ID before the body. Reject only that
        // request and discard its tail, preserving other concurrent calls.
        const id = /^\{"jsonrpc":"2\.0","id":(\d+),/.exec(frame.slice(0, 100))?.[1]
        if (!id) return stop(new Error('Invalid Worker Orchestrator frame'))
        receive({ id: Number(id), error: { message: 'Worker response too large. Check status and request fewer tasks or a smaller diff.' } })
        frame = null
      }
      if (frame !== null) frame += part
      if (index < lines.length - 1) {
        if (frame?.trim()) {
          try { receive(JSON.parse(frame)) }
          catch { return stop(new Error('Invalid Worker Orchestrator response')) }
        }
        frame = ''
        size = 0
      }
    }
  })
  function request(method, params = {}) {
    return new Promise((resolve, reject) => {
      if (failure) throw failure
      const id = ++next
      const message = JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n'
      if (Buffer.byteLength(message) > 8 * MiB) throw new Error('Worker request too large')
      if (pending.size >= 32 || child.stdin.writableLength > 8 * MiB) throw new Error('Worker Orchestrator busy')
      // wait and cloud/wait allow 3600s. The upstream process owns task timeouts.
      const timer = setTimeout(() => {
        pending.delete(id)
        reject(new Error('Worker response timed out. Check status before retrying.'))
      }, method === 'tools/call' ? 65 * 60000 : 30000)
      pending.set(id, { resolve, reject, timer })
      child.stdin.write(message)
    })
  }
  const ready = request('initialize', {
    protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'lumapier', version: '1' }
  }).then(result => {
    if (result?.serverInfo?.name !== 'deepseek-harness') throw new Error('Unexpected Worker Orchestrator server')
    child.stdin.write('{"jsonrpc":"2.0","method":"notifications/initialized"}\n')
  }).catch(error => { stop(error); throw error })
  return { request, ready, stop, closed, get active() { return !failure } }
}

export class Engine {
  #deno
  #env
  #session
  #closed = false
  #changed
  constructor({ deno, env = process.env } = {}) {
    this.#deno = deno
    this.#env = env
  }
  get active() { return !!this.#session?.active }
  async #rpc(method, params) {
    if (this.#closed) throw new Error('Worker Orchestrator closed')
    if (!this.#session) {
      const session = this.#session = connect(this.#env, this.#deno, () => this.#changed?.())
      session.closed.then(() => { this.#session = undefined })
    }
    const session = this.#session
    await session.ready
    return session.request(method, params)
  }
  async tools() { return (await this.#rpc('tools/list')).tools }
  async snapshot(runId, changed) {
    if (changed) this.#changed = changed
    return this.#rpc('lumapier/snapshot', {runId, subscribe: !!changed})
  }
  async analyze(args) { return this.#rpc('lumapier/analyze', args) }
  async call(name, args = {}) {
    const answer = await this.#rpc('tools/call', { name, arguments: args })
    const text = answer?.content?.[0]?.text
    if (typeof text !== 'string') throw new Error('Missing Worker Orchestrator response')
    if (answer.isError) throw new Error(text.replace(/^Error: /, ''))
    // Upstream uses JSON in MCP text for structured results and plain text
    // for status tables, engine listings, review reports and Git operations.
    if (text.startsWith('{') || text.startsWith('[')) {
      try { return JSON.parse(text) } catch { /* plain report */ }
    }
    return text
  }
  async close() {
    this.#closed = true
    this.#changed = undefined
    await this.#session?.stop()
  }
}
