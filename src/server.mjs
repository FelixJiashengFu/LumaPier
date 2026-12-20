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
  home = dataFolder(), engine, open = openBrowser,
  control = randomBytes(32).toString('hex'),
  watch = process.env.LUMAPIER_WATCH !== '0', history = process.env.LUMAPIER_HISTORY !== '0'
} = {}) {
  if (!/^[a-f0-9]{64}$/.test(control)) throw Error('Invalid control key')
  const scan = watch && (await import('./watch.mjs')).scanLocal
  await mkdir(home, {recursive:true,mode:0o700})
  const header = Buffer.from('Bearer '+await loadToken(home))
  const file = join(home,'history.json')
  const ledger = new Ledger(history ? await readHistory(file) : [])
  const streams = new Set()
  let snapshot = '', pending = Promise.resolve(), scanning = false, scanError = false, stopped = false, saveError = false
  function update() {
    const data = ledger.snapshot()
    if (ledger.dirty && history) {
      const json = JSON.stringify(data.history)
      pending = pending.then(async () => {
        const tmp = file+'.'+process.pid+'.tmp'
        await writeFile(tmp,json,{mode:0o600})
        await rename(tmp,file)
        saveError=false
      }).catch(()=>{
        if (!saveError) console.warn('无法写入本地活动记录')
        saveError=true
        ledger.dirty=true
      })
    }
    ledger.dirty = false
    const next = JSON.stringify({...data,watch,scanError,historySaved:history&&!saveError,saveError})
    if (next === snapshot) return
    snapshot = next
    for (const res of streams) {
      if (res.writableLength > 512*1024) res.destroy()
      else res.write('data: '+next+'\n\n')
    }
  }
  const fleet = workers({control,engine,openBrowser:open,onRows(rows){
    ledger.orchestrate(rows)
    update()
  }})
  async function tick() {
    if (scanning || stopped) return
    scanning = true
    fleet.tick()
    try {
      if (scan) {ledger.scan(await scan());scanError = false}
    } catch {scanError = true;ledger.scan([])}
    finally {scanning = false; if (!stopped) update()}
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
        res.write('retry: 2500\ndata: '+snapshot+'\n\n')
        streams.add(res)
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
  update()
  await new Promise((resolve,reject)=>{ server.once('error',reject); server.listen(port,host,resolve) })
  await tick()
  const polling=setInterval(tick,4000)
  const ping=setInterval(()=>{for(const res of streams) res.write(': ping\n\n')},20000)
  async function stop() {
    if (stopped) return pending
    stopped=true
    clearInterval(polling); clearInterval(ping)
    for (const res of streams) res.end()
    await new Promise(resolve=>{server.close(resolve); server.closeAllConnections()})
    await Promise.all([pending,fleet.close()])
  }
  const url='http://'+host+':'+server.address().port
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
