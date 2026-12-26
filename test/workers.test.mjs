import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash, randomBytes, randomUUID } from 'node:crypto'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { launch } from '../src/server.mjs'
import { project } from '../src/workers.mjs'
import { Ledger } from '../src/ledger.mjs'

function board() {
  return { runs: [{
    id: 'private-run', repo: '/private-project', integrationSha: 'abc',
    createdAt: Date.now(), setup: 'private-setup', verifyCommand: 'private-integration',
    tasks: [{
      id: 'private-task', title: 'private-title', model: 'private-model', sessionId: 'private-session',
      role: 'review', engine: 'codex', state: 'running', attempts: 1,
      verifyCommand: 'private-verify', headSha: 'def', lastText: 'private-content'
    }]
  }] }
}

async function fixture(t) {
  const home = await mkdtemp(join(tmpdir(), 'lumapier-workers-'))
  const control = randomBytes(32).toString('hex')
  const opened = [], calls = []
  const tools = ['status', 'plan', 'engines', 'cloud', 'dispatch', 'retry', 'cancel', 'integrate',
    'land', 'cleanup', 'research', 'math', 'acceptance', 'lessons', 'quota', 'sources']
  const engine = {
    board: board(), preview: 'A example.txt', url: 'http://127.0.0.1:45678/studio#session=' + randomUUID(),
    active: false, closed: false,
    async tools() { this.active = true; return tools.map(name => ({ name })) },
    async snapshot() { return structuredClone(this.board) },
    async call(name, args) {
      calls.push({ name, args })
      if (name === 'research' && args.action === 'studio') return { url: this.url }
      if (name === 'land' && args.dryRun) return this.preview
      return 'ok'
    },
    async close() { this.closed = true }
  }
  const app = await launch({ home, engine, control, watch: false, history: true, port: 0, open: url => opened.push(url) })
  t.after(async () => {
    await app.stop()
    await rm(home, { recursive: true, force: true })
    assert.equal(engine.closed, true)
  })
  const token = process.env.LUMAPIER_TOKEN?.trim() || (await readFile(join(home, 'token'), 'utf8')).trim()
  const post = async (body, headers = {}, path = '/api/workers') => {
    const response = await fetch(app.url + path, {
      method: 'POST', signal: AbortSignal.timeout(10000),
      headers: { origin: app.url, authorization: 'Bearer ' + control, 'content-type': 'application/json', ...headers },
      body: typeof body === 'string' ? body : JSON.stringify(body)
    })
    return { status: response.status, ...await response.json() }
  }
  const call = (name, args, ticket) => post({ name, args, ticket })
  const get = async path => (await fetch(app.url + path)).text()
  return { ...app, home, get, call, post, opened, calls, control, token, engine }
}

test('worker control requires a private launch grant, exact origin, POST and bounded JSON', async t => {
  const { get, url, controlUrl, control, token, engine, post, call } = await fixture(t)
  assert.equal(controlUrl, url + '/#workers=' + control)
  for (const path of ['/', '/api/local', '/health', '/api/state']) assert.ok(!(await get(path)).includes(control))
  assert.equal((await fetch(url + '/api/workers')).status, 405)
  for (const origin of ['', 'null', 'https://example.invalid']) {
    assert.equal((await post({ name: 'tools' }, { origin })).status, 403)
  }
  for (const authorization of ['', 'Bearer ' + token, 'Bearer ' + 'x'.repeat(64)]) {
    assert.equal((await post({ name: 'tools' }, { authorization })).status, 401)
  }
  assert.equal((await post({}, {}, '/api/events')).status, 401)
  assert.equal((await post({}, { 'content-type': 'text/plain' })).status, 415)
  assert.equal((await post('字'.repeat(2800000))).status, 413)
  for (const body of ['{', 'null', '[]', {}, { name: 'plan', args: [] }]) {
    assert.equal((await post(body)).status, 400)
  }
  assert.equal(engine.active, false)
  assert.equal((await call('constructor')).status, 400)
  assert.equal((await call('tools')).status, 200)
})

