/* One character unit is one pixel. Shapes share an origin at the chin or sole. */
const ink = {
  '#':'#382337', X:'#231929', W:'#fffdf0', w:'#fff1d5', u:'#e9c3a8', v:'#bd867c',
  H:'#fff0f0', h:'#ffe1dd', i:'#dcbac8', j:'#aa879e', P:'#ffaba2', p:'#d56970',
  Y:'#fff797', y:'#ffc448', z:'#cd6b36', R:'#ff9174', r:'#ee4d48', s:'#a83449',
  T:'#91f8de', t:'#3ec7ba', m:'#20788c', Q:'#afdafe', q:'#5294d0', n:'#375380',
  L:'#e2beff', l:'#9976dc', k:'#5d488b', G:'#ccf889', g:'#7acc7b', f:'#39726b',
  B:'#87819b', b:'#554a66', D:'#41384e', o:'#9d5763'
}

// These are small run-length lists instead of external image files. Each row
// contains groups of adjoining pixels in a single shade.
function tile(x, y, art) {
  const runs = []
  const lines = art.trim().split(/\s+/)
  for (let j = 0; j < lines.length; j++) {
    const row = lines[j]
    for (let i = 0; i < row.length;) {
      const first = i, c = row[i++]
      while (row[i] === c) i++
      if (c !== '.') runs.push([x + first, y + j, i - first, c])
    }
  }
  return runs
}

