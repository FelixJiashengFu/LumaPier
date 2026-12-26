// Keep live buttons attached (including keyboard focus) when siblings enter
// or leave. Journal events can share all four fields in the same millisecond.
export function liveList(parent, identify, create, update) {
  let current = new Map()
  return function sync(rows, force = false) {
    const next = new Map(), duplicates = new Map()
    for (const row of rows) {
      const id = identify(row)
      let key = id
      if (next.has(id)) {
        // IDs and the journal's provider/source/state/time fields exclude '#'.
        const n = (duplicates.get(id) || 0) + 1
        duplicates.set(id, n)
        key = id + '#' + n
      }
      const old = current.get(key)
      const node = old?.node ?? create(row)
      update?.(node, row, force ? undefined : old?.row)
      next.set(key, {node, row})
    }
    for (const [key, {node}] of current) if (!next.has(key)) node.remove()
    let cursor = parent.firstChild
    for (const {node} of next.values()) {
      if (cursor !== node) parent.insertBefore(node, cursor)
      else cursor = cursor.nextSibling
    }
    current = next
    return next
  }
}
