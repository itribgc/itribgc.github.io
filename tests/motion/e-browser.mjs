// Isolated browser fixtures. No internet, login, or production database.
import {createRequire} from 'node:module';
import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
const {chromium,webkit}=createRequire(import.meta.url)('playwright');
const wk=process.argv.includes('--webkit'),base='http://127.0.0.1:4215';
const browser=await (wk?webkit.launch():chromium.launch({channel:'chrome'}));
const read=path=>readFile(new URL('../../'+path,import.meta.url),'utf8');
const theme=await read('_includes/club-theme.html');
const head=String.raw`<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width">
<link rel="stylesheet" href="/assets/css/night-decor.css"><link rel="stylesheet" href="/attendance/session.css">
<style>body{margin:0;padding:16px;background:#fff;font:17px/1.5 system-ui}body.dark-mode{background:#262d30;color:white}
#_dark-mode{width:46px;height:46px;float:right}.sidebar-nav{width:170px;background:#293337}
.club-menu{padding:8px;list-style:none;text-align:center}.club-menu a{display:inline-block;line-height:38px;color:white}
.home-post-card img{width:118px;height:86px;object-fit:cover}article img{width:100%;max-width:600px;object-fit:cover;aspect-ratio:16/9}
#club-rounds{max-width:620px;margin:auto}#club-rounds fieldset{min-width:0}#club-rounds textarea{max-width:100%}
</style>${theme}</head><body><button id="_dark-mode">☀</button><nav class="sidebar-nav"><ul class="club-menu">
<li><a class="sidebar-nav-item" href="/guides/">社員論壇</a></li><li><a class="sidebar-nav-item" href="/example/">文章列表</a></li>
<li><a class="sidebar-nav-item" href="/newsletter/">電子報報</a></li></ul></nav>`;
function html(path){
  const cover='<img src="/local-cover.png" alt="本機測試">';
  const body=path==='/guides/'?'<a class="home-post-card" href="/example/read/">'+cover+'活動手冊</a>':
    path==='/example/read/'?'<article class="post"><header><div class="flip-project-img">'+cover+'</div></header></article>':'';
  return head+'<main>'+body+'<div id="club-rounds"></div></main>'+String.raw`<script type="module">
    import {nightPassage} from '/assets/js/night-passage.mjs';
    window.toggles=0;
    document.querySelector('#_dark-mode').onclick=e=>{
      e.preventDefault();toggles++;
      const dark=document.body.classList.toggle('dark-mode');
      document.body.classList.toggle('light-mode',!dark);
      e.currentTarget.dispatchEvent(new CustomEvent('hydejack-dark-mode-toggle',{detail:dark,bubbles:true}));
    };
    window.session=new AbortController();
    nightPassage(document.querySelector('main'),session.signal);
  </script></body></html>`;
}
async function check(width,reduced){
  const errors=[],p=await browser.newPage({viewport:{width,height:828},hasTouch:width<600,reducedMotion:reduced?'reduce':'no-preference'});
  p.setDefaultTimeout(6500);
  p.on('pageerror',e=>errors.push(e.message));
  await p.route('**/*',async route=>{
    const u=new URL(route.request().url());
    if(u.origin!==base)return route.abort();
    if(u.pathname.endsWith('/'))return route.fulfill({contentType:'text/html',body:html(u.pathname)});
    if(/\.(css|m?js)$/.test(u.pathname))return route.fulfill({contentType:u.pathname.endsWith('css')?'text/css':'text/javascript',body:await read(u.pathname.slice(1))});
    return route.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="160" height="90"><path fill="#c28b37" d="M0 0H160V90H0z"/></svg>'});
  });
  await p.addInitScript(()=>{
    window.effects=[];
    const animate=Element.prototype.animate;
    Element.prototype.animate=function(k,o){effects.push(o?.id||this.className);return animate.call(this,k,o);};
    document.addEventListener('animationstart',e=>effects.push(e.animationName));
  });
  const l=selector=>p.locator(selector),played=id=>p.evaluate(i=>effects.includes(i),id);
  await p.goto(base+'/guides/');
  const supported=await p.evaluate(()=>!!document.startViewTransition&&CSS.supports('selector(::view-transition-new(root))'));
  await l('#_dark-mode').click();
  await p.waitForFunction(()=>toggles===1&&!document.documentElement.hasAttribute('data-club-daybreak'));
  assert.equal(await played('night-daybreak'),supported&&!reduced);
  await p.evaluate(()=>{for(let i=0;i<4;i++)document.querySelector('#_dark-mode').click();});
  await p.waitForFunction(()=>toggles===5&&!document.documentElement.hasAttribute('data-club-daybreak'));
  assert.equal(await p.evaluate(()=>localStorage.getItem('bgc.appearance.v1')),'dark');
  await l('.sidebar-nav-item').last().evaluate(link=>{
    link.addEventListener('click',e=>e.preventDefault(),{once:true});link.click();
  });
  assert.equal(await played('night-waypoint'),!reduced);
  await l('.home-post-card img').click();
  await p.waitForURL('**/example/read/');
  if(!reduced)await p.waitForFunction(()=>effects.includes('night-story-cover'));
  assert.equal(await played('night-story-cover'),!reduced);
  await l('.night-story-flight').waitFor({state:'detached'});
  assert(await l('article img').isVisible());
  assert.equal(await p.evaluate(()=>document.body.classList.contains('dark-mode')),true);
  await p.reload();
  await p.waitForTimeout(140);
  assert.equal(await played('night-story-cover'),false);
  console.log(wk?'WebKit':'Chrome',width,'theme, sidebar, cover, no replay OK');
  await p.evaluate(async()=>{
    const {surveyForm}=await import('/registrations/survey-form.mjs');
    window.saves=0;
    const db={collection:()=>({doc:()=>({get:async()=>({data:()=>({titles:'阿瓦隆；風聲',rev:1})})})})};
    const form=surveyForm(null,()=>++saves,{staff:true,active:()=>true,db});
    document.getElementById('club-rounds').append(form);
    form.querySelector('[name="choice"]').click();
  });
  const own=l('[name="plan0-own"]'),club=l('[name="plan0-club"]');
  await own.fill('阿瓦');
  const target=l('[role=option]').filter({hasText:'阿瓦隆'}).first();
  await target.waitFor();
  await target.locator('img').evaluate(img=>img.decode());
  await target.click();
  assert.equal(await own.inputValue(),'阿瓦隆');
  assert.equal(await played('survey-collected-art'),!reduced);
  await l('.survey-collected-art').waitFor({state:'detached'});
  assert.ok(await l('[name="plan0-minimum"]').inputValue());
  await p.evaluate(()=>effects.length=0);
  await club.focus();await l('[role=option]').first().waitFor();
  await l('[role=option]').last().locator('img').evaluate(img=>img.decode());
  await club.press('ArrowDown');await club.press('ArrowDown');await club.press('Enter');
  assert.equal(await club.inputValue(),'風聲');
  assert.equal(await played('survey-collected-art'),!reduced);
  await l('.survey-collected-art').waitFor({state:'detached'});
  assert.equal(await p.evaluate(()=>saves),0);
  await own.fill('未收錄的完整遊戲名');await own.blur();
  assert.equal(await own.inputValue(),'未收錄的完整遊戲名');
  assert.deepEqual(errors,[]);
  console.log(width,reduced?'reduced':'animated','game pick and club borrowing with no submit OK');
  await p.close();
}
try{
  for(const [w,r] of [[375,false],[1200,false],[320,true]])await check(w,r);
}finally{await browser.close();}
