// Draw the campfire and flint on an integer grid. The forest beneath stays full resolution.
import {W,H,makeCamp,strikeTools} from './watchfire-sprites.mjs?v=pixel2';
const {sin, cos, floor, max, min, abs, exp} = Math;
const clamp = t => min(1, max(0, t));
const random = (a,b) => a + Math.random() * (b-a);
const smooth = t => t*t*(3-2*t);


function turbulence() {
  const grid = Float32Array.from({length:128*128}, () => Math.random() - .5);
  return (x,y) => {
    const i = floor(x), j = floor(y), a = smooth(x-i), b = smooth(y-j);
    const p = i&127, q = (i+1)&127, r = (j&127)*128, s = ((j+1)&127)*128;
    return (grid[r+p]*(1-a) + grid[r+q]*a)*(1-b) + (grid[s+p]*(1-a) + grid[s+q]*a)*b;
  };
}

function makeFire() {
  const field = document.createElement('canvas');
  const w = field.width = 64, h = field.height = 72;
  const brush = field.getContext('2d');
  const pixels = brush.createImageData(w,h), rgba = pixels.data;
  const noise = turbulence();

  // Layers travel upwards at different speeds. Narrow hot cores mix with
  // cooler moving air, leaving transparent gaps between the tongues of fire.
  function paint(t) {
    let p = 0;
    for (let j=0;j<h;j++) {
      const y = 1-j/h;
      const wind = sin(6*y-t*2.7)*.09*y + .19*noise(4.2*y-1.75*t,6)*y;
      const rise = y*6 - t*3.3;
      const width = .61 - .42*y;
      for (let i=0;i<w;i++,p+=4) {
        const x = 2*i/w-1;
        const eddy = noise(x*4,rise);
        const u = x-wind+eddy*(.13+.39*y);
        if (abs(u)>width+.26) { rgba[p+3]=0; continue; }
        const a = noise(u*6+15,rise*.71+25);
        const b = noise(u*15-13*eddy, rise*1.48-t);
        const c = noise(u*33+4*b,rise*3.5-t*.3);
        const core = 1-abs(u)/width;
        const fuel = 1.01 - y*1.35 - .93 * (1-core) + .09*sin(17*u + rise);
        const heat = fuel + (.85*a+.37*b+.145*c+.35*eddy) * (.65+.56*y);
        const face = clamp((y - .008 - .14*abs(x) - .046*eddy)*10);
        const alpha = clamp(heat*4.2+.26) * face * clamp((1-y)*17);
        if (alpha < .2) { rgba[p+3]=0;continue; }
        // Five fixed hues with a hard silhouette, like an indexed sprite.
        const band=heat<.1?0:heat<.25?1:heat<.42?2:heat<.62?3:4;
        rgba[p] = [207,251,255,255,255][band];
        rgba[p+1] = [43,84,144,205,245][band];
        rgba[p+2] = [22,16,23,53,150][band];
        rgba[p+3] = band===0?213:255;
      }
    }
    brush.putImageData(pixels,0,0);
    return field;
  }
  return paint;
}

function halo(ctx, x, y, w, h, color, opacity) {
  if (opacity <= 0) return;
  ctx.save();
  ctx.globalAlpha = clamp(opacity);
  ctx.translate(x,y);
  ctx.scale(w,h);
  const glow = ctx.createRadialGradient(0,0,0,0,0,1);
  glow.addColorStop(0,color);
  glow.addColorStop(1,'rgba(250,89,9,0)');
  ctx.fillStyle=glow;
  ctx.fillRect(-1,-1,2,2);
  ctx.restore();
}

