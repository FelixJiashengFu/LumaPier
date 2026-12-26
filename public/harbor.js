const sky={
  sunset:['#7769a8','#f59187','#ffdf92','#ffd97d','#ec997f','#8d7096','#b77e86','#4c6385','#4f93a0','#99c1ac','#ffe3a0'],
  noon:['#4496cb','#74d6eb','#ffefb6','#fffdd2','#b4e4e9','#77bfc7','#91d1cd','#3183a8','#39b3c1','#86e2cc','#fffdce'],
  night:['#242257','#484994','#b77793','#e4f3ff','#7761a1','#4a4476','#625087','#213a69','#365889','#5893aa','#e6f3ff']
}
export function harbor(p,mode) {
  const {r,line,oval,rect,rand,pick,light,star,ink}=p
  const [top,mid,base,shine,cloud,far,shore,sea,sea2,sea3,tip]=sky[mode]
  const night=mode==='night'
  function band(y,h,a,b) {
    const rgb=(c,i)=>parseInt(c.slice(i,i+2),16)
    for(let i=0;i<h;i++)r(0,y+i,512,1,'rgb('+[1,3,5].map(k=>Math.round(rgb(a,k)+(rgb(b,k)-rgb(a,k))*Math.floor(i/2)*2/(h-1))).join(',')+')')
  }
  band(0,37,top,mid);band(37,31,mid,base)
  if(night) for(let i=0;i<110;i++){
    const x=rand(512),y=rand(53);if(i%12===0)star(x,y,tip,1);else r(x,y,1,1,i%4?cloud:tip)
  }
  const sx=205,sy=night?32:mode==='sunset'?50:34
  light(sx,sy,43,shine,.8)
  oval(sx,sy,13,13,shine);oval(sx,sy-1,12,12,night?'#f7f3d9':'#fff9d0')
  if(night){oval(sx+4,sy-4,10,10,'#595093');light(sx,sy,19,'#caccff',.24)}
  function puff(x,y,w){
    for(let i=0;i<w;i+=3){
      const h=Math.floor((Math.sin(i/w*Math.PI)**2)*(Math.sin(i/4)*2+Math.cos(i/7)*3+8)+rand(3))
      r(x+i,y-h,3,h+1,night?'#4f4781':cloud)
      r(x+i,y-h,3,Math.min(2+rand(2),h+1),night?cloud:shine)
    }
    for(let i=0;i<8;i++)r(x-4+rand(w),y+rand(5),rand(14)+2,1,night?cloud:shine)
  }
  puff(86,42,74);puff(136,50,55);puff(233,37,66);puff(365,48,74);puff(286,53,39)
  for(let i=0;i<39;i++)r(80+rand(337),42+rand(22),3+rand(22),1,(night?cloud:shine)+'88')
  function isle(x,y,w,h,col){
    for(let i=0;i<w;i+=2){
      let u=Math.sin(i/w*Math.PI)
      const a=Math.round(u*(h+Math.cos(i*.38)*1.2+Math.sin(i*.22)*3+rand(3)))
      r(x+i,y-a,2,a+1,col)
    }
  }
  isle(85,68,93,11,far);isle(149,68,40,3,shore);isle(228,68,112,8,far);isle(279,68,81,14,shore);isle(344,68,78,9,far)
  band(68,18,sea,sea2);band(86,34,sea2,sea)
  for(let i=0;i<480;i++){
    const x=86+rand(343),y=68+rand(47)
    const refl=Math.abs(x-sx)<5+rand(y-57)
    r(x,y,2+rand(10),1,refl?pick([shine,tip,'#ffb987']):pick([sea2,sea3,sea+'66',sea3+'88']))
  }
  for(let i=0;i<36;i++)r(sx-15+rand(22),68+rand(25),4+rand(12),1,pick([tip,shine,shine+'77']))
  // Beacon, keeper's cottage and rocky breakwater.
  const rock=night?'#292344':'#414160',leaf=night?'#3e4863':'#487376'
  isle(305,77,97,13,rock);isle(325,74,69,12,leaf)
  for(let i=0;i<22;i++){
    const x=317+rand(78),y=74+rand(5)
    oval(x,y,rand(6)+3,rand(3)+1,rock);r(x-1,y-2,rand(5),1,leaf)
    r(x-3,y+5+rand(3),rand(9)+2,1,sea3)
  }
  for(let i=0;i<16;i++){
    const x=315+rand(71),y=69-Math.round(Math.sin((x-315)/71*Math.PI)*6)
    oval(x,y,4,4,rock);oval(x-1,y-2,3,3,leaf)
  }
  function house(x,y){
    r(x,y,15,10,rock);r(x+1,y,13,9,'#cc8a6d');r(x+1,y,6,9,'#ffdda1')
    for(let i=0;i<6;i++){r(x-2+i,y-i,19-i*2,1,rock);r(x+i-1,y-i,5,1,'#d75a49')}
    r(x+2,y+3,2,6,rock);r(x+9,y+3,3,3,'#ffdb71');r(x+13,y-7,2,6,rock)
  }
  house(351,60);house(366,62)
  for(let i=0;i<27;i++){
    const d=Math.floor(i/9)
    r(335-d,42+i,11+d*2,1,ink)
    r(336-d,42+i,9+d*2,1,i>7&&i<15?'#cd4a42':night?'#9e96ae':'#ffe5b6')
    r(342,42+i,3+d,1,i>7&&i<15?'#90364a':night?'#706682':'#cd9074')
    r(336-d,42+i,2,1,i>7&&i<15?'#ff784b':'#fff6c7')
  }
  r(339,48,2,3,rock);r(338,61,4,8,rock)
  rect(332,40,17,4,'#aa5051');rect(334,31,13,10,'#ed9957')
  r(336,33,8,6,'#fff397');r(337,33,1,6,rock);r(343,33,1,6,rock)
  for(let i=0;i<6;i++){r(333+i,31-i,15-i*2,1,ink);r(335+i,31-i,Math.max(1,9-i),1,'#d55945')}
  r(340,22,1,5,ink);r(341,22,6,2,'#f05640')
  light(340,36,night?32:16,'#ffdd61',.65)
  for(const x of [112,126,302,386]) {
    const y=66+rand(7)
    for(let i=0;i<12;i++)r(x-Math.floor(i/4),y-14+i,1+2*Math.floor(i/4),1,leaf)
    r(x,y-3,1,4,rock)
  }
}
export function waves(p,mode,t) {
  const {r,line,light,star}=p,night=mode==='night'
  const tick=Math.floor(t/170)
  for (let i=0;i<48;i++) {
    const x=98+(41*i+tick%9)%317,y=70+(i*17+Math.floor(tick/9)*7)%25
    if (x>303&&y<80) continue
    const f=Math.round(Math.sin(i*75+tick*.65)*3)
    if(f>=2)r(x,y,f+1,1,night?'#bcecff':'#fff4ca')
    if(f===3&&i%6===0)star(x,y,'#fff6d6',1)
  }
  if(night){
    const k=(Math.sin(t/2400)+1)*.5
    light(340,36,32,'#ffe680',k*.7)
    // Draw each translucent ray separately so overlaps keep their brightness.
    // For shallow slopes the rounded row changes only at half-row crossings.
    const width=Math.round(115*k),beam='#fff8c322'
    for(let h=0;h<=10;h+=2){
      if(width<=h){line(340,36,340-width,36+h,beam);continue}
      let start=0
      for(let row=0;row<=h;row++){
        const end=row===h?width+1:Math.ceil((row+.5)*width/h)
        r(341-end,36+row,end-start,1,beam)
        start=end
      }
    }
  }
  const x=Math.round(122+((t/1200+136)%183)),y=85+Math.round(Math.sin(t/760))
  r(x-9,y,18,2,'#58394a');r(x-7,y+2,13,1,'#58394a');r(x,y-18,1,18,'#553447')
  r(x+1,y-18,5,2,'#f76b4b')
  for(let i=1;i<=13;i++){
    r(x-Math.ceil(i*.57),y-15+i,Math.ceil(i*.57),1,night?'#aea7c0':'#fff4c5')
    r(x+2,y-14+i,Math.ceil(i*.4),1,night?'#d68477':'#ffd288')
  }
  r(x-12,y+4,10,1,'#fff2c4');r(x+6,y+4,5,1,'#fff2c4')
  for(const [offset,h] of [[0,0],[14,-6],[25,2]]){
    const a=100+Math.floor((t/161+127+offset)%302),b=46+h+Math.round(Math.sin(t/970+offset)*2)
    const dy=Math.round(Math.sin(t/285+offset)*2)
    line(a-4,b+dy,a,b+1,'#513b57');line(a+4,b+dy,a,b+1,'#513b57')
  }
}
