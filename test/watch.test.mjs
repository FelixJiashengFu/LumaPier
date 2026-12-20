import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { appendFile, mkdir, mkdtemp, rm, utimes, writeFile } from 'node:fs/promises'
import * as zlib from 'node:zlib'
import { createLocalScanner } from '../src/watch.mjs'

const now = Date.parse('2026-04-04T00:01:00Z')
const iso = (offset = 0) => new Date(now + offset).toISOString()
const lines = (...records) => records.map(item => JSON.stringify(item) + '\n').join('')
const codex = (type, offset = 0, data = {}) => ({
  timestamp: iso(offset), type: 'event_msg', payload: { type, ...data }
})

async function setup(t) {
  const home = await mkdtemp(join(tmpdir(), 'lumapier-watch-'))
  t.after(() => rm(home, { recursive: true, force: true }))
  let time = now
  async function save(relative, bytes, append = false) {
    const path = join(home, relative)
    await mkdir(dirname(path), { recursive: true })
    await (append ? appendFile : writeFile)(path, bytes)
    await utimes(path, time / 1000, time / 1000)
  }
  return {
    save, advance(ms) { time += ms }, poll: createLocalScanner({ home, now: () => time })
  }
}

test('Codex follows event time across midnight and ignores passive writes after completion', async t => {
  const { save, advance, poll } = await setup(t)
  const session = '11111111-0000-1111-2222-555555555555'
  const path = '.codex/sessions/2026/04/03/rollout-2026-04-03T21-30-00-' + session + '.jsonl'
  await save(path, lines(codex('task_started', -100_000),
    { type: 'response_item', timestamp: iso(-5000),
      payload: { type: 'custom_tool_call', name: 'apply_patch', input: 'private text' } }))
  const [first] = await poll()
  assert.equal(first.state, 'writing')
  assert.equal(first.id, 'codex-' + createHash('sha256').update(session).digest('hex').slice(0, 12))
  assert.equal(first.at, now - 5000)
  advance(4000)
  await save(path, lines(codex('task_complete', 1000, { last_agent_message: 'private text' }),
    codex('token_count', 2000), { timestamp: iso(2500), type: 'world_state', state: 'x'.repeat(500000) },
    { type: 'response_item', timestamp: iso(3000), payload: { type: 'message', role: 'developer' } }
  ) + '{"timestamp":', true)
  const [last] = await poll()
  assert.equal(last.state, 'done')
  assert.equal(last.at, now + 1000)
  assert.equal(last.id, first.id)
  assert.doesNotMatch(JSON.stringify([first, last]), /private|rollout|11111111|\.jsonl/)
  advance(180_000)
  await save(path, '\n' + lines(codex('thread_settings_applied', 183_000)), true)
  assert.deepEqual(await poll(), [])
})

test('multiple sessions have stable unique public identities and expire even without new writes', async t => {
  const { save, advance, poll } = await setup(t)
  for (let i = 0; i < 15; i++) {
    await save('.codex/sessions/2026/04/04/task-' + i + '.jsonl', lines(codex('task_started', -i * 100)))
  }
  const [a, b] = await Promise.all([poll(), poll()])
  assert.deepEqual(a, b)
  assert.equal(a.length, 12)
  assert.equal(a[0].at, now)
  assert.equal(a.at(-1).at, now - 1100)
  assert.equal(new Set(a.map(x => x.id)).size, 12)
  assert.ok(a.every(x => x.source === 'watch' && x.name.startsWith('Codex · ')))
  advance(181_000)
  assert.ok((await poll()).every(x => x.state === 'idle'))
  advance(180_000)
  assert.deepEqual(await poll(), [])
})

