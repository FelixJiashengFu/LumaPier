import { clientToken } from './local.mjs'
const port = Number(process.env.LUMAPIER_PORT || 47631)
try {
  const url = 'http://127.0.0.1:'+port
  const options = {redirect:'error',signal:AbortSignal.timeout(2500)}
  const health = await fetch(url+'/health',options).then(r=>r.json())
  if (health.service !== 'lumapier') throw new Error()
  const response = await fetch(url+'/api/stop',{...options,method:'POST',
    headers:{Authorization:'Bearer '+await clientToken(options.signal)}})
  if (!response.ok) throw new Error()
  console.log('LumaPier stopped.')
} catch {
  console.error('Could not stop LumaPier. Check whether it is running, or use Ctrl+C in its console.')
  process.exitCode=1
}
