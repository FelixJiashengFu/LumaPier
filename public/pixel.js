// Integer-grid brushes shared by the illustrated room and the harbour.
export function brushes(c) {
  const ink='#382638', edge='#563345', sun='#ffe4a1'
  let seed=19452
  function rand(n){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return Math.floor(seed/4294967296*n)}
  const pick=a=>a[rand(a.length)]
  function r(x,y,w,h,color){c.fillStyle=color;c.fillRect(Math.round(x),Math.round(y),Math.round(w),Math.round(h))}
  function line(x,y,u,v,color,w=1) {
    const n=Math.max(Math.abs(u-x),Math.abs(v-y),1)
    for(let i=0;i<=n;i++) r(x+(u-x)*i/n,y+(v-y)*i/n,w,w,color)
  }
  function oval(x,y,a,b,color) {
    for(let i=-b;i<=b;i++){const f=Math.round(a*Math.sqrt(1-(i/(b+.3))**2));r(x-f,y+i,2*f+1,1,color)}
  }
  function rect(x,y,w,h,col,border=ink,d=1){
    r(x+d,y,w-2*d,h,border);r(x,y+d,w,h-2*d,border)
    r(x+1,y+d,w-2,h-2*d,col);r(x+d,y+1,w-2*d,h-2,col)
  }
  function wood(x,y,w,h,tone=0){
    const [a,b,d,e]=[
      ['#ac5940','#e28a50','#ffc576','#864238'],
      ['#754037','#a45a3c','#d38550','#592f32'],
      ['#af643f','#eaa458','#ffda83','#884538'],
      ['#6c3e39','#854d3c','#b6754a','#542e37']
    ][tone]
    rect(x,y,w,h,a)
    r(x+1,y+1,w-2,Math.max(1,h-3),b);r(x+1,y+1,w-2,1,d)
    if(h>5)r(x+1,y+h-2,w-2,1,e)
    for(let i=0;i<w*h/56&&h>4;i++){
      const px=x+2+rand(w-4)
      r(px,y+2+rand(h-4),Math.min(w+x-px-1,rand(10)+2),1,pick([a,b,d]))
    }
  }
  function light(x,y,a,color='#ffc341',s=.45,b=a){
    c.save();c.translate(x,y);c.scale(a,b);c.globalAlpha=s
    const g=c.createRadialGradient(0,0,0,0,0,1)
    g.addColorStop(0,color);g.addColorStop(1,color+'00');c.fillStyle=g;c.fillRect(-1,-1,2,2)
    c.restore()
  }
  function star(x,y,color,size=2){r(x-size,y,size*2+1,1,color);r(x,y-size,1,size*2+1,color)}
  function shadow(x,y,w,h){oval(x,y,w,h,'#4b253e35');oval(x,y,w-3,h-2,'#51223542')}
  return {c,ink,edge,sun,rand,pick,r,line,oval,rect,wood,light,star,shadow}
}
export function layer(w,h,draw) {
  const buffer=document.createElement('canvas')
  buffer.width=w;buffer.height=h
  draw(brushes(buffer.getContext('2d')))
  return buffer
}
