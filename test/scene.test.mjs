import test from 'node:test'
import assert from 'node:assert/strict'
import { Studio, stops } from '../public/scene.js'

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
