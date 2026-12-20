import test from 'node:test'
import assert from 'node:assert/strict'

// Minimal pairing controls, without a browser or access to the local network.
function element(){
  return {
    append(el){if(el.id)elements.set(el.id,el)},
    dataset:{},classList:{contains(){}},querySelector:element,lastChild:{},setAttribute(){},getAttribute(){},
    showModal(){this.open=true},close(){this.open=false}
  }
}
const elements = new Map()
const get = id => {
  if(!elements.has(id))elements.set(id,element())
  return elements.get(id)
}
Object.defineProperty(globalThis,'localStorage',{value:{getItem(){}}})
globalThis.location={search:''}
globalThis.window={addEventListener(){}}
globalThis.document={
  getElementById:get,documentElement:{},createElement:element,body:element(),querySelector:element,addEventListener(){}
}
if(!globalThis.navigator)globalThis.navigator={language:'en'}
const {companion,readFrame}=await import('../public/companion.js')
const sdp='m=application 9 UDP/DTLS/SCTP webrtc-datachannel\r\na=candidate:local\r\n'
const code=data=>'lp1.'+btoa(JSON.stringify({sdp,...data}))
const row=state=>({provider:'codex',state,id:'private-key',name:'private-name',detail:'private-detail'})

async function pair(t,{viewer=false,legacy=false}={}){
  const sent=[],received=[]
  const channel={label:'lumapier',readyState:'connecting',bufferedAmount:0,send:value=>sent.push(value)}
  let pc
  globalThis.RTCPeerConnection=class{
    constructor(){pc=this;this.iceGatheringState='complete'}
    createDataChannel(){return channel}
    createOffer(){return {type:'offer',sdp}}
    createAnswer(){return {type:'answer',sdp}}
    setLocalDescription(desc){this.localDescription=desc}
    setRemoteDescription(){}
    close(){channel.readyState='closed'}
  }
  const peer=companion({viewer,isLive:()=>true,toast(){},receive:(...args)=>received.push(args)})
  t.after(()=>peer.disconnect())
  peer.send([row('working')])
  peer.open()
  if(viewer)get('pairInput').value=code({type:'offer'})
  await get('pairGo').onclick()
  if(viewer)pc.ondatachannel({channel})
  else{
    get('pairInput').value=code({type:'answer',pause:legacy?undefined:true})
    await get('pairGo').onclick()
  }
  channel.readyState='open'
  channel.onopen()
  return {peer,channel,sent,received}
}

test('a congested phone gets the latest public state when its buffer drains',async t=>{
  const {peer,channel,sent}=await pair(t)
  assert.deepEqual(sent,['[[1,"codex","working"]]'])
  peer.send([row('working')])
  channel.bufferedAmount=8192
  for(let i=0;i<100;i++)peer.send([row(i%2?'writing':'reading')])
  peer.send([row('done')])
  assert.equal(sent.length,1)
  channel.bufferedAmount=0
  channel.onbufferedamountlow()
  channel.onbufferedamountlow()
  assert.deepEqual(sent,['[[1,"codex","working"]]','[[1,"codex","done"]]'])
})

test('activity ordering, private metadata and repeated updates do not affect the phone frame',async t=>{
  const {peer,sent}=await pair(t)
  const second={...row('done'),id:'another-key'}
  peer.send([second,row('working')])
  peer.send([{...row('working'),detail:'changed detail'},second])
  assert.deepEqual(sent,['[[1,"codex","working"]]','[[1,"codex","working"],[2,"codex","done"]]'])
  peer.send(Array.from({length:80},(_,i)=>({...row('testing'),id:String(i)})))
  assert.equal(readFrame(sent.at(-1)).length,40)
  assert.doesNotMatch(sent.at(-1),/private/)
})

test('a brief local outage clears the phone and resumes without another pairing',async t=>{
  const {peer,sent}=await pair(t)
  peer.pause()
  peer.pause()
  assert.equal(peer.connected(),true)
  peer.send([row('working')])
  assert.deepEqual(sent,['[[1,"codex","working"]]','null','[[1,"codex","working"]]'])
  peer.pause()
  peer.disconnect()
  peer.send([row('done')])
  assert.equal(sent.at(-1),'null')
})

test('a legacy viewer receives an empty snapshot rather than an unknown pause frame',async t=>{
  const {peer,sent}=await pair(t,{legacy:true})
  peer.pause()
  assert.deepEqual(readFrame(sent.at(-1)),[])
  peer.send([row('done')])
  assert.equal(readFrame(sent.at(-1))[0].state,'done')
})

test('the viewer distinguishes pause, live and malformed messages',async t=>{
  const {peer,channel,received}=await pair(t,{viewer:true})
  assert.equal(JSON.parse(atob(get('pairOutput').value.slice(4))).pause,true)
  channel.onmessage({data:'null'})
  assert.deepEqual(received,[[null,true]])
  assert.equal(peer.connected(),true)
  channel.onmessage({data:'[[1,"codex","done"]]'})
  assert.equal(received[1][0][0].state,'done')
  channel.onmessage({data:'[[1,"codex","done","prompt"]]'})
  assert.equal(peer.connected(),false)
  assert.deepEqual(received.at(-1),[null])
})

test('the desktop rejects incoming messages and malformed snapshots are rejected',async t=>{
  const {peer,channel}=await pair(t)
  channel.onmessage({data:'[]'})
  assert.equal(peer.connected(),false)
  for(const frame of ['null','{}','[[1,"codex","done"],[1,"codex","waiting"]]','[[1,"constructor","done"]]','[[1,"codex","__proto__"]]']){
    assert.throws(()=>readFrame(frame))
  }
})

test('sleeping past the grace period ends sharing even if the timer was suspended',async t=>{
  const {peer,sent}=await pair(t)
  let now=100
  t.mock.method(Date,'now',()=>now)
  peer.pause()
  now+=14000
  peer.pause()
  now+=1001
  peer.send([row('done')])
  assert.equal(peer.connected(),false)
  assert.equal(sent.at(-1),'null')
})