test('mutations are confirmed once for the exact request and inherited execution settings', async t => {
  const { engine, call, calls } = await fixture(t)
  const args = { runId: 'private-run', taskId: 'private-task', feedback: 'fix' }
  for (const [name, options] of [
    ['dispatch', {}], ['integrate', args], ['cancel', args], ['cleanup', args],
    ['engines', { includeQuota: true }], ['sources', { allowNetwork: true }], ['quota', {}],
    ['cloud', { action: 'start' }], ['research', { action: 'resume' }], ['math', { action: 'start' }],
    ['lessons', { action: 'forget' }], ['acceptance', { action: 'check' }]
  ]) assert.ok((await call(name, options)).review?.ticket, name)
  const { review } = await call('retry', args)
  assert.equal(review.context.setup, 'private-setup')
  assert.equal(review.context.tasks[0].verifyCommand, 'private-verify')
  assert.equal((await call('retry', { ...args, feedback: 'changed' }, review.ticket)).status, 400)
  assert.equal((await call('retry', args, review.ticket)).status, 400)
  const changed = await call('retry', args)
  engine.board.runs[0].tasks[0].verifyCommand = 'changed'
  assert.equal((await call('retry', args, changed.review.ticket)).status, 400)
  const settings = await call('retry', args)
  engine.board.runs[0].tasks[0].nextSettings = { sandbox: 'off', model: 'changed' }
  assert.equal((await call('retry', args, settings.review.ticket)).status, 400)
  assert.equal((await call('retry', { ...args, runId: 'unknown' })).status, 400)
  assert.equal(calls.length, 0)
  const approved = await call('retry', args)
  const pair = await Promise.all([1, 2].map(() => call('retry', args, approved.review.ticket)))
  assert.deepEqual(pair.map(r => r.status).sort(), [200, 400])
  assert.deepEqual(calls, [{ name: 'retry', args }])
  assert.equal((await call('plan', {})).result, 'ok')
})

test('landing previews again before writing and rejects stale diffs or a different revision', async t => {
  const { engine, calls, call } = await fixture(t)
  const args = { runId: 'private-run', source: 'integration' }
  const writes = () => calls.filter(c => c.name === 'land' && !c.args.dryRun)
  assert.equal((await call('land', { ...args, dryRun: true })).result, engine.preview)
  const { review } = await call('land', args)
  assert.equal(review.preview, engine.preview)
  engine.preview = 'M different.txt'
  assert.equal((await call('land', args, review.ticket)).status, 400)
  const stale = await call('land', args)
  engine.board.runs[0].integrationSha = 'changed'
  assert.equal((await call('land', args, stale.review.ticket)).status, 400)
  assert.deepEqual(writes(), [])
  const current = await call('land', args)
  assert.equal((await call('land', args, current.review.ticket)).result, 'ok')
  assert.deepEqual(writes(), [{ name: 'land', args }])
  assert.deepEqual(calls.at(-2), { name: 'land', args: { ...args, dryRun: true } })
})

test('only a validated loopback workbench may open and its session never appears in the response', async t => {
  const { engine, call, opened } = await fixture(t)
  const studio = engine.url
  for (const url of [null, studio.replace('127.0.0.1','example.invalid'), studio.replace('127.', 'user@127.'),
    studio.replace('/studio', '/other'), studio + '&extra=1', studio.split('#')[0],
    studio.replace('45678','0'), studio.replaceAll('-', 'a')]) {
    engine.url = url
    assert.equal((await call('panel')).status, 400)
    assert.equal((await call('research', { action: 'studio' })).status, 400)
  }
  assert.deepEqual(opened, [])
  engine.url = studio
  const ok = { status: 200, result: { opened: true } }
  assert.deepEqual(await call('panel'), ok)
  assert.deepEqual(await call('research', { action: 'studio' }), ok)
  assert.deepEqual(opened, [new URL(studio).origin + '/', studio])
})

test('stage events and persisted history never expose run metadata, commands or sessions', async t => {
  const { engine, call, get, url, stop, home } = await fixture(t)
  const { result } = await call('snapshot')
  const task = result.runs[0].tasks[0]
  assert.equal(task.title, 'private-title')
  assert.ok(!Object.hasOwn(task, 'sessionId'))
  const state = JSON.parse(await get('/api/state'))
  const agent = state.agents[0]
  assert.equal(agent.provider + ':' + agent.id, task.stageKey)
  assert.equal(agent.source, 'worker')
  assert.equal(agent.state, 'testing')
  assert.ok(!Object.hasOwn(agent, 'alias'))
  const stream = await fetch(url + '/api/stream', { signal: AbortSignal.timeout(5000) })
  const reader = stream.body.pipeThrough(new TextDecoderStream()).getReader()
  let pending = ''
  async function nextEvent() {
    while (!pending.includes('\n\n')) {
      const { value, done } = await reader.read()
      assert.equal(done, false)
      pending += value
    }
    const end = pending.indexOf('\n\n')
    const frame = pending.slice(0, end)
    pending = pending.slice(end + 2)
    assert.ok(!frame.includes('private-'))
    return JSON.parse(frame.split('data: ')[1])
  }
  assert.deepEqual((await nextEvent()).agents, [agent])
  engine.board.runs[0].tasks[0].state = 'done'
  await call('status')
  await call('snapshot')
  const update = await nextEvent()
  assert.equal(update.agents[0].id, agent.id)
  assert.equal(update.agents[0].state, 'done')
  await reader.cancel()
  await stop()
  const log = await readFile(join(home, 'history.json'), 'utf8')
  assert.ok(!log.includes('private-') && !log.includes(agent.id))
  assert.deepEqual(JSON.parse(log).map(e => e.state).sort(), ['done', 'testing'])
})

