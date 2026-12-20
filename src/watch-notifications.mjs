// A native event is only a hint. Files are always validated by the scanner,
// never opened by a path supplied by the OS callback.
import { watch } from 'node:fs'
import { lstat } from 'node:fs/promises'
import { basename, dirname, join } from 'node:path'

const limit = 128

export function notifications(onChange, subscribe = watch) {
  let closed = false, discover = false, changed = new Set()
  let catalog = new Map(), settling, recheck = false
  const active = new Map()

  function signal(dir, filter, type, name) {
    if (closed || discover) return
    if (name && basename(name) !== name) return
    const path = name && join(dir, name)
    // A new flat log needs only one folder re-listed. Reserve full
    // discovery for new projects, missing names or an overflow of hints.
    if (path && (catalog.has(path) || filter instanceof RegExp && filter.test(name))) {
      if (changed.size < limit) changed.add(path)
      else discover = true
    } else {
      if (name && !(filter instanceof Set ? filter.has(name) : !filter && type === 'rename')) return
      discover = true
    }
    onChange()
  }

  function remove(dir, entry) {
    if (active.get(dir) !== entry) return
    active.delete(dir)
    entry.handle.close()
  }

  // FSEvents can miss a write just after watch() returns. Once per new
  // subscription, verify directory metadata and recheck the active cache.
  // Unchanged folders do not need another listing or full file inventory.
  async function settle() {
    settling = undefined
    await Promise.all([...active].map(async ([dir, entry]) => {
      if (entry.initial === undefined) return
      const before = entry.initial
      delete entry.initial
      const stat = await lstat(dir).catch(() => null)
      if (active.get(dir) === entry && stat?.mtimeMs !== before) discover = true
    }))
    if (closed) return
    recheck = true
    onChange()
  }

  async function reconcile(files, recent, targets) {
    catalog = files
    // Reserve room for all currently active logs first. Avoid unbounded
    // attempts on machines with thousands of abandoned project folders.
    const dirs = new Set(recent.map(file => dirname(file.path)))
    for (const dir of targets.keys()) {
      if (dirs.size >= limit * 2) break
      dirs.add(dir)
    }
    const wanted = new Map()
    await Promise.all([...dirs].map(async dir => {
      try {
        const stat = await lstat(dir)
        if (stat.isDirectory()) wanted.set(dir, stat)
      } catch { /* unavailable or not created yet */ }
    }))
    if (closed) return
    const selected = new Set([...dirs].filter(dir => wanted.has(dir)).slice(0, limit))
    for (const [dir, entry] of active) {
      if (!selected.has(dir) || wanted.get(dir).ino !== entry.ino) remove(dir, entry)
    }
    for (const dir of selected) {
      const filter = targets.get(dir)
      const existing = active.get(dir)
      if (existing) { existing.filter = filter; continue }
      try {
        const { ino, mtimeMs } = wanted.get(dir)
        const entry = { ino, initial: mtimeMs, filter }
        entry.handle = subscribe(dir, { persistent: false, recursive: false },
          (type, name) => signal(dir, entry.filter, type, name))
        entry.handle.on('error', () => remove(dir, entry))
        entry.handle.on('close', () => remove(dir, entry))
        active.set(dir, entry)
        settling ??= setTimeout(settle, 120).unref()
      } catch { /* polling continues on unsupported volumes or exhausted limits */ }
    }
  }

  return {
    reconcile,
    take() {
      const hints = { changed, discover, recheck }
      recheck = false
      changed = new Set()
      discover = false
      return hints
    },
    watching: () => active.size > 0,
    close() {
      closed = true
      clearTimeout(settling)
      for (const [dir, entry] of active) remove(dir, entry)
    }
  }
}