// A = lit fur, a = midtone, c = shadow, d = dark patch
const crew = [
  {
    // A harbour corgi in a deckhand's neckerchief.
    fur:['#ffcf6b','#f9963c','#d45e2f','#a73f2c'], coat:'Qqn', shoe:'Wwu',
    head:tile(-13,-24,`
      ...###.............###....
      ..#AAa#...........#aAa#...
      .#AWAAa#.........#aAAAa#..
      .#AApaa#........#aAapaa#..
      .#Aappaa########aAappPa#..
      .#AapppaAAAWAAAaaaappPa#..
      .#AapPaaAAWWaAaaaaapPPa#..
      .#aapAaaaWWWwaAAAAaapac#..
      ..#aAaaaaWWWwaaaaaaaaac#..
      ..#AAaaaaWWWwaaaaaaaaac#..
      ..#aAAaaWWWWWwaaaaaaaac#..
      .#AawwwaWWWWWwaawwWcaaac#.
      .#AaaaaaWWWWWwaaaaaaaaac#.
      .#aaaaaaWWWWWwaaaaaaaacc#.
      #aAaaaaaWWWWWWwaaaaaaacc#.
      #aaaaaaWWWWWWWWwaaaawwccc#
      #wwaaaWWWWWWWWWWwaaawwwuc#
      #WWwwWWWWWWWWWWWWwwwwwwuu#
      #wWWWWWWWWWWWWWWWWwwwwuuv#
      .#wwWWWWWWWWWWWWWWwwwuuu#.
      ..#uwwwWWWWWWWWWWwwwuuu#..
      ...##uwwwwwwwwwwwwuuu##...
      .....##uuuuuuuuuuuu##.....
      .......############.......
    `),
    nose:tile(-6,-9,`
      ..B###...
      ...##....
      .#..#..#.
      ..#####..
      ...#P#...
      ....#....
    `),
    trim:tile(-9,-14,`
      .#RRRRRRRRRRRr#...
      .#Rrrrrrrrrrrs##..
      ..#srrrrrrrss#Rr#.
      ....#srrrss#.#sr#.
      .....#srs#....##..
      ......#s#.........
    `),
    tail:tile(5,-11,`
      ....###..
      ...#WWW#.
      ..#WWwwu#
      .#Aawwu#
      #Aaacc#
      #aacc#
      .####
    `)
  },
  {
    // Tuxedo cat with studio headphones.
    fur:['#787396','#46415e','#312d48','#27233e'], coat:'Ttm', shoe:'Wwu',
    head:tile(-13,-24,`
      ...##...............##....
      ..#Aa#.............#Aa#...
      ..#Aaa#...#####...#Aaa#...
      ..#ApaA###Ttttt###Aapa#...
      ..#APpaAtTTttttttAapPa#...
      ..#APppAaAaaaaaaAappPa#...
      ..#ApAaAAaaaaaaAAAAapa#...
      ..#AaaaAaaaaaaaAaaaaaa#...
      ..#AAaaaaaawwaaaaaaaac#...
      .#AAaaaaaaWWwaaaaaaaaac#..
      .#AaaaaaaWWWwwaaaaaaaac#..
      .#aaaaaaWWWWwwaaaaaaaac#..
      #AaaaaaaWWWWWWwaaaaaaacc#.
      #aaaaaaaWWWWWWwaaaaaaccc#.
      #aaaaaaWWWWWWWWwaaaaaccc#.
      #aawwaWWWWWWWWWWwaaawwwc#.
      #wwwwWWWWWWWWWWWWwwwwwwu#.
      #wWWWWWWWWWWWWWWWWWwwwwu#.
      #WWWWWWWWWWWWWWWWwwwuwuu#.
      .#wWWWWWWWWWWWWWWwwwuuu#..
      ..#wwwwWWWWWWWWwwwwwuu#...
      ...##uwwwwwwwwwwwwuu##....
      .....###uuuuuuuuuu##......
      ........##########........
    `),
    accessory:tile(-15,-16,`
      ..##....................##...
      .#t#....................#t#..
      .#m#....................#t#..
      .##.....................#m#..
      #t#....................####..
      #T#...................#AtTt#.
      #t#...................#aTtty#
      #m#...................#atyYy#
      #m#...................#atmym#
      .##...................#amtmm#
      .......................#bmm#.
      ........................###..
    `),
    nose:tile(-6,-8,`
      ...ppp...
      .#..#..#.
      ..##.##..
    `),
    trim:tile(-9,-13,`
      .#Ttttttttttttt#.
      .#mttTTTTtttttm#.
      ..##mmTTtttmm##..
      .....#mYYym#.....
      ......#yz#.......
      .......##........
    `),
    tail:tile(5,-17,`
      .......###..
      ......#Www#.
      ......#wwwu#
      ......#Aaa#.
      ......#Aaa#.
      .......#Aaa#
      .......#Aac#
      .......#Aac#
      ......#Aaac#
      .....#Aaac#.
      ..###Aaacc#.
      .#Aaaaacc#..
      #aaaccc##...
      .######.....
    `)
  },
  {
    // A rabbit with a daisy pin.
    fur:['#fffef4','#ffefe5','#ebced0','#dfa2aa'], coat:'Llk', shoe:'Wac',
    head:tile(-13,-25,`
      ....###..........###......
      ...#WWW#........#WWW#.....
      ...#WaWa#......#WaWWa#....
      ...#WPpa#......#WpPWa#....
      ...#WPpa#......#WpPWa#....
      ...#WPpa#......#WpPac#....
      ...#WPpa#......#WpPac#....
      ...#WPPaa######aaPPac#....
      ....#WaaWWWWWWWWaaac#.....
      ....#WWWWWWWWWWWWWaa#.....
      ...#WWWWWWWWWWWWWWaaa#....
      ..#WWWWWWWWWWWWWWWWaac#...
      ..#WWWWWWWWWWWWWWWWaac#...
      .#WWWWWWWWWWWWWWWWWWaac#..
      .#WWWWWWWWWWWWWWWWWWaac#..
      .#WWWWWWWWWWWWWWWWWWaac#..
      #WWWWWWWWWWWWWWWWWWWaacc#.
      #WWWWWWWWWWWWWWWWWWWaaac#.
      #WWWWWWWWWWWWWWWWWWWaaac#.
      #aWWWWWWWWWWWWWWWWaaaaac#.
      .#aaWWWWWWWWWWWWWaaaaac#..
      ..#aaaaaWWWWWWaaaaaacc#...
      ...##caaaaaaaaaaaccc##....
      .....###ccccccccc###......
      ........#########.........
    `),
    accessory:tile(3,-21,`
      .....##....
      ....#WW#..#
      ..###Ww#.#G#
      .#WWwyy##gg#
      .#WwyYyww##
      ..##wyyWW#
      ..#WW#wW#
      ...##.##.
    `),
    nose:tile(-5,-8,`
      ..ppp..
      #..#..#
      .##.##.
    `),
    trim:tile(-8,-14,`
      .#WaaccccaaaW#.
      ..#WWwWWwWWW#..
      ..##wW##wW##...
      .#RRr#YrRr#....
      .#Rrs#ysrs#....
      ..##..#.##.....
    `),
    tail:tile(5,-9,`
      ..####..
      .#WWWW#.
      #WWWWWa#
      #WWWaaa#
      #aaaacc#
      .#cccc#.
      ..####..
    `)
  },
  {
    // Blue penguin in a yellow fisherman's beanie.
    fur:['#68d5e4','#3586bd','#31528d','#303767'], coat:'Rrs', shoe:'Yyz',
    head:tile(-13,-24,`
      .........#####............
      ........#YyyyY#...........
      ........#Yyyzy#...........
      .......##yyyyz###.........
      .....##Yyyyyyyyyy##.......
      ....#YYyyyyyyyyyyyy#......
      ...#Yyyyyyyyyyyyyyyz#.....
      ..#Yyyyyyyyyyyyyyyyyz#....
      ..#yyyyyyyyyyyyyyyyyz#....
      .######################...
      .#YyYYyYYyYYyYYyYYyYyz#...
      .#YyyYyyYyyYyyYyyYyyyz#...
      .#zzzzzzzzzzzzzzzzzzzz#...
      .#aaWWWWWaawWWWWWWaaac#...
      .#aWWWWWWWWWWWWWWWWaac#...
      #aaWWWWWWWWWWWWWWWWWaac#..
      #aWWWWWWWWWWWWWWWWWWaac#..
      #aWWWWWWWWWWWWWWWWWWaac#..
      #aWWWWWWWWWWWWWWWWWWaac#..
      #cawWWWWWWWWWWWWWWWwacc#..
      .#cawwwWWWWWWWWWWwwacc#...
      ..##ccwwwwwwwwwwwacc##....
      ....##ccuuuuuuuacc##......
      ......############........
    `),
    nose:tile(-6,-7,`
      ..####..
      .#YYYy#.
      #yyyyyz#
      .#zzz##.
      ..###...
    `),
    trim:tile(-8,-14,`
      .#RRRRrrrrrrrrr#..
      .#Rrrrrrrrrrrrs#..
      .#srrRRRRrrrss##..
      ..#####sss###rr#..
      ......###..#Yy#...
      ...........#rs#...
      ............##....
    `)
  },
  {
    // Raccoon cartographer in a utility vest.
    fur:['#c4b7ab','#90818c','#62536e','#4e425e'], coat:'Ggf', shoe:'bD#',
    head:tile(-13,-22,`
      ....###...........####....
      ...#AwA#.........#AwwA#...
      ..#AwcbA##.....##AbbcwA#..
      ..#wcbbaAA#####Aaaabbcw#..
      ..#wbbaAAAwAAAAAAaaabbw#..
      ..#AbAaaAwAAAAAAAAaaaAA#..
      ...#AAAaaAAwAaaaAaaaaa#...
      ...#AAaaAawwaaaaaaaaaa#...
      ..#AAaaAawwwwaaaaaaaacc#..
      ..#Awwwwwwwwwwwwwwwwaac#..
      .#Awwwwwwwwwwwwwwwwwaacc#.
      .#wccddcccwwcccddcccwwac#.
      #accdddddccccddddddcccaac#
      #acddddddccccdddddddcccac#
      #accddddcwwwwcddddddcccac#
      .#ccdddcwwWWwwcddddccccc#.
      #aaccdcwwWWWWwwcddcccaacc#
      .#aaccwwWWWWWWwwcccaaacc#.
      ..#AawwwWWWWWWwwwwaaacc#..
      ...##auwwwwwwwwwuuaac##...
      .....##uuuuuuuuuacc##.....
      .......############.......
    `),
    accessory:tile(5,-18,`
      ......##.
      .....#Rr#
      ....#Yy#.
      ...#Yy#..
      ..#Yy#...
      .#Yy#....
      .#w#.....
      .##......
    `),
    nose:tile(-5,-8,`
      .B####..
      ..###...
      #..#..#.
      .##.##..
    `),
    trim:tile(-9,-14,`
      .#Ggggggggggggg#.
      .#gGgfgGGgggggf#.
      ..#fg#cf#gggf##..
      ....#yYyy###.....
      .....#yz#........
      ......##.........
    `),
    tail:tile(5,-14,`
      ........###.
      ......##ccc#
      .....#cdddc#
      ....#Aadddc#
      ....#Aaacc#.
      ...#cAAaa#..
      ..#dccAa#...
      .#ddddc#....
      #Aadddc#....
      #Aaacc#.....
      .#####......
    `)
  },
  {
    // A bespectacled bear in a raspberry beret.
    fur:['#f8bf7d','#c78550','#97504a','#723948'], coat:'Yyz', shoe:'Aac',
    head:tile(-13,-24,`
      ...........###............
      ..........#rr#............
      .......###Rrr####..###....
      ....###RRRrrrrrrr##aAa#...
      ...#RRRrrrrrrrrrrrs#cca#..
      ..#RRrrrrrrrrrrrrrss#ac#..
      .#RRrrrrrrrrrrrrrrss#c#...
      .#Rrrrrrrrrrrrrsssss##....
      ..#rrrrrrrsssss#####a#....
      ..#sss#####AAaaaAaaaac#...
      .#A###AAAaaaaaaaaaaaac#...
      .#Aaaaaaaaaaaaaaaaaaaac#..
      .#Aaaaaaaaaaaaaaaaaaaac#..
      .#aaaaaaaaaaaaaaaaaaaac#..
      #Aaaaaaaaaaaaaaaaaaaaacc#.
      #aaaaaaawwwwwwaaaaaaaacc#.
      #aaaaaawwwWWwwwuaaaaaacc#.
      #aaaaawwwWWWWwwwuaaaaacc#.
      #aaaaawwwWWWWwwwuaaaaccc#.
      .#caaaawwwwwwwwuaaaaccc#..
      ..#caaaauuuuuuuaaacccc#...
      ...##cccaaaaaaaaaccc##....
      .....###ccccccccc###......
      ........#########.........
    `),
    nose:tile(-5,-8,`
      .B####.
      ..###..
      ...#...
      .#...#.
      ..###..
    `),
    trim:tile(-8,-14,`
      #wuuuuuuuuuuw#.
      .#wwwwwwwwww#..
      ..##ww##ww##...
      ...###nm##.....
      .....#t#.......
      .....#m#.......
      ......#........
    `),
    tail:tile(5,-10,`
      .####.
      #AAAA#
      #aaaac#
      #aacc#
      .####
    `)
  },
  {
    // Red panda gardener.
    fur:['#ffb570','#ec6b3e','#b34137','#7c3941'], coat:'Ttm', shoe:'bD#',
    head:tile(-13,-24,`
      ..###...............###...
      .#WWW##...........##WWW#..
      #WWwuuW#.........#WuuwwW#.
      #WwvvvuW#########Wuvvvuw#.
      #WvvvvaAAAAAAaaaaaavvvuw#.
      #wvvvAAAaaaAaaaaaaaaavvw#.
      #wuvAaAAawaAaaaaaaaaavuw#.
      .#waAaaawwwaaAaaAaaaaaw#..
      ..#Aaaaaaaaaaaaaaaaaaac#..
      ..#Aawwwwaaaawwwwaaaaac#..
      .#AAwWWwaaaaaawWWwaaaaac#.
      .#Aaaaaaaaaaaaaaaaaaaacc#.
      #waaaacaaaaaaaaccaaaawwwc#
      #wwaacccaaawaaccccaawwwwu#
      #wwaccccaawwwaccccaawwwwu#
      #WwaacccaWWWWwaccaawwwwwu#
      #WWwaacaWWWWWWwcaawwwwwwu#
      .#WwwaaWWWWWWWWwaawwwwwu#.
      .#uwwwWWWWWWWWWWwwwwwwuu#.
      ..#uwuwwWWWWWWwwwwwwuuu#..
      ...#uwuwwwwwwwwwwwwuuc#...
      ....##uuwwwwwwuuuuc##.....
      ......###uuuuuucc##.......
      .........########.........
    `),
    accessory:tile(-4,-25,`
      ......###.
      .###.#GGg#
      #GGg#gfgf#
      #ggfg#ff#.
      .###f###..
      ....#f....
    `),
    nose:tile(-5,-8,`
      .B###..
      ..##...
      #..#..#
      .##.##.
      ..#P#..
      ...#...
    `),
    trim:tile(-8,-14,`
      .#Ggggggggggggg#...
      ..#ffggGGgggggf##..
      ...##ffggggff#gg#..
      .....##ffff#.#fg#..
      .......####...##...
    `),
    tail:tile(5,-15,`
      .......####..
      ......#AAAA#.
      .....#yAaaac#
      ....#AAdddc#.
      ....#cddddd#.
      ...#aaccdd#..
      ..#AAaacc#...
      ..#aAAaac#...
      .#ddcaaa#....
      #cdddcc#.....
      #aaddc#......
      .#####.......
    `)
  },
  {
    // The lighthouse keeper's woolly apprentice.
    fur:['#daa294','#a36972','#794c63','#54354d'], coat:'Rrs', shoe:'Aac',
    head:tile(-13,-24,`
      ..........####............
      ......####WWWW##..........
      .....#WWWWWWWwww##........
      ....#WWWWWwWWWWWWW##......
      ....#WWwwWWWWWWWwWWW#.....
      ..##WWWWWWWWwwWWWWww#.....
      .#WWWwWWwwWWWWWWWWWww##...
      .#WWWWWWWWWwwWWwwWWWWWw#..
      .#WWWwwWWWWWWWWWWWWwwwu#..
      .#wwwwuuwwwwuwwwwuwwwuu#..
      #AuwuuAAuuuuAuuuuAwuuaaa#.
      #ApaAAaaaAAaAAaaAAaAaapc#.
      #AacaAaaaaaaaaaaaaaacAAac#
      .##caAaaaaaaaaaaaaaaccac#.
      .#WuaAaaaaaaaaaaaaaacc##..
      #WWuAaaAaaaaaaaaaaaacWwu#.
      #WWwAAAAAAAAAAAAAaaccWWu#.
      #wWwAAAAAAAAAAAAAcccWWwu#.
      .#wWwAAAAAAAAAAAAccWWwu#..
      ..#wwuAAAAAAAAAcccwwwu#...
      ..#Wwwuuaaaaacccuwwwwu#...
      ...##wwwwwwuwwwwwwwu##....
      .....###uuuuuuuuu###......
      ........#########.........
    `),
    accessory:tile(3,-21,`
      .####...##.
      #Tttt###Tt#
      #TttmyyTtt#
      #ttm#ymttm#
      #mm#..#mm#.
      .##....##..
    `),
    nose:tile(-5,-8,`
      ..ddd..
      ...d...
      .d...d.
      ..ddd..
    `),
    trim:tile(-9,-14,`
      .#Ttttttttttttt#.
      .#mTttttttttttm#.
      ..###mYYYYmmm##..
      .....#Yyy#.......
      .....#yzy#.......
      ......###........
    `),
    tail:tile(5,-10,`
      ..###...
      .#WWW##.
      #WWWwww#
      #wWWwwu#
      .#wwuu#.
      ..####..
    `)
  }
]
export const palCount = crew.length
const jacket = tile(-9,-15,`
  ....#########.....
  ..##EEEEEEEEE##...
  .#EEeeEEeeeeeeC#..
  .#EeeeeeeeeeeeCC#.
  #EEeeeeeeeeeeeCC#.
  #EeeEeEEEEeEeeCCC#
  #eeeEeEeeeeeEeCCC#
  #CeeEeEeeeEeEeCC#.
  .#CeEyeEEeEyeeCC#.
  .#CeEeeeeeeeEeCC#.
  .#CeeEEeeEEEeCCC#.
  ..#CCeeeeeeCCC##..
  ...###########....
`)
const foot = tile(-4,-5,`
  ..#####.
  .#FFFFJ#
  #FFJJJV#
  #JJJVVV#
  .######.
`)
const arm = tile(-3,-3,`
  ..###..
  .#EEe#.
  #EEeeC#
  #eFFJC#
  #FFJJV#
  .#JJV#.
  ..###..
`)
const tap = tile(-3,-3,`
  ..####.
  .#FFJJ#
  #FFFJJ#
  #FJJJV#
  .#VVV#.
  ..###..
`)
const book = tile(-13,-14,`
  .####..........#####.
  .#WWW####..####WWWw#.
  .#WuuwWWW##WWwwuuwu#.
  ##wwwwwwWuuWwwwwwwu##
  #m####uuu##uuu####tT#
  #mtTTt###mm###tTTttm#
  #mtttttTtmmttttttyym#
  #mtttttttmmtttyyyttm#
  #mmttttttmmtttttttmm#
  .####mtttmmtttm####..
  .....####mm####......
  .........##..........
`)
const glass = tile(-11,-13,`
  .#####.....#####.
  #W....#...#W....#
  #.....#####.....#
  #.....#...#.....#
  #.....#...#.....#
  .#####.....#####.
`)
const bright = tile(-1,-1,`
  WXX
  XXX
  XXX
  .#.
`)
const lined = tile(-2,-2,`
  .www.
  wWXXw
  wXXXw
  wXXXw
  .www.
`)
const closed = tile(-2,0,`
  .....
  #...#
  .###.
`)
const surprised = tile(-2,-2,`
  .###.
  #WWw#
  #XXw#
  #XXw#
  .###.
`)
const blush = tile(-2,0,`PPPP PPp.`)
const wide = tile(-2,0,`.###. #ppp# #PPP# .###.`)

