import { keyOf } from './model.js'
import { providers, states, t } from './locale.js'

// A manual one-viewer handshake. No discovery service and no network access until
// the user explicitly starts pairing. The desktop never accepts remote commands.
const $=id=>document.getElementById(id)
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms))
const kind='lp1.'
// Older lp1 hosts ignore extra reply fields and older viewers only accept arrays.
const encode=desc=>kind+btoa(JSON.stringify({type:desc.type,sdp:desc.sdp,pause:desc.type==='answer'}))
function decode(value,type){
  const s=value.trim().replace(/\s/g,'')
  if(!s.startsWith(kind)||s.length>24000)throw Error()
  const data=JSON.parse(atob(s.slice(kind.length)))
  if(data.type!==type||typeof data.sdp!=='string'||!/^m=application /m.test(data.sdp)||
    /^m=(?!application )/m.test(data.sdp)||/^a=candidate:.* typ (?:relay|srflx|prflx)/m.test(data.sdp))throw Error()
  return {type,sdp:data.sdp,pause:data.pause===true}
}
export function readFrame(raw){
  if(typeof raw!=='string'||raw.length>6400)throw Error()
  const items=JSON.parse(raw)
  if(!Array.isArray(items)||items.length>40)throw Error()
  const ids=new Set()
  return items.map(item=>{
    if(!Array.isArray(item)||item.length!==3)throw Error()
    const [id,provider,state]=item
    if(!Number.isSafeInteger(id)||id<1||ids.has(id)||typeof provider!=='string'||!Object.hasOwn(providers,provider)||
       typeof state!=='string'||!Object.hasOwn(states,state))throw Error()
    ids.add(id)
    return {id:String(id),provider,state,name:providers[provider],source:'peer',at:Date.now()}
  })
}
export function companion({viewer,receive,toast,isLive}){
  let pc,channel,timeout,ids=new Map(),seq=0,output='',pending=false,lastFrame=''
  let latest=[],pauseTimer,pausedUntil=0,canPause=false,queued=false
  const badge=document.createElement('button')
  badge.className='paired';badge.hidden=true
  document.body.append(badge)
  const connected=()=>channel?.readyState==='open'
  const status=msg=>{if($('pairStatus'))$('pairStatus').textContent=msg}
  function label(paused){
    const text=paused?t('正在重连 · 断开','Reconnecting · Disconnect'):
      viewer?t('已配对 · 断开','Paired · Disconnect'):t('共享中 · 停止','Sharing · Stop')
    if(badge.textContent!==text)badge.textContent=text
  }
  function disconnect(){
    const last=pc,was=connected()||!badge.hidden
    pc=channel=null;output='';pending=false;badge.hidden=true
    clearTimeout(timeout);ids.clear();seq=0
    clearTimeout(pauseTimer);pausedUntil=0;canPause=queued=false;lastFrame=''
    last?.close()
    if(was&&viewer)receive(null)
    if(was)toast(t('设备连接已断开','Device disconnected'))
  }
  function frame(){
    if(pausedUntil)return canPause?'null':'[]'
    const keep=new Set(latest.map(([key])=>key))
    for(const key of ids.keys())if(!keep.has(key))ids.delete(key)
    // Stable order avoids resending identical states on timestamp-only updates.
    return JSON.stringify(latest.map(([key,provider,state])=>{
      if(!ids.has(key))ids.set(key,++seq)
      return [ids.get(key),provider,state]
    }).sort((a,b)=>a[0]-b[0]))
  }
  function flush(){
    // Frames are complete snapshots. During backpressure keep only the newest
    // one, then flush it even if no further events arrive from the source.
    if(viewer||!connected())return
    queued=channel.bufferedAmount>0
    if(queued)return
    const next=frame()
    if(next===lastFrame)return
    try{channel.send(next);lastFrame=next}catch{disconnect()}
  }
  function link(dataChannel,owner){
    if(pc!==owner||channel||dataChannel.label!=='lumapier'){dataChannel.close();return}
    channel=dataChannel
    dataChannel.onopen=()=>{
      if(pc!==owner)return
      clearTimeout(timeout);output='';pending=false
      label(false)
      badge.hidden=false
      if($('pairStatus'))$('dialog').close()
      flush()
    }
    dataChannel.bufferedAmountLowThreshold=0
    dataChannel.onbufferedamountlow=()=>{if(pc===owner&&queued)flush()}
    dataChannel.onclose=()=>{if(pc===owner)disconnect()}
    dataChannel.onmessage=e=>{
      if(pc!==owner)return
      if(!viewer){disconnect();return}
      try{
        const paused=e.data==='null'
        label(paused)
        if(paused)receive(null,true)
        else receive(readFrame(e.data))
      }catch{disconnect()}
    }
  }
  async function begin(){
    const local=new RTCPeerConnection({iceServers:[]})
    pc=local
    timeout=setTimeout(()=>{
      if(pc!==local||connected())return
      disconnect();if($('pairStatus'))open(t('配对超时，请重试。','Pairing expired. Try again.'))
    },150000)
    local.onconnectionstatechange=()=>{
      if(pc===local&&['failed','disconnected','closed'].includes(local.connectionState)){
        disconnect();if($('pairStatus'))open(t('连接失败，请检查两端的局域网访问权限。','Connection lost. Check local network access.'))
      }
    }
    if(viewer){
      local.ondatachannel=e=>link(e.channel,local)
      await local.setRemoteDescription(decode($('pairInput').value,'offer'))
      await local.setLocalDescription(await local.createAnswer())
    }else{
      link(local.createDataChannel('lumapier'),local)
      await local.setLocalDescription(await local.createOffer())
    }
    for(let i=0;i<55&&local.iceGatheringState!=='complete'&&pc===local;i++)await wait(100)
    if(pc!==local)return
    if(!local.localDescription?.sdp.includes('a=candidate:'))throw Error()
    output=encode(local.localDescription)
  }
  function open(error=''){
    const dialog=$('dialog'),sheet=$('sheet')
    sheet.innerHTML='<div class="heading"><h2></h2><button id="close" class="soft">×</button></div><p class="hint" id="pairInfo"></p><p id="pairStatus" role="status"></p><div id="pairBody"></div><div class="pair" id="pairActions"></div>'
    sheet.querySelector('h2').textContent=t('连接另一台设备','Pair a device')
    $('close').setAttribute('aria-label',t('关闭','Close'))
    $('close').onclick=()=>dialog.close()
    if(!dialog.open)dialog.showModal()
    if(!viewer&&!isLive()&&!connected()){
      status(t('请先切换到实时模式并连接本机服务。','Switch to Live mode and connect the local service first.'))
      return
    }
    $('pairInfo').textContent=t('仅与自己在同一网络上的设备配对。配对码包含网络信息，请私下交换。电脑只共享客户端类别、状态和临时编号。','Pair your own devices on the same network. Exchange codes privately as they contain network details. Only tool types, states and temporary numbers are shared.')
    if(typeof RTCPeerConnection==='undefined'){status(t('此浏览器不支持 WebRTC。','This browser does not support WebRTC.'));return}
    const add=(id,text,fn,gold=false)=>{
      const b=document.createElement('button');b.className=gold?'gold':'soft';b.id=id;b.textContent=text;b.onclick=fn
      $('pairActions').append(b)
    }
    if(pc)add('pairReset',connected()?t('断开','Disconnect'):t('取消','Cancel'),()=>{disconnect();dialog.close()})
    if(connected()){status(t('设备已连接。关闭窗口将结束分享。','Connected. Closing the app ends sharing.'));return}
    status(error||(pending?t('正在连接…','Connecting…'):viewer?
      output?t('将回复码交给电脑，保持本页打开。','Return this code to the computer. Keep this page open.'):
        t('在电脑的「设置 → 连接另一台设备」生成邀请码，粘贴到这里。','In the desktop app, open Settings → Pair a device. Paste the invitation here.'):
      output?t('将邀请码发给手机，再把手机的回复码粘贴到下方。','Send this invitation to your phone, then paste its reply below.'):
        t('在手机上打开下方网页，点「实时」。连接后将持续共享实时状态，直到手动停止或关闭窗口。','Open the page below on your phone and tap Live. Your live status stays shared until you stop or close the window.')))
    if(!viewer&&!output){
      const url=document.createElement('pre');url.textContent='https://felixjiashengfu.github.io/LumaPier/';$('pairBody').append(url)
    }
    if(output){
      const field=document.createElement('textarea')
      field.className='field pairCode';field.readOnly=true;field.id='pairOutput';field.value=output
      field.setAttribute('aria-label',t('本机配对码','Local code'));field.onclick=()=>field.select();$('pairBody').append(field)
      add('pairCopy',t('复制','Copy'),async()=>{
        try{await navigator.clipboard.writeText(output);$('pairCopy').textContent=t('已复制','Copied')}
        catch{field.select()}
      })
    }
    if(pending||viewer&&output)return
    if(viewer||output){
      const input=document.createElement('textarea');input.id='pairInput';input.maxLength=24000
      input.className='field pairCode';input.spellcheck=false;input.autocomplete='off'
      input.placeholder=viewer?t('粘贴邀请码','Paste invitation'):t('粘贴回复码','Paste reply')
      input.setAttribute('aria-label',input.placeholder);$('pairBody').append(input)
    }
    add('pairGo',viewer?t('生成回复码','Create reply'):output?t('开始共享','Share live'):t('生成邀请码','Invite device'),async()=>{
      $('pairGo').disabled=true
      status(t('正在准备连接…','Preparing connection…'))
      try {
        if(output&&!viewer){
          const {pause,...answer}=decode($('pairInput').value,'answer')
          canPause=pause
          pending=true
          await pc.setRemoteDescription(answer)
        }else await begin()
        if(!connected()&&dialog.open&&$('pairStatus'))open()
      }catch{
        disconnect()
        if(dialog.open&&$('pairStatus'))open(t('配对失败，请重新生成配对码并检查网络权限。','Could not pair. Check network permissions and use fresh codes.'))
      }
    },true)
  }
  badge.onclick=()=>disconnect()
  window.addEventListener('pagehide',disconnect)
  document.addEventListener('click',e=>{if(e.target.id==='pairDevice')open()})
  function pause(){
    if(viewer||pausedUntil)return
    latest=[]
    if(!connected()){
      disconnect()
      if($('dialog').open&&$('pairStatus'))open()
      return
    }
    pausedUntil=Date.now()+15000
    pauseTimer=setTimeout(disconnect,15000)
    label(true)
    flush()
  }
  function send(agents){
    if(viewer)return
    // A sleeping browser can deliver the snapshot before an overdue timer.
    if(pausedUntil&&Date.now()>=pausedUntil)disconnect()
    if(pausedUntil){clearTimeout(pauseTimer);pausedUntil=0;label(false)}
    latest=agents.slice(0,40).map(row=>[keyOf(row),row.provider,row.state])
    flush()
  }
  return {open,connected,disconnect,send,pause}
}
