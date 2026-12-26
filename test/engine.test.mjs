import test from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { mkdir, mkdtemp, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Engine } from '../src/engine.mjs'

const deno = process.env.LUMAPIER_DENO || 'deno'
const hasDeno = /^deno 2\./.test(spawnSync(deno, ['--version'], { encoding: 'utf8' }).stdout)
const hasGit = spawnSync('git', ['--version']).status === 0

async function fixture(t) {
  const root = await mkdtemp(join(tmpdir(), 'lumapier-engine-'))
  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !/^(GIT_|DS_WORKERS_|LUMAPIER_)/i.test(key)))
  Object.assign(env, {
    DS_WORKERS_HOME: join(root, 'state'), DS_WORKERS_HUB: 'off', DS_WORKERS_NESTED: 'off',
    GIT_CONFIG_GLOBAL: join(root, 'gitconfig'), GIT_CONFIG_NOSYSTEM: '1',
    LUMAPIER_TOKEN: 'must-not-reach-workers', LUMAPIER_CONTROL: 'local-only'
  })
  const sessions = []
  const open = () => {
    const instance = new Engine({ deno, env })
    sessions.push(instance)
    return instance
  }
  t.after(async () => {
    for (const session of sessions) await session.close()
    await rm(root, { recursive: true, force: true, maxRetries: 3 })
  })
  return { open, root, env }
}

test('a missing Deno runtime fails on demand and shutdown is idempotent', async () => {
  const engine = new Engine({ deno: join(tmpdir(), 'lumapier-missing-deno', 'deno') })
  assert.equal(engine.active, false)
  await assert.rejects(engine.tools(), /Deno 2/)
  assert.equal(engine.active, false)
  await Promise.all([engine.close(), engine.close()])
  await assert.rejects(engine.call('status'), /closed/)
})

test('one MCP session multiplexes offline planning, research and run snapshots', { skip: !hasDeno }, async t => {
  const { open } = await fixture(t)
  const engine = open()
  const args = { tasks: [
    { id: 'work', files: ['a.txt'] }, { id: 'check', role: 'review', dependsOn: ['work'] }
  ] }
  const [tools, snapshot, plan, data] = await Promise.all([
    engine.tools(), engine.snapshot(), engine.call('plan', args),
    engine.analyze({ csv: 'caseId\tbaseline\t方案\n样本-1\t4\t2\n样本-2\t8\t6', metric: '用时', unit: 's', direction: 'minimize' })
  ])
  assert.ok(engine.active)
  assert.equal(new Set(tools.map(tool => tool.name)).size, 23)
  assert.deepEqual(snapshot.runs, [])
  assert.deepEqual(plan.waves, [['work'], ['check']])
  assert.equal(data.summary.rounds[0].improvement, 2)
  assert.deepEqual(await engine.call('research', { action: 'assess', evidence: data.evidence }), data.summary)
  await assert.rejects(engine.analyze({ csv: '' }), /CSV/)
  await assert.rejects(engine.call('status', { runId: 'missing' }), /Unknown run/)
  await assert.rejects(engine.call('unknown'), /Unknown tool/)
  await assert.rejects(engine.call('plan', { text: 'x'.repeat(8 * 1024 * 1024) }), /too large/)
  assert.match(await engine.call('status'), /No runs/)
  const studio = await engine.call('research', { action: 'studio' })
  const url = new URL(studio.url)
  assert.equal(url.hostname, '127.0.0.1')
  assert.ok(url.hash.startsWith('#session='))
  assert.equal(studio.opened, false)
  const page = await fetch(url.origin + '/studio', { redirect: 'error' })
  assert.equal(page.status, 200)
  assert.match(await page.text(), /studio\/app.js/)
  await engine.close()
  assert.equal(engine.active, false)
})

test('shared snapshots reflect retries and cleanup by the same external owner', { skip: !hasDeno }, async t => {
  const { open, root, env } = await fixture(t)
  const engine = open()
  const dir = join(env.DS_WORKERS_HOME, 'runs', 'shared')
  await mkdir(dir, { recursive: true })
  const task = { id: 'writer', engine: 'codex', state: 'done', attempts: [], progress: { turns: 0, tools: 0 } }
  const run = { id: 'shared', owner: process.pid, repo: root, createdAt: Date.now(), tasks: [task] }
  async function persist() {
    await writeFile(join(dir, 'run.tmp'), JSON.stringify(run))
    await rename(join(dir, 'run.tmp'), join(dir, 'run.json'))
  }
  await persist()
  assert.equal((await engine.snapshot()).runs[0].tasks[0].state, 'done')
  task.state = 'running'
  await persist()
  assert.equal((await engine.snapshot()).runs[0].tasks[0].state, 'running')
  task.state = 'done'
  run.cleaned = true
  await persist()
  assert.deepEqual((await engine.snapshot()).runs, [])
  assert.equal((await engine.snapshot(run.id)).runs[0].cleaned, true)
  await rm(dir, { recursive: true })
  assert.deepEqual((await engine.snapshot(run.id)).runs, [])
})

