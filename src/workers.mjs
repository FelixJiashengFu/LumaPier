// The event bridge is intentionally not an orchestration credential. Only the
// owner of this launch receives the per-process secret, outside HTTP responses.
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto'
import { Engine } from './engine.mjs'
import { providers } from '../public/model.js'

const digest = value => createHash('sha256').update(value).digest('hex')
const random = () => randomBytes(32).toString('hex')
const object = v => v !== null && typeof v === 'object' && !Array.isArray(v)
const active = new Set(['running','preparing','finishing','queued'])
const stageStates = {preparing:'thinking',finishing:'testing',queued:'idle',done:'done',cancelled:'idle',
  failed:'error',interrupted:'error',timeout:'error',blocked:'error'}
const roles = {research:'reading',implement:'writing',review:'testing',synthesize:'writing'}
function providerOf(engine) {
  const key = String(engine).replace(/^acp-|-acp$/,'')
  if (key === 'dsh') return 'deepseek'
  if (key === 'cursor-cloud') return 'cursor'
  return Object.hasOwn(providers,key) ? key : 'other'
}

// Only hashed identities and coarse activity may enter the public ledger.
// Authenticated UI joins titles to the same opaque keys in memory.
export function project(board, now=Date.now()) {
  const limit=80, running=[], queued=[], errors=[], finished=[]
  for (const run of board.runs) {
    for (const task of run.tasks) {
      const provider = providerOf(task.engine)
      const id = 'worker-' + digest(JSON.stringify([run.id,task.id])).slice(0,20)
      const session = task.sessionId
      delete task.sessionId
      task.stageKey = provider+':'+id
      const live = active.has(task.state)
      if (!live && now - (task.finishedAt || run.createdAt) > 480000) continue
      const state = task.state === 'running' ? roles[task.role] || 'working' : stageStates[task.state] || 'idle'
      const rows = live ? (task.state==='queued' ? queued : running) : (state==='error' ? errors : finished)
      if (rows.length>=limit) continue
      const alias = session && typeof session === 'string' ? provider+':'+provider+'-'+digest(session).slice(0,12) : null
      rows.push({provider,id,state,alias,source:'worker',name:providers[provider],detail:'',at:Math.min(now,task.finishedAt||now)})
    }
  }
  // Keep errors visible ahead of idle portraits, reserving space for queued work.
  const room = Math.max(0,limit-running.length-queued.length)
  return running.concat(errors.slice(0,room),queued,finished).slice(0,limit)
}

function needsReview(name,args) {
  switch(name) {
    case 'compose': case 'plan': case 'compare': case 'insights': case 'retrospective':
    case 'sessions': case 'status': case 'result': case 'wait': return false
    case 'engines': return !!args.includeQuota
    case 'sources': return !!args.allowNetwork
    case 'math': return !['doctor','list','catalog','status','events','report','files','read','result'].includes(args.action)
    case 'land': return args.dryRun !== true
    case 'acceptance': return args.action !== 'status'
    case 'lessons': return args.action !== 'list'
    case 'research': return !['studio','assess','status'].includes(args.action)
    default: return true
  }
}

function contextFor(board,args) {
  const run = board.runs.find(r=>r.id===args.runId)
  if (!run) throw Error('Run not found. Refresh the board.')
  // Include inherited shell commands even when e.g. retry only supplies feedback.
  const {repo,integrationSha,setup,verifyCommand,tasks}=run
  return {repo,integrationSha,setup,verifyCommand,tasks:tasks.map(
    ({id,headSha,engine,model,verifyCommand,sandbox,nextSettings,attempts})=>({id,headSha,engine,model,verifyCommand,sandbox,nextSettings,attempts}))}
}

