import test from 'node:test'
import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import { setTimeout as sleep } from 'node:timers/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { appendFile, mkdir, mkdtemp, rename, rm, writeFile } from 'node:fs/promises'
import { createLocalScanner } from '../src/watch.mjs'
import { notifications } from '../src/watch-notifications.mjs'

async function temp(t) {
  const home = await mkdtemp(join(tmpdir(), 'lumapier-notify-'))
  t.after(() => rm(home, { recursive: true, force: true }))
  return home
}

test('native hints discover new date folders, appended lines and replacements without a poll timer', async t => {
  const home = await temp(t)
  const root = join(home, '.codex')
  await mkdir(root)
  const day = new Date().toISOString().slice(0, 10).replaceAll('-', '/')
  const path = join(root, 'sessions', day, 'private.jsonl')
  const line = type => JSON.stringify({ timestamp: Date.now(), type: 'event_msg', payload: { type } }) + '\n'
  const changes = new EventEmitter()
  let dirty = false
  const scan = createLocalScanner({ home, onChange() { dirty = true; changes.emit('write') } })
  t.after(() => scan.close())
  async function expect(states) {
    const timeout = AbortSignal.timeout(5000)
    while (true) {
      timeout.throwIfAborted()
      if (!dirty) await new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(Error('Missing directory event for '+states.join())), 5000)
        changes.once('write', () => { clearTimeout(timer); resolve() })
      })
      await sleep(32) // Match the server's leading-edge coalescing window.
      dirty = false
      const rows = await scan()
      assert.doesNotMatch(JSON.stringify(rows), /private|jsonl|secret/)
      if (rows.map(row => row.state).sort().join() === states.join()) return
    }
  }
  assert.deepEqual(await scan(), [])
  assert.equal(scan.watching(), true)
  // Give macOS time to start its FSEvents stream before the first write.
  await sleep(80)
  await mkdir(dirname(path), { recursive: true })
  await writeFile(path, line('task_started'))
  await expect(['thinking'])
  await sleep(80) // The just-created day folder now has its own subscription.
  const end = line('task_complete')
  await appendFile(path, end.slice(0, -4))
  await expect(['thinking'])
  await appendFile(path, end.slice(-4))
  await expect(['done'])
  await writeFile(path + '.tmp', line('patch_apply_begin'))
  await rename(path + '.tmp', path)
  await expect(['writing'])
  await writeFile(join(dirname(path), 'secret.jsonl'), line('error'))
  await expect(['error', 'writing'])
  scan.close()
  assert.equal(scan.watching(), false)
})

test('bounded subscriptions prioritise active logs and recover from unsupported watches', async t => {
  const home = await temp(t)
  const dirs = Array.from({length: 132}, (_, i) => join(home, String(i)))
  await Promise.all(dirs.map(dir => mkdir(dir)))
  const active = new Map()
  let signals = 0
  const monitor = notifications(() => signals++, (dir, options, fn) => {
    assert.deepEqual(options, { persistent: false, recursive: false })
    if (dir === dirs[0]) throw Error('Unavailable volume')
    const handle = new EventEmitter()
    handle.close = () => active.delete(dir)
    active.set(dir, { fn, handle })
    return handle
  })
  const dir = dirs.at(-1)
  const path = join(dir, 'log.jsonl')
  const files = new Map([[path, { path }]])
  const targets = new Map(dirs.map(dir => [dir, /\.jsonl$/]))
  await monitor.reconcile(files, [...files.values()], targets)
  assert.ok(active.size > 0 && active.size <= 128)
  assert.equal(active.has(dirs[0]), false)
  const { fn, handle } = active.get(dir)
  fn('rename', 'unrelated.tmp')
  fn('change', '../log.jsonl')
  assert.equal(signals, 0)
  fn('change', 'log.jsonl')
  fn('change', 'log.jsonl')
  assert.deepEqual(monitor.take().changed, new Set([path]))
  fn('change', null)
  assert.equal(monitor.take().discover, true)
  handle.emit('error', Error('Device removed'))
  assert.equal(active.has(dir), false)
  await monitor.reconcile(files, [...files.values()], targets)
  assert.equal(active.has(dir), true)
  monitor.close()
  assert.equal(active.size, 0)
  const before = signals
  fn('change', 'log.jsonl')
  assert.equal(signals, before)
})

test('a missed write during registration triggers a single metadata reconciliation', async t => {
  const dir = await temp(t)
  const targets = new Map([[dir, /\.jsonl$/]])
  let wakes = 0, starts = 0
  const monitor = notifications(() => wakes++, () => {
    starts++
    return Object.assign(new EventEmitter(), { close() {} })
  })
  t.after(() => monitor.close())
  await monitor.reconcile(new Map(), [], targets)
  await sleep(25)
  await writeFile(join(dir, 'new.jsonl'), '{}\n')
  await sleep(200)
  const hints = monitor.take()
  assert.equal(hints.discover, true)
  assert.equal(hints.recheck, true)
  await monitor.reconcile(new Map(), [], targets)
  await sleep(160)
  assert.equal(wakes, 1)
  assert.equal(starts, 1)
})
