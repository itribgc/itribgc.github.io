// All coordinates here are relative to the soil where the sword is buried.
// Both paintings have the same blade width and guard, but different horizons.
const {sin, cos, min, max, abs, exp, PI} = Math;
const clamp = n => min(1,max(0,n));

export function glow(ctx,x,y,rx,ry,color,alpha) {
  if (alpha<=0) return;
  ctx.save();
  ctx.translate(x,y);
  ctx.scale(rx,ry);
  ctx.globalAlpha *= clamp(alpha);
  const light = ctx.createRadialGradient(0,0,0,0,0,1);
  light.addColorStop(0,color);
  light.addColorStop(1,color+'00');
  ctx.fillStyle=light;
  ctx.fillRect(-1,-1,2,2);
  ctx.restore();
}

// Sample only the nearby painted surfaces once, on image load. Preserve the
// black ink in cracks and shadows. Pale stone facets and steel catch more light.
// The animation then needs only one opacity change to relight these surfaces.
export function reflectedLight(image,bed) {
  const map=document.createElement('canvas');
  map.width=1024;
  map.height=700;
  const ctx=map.getContext('2d',{willReadFrequently:true});
  if (!ctx) return null;
  ctx.drawImage(image,image.naturalWidth/2-512,bed-450,1024,700,0,0,1024,700);
  const pixels=ctx.getImageData(0,0,map.width,map.height);
  const rgba=pixels.data;
  let n=0;
  for(let y=-450;y<250;y++){
    for(let x=-512;x<512;x++,n+=4){
      const edge=abs(x);
      const tone=rgba[n]*.55+rgba[n+1]*.45;
      const reflect=clamp((tone-7)/109);
      const ground=clamp((y+96)/37)*clamp(1-(x/512)**2-(y/248)**2)**2;
      const blade=clamp((38-edge)/4)*clamp((y+349)/72);
      // Only the bright inlay on the guard catches the light above the blade.
      const silver=clamp((tone-113)/55)*clamp((105-edge)/8);
      const metal=max(silver,blade)*clamp(1-((y+18)/439)**2)**2;
      const power=max(ground,metal*clamp(-y/18));
      rgba[n]=255;
      rgba[n+1]=80+reflect*116;
      rgba[n+2]=18+reflect*69;
      rgba[n+3]=255*power*(.035+1.32*reflect);
    }
  }
  ctx.putImageData(pixels,0,0);
  return map;
}

// Interpolated noise travels upwards at different scales: the largest curls
// bend the plume, smaller vortices tear off tongues and glowing wisps.
function turbulence() {
  const table=Float32Array.from({length:128*128},()=>Math.random()*2-1);
  return (x,y)=>{
    const i=Math.floor(x),j=Math.floor(y);
    let a=x-i,b=y-j;
    a*=a*(3-2*a);
    b*=b*(3-2*b);
    const x0=i&127,x1=(i+1)&127,y0=(j&127)*128,y1=((j+1)&127)*128;
    return (table[y0+x0]*(1-a)+table[y0+x1]*a)*(1-b)
      +(table[y1+x0]*(1-a)+table[y1+x1]*a)*b;
  };
}

export function createFlame() {
  // Only a small patch contains combustion. Render at the size of the flame
  // instead of evaluating the field across a full phone or desktop display.
  const field=document.createElement('canvas');
  const w=field.width=258, h=field.height=224;
  const brush=field.getContext('2d');
  if(!brush)return null;
  const pixels=brush.createImageData(w,h);
  const noise=turbulence();
  return function render(t,light,power) {
    const rgba=pixels.data;
    const strength=.77+.23*light;
    for(let j=0;j<h;j++){
      const y=1-j/h;
      const rise=y*4.4-t*2.45;
      const wind=y*(.05*sin(t*3.4-y*6)+.12*noise(12,rise*.81));
      const width=.81-.51*y;
      for(let i=0;i<w;i++){
        const n=(j*w+i)*4;
        const x=2*i/w-1;
        rgba[n+3]=0;
        if(abs(x)>width+.26)continue;
        const curl=noise(x*3.3,rise);
        const u=x+wind+(.092+.19*y)*curl;
        const roll=noise(u*6.7+23,rise*1.33-t*.36);
        const v=u+(.042+.024*y)*roll;
        const tongue=noise(v*11.8-3.1*curl,rise*1.81-t*.23);
        const detail=noise(v*25+1.9*roll,rise*3.5);
        const eddies=.21*roll+.155*tongue+.068*detail+.15*curl;
        const bed=y-.045-.153*x*x-.045*roll-.05*detail;
        // High flames pass behind the steel. Only short flames from the near
        // half of the fire bed can cover the lower blade.
        const inFront=abs(x)*239*power<37;
        const lift=y*(inFront ? 2.12 : 1.25);
        const heat=strength-lift-abs(v)*(1.11-.35*y)+eddies*(.76+.54*y);
        const alpha=clamp(heat*13)*clamp(bed*20)*clamp((1-y)*17)*clamp((.91-abs(x))*10);
        if(alpha<=0)continue;
        const hot=heat+.083*(1-y);
        rgba[n]=255;
        rgba[n+1]=51+98*clamp(hot*4.1)+86*clamp((hot-.31)*4.9)+20*clamp((hot-.62)*4);
        rgba[n+2]=20+50*clamp((hot-.26)*4)+134*clamp((hot-.54)*4.1)+45*clamp((hot-.87)*7);
        rgba[n+3]=alpha*255;
      }
    }
    brush.putImageData(pixels,0,0);
    return field;
  };
}

