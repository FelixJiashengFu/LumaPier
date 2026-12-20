import { brushes } from './pixel.js'
const symbols={
  graph:'M3 3h6v6H3zM15 15h6v6h-6zM3 15h6v6H3zM6 9v6M6 12h10q2 0 2 2v1',
  gear:'M10 3h4l1 3 3 1 2-1 2 4-2 2v2l2 2-3 4-3-1-2 1-1 2H9l-1-3-3 1-3-4 2-3v-2l-2-2 3-4 3 1Z M15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  plug:'M8 3v6m8-6v6M5 9h14v3a7 7 0 0 1-14 0ZM12 19v3M3 9h18',
  play:'M6 3l14 9-14 9Z',
  book:'M12 6c-3-2-6-2-10-2v15c4 0 7 0 10 2 3-2 6-2 10-2V4c-4 0-7 0-10 2v15',
  expand:'M3 9V3h6m6 0h6v6M3 15v6h6m6 0h6v-6',
  reduce:'M9 3v6H3m12-6v6h6M3 15h6v6m6 0v-6h6',
  camera:'M2 8q0-2 2-2h3l2-3h6l2 3h3q2 0 2 2v10q0 2-2 2H4q-2 0-2-2ZM16 13a4 4 0 1 1-8 0 4 4 0 1 1 8 0',
  mini:'M21 9V5H3v14h6m3-7h10v8H12zM6 8l3 3M6 11h3V8',
  mute:'M3 9h4l5-5v16l-5-5H3ZM17 10l5 5m0-5-5 5',
  volume:'M3 9h4l5-5v16l-5-5H3ZM16 8q4 4 0 8m3-11q7 7 0 14',
  close:'M5 5l14 14M5 19 19 5',sun:'M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0M12 1v2m0 18v2M1 12h2m18 0h2M4 4l2 2m12 12 2 2M4 20l2-2M18 6l2-2',
  sunset:'M2 17h20M6 21h12M5 16a7 7 0 0 1 14 0M12 3v2M3 7l2 2M21 7l-2 2',
  moon:'M20 15A9 9 0 0 1 9 3a9 9 0 1 0 11 12ZM17 3v6m-3-3h6',
  copy:'M9 9h12v12H9zM5 15H3V3h12v2'
}
export function icons(root=document){
  for(const el of root.querySelectorAll('b[data-icon]')) {
    const k=el.dataset.icon
    el.innerHTML='<svg aria-hidden="true" viewBox="0 0 24 24" fill="'+(k==='play'?'currentColor':'none')+'" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="'+symbols[k]+'"/></svg>'
  }
}
export function icon(id,symbol,title){
  const button=document.getElementById(id)
  button.querySelector('b').dataset.icon=symbol
  if(title){button.title=title;button.setAttribute('aria-label',title)}
  icons(button)
}
export function wordmark(canvas){
  const letters=[
   ['11000','11000','11000','11000','11000','11000','11111'],
   ['00000','00000','11011','11011','11011','11011','01111'],
   ['00000000','00000000','11111110','11011011','11011011','11011011','11011011'],
   ['00000','00000','01110','00011','11111','11011','11111'],
   ['111110','110011','110011','111110','110000','110000','110000'],
   ['11','00','11','11','11','11','11'],
   ['00000','00000','01110','11011','11111','11000','01111'],
   ['00000','00000','11011','11100','11000','11000','11000']
  ]
  canvas.width=letters.reduce((n,a)=>n+a[0].length+1,-1);canvas.height=8
  const {r}=brushes(canvas.getContext('2d'))
  let x=0
  letters.forEach((a,i)=>{
    a.forEach((row,j)=>[...row].forEach((v,k)=>{
      if(v==='1'){r(x+k,j+1,1,1,i<4?'#767eac':'#ae6641');r(x+k,j,1,1,i<4?'#fff7e4':'#ffd079')}
    }))
    x+=a[0].length+1
  })
}
export function sky(canvas){
  const w=canvas.width=Math.ceil(innerWidth/3),h=canvas.height=Math.ceil(innerHeight/3)
  const {c,r,star,rand,oval}=brushes(canvas.getContext('2d'))
  const g=c.createLinearGradient(0,0,0,h)
  g.addColorStop(0,'#15192e');g.addColorStop(.63,'#262c4a');g.addColorStop(1,'#484064')
  c.fillStyle=g;c.fillRect(0,0,w,h)
  for(let i=0;i<w*.67;i++){
    const a=rand(w),b=rand(h)
    if(rand(12))r(a,b,1,1,'#b7c1ff'+(rand(50)+16).toString(16))
    else star(a,b,rand(2)?'#dec8ad80':'#9a9ad984',1)
  }
  for(const [f,col] of [[.74,'#353455'],[.81,'#282b4a'],[.9,'#1e233e']]){
    for(let x=0;x<w;x+=2){
      const y=Math.floor(h*f+Math.sin(x*.041+f*13)*11+Math.sin(x*.085)*3+rand(3))
      r(x,y,2,h-y,col)
      if(f===.9&&rand(4)===1){
        const a=4+rand(14)
        for(let i=0;i<a;i++)r(x-Math.floor(i/4),y-a+i,1+Math.floor(i/4)*2,1,col)
      }
    }
  }
}
let audio
export async function seaSound(){
  if(audio?.state==='running'){await audio.suspend();return false}
  if(audio){await audio.resume();return true}
  audio=new AudioContext()
  const buf=audio.createBuffer(2,8*audio.sampleRate,audio.sampleRate)
  for(let j=0;j<2;j++){
    const ch=buf.getChannelData(j)
    for(let i=0;i<ch.length;i++)ch[i]=Math.random()*2-1
  }
  const source=audio.createBufferSource(),filter=audio.createBiquadFilter(),level=audio.createGain()
  source.buffer=buf;source.loop=true;filter.type='lowpass';filter.frequency.value=660
  level.gain.value=.054
  const osc=audio.createOscillator(),wave=audio.createGain()
  osc.frequency.value=.128;wave.gain.value=.032
  osc.connect(wave).connect(level.gain);osc.start()
  source.connect(filter).connect(level).connect(audio.destination)
  source.start();await audio.resume()
  return true
}
