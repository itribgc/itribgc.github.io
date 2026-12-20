// All artwork coordinates are in the original 1536 × 1024 illustration.
// A small moving heat field produces the flame. No video or external engine.
const {sin, cos, floor, max, min, abs, exp} = Math;
const clamp = t => min(1, max(0, t));
const random = (a,b) => a + Math.random() * (b-a);
const smooth = t => t*t*(3-2*t);
const path = d => new Path2D(d);

function turbulence() {
  const grid = Float32Array.from({length:128*128}, () => Math.random() - .5);
  return (x,y) => {
    const i = floor(x), j = floor(y), a = smooth(x-i), b = smooth(y-j);
    const p = i&127, q = (i+1)&127, r = (j&127)*128, s = ((j+1)&127)*128;
    return (grid[r+p]*(1-a) + grid[r+q]*a)*(1-b) + (grid[s+p]*(1-a) + grid[s+q]*a)*b;
  };
}

function makeFire(compact) {
  const field = document.createElement('canvas');
  const w = field.width = compact ? 150 : 214, h = field.height = compact ? 176 : 252;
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
        if (alpha < .006) { rgba[p+3]=0; continue; }
        rgba[p] = 254;
        rgba[p+1] = 63+min(1,max(0,heat*1.57))*191;
        rgba[p+2] = 6+clamp((heat-.36)*1.68)*186;
        rgba[p+3] = alpha*248;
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

const flint = path('M-91-18 -60-40 -14-34 2-6 -7 8 -42 24 -77 15 -96 1Z');
const striker = path('M0 0Q-4-5 4-13L61-49Q81-64 94-51Q104-42 97-29L83-22Q91-39 77-38L28-9Q20 0 32 4L39 3Q32 18 14 14Q4 10 0 0Z');
const facets = [
  ['#98b6c3','M-91-18 -60-40 -35-34 -65-18Z'],
  ['#678798','M-64-18 -35-34 -14-34 -32-13Z'],
  ['#344e63','M-32-13 -14-34 2-6 -21 0Z'],
  ['#446078','M-91-18 -64-18 -67 4 -96 1Z'],
  ['#7893a0','M-64-18 -32-13 -21 0 -67 4Z'],
  ['#2b4156','M-77 15 -67 4 -21 0 -42 24Z'],
  ['#182a40','M-42 24 -21 0 2-6 -7 8Z']
].map(([color,d])=>[color,path(d)]);

function tools(ctx,phase,opacity,hot) {
  ctx.save();
  ctx.translate(768,402);
  ctx.globalAlpha=opacity;
  ctx.lineJoin='round';
  ctx.lineCap='round';
  const approach = smooth(clamp(phase/.36));
  const recoil = smooth(clamp((phase-.36)/.64));
  ctx.save();
  ctx.translate(6*(approach-1)-11*recoil,5*recoil);
  ctx.rotate(-.06+.15*recoil);
  ctx.lineWidth=6;
  ctx.strokeStyle='#122338';
  ctx.stroke(flint);
  for (const [color,face] of facets) {
    ctx.fillStyle=color;
    ctx.fill(face);
  }
  ctx.strokeStyle='#d9f3fc';
  ctx.lineWidth=2.6;
  ctx.stroke(path('M-91-18 -60-40 -14-34 2-6 -21 0 -35-12'));
  ctx.strokeStyle='#afcdd7';
  ctx.lineWidth=1.6;
  ctx.stroke(path('M-64-18 -32-13 -14-34M-96 1 -67 4 -51 12'));
  ctx.restore();

  // A curved steel follows a short arc across the bevel and kicks back.
  ctx.translate(34*(1-approach)+22*recoil, -72*(1-approach)+47*recoil-6);
  ctx.rotate(-.29+.29*approach+.23*recoil);
  const metal = ctx.createLinearGradient(30,-45,55,4);
  for (const [stop,color] of [[0,'#7593a8'],[.31,'#e1f9ff'],[.46,'#a9c7d5'],[.6,'#536576'],[.9,'#224055'],[1,'#abcada']]) metal.addColorStop(stop,color);
  ctx.fillStyle=metal;
  ctx.strokeStyle='#0e2636';
  ctx.lineWidth=6;
  ctx.stroke(striker);
  ctx.fill(striker);
  ctx.strokeStyle='#f5ffff';
  ctx.lineWidth=2.5;
  ctx.stroke(path('M1 -4 Q-2 -7 6 -13L65-51Q83-62 93-50'));
  ctx.strokeStyle='#a86533';
  ctx.lineWidth=6;
  for(let k=0;k<4;k++) {
    const x=43+6*k,y=-37-k*3.7;
    ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+8,y+14);ctx.stroke();
  }
  ctx.restore();
  if (hot) halo(ctx,768,397,113,102,'#fffad0',hot);
}

