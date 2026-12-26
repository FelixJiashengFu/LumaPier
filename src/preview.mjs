// Build a portable browser-only edition. Only the public client modules are included.
import { readFile, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
const read = name => readFile(new URL('../public/'+name,import.meta.url),'utf8')
const data = value => Buffer.from(value,'utf8').toString('base64')
const imports={}
for(const name of ['model','list','locale','pixel','furniture','harbor','room','scene','decor','panels','pals','companion','app']){
  const code=(await read(name+'.js')).replaceAll("from './","from 'lp/")
  imports['lp/'+name+'.js']='data:text/javascript;base64,'+data(code)
}
const svg='data:image/svg+xml;base64,'+data(await read('beacon.svg'))
const html=(await read('index.html')).replace('<html ','<html data-preview ')
  .replace(/<link rel="stylesheet" href="\/(fleet|planner)\.css">/g,'')
  .replaceAll('/beacon.svg',svg)
  .replace('<link rel="stylesheet" href="/studio.css">','<style>'+await read('studio.css')+'</style>')
  .replace('<script type="module" src="/app.js"></script>',
    '<script type="importmap">'+JSON.stringify({imports})+'</script><script type="module">import "lp/app.js"</script>')
const dest=resolve(process.argv[2]||'LumaPier-Preview.html')
await writeFile(dest,html,{flag:'wx'})
console.log(dest)
