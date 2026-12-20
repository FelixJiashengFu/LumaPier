import { homedir } from 'node:os'
import { join } from 'node:path'
import { readFile } from 'node:fs/promises'

export function dataFolder(){
  if (process.env.LUMAPIER_HOME) return process.env.LUMAPIER_HOME
  if (process.platform === 'win32') return join(process.env.LOCALAPPDATA || join(homedir(),'AppData','Local'),'LumaPier')
  if (process.platform === 'darwin') return join(homedir(),'Library','Application Support','LumaPier')
  return join(process.env.XDG_STATE_HOME || join(homedir(),'.local','state'),'lumapier')
}

export async function clientToken(signal){
  return process.env.LUMAPIER_TOKEN?.trim() || (await readFile(join(dataFolder(),'token'),{encoding:'utf8',signal})).trim()
}