// Compiling to flat runs removes overdraw where a sleeve, head or paw overlaps.
function compile(kind, pose, phase, blink) {
  const pal = crew[kind]
  const [A,a,c,d] = pal.fur
  const colors = {...ink, A,a,c,d}
  const [E,e,C] = [...pal.coat].map(s => colors[s])
  const [F,J,V] = [...pal.shoe].map(s => colors[s])
  Object.assign(colors, {E,e,C,F,J,V})
  const pixels = new Array(38*39)
  function paint(shape, x=0, y=0) {
    if (!shape) return
    for (const [dx,dy,len,s] of shape) {
      const start = (39 + y + dy)*38 + x + dx + 19
      pixels.fill(colors[s], start, start+len)
    }
  }
  const walking = pose === 'walk'
  const sleeping = pose === 'sleep'
  const typing = pose === 'work'
  const reading = pose === 'read'
  const alert = pose === 'alert'
  const portrait = pose === 'portrait'
  const sway = [0,1,0,-1][phase]
  const bob = walking ? phase % 2 : +(phase > 1)
  const chin = portrait ? 0 : sleeping ? -7-bob : alert ? -12-(phase === 0 ? 2 : 0) : -12-bob
  const left = walking ? -sway : 0

  if (!portrait) {
    paint(pal.tail, 0, sleeping ? 2 : -sway)
    paint(foot, -4 + left*2, Math.min(0,left*2))
    paint(foot,  4 - left*2, Math.min(0,-left*2))
    paint(jacket, 0, -bob)
    paint(pal.trim, 0, -bob)
    if (!typing && !reading) {
      paint(arm, -7 - left, alert ? -11-bob : -7 - left)
      paint(arm, 7 + left, alert ? -12+bob : -7 + left)
    }
  }

  const hx = sleeping ? -2 : reading ? -1 : 0
  const gaze = reading ? (phase > 1 ? 1 : -1) : 0
  const eyeY = chin + (kind === 3 ? -9 : -10) + (reading || typing ? 1 : 0)
  const eye = sleeping || blink ? closed : alert ? surprised : kind === 1 || kind === 4 ? lined : bright
  paint(pal.head,hx,chin)
  paint(pal.accessory,hx,chin)
  for (let dx of [-7,3]) {
    paint(eye,hx+dx+gaze,eyeY)
    paint(blush,hx+dx+2*Math.sign(dx),chin-7)
  }
  if (kind === 5) paint(glass,hx+1,chin+(reading || typing ? 1 : 0))
  if (alert && kind !== 3) paint(wide,hx-2,chin-6)
  else paint(pal.nose,hx,chin)
  if (typing) {
    paint(tap,-8,-11-Math.max(0,sway)*2)
    paint(tap, 4,-11+Math.min(0,sway)*2)
  } else if (reading) {
    paint(book,0,-bob)
    paint(tap,-11,-8-bob)
    paint(tap, 6,-8-bob)
  } else if (sleeping) {
    paint(tap,-8,-5)
    paint(tap, 4,-5)
  }
  const groups = new Map()
  for (let i = 0; i < pixels.length;) {
    const start = i, color = pixels[i++]
    if (!color) continue
    while (i%38 && pixels[i] === color) i++
    if (!groups.has(color)) groups.set(color, [])
    groups.get(color).push([start%38-19, Math.floor(start/38)-39, i-start])
  }
  return groups
}

