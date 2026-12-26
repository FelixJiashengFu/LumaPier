import { icons, icon, wordmark, sky, seaSound } from './decor.js'
import { Studio } from './scene.js'
import { drawPortrait } from './pals.js'
import { keyOf, tones, working } from './model.js'
import { t, defaultName, isDefault, providers, states, sources, themes } from './locale.js'
import { setupPanels } from './panels.js'
import { liveList } from './list.js'
import { companion } from './companion.js'

const $=id=>document.getElementById(id)
const params=new URLSearchParams(location.search)
const preview=document.documentElement.hasAttribute('data-preview')
const viewer=document.documentElement.hasAttribute('data-companion')
const host=window.__LumaPierWebview || window.chrome?.webview
const desktop=!preview && host && window.__LumaPierDesktop
const webview=desktop && host
if(desktop)document.body.classList.add('desktop')
else if(params.has('mini'))document.body.classList.add('compact')
// Fragments are never sent with HTTP requests. Remove the launch capability
// before copying the URL, opening a mini window or changing language.
let control='', fleet, crew=new Map()
if(!preview){
  const key=location.hash.match(/^#workers=([a-f0-9]{64})$/)?.[1]
  if(key){
    control=key
    history.replaceState(null,'',location.pathname+location.search)
  }
  if(!desktop && !params.has('mini')){
    try {
      if(key)sessionStorage.setItem('lp.workers',key)
      else control=sessionStorage.getItem('lp.workers')||''
    } catch {}
  }
}
const stored=(key,backup)=>{
  try {return JSON.parse(localStorage.getItem('lp.'+key))??backup}catch{return backup}
}
const save=(key,value)=>{try{localStorage.setItem('lp.'+key,JSON.stringify(value))}catch{toast(t('无法保存，请检查浏览器的本地存储设置',"Storage unavailable. Please check your privacy settings."))}}
let toastTimer
function toast(text){
  clearTimeout(toastTimer)
  $('toast').textContent=text;$('toast').hidden=false
  toastTimer=setTimeout(()=>$('toast').hidden=true,2600)
}
const prefs={name:'灯岬工坊',theme:'sunset',labels:true,still:matchMedia('(prefers-reduced-motion: reduce)').matches,pals:{},...stored('settings',{})}
let demo=preview||params.has('demo'),online=false,snapshot={agents:[],history:[]},rows=[],prior=[],focused='',lastStage
let tags=new Map(),miniWindow,miniCtx,receivedAt
if(isDefault(prefs.name))prefs.name=defaultName()
const profiles=Object.keys(providers)
const demoInfo=[
 ['codex','writing','编写本地缓存模块'],['claude','thinking','检查组件之间的数据流'],
 ['antigravity','working','运行预览任务'],['deepseek','testing','检查图表交互'],['gemini','reading','查阅接入文档']
].map(([provider,state,detail],i)=>({provider,id:'show'+i,name:providers[provider],state,detail,at:Date.now()-i*7000,source:'demo'}))
let demoLog=demoInfo.map(({provider,state,at,source})=>({provider,state,at,source}))
let demoFrame=0
function advance(manual=false){
  if(!demo || (!manual&&prefs.still) || document.hidden || $('dialog').open)return
  const seq=[[1,'done','检查结束'],[4,'working','整理测试样例'],[3,'waiting','等待选择导出格式'],[0,'reading','查阅缓存接口'],[2,'error','示例检查未通过'],[1,'thinking','检查组件之间的数据流'],[4,'reading','查阅接入文档'],[3,'testing','检查图表交互'],[0,'writing','编写本地缓存模块'],[2,'working','运行预览任务']]
  const [index,state,detail]=seq[demoFrame++%seq.length]
  const row=demoInfo[index]
  Object.assign(row,{state,detail,at:Date.now()})
  demoLog=[{...row},...demoLog.slice(0,49)]
  refresh()
}
setInterval(advance,8500)
const studio=new Studio($('room'),(key,x,y)=>{
  const tag=tags.get(key)?.node
  if(!tag||tag.dataset.loc===x+','+y)return
  tag.dataset.loc=x+','+y
  tag.style.left=(x/512*100)+'%'
  tag.style.top=(y/288*100)+'%'
},currentMode())
function currentMode(){
  const h=new Date().getHours()
  return prefs.theme!=='auto'?prefs.theme:h<6||h>=20?'night':h<16?'noon':'sunset'
}
function clock(){
  const mode=currentMode()
  const time=new Date().toTimeString().slice(0,5)
  if($('clock').querySelector('time').textContent!==time)$('clock').querySelector('time').textContent=time
  if(mode!==studio.mode||$('clock').dataset.value!==prefs.theme){
    studio.theme(mode)
    icon('clock',{night:'moon',sunset:'sunset',noon:'sun'}[mode],themes[prefs.theme]+t(' · 点击切换光照'," · Switch lighting"))
    $('clock').dataset.value=prefs.theme
    return true
  }
  return false
}
function updateClock(){
  if(clock())drawScene()
}
function portrait(kind){
  const cv=document.createElement('canvas')
  cv.className='portrait';cv.width=cv.height=34
  drawPortrait(cv.getContext('2d'),kind,17,17,250)
  return cv
}
function stateNode(state){
  const el=document.createElement('span');el.className='state';el.dataset.state=state;el.style.color=tones[state]
  el.innerHTML='<i class="dot"></i>';el.append(states[state])
  return el
}
function raise(key){
  for(const [k,{node}] of tags)node.classList.toggle('raised',k===key)
}
function openProfile(key){
  if(document.body.classList.contains('compact'))return
  const row=rows.find(r=>keyOf(r)===key)
  if(!row)return
  if(!tags.has(key)){focused=key;refresh()}
  panels.profile(row)
  if(row.source==='worker' && control){
    const jump=document.createElement('button')
    jump.className='soft'
    jump.textContent=t('在调度台查看任务 →','Show task in Workers →')
    jump.onclick=()=>{$('dialog').close();openFleet(crew.get(key)?.runId,crew.get(key)?.id)}
    $('detail').after(jump)
  }
}
const syncMembers=liveList($('members'),keyOf,row=>{
  const key=keyOf(row)
  const member=document.createElement('button')
  member.dataset.key=key;member.className='member'
  member.innerHTML='<span class="info"><span class="title"></span></span>'
  member.onclick=()=>openProfile(key)
  member.onmouseenter=member.onfocus=()=>raise(key)
  member.onmouseleave=member.onblur=()=>raise('')
  return member
},(member,row,old)=>{
  if(row.kind!==old?.kind){
    member.querySelector('.portrait')?.remove()
    member.prepend(portrait(row.kind))
  }
  if(row.name!==old?.name||row.source!==old?.source){
    member.querySelector('.title').textContent=row.name
    member.title=row.name+' · '+sources[row.source]
  }
  if(row.state!==old?.state){
    member.querySelector('.state')?.remove()
    member.querySelector('.info').append(stateNode(row.state))
  }
})
const syncTags=liveList($('labels'),keyOf,row=>{
  const key=keyOf(row)
  const tag=document.createElement('button')
  tag.dataset.key=key;tag.className='tag'
  tag.innerHTML='<span><i class="dot"></i><label></label></span>'
  tag.onclick=()=>openProfile(key)
  return tag
},(tag,row,old)=>{
  if(row.name===old?.name&&row.state===old?.state)return
  tag.querySelector('label').textContent=row.name
  tag.querySelector('.dot').style.color=tones[row.state]
  tag.title=row.name+' · '+states[row.state]
  tag.setAttribute('aria-label',tag.title)
})
function renderBlank(){
  const blank=document.createElement('div');blank.className='blank'
  blank.append(portrait(0),online?t('还没有活跃会话',"No active sessions"):t('等待本地服务连接',"Connecting to the local service"))
  if(online){
    const play=document.createElement('button');play.textContent=t('看看演示',"Try the demo");play.onclick=()=>switchMode(true)
    blank.append(play)
  }
  $('members').replaceChildren(blank)
}
function refresh(force=false){
  const actual=demo?demoInfo:online?snapshot.agents:[]
  const byKey=new Map(actual.map(row=>[keyOf(row),row]))
  prior=[...new Set([...prior.filter(k=>byKey.has(k)),...byKey.keys()])]
  const ordered=prior.map(k=>byKey.get(k))
  const used=new Set(), groups=new Map()
  for(const row of ordered){
    if(!groups.has(row.provider))groups.set(row.provider,[])
    groups.get(row.provider).push(row)
  }
  rows=ordered.map(row=>{
    const original=row,task=crew.get(keyOf(row))
    if(task)row={...row,name:task.id,detail:task.engine+' · '+task.id+' · '+task.now}
    const pref=prefs.pals[row.provider]||{}
    let kind=pref.kind??profiles.indexOf(row.provider)%8
    for(let i=0;i<8&&used.has(kind);i++)kind=(kind+1)%8
    used.add(kind)
    const others=groups.get(row.provider)
    let name=pref.name||(row.provider==='other' && row.name==='自定义助手'?providers.other:row.name)
    if(others.length>1&&(pref.name||others.some(r=>r!==original&&(crew.get(keyOf(r))?.id??r.name)===row.name)))name+=' · '+(others.indexOf(original)+1)
    return {...row,name,kind}
  })
  const rank=r=>keyOf(r)===focused?-1:['waiting','error'].includes(r.state)?0:working(r.state)?1:2
  const stage=rows.slice().sort((a,b)=>rank(a)-rank(b)||b.at-a.at).slice(0,8)
  const onStage=rows.filter(r=>stage.includes(r))
  const first=$('members').firstElementChild
  if(rows.length&&first?.classList.contains('blank'))first.remove()
  const members=syncMembers(rows,force)
  const signature=JSON.stringify([demo,online,onStage.map(r=>[keyOf(r),r.name,r.kind,r.state])])
  const stageChanged=force||signature!==lastStage
  if(stageChanged){
    if(!rows.length)renderBlank()
    const active=document.activeElement
    const key=active?.classList.contains('tag')&&active.dataset.key
    tags=syncTags(onStage,force)
    if(key&&!tags.has(key))members.get(key)?.node.focus({preventScroll:true})
    studio.assign(onStage)
    lastStage=signature
  }
  if(clock()||stageChanged)drawScene()
  if(force)syncAnimation()
  panels.sync()
  const disconnected=viewer?t('配对电脑的服务已断开，正在重连…','Reconnecting to the paired computer…'):t('本机服务断开，正在重新连接…','Local service disconnected. Reconnecting…')
  const msg=demo?'':!online?disconnected:snapshot.scanError?t('自动识别暂时不可用，正在重试',"Session detection unavailable. Retrying…"):snapshot.saveError?t('工作日志写入失败，正在重试',"Unable to save activity. Retrying…"):''
  $('notice').textContent=msg;$('notice').hidden=!msg
  $('live').className=online?'ok':'offline'
  $('live').title=online?t('已连接本机服务',"Connected to local service"):t('连接中',"Connecting")
  $('modeBadge').textContent=demo?t('演示','Demo'):online?t('实时','Live'):t('离线','Offline')
  $('modeBadge').dataset.mode=demo?'demo':online?'live':'offline'
  $('demo').setAttribute('aria-pressed',demo);$('live').setAttribute('aria-pressed',!demo)
  $('demo').title=demo?t('点击查看下一个模拟任务','Show the next sample event'):t('预览模拟任务','Preview sample tasks')
  if(preview)$('live').title=viewer?(online?t('已与电脑配对','Paired with computer'):t('与电脑配对','Pair with your computer')):t('了解实时模式','About Live mode')
  $('studioName').textContent=prefs.name
  $('labels').hidden=!prefs.labels
  document.title=(demo?t('演示 · ',"Demo · "):'')+prefs.name+' | LumaPier'
  if(miniWindow)miniWindow.document.title=document.title
}
function switchMode(on){
  if(on===demo)return
  if(on&&!viewer)peer?.disconnect()
  demo=on;focused='';prior=[]
  if(on)params.set('demo','1');else params.delete('demo')
  params.delete('lang')
  if(location.protocol!=='file:')history.replaceState(null,'',location.pathname+(params.size?'?'+params:''))
  refresh(true)
  toast(on?t('演示模式 · 仅使用模拟任务',"Demo mode · Sample tasks only"):t('已切回本机实时状态',"Showing live activity"))
}
const panels=setupPanels({
  prefs,portrait,stateNode,themes,save,stored,desktop,
  update(){save('settings',prefs);refresh(true)},
  info:()=>({demo,online,receivedAt,history:demo?demoLog:snapshot.history,rows,watch:snapshot.watch,
    watching:snapshot.watching,saved:snapshot.historySaved,saveError:snapshot.saveError,scanError:snapshot.scanError}),
  toast
})
const peer=preview&&!viewer?null:companion({
  viewer,toast,isLive:()=>!demo&&online,
  receive(list,paused=false){
    const first=!online
    online=Array.isArray(list)
    const history=(online||paused)?[...snapshot.history]:[]
    const agents=(list||[]).map(a=>{
      const last=snapshot.agents.find(b=>keyOf(a)===keyOf(b))
      if(last?.state===a.state)return last
      history.unshift(a)
      return a
    })
    snapshot={agents:paused?snapshot.agents:agents,history:history.slice(0,100)}
    if(!paused&&(!online||first))switchMode(!online)
    refresh()
  }
})
$('connect').onclick=viewer?()=>peer.open():panels.connect
async function openFleet(runId,taskId){
  if(preview)return
  try{
    if(!fleet){
      const {createFleet}=await import('./fleet.js')
      fleet??=createFleet({control,portrait,kindOf:key=>rows.find(r=>keyOf(r)===key)?.kind,showLive:()=>switchMode(false),sync(board){
        crew.clear()
        let running=0
        for(const run of board.runs)for(const task of run.tasks){
          crew.set(task.stageKey,{...task,runId:run.id})
          if(task.phase==='working')running++
        }
        $('workers').classList.toggle('busy',running>0)
        refresh()
      }})
    }
    fleet.open({runId,taskId,demo})
  }catch(error){toast(error.message)}
}
$('workers').hidden=preview
$('workers').onclick=()=>openFleet()
$('config').onclick=panels.settings
$('journal').onclick=panels.journal
$('live').onclick=()=>viewer&&!online?peer.open():preview&&!viewer?panels.connect():switchMode(false)
$('demo').onclick=()=>demo?advance(true):switchMode(true)
$('clock').onclick=()=>{
  const all=Object.keys(themes)
  prefs.theme=all[(all.indexOf(prefs.theme)+1)%all.length]
  updateClock();save('settings',prefs);toast(themes[prefs.theme])
}
$('sound').onclick=async ()=>{
  try {
    const playing=await seaSound()
    icon('sound',playing?'volume':'mute',playing?t('关闭海浪声',"Mute waves"):t('打开海浪声',"Play waves"))
    $('sound').setAttribute('aria-pressed',playing)
  }catch{toast(t('当前浏览器无法播放声音',"Audio playback unavailable"))}
}
$('photo').onclick=()=>{
  if(webview){webview.postMessage('savePhoto');return}
  const canvas=document.createElement('canvas');canvas.width=1536;canvas.height=864
  const c=canvas.getContext('2d');c.imageSmoothingEnabled=false;c.drawImage($('room'),0,0,1536,864)
  const a=document.createElement('a')
  a.href=canvas.toDataURL('image/png');a.download='LumaPier-'+Date.now()+'.png';a.click()
  toast(t('已保存无标签场景',"Saved the studio image without tags"))
}
function fullDisplay(active){
  document.body.classList.toggle('wide',active)
  icon('expand',active?'reduce':'expand',active?t('退出全屏','Exit full screen'):t('全屏','Full screen'))
}
$('expand').onclick=async ()=>{
  if(webview)return webview.postMessage('toggleFull')
  try{
    if(document.fullscreenElement)await document.exitFullscreen()
    else if(document.body.classList.contains('wide'))fullDisplay(false)
    else if(document.documentElement.requestFullscreen)await document.documentElement.requestFullscreen()
    else fullDisplay(!document.body.classList.contains('wide'))
  } catch {fullDisplay(!document.body.classList.contains('wide'))}
}
document.addEventListener('fullscreenchange',()=>fullDisplay(!!document.fullscreenElement))
if(!webview)window.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&!document.querySelector('dialog[open]')&&!document.fullscreenElement)fullDisplay(false)
})
$('mini').onclick=async ()=>{
  if(webview)return webview.postMessage('toggleMini')
  if(miniWindow){miniWindow.close();return}
  if(!window.documentPictureInPicture){
    const u=new URL(location.href);u.searchParams.set('mini','1')
    if(!window.open(u.href,'lumapier-mini','popup,width=640,height=360'))toast(t('请允许此页面打开小窗',"Allow pop-ups for this site to open a mini window"))
    return
  }
  try{
    const win=await window.documentPictureInPicture.requestWindow({width:640,height:360})
    miniWindow=win
    const doc=win.document
    doc.title=document.title
    doc.body.style='display:grid;place-items:center;background:#101526;margin:0;height:100vh;overflow:hidden'
    const cv=doc.createElement('canvas');cv.width=1024;cv.height=576;cv.style='image-rendering:pixelated;width:min(100vw,177.77vh)'
    doc.body.append(cv);miniCtx=cv.getContext('2d');miniCtx.imageSmoothingEnabled=false
    win.addEventListener('pagehide',()=>{miniWindow=miniCtx=null;syncAnimation()},{once:true})
    syncAnimation()
    paintMini()
  }catch{toast(t('浏览器未能开启桌面小窗',"Unable to open a mini window"))}
}
if(webview){
  const mode=(which,on)=>{
    const mini=which==='mini'
    document.body.classList.toggle(mini?'compact':'wide',on)
    if(mini){
      $('labels').inert=on
      icon('mini',on?'expand':'mini',on?t('恢复主窗口 (Esc)',"Restore window (Esc)"):t('桌面小窗',"Mini window"))
    }else{
      icon('expand',on?'reduce':'expand',on?t('退出全屏 (Esc)',"Exit full screen (Esc)"):t('全屏',"Full screen"))
    }
  }
  webview.addEventListener('message',({data})=>{
    if(['mini:on','mode:live','mode:demo','open:settings','open:journal','open:connect'].includes(data))fleet?.close()
    switch(data){
      case 'photo:saved': toast(t('已保存无标签场景',"Saved the studio image without tags"));break
      case 'mini:on': mode('full',false);mode('mini',true);break
      case 'mini:off': mode('mini',false);break
      case 'full:on': mode('mini',false);mode('full',true);break
      case 'full:off': mode('full',false);break
      case 'mode:live':
      case 'mode:demo':
        $('dialog').close()
        switchMode(data==='mode:demo')
        break
      case 'open:workers': $('dialog').close();openFleet();break
      case 'open:settings': panels.settings();break
      case 'open:journal': panels.journal();break
      case 'open:connect': panels.connect();break
    }
  })
  window.addEventListener('keydown',e=>{
    if(e.key!=='Escape'||e.repeat||e.isComposing||e.defaultPrevented||document.querySelector('dialog[open]'))return
    if(document.body.classList.contains('compact'))webview.postMessage('toggleMini')
    else if(document.body.classList.contains('wide'))webview.postMessage('toggleFull')
  })
}
function paintMini(){
  if(!miniCtx)return
  const c=miniCtx
  c.drawImage($('room'),0,0,1024,576)
  c.font='bold 15px "Segoe UI",sans-serif';c.textAlign='center'
  for(const m of studio.crew) {
    const text=m.row.name+' · '+states[m.row.state]
    const w=Math.min(c.measureText(text).width+20,172),x=Math.min(1020-w/2,Math.max(w/2+4,Math.round(m.x*2))),y=Math.round(m.y*2)-98
    c.fillStyle='#17172cec';c.fillRect(x-w/2,y-7,w,25)
    c.fillStyle=tones[m.row.state];c.fillText(text,x,y+11,w-10)
  }
  if(demo||!online){
    c.textAlign='left';c.fillStyle='#17172cec';c.fillRect(12,12,77,26);c.fillStyle='#ffda90';c.fillText(demo?t('演示',"Demo"):t('离线',"Offline"),24,31)
  }
}
icons();wordmark($('logo'));sky($('skyline'))
window.addEventListener('resize',()=>sky($('skyline')))
if(!preview){
  // Every connection starts with a full snapshot. Subsequent heartbeats can
  // omit an unchanged journal. Older shared services always send both arrays.
  let stream,retry,delay=400
  function connect(){
    clearTimeout(retry)
    stream?.close()
    const source=stream=new EventSource('/api/stream?compact=1')
    source.onmessage=event=>{
      if(source!==stream)return
      const next=JSON.parse(event.data)
      snapshot={...next,history:next.history??snapshot.history}
      online=true
      receivedAt=Date.now()
      delay=400
      peer.send(snapshot.agents)
      fleet?.changed(snapshot.agents)
      refresh()
    }
    source.onerror=()=>{
      if(source!==stream)return
      source.close()
      stream=null
      if(online){online=false;peer.pause();refresh()}
      // EventSource permanently closes on some HTTP failures (e.g. 503).
      retry=setTimeout(connect,delay)
      delay=Math.min(8000,delay*2)
    }
  }
  document.addEventListener('visibilitychange',()=>{if(!document.hidden&&!stream)connect()})
  window.addEventListener('pagehide',()=>{clearTimeout(retry);stream?.close();stream=null})
  window.addEventListener('pageshow',e=>{if(e.persisted)connect()})
  connect()
}
// Reduced motion freezes the scene. State, lighting and settings changes
// still paint synchronously, including the very first frame.
let last=0,animationTimer
function drawScene(){
  last=performance.now()
  studio.paint(last,prefs.still)
  paintMini()
}
function paint(){
  if(!prefs.still&&(!document.hidden||miniWindow)&&performance.now()-last>=58)drawScene()
}
function syncAnimation(){
  if(prefs.still||document.hidden&&!miniWindow){
    clearInterval(animationTimer)
    animationTimer=undefined
  }else{
    animationTimer??=setInterval(()=>(miniWindow||window).requestAnimationFrame(paint),60)
  }
}
document.addEventListener('visibilitychange',syncAnimation)
setInterval(updateClock,1000)
refresh()
syncAnimation()