test('matched log sessions map to one animal, with independent activity restored at worker expiry', () => {
  const ledger = new Ledger()
  const now = Date.now()
  const session = 'codex-' + createHash('sha256').update('private-session').digest('hex').slice(0,12)
  ledger.scan([{ provider:'codex', id:session, state:'thinking', at:now }], now)
  const data = board()
  ledger.orchestrate(project(data, now))
  assert.deepEqual(ledger.snapshot(now).agents.map(a => a.source), ['worker'])
  const task = data.runs[0].tasks[0]
  task.state = 'done'
  task.finishedAt = now - 481000
  ledger.orchestrate(project(data, now))
  assert.deepEqual(ledger.snapshot(now).agents.map(a => a.source), ['watch'])
})

test('local, ACP, cloud and unknown engines map to safe studio identities and states', () => {
  const data = board()
  const tasks = data.runs[0].tasks = [
    { id: 'a', engine: 'claude-acp', state: 'running', role: 'research' },
    { id: 'b', engine: 'dsh', state: 'running', role: 'implement' },
    { id: 'c', engine: 'cursor-cloud', state: 'blocked' },
    { id: 'd', engine: 'private-engine', state: 'queued' }
  ]
  const agents = project(data)
  assert.deepEqual(agents.map(a => [a.provider, a.state]), [
    ['claude', 'reading'], ['deepseek', 'writing'], ['cursor', 'error'], ['other', 'idle']
  ])
  assert.equal(new Set(tasks.map(task => task.stageKey)).size, 4)
  assert.ok(!JSON.stringify(agents).includes('private-'))
})

test('recent terminal tasks cannot crowd live or queued workers off a full stage', () => {
  for (const state of ['done', 'failed', 'cancelled']) {
    const data = board()
    const tasks = data.runs[0].tasks = Array.from({ length: 100 }, (_, i) => ({
      id: 'history-' + i, engine: 'codex', state, sessionId: 'private-' + i
    }))
    tasks.push({ id: 'waiting', engine: 'codex', state: 'queued' },
      { id: 'live', engine: 'codex', state: 'running', role: 'review' })
    const rows = project(data)
    assert.equal(rows.length, 80)
    const keys = new Set(rows.map(r => r.provider + ':' + r.id))
    assert.ok(keys.has(tasks.at(-1).stageKey), state)
    assert.ok(keys.has(tasks.at(-2).stageKey), state)
    assert.equal(new Set(tasks.map(t => t.stageKey)).size, tasks.length)
    assert.ok(!JSON.stringify(rows).includes('private-'))
    assert.ok(tasks.every(t => !Object.hasOwn(t, 'sessionId')))
  }
})

test('worker notifications share in-flight reads and follow a burst with one fresh snapshot', async t => {
  const { engine, call, get } = await fixture(t)
  let notify, release, reads=0
  const blocked=new Promise(resolve=>{release=resolve})
  engine.snapshot=async (runId, changed)=>{
    assert.equal(runId, undefined)
    notify=changed
    const value=structuredClone(engine.board)
    if (++reads===2) await blocked
    return value
  }
  assert.equal(reads, 0)
  await call('tools')
  await call('snapshot')
  notify()
  engine.board.runs[0].tasks[0].state='done'
  for(let n=0;n<25;n++) notify()
  assert.equal(reads, 2)
  release()
  await new Promise(resolve=>setImmediate(resolve))
  const { result }=await call('snapshot')
  assert.equal(reads, 3)
  assert.equal(result.runs[0].tasks[0].state, 'done')
  assert.equal(result.runs[0].tasks[0].sessionId, undefined)
  const state=JSON.parse(await get('/api/state'))
  assert.equal(state.agents[0].state, 'done')
  assert.deepEqual(state.history.map(h=>h.state).sort(), ['done','testing'])
})

test('an old worker read cannot overwrite a completed action or erase the stage on a transient failure', async t => {
  const { engine, call, get }=await fixture(t)
  let release, notify, reads=0
  const blocked=new Promise(resolve=>{release=resolve})
  engine.snapshot=async (_runId, changed)=>{
    notify=changed
    const value=structuredClone(engine.board)
    if (++reads===2) await blocked
    if (reads===4) throw Error('Temporary failure')
    return value
  }
  await call('snapshot')
  notify()
  engine.board.runs[0].tasks[0].state='done'
  await call('status')
  release()
  await new Promise(resolve=>setImmediate(resolve))
  assert.equal(reads, 3)
  assert.equal((await call('snapshot')).result.runs[0].tasks[0].state, 'done')
  notify()
  await new Promise(resolve=>setImmediate(resolve))
  assert.equal(reads, 4)
  assert.equal(JSON.parse(await get('/api/state')).agents[0].state, 'done')
  assert.equal((await call('snapshot')).status, 200)
  assert.equal(reads, 5)
  assert.deepEqual(JSON.parse(await get('/api/state')).history.map(h=>h.state).sort(), ['done','testing'])
})
