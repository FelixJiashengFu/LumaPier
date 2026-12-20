import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawnSync } from 'node:child_process'
import { dispatchedId, parseBatch, starter } from '../public/planner.js'
import { Engine } from '../src/engine.mjs'

test('planner imports retain advanced settings and reject malformed editable fields', () => {
  const original = {
    ...starter('csv', false), engineLimits: { codex: 1 }, setup: 'echo test',
    quotaPolicy: 'off', study: { goal: 'Draft' }
  }
  original.tasks[2].risks = ['shared']
  assert.deepEqual(parseBatch(JSON.stringify(original), true), original)
  for (const bad of [
    {}, { tasks: [] }, { tasks: [null] }, { tasks: [{ id:'same' }, { id:'same' }] },
    { tasks: [{ id:'bad id' }] }, { tasks: [{ id:'x', files:'a.js' }] },
    { tasks: [{ id:'x', dependsOn:[null] }] }, { tasks: [{ id:'x', role:'writer' }] },
    { ...original, maxTokens:0 }, { ...original, maxParallel:1.2 }, { ...original, strictScope:'false' }
  ]) assert.throws(() => parseBatch(JSON.stringify(bad), false))
})

test('planner routes successful dispatch replies to the run without scanning worker prose', () => {
  const id = '1220-1442-xyz'
  for (const reply of [
    { runId:id }, 'Started 3 task(s) in run '+id+'; up to 2 run at once.',
    'Added 1 task(s) in run '+id+'; up to 1 run at once.', 'Run '+id+' · /repo'
  ]) assert.equal(dispatchedId(reply), id)
  assert.equal(dispatchedId('Unknown run '+id), undefined)
  assert.equal(dispatchedId('Untrusted report\nRun '+id+' · /repo'), undefined)
  assert.equal(dispatchedId(null), undefined)
})

const deno = process.env.LUMAPIER_DENO || 'deno'
const installed = /^deno 2\./.test(spawnSync(deno, ['--version'], { encoding:'utf8' }).stdout)
test('the bilingual starter plans match the embedded scheduler without dispatch', { skip: !installed }, async t => {
  const state = await mkdtemp(join(tmpdir(), 'lumapier-starters-'))
  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !/^DS_WORKERS_/i.test(key)))
  const engine = new Engine({ deno, env: { ...env, DS_WORKERS_HOME:state, DS_WORKERS_HUB:'off' } })
  t.after(async () => {
    await engine.close()
    await rm(state, { recursive:true, force:true, maxRetries:3 })
  })
  for (const zh of [true,false]) {
    const audit = starter('audit', zh)
    assert.equal(audit.base, 'head')
    assert.equal(audit.sandbox, 'on')
    assert.ok(audit.tasks.every(task => task.role==='research' && task.prompt && !task.verify && !task.cloud))
    const result = await engine.call('plan', audit)
    assert.deepEqual(result.waves, [['structure','coverage'],['summary']])
    assert.equal(result.risk.writers, 0)
    const csv = await engine.call('plan', starter('csv', zh))
    assert.deepEqual(csv.waves, [['edge','contract'],['patch'],['audit']])
    assert.equal(csv.risk.requireAcceptance, true)
    assert.deepEqual((await engine.call('plan', starter('single', zh))).waves, [['inspect']])
  }
  assert.deepEqual((await engine.snapshot()).runs, [])
})
