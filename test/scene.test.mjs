import test from 'node:test'
import assert from 'node:assert/strict'
import { Studio, stops } from '../public/scene.js'
import { waves } from '../public/harbor.js'
import { brushes } from '../public/pixel.js'

test('the lighthouse batches every beam width without changing translucent overlaps',()=>{
  const beam='#fff8c322'
  let pixels,calls=0
  const p=brushes({
    fillRect(x,y,w,h){
      if(this.fillStyle!==beam)return
      calls++
      for(let dy=0;dy<h;dy++)for(let dx=0;dx<w;dx++)pixels.push((x+dx)+(y+dy)*512)
    }
  })
  p.light=()=>{}
  for(let width=0;width<=115;width++){
    pixels=[]
    for(let h=0;h<=10;h+=2)p.line(340,36,340-width,36+h,beam)
    const expected=pixels.sort()
    pixels=[];calls=0
    waves(p,'night',2400*(2*Math.PI+Math.asin(2*width/115-1)))
    assert.deepEqual(pixels.sort(),expected,`width ${width}`)
    assert.ok(calls<=37)
  }
})

test('small scene layers and a reusable sprite sheet even without OffscreenCanvas',t=>{
  function canvas(){
    const cv={getContext:()=>ctx}
    const ctx={
      canvas:cv,fills:0,images:0,
      fillRect(){this.fills++},
      drawImage(){this.images++},
      save(){},restore(){},scale(){},translate(){},
      createRadialGradient:()=>({addColorStop(){}})
    }
    return cv
  }
  const before={document:globalThis.document,OffscreenCanvas:globalThis.OffscreenCanvas}
  t.after(()=>Object.assign(globalThis,before))
  globalThis.OffscreenCanvas=undefined
  const layers=[]
  globalThis.document={createElement(){
    const cv=canvas()
    layers.push(cv)
    return cv
  }}
  const studio=new Studio(canvas(),()=>{},'noon')
  assert.equal(studio.mode,'noon')
  const staticLayers=layers.length
  assert.ok(layers.reduce((sum,c)=>sum+c.width*c.height,0)<=300000)
  studio.assign(stops.map((_,i)=>({provider:'codex',id:i,kind:i,state:'writing'})))
  studio.paint(60)
  const sheet=layers.at(-1).getContext('2d'),fills=sheet.fills
  assert.ok(fills>0)
  studio.paint(60)
  assert.equal(sheet.fills,fills)
  assert.equal(layers.length,staticLayers+1)
  assert.ok(studio.ctx.fills<600)
  assert.equal(studio.ctx.images,2*(staticLayers+stops.length))
})

test('a new state reroutes a moving character without queuing obsolete destinations',()=>{
  const studio=Object.create(Studio.prototype)
  studio.crew=[]
  function assign(state){
    studio.assign([{provider:'codex',id:'session',state}])
    const [pal]=studio.crew
    assert.equal(pal.row.state,state)
    return pal
  }
  const first=assign('writing')
  const reading=assign('reading')
  assert.ok(reading.path.length>0)
  const waiting=assign('waiting')
  assert.ok(!waiting.path.some(([x,y])=>x===stops[reading.seat][0] && y===stops[reading.seat][1]))
  assert.deepEqual([waiting.x,waiting.y],[first.x,first.y])
  let pal
  for(let i=0;i<100;i++){
    pal=assign(i%2?'testing':'error')
    assert.ok(pal.path.length<=8)
    assert.deepEqual(pal.path.at(-1),stops[pal.seat])
    let ms=0,x=pal.x,y=pal.y
    for(const [nx,ny] of pal.path){
      ms+=Math.hypot(nx-x,ny-y)/pal.speed
      x=nx;y=ny
    }
    assert.ok(ms<=1250.01)
  }
  assert.equal(assign('testing').path,pal.path)
})
