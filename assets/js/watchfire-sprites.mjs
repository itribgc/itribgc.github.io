// All coordinates here are relative to the soil where the sword is buried.
// The visible steel narrows as it reaches the ground.
const {sin, cos, min, max, abs, exp, PI} = Math;
const clamp = n => min(1,max(0,n));
const halfBlade=8, bevel=5;
// The guard is just above the first exposed steel. The portrait animation
// is scaled around the foot of the blade by the same ratio as the painting.
export const steelTop=-192;
const fireRadius=195;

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
  const portrait=image.naturalWidth===1024;
  const half=portrait ? 512 : 576;
  map.width=2*half;
  map.height=700;
  const ctx=map.getContext('2d',{willReadFrequently:true});
  if (!ctx) return null;
  ctx.drawImage(image,image.naturalWidth/2-half,bed-450,map.width,map.height,0,0,map.width,map.height);
  const pixels=ctx.getImageData(0,0,map.width,map.height);
  const rgba=pixels.data;
  // The companions sit closer together on the portrait plate. Isolate the
  // inward-facing linework on the helmets, sleeves and bowl from the night sky.
  const scale=portrait ? .75 : 1;
  const swordScale=portrait ? .85 : 1;
  let n=0;
  for(let y=-450;y<250;y++){
    const bounce=clamp(1-((y/scale+116)/205)**2);
    for(let x=-half;x<half;x++,n+=4){
      const edge=abs(x);
      const tone=(rgba[n]*.55+rgba[n+1]*.45)*(portrait ? .78 : .92);
      const reflect=clamp((tone-5)/74);
      const ground=clamp((y+66)/47)*clamp(1-(x/half)**2-(y/248)**2)**2;
      const side=edge/scale;
      const front=(x<0?231:251)+max(0,-y/scale-60)*.30;
      const camp=bounce*clamp((side-front+24)/34)*clamp(((x<0?540:437)-side)/86)
        *clamp((tone-18)/18);
      const blade=clamp((halfBlade*swordScale-edge)/2)*clamp((y-steelTop*swordScale+9)/14);
      // Above the steel, only warm bronze should reflect the fire. Leave the
      // moonlit gaps under the curved guard untouched.
      const bronze=clamp((rgba[n]-rgba[n+2])/21)*clamp((tone-32)/48)
        *clamp((38*swordScale-edge)/5)*clamp((-y/swordScale+steelTop)/24);
      const metal=max(bronze,blade)*clamp(1-((y/swordScale+18)/335)**2)**2;
      const power=max(ground,camp,metal*clamp(-y/18));
      rgba[n]=255;
      rgba[n+1]=96+reflect*105;
      rgba[n+2]=27+reflect*81;
      rgba[n+3]=255*power*(.02+1.46*reflect);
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
  const w=field.width=294, h=field.height=256;
  const brush=field.getContext('2d');
  if(!brush)return null;
  const pixels=brush.createImageData(w,h);
  const noise=turbulence();
  return function render(t,light,power) {
    const rgba=pixels.data;
    const strength=.815+.185*light;
    for(let j=0;j<h;j++){
      const y=1-j/h;
      const rise=y*3.46-t*2.05;
      const wind=y*(.079*sin(t*4.3-y*8.2)+.102*noise(12,rise*.81));
      const width=.81-.51*y;
      for(let i=0;i<w;i++){
        const n=(j*w+i)*4;
        const x=2*i/w-1;
        rgba[n+3]=0;
        if(abs(x)>width+.26)continue;
        const curl=noise(x*3.4,rise*.78);
        const u=x+wind+(.060+.106*y)*curl;
        const roll=noise(u*8.9+23,rise*1.26-t*.25);
        const v=u+(.032+.025*y)*roll;
        const tongue=noise(v*17.3-1.85*curl,rise*1.6-t*.23);
        const eddies=.222*roll+.116*tongue+.103*curl;
        const bed=y-.036-.125*x*x-.027*roll;
        // High flames pass behind the steel. Only short flames from the near
        // half of the fire bed can cover the lower blade.
        const blade=clamp(halfBlade+.75-abs(x)*fireRadius*power);
        const behind=blade*clamp((y-.176+.036*roll+.052*curl)*4.7);
        const heat=strength-1.19*y-abs(v)*(1.55-.47*y)+eddies*(.76+.54*y);
        const alpha=clamp(heat*24)*clamp(bed*70)*clamp((1-y)*17)*clamp((.91-abs(x))*10)*(1-behind);
        if(alpha<=0)continue;
        // Three colour breaks hold the hand-inked shapes as the plume curls.
        const hot=heat+.038*(1-y);
        const gold=clamp((hot-.09)*20),lemon=clamp((hot-.293)*16),core=clamp((hot-.61)*17);
        rgba[n]=248+7*gold;
        rgba[n+1]=83+79*gold+57*lemon+34*core;
        rgba[n+2]=29+21*gold+48*lemon+99*core;
        rgba[n+3]=alpha*(182+73*gold);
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
    const x=(k*103%271)-135;
    const y=34-.00077*x*x+sin(k*13.2)*6+cos(8*k)*4;
    const pulse=.5+.5*sin(t*(3+k%4)+k);
    ctx.save();
    ctx.translate(x,y);
    ctx.rotate(.49*sin(k*39));
    ctx.scale((k%3 ? 1 : -1)*(.20+k%7*.108),.24+k%5*.14);
    ctx.globalAlpha=power*.52;
    ctx.translate(1,4);
    ctx.fillStyle='#170e16';
    ctx.fill(coal);
    ctx.translate(-1,-4);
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
  glow(ctx,0,-82,345,314,'#ff8541',.39*light);
  glow(ctx,0,-69,243,221,'#ff9e39',.44*light);
  glow(ctx,0,16,220,55,'#f46f19',.82*light);
  ctx.globalAlpha=power;
  const edge=ctx.createLinearGradient(0,steelTop,0,0);
  edge.addColorStop(0,'#ffc97d00');
  edge.addColorStop(.6,'#ffaf46da');
  edge.addColorStop(1,'#fff9cb');
  ctx.fillStyle=edge;
  for(const x of [-bevel,bevel])ctx.fillRect(x-1,steelTop,2,-steelTop-20);
  const base=39, radius=fireRadius*power;
  const height=base-steelTop*power;
  ctx.drawImage(render(t,light,power),-radius,base-height,2*radius,height);
  ctx.globalCompositeOperation='lighter';
  glow(ctx,0,-58,178,157,'#ff8723',.23*light);
  glow(ctx,0,-4,131,70,'#ffe697',.20*light);
  ctx.globalCompositeOperation='source-over';
  cinders(ctx,t,power,light);
  ctx.restore();
}

// Strike the exposed steel below the bronze collar and above the soil.
const glint=new Path2D('M0 -25Q2 -3 18 0Q2 2 0 25Q-2 3 -18 0Q-2 -2 0 -25Z');

export function bladeSpark(previousY) {
  const top=steelTop+24, span=-32-top, step=46;
  // Advance a random distance along the blade so adjacent strikes read
  // as separate flashes, even on narrow screens.
  const y=previousY==null ? top+Math.random()*span :
    top+(previousY-top+step+Math.random()*(span-2*step))%span;
  const x=(Math.random()*2-1)*4;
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
  ctx.rect(-190,steelTop,380,-steelTop);
  ctx.clip();
  // A small reflection follows this strike, separate from the light cast
  // on the stones. The metal picks up a narrow streak along each bevel.
  const radius=min(90,y-steelTop,-y);
  glow(ctx,x,y,1.35*radius,radius,'#ff7922',.42*flash);
  for(const edge of [-bevel,bevel]){
    glow(ctx,edge,y,2,radius,'#ffe490',flash*(1-abs(edge-x)/28));
  }
  glow(ctx,x,y,55,min(44,radius),'#ff9825',.92*flash);
  glow(ctx,x,y,24,20,'#ffe886',flash);
  ctx.save();
  ctx.translate(x,y);
  ctx.rotate(x*.04);
  const scale=.34+.6*flash;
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
    const fade=clamp(t/.035)*clamp((ray.life-t)*6)*clamp((py-steelTop)/22)*clamp(-py/22);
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
