import test from 'node:test'
import assert from 'node:assert/strict'
import { request } from 'node:http'
import { appendFile, mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createLocalScanner } from '../src/watch.mjs'
import { launch } from '../src/server.mjs'
import { Ledger, normalize } from '../src/ledger.mjs'

const sample = {provider:'codex', state:'writing', id:'private-id', source:'cli'}
const time = Date.UTC(2026, 0, 1)
const minute = 60_000

async function fixture(t, {history = false, seed, createScanner} = {}) {
  const home = await mkdtemp(join(tmpdir(), 'lumapier-http-'))
  const file = join(home,'history.json')
  let app
  async function stop() {
    if (app) await app.stop()
    app = null
  }
  t.after(async () => {
    try { await stop() }
    finally { await rm(home,{recursive:true,force:true}) }
  })
  if (seed !== undefined) await writeFile(file,JSON.stringify(seed))
  async function start() {
    // Always generate and exercise an isolated test token, even on a configured system.
    const saved = process.env.LUMAPIER_TOKEN
    delete process.env.LUMAPIER_TOKEN
    try { app = await launch({port:0, home, watch:!!createScanner, createScanner, history}) }
    finally { if (saved !== undefined) process.env.LUMAPIER_TOKEN = saved }
  }
  await start()
  const token = (await readFile(join(home,'token'),'utf8')).trim()
  assert.match(token,/^[a-f0-9]{64}$/)
  // http.request preserves explicit Host headers and unnormalised request paths.
  function send(path, {method = 'GET', headers = {}, body} = {}) {
    return new Promise((resolve,reject) => {
      const req = request(app.url, {path,method,headers,agent:false,signal:AbortSignal.timeout(5000)}, res => {
        let raw = ''
        res.setEncoding('utf8')
        res.on('data', chunk => {raw += chunk})
        res.on('error', reject)
        res.on('end', () => resolve({code:res.statusCode,raw,headers:res.headers}))
      })
      req.on('error', reject)
      req.end(body)
    })
  }
  const post = (event,headers) => send('/api/events', {
    method:'POST', body:typeof event === 'string' ? event : JSON.stringify(event),
    headers:{authorization:'Bearer '+token, 'content-type':'application/json; charset=utf-8', ...headers}
  })
  const state = async () => {
    const res = await send('/api/state')
    assert.equal(res.code,200)
    assert.ok(!res.raw.includes(token))
    return JSON.parse(res.raw)
  }
  return {home,file,send,post,state,stop,start,url:app.url}
}

test('HTTP restricts authority, browser origin, fetch context and static asset scope', async t => {
  const {send,post,state,url} = await fixture(t)
  assert.match(url,/^http:\/\/127\.0\.0\.1:\d+$/)
  const health = await send('/health')
  assert.deepEqual(JSON.parse(health.raw), {service:'lumapier',ok:true})
  assert.equal(health.headers['cache-control'],'no-store')
  assert.equal(health.headers['cross-origin-resource-policy'],'same-origin')
  assert.equal(health.headers['access-control-allow-origin'],undefined)
  for (const headers of [{host:'example.invalid'}, {origin:'null'}, {origin:url+'.invalid'}, {'sec-fetch-site':'cross-site'}]) {
    assert.equal((await send('/api/state',{headers})).code,403)
    assert.equal((await post(sample,headers)).code,403)
  }
  assert.deepEqual((await state()).agents,[])
  const asset = await send('/model.js?v=1',{headers:{origin:url,'sec-fetch-site':'same-origin'}})
  assert.equal(asset.code,200)
  assert.match(asset.headers['content-type'],/javascript/)
  for (const path of ['/../package.json','/%2e%2e/src/server.mjs','/src/ledger.mjs','/token','/history.json','//model.js','/missing.css']) {
    assert.equal((await send(path)).code,404,path)
  }
  assert.equal((await send('/api/events',{method:'PUT'})).code,405)
})

