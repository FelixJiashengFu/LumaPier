// Rebuild the Windows resource with "node desktop/icon.mjs". No image tools needed.
import { writeFile } from 'node:fs/promises'

const sizes = [16, 20, 24, 32, 40, 48, 64, 128, 256]
const C = {
  sky: 0x20233f, air: 0x30335a, dusk: 0x444376, shade: 0x121933,
  cream: 0xffedbb, white: 0xfffbe6, gold: 0xffbf50, shine: 0xffdd80,
  coral: 0xff7056, red: 0xd84748, peach: 0xffac63, brick: 0x9e4250,
  mint: 0x85f4db, surf: 0x42c9c4, foam: 0xe1ffe8, tide: 0x2d88ac, sea: 0x265282,
  sand: 0xcc8a71, steel: 0x7c89be
}

function paint(n) {
  const pixels = Array.from({length:n}, () => Array(n).fill(null))
  // Large sizes retain the same crisp design grid. Small sizes have hand-tuned silhouettes.
  const grid = n < 32 ? n : 32
  const unit = x => Math.round(n * x / grid)
  function box(x,y,w,h,color) {
    for (let j=unit(y); j<unit(y+h); j++) pixels[j].fill(color,unit(x),unit(x+w))
  }
  const row = (x,y,w,col) => box(x,y,w,1,col)
  const symmetric = (y,w,h,col) => box((grid-w)/2,y,w,h,col)
  const beam = (x,y,w,h,col) => {
    box(x,y,w,h,col)
    box(grid-x-w,y,w,h,col)
  }
  const spark = (x,y,col) => {
    row(x-1,y,3,col)
    box(x,y-1,1,3,col)
  }
  const {sky,air,dusk,shade,cream,white,gold,shine,coral,red,peach,brick,
    mint,surf,foam,tide,sea,sand,steel} = C
  box(0,0,grid,grid,sky)
  if(grid === 16) {
    row(3,3,1,white); row(12,2,1,mint); row(2,9,1,steel)
    row(8,1,1,gold)
    symmetric(2,4,1,coral); symmetric(3,6,1,coral); row(9,3,2,red)
    beam(1,4,2,3,gold); beam(3,5,2,1,shine)
    symmetric(4,6,2,peach); symmetric(4,4,2,white); symmetric(4,2,2,gold)
    symmetric(6,8,1,cream); symmetric(7,4,2,white)
    symmetric(9,6,2,coral); box(10,9,1,2,red)
    symmetric(11,6,2,cream); symmetric(12,2,1,shade)
    symmetric(13,14,2,tide); row(1,13,5,mint); row(6,14,6,surf)
    row(8,13,7,mint); row(10,14,3,white)
  } else if(grid === 20) {
    spark(4,4,shine); row(15,3,1,mint); row(17,11,1,steel)
    symmetric(1,2,2,gold); symmetric(3,4,1,peach)
    symmetric(4,6,1,coral); symmetric(5,8,1,red); row(6,5,5,coral)
    beam(1,6,2,4,gold); beam(3,7,2,2,shine)
    symmetric(6,8,3,peach); symmetric(6,6,3,white); symmetric(6,2,3,gold)
    symmetric(9,10,1,cream); symmetric(10,6,2,white); box(12,10,1,2,sand)
    symmetric(12,8,2,coral); box(12,12,2,2,red)
    symmetric(14,8,3,cream); box(12,14,2,3,sand); symmetric(15,2,2,shade)
    box(0,17,20,3,sea); row(1,16,5,mint); row(13,16,5,mint)
    row(4,17,12,surf); row(6,17,4,white); row(11,18,6,tide); row(3,18,3,tide)
  } else if(grid === 24) {
    spark(4,5,shine); row(19,3,1,mint); row(21,6,1,steel); row(4,15,1,steel)
    symmetric(1,2,3,gold); symmetric(3,4,1,peach)
    symmetric(4,6,1,coral); symmetric(5,8,1,coral); symmetric(6,10,1,red)
    row(7,6,6,coral); row(9,4,2,peach)
    beam(1,7,3,4,gold); beam(4,8,2,2,shine)
    symmetric(7,10,4,peach); symmetric(7,8,4,white); symmetric(7,4,4,gold)
    symmetric(8,2,2,white)
    symmetric(11,12,1,cream); symmetric(12,8,3,white); box(14,12,2,3,sand)
    symmetric(15,10,2,coral); box(15,15,2,2,red)
    symmetric(17,10,3,cream); box(15,17,2,3,sand); symmetric(18,2,2,shade)
    box(0,20,24,4,sea); row(1,20,22,surf); row(2,19,5,mint); row(17,19,5,mint)
    row(6,20,5,foam); row(10,21,9,tide); row(14,21,4,mint); row(5,22,4,tide)
  } else {
    // Light through a navy dusk sky.
    box(0,9,32,9,air); box(0,12,32,3,dusk)
    spark(6,6,shine); row(8,3,1,mint); row(4,8,1,steel)
    row(24,4,1,white); row(27,7,1,mint); row(22,6,1,steel)
    row(3,19,1,mint); row(6,21,1,steel); spark(26,19,shine)
    beam(1,8,2,8,peach); beam(3,9,3,6,gold)
    beam(6,10,2,4,shine); beam(8,11,1,2,cream)
    beam(1,11,4,2,shine)
    // Lantern house. The shadow edge is deliberately asymmetric.
    symmetric(2,2,3,gold); symmetric(4,4,1,peach)
    symmetric(5,6,1,coral); symmetric(6,10,2,coral); symmetric(8,14,1,red)
    row(13,5,2,peach); row(11,6,3,peach); row(18,6,3,red); row(17,7,4,red)
    row(9,8,8,coral)
    symmetric(9,12,6,brick); symmetric(9,10,5,cream)
    symmetric(9,6,5,gold); symmetric(10,4,3,white)
    beam(12,9,1,5,sand); box(10,9,1,5,peach)
    symmetric(14,16,2,cream); row(8,14,12,white); row(20,15,4,sand)
    // Striped masonry, sunlit edges, doorway.
    symmetric(16,8,4,cream); row(12,16,8,sand)
    box(12,17,2,3,white); box(18,16,2,4,sand)
    symmetric(20,10,4,coral); box(11,20,2,4,peach); box(18,20,3,4,red)
    symmetric(24,12,3,cream); box(10,24,2,3,white); box(19,24,3,3,sand)
    symmetric(24,2,3,shade)
    // Three broken crests and their reflections.
    box(0,27,32,5,sea)
    row(1,26,30,surf); row(4,25,6,mint); row(22,25,5,mint)
    row(5,26,4,foam); row(10,27,10,mint); row(12,27,6,foam)
    row(0,28,11,tide); row(2,28,4,surf); row(20,28,12,tide)
    row(22,28,5,mint); row(8,29,6,surf); row(11,30,10,tide)
  }
  const corner = {16:[3,1,1],20:[4,2,1,1],24:[5,3,2,1,1],32:[7,4,3,2,1,1,1]}[grid]
  for(let y=0;y<grid;y++){
    const cut = corner[Math.min(y,grid-y-1)] || 0
    if(cut) beam(0,y,cut,1,null)
  }
  return pixels
}

