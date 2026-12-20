import { mkdir, readFile, writeFile, copyFile } from 'node:fs/promises'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { join } from 'node:path'

const dir='dist/site'
await mkdir(dir,{recursive:true})
execFileSync(process.execPath,['src/preview.mjs',join(dir,'index.html')])
const template=await readFile(join(dir,'index.html'),'utf8')
const html=template.replace('<html data-preview ','<html data-preview data-companion ')
  .replace('</head>','<link rel="manifest" href="./app.webmanifest"><link rel="apple-touch-icon" href="./icon.png"><script src="./install.js" defer></script></head>')
await writeFile(join(dir,'index.html'),html)
await copyFile('desktop/icon.png',join(dir,'icon.png'))
await copyFile('web/app.webmanifest',join(dir,'app.webmanifest'))
await writeFile(join(dir,'install.js'),"if('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(()=>{});\n")
const sw=await readFile('web/sw.js','utf8')
const hash=createHash('sha256').update(html).update(sw).update(await readFile('web/app.webmanifest')).digest('hex').slice(0,12)
await writeFile(join(dir,'sw.js'),sw.replace('__REV__',hash))
