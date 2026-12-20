import { workshop } from './furniture.js'

export function room(p,mode){
  const {r,line,oval,rect,wood,shadow,light,rand,pick,ink,edge,sun,star}=p
  const {plant,vine,shelf,rug,server,coffee,cushion,lamp,books,pile,leaf}=workshop(p)
  // Sawn planks, nail heads and reflected light
  r(0,105,512,182,'#7e423e')
  for(let j=0;j<15;j++){
    const y=105+j*12
    for(let x=-rand(68);x<512;){
      const w=57+rand(46)
      const col=pick(['#cf8051','#cf8051','#ce7549','#dc8d53','#c87348','#d3814f'])
      r(x,y+1,w-1,11,col);r(x+1,y+1,w-3,1,'#ffbc6877')
      r(x+3,y+3,1,1,'#804139');r(x+w-4,y+9,1,1,'#854439')
      for(let i=0;i<10;i++)r(x+2+rand(w-25),y+2+rand(9),3+rand(19),1,pick(['#ffc57040','#75373726']))
      if(rand(3)===0){oval(x+24,y+7,5,1,'#8c433d70');r(x+23,y+7,5,1,col)}
      x+=w
    }
  }
  for(let i=0;i<4;i++){
    for(let j=0;j<120;j++)r(114+i*69-j*.36,105+j,59,1,'#ffdf7d'+Math.floor((120-j)*.46).toString(16).padStart(2,'0'))
  }
  // Shiplap, brass fittings and the window frame
  for(const x of [0,424]){
    for(let y=-3;y<110;y+=12)wood(x-1,y,92,13,1)
    wood(x-1,98,94,12,3)
  }
  for(const x of [86,419]){
    r(x-2,0,12,110,ink);r(x,0,8,109,'#8d4934');r(x+1,0,3,109,'#c47440')
    for(let j=0;j<13;j++) r(x+5+rand(2),rand(94),1,12,'#64343a')
    for(const y of [12,85]){rect(x-2,y,12,6,'#ab6845');r(x+2,y+2,3,2,sun)}
  }
  for(const x of [164,278,392]){
    r(x,4,5,94,edge);r(x+1,4,2,94,'#ba6c43');r(x+3,4,1,94,'#ffbc65')
  }
  wood(87,94,341,8,0);wood(87,101,341,8,1);r(84,109,347,5,'#5a293449')
  wood(-1,-2,514,11,3);r(0,9,512,3,'#49203055')
  // String lights across the rafters
  for(const [a,b] of [[9,98],[98,222],[222,334],[334,426],[426,510]]){
    const y=x=>Math.round(6+15*(1-((x-a)/(b-a)*2-1)**2))
    for(let x=a;x<=b;x++)r(x,y(x),1,2,ink)
    for(let x=a+9;x<b-5;x+=17){
      const h=y(x)
      r(x-1,h+1,3,5,ink);oval(x,h+6,3,3,edge);oval(x,h+6,2,3,'#ffb04d')
      oval(x,h+6,1,2,'#fffbd0');light(x,h+6,10,'#ffc349',.65)
    }
  }
  for(const x of [0,81,95,415,429,494]){
    for(let i=0;i<5;i++)vine(x-9+i*5,0,rand(27)+8)
    for(let j=0;j<19;j++)leaf(x-17+rand(40),rand(10),4+rand(4),rand(2))
  }
  shelf(9,115,61,66)
  plant(22,49,8);pile(57,48,2)
  // Map and ship's clock on the right-hand wall
  rect(438,17,38,40,'#ffc672',ink,2);rect(440,19,34,36,'#ffe4a8',edge)
  for(let i=0;i<13;i++)oval(448+rand(16),26+rand(21),3+rand(3),2+rand(6),'#92a369')
  for(let i=0;i<9;i++)r(445+2*i,43-i,1,1,edge)
  line(461,31,465,35,'#a33a38');line(465,31,461,35,'#a33a38')
  oval(487,39,13,13,ink);oval(487,39,12,12,'#c57b48');oval(487,39,10,10,edge);oval(487,39,9,9,'#ffde96')
  for(let i=0;i<12;i++)r(487+Math.sin(Math.PI*i/6)*7,39+Math.cos(Math.PI*i/6)*7,1,1,edge)
  line(487,39,483,35,ink);line(487,39,492,37,ink)
  coffee(469,114)
  plant(75,120,15,true);plant(429,119,11);plant(137,97,8,true)
  books(382,95,24,12);plant(301,96,5)
  rug(256,135,142,46,'#953d44','#ffcb76','#be5249')
  cushion(256,138,89,1)
  wood(176,128,30,9,0);wood(178,136,26,6,1);lamp(191,128,true)
  wood(307,128,29,9,0);wood(309,136,25,6,1);plant(321,128,10,true)
  rug(99,153,116,57,'#813e4b','#ffc16b','#ac514f')
  rug(413,153,116,57,'#3b5962','#ffcf86','#47847b')
  // Circular woven navigational rose
  for(const [rx,ry,col] of [[64,41,'#743c3c'],[63,40,'#f5bd70'],[60,38,'#36636b'],[56,35,'#87c3a3'],[53,33,'#254b5a'],[51,32,'#3d7879'],[41,26,'#498580']])oval(256,212,rx,ry,col)
  for(let i=0;i<32;i++){
    const a=i*Math.PI/16,x=256+Math.sin(a)*49,y=212+Math.cos(a)*30
    if(i%4===0)star(x,y,sun,2);else r(x,y,2,1,'#acc489')
  }
  for(let i=0;i<8;i++){
    const a=i*Math.PI/4,d=i%2?22:38
    for(let k=-6;k<=6;k++)line(256+Math.sin(a)*d,212+Math.cos(a)*d*.62,256+Math.cos(a)*k,212-Math.sin(a)*k*.62,k<0?'#e3a759':'#ffdf94')
  }
  oval(256,212,9,6,'#436670');oval(256,212,6,4,'#f5b363')
  for(const [x,y] of [[100,144],[412,144],[144,222],[368,222]]){
    shadow(x,y+23,51,10)
    rect(x-16,y-26,32,29,'#714143',ink,4);rect(x-14,y-24,28,24,'#ab5d43',edge,3)
    r(x-11,y-23,22,1,'#f9a558')
  }
  rug(43,224,73,48,'#775057','#e9b56b','#bc6957')
  cushion(41,227,58,2);pile(68,238,3);lamp(17,236,true)
  server(454,232);server(484,232);plant(486,178,9)
  plant(16,187,14);plant(494,156,13,true)
  if(mode==='night')r(0,109,512,154,'#39245644')
  if(mode==='sunset')light(200,111,143,'#ffbe47',.23,53)
}
export function railing(p){
  const {r,rect,wood,rand,oval,ink,edge,line}=p
  const {plant,leaf}=workshop(p)
  r(0,262,512,26,'#31677b')
  for(let i=0;i<300;i++)r(rand(512),262+rand(26),rand(13)+2,1,['#225064','#69a994','#367a88'][rand(3)])
  wood(-1,262,514,9,1)
  for(const x of [0,285]) {
    for(let i=0;i<9;i++)wood(x+7+26*i,251,6,16,3)
    wood(x-1,248,230,8,1)
    for(const dx of [x+6,x+104,x+215]){
      wood(dx-2,243,12,44,3);wood(dx-4,243,16,7,1);wood(dx-3,257,14,5,2)
    }
  }
  for(let i=0;i<4;i++)wood(225-i*3,261+i*7,62+i*6,8,1)
  for(const x of [78,436]) {
    oval(x,263,15,15,ink);oval(x,263,14,14,'#f8d999')
    for(let j=0;j<4;j++)for(let i=-5;i<5;i++){
      const a=Math.PI*(j*.5+i*.024)
      line(x+Math.sin(a)*8,263+Math.cos(a)*8,x+Math.sin(a)*14,263+Math.cos(a)*14,'#df5345')
    }
    oval(x,263,8,8,edge);oval(x,263,7,7,'#6b4139');r(x-6,261,13,2,'#bc7650')
  }
  for(const [x,s] of [[16,24],[47,13],[156,12],[364,10],[467,13],[499,21]])plant(x,283,s,true)
  for(let j=0;j<89;j++){
    const x=rand(512)
    if(x<60||x>450||Math.abs(x-256)>65&&rand(3)===0)leaf(x,282+rand(10),4+rand(5),rand(3))
  }
}
