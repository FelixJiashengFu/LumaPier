import { providers, states, keyOf, working } from '../public/model.js'

const seconds = 1000
const minute = seconds * 60
const clip = (s, n) => typeof s === 'string' ?
  Array.from(s.replace(/[\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]/g,' ').trim()).slice(0,n).join('') : ''

export function normalize(row, now, local = false) {
  if (!row || typeof row.provider !== 'string' || !Object.hasOwn(providers, row.provider) ||
      typeof row.state !== 'string' || !Object.hasOwn(states, row.state) ||
      typeof row.id !== 'string' || !/^[A-Za-z0-9._-]{1,64}$/.test(row.id)) return null
  const source = local ? 'watch' : ['cli','hook','mcp'].includes(row.source) ? row.source : 'api'
  const at = local && Number.isFinite(row.at) ? Math.min(now, row.at) : now
  return {provider:row.provider,id:row.id,source,state:row.state,at,
    name:clip(row.name,28) || providers[row.provider],detail:clip(row.detail,100)}
}

export class Ledger {
  constructor(history = []) {
    this.events = new Map()
    this.workers = new Map()
    this.recent = new Map()
    this.observed = new Map()
    this.changedAt = new Map()
    this.history = history.slice(0,400)
    this.dirty = false
  }
  push(raw, now = Date.now()) {
    const row = normalize(raw, now)
    if (!row) return false
    const key = keyOf(row)
    if (!this.events.has(key) && this.events.size >= 80) this.events.delete(this.events.keys().next().value)
    this.events.delete(key)
    this.events.set(key,row)
    return true
  }
  scan(rows, now = Date.now()) {
    this.observed = new Map()
    this.changedAt.clear()
    for (const raw of rows) {
      const row = normalize(raw, now, true)
      if (row) this.observed.set(keyOf(row),row)
      if (row && Number.isFinite(raw.changedAt)) this.changedAt.set(keyOf(row), Math.min(raw.changedAt, now))
    }
  }
  orchestrate(rows) {
    this.workers = new Map(rows.map(row=>{
      const key=keyOf(row), old=this.workers.get(key)
      return [key,old?.state===row.state && old.alias===row.alias ? old : row]
    }))
  }
  snapshot(now = Date.now()) {
    const items = new Map(this.observed)
    for (const [key, row] of this.events) {
      const age = now - row.at
      const ttl = row.state === 'waiting' ? 30*minute : row.state === 'error' ? 15*minute : 8*minute
      if (age > ttl) {this.events.delete(key); continue}
      const staleAfter = row.source === 'cli' && row.id.startsWith('run-') ? 80*seconds : 5*minute
      const stale = working(row.state) && age > staleAfter
      if (items.has(key) && items.get(key).at > row.at) {
        this.events.delete(key)
        continue
      }
      if (items.has(key) && stale) continue
      items.set(key,stale ? {...row,state:'idle',detail:'暂未收到新状态',at:row.at+staleAfter} : row)
    }
    for (const [key,{alias,...row}] of this.workers) {
      if (alias && items.get(alias)?.source==='watch') items.delete(alias)
      items.set(key,row)
    }
    const ordered = [...items.values()].sort((a,b)=> b.at-a.at)
    const prior = this.history.slice()
    for (const row of [...ordered].reverse()) {
      const key = keyOf(row)
      const old = this.recent.get(key)
      if (!old || old.state !== row.state) {
        // History deliberately excludes free-form names, descriptions and raw session IDs.
        const at = row.source==='watch' ? this.changedAt.get(key) ?? row.at : row.at
        const match = !old && row.source==='watch' ? prior.findIndex(h=>h.provider===row.provider && h.at===at && h.state===row.state && h.source===row.source) : -1
        if (match !== -1) prior.splice(match,1)
        else {
          this.history.unshift({at, state:row.state, provider:row.provider, source:row.source})
          this.dirty = true
        }
      }
    }
    this.recent = items
    if (this.dirty) this.history.sort((a,b)=>b.at-a.at)
    const before = this.history.length
    this.history = this.history.filter(h=>now-h.at < 48*60*minute).slice(0,400)
    this.dirty ||= before !== this.history.length
    return {agents:ordered,history:this.history}
  }
}