test('writing requires an exact bearer, bounded JSON and valid event fields', async t => {
  const {send,post,state} = await fixture(t)
  assert.equal((await send('/api/events',{method:'POST',body:'{}'})).code,401)
  assert.equal((await send('/api/stop',{method:'POST'})).code,401)
  for (const authorization of ['Basic test','Bearer '+'z'.repeat(64)]) {
    assert.equal((await post(sample,{authorization})).code,401)
  }
  assert.equal((await post(sample,{'content-type':'text/plain'})).code,415)
  assert.equal((await post({...sample,detail:'字'.repeat(1400)})).code,413)
  for (const bad of ['{','null','[]',{}, {id:''},{id:'a'.repeat(65)},{id:'../x'},{id:1},
    {state:'constructor'},{state:['done']},{provider:'__proto__'},{provider:['codex']},{provider:'unknown'}]) {
    const payload = typeof bad === 'string' || !Object.keys(bad).length ? bad : {...sample,...bad}
    assert.equal((await post(payload)).code,400)
  }
  assert.deepEqual((await state()).agents,[])
  assert.equal((await post({...sample,source:'watch',at:1,secret:'private data',name:'  A\nB ',detail:'X\u202eY'})).code,200)
  const snapshot = await state()
  assert.equal(snapshot.watch,false)
  const [agent] = snapshot.agents
  assert.ok(agent.at > 1)
  assert.deepEqual(agent,{...sample,source:'api',at:agent.at,name:'A B',detail:'X Y'})
})

test('SSE delivers a complete initial snapshot and subsequent updates for the same session', async t => {
  const {url,post} = await fixture(t)
  const {reader,next} = await stream(url)
  try {
    assert.deepEqual((await next()).agents,[])
    for (const state of ['writing','testing','done']) {
      assert.equal((await post({...sample,state})).code,200)
      const frame = await next()
      assert.equal(frame.agents.length,1)
      assert.equal(frame.agents[0].state,state)
      assert.equal(frame.history[0].state,state)
    }
  } finally { await reader.cancel() }
})

test('history drops malformed entries and persists only allowlisted metadata across restart', async t => {
  const valid = {provider:'deepseek',state:'done',source:'mcp',at:Date.now()-5000}
  const {file,post,state,stop,start} = await fixture(t,{history:true,seed:[
    {...valid,name:'private-name',id:'private-id',detail:'private-detail'},
    {...valid,provider:['codex']}, {...valid,state:['idle']}, {...valid,source:['api']},
    {...valid,provider:'toString'}, {...valid,source:'unsupported'}, {...valid,at:'bad'}
  ]})
  assert.deepEqual((await state()).history,[valid])
  const row = {...sample,name:'private-name',detail:'private-detail'}
  assert.equal((await post(row)).code,200)
  assert.equal((await post(row)).code,200)
  const {history} = await state()
  assert.equal(history.length,2)
  assert.deepEqual(history[0],{provider:'codex',state:'writing',source:'cli',at:history[0].at})
  await stop()
  const disk = await readFile(file,'utf8')
  assert.doesNotMatch(disk,/private-/)
  assert.deepEqual(JSON.parse(disk),history)
  await start()
  assert.deepEqual((await state()).history,history)
  assert.deepEqual((await state()).agents,[])
  assert.equal((await post({...sample,state:'done'})).code,200)
})

test('in-memory mode writes no history file', async t => {
  const {home,post,state,stop} = await fixture(t)
  assert.equal((await post(sample)).code,200)
  assert.equal((await state()).historySaved,false)
  await stop()
  assert.deepEqual(await readdir(home),['token'])
})

test('normalization preserves Unicode code points, clips fields and bounds watcher timestamps', () => {
  const value = normalize({...sample,name:'🧋'.repeat(30),detail:'🍊'.repeat(105),at:0},time)
  assert.equal(value.name,'🧋'.repeat(28))
  assert.equal(value.detail,'🍊'.repeat(100))
  assert.equal(value.at,time)
  const local = normalize({...sample,at:time+60_000},time,true)
  assert.equal(local.at,time)
  assert.equal(local.source,'watch')
})

test('the supported tools accept the shared state vocabulary without trusting a forged watcher', () => {
  const tools = ['codex','claude','antigravity','deepseek','gemini','cursor','copilot','opencode','cloudcode','other']
  const states = ['working','thinking','reading','writing','testing','waiting','idle','error','done']
  for (const provider of tools) for (const state of states) {
    const row = normalize({...sample,provider,state,source:'watch'},time)
    assert.equal(row.provider,provider)
    assert.equal(row.state,state)
    assert.equal(row.source,'api')
  }
  for (const source of ['cli','hook','mcp']) assert.equal(normalize({...sample,source},time).source,source)
})