test('Claude metadata cannot restart a stopped turn, malformed and unrecognised files stay hidden', async t => {
  const { save, poll, advance } = await setup(t)
  const path = '.claude/projects/private-work/work-unit.jsonl'
  await save(path, lines({ type: 'assistant', timestamp: iso(),
    message: { content: [{ type: 'tool_use', name: 'Read', input: { path: 'private-work' } }] } }))
  await save('.claude/projects/private-work/malformed.jsonl', 'bad\n{"type":"user"}\n')
  await save('.claude/projects/private-work/stale.jsonl', lines({
    type: 'user', timestamp: iso(-400_000)
  }, { type: 'file-history-snapshot', timestamp: iso() }))
  await save('.claude/projects/private-work/future.jsonl', lines({ type: 'user', timestamp: iso(200_000) }))
  assert.deepEqual((await poll()).map(x => x.state), ['reading'])
  advance(4000)
  await save(path, lines({ type: 'assistant', timestamp: iso(1000), message: { stop_reason: 'end_turn' } },
    { type: 'last-prompt', timestamp: iso(3000), lastPrompt: 'private-work' }), true)
  const [closed] = await poll()
  assert.equal(closed.state, 'done')
  assert.equal(closed.at, now + 1000)
  assert.doesNotMatch(JSON.stringify(closed), /private-work|work-unit/)
})

test('an interrupted Codex session can resume and its file can be rotated', async t => {
  const { save, advance, poll } = await setup(t)
  const path = '.codex/sessions/2026/04/04/task.jsonl'
  await save(path, lines(codex('task_started', -3000), codex('turn_aborted', -2000),
    { type: 'token_usage_record', timestamp: iso() }))
  assert.equal((await poll())[0].state, 'idle')
  advance(4000)
  await save(path, lines(codex('task_started', 3000)), true)
  assert.equal((await poll())[0].state, 'thinking')
  advance(4000)
  await save(path, lines(codex('token_count', 7000)))
  assert.deepEqual(await poll(), [])
})

test('fresh events survive a long-lived Windows write handle with an old last-write timestamp', async t => {
  const home = await mkdtemp(join(tmpdir(), 'lumapier-change-time-'))
  t.after(() => rm(home, { recursive: true, force: true }))
  const time = Date.now()
  const day = new Date(time).toISOString().slice(0, 10).replaceAll('-', '/')
  const file = join(home, '.codex', 'sessions', day, 'test.jsonl')
  await mkdir(dirname(file), { recursive: true })
  const event = { type: 'event_msg', timestamp: new Date(time).toISOString(), payload: { type: 'task_started' } }
  await writeFile(file, lines(event))
  const old = new Date(time - 20 * 60_000)
  await utimes(file, old, old)
  const poll = createLocalScanner({ home })
  assert.equal((await poll())[0]?.state, 'thinking')
})

test('Antigravity IDE and CLI read tool calls and final replies, duplicate session IDs merge', async t => {
  const { save, poll } = await setup(t)
  for (const client of ['antigravity', 'antigravity-cli', 'antigravity-ide']) {
    const id = client.endsWith('cli') ? 'cli' : 'desktop'
    const record = { type: 'PLANNER_RESPONSE', created_at: iso(), status: 'DONE' }
    if (id === 'cli') record.tool_calls = [{ name: 'run_test', args: 'secret data' }]
    await save('.gemini/' + client + '/brain/' + id + '/.system_generated/logs/transcript.jsonl',
      lines(record, { type: 'SYSTEM_MESSAGE', created_at: iso(), status: 'DONE' }))
  }
  assert.deepEqual((await poll()).map(x => x.state).sort(), ['done', 'testing'])
})

test('DeepSeek journal distinguishes task completion from run completion and handles microseconds', async t => {
  const { save, poll } = await setup(t)
  await save('.deepseek-harness/runs/build/task.jsonl', lines(
    { payload_type: 'run.lifecycle.started', recorded_at: (now - 3000) * 1000 },
    { payload_type: 'task.lifecycle.completed', recorded_at: (now - 2000) * 1000 },
    { payload_type: 'run.terminal.completed', recorded_at: (now - 1000) * 1000 }))
  await save('.dsh/sessions/work/session1/session.v4.jsonl',
    lines({ type: 'tool/call', time: now, data: { name: 'ask_user' } }))
  const rows = await poll()
  assert.deepEqual(rows.map(({ state, at }) => [state, at]), [['waiting', now], ['done', now - 1000]])
})

