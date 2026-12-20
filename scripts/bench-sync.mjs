// Measure loopback delivery with isolated synthetic logs. No model or real user data needed.
import { mkdtemp, mkdir, appendFile, writeFile, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { setTimeout as sleep } from 'node:timers/promises'
import assert from 'node:assert/strict'

const root = await mkdtemp(join(tmpdir(), 'lumapier-bench-'))
const home = join(root, 'profile')
const dir = join(home, '.codex', 'sessions', new Date().toISOString().slice(0,10).replaceAll('-', '/'))
Object.assign(process.env, { HOME: home, USERPROFILE: home, CODEX_HOME: join(home,'.codex'),
  CLAUDE_CONFIG_DIR: join(home,'.claude'), LUMAPIER_TOKEN: '' })
const { launch } = await import('../src/server.mjs')
const log = type => JSON.stringify({timestamp:new Date().toISOString(), type:'event_msg', payload:{type}})+'\n'
const file = join(dir, 'active.jsonl')
let app, reader
try {
  await mkdir(dir,{recursive:true})
  await writeFile(file, log('task_started'))
  app = await launch({port:0,home:join(root,'data'),watch:true,history:true})
  const res = await fetch(app.url+'/api/stream',{signal:AbortSignal.timeout(120000)})
  reader = res.body.pipeThrough(new TextDecoderStream()).getReader()
  let buffer = ''
  async function receive(check) {
    while (true) {
      const boundary = buffer.indexOf('\n\n')
      if (boundary < 0) {
        const {value,done} = await reader.read()
        assert.ok(!done, 'unexpected disconnect')
        buffer += value
        continue
      }
      const frame = buffer.slice(0,boundary)
      buffer = buffer.slice(boundary+2)
      const line = frame.split('\n').find(l=>l.startsWith('data:'))
      if (line && check(JSON.parse(line.slice(5)).agents)) return
    }
  }
  await receive(rows=>rows.length===1 && rows[0].state==='thinking')
  const append = [], discover = []
  for (const [i, pause] of [240,1810,3390,960,2850,1370,3610,2100].entries()) {
    await sleep(pause)
    const start = performance.now()
    await appendFile(file,log(i%2?'task_started':'patch_apply_begin'))
    await receive(rows=>rows[0]?.state===(i%2?'thinking':'writing'))
    append.push(Math.round(performance.now()-start))
  }
  for (const [i, pause] of [150,3200,950].entries()) {
    await sleep(pause)
    const start = performance.now()
    await writeFile(join(dir,'fresh-'+i+'.jsonl'),log('task_complete'))
    await receive(rows=>rows.filter(row=>row.state==='done').length===i+1)
    discover.push(Math.round(performance.now()-start))
  }
  function stats(samples) {
    const sorted = [...samples].sort((a,b)=>a-b)
    const m = sorted.length>>1
    return {samples,median:(sorted[m]+sorted[(sorted.length-1)>>1])/2,max:sorted.at(-1)}
  }
  console.log(JSON.stringify({node:process.version,platform:process.platform,unit:'ms',
    append:stats(append),discover:stats(discover)},null,2))
} finally {
  await reader?.cancel().catch(()=>{})
  await app?.stop()
  await rm(root,{recursive:true,force:true})
}