const speed = {idle:640,walk:115,sleep:820,work:105,alert:190,read:530,portrait:640}
const cached = new Map()
let sheet
function stamp(ctx, groups, left, top) {
  for (const [color, runs] of groups) {
    ctx.fillStyle = color
    for (const [dx,dy,len] of runs) ctx.fillRect(left+dx,top+dy,len,1)
  }
}

// Each distinct frame occupies one 38 x 39 slot. Both scene and avatars
// share this lazy atlas, so the browser normally draws one bitmap per pal.
function createSheet() {
  const frames = palCount * Object.keys(speed).length * 4 * 2
  const width = 38*16, height = 39*Math.ceil(frames/16)
  if (typeof OffscreenCanvas === 'function') {
    const ctx = new OffscreenCanvas(width,height).getContext('2d')
    if (ctx) return ctx
  }
  // Older WebViews can still cache frames in a detached canvas.
  if (typeof document === 'undefined') return null
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  return canvas.getContext('2d')
}

function getFrame(kind, pose, phase, blink) {
  const key = kind + pose + phase + Number(blink)
  if (!cached.has(key)) {
    if (sheet === undefined) sheet = createSheet()
    const pixels = compile(kind,pose,phase,blink)
    if (sheet) {
      const u = (cached.size%16)*38, v = Math.floor(cached.size/16)*39
      stamp(sheet,pixels,u+19,v+39)
      cached.set(key,{u,v})
    } else {
      cached.set(key,{pixels})
    }
  }
  return cached.get(key)
}

