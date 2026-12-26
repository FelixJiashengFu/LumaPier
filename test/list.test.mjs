import test from 'node:test'
import assert from 'node:assert/strict'
import { liveList } from '../public/list.js'

// Count actual attachments and moves. A final text comparison alone cannot
// catch an implementation that replaces hundreds of focused or painted nodes.
function fixture() {
  const children = []
  const parent = {
    changes: 0,
    get firstChild() { return children[0] ?? null },
    insertBefore(node, cursor) {
      this.changes++
      if (children.includes(node)) node.remove()
      if (cursor === null) children.push(node)
      else children.splice(children.indexOf(cursor), 0, node)
    }
  }
  function create({ id }) {
    return {
      id,
      get nextSibling() { return children[children.indexOf(this) + 1] ?? null },
      remove() { parent.changes++; children.splice(children.indexOf(this), 1) }
    }
  }
  const sync = liveList(parent, row => row.id, create, (node, row, old) => {
    if (row.label !== old?.label) node.label = row.label
  })
  return { parent, children, sync }
}

test('a stage change leaves every retained tag attached and updates titles in place', () => {
  const { parent, children, sync } = fixture()
  const tags = Array.from({length:8}, (_,id) => ({id, label:'Writing'}))
  sync(tags)
  const retained = children[4]
  const next = tags.filter(row => row.id !== 2)
  next.splice(5, 0, {id:9, label:'Ready'})
  next[3] = {...next[3], label:'Waiting'}
  parent.changes = 0
  sync(next)
  assert.equal(parent.changes, 2)
  assert.deepEqual(children.map(node => node.id), next.map(row => row.id))
  assert.equal(retained, children[3])
  assert.equal(retained.label, 'Waiting')
  retained.label = 'old translation'
  sync(next, true)
  assert.equal(retained.label, 'Waiting')
  assert.equal(parent.changes, 2)
})

test('a full journal only inserts and evicts one row, including simultaneous events', () => {
  const { parent, children, sync } = fixture()
  const rows = Array.from({length:400}, (_,id) => ({id:String(id)}))
  sync(rows)
  const original = children[0]
  parent.changes = 0
  const next = [rows[0], ...rows.slice(0,399)]
  sync(next)
  assert.equal(parent.changes, 2)
  assert.equal(children.length, 400)
  assert.equal(new Set(children).size, 400)
  assert.equal(children[0], original)
  assert.deepEqual(children.map(node => node.id), next.map(row => row.id))
  sync(next.map(row => ({...row})))
  assert.equal(parent.changes, 2)
  sync([rows[12], rows[2], rows[12], rows[0]])
  assert.deepEqual(children.map(node => node.id), ['12', '2', '12', '0'])
  sync([])
  assert.equal(children.length, 0)
  sync([rows[0]])
  assert.notEqual(children[0], original)
})