// A 32-bit Windows DIB and a DWORD-aligned monochrome transparency mask.
function frame(n) {
  const px=paint(n), stride=Math.ceil(n/32)*4
  const xor=n*n*4, b=Buffer.alloc(40+xor+stride*n)
  b.writeUInt32LE(40,0); b.writeUInt32LE(n,4); b.writeUInt32LE(n*2,8)
  b.writeUInt16LE(1,12); b.writeUInt16LE(32,14); b.writeUInt32LE(xor,20)
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const col=px[n-1-y][x]
    if(col===null) b[40+xor+y*stride+(x>>3)] |= 128>>(x%8)
    else b.writeUInt32LE(0xff000000 + col,40+4*(n*y+x))
  }
  return b
}
const header=Buffer.alloc(6+16*sizes.length)
header.writeUInt16LE(1,2)
header.writeUInt16LE(sizes.length,4)
let offset=header.length
const frames=sizes.map((n,i)=>{
  const image=frame(n), slot=6+16*i
  header[slot]=header[slot+1]=n%256
  header.writeUInt16LE(1,slot+4)
  header.writeUInt16LE(32,slot+6)
  header.writeUInt32LE(image.length,slot+8)
  header.writeUInt32LE(offset,slot+12)
  offset+=image.length
  return image
})
await writeFile(new URL('app.ico', import.meta.url),Buffer.concat([header,...frames]))