// A broken crescent of coals occludes the base. The silhouettes stay put
// while fine red seams between them brighten and cool independently.
const coal=new Path2D('M-16 4L-11 -6L-1 -10L13 -5L18 2L11 7L-6 8Z');
const crust=new Path2D('M-16 5L-11 -3L-5 -6L7 -5L-1 1L11 -3L17 2L11 7L-6 8Z');
function cinders(ctx,t,power,light) {
  for(let k=0;k<49;k++){
    const x=(k*137%391)-195;
    const y=33-.00079*x*x+sin(k*13.2)*11+cos(8*k)*6;
    const pulse=.5+.5*sin(t*(3+k%4)+k);
    ctx.save();
    ctx.translate(x,y);
    ctx.rotate(.49*sin(k*39));
    ctx.scale((k%3 ? 1 : -1)*(.20+k%7*.108),.24+k%5*.14);
    ctx.globalAlpha=power;
    ctx.fillStyle=pulse>.77?'#ffbc47':'#c44a15';
    ctx.fill(coal);
    ctx.fillStyle=k%4?'#34141c':'#682014';
    ctx.fill(crust);
    ctx.fillStyle='#ff4a0c';
    ctx.globalAlpha=power*(.12+.7*pulse*light);
    ctx.fill(crust);
    ctx.restore();
  }
}

export function paintFire(ctx,t,power,light,render) {
  ctx.save();
  // A low bed of red coals. Behind, the taller flame is occluded by the sword.
  glow(ctx,0,-87,384,332,'#fc5c19',.44*light);
  glow(ctx,0,-65,279,209,'#ff9218',.55*light);
  glow(ctx,0,9,256,58,'#f44507',.97*light);
  ctx.globalAlpha=power;
  const edge=ctx.createLinearGradient(0,-347,0,0);
  edge.addColorStop(0,'#ffc97d00');
  edge.addColorStop(.6,'#ffaf46da');
  edge.addColorStop(1,'#fff9cb');
  ctx.fillStyle=edge;
  ctx.fillRect(-35,-337,4,319);
  ctx.fillRect(31,-337,4,319);
  const height=383*(.18+.82*power);
  ctx.drawImage(render(t,light,power),-239*power,48-height,478*power,height);
  ctx.globalCompositeOperation='lighter';
  glow(ctx,0,-65,234,163,'#ff791f',.30*light);
  glow(ctx,0,-5,174,76,'#ffe697',.36*light);
  ctx.globalCompositeOperation='source-over';
  cinders(ctx,t,power,light);
  ctx.restore();
}

// The guard ends about 320 px above the soil in both illustrations. Keep a
// margin at each end, even for the rays travelling up from a high strike.
const glint=new Path2D('M0 -25Q2 -3 18 0Q2 2 0 25Q-2 3 -18 0Q-2 -2 0 -25Z');

export function bladeSpark(previousY) {
  const top=-278, span=232;
  // Advance a random distance along the blade so adjacent strikes read
  // as separate flashes, even on narrow screens.
  const y=previousY==null ? top+Math.random()*span :
    top+(previousY-top+64+Math.random()*(span-128))%span;
  const x=Math.random()*60-30;
  const rays=Array.from({length:12},(_,i)=>{
    const a=(i+Math.random())*2*PI/12;
    const speed=165+Math.random()*330;
    return {vx:cos(a)*speed, vy:sin(a)*speed*.78-36,
      life:.23+Math.random()*.30, r:1.4+Math.random()*2.8};
  });
  return {x,y,rays};
}

export function paintBladeSpark(ctx,point,t,flash) {
  const {x,y,rays}=point;
  ctx.save();
  ctx.beginPath();
  ctx.rect(-190,-314,380,314);
  ctx.clip();
  // A small reflection follows this strike, separate from the light cast
  // on the stones. The metal picks up a narrow streak along each bevel.
  const radius=min(114,y+314,-y);
  glow(ctx,x,y,1.35*radius,radius,'#ff7922',.42*flash);
  for(const edge of [-33,33]){
    glow(ctx,edge,y,4,radius,'#ffe490',flash*(1-abs(edge-x)/82));
  }
  glow(ctx,x,y,55,min(44,radius),'#ff9825',.92*flash);
  glow(ctx,x,y,24,20,'#ffe886',flash);
  ctx.save();
  ctx.translate(x,y);
  ctx.rotate(x*.006);
  const scale=.42+.72*flash;
  ctx.scale(scale,scale);
  ctx.globalAlpha=clamp(flash*1.8);
  ctx.fillStyle='#fffde0';
  ctx.fill(glint);
  ctx.restore();
  ctx.lineCap='round';
  // Small flecks slow down quickly in air, then fall as they cool.
  const drag=exp(-3.6*t), travel=(1-drag)/3.6;
  for(const ray of rays){
    if(t>=ray.life)continue;
    const px=x+travel*ray.vx, py=y+travel*ray.vy+318*t*t;
    const fade=clamp(t/.035)*clamp((ray.life-t)*6)*clamp((py+313)/22)*clamp(-py/22);
    if(!fade)continue;
    const trail=min(t,.038*fade);
    ctx.globalAlpha=fade;
    glow(ctx,px,py,ray.r*3,ray.r*3,'#ff7621',.59);
    ctx.strokeStyle=t<ray.life*.48?'#fff1a5':'#ff8f29';
    ctx.lineWidth=ray.r*fade;
    ctx.beginPath();
    ctx.moveTo(px,py);
    ctx.lineTo(px-ray.vx*drag*trail,py-(ray.vy*drag+636*t)*trail);
    ctx.stroke();
  }
  ctx.restore();
}
