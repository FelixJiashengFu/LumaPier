// Read only known local event formats. The public projection below has no free-text fields.
import { createHash } from 'node:crypto'
import { lstat, open, readdir } from 'node:fs/promises'
import { homedir } from 'node:os'
import { basename, join } from 'node:path'
import { promisify } from 'node:util'
import * as zlib from 'node:zlib'
import { providers } from '../public/model.js'

const decompress = zlib.zstdDecompress && promisify(zlib.zstdDecompress)
const minute = 60_000
const horizon = 6 * minute
const chunk = 256 * 1024
const labels = {
  working: '正在执行工具', thinking: '正在处理本轮任务', reading: '正在查阅资料',
  writing: '正在修改内容', testing: '正在运行检查', waiting: '等待用户操作',
  error: '本轮出现错误', idle: '本轮已停止', done: '已结束本轮任务'
}

function milliseconds(value) {
  if (typeof value === 'string') {
    if (!/^\d{10,16}$/.test(value)) return Date.parse(value)
    value = Number(value)
  }
  if (!Number.isFinite(value)) return NaN
  if (value >= 1e14) return Math.trunc(value / 1000) // microsecond event journal
  return value < 1e11 ? value * 1000 : Math.trunc(value)
}

function publicId(provider, session) {
  const hash = createHash('sha256').update(session).digest('hex').slice(0, 12)
  return provider + '-' + hash
}

function geminiIdentity(event, session) {
  if (event && typeof session === 'string' && session && session.length < 256) {
    return { ...event, id: publicId('gemini', session) }
  }
  return event
}

function tool(name) {
  if (typeof name !== 'string') return 'working'
  if (/request_user_input|askuserquestion|ask_user|request_permission/i.test(name)) return 'waiting'
  if (/test|lint|validate|diagnostic|check_build/i.test(name)) return 'testing'
  if (/write|edit|patch|create_file|replace|insert/i.test(name)) return 'writing'
  if (/read|view|search|find|glob|grep|list|fetch|lookup/i.test(name)) return 'reading'
  return 'working'
}

function codex(row) {
  const p = row.payload
  if (!p) return
  if (row.type === 'event_msg') {
    switch (p.type) {
      case 'turn_aborted': return 'idle'
      case 'task_complete': case 'turn_complete': return 'done'
      case 'error': return 'error'
      case 'task_started': case 'user_message': case 'agent_reasoning': return 'thinking'
      case 'patch_apply_begin': return 'writing'
      case 'exec_command_begin': return 'working'
      case 'web_search_begin': return 'reading'
      case 'agent_message': return p.phase === 'final_answer' ? 'done' : 'thinking'
    }
  }
  if (row.type !== 'response_item') return
  switch (p.type) {
    case 'function_call': case 'custom_tool_call': return tool(p.name)
    case 'reasoning': case 'function_call_output': case 'custom_tool_call_output': return 'thinking'
    case 'message':
      if (p.role === 'user') return 'thinking'
      if (p.role === 'assistant') return p.phase === 'final_answer' ? 'done' : 'thinking'
  }
}

function claude(row) {
  if (row.type === 'user' && !row.isMeta) return 'thinking'
  if (row.type === 'result') return row.is_error ? 'error' : 'done'
  if (row.type === 'system' && ['turn_duration', 'stop_hook_summary'].includes(row.subtype)) return 'done'
  if (row.type !== 'assistant') return
  if (row.isApiErrorMessage) return 'error'
  const message = row.message
  if (['end_turn', 'stop_sequence', 'max_tokens'].includes(message?.stop_reason)) return 'done'
  if (!Array.isArray(message?.content)) return
  const action = message.content.findLast(item => item?.type === 'tool_use')
  if (action) return tool(action.name)
  if (message.content.some(item => item?.type === 'thinking' || item?.type === 'text')) return 'thinking'
}

