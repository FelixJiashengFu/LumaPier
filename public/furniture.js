export function workshop(p){
  const {r,rect,oval,line,ink,edge,sun,shadow,light,rand,pick,wood,star}=p
  function leaf(x,y,size=4,palette=0){
    const [a,b,d,e]=[
      ['#293d40','#27574a','#4a9260','#a3ca5e'],['#293344','#245359','#3e886d','#8cbd6d'],['#384337','#4f7040','#84a642','#ccdc67']
    ][palette]
    oval(x,y,size,size-1,a);oval(x,y-1,size-1,size-2,b)
    oval(x-1,y-2,size-2,size-2,d);r(x-size+2,y-size+1,size-1,1,e)
  }
  function vine(x,y,len,d=1){
    for(let i=0;i<len;i+=3) {
      const a=x+Math.round(Math.sin(i/4)*2)*d
      line(a,y+i,a+d,y+i+4,'#254545',1)
      leaf(a+(i%2?2:-2),y+i,3+rand(2),rand(2))
    }
  }
  function plant(x,y,size=12,flowers=false){
    const w=Math.ceil(size*.69),h=Math.ceil(w*1.1)
    shadow(x,y,w+4,4)
    rect(x-w+2,y-h,2*w-3,h+1,'#a45342',ink,2)
    r(x-w+3,y-h+2,w,Math.max(2,h-3),'#da7950')
    r(x-w+4,y-h+2,2,h-3,'#ffb665')
    rect(x-w,y-h-2,2*w+1,5,'#ee9860');r(x-w+1,y-h-1,w+3,1,sun)
    oval(x,y-h-2,w-1,2,edge)
    for(let i=0;i<size*1.3;i++){
      const dx=rand(size*2)-size
      const dy=Math.round(Math.sqrt(1-(dx/size)**2)*rand(size*1.5))
      line(x,y-h-1,x+dx,y-h-dy,'#315040',2)
      leaf(x+dx,y-h-dy,Math.ceil(size/4)+2,rand(3))
    }
    if(flowers)for(let i=0;i<Math.floor(size*.6);i++){
      const a=x+rand(size*2)-size,b=y-h-4-rand(size)
      const color=pick(['#fff5da','#ff8871','#ffc346'])
      star(a,b,color,2);r(a-1,b-1,3,3,color);r(a,b,1,1,'#f76f44')
    }
  }
  function books(x,y,width,h=12){
    let dx=0
    while (dx<width-3){
      const w=3+rand(4),a=h-4+rand(5)
      const col=pick(['#b45248','#568583','#e2a55e','#a07572','#477475','#596290','#9e4744','#809552'])
      r(x+dx,y-a,w,a,ink);r(x+dx+1,y-a+1,w-1,a-1,col)
      r(x+dx+1,y-a+1,1,a-1,'#ffe9c54a');r(x+dx+1,y-3,w-1,1,'#f6c67c')
      if(rand(2))r(x+dx+1,y-a+3,w-1,1,'#f6c67c')
      dx+=w
    }
  }
  function pile(x,y,n=3){
    for(let i=0;i<n;i++){
      const a=x-7+rand(4)
      r(a,y-4,15,4,pick(['#763642','#34625c','#986034']))
      r(a+1,y-3,13,2,'#ffe2aa');r(a+8,y-3,2,2,'#b17852');y-=4
    }
  }
  function mug(x,y,col='#eeeac8'){
    rect(x+2,y-7,6,5,col);r(x+4,y-6,3,2,edge)
    rect(x-4,y-8,9,9,col,ink,2);oval(x,y-7,3,1,'#8b4841')
    r(x-3,y-5,1,3,'#fff7d2');r(x+2,y-5,2,4,'#7e355344')
  }
  function shelf(x,y,w,h){
    shadow(x+Math.floor(w/2),y,w/2+4,6)
    rect(x,y-h,w,h,'#844333');r(x+4,y-h+3,w-8,h-7,'#442839')
    for(let a=y-h+6;a<y-15;a+=19){
      r(x+5,a+3,w-10,10,'#5e3034')
      const off=rand(2)
      if(off){books(x+5,a+14,w-27,14);pile(x+w-14,a+14)}
      else{pile(x+11,a+14,2);books(x+21,a+14,w-26,15)}
      wood(x+2,a+14,w-4,5,1)
    }
    for(const px of [x+1,x+w-5]){
      r(px,y-h,4,h-2,'#9b5137');r(px,y-h,1,h-2,'#dc8650')
    }
    wood(x-2,y-h-2,w+4,6,0);wood(x-1,y-6,w+2,6,1)
  }
  function lamp(x,y,big=false){
    oval(x,y,7,2,ink);oval(x,y-1,5,1,'#db8945')
    r(x-2,y-17,4,16,ink);r(x-1,y-17,1,16,'#ffc95e')
    const s=big?5:0
    for(let i=0;i<12+s;i++){
      const w=4+Math.floor(i*.4)
      r(x-w-1,y-25-s+i,2*w+3,1,edge)
      if(i>0&&i<11+s){
        r(x-w,y-25-s+i,2*w+1,1,'#f59d46')
        r(x-w+1,y-25-s+i,w+3,1,'#ffe27a')
        r(x-w+3,y-25-s+i,2,1,'#fff8ac')
      }
    }
    r(x-2,y-27-s,5,2,ink)
    light(x,y-15,27+s,'#ffc846',.58)
  }
  function cushion(x,y,w,palette=0){
    const [outline,base,hi,trim]=[
      ['#673c46','#b04448','#e67356','#ffc476'],['#263443','#265a61','#488782','#7fc7a4'],['#8f443b','#d67643','#ffad4c','#ffe38c']
    ][palette]
    shadow(x,y,Math.floor(w/2)+2,7)
    const a=x-Math.floor(w/2)
    for(const dx of [a+5,a+w-11])rect(dx,y-7,6,8,'#8d4f36')
    rect(a+2,y-37,w-4,30,base,ink,4)
    rect(a+4,y-35,w-8,20,hi,outline,3)
    r(a+8,y-34,w-16,2,trim)
    for(let i=a+12;i<a+w-10;i+=11){r(i,y-26,2,2,base);r(i,y-24,2,1,trim)}
    rect(a+2,y-16,w-4,13,base,ink,2)
    rect(a+6,y-19,w-12,11,hi,outline,3)
    r(a+10,y-17,w-19,2,trim)
    for(const dx of [a,a+w-10]){
      rect(dx,y-23,10,19,base,ink,3);rect(dx+1,y-22,8,8,hi,outline,2);r(dx+2,y-21,5,1,trim)
    }
    if(w>64){
      for(const dx of [a+11,a+w-26]){
        rect(dx,y-29,15,14,'#ffd586',edge,3)
        r(dx+3,y-27,9,9,'#ebb761');star(dx+7,y-23,'#fff3b0',3)
      }
    }
  }
  function server(x,y){
    shadow(x+14,y,20,5)
    rect(x,y-54,30,54,'#494057',ink,2)
    r(x+2,y-52,26,3,'#807080')
    for(let j=0;j<5;j++){
      const a=y-48+9*j
      rect(x+3,a,24,8,'#272639',ink)
      for(let i=0;i<5;i++)r(x+5+i*2,a+2,1,4,'#544355')
      r(x+18,a+3,2,2,'#f6924b');r(x+22,a+3,2,2,'#6be49f')
    }
  }
  function rug(x,y,w,h,col='#a94c4c',trim='#edaf62',hi='#c15f50'){
    const a=x-w/2,b=y-h/2
    for(let i=0;i<h;i+=3){r(a-3,b+i,w+6,2,'#f0ba79');r(a-4,b+i,w+8,1,'#ae694f')}
    rect(a,b,w,h,col,edge,2)
    for(let i=0;i<4;i++){
      const d=[2,3,7,8][i]
      rect(a+d,b+d,w-d*2,h-d*2,[col,hi,col,hi][i],i%2?col:trim)
    }
    for(let i=0;i<w/2-6;i+=8)for(let j=0;j<h/2-4;j+=8){
      for(const s of [-1,1])for(const q of [-1,1]){
        if(i===0&&s===-1||j===0&&q===-1)continue
        const ox=x+s*i,oy=y+q*j
        r(ox,oy,2,1,'#ffe49344')
        if(i+j>12&&(i+j)%24===0)star(ox,oy,'#59203436',2)
      }
    }
    for(const ox of [a+5,a+w-6])for(const oy of [b+5,b+h-6])star(ox,oy,trim)
  }
  function desk(x,y,i){
    const a=x-46,b=y-10
    for(const dx of [a+4,a+78]){
      rect(dx,b+12,10,25,'#774037');r(dx+1,b+17,3,16,'#b26943')
      rect(dx-1,b+30,12,6,'#64343a')
    }
    wood(a+8,b+16,76,12,1)
    for(const dx of [a+10,a+48]){
      wood(dx,b+17,34,9,0);rect(dx+13,b+20,8,4,'#ffc75f')
    }
    wood(a,b,92,19,2);r(a+1,b+14,90,3,'#b45a38')
    r(a+1,b+14,90,1,'#ffc076')
    r(a+2,b+17,88,1,'#723639')
    for(const dx of [a+4,a+86])r(dx,b+15,2,2,'#793933')
    const left=!(i%2),d=left?-1:1
    if(i===3||i===0)lamp(x+34*d,y)
    else if(i===2)plant(x+35*d,y,6,true)
    else pile(x+33*d,y+1,3)
    if(i===1||i===2)mug(x-31*d,y-1,i===1?'#8ac7b5':'#ffb655')
    else {pile(x-32*d,y+2,2);mug(x-33*d,y-6)}
    rect(x-16,y-6,32,9,'#6a514a',edge)
    for(let n=0;n<2;n++)for(let m=0;m<9;m++)r(x-14+m*3,y-5+n*3,2,2,'#fbe4aa')
    const mx=x+d*8
    const [col,mid,dark]=[['#ffe5b0','#e2a875','#985656'],['#94d7ca','#5ca6a3','#3a5867'],['#ffbb8b','#ed8666','#974957'],['#a2bbdf','#8491c2','#584878']][i]
    rect(mx-14,y-18,29,20,dark,ink,2);rect(mx-13,y-17,27,17,mid,edge)
    r(mx-12,y-16,25,2,col);r(mx-12,y-15,2,12,col)
    for(let j=0;j<5;j++)r(mx+5+j,y-12,1,3,j%2?col:dark)
    star(mx,y-9,'#fff1c7',3);r(mx-1,y-10,3,3,'#fff1c7')
    rect(mx-16,y+1,33,4,col);r(mx-14,y+3,28,1,dark)
  }
  function coffee(x,y){
    shadow(x,y,37,6)
    rect(x-33,y-22,66,22,'#8d4835')
    for(let j=-1;j<=1;j++){
      wood(x+j*20-9,y-20,19,18,0)
      rect(x+j*20-6,y-16,13,11,'#84483b',edge)
      r(x+j*20-2,y-17,5,3,'#f8b253')
    }
    wood(x-35,y-27,70,8,2)
    rect(x-27,y-53,27,28,'#38606a',ink,2)
    rect(x-26,y-52,25,9,'#649d91',ink,2)
    r(x-24,y-50,20,1,'#bfe2ac');r(x-23,y-47,3,2,'#ffcf74');r(x-17,y-47,3,2,'#f99063')
    r(x-24,y-42,19,14,ink);r(x-17,y-42,6,4,'#aaa49b')
    r(x-25,y-29,22,3,'#dfbc92');mug(x-15,y-29)
    for (let i=0;i<2;i++){
      rect(x+5+12*i,y-40+2*i,10,15-2*i,i?'#da7642':'#f4b049')
      r(x+4+12*i,y-42+i*2,12,4,edge)
      r(x+7+12*i,y-36+2*i,6,5,'#ffe5ac')
    }
    mug(x+24,y-22)
  }
  return {leaf,vine,plant,books,pile,mug,shelf,lamp,cushion,server,rug,desk,coffee}
}
