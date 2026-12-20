// Original 8-bit foreground. One coordinate equals one pixel on a 288 × 192 grid.
export const W=288, H=192;
const outline='#0d1524', brown='#3b2030', gold='#f7c868';
const palette={
  '#':outline, Y:gold, A:'#e98633', R:'#953c26', B:'#552e2a',
  K:'#172137', V:'#28394d', D:'#38546c', M:'#527998', C:'#82b6cb', I:'#c4eef5',
  X:'#835431', L:'#bd7939', O:'#e9a953', P:'#ffdc88', U:'#582f26'
};
function stamp(ctx,rows,x,y,flip=false) {
  for(let j=0;j<rows.length;j++){
    const row=rows[j];
    for(let i=0;i<row.length;i++){
      const ink=palette[row[i]];
      if(!ink)continue;
      ctx.fillStyle=ink;
      ctx.fillRect(x+(flip?row.length-1-i:i),y+j,1,1);
    }
  }
}
function oval(ctx,x,y,a,b,color){
  ctx.fillStyle=color;
  for(let j=-b;j<=b;j++){
    const w=Math.round(a*Math.sqrt(1-j*j/(b*b)));
    ctx.fillRect(x-w,y+j,2*w+1,1);
  }
}

const stone=[
  '....#######....',
  '..##ICCMMMM##..',
  '.#IICCCMMMDVD#.',
  '.#CCMMMDDDVVD#.',
  '#MMMDDDMMVVVVK#',
  '#DDDDDVVVVVVKK#',
  '#DVVVVVKKKKKKK#',
  '.##VKKKKKKKK##.',
  '...#########...'
];
const cut=[
  '....#####....',
  '..##PPPOO##..',
  '.#PPOLLLLOO#.',
  '.#POXOOOPLO#.',
  '#POXOPPOXLOX#',
  '#POLPXLOXOOX#',
  '#OOLOXPOLOOX#',
  '#OOLLOOLXOLU#',
  '#LOLXXXLXLLU#',
  '.#LOOOLLXLU#.',
  '.#XLLLLLXUU#.',
  '..##XXXUU##..',
  '....#####....'
];
function log(ctx,x,y,offset) {
  // Stagger bark ridges and cut ends on each log.
  // Lay down the rear cap, then trace the bark lengthwise up to that cap.
  oval(ctx,x+9,y-5,6,6,outline);
  const bark=[[-4,-6,outline],[-3,-6,outline],[-2,-6,outline],[-2,-5,'#ffcc76'],
    [0,-5,'#bf7a40'],[2,-5,'#aa572e'],[3,-4,'#d87c39'],[4,-4,'#824026'],
    [4,-3,'#5e3027'],[5,-2,'#854029'],[5,-1,'#61312c'],[5,0,'#542732'],
    [5,1,'#7d3925'],[5,2,'#4a2630'],[4,3,brown],[4,4,brown],[4,5,outline],[2,6,outline]];
  for(const [a,b,color] of bark)for(let i=0;i<10;i++){
    const notch=(2*b+i+offset*3+24)%7===0;
    ctx.fillStyle=notch&&b>-6&&b<3?'#562a24':color;
    ctx.fillRect(x+i+a,y-Math.floor(i*.56)+b,2,1);
  }
  stamp(ctx,cut,x-6,y-6,offset%2===0);
  ctx.fillStyle='#63321e';
  ctx.fillRect(x+offset%3-2,y-5,1,offset%2+2);
}
export function makeCamp() {
  const layer=document.createElement('canvas');
  layer.width=W;layer.height=H;
  const ctx=layer.getContext('2d');
  ctx.imageSmoothingEnabled=false;
  oval(ctx,144,123,51,13,'#020c18ac');
  oval(ctx,144,118,43,11,'#0c111c');
  for(const [x,y,flip] of [[108,107],[120,103],[133,102],[147,102],[161,104],[171,108,1],[101,112,1],[176,114]]){
    stamp(ctx,stone,x,y,flip);
  }
  oval(ctx,144,118,32,7,'#341e25');
  ctx.fillStyle='#a25632';
  for(let k=0;k<32;k++){
    const x=114+((k*17)%55),y=116+((k*13)%9);
    ctx.fillRect(x,y,2+k%4,1);
  }
  log(ctx,124,115,3);log(ctx,139,115,2);log(ctx,154,115,1);
  log(ctx,132,103,2);log(ctx,147,104,3);log(ctx,140,92,1);
  for(const [x,y,flip] of [[99,118,1],[173,120],[107,123],[162,125,1],[120,126,1],[150,128],[134,128,1]]){
    stamp(ctx,stone,x,y,flip);
  }
  return layer;
}

const flint=[
  '.......#########......',
  '.....##IICCCCCCM##....',
  '...##ICCCMMMDMMVVD#...',
  '..#ICMMMDDDVVDDDVV#...',
  '.#CCDDDDVVMMMMDDDDV#..',
  '.#MDVVVMMMDDDMMDDVVV#.',
  '#IDMMMMDDDDDDDDCMDDMI#',
  '#DDDDDVVVVMMMMMMCCII#.',
  '#VVVKKKKVVDDDMMMDV##..',
  '.#VVKKKKKKVVVVDD##....',
  '..###KKKKKKKKK##......',
  '.....#########........'
];
const steel=[
  '..............######.',
  '............##IIIIIC#',
  '...........#YAICMMMC#',
  '.........##YAARMDVDM#',
  '........#IYAARBDVVD#.',
  '......##IC#YRB#DD##..',
  '.....#ICMMV##V###....',
  '...##ICMMVV###.......',
  '..#ICMMDV##..........',
  '.#ICMDV##............',
  '#ICMDV#..............',
  '#IMDV#...............',
  '#MDV#...####.........',
  '.#MVV###IMM#.........',
  '..#MMMMDVV#..........',
  '...#######...........'
];
export function strikeTools(ctx,phase,opacity,hot){
  const swing=Math.min(1,phase/.36);
  const kick=Math.max(0,(phase-.36)/.64);
  ctx.save();
  ctx.globalAlpha=Math.min(1,opacity*1.5);
  stamp(ctx,flint,121-Math.round(2*kick),69+Math.round(2*kick));
  stamp(ctx,steel,142+Math.round(7*(1-swing)+6*kick),64+Math.round(-13*(1-swing)+10*kick));
  if(hot>.24){
    const size=Math.ceil(hot*6);
    ctx.fillStyle='#ff982a';ctx.fillRect(140,73,5,5);
    ctx.fillStyle='#fff6ac';ctx.fillRect(142-size,75,2*size+1,1);ctx.fillRect(142,75-size,1,2*size+1);
    ctx.fillStyle='white';ctx.fillRect(141,74,3,3);
  }
  ctx.restore();
}