export function startScene(scene, reduced) {
  const canvas=scene.querySelector('canvas');
  const ctx=canvas.getContext('2d');
  if (!ctx) return null;
  const compact=matchMedia('(max-width: 680px)').matches;
  canvas.width=compact?960:1536;
  canvas.height=compact?640:1024;
  ctx.scale(canvas.width/1536,canvas.height/1024);
  const paint=makeFire(compact);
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
    ctx.lineCap='round';
    ctx.globalCompositeOperation='lighter';
    for (let i=motes.length-1;i>=0;i--) {
      const m=motes[i];
      m.life-=dt;
      if (m.life<=0||m.y>635) { motes.splice(i,1); continue; }
      m.vy+=(m.hot?-16:780)*dt;
      m.vx+=m.hot?sin(9*t+i)*4:-m.vx*dt*1.25;
      m.x+=m.vx*dt;
      m.y+=m.vy*dt;
      const tail=m.hot?.017:.043;
      ctx.beginPath();
      ctx.moveTo(m.x,m.y);
      ctx.lineTo(m.x-tail*m.vx,m.y-tail*m.vy);
      ctx.globalAlpha=clamp(m.life*3)*.47;
      ctx.strokeStyle='#ff630a';
      ctx.lineWidth=m.size*2;
      ctx.stroke();
      ctx.globalAlpha=clamp(m.life*3);
      ctx.lineWidth=m.size*.72;
      ctx.strokeStyle=m.hot?'#ffaf41':'#ffdc86';
      ctx.stroke();
    }
    ctx.restore();
  }
  function flame(t,brightness) {
    const flicker=.92+.045*sin(t*13)+.028*cos(t*19)+.029*sin(5*t);
    const power=brightness*flicker;
    const height=400*(.36+power*.64);
    const fire=paint(t);
    ctx.save();
    ctx.globalCompositeOperation='lighter';
    halo(ctx,770,469,418,350,'#dc510d',power*.53);
    halo(ctx,760,584,250,146,'#ee6512',power*.35);
    halo(ctx,771,620,430,82,'#fd690a',power*.21);
    ctx.globalCompositeOperation='source-over';
    ctx.globalAlpha=brightness;
    ctx.drawImage(fire,527,562-height,480,height);
    // Leave the round cut faces visible between the smaller tongues.
    const emit=(x,y,w,h,drift)=>{
      ctx.save();
      ctx.translate(x,y);
      ctx.rotate(drift+.1*sin(6*t+x));
      if (drift<0) ctx.scale(-1,1);
      ctx.globalAlpha=(.72+.16*sin(t*8+x))*brightness;
      ctx.drawImage(fire,-w/2,-h,w,h);
      ctx.restore();
    };
    emit(709,647,145,height*(.48+.11*sin(t*6)),-.07);
    emit(800,644,146,height*(.69+.12*cos(t*5)),.13);
    emit(648,624,119,height*(.52+.06*sin(t*8)),.22);
    emit(876,626,108,height*(.48+.13*cos(t*7)),-.23);
    ctx.globalCompositeOperation='lighter';
    halo(ctx,770,451,156,108,'#fff5a1',power*.36);
    for(const x of [657,710,776,836,889]) halo(ctx,x,636+8*sin(x),48,20,'#ff5302',power*(.6+.18*sin(x+7*t)));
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
    ctx.clearRect(0,0,1536,1024);
    const t=still?1.4:now/1000;
    let light=0;
    if (nextHit && now-hit>=420) { hit=now; nextHit=false; contact=false; }
    if (!lit && now-hit<630) {
      const phase=(now-hit)/550;
      const pulse=still?.28:exp(-max(0,phase-.36)*7)*clamp((phase-.25)*11);
      light=pulse*.8;
      if (!still && phase>=.36&&!contact) {
        for(let i=0;i<33;i++)spark(false);
        contact=true;
      }
      if (!still) halo(ctx,765,535,230,177,'#ff9d2d',pulse*.67);
      tools(ctx,still?.36:phase,still?1:clamp((1-phase)*4),pulse);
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