function antigravity(row) {
  if (row.type === 'USER_INPUT') return 'thinking'
  if (row.type === 'SYSTEM_MESSAGE') return
  if (row.status === 'ERROR') return 'error'
  if (row.status === 'CANCELLED') return 'idle'
  if (row.type === 'PLANNER_RESPONSE') {
    if (row.tool_calls?.length) return tool(row.tool_calls[0]?.name)
    if (row.status === 'DONE') return 'done'
    if (row.status === 'RUNNING') return 'thinking'
  }
  if (row.type === 'GENERIC' && row.source === 'MODEL') {
    if (row.status === 'RUNNING') return 'working'
    // A completed tool is not evidence that another operation has started.
    if (row.status === 'DONE') return 'idle'
  }
}

function deepseek(row) {
  switch (row.payload_type ?? row.type) {
    case 'run.terminal.completed': return 'done'
    case 'run.terminal.cancelled': case 'run.terminal.aborted': return 'idle'
    case 'run.terminal.failed': case 'turn/error': return 'error'
    case 'turn/end': {
      const kind = row.data?.reason?.kind
      if (['failed', 'error'].includes(kind)) return 'error'
      if (['cancelled', 'canceled', 'interrupted', 'aborted'].includes(kind)) return 'idle'
      return 'done'
    }
    case 'run.lifecycle.started': case 'turn.input.user': case 'run.output.delta':
    case 'turn/start': case 'step/start': case 'tool/result': case 'assistant/message':
      return 'thinking'
    case 'task.lifecycle.started': case 'task.lifecycle.output': return 'working'
    case 'tool/call': return tool(row.data?.name)
  }
}

function gemini(row) {
  if (row.type === 'user') return 'thinking'
  if (row.type === 'error') return 'error'
  if (row.type !== 'gemini') return
  const action = row.toolCalls?.at?.(-1)
  if (!action) return 'done'
  if (action.status === 'awaiting_approval') return 'waiting'
  if (action.status === 'error') return 'error'
  return action.status === 'success' ? 'thinking' : tool(action.name)
}

function copilot(row) {
  switch (row.type) {
    case 'assistant.turn_start': case 'user.message': case 'tool.execution_complete': return 'thinking'
    case 'tool.execution_start': return tool(row.data?.toolName)
    case 'session.error': return 'error'
    case 'assistant.turn_end': return 'done'
    case 'session.shutdown': case 'abort': return 'idle'
    case 'permission.requested': return 'waiting'
  }
}

function cursor(row) {
  if (row.type === 'turn_ended') return row.status === 'error' ? 'error' : 'done'
  if (row.role === 'user' || row.role === 'assistant') return 'thinking'
}

const classify = { codex, claude, antigravity, deepseek, gemini, copilot, cursor }
function classifyRow(provider, row, observedAt) {
  if (!row || typeof row !== 'object') return
  const at = milliseconds(row.timestamp ?? row.created_at ?? row.recorded_at ?? row.time ?? observedAt)
  if (!Number.isFinite(at)) return
  const state = classify[provider](row)
  if (state) return { state, at }
}

function parseTail(provider, data, truncated, observedAt) {
  // Parse backwards. Ignore an incomplete last write, usage summaries and passive metadata.
  let end = data.length
  while (end > 0) {
    const start = data.lastIndexOf(10, end - 1) + 1
    if (!start && truncated) break
    if (end > start && end - start <= 2 * chunk) {
      try {
        const event = classifyRow(provider, JSON.parse(data.toString('utf8', start, end)), observedAt)
        if (event) return event
      } catch { /* partial or unrecognised log line */ }
    }
    end = start - 1
  }
}