test('heartbeats expire predictably and idle timestamps do not advance on each poll', () => {
  for (const [id,source,age] of [['run-1','cli',80_000],['session','cli',5*minute],['run-2','mcp',5*minute]]) {
    const ledger = new Ledger()
    const event = {...sample,id,source}
    ledger.push(event,time)
    assert.equal(ledger.snapshot(time+age-1).agents[0].state,'writing')
    ledger.push(event,time+10_000)
    assert.equal(ledger.snapshot(time+age+1).agents[0].state,'writing')
    const staleAt = time+10_000+age
    const stale = ledger.snapshot(staleAt+1000)
    assert.equal(stale.agents[0].state,'idle')
    assert.equal(stale.agents[0].at,staleAt)
    assert.deepEqual(ledger.snapshot(staleAt+4000),stale)
    assert.deepEqual(ledger.snapshot(time+9*minute).agents,[])
  }
  for (const [state,ttl] of [['waiting',30],['error',15],['done',8]]) {
    const ledger = new Ledger()
    ledger.push({...sample,state},time)
    assert.equal(ledger.snapshot(time+ttl*minute-1).agents[0].state,state)
    assert.deepEqual(ledger.snapshot(time+ttl*minute+1).agents,[])
  }
})

test('live watcher data and explicit updates share an identity, keeping the newest status', () => {
  const ledger = new Ledger()
  ledger.scan([{...sample,at:time-1}, {provider:'bad'}],time)
  ledger.push(sample,time)
  ledger.push({...sample,provider:'claude'},time)
  assert.equal(ledger.snapshot(time).agents.length,2)
  ledger.scan([{...sample,at:time+1,state:'done'}],time+1)
  const current = ledger.snapshot(time+1)
  assert.equal(current.agents[0].source,'watch')
  assert.equal(current.agents[0].state,'done')
  assert.equal(current.agents.length,2)
  ledger.scan([],time+4*minute)
  assert.equal(ledger.snapshot(time+4*minute).agents.some(r=>r.provider==='codex'),false)
})

test('simultaneous log events keep their counts and timeout transitions have their own timestamp', () => {
  const ledger = new Ledger()
  const watched = ['session-1','session-2'].map(id=>({...sample,id,at:time}))
  ledger.scan(watched,time)
  assert.equal(ledger.snapshot(time).history.length,2)
  const restart = new Ledger(ledger.history)
  restart.scan(watched,time)
  assert.equal(restart.snapshot(time).history.length,2)
  restart.scan(watched.map(r=>({...r,state:'idle',changedAt:time+3*minute})),time+4*minute)
  const history=restart.snapshot(time+4*minute).history
  assert.equal(history[0].at,time+3*minute)
  assert.equal(history.length,4)
})

test('session and retention limits bound memory and remove old history', () => {
  const ledger = new Ledger()
  for (let i = 0; i < 405; i++) {
    ledger.push({...sample,id:'id-'+i},time+i)
    ledger.snapshot(time+i)
  }
  const snapshot = ledger.snapshot(time+500)
  assert.equal(snapshot.agents.length,80)
  assert.equal(snapshot.agents[0].id,'id-404')
  assert.equal(snapshot.history.length,400)
  assert.equal(snapshot.history[0].at,time+404)
  assert.deepEqual(ledger.snapshot(time+49*60*minute),{agents:[],history:[]})
})


async function stream(url, suffix='') {
  const res = await fetch(url+'/api/stream'+suffix,{signal:AbortSignal.timeout(5000)})
  assert.equal(res.status,200)
  assert.match(res.headers.get('content-type'),/^text\/event-stream/)
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader()
  let pending = ''
  async function next() {
    for (;;) {
      const split = pending.indexOf('\n\n')
      if (split === -1) {
        const {done,value} = await reader.read()
        assert.equal(done,false,'stream closed before update')
        pending += value
        continue
      }
      const data = pending.slice(0,split).split('\n').find(line => line.startsWith('data:'))
      pending = pending.slice(split+2)
      if (data) return JSON.parse(data.slice(5))
    }
  }
  return {reader,next}
}

test('compact SSE omits unchanged history, resends on changes and restores it on reconnect',async t=>{
  const {url,post,state}=await fixture(t)
  const {reader,next}=await stream(url,'?compact=1')
  try {
    assert.deepEqual((await next()).history,[])
    await post(sample)
    assert.equal((await next()).history.length,1)
    await post({...sample,detail:'new detail'})
    const frame=await next()
    assert.equal(frame.agents[0].detail,'new detail')
    assert.equal('history' in frame,false)
    assert.equal((await state()).history.length,1)
    await post({...sample,state:'done'})
    assert.equal((await next()).history.length,2)
  } finally {await reader.cancel()}
  const other=await stream(url,'?compact=1')
  try {assert.deepEqual(await other.next(),await state())}
  finally {await other.reader.cancel()}
})

