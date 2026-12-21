// The fire pit is painted into each plate. Anchor the animated layers to the
// foot of its blade so the stone rim, fire and reflected light stay registered.
import {glow,createFlame,paintFire,reflectedLight,bladeSpark,paintBladeSpark,steelTop} from './watchfire-sprites.mjs?v=blade2';
import {createKeepers} from './watchfire-keepers.mjs?v=watch1';

const {min,max,sin,exp,PI}=Math;
const clamp=n=>min(1,max(0,n));
const between=(lo,hi)=>lo+Math.random()*(hi-lo);
const ease=n=>n*n*(3-2*n);

export function startScene(scene,reduced) {
  const canvas=scene.querySelector('canvas');
  const ctx=canvas.getContext('2d');
  if (!ctx) return null;
  const lamp=scene.querySelector('.wf-light');
  const picture=scene.querySelector('img');
  const render=createFlame();
  if(!render)return null;
  const embers=[];
  let frame=0,last=0,start=0,end=0;
  let lit=false,stopped=false,dimTimer;
  let point=null,hit=-Infinity,nextHit=false;
  const sparkMs=550, spacing=390;
  let nextPop=0,pop=-Infinity,burst=0;
  let keepers,poseTime=0,lastPose=0,painted=false;
  // Just the fire and drifting sparks need repainting, including on large displays.
  canvas.width=848;
  canvas.height=760;
  ctx.translate(424,654);
  function place(layer,offset) {
    layer.style.setProperty('--w',layer.width);
    layer.style.setProperty('--h',layer.height);
    layer.style.setProperty('--origin',offset);
  }
  function reflect() {
    keepers?.destroy();
    keepers=null;
    lamp.replaceChildren();
    if(!picture.naturalWidth)return;
    try {
      const bed=picture.naturalWidth===1024 ? 1048 : 708;
      const map=reflectedLight(picture,bed);
      if (map) {
        place(map,450);
        lamp.append(map);
        if(!reduced.matches){
          keepers=createKeepers(scene,picture,map,bed);
          lastPose=performance.now();
        }
      }
    } catch { /* The gradient still works if image sampling is unavailable. */ }
    schedule();
  }
  place(canvas,654);
  picture.addEventListener('load',reflect);
  if(picture.complete)reflect();
  scene.classList.add('wf-drawn');

  function ember(bright=false) {
    embers.push({
      x:between(-102,102),y:between(-91,-15),
      vx:between(-80,80),vy:between(-207,-84),
      size:between(1.15,bright?4.7:3.2),life:between(.66,1.67),age:0,phase:between(0,2*PI)
    });
  }
  function particles(dt,t) {
    ctx.save();
    ctx.lineCap='round';
    for(let i=embers.length-1;i>=0;i--) {
      const s=embers[i];
      s.age+=dt;
      if(s.age>=s.life||s.y<=steelTop) { embers.splice(i,1);continue; }
      // Rising embers cool and disappear below the guard as well.
      s.vy-=33*dt;
      s.vx+=sin(t*8+s.phase)*189*dt;
      s.x+=s.vx*dt;
      s.y+=s.vy*dt;
      const fade=clamp((s.life-s.age)*3.7)*clamp((s.y-steelTop)/48);
      const r=s.size*fade;
      if(!r)continue;
      if(s.size>2.7)glow(ctx,s.x,s.y,r*4,r*4,'#ff6c19',.36*fade);
      ctx.strokeStyle=s.age<s.life*.52?'#fff1ac':'#ff8730';
      ctx.globalAlpha=fade;
      ctx.lineWidth=max(.2,r);
      const trail=.016*fade;
      ctx.beginPath();
      ctx.moveTo(s.x,s.y);
      ctx.lineTo(s.x-s.vx*trail,s.y-s.vy*trail);
      ctx.stroke();
    }
    ctx.restore();
  }

  function schedule() {
    if(!frame&&!stopped&&!document.hidden) frame=requestAnimationFrame(draw);
  }
  function draw(now) {
    frame=0;
    if(stopped||document.hidden)return;
    const still=reduced.matches;
    const active=lit||nextHit||now<end||now-hit<sparkMs||embers.length;
    if(!still&&now-last<(active?26:40)){ schedule();return; }
    const dt=min(.058,(now-last)/1000);
    last=now;
    if(painted)ctx.clearRect(-424,-654,848,760);
    painted=!!active;
    let light=0;
    // Coalesce rapid input. A held key should not strobe the whole scene.
    if(nextHit&&now-hit>=spacing) {
      point=bladeSpark(point?.y);
      hit=now;
      nextHit=false;
    }
    const t=still?1.37:(now-start)/1000;
    if(lit||now<end) {
      const power=still?1:lit?ease(clamp((now-start)/535)):clamp((end-now)/300);
      if (!still&&lit&&now>=nextPop) {
        pop=now;
        burst=between(.14,.33);
        nextPop=now+between(245,820);
        for(let i=0,count=between(3,8);i<count;i++)ember(true);
      }
      // One short flare at the moment a pocket of fuel catches, then a slower
      // decay. Distant trees and the controls never flash with the flames.
      const flare=burst*exp(-max(0,now-pop)/132)*clamp((now-pop)/42);
      const flutter=.071*sin(6.3*t)+.055*sin(13.2*t+.35)+.045*sin(20.6*t)+.028*sin(31.3*t);
      light=power*(still ? .85 : clamp(.745+flutter+flare));
      paintFire(ctx,t,power,light,render);
      if(!still&&lit&&Math.random()<dt*23&&embers.length<64) ember();
    }
    if(!still&&embers.length)particles(dt,t);
    const age=now-hit;
    if(age<sparkMs){
      const flash=still ? .32 : ease(clamp(age/62))*exp(-max(0,age-70)/143)*clamp((sparkMs-age)/105);
      paintBladeSpark(ctx,point,still ? .102 : age/1000,flash);
      light=max(light,flash*(.52+point.y*.00095));
    }
    if(keepers&&!still){
      poseTime+=max(0,min(100,now-lastPose))/1000;
      lastPose=now;
      keepers.draw(poseTime,light);
    }
    const value=light.toFixed(3);
    if(scene.style.getPropertyValue('--light')!==value)scene.style.setProperty('--light',value);
    if(!still&&(keepers||active))schedule();
  }
  function resume() {
    if(document.hidden){cancelAnimationFrame(frame);frame=0;}
    else {lastPose=performance.now();schedule();}
  }
  function stopSpark(){
    clearTimeout(dimTimer);
    hit=-Infinity;
    nextHit=false;
  }
  function motionChanged(){
    stopSpark();
    embers.length=0;
    poseTime=0;
    reflect();
    resume();
  }
  document.addEventListener('visibilitychange',resume);
  reduced.addEventListener('change',motionChanged);
  return {
    strike(){
      if(stopped||lit)return;
      end=0;
      if(reduced.matches){
        // One quiet, stationary glint for the entire typing sequence.
        clearTimeout(dimTimer);
        dimTimer=setTimeout(()=>{stopSpark();schedule();},sparkMs);
        if(hit!==-Infinity)return;
      }
      nextHit=true;
      schedule();
    },
    light(){
      lit=true;start=performance.now();nextPop=start+285;pop=-Infinity;
      // A returning member may have no typing strike to ignite the fire.
      nextHit=!reduced.matches&&start-hit>=spacing;
      if(reduced.matches)stopSpark();
      schedule();
    },
    putOut(){
      end=lit&&!reduced.matches?performance.now()+300:0;
      lit=false;
      stopSpark();
      embers.length=0;
      schedule();
    },
    destroy(){
      stopped=true;
      keepers?.destroy();
      stopSpark();
      cancelAnimationFrame(frame);
      picture.removeEventListener('load',reflect);
      document.removeEventListener('visibilitychange',resume);
      reduced.removeEventListener('change',motionChanged);
      embers.length=0;
    }
  };
}