async function readLatest(file, previous) {
  const { provider, path, size, mtimeMs } = file
  const compressed = path.endsWith('.zstd')
  const document = path.endsWith('.json')
  if (compressed && (!decompress || size > 16 * chunk)) return
  if (document && size > 8 * chunk) return
  const handle = await open(path, 'r')
  try {
    const read = async (length, start) => {
      const bytes = Buffer.alloc(length)
      const { bytesRead } = await handle.read(bytes, 0, length, start)
      return bytes.subarray(0, bytesRead)
    }
    if (document) {
      const doc = JSON.parse((await read(size, 0)).toString('utf8'))
      if (Array.isArray(doc.messages)) {
        for (let i = doc.messages.length - 1; i >= 0; i--) {
          const event = classifyRow(provider, doc.messages[i])
          if (event) return geminiIdentity(event, doc.sessionId)
        }
      }
      return
    }
    if (compressed) {
      const plain = await decompress(await read(size, 0), { maxOutputLength: 48 * chunk })
      return parseTail(provider, plain.subarray(-8 * chunk), plain.length > 8 * chunk)
    }
    // Older Cursor transcripts lack timestamps. A touched file is not a new turn.
    const observed = provider === 'cursor' && previous && size > previous.size &&
      mtimeMs > previous.mtimeMs && previous.ino === file.ino
    const start = Math.max(observed ? previous.size : 0, size - chunk)
    const tail = await read(size - start, start)
    const recent = parseTail(provider, tail, start > 0 && start !== previous?.size,
      observed ? Math.floor(mtimeMs) : undefined)
    let event = recent
    if (!recent && start && !observed) {
      // A large context or compaction record can hide the actual last action.
      const offset = Math.max(0, size - 8 * chunk)
      const extra = await read(start - offset, offset)
      event = parseTail(provider, Buffer.concat([extra, tail]), offset > 0)
    }
    // Gemini filenames contain a short suffix. Hooks use the ID in the header.
    if (event && provider === 'gemini') {
      const header = start ? await read(4096, 0) : tail
      const end = header.indexOf(10)
      if (end > 0 && end <= 4096) {
        try {
          const first = JSON.parse(header.toString('utf8', 0, end))
          return geminiIdentity(event, first.sessionId)
        } catch { /* incomplete header, retain filename-derived ID */ }
      }
    }
    return event
  } finally {
    await handle.close()
  }
}

async function batch(items, limit, visit) {
  let index = 0
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (index < items.length) await visit(items[index++])
  }))
}

async function entries(path) {
  try {
    if (!(await lstat(path)).isDirectory()) return []
    return await readdir(path, { withFileTypes: true })
  } catch { return [] }
}

function dateFolders(now) {
  const folders = new Set()
  for (const utc of [false, true]) {
    for (let day = 0; day <= 2; day++) {
      const d = new Date(now)
      if (utc) d.setUTCDate(d.getUTCDate() - day)
      else {
        d.setDate(d.getDate() - day)
        d.setMinutes(d.getMinutes() - d.getTimezoneOffset())
      }
      folders.add(d.toISOString().slice(0, 10).replaceAll('-', '/'))
    }
  }
  return folders
}