export function workers({control,engine=new Engine(),onRows,openBrowser}) {
  const credential = Buffer.from('Bearer '+control)
  const approvals = new Map()
  let pending, tools, last, refreshed=0, stopped=false, nextTick=0
  let changes=0, queued=false, failures=0, previous=''
  function publish(rows) {
    // "at" changes on every read of a running task. The ledger timestamps
    // transitions, so elapsed time and private progress need no studio update.
    const key=JSON.stringify(rows.map(r=>[r.id,r.provider,r.state,r.alias]))
    if (previous===key) return
    previous=key
    onRows(rows)
  }
  function changed() {
    if (stopped) return
    if (pending) {queued=true;return}
    void snapshot(true).catch(()=>{}) // tick retries failed reads, never actions
  }
  async function read() {
    for (;;) {
      const version=changes
      queued=false
      const board=await engine.snapshot(undefined,changed)
      if (stopped) throw Error('Worker Orchestrator closed')
      // An action completed while the old board was in flight. Neither cache
      // that response nor hand it to a caller waiting for the post-action view.
      if (version!==changes) continue
      const rows=project(board)
      last=board
      refreshed=Date.now()
      failures=0
      const busy=board.runs.some(r=>r.tasks.some(t=>active.has(t.state)))
      nextTick=refreshed+(busy ? (board.hub ? 900 : 1800) : 4000)
      publish(rows)
      return board
    }
  }
  async function snapshot(force=false) {
    if (pending) return pending
    if (!force && last && Date.now()-refreshed<900) return last
    pending=read().catch(error=>{
      refreshed=0
      failures++
      nextTick=Date.now()+Math.min(15000, 900 * 2**(failures-1))
      // Preserve the stage across a brief outage. Never leave a stale worker
      // looking active indefinitely if the engine cannot be reached.
      if (!stopped && failures>=3) publish([])
      queued=false
      throw error
    }).finally(()=>{
      pending=undefined
      if (queued) changed()
    })
    return pending
  }
  async function handle({name,args={},ticket}) {
    if (typeof name!=='string' || !object(args) || stopped) throw Error('Invalid request')
    if (name==='snapshot') return {result:await snapshot()}
    if (name==='analyze') return {result:await engine.analyze(args)}
    tools ??= await engine.tools()
    if (name==='tools') return {result:tools}
    if (name==='panel' || (name==='research' && args.action==='studio')) {
      const {url}=await engine.call('research',{action:'studio'})
      if (typeof url!=='string' || !/^http:\/\/127\.0\.0\.1:[1-9]\d{0,4}\/studio#session=[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(url)) throw Error('Invalid local workbench')
      const destination = name==='panel' ? new URL('/',url).href : new URL(url).href
      await openBrowser(destination)
      return {result:{opened:true}}
    }
    if (!tools.some(t=>t.name===name)) throw Error('Unknown tool')
    if (needsReview(name,args)) {
      const now=Date.now()
      for (const [key,item] of approvals) if (item.expires<=now) approvals.delete(key)
      const context = args.runId ? contextFor(await engine.snapshot(args.runId),args) : undefined
      const preview = name==='land' ? await engine.call('land',{...args,dryRun:true}) : undefined
      const hash = digest(JSON.stringify([name,args,context,preview]))
      if (!ticket) {
        if (approvals.size>=32) approvals.delete(approvals.keys().next().value)
        const token=random()
        approvals.set(token,{hash,expires:now+180000})
        return {review:{ticket:token,context,preview}}
      }
      const approval=approvals.get(ticket)
      approvals.delete(ticket)
      if (!approval || hash!==approval.hash) throw Error('Review expired or inputs changed. Preview again.')
    }
    const result=await engine.call(name,args)
    if (needsReview(name,args) || name==='status' || name==='wait') {
      changes++
      refreshed=0
      if (last) changed()
    }
    return {result}
  }
  return {
    async request(req,res,reply,origin) {
      const h=req.headers
      if (req.method!=='POST') return reply(res,405,{error:'method'})
      if (h.origin!==origin) return reply(res,403,{error:'origin'})
      const bearer=Buffer.from(h.authorization||'')
      if (bearer.length!==credential.length || !timingSafeEqual(bearer,credential)) return reply(res,401,{error:'control'})
      if (h['content-type']?.split(';')[0].trim()!=='application/json') return reply(res,415,{error:'JSON required'})
      const chunks=[]
      let size=0
      for await(const chunk of req) {
        size+=chunk.length
        if(size>8*1024*1024) return reply(res,413,{error:'8 MiB limit'})
        chunks.push(chunk)
      }
      let body
      try{body=JSON.parse(Buffer.concat(chunks).toString())}catch{}
      if(!object(body)) return reply(res,400,{error:'Invalid JSON'})
      try{return reply(res,200,await handle(body))}
      catch(error){return reply(res,400,{error:String(error.message).slice(0,4000)})}
    },
    // Lazy: opening the status monitor never starts a Deno process.
    tick() {
      if (!last || stopped || pending || Date.now()<nextTick) return
      if (!engine.active) {last=undefined;publish([]);return}
      changed()
    },
    async close(){stopped=true;approvals.clear();await engine.close()}
  }
}
