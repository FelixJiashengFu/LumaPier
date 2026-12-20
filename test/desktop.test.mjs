import test from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { createServer } from 'node:http'
import { mkdtemp, readFile, rm, readdir } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { launch } from '../src/server.mjs'

const script = fileURLToPath(new URL('../desktop/service.mjs', import.meta.url))

async function listen(t, handler) {
  const server = createServer(handler)
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const port = server.address().port
  async function close() {
    if (!server.listening) return
    await new Promise(resolve => { server.close(resolve); server.closeAllConnections() })
  }
  t.after(close)
  if (!handler) await close()
  return port
}

async function host(t, port) {
  const home = await mkdtemp(join(tmpdir(), 'lumapier-desktop-'))
  const env = { ...process.env, LUMAPIER_HOME:home, LUMAPIER_PORT:String(port),
    LUMAPIER_WATCH:'0', LUMAPIER_HISTORY:'0', LUMAPIER_TOKEN:'' }
  const child = spawn(process.execPath, [script], { stdio:'pipe', env, windowsHide:true })
  const ended = once(child,'close')
  const timeout = setTimeout(() => child.kill(), 14000)
  child.stdin.on('error',()=>{})
  let stdout = '', stderr = ''
  child.stderr.setEncoding('utf8').on('data',s=>{ stderr+=s })
  const result = new Promise((resolve,reject) => {
    child.stdout.setEncoding('utf8').on('data',s=>{
      stdout += s
      if (stdout.includes('\n')) resolve(stdout.trim())
    })
    child.on('error',reject)
    child.on('close',()=>resolve(stdout.trim()))
  })
  t.after(async ()=>{
    clearTimeout(timeout)
    if (child.exitCode === null && child.signalCode === null) child.kill()
    await ended
    await rm(home, {recursive:true,force:true})
  })
  async function expectExit(code, msg) {
    const [actual, signal] = await ended
    assert.equal(signal,null,stderr)
    assert.equal(actual,code,stderr)
    assert.equal(stdout,msg ? msg+'\n' : '')
    assert.equal(stderr,'')
  }
  return { home, child, result, expectExit, url:'http://127.0.0.1:'+port }
}

test('desktop host owns a fresh service, writes one ready line and closes existing SSE clients on stop', async t => {
  const port = await listen(t)
  const app = await host(t,port)
  const ready = 'READY owned '+port
  assert.equal(await app.result,ready)
  const stream = await fetch(app.url+'/api/stream',{signal:AbortSignal.timeout(5000)})
  const reader = stream.body.getReader()
  const first = await reader.read()
  assert.match(new TextDecoder().decode(first.value), /"watch":false/)
  const token = (await readFile(join(app.home,'token'),'utf8')).trim()
  const post = await fetch(app.url+'/api/events',{method:'POST',
    headers:{'Content-Type':'application/json','Authorization':'Bearer '+token},
    body:JSON.stringify({id:'qa',provider:'deepseek',state:'working'})})
  assert.equal(post.status,200)
  await post.json()
  assert.match(new TextDecoder().decode((await reader.read()).value), /"provider":"deepseek"/)
  app.child.stdin.write('ignore\r\nst')
  app.child.stdin.write('op\r\n')
  await app.expectExit(0,ready)
  assert.equal((await reader.read()).done,true)
  await assert.rejects(fetch(app.url+'/health',{signal:AbortSignal.timeout(3000)}))
})

test('host EOF stops an owned server even if the window closes during launch', async t => {
  const port = await listen(t)
  const app = await host(t,port)
  app.child.stdin.end()
  const msg = await app.result
  assert.ok(!msg || msg === 'READY owned '+port)
  await app.expectExit(0,msg)
  await assert.rejects(fetch(app.url+'/health',{signal:AbortSignal.timeout(3000)}))
})

test('loss of the parent pipe releases an already running owned server', async t => {
  const port = await listen(t)
  const app = await host(t,port)
  const ready = 'READY owned '+port
  assert.equal(await app.result,ready)
  app.child.stdin.destroy()
  await app.expectExit(0,ready)
  await assert.rejects(fetch(app.url+'/health',{signal:AbortSignal.timeout(3000)}))
})

test('stop and EOF leave a shared LumaPier server and its token untouched', async t => {
  const home = await mkdtemp(join(tmpdir(), 'lumapier-owner-'))
  const owner = await launch({port:0,home,watch:false,history:false})
  t.after(async()=>{await owner.stop();await rm(home,{recursive:true,force:true})})
  const port = new URL(owner.url).port
  for (const action of ['stop\n','']) {
    const app = await host(t,port)
    const msg = 'READY shared '+port
    assert.equal(await app.result,msg)
    app.child.stdin.end(action)
    await app.expectExit(0,msg)
    assert.deepEqual(await readdir(app.home),[])
    const state = await fetch(owner.url+'/api/state').then(r=>r.json())
    assert.equal(state.watch,false)
  }
})

test('an unrelated listener, redirected response or incompatible API is never adopted', async t => {
  for (const kind of ['unrelated','redirect','incompatible']) {
    const paths = []
    const port = await listen(t,(req,res)=>{
      paths.push(req.url)
      assert.equal(req.method,'GET')
      assert.equal(req.headers.authorization,undefined)
      if (kind === 'redirect') {res.writeHead(302,{Location:'/other'});res.end();return}
      res.setHeader('Content-Type','application/json')
      res.end(JSON.stringify(kind === 'unrelated' ? {ok:true} : {service:'lumapier',ok:true}))
    })
    const app = await host(t,port)
    await app.expectExit(1,'ERROR port')
    assert.deepEqual(paths,kind==='incompatible'?['/health','/api/state']:['/health'])
  }
})

test('invalid desktop port never starts a server', async t => {
  const app = await host(t,'70000')
  await app.expectExit(1,'ERROR startup')
})