// Discover only specific levels, never recurse into projects, uploads or attachment trees.
async function inventory({ home, codexHome, claudeHome }, now) {
  const files = []
  function add(provider, path, session) {
    files.push({ path, provider, id: publicId(provider, session) })
  }
  async function eachDir(root, visit, cap = 512) {
    const dirs = (await entries(root)).filter(d => d.isDirectory()).slice(-cap)
    await batch(dirs, 6, d => visit(join(root, d.name), d.name))
  }
  async function logs(dir, provider, match = /\.jsonl$/) {
    const list = (await entries(dir)).filter(d => d.isFile() && match.test(d.name)).slice(-512)
    for (const item of list) {
      let name = basename(item.name, '.jsonl')
      if (provider === 'codex') name = name.match(/[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i)?.[0] ?? name
      if (provider === 'deepseek') name = join(dir, name)
      add(provider, join(dir, item.name), name)
    }
  }
  const geminiRoot = join(home, '.gemini')
  await Promise.all([
    ...[...dateFolders(now)].map(day => logs(join(codexHome, 'sessions', day), 'codex')),
    eachDir(join(claudeHome, 'projects'), dir => logs(dir, 'claude'), 128),
    ...['antigravity', 'antigravity-cli', 'antigravity-ide'].map(client =>
      eachDir(join(geminiRoot, client, 'brain'), (dir, id) =>
        add('antigravity', join(dir, '.system_generated', 'logs', 'transcript.jsonl'), id))),
    eachDir(join(home, '.deepseek-harness', 'runs'), dir => logs(dir, 'deepseek'), 96),
    eachDir(join(home, '.dsh', 'sessions'), dir => eachDir(dir, (folder, id) => {
      add('deepseek', join(folder, 'session.v4.jsonl.zstd'), id)
      add('deepseek', join(folder, 'session.v4.jsonl'), id)
    }), 64),
    eachDir(join(geminiRoot, 'tmp'), dir => logs(join(dir, 'chats'), 'gemini', /^session-.*\.jsonl?$/), 96),
    eachDir(join(home, '.copilot', 'session-state'), (dir, id) =>
      add('copilot', join(dir, 'events.jsonl'), id)),
    eachDir(join(home, '.cursor', 'projects'), async dir => {
      const transcripts = join(dir, 'agent-transcripts')
      await eachDir(transcripts, (folder, id) => add('cursor', join(folder, id + '.jsonl'), id))
    }, 96)
  ])
  return files
}

function project(file, now) {
  const { provider, event } = file
  if (!event) return
  const { at } = event
  const age = now - at
  if (age < -10_000 || age > horizon) return
  let { state } = event
  let detail = labels[state]
  let changedAt = at
  if (state === 'idle' && provider === 'antigravity') detail = '本次操作已结束'
  if (['done', 'idle', 'error'].includes(state)) {
    if (age > 3 * minute) return
  } else if (age > (state === 'waiting' ? 5 : 3) * minute) {
    changedAt += (state === 'waiting' ? 5 : 3) * minute
    state = 'idle'
    detail = '暂未检测到新活动'
  }
  return { provider, id: event.id ?? file.id, name: providers[provider], state, detail, at, source: 'watch',
    ...(changedAt !== at && {changedAt}) }
}

export function createLocalScanner({
  home = homedir(), codexHome = join(home, '.codex'), claudeHome = join(home, '.claude'),
  now = Date.now
} = {}) {
  let catalog = [], refreshed = -Infinity, cache = new Map(), running
  async function poll() {
    const time = now()
    const refresh = time < refreshed || time - refreshed >= 12_000
    if (refresh) {
      catalog = await inventory({ home, codexHome, claudeHome }, time)
      refreshed = time
    }
    const candidates = []
    await batch(catalog, 12, async file => {
      if (!refresh && !cache.has(file.path)) return
      try {
        const stat = await lstat(file.path)
        if (!stat.isFile() || stat.mtimeMs > time + 10_000) return
        // NTFS can hold LastWriteTime at the moment a long-lived writer opened its
        // handle. ChangeTime still advances. Neither value overrides a logged event time.
        const mtimeMs = stat.ctimeMs > time + 10_000 ? stat.mtimeMs :
          Math.max(stat.mtimeMs, stat.ctimeMs)
        if (time - mtimeMs > horizon + minute) return
        const { size, ino } = stat
        candidates.push({ ...file, size, ino, mtimeMs })
      } catch { /* missing, rotated or not accessible */ }
    })
    const next = new Map()
    candidates.sort((a, b) => b.mtimeMs - a.mtimeMs)
    await batch(candidates.slice(0, 40), 3, async file => {
      const previous = cache.get(file.path)
      const same = previous && previous.ino === file.ino && file.size >= previous.size
      let event = same ? previous.event : undefined
      let retry = false
      if (!same || previous.retry || file.size !== previous.size || file.mtimeMs !== previous.mtimeMs) {
        try {
          event = await readLatest(file, previous) ?? event
        } catch { retry = true }
      }
      next.set(file.path, { ...file, event, retry })
    })
    cache = next
    const seen = new Set()
    const rows = [...cache.values()].map(file => project(file, time)).filter(Boolean)
      .sort((a, b) => b.at - a.at || a.id.localeCompare(b.id))
      .filter(row => !seen.has(row.id) && seen.add(row.id)).slice(0, 12)
    for (const row of rows) {
      if (rows.some(other => other !== row && row.provider === other.provider)) {
        row.name += ' · ' + row.id.slice(-3).toUpperCase()
      }
    }
    return rows
  }
  return () => running ??= poll().finally(() => { running = undefined })
}

export const scanLocal = createLocalScanner({
  codexHome: process.env.CODEX_HOME || undefined,
  claudeHome: process.env.CLAUDE_CONFIG_DIR || undefined
})
