import { brushes, layer } from './pixel.js'
import { harbor, waves } from './harbor.js'
import { workshop } from './furniture.js'
import { room, railing } from './room.js'
import { drawPal } from './pals.js'
import { keyOf, working } from './model.js'

const desks=[[100,144],[412,144],[144,222],[368,222]]
// Include the lamp glows and plants, without compositing five mostly
// transparent 512 x 288 buffers on every frame.
const railTop=208
// An 8-pixel grid preserves the canvas gradient dither pattern.
const deskOrigins=desks.map(([x,y])=>[Math.floor(x/8)*8-64,Math.floor(y/8)*8-48])
export const stops=[...desks.map(([x,y],i)=>[x+(i%2?-6:6),y-3]),[256,128],[41,217],[435,210],[256,218]]
const order={
  reading:[5,4,7],done:[4,5,7],idle:[4,5,7],waiting:[7,6],error:[6,7],testing:[3,1,6]
}
function course(old,b) {
  // The clear aisle runs between the two rows of desks.
  const {x,y,path,seat}=old
  function via(n){
    const [x,y]=stops[n]
    if(n<4) return [[x,y],[x,y-9],[n===0?164:n===1?348:n===2?208:304,y-9],[n===0?164:n===1?348:n===2?208:304,188]]
    return [[x,y],[x,188]]
  }
  // A newer state supersedes the previous destination. Continue to the
  // aisle if already headed there, without visiting stale seats first.
  const aisle=path.findIndex(point=>point[1]===188)
  const start=!path.length?via(seat):aisle>=0?path.slice(0,aisle+1):[[x,188]]
  const route=[...start,...via(b).reverse()]
  let distance=0,px=x,py=y
  for(const [nx,ny] of route){
    distance+=Math.hypot(nx-px,ny-py)
    px=nx;py=ny
  }
  return {path:route,speed:Math.max(.099,distance/1250)}
}
export class Studio {
  constructor(canvas,place,mode='sunset') {
    this.canvas=canvas
    this.ctx=canvas.getContext('2d',{alpha:false})
    this.brush=brushes(this.ctx)
    this.place=place
    this.crew=[]
    this.fg=layer(512,288-railTop,p=>{
      p.c.translate(0,-railTop)
      railing(p)
    })
    this.tables=desks.map(([x,y],i)=>layer(136,88,p=>{
      const [left,top]=deskOrigins[i]
      workshop(p).desk(x-left,y-top,i)
    }))
    this.theme(mode)
  }
  theme(mode) {
    if(mode===this.mode)return
    this.mode=mode
    this.sky=layer(512,114,p=>harbor(p,mode))
    this.room=layer(512,288,p=>room(p,mode))
  }
  assign(rows) {
    const free=new Set(stops.map((_,i)=>i))
    const prev=this.crew
    const crew=rows.map(row=>{
      const key=keyOf(row)
      const old=prev.find(m=>m.key===key)
      const target=order[row.state] || [0,1,2,3]
      if(old&&target.includes(old.seat)&&free.has(old.seat)){
        free.delete(old.seat)
        return {...old,row,target}
      }
      return {row,key,old,target}
    })
    for(const m of crew) {
      if(m.seat!==undefined)continue
      const {old,target}=m
      m.seat=[...target,old?.seat,...free].find(n=>free.has(n))
      free.delete(m.seat)
      const [x,y]=stops[m.seat]
      m.x=old?.x??x;m.y=old?.y??y
      if(!old)m.path=[]
      else if(old.seat===m.seat){m.path=old.path;m.speed=old.speed}
      else Object.assign(m,course(old,m.seat))
      delete m.old
    }
    this.crew=crew
  }
  paint(ms,still=false) {
    const t=still ? 600 : ms, c=this.ctx,p=this.brush
    const dt=Math.min(90,ms-(this.last??ms));this.last=ms
    c.drawImage(this.sky,0,0);waves(p,this.mode,t);c.drawImage(this.room,0,0)
    const draw=[]
    for(const [i,[x,y]] of desks.entries())draw.push({y:y+15,paint:()=>{
      c.drawImage(this.tables[i],...deskOrigins[i])
      const pal=this.crew.find(a=>a.seat===i&&!a.path.length)
      if(pal){
        const f=working(pal.row.state)&&Math.floor(t/400)%3===0
        p.r(x+(i%2?19:-19),y-5,2,1,f?'#f6ffb6':'#87ffe3')
      }
    }})
    // A resident keeps the reading corner occupied when nobody is sitting there.
    if(!this.crew.some(a=>a.seat===5||a.row.kind===6)){
      draw.push({y:217,paint:()=>drawPal(c,6,41,217,'sleep',t,true)})
    }
    for(const m of this.crew) {
      if(still){m.path=[];[m.x,m.y]=stops[m.seat]}
      let left=dt*(m.speed??.099)
      while(m.path.length&&left>0){
        const [x,y]=m.path[0],dx=x-m.x,dy=y-m.y,d=Math.hypot(dx,dy)
        if(dx)m.flip=dx>0
        if(d<=left){m.x=x;m.y=y;left-=d;m.path.shift()}
        else{m.x+=dx/d*left;m.y+=dy/d*left;left=0}
      }
      const {row,seat}=m,x=Math.round(m.x),y=Math.round(m.y),moving=m.path.length>0
      const pose=moving?'walk':row.state==='reading'?'read':row.state==='waiting'||row.state==='error'?'alert':
        row.state==='idle'?'sleep':row.state==='done'?'idle':seat<4?'work':'idle'
      this.place(m.key,x,y)
      draw.push({y,paint:()=>{
        p.shadow(x,y,14,4)
        drawPal(c,row.kind,x,y,pose,t,moving?m.flip:x<256)
        if(row.state==='waiting'||row.state==='error'){
          const b=y-29+Math.round(Math.sin(t/240)*1.5)
          p.rect(x+15,b-5,5,10,'#ffba3d');p.rect(x+15,b+5,5,5,'#ffba3d')
        }
      }})
    }
    draw.sort((a,b)=>a.y-b.y).forEach(v=>v.paint())
    for(let j=0;j<5;j++){
      const y=189+j*9
      p.r(476,y,2,2,(j+Math.floor(t/350))%4?'#6becaa':'#2e6056')
      p.r(506,y,2,2,(j+Math.floor(t/260))%3?'#ffee82':'#794736')
    }
    for(let i=0;i<3;i++){
      const n=(Math.floor(t/140)+5*i)%16
      p.r(454+Math.sin(n/2)*2,77-n,2,2,'#ffebbe99')
    }
    c.drawImage(this.fg,0,railTop)
    for(let j=0;j<25;j++){
      const x=8+(83*j+Math.floor(t/230))%495
      if(x<224||x>289)p.r(x,273+j%15,randWidth(j),1,'#93dec377')
    }
    if(this.mode==='night'){
      p.r(0,0,512,288,'#28195130')
      for(const [x,y] of [[65,127],[191,113],[402,205],[17,216],[452,89]])p.light(x,y,63,'#ffad41',.37)
    }
    for(let j=0;j<19;j++){
      const x=21+(j*79)%465+5*Math.sin(t/4700+j),y=93+(j*37)%146+6*Math.cos(t/3600+j*1.38)
      const k=Math.sin(t/1260+j*37)
      if(k>.48){p.r(x,y,1,1,'#fffcc0');if(k>.9)p.light(x,y,5,'#ffce47',.42)}
    }
  }
}
const randWidth=j=>2+(j*13)%6