function draw(ctx, kind, x, y, pose, t, flip) {
  if (!Number.isInteger(kind) || !crew[kind]) kind = 0
  if (!Object.hasOwn(speed,pose)) pose = 'idle'
  const time = Math.max(0, Number.isFinite(t) ? t : 0) + kind * 417
  const phase = pose === 'portrait' ? 0 : Math.floor(time / speed[pose]) % 4
  const blink = time % (3270 + kind*127) > 3130 + kind*127
  const frame = getFrame(kind,pose,phase,blink)
  ctx.save()
  ctx.translate(Math.round(x), Math.round(y))
  if (flip) ctx.scale(-1,1)
  if (sheet) {
    ctx.imageSmoothingEnabled = false
    ctx.drawImage(sheet.canvas,frame.u,frame.v,38,39,-19,-39,38,39)
  } else {
    stamp(ctx,frame.pixels,0,0)
  }
  ctx.restore()
}

/** Draw a pal at the centre of its feet. Time is in milliseconds. */
export function drawPal(ctx,kind,x,y,pose='idle',t=0,flip=false) {
  draw(ctx,kind,x,y,pose,t,flip)
}

/** Draw only the head, centred in a 30 x 26 box. */
export function drawPortrait(ctx,kind,x,y,t=0) {
  draw(ctx,kind,x,y+12,'portrait',t,false)
}