test('DeepSeek optional Zstandard logs and truncated frames', { skip: !zlib.zstdCompressSync }, async t => {
  const { save, poll } = await setup(t)
  const data = lines({ type: 'turn/start', time: now - 3000 },
    { type: 'turn/end', time: now, data: { reason: { kind: 'error' } } })
  await save('.dsh/sessions/work/session1/session.v4.jsonl.zstd', zlib.zstdCompressSync(data))
  await save('.dsh/sessions/work/session2/session.v4.jsonl.zstd', 'broken frame')
  assert.deepEqual((await poll()).map(x => x.state), ['error'])
})

test('Gemini JSON, Gemini JSONL, Copilot CLI and observed Cursor appends', async t => {
  const { save, poll, advance } = await setup(t)
  await save('.gemini/tmp/work/chats/session-a.json', JSON.stringify({
    messages: [{ type: 'gemini', timestamp: iso(-1000) }]
  }))
  await save('.gemini/tmp/work/chats/session-b.jsonl', lines({ type: 'user', timestamp: iso(-2000) }))
  await save('.copilot/session-state/s1/events.jsonl',
    lines({ type: 'tool.execution_start', timestamp: iso(), data: { toolName: 'view_file' } }))
  const path = '.cursor/projects/work/agent-transcripts/s2/s2.jsonl'
  const first = lines({ role: 'user', message: 'private text' })
  await save(path, first)
  assert.deepEqual((await poll()).map(x => [x.provider, x.state]), [
    ['copilot', 'reading'], ['gemini', 'done'], ['gemini', 'thinking']
  ])
  advance(4000)
  await save(path, first)
  assert.equal((await poll()).length, 3)
  advance(4000)
  await save(path, lines({ type: 'turn_ended', status: 'ok' }), true)
  const [latest] = await poll()
  assert.equal(latest.provider, 'cursor')
  assert.equal(latest.state, 'done')
  assert.equal(latest.at, now + 8000)
})

test('Gemini full and incremental logs deduplicate against the same hook session', async t => {
  const { save, poll } = await setup(t)
  const sessionId = 'same-public-test-fixture'
  await save('.gemini/tmp/work/chats/session-1.json', JSON.stringify({
    sessionId, messages: [{ type: 'user', timestamp: iso(-4000) }]
  }))
  await save('.gemini/tmp/work/chats/session-2.jsonl', lines({ sessionId },
    { type: 'gemini', timestamp: iso() }))
  const rows = await poll()
  assert.equal(rows.length, 1)
  assert.equal(rows[0].state, 'done')
  assert.equal(rows[0].id, 'gemini-' + createHash('sha256').update(sessionId).digest('hex').slice(0, 12))
})

test('split Cursor records survive polling without reinterpreting a touched old line', async t => {
  const { save, poll, advance } = await setup(t)
  const path = '.cursor/projects/work/agent-transcripts/s1/s1.jsonl'
  await save(path, lines({ role: 'user' }))
  assert.deepEqual(await poll(), [])
  advance(1000)
  await save(path, '{"type":"turn_en', true)
  assert.deepEqual(await poll(), [])
  advance(1000)
  await save(path, 'ded","status":"ok"}', true)
  assert.equal((await poll())[0].state, 'done')
  advance(1000)
  await save(path, '\n', true)
  assert.equal((await poll())[0].at, now + 2000)
})

test('plain scanner uses polling only and reconciles an index with no native events', async t => {
  const { save, poll, advance } = await setup(t)
  assert.deepEqual(await poll(), [])
  await save('.codex/sessions/2026/04/04/new.jsonl', lines(codex('web_search_begin')))
  assert.equal(poll.watching(), false)
  advance(12_000)
  assert.equal((await poll())[0].state, 'reading')
  poll.close()
})

test('a longer in-place rewrite must not be mistaken for an append of passive records', async t => {
  const { save, poll, advance } = await setup(t)
  const path = '.codex/sessions/2026/04/04/rewrite.jsonl'
  await save(path, lines(codex('task_started')))
  assert.equal((await poll())[0].state, 'thinking')
  advance(1000)
  await save(path, lines(codex('task_complete', 500), codex('token_count', 800)))
  const [done] = await poll()
  assert.equal(done.state, 'done')
  assert.equal(done.at, now + 500)
  advance(1000)
  await save(path, lines(codex('token_count', 1500)), true)
  assert.deepEqual(await poll(), [done])
})
