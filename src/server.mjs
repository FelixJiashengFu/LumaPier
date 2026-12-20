import { createServer } from 'node:http'
import { mkdir, readFile, writeFile, rename } from 'node:fs/promises'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { dataFolder } from './local.mjs'
import { join } from 'node:path'
import { randomBytes, timingSafeEqual } from 'node:crypto'
import { spawn } from 'node:child_process'
import { workers } from './workers.mjs'
import { Ledger } from './ledger.mjs'
import { sources, providers, states } from '../public/model.js'

const root = fileURLToPath(new URL('..', import.meta.url))
const host = '127.0.0.1'
const types = {html:'text/html; charset=utf-8',css:'text/css',js:'text/javascript',svg:'image/svg+xml'}
const security = {
  'Content-Security-Policy':"default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
  'Cross-Origin-Resource-Policy':'same-origin','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer',
  'Cache-Control':'no-store', 'X-Frame-Options':'DENY'
}
async function loadToken(home) {
  if (process.env.LUMAPIER_TOKEN?.trim()) return process.env.LUMAPIER_TOKEN.trim()
  const file = join(home,'token')
  try {await writeFile(file,randomBytes(32).toString('hex'),{mode:0o600,flag:'wx'})}
  catch (e) {if (e.code !== 'EEXIST') throw e}
  const token = (await readFile(file,'utf8')).trim()
  if (!token) throw new Error('Empty local token')
  return token
}
async function readHistory(file) {
  try {
    const data = JSON.parse(await readFile(file,'utf8'))
    return data.filter(h=>h && Number.isSafeInteger(h.at) && [h.provider,h.source,h.state].every(v=>typeof v==='string') && Object.hasOwn(providers,h.provider) &&
      Object.hasOwn(states,h.state) && Object.hasOwn(sources,h.source)).map(({provider,state,at,source})=>({provider,state,at,source}))
  } catch {return []}
}
const reply = (res, code, data) => {
  res.writeHead(code,{'Content-Type':'application/json; charset=utf-8'})
  res.end(JSON.stringify(data))
}
export async function launch({
  port = Number(process.env.LUMAPIER_PORT || 47631),
  home = dataFolder(), engine, open = openBrowser, createScanner,
  control = randomBytes(32).toString('hex'),
  watch = process.env.LUMAPIER_WATCH !== '0', history = process.env.LUMAPIER_HISTORY !== '0'
} = {}) {
  if (!/^[a-f0-9]{64}$/.test(control)) throw Error('Invalid control key')
  await mkdir(home, {recursive:true,mode:0o700})
  const header = Buffer.from('Bearer '+await loadToken(home))
  const file = join(home,'history.json')
  const ledger = new Ledger(history ? await readHistory(file) : [])
  const streams = new Map(), waiting = new WeakSet()
  let snapshot = '', lastLive = '', closing, scanFailures = 0, saveError = false
  let saving, unsaved, scanning, queued = false, wake
  const scan = watch && (createScanner ?? (await import('./watch.mjs')).createLocalScanner)({onChange: schedule})

  // A slow disk only needs the newest complete history after the write in progress.
  async function flushHistory() {
    const tmp = file+'.'+process.pid+'.tmp'
    while (unsaved) {
      const rows = unsaved
      unsaved = undefined
      try {
        await writeFile(tmp,JSON.stringify(rows),{mode:0o600})
        await rename(tmp,file)
        saveError = false
      } catch {
        if (!saveError) console.warn('无法写入本地活动记录')
        saveError = true
        ledger.dirty = true
      }
    }
    saving = undefined
  }
  function update() {
    if (closing) return
    const {agents,history:rows} = ledger.snapshot()
    const changed = ledger.dirty
    if (changed && history) {
      unsaved = rows
      saving ??= flushHistory()
    }
    ledger.dirty = false
    const live = {agents,watch,watching:!!scan?.watching?.(),scanError:scanFailures>0,historySaved:history&&!saveError,saveError}
    const short = JSON.stringify(live)
    if (!changed && short === lastLive) return
    lastLive = short
    snapshot = JSON.stringify({...live,history:rows})
    for (const [res,compact] of streams) {
      if (res.writableNeedDrain) {
        // A stalled UI may miss several frames. Resync it once with the latest full state.
        if (waiting.has(res)) continue
        waiting.add(res)
        res.once('drain',()=>{
          waiting.delete(res)
          if (streams.has(res)) res.write('data: '+snapshot+'\n\n')
        })
      } else res.write('data: '+(compact && !changed ? short : snapshot)+'\n\n')
    }
  }
  const fleet = workers({control,engine,openBrowser:open,onRows(rows){
    ledger.orchestrate(rows)
    update()
  }})
  // Anchor the timer to the first write. Continuous logging must not defer a scan forever.
  function schedule() {
    if (closing || wake) return
    wake = setTimeout(tick,32)
  }
  function tick() {
    clearTimeout(wake)
    wake = undefined
    if (closing) return
    if (scanning) { queued = true; return scanning }
    if (!scan) return update()
    scanning = Promise.resolve().then(scan).then(rows=>{
      if (!closing) ledger.scan(rows)
      scanFailures = 0
    }).catch(()=>{
      // Keep the last good state through a brief failure, then clear stale detections.
      if (++scanFailures>=3 && !closing) ledger.scan([])
    }).finally(()=>{
      scanning = undefined
      update()
      if (queued) { queued = false; schedule() }
    })
    return scanning
  }
  const server = createServer({requestTimeout:10000,headersTimeout:8000},async (req,res)=>{
    for (const [k,v] of Object.entries(security)) res.setHeader(k,v)
    try {
      const {method,headers:h} = req
      const authority = host+':'+server.address().port
      const path = req.url.split('?')[0]
      const topLevel = path === '/' && method === 'GET' && h['sec-fetch-mode']==='navigate' && h['sec-fetch-dest']==='document'
      if (h.host !== authority || (h.origin && h.origin !== 'http://'+authority) ||
          (!topLevel && h['sec-fetch-site'] && !['none','same-origin'].includes(h['sec-fetch-site']))) return reply(res,403,{error:'origin'})
      if (path==='/api/workers') return await fleet.request(req,res,reply,'http://'+authority)
      if ((path === '/api/events' || path === '/api/stop') && method === 'POST') {
        const token = Buffer.from(h.authorization || '')
        if (token.length !== header.length || !timingSafeEqual(token,header)) return reply(res,401,{error:'token'})
        if (path === '/api/stop') {
          res.once('finish',()=>void stop())
          return reply(res,200,{ok:true})
        }
        if (h['content-type']?.split(';')[0].trim() !== 'application/json') return reply(res,415,{error:'JSON required'})
        let n=0, chunks=[]
        for await (const chunk of req) {
          n += chunk.length
          if (n>4096) return reply(res,413,{error:'payload'})
          chunks.push(chunk)
        }
        let row
        try {row=JSON.parse(Buffer.concat(chunks).toString('utf8'))} catch {}
        if (!ledger.push(row)) return reply(res,400,{error:'event'})
        update()
        return reply(res,200,{ok:true})
      }
      if (method !== 'GET') return reply(res,405,{error:'method'})
      if (path==='/health') return reply(res,200,{service:'lumapier',ok:true})
      if (path==='/api/local') return reply(res,200,{root,windows:process.platform==='win32',port:server.address().port,customHome:!!process.env.LUMAPIER_HOME,customToken:!!process.env.LUMAPIER_TOKEN})
      if (path==='/api/state') {
        res.writeHead(200,{'Content-Type':'application/json; charset=utf-8'});return res.end(snapshot)
      }
      if (path==='/api/stream') {
        if (streams.size >= 20) return reply(res,503,{error:'too many connections'})
        res.writeHead(200,{'Content-Type':'text/event-stream; charset=utf-8','Connection':'keep-alive'})
        res.write('retry: 600\ndata: '+snapshot+'\n\n')
        streams.set(res,req.url==='/api/stream?compact=1')
        res.on('close',()=>streams.delete(res))
        return
      }
      const asset = path==='/' ? 'index.html' : path.slice(1)
      if (!/^[a-z][a-z0-9-]*\.(?:js|html|css|svg)$/.test(asset)) return reply(res,404,{error:'missing'})
      const content = await readFile(join(root,'public',asset))
      res.writeHead(200,{'Content-Type':types[asset.split('.').pop()]})
      res.end(content)
    } catch (e) { if (!res.headersSent) reply(res,e.code==='ENOENT'?404:500,{error:'request'}); else res.destroy() }
  })
  await new Promise((resolve,reject)=>{ server.once('error',reject); server.listen(port,host,resolve) })
  update()
  const workerPoll=setInterval(()=>fleet.tick(),1000)
  const polling=setInterval(tick,4000)
  const ping=setInterval(()=>{
    for (const res of streams.keys()) if (!res.writableNeedDrain) res.write(': ping\n\n')
  },20000)
  async function stop() {
    if (closing) return closing
    clearInterval(polling); clearInterval(workerPoll); clearInterval(ping); clearTimeout(wake)
    scan?.close?.()
    for (const res of streams.keys()) res.end()
    streams.clear()
    closing = Promise.all([
      new Promise(resolve=>{server.close(resolve); server.closeAllConnections()}),
      scanning, saving, fleet.close()
    ])
    await closing
  }
  const url='http://'+host+':'+server.address().port
  await tick()
  return {url,controlUrl:url+'/#workers='+control,stop}
}
function openBrowser(url) {
  const [exe,...args]=process.platform==='win32'?['rundll32.exe','url.dll,FileProtocolHandler',url]:
    [process.platform==='darwin'?'open':'xdg-open',url]
  const child=spawn(exe,args,{detached:true,stdio:'ignore',windowsHide:true})
  return new Promise((resolve,reject)=>{
    child.once('error',()=>reject(Error('Cannot launch system browser')))
    child.once('spawn',()=>{child.unref();resolve()})
  })
}
if (process.argv[1] && pathToFileURL(process.argv[1]).href===import.meta.url) {
  const port = Number(process.env.LUMAPIER_PORT || 47631)
  const open=process.argv.includes('--open')
  try {
    if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Invalid LUMAPIER_PORT')
    const app=await launch({port})
    console.log('LumaPier   '+app.url+'\nCtrl+C to stop')
    if(open) await openBrowser(app.controlUrl).catch(()=>console.log('Private control link: '+app.controlUrl))
    else console.log('Private control link (do not share): '+app.controlUrl)
    for (const sig of ['SIGINT','SIGTERM']) process.once(sig,()=>app.stop())
  } catch (err) {
    if (err.code==='EADDRINUSE' && open) {
      const url='http://'+host+':'+port
      const old=await fetch(url+'/health',{redirect:'error',signal:AbortSignal.timeout(1500)}).then(r=>r.json()).catch(()=>null)
      if (old?.service==='lumapier') {console.log('Monitor only. Use the original window for worker control.');await openBrowser(url);process.exit(0)}
    }
    console.error('LumaPier could not start.',err.message)
    process.exitCode=1
  }
}
