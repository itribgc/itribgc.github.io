import test from 'node:test';
import assert from 'node:assert/strict';
import {mountHomeLift} from '../../news/home-lift.mjs';
import {readingPercent} from '../../news/reading.mjs';

test('reading follows the article viewport and completes at the final line',()=>{
  assert.equal(readingPercent(200,400,100,800),null);
  assert.equal(readingPercent(810,2500,100,800),null);
  assert.equal(readingPercent(230,1930,100,800),0);
  assert.equal(readingPercent(-150,1550,100,800),25);
  assert.equal(readingPercent(-400,1300,100,800),50);
  assert.equal(readingPercent(-650,1050,100,800),75);
  assert.equal(readingPercent(-899.5,800.5,100,800),100);
  assert.equal(readingPercent(-920,780,100,800),100);
  assert.equal(readingPercent(-1700,0,100,800),null);
});

test('mobile preview lifts one card at a time, following live content and the visible screen',t=>{
  const motion=Object.assign(new EventTarget(),{matches:false});
  const mobile=Object.assign(new EventTarget(),{matches:true});
  const viewport=Object.assign(new EventTarget(),{height:800,offsetTop:60,scale:1});
  const win=Object.assign(new EventTarget(),{matchMedia:q=>q.includes('max-width')?mobile:motion,visualViewport:viewport});
  let refresh,draw;
  const mocks={
    window:win,
    MutationObserver:class {
      constructor(fn){refresh=fn;}
      observe(){}
      disconnect(){}
    },
    requestAnimationFrame(fn){assert.equal(draw,undefined);draw=fn;return 0;},
    cancelAnimationFrame(id){assert.equal(id,0);draw=undefined;}
  };
  for(const [key,value] of Object.entries(mocks)){
    const previous=Object.getOwnPropertyDescriptor(globalThis,key);
    Object.defineProperty(globalThis,key,{configurable:true,value});
    t.after(()=>previous?Object.defineProperty(globalThis,key,previous):delete globalThis[key]);
  }
  const render=()=>{const fn=draw;draw=undefined;fn();};
  const scroll=()=>win.dispatchEvent(new Event('scroll'));
  const enable=matches=>{motion.matches=matches;motion.dispatchEvent(new Event('change'));};
  const card=y=>({dataset:{},y,getBoundingClientRect(){
    const top=this.y-85-(this.dataset.homeLift==='up'?7:0);
    return {top,height:170,bottom:top+170};
  }});
  const post=card(460),game=card(570);
  let rows=[post];
  const fan=new Map();
  game.style={getPropertyValue:k=>fan.get(k),setProperty:(k,v)=>fan.set(k,String(v)),removeProperty:k=>fan.delete(k)};
  const stop=mountHomeLift({querySelectorAll:()=>rows},{querySelector:()=>game,querySelectorAll:()=>[game]});
  scroll();
  assert.equal(draw,undefined);
  assert.deepEqual(post.dataset,{});
  enable(true);
  scroll();scroll();render();
  assert.equal(post.dataset.homeLift,'up');
  assert.equal(game.dataset.homeLift,'rest');
  assert.ok(+fan.get('--fan')>0&&+fan.get('--fan')<1);
  post.y=322;
  game.y=652;
  scroll();render();
  assert.equal(post.dataset.homeLift,'up','lifting near the edge should not cause flicker');
  post.y=230;
  game.y=600;
  scroll();render();
  assert.equal(post.dataset.homeLift,'rest');
  assert.equal(game.dataset.homeLift,'rest');
  viewport.offsetTop=200;
  viewport.dispatchEvent(new Event('resize'));render();
  assert.equal(game.dataset.homeLift,'up');
  assert.equal(fan.get('--fan'),'1');
  mobile.matches=false;mobile.dispatchEvent(new Event('change'));render();
  assert.deepEqual(game.dataset,{});
  assert.equal(fan.get('--fan'),'1','desktop fan is independent of mobile card lift');
  mobile.matches=true;mobile.dispatchEvent(new Event('change'));render();
  viewport.scale=2;
  viewport.dispatchEvent(new Event('resize'));render();
  assert.equal(game.dataset.homeLift,'rest');
  assert.equal(fan.get('--fan'),'0');
  viewport.scale=1;
  const newer=card(600);
  game.y=1000;
  rows=[newer];refresh();render();
  assert.deepEqual(post.dataset,{});
  assert.equal(newer.dataset.homeLift,'up');
  enable(false);
  assert.equal(fan.size,0);
  assert.deepEqual(newer.dataset,{});
  enable(true);
  stop();
  scroll();enable(true);
  assert.equal(draw,undefined);
  assert.deepEqual(newer.dataset,{});
  assert.deepEqual(game.dataset,{});
});