test('write bursts coalesce and changes during a slow scan trigger one follow-up',async t=>{
  let calls=0,closed=0,notify,release,started
  const busy=new Promise(resolve=>{started=resolve})
  const wait=new Promise(resolve=>{release=resolve})
  const {url,stop}=await fixture(t,{createScanner({onChange}){
    notify=onChange
    async function read(){
      const n=++calls
      if(n===1)return []
      if(n===2){started();await wait}
      return [{...sample,at:Date.now(),state:n===2?'writing':'done'}]
    }
    read.close=()=>closed++
    return read
  }})
  const {reader,next}=await stream(url)
  try {
    assert.deepEqual((await next()).agents,[])
    for(let i=0;i<100;i++)notify()
    await busy
    for(let i=0;i<100;i++)notify()
    await new Promise(resolve=>setTimeout(resolve,80))
    assert.equal(calls,2)
    release()
    assert.equal((await next()).agents[0].state,'writing')
    const terminal=await next()
    assert.equal(terminal.agents[0].state,'done')
    assert.equal(terminal.history.length,2)
    assert.equal(calls,3)
    notify()
    await Promise.all([stop(),stop()])
    notify()
    assert.equal(closed,1)
    assert.equal(calls,3)
  } finally {release();await reader.cancel().catch(()=>{})}
})

test('scanner errors recover without a spurious state change, persistent failures expire',async t=>{
  let notify,fail=false
  const row={...sample,at:Date.now()}
  const {url}=await fixture(t,{createScanner({onChange}){
    notify=onChange
    return async()=>{if(fail)throw Error('private path');return [row]}
  }})
  const {reader,next}=await stream(url)
  try {
    const first=await next()
    fail=true;notify()
    assert.deepEqual(await next(),{...first,scanError:true})
    fail=false;notify()
    assert.deepEqual(await next(),first)
    fail=true;notify()
    assert.equal((await next()).scanError,true)
    for(let i=0;i<2;i++){
      notify()
      await new Promise(resolve=>setTimeout(resolve,80))
    }
    assert.deepEqual((await next()).agents,[])
  } finally {await reader.cancel()}
})

test('stopping after a burst flushes the complete latest activity journal',async t=>{
  const {post,state,stop,file}=await fixture(t,{history:true})
  const posts=Array.from({length:40},(_,i)=>post({...sample,id:'test-'+i}))
  for(const r of await Promise.all(posts))assert.equal(r.code,200)
  const {history}=await state()
  assert.equal(history.length,40)
  await stop()
  assert.deepEqual(JSON.parse(await readFile(file,'utf8')),history)
})

test('a local log reaches the live stream before the safety poll, without disclosing its text',async t=>{
  const home=await mkdtemp(join(tmpdir(),'lumapier-live-'))
  const dir=join(home,'.claude','projects','local-project')
  const log=join(dir,'private-session.jsonl')
  await mkdir(dir,{recursive:true})
  const line=type=>JSON.stringify({type,timestamp:Date.now(),message:'private-text'})+'\n'
  const app=await launch({port:0,home,watch:true,history:false,
    createScanner:options=>createLocalScanner({home,...options})})
  t.after(async()=>{await app.stop();await rm(home,{recursive:true,force:true,maxRetries:3})})
  const {reader,next}=await stream(app.url,'?compact=1')
  try {
    assert.equal((await next()).watching,true)
    // Give asynchronous filesystem subscriptions time to attach on macOS.
    await new Promise(resolve=>setTimeout(resolve,120))
    const start=performance.now()
    await writeFile(log,line('user'))
    const first=await next()
    assert.equal(first.agents[0].state,'thinking')
    await appendFile(log,line('result'))
    const last=await next()
    assert.equal(last.agents[0].state,'done')
    assert.equal(last.history.length,2)
    assert.doesNotMatch(JSON.stringify([first,last]),/private-|local-project/)
    assert.ok(performance.now()-start<3500,'unexpected delay before receiving the live updates')
  } finally {await reader.cancel()}
})