test('local fixture workers review, persist, integrate, preview and land in an isolated Git project',
  { skip: !hasDeno || !hasGit, timeout: 90000 }, async t => {
    const { env, open, root } = await fixture(t)
    const repo = join(root, 'example')
    const git = (...args) => execFileSync('git', args, { cwd: root, env, encoding: 'utf8' }).trim()
    git('init', '-q', repo)
    git('-C', repo, '-c', 'user.name=Test', '-c', 'user.email=test@localhost', 'commit', '-qm', 'base', '--allow-empty')
    const base = git('-C', repo, 'rev-parse', 'HEAD')

    // Exercise the real git, scheduler and review code, using only this local
    // deterministic script as a model substitute. Never invoke a signed-in CLI.
    env.DS_WORKERS_CUSTOM_ENGINES = JSON.stringify([{
      id: 'fixture', label: 'Offline', kind: 'generic', bin: process.execPath,
      promptDelivery: 'stdin', eventFormat: 'plain', prefixArgs: ['--input-type=module', '-e', `
        import { readFileSync, writeFileSync } from 'node:fs'
        if (process.env.LUMAPIER_TOKEN || process.env.LUMAPIER_CONTROL) process.exit(9)
        const prompt = readFileSync(0, 'utf8')
        if (prompt.includes('verify-example')) {
          const ok = readFileSync('example.txt', 'utf8').trim() === 'ready'
          if (prompt.includes('include-evidence')) console.log('example.txt line 1 matches expected text:', ok)
          console.log(ok ? 'VERDICT: PASS' : 'VERDICT: REVISE')
        } else {
          writeFileSync('example.txt', 'ready')
          console.log('wrote example')
        }
      `]
    }])
    const engine = open()
    let signal
    const changed = new Promise(resolve => { signal = (...args) => resolve(args) })
    await engine.snapshot(undefined, signal)
    const dispatch = await engine.call('dispatch', {
      repo, engine: 'fixture', requireReview: true, requireAcceptance: true, strictScope: true,
      tasks: [
        { id: 'author', prompt: 'write-example', files: ['example.txt'] },
        { id: 'check', prompt: 'verify-example', role: 'review', dependsOn: ['author'] }
      ]
    })
    const runId = dispatch.match(/in run ([a-z0-9_-]+);/i)?.[1]
    assert.ok(runId, dispatch)
    const waiting = engine.call('wait', { runId, timeoutSec: 45 })
    const snap = await engine.snapshot()
    assert.equal(snap.runs[0].id, runId)
    assert.deepEqual((await engine.snapshot('unrelated')).runs, [])
    assert.deepEqual((await engine.snapshot(runId)).runs.map(run => run.id), [runId])
    assert.match(await waiting, /have finished/)
    // No polling here. The opt-in private notification carries no task data.
    let timeout
    const missing = new Promise((_, reject) => {
      timeout = setTimeout(() => reject(Error('Missing worker notification')), 2000)
    })
    try { assert.deepEqual(await Promise.race([changed, missing]), []) }
    finally { clearTimeout(timeout) }
    // A bare PASS lacks evidence. The integration gate must reject it.
    await assert.rejects(engine.call('integrate', { runId }), /review|check/i)
    await engine.call('retry', { runId, taskId: 'check', feedback: 'include-evidence', fresh: true })
    assert.match(await engine.call('wait', { runId, timeoutSec: 30 }), /have finished/)
    const report = await engine.call('result', { runId })
    assert.match(report, /VERDICT: PASS/)
    assert.match(report, /example\.txt/)
    await engine.close()

    const resumed = open()
    const { items } = await resumed.call('sessions', { runId })
    assert.deepEqual(items.map(t => t.state), ['done', 'done'], report)
    assert.equal(items[1].attempts, 2)
    await resumed.call('integrate', { runId, verify: 'test -f example.txt' })
    await assert.rejects(resumed.call('land', { runId, dryRun: true }), /acceptance/i)
    const audit = await resumed.call('acceptance', {
      runId, action: 'audit', engine: 'fixture', focus: 'verify-example include-evidence'
    })
    assert.match(await resumed.call('wait', { runId, timeoutSec: 30 }), /have finished/)
    const proof = await resumed.call('acceptance', {
      runId, action: 'check', ci: 'test "$(git rev-parse HEAD)" = "$DS_WORKERS_ACCEPT_HEAD"',
      smoke: 'test "$(cat example.txt)" = ready'
    })
    assert.equal(proof.ready, true)
    assert.equal(proof.head, audit.head)
    assert.match(await resumed.call('land', { runId, dryRun: true }), /example\.txt/)
    assert.equal(git('-C', repo, 'status', '--porcelain'), '')
    await resumed.call('land', { runId })
    assert.equal(await readFile(join(repo, 'example.txt'), 'utf8'), 'ready')
    assert.equal(git('-C', repo, 'rev-parse', 'HEAD'), base)
    await resumed.call('cleanup', { runId })
    assert.equal(git('-C', repo, 'branch', '--list', 'dsh/*'), '')
    assert.deepEqual((await resumed.snapshot()).runs, [])
    assert.equal((await resumed.snapshot(runId)).runs[0].cleaned, true)
  })