export function startScene(scene, reduced) {
  const canvas=scene.querySelector('canvas');
  const ctx=canvas.getContext('2d');
  if (!ctx) return null;
  canvas.width=W;canvas.height=H;
  ctx.imageSmoothingEnabled=false;
  const camp=makeCamp();
  // Draw immediately, including on idle screens where no animation frame runs.
  ctx.drawImage(camp,0,0);
  const paint=makeFire();
  const motes=[];
  let frame=0, last=0, hit=-Infinity, nextHit=false, contact=false;
  let lit=false, start=0, end=0, stopped=false, dimTimer;
  const motionOff=()=>reduced.matches;

  function spark(burning) {
    const vx=random(-220,220);
    motes.push(burning ?
      {x:random(655,870),y:random(422,573),vx:vx*.23,vy:random(-260,-90),life:random(.62,1.75),size:random(1.7,4.3),hot:true} :
      {x:768+random(-6,6),y:396,vx:vx*1.5,vy:random(-230,206),life:random(.26,.79),size:random(1.9,4.8),hot:false});
  }
  function particles(dt,t) {
    ctx.save();
    for (let i=motes.length-1;i>=0;i--) {
      const m=motes[i];
      m.life-=dt;
      if (m.life<=0||m.y>635) { motes.splice(i,1); continue; }
      m.vy+=(m.hot?-16:780)*dt;
      m.vx+=m.hot?sin(9*t+i)*4:-m.vx*dt*1.25;
      m.x+=m.vx*dt;
      m.y+=m.vy*dt;
      const x=Math.round(m.x*W/1536),y=Math.round(m.y*H/1024);
      ctx.globalAlpha=clamp(m.life*4);
      ctx.fillStyle=m.hot?'#ff7e13':'#ffb836';
      ctx.fillRect(x,y,1,1);
      if(!m.hot)ctx.fillRect(x-Math.sign(m.vx),y-Math.sign(m.vy),1,1);
      if(m.size>3.3){ctx.fillStyle='#fff28b';ctx.fillRect(x,y-1,1,1);}
    }
    ctx.restore();
  }
  function flame(t,brightness) {
    const flicker=.92+.045*sin(t*13)+.028*cos(t*19)+.029*sin(5*t);
    const power=brightness*flicker;
    const height=Math.round(72*(.32+power*.68));
    const fire=paint(t);
    ctx.save();
    ctx.globalCompositeOperation='lighter';
    halo(ctx,144,86,73,66,'#d7470b',power*.51);
    halo(ctx,144,117,78,19,'#fd690a',power*.33);
    ctx.globalCompositeOperation='source-over';
    ctx.globalAlpha=brightness;
    ctx.drawImage(fire,99,105-height,90,height);
    // Licks of flame in the gaps leave the front faces of the wood legible.
    for(const [x,scale,w] of [[121,.34,22],[139,.56,29],[154,.41,23],[168,.33,18]]){
      const h=Math.round(height*(scale+.08*sin(t*7+x)));
      ctx.save();
      ctx.translate(x,121);
      if(x<144)ctx.scale(-1,1);
      ctx.globalAlpha=brightness;
      ctx.drawImage(fire,-floor(w/2),-h,w,h);
      ctx.restore();
    }
    ctx.restore();
    return power*.86;
  }
  const schedule=()=>{
    if (!frame&&!stopped&&!document.hidden) frame=requestAnimationFrame(draw);
  };
  function draw(now) {
    frame=0;
    if (stopped||document.hidden) return;
    const still=motionOff();
    if (!still && now-last<23) { schedule(); return; }
    const dt=min(.056, (now-last)/1000);
    last=now;
    ctx.clearRect(0,0,W,H);
    ctx.drawImage(camp,0,0);
    const t=still?1.4:now/1000;
    let light=0;
    if (nextHit && now-hit>=420) { hit=now; nextHit=false; contact=false; }
    if (!lit && now-hit<630) {
      const phase=(now-hit)/550;
      const pulse=still ? .28 : exp(-max(0,phase-.36)*7)*clamp((phase-.25)*11);
      light=pulse*.8;
      if (!still && phase>=.36&&!contact) {
        for(let i=0;i<33;i++)spark(false);
        contact=true;
      }
      if (!still) {
        halo(ctx,142,100,46,34,'#ff9d2d',pulse*.59);
        halo(ctx,142,75,22,22,'#fff0be',pulse*.8);
      }
      strikeTools(ctx,still ? .36 : phase,still ? 1 : clamp((1-phase)*4),pulse);
    }
    if (lit || now<end) {
      const power=lit?(still?1:smooth(clamp((now-start)/560))):clamp((end-now)/300);
      light=flame(t,power);
      if (!still && lit && Math.random()<.69 && motes.length<55) spark(true);
    }
    if (!still&&motes.length) particles(dt,t);
    scene.style.setProperty('--light', String(light));
    if (!still && (lit || nextHit || now<end || now-hit<630 || motes.length)) schedule();
  }
  function resume() {
    if (document.hidden) {
      cancelAnimationFrame(frame);frame=0;
    } else schedule();
  }
  document.addEventListener('visibilitychange', resume);
  reduced.addEventListener?.('change', resume);
  return {
    strike(){
      if (stopped || lit) return;
      nextHit=true;
      if (motionOff()) {
        hit=-Infinity;
        clearTimeout(dimTimer);
        dimTimer=setTimeout(()=>{hit=-Infinity;schedule();},700);
      }
      schedule();
    },
    light() {
      lit=true; start=performance.now();
      hit=-Infinity;nextHit=false;
      schedule();
    },
    putOut() {
      end=lit&&!motionOff()?performance.now()+300:0;
      lit=false; nextHit=false; hit=-Infinity;
      schedule();
    },
    destroy() {
      stopped=true;
      clearTimeout(dimTimer);
      cancelAnimationFrame(frame);
      document.removeEventListener('visibilitychange',resume);
      reduced.removeEventListener?.('change',resume);
      motes.length=0;
    }
  };
}
