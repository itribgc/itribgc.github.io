// node tests/motion/d-browser.mjs [--webkit]. Isolated fixtures, no remote traffic.
// Full chat and catalogue routes live in tests/center/inbox-browser and tests/meetings/motion-browser.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
const {chromium,webkit}=createRequire(import.meta.url)('playwright');
const wk=process.argv.includes('--webkit');
const browser=await (wk?webkit.launch():chromium.launch({channel:'chrome'}));
const base='http://127.0.0.1:4123';
const read=path=>readFile(new URL('../../'+path,import.meta.url),'utf8');
const homeStyle=(await read('_includes/club-home.html')).split('<div id="pwa-entry">')[0];
const styles=['news/home-sections','news/press','attendance/session','points/operations','assets/css/night-decor'];
const heading='<div class="home-heading"><h2>最新文章</h2><a class="home-more" href="/all/">文章列表</a></div>';
const slides=['冬夜桌遊聚','新手教學','社員大會'].map((t,i)=>'<div class="home-carousel-slide"><a href="/post/'+i+'/"><div class="home-carousel-overlay"><h2 class="home-carousel-title">'+t+'</h2></div></a></div>').join('');
const tabs=(await read('_includes/meeting-tabs.html'));
const doc=path=>`<!doctype html><html lang="zh-Hant" data-service-role="staff"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
${homeStyle}${styles.map(s=>'<link rel="stylesheet" href="/'+s+'.css">').join('')}
<style>body{margin:0;font:16px/1.5 system-ui}main{max-width:850px;margin:auto;padding:12px}body.dark-mode{background:#282c30;color:white}
.home-post-card{display:block;padding:24px 0;height:160px}.home-carousel-slide{background:#152f33}#homeCarousel{width:100%;height:240px}
#hub{margin-top:110vh;padding-bottom:110vh}.meeting-office nav{grid-template-columns:repeat(3,minmax(0,1fr))!important}
</style><body class="light-mode"><main>
${path==='/'?`<div class="home-carousel" id="homeCarousel" data-forest><div class="home-carousel-track">${slides}</div>
${'<button class="home-carousel-dot"></button>'.repeat(3)}</div>
<section class="home-post-section">${heading}<div class="home-post-list">${Array.from({length:5},(_,i)=>'<a href="/story/'+i+'/" class="home-post-card">第 '+i+' 篇文章</a>').join('')}</div></section>
<div id="hub">${heading}</div>`:path.startsWith('/meetings/')?
  '<div class="meeting-office">'+tabs.replace(/{% if include.view == "(.*?)" %}(.*?){% endif %}/g,(_,k,label)=>path==='/meetings/'+k+'/'?label:'')+'<section id="meeting-app">例會</section></div>':
  path==='/manage/'?`<section id="club-rounds"></section><div id="club-points"><nav class="ops-tabs" aria-label="點數管理分頁">
<button aria-current="page">調整點數</button><button>調整履歷</button></nav><div data-section>調整點數</div></div>`:
  path==='/edit/'?'<section class="press" id="newsroom"></section>':'文章內容'}
</main></body></html>`;
async function check(width,dark,reduced){
 const errors=[];
 const p=await browser.newPage({viewport:{width,height:810},hasTouch:width<600,locale:'zh-TW',
  colorScheme:dark?'dark':'light',reducedMotion:reduced?'reduce':'no-preference'});
 p.setDefaultTimeout(5500);
 p.on('pageerror',e=>errors.push(e.message));
 await p.route('**/*',async route=>{
  const url=new URL(route.request().url());
  if(url.origin!==base)return route.abort();
  if(url.pathname.endsWith('/'))return route.fulfill({contentType:'text/html;charset=utf-8',
    body:doc(url.pathname).replace('body class="light-mode"',dark?'body class="dark-mode"':'body class="light-mode"')});
  if(/\.(css|m?js)$/.test(url.pathname)){
   return route.fulfill({contentType:url.pathname.endsWith('.css')?'text/css':'text/javascript',body:await read(url.pathname.slice(1))});
  }
  return route.abort();
 });
 await p.addInitScript(()=>{
  window.played=[];
  const animate=Element.prototype.animate;
  Element.prototype.animate=function(k,options){
   if(options?.id)window.played.push(options.id);
   return animate.call(this,k,options);
  };
 });
 const go=path=>p.goto(base+path);
 const sel=s=>p.locator(s);
 const played=id=>p.evaluate(key=>played.includes(key),id);
 const home=()=>p.evaluate(async()=>{
  const {mountHomeReturn}=await import('/news/home-return.mjs');
  const {mountCarousel}=await import('/news/home-carousel.mjs');
  const q=s=>document.querySelector(s);
  window.fx?.stop();
  window.fx=mountHomeReturn(q('.home-post-list'),q('#hub'),q('.home-heading'),q('#homeCarousel'));
  mountCarousel(q('#homeCarousel'),{paused:true});
  fx.settled();
 });
 await go('/');await home();
 await sel('.home-divider.lit').first().waitFor({state:'attached'});
 assert.equal(await sel('#hub .lit').count(),0);
 // Mimic lazy home sections and title reflow as the site's font loads.
 const section=sel('#hub .home-heading');
 await section.evaluate(el=>{el.parentElement.hidden=true;el.style.width='144px';});
 await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
 await section.evaluate(el=>{el.parentElement.hidden=false;});
 await p.waitForFunction(()=>{
  const head=document.querySelector('#hub .home-heading'),line=head.querySelector('.home-divider');
  return Math.abs(line.getBoundingClientRect().width-144)<1&&line.offsetTop>=head.offsetHeight;
 });
 await section.evaluate(el=>{el.style.width='';});
 await p.waitForFunction(()=>{
  const head=document.querySelector('#hub .home-heading'),line=head.querySelector('.home-divider');
  return Math.abs(line.getBoundingClientRect().width-144)>1&&line.offsetLeft+line.offsetWidth<=head.offsetWidth+1;
 });
 const box=await sel('.home-carousel-track').boundingBox();
 const x=box.x+box.width*.78,y=box.y+box.height*.45;
 await p.mouse.move(x,y);await p.mouse.down();await p.mouse.move(x-box.width*.46,y,{steps:6});
 const distance=await sel('.home-carousel-slide.active').evaluate(el=>
   [el,el.querySelector('.home-carousel-title')].map(x=>new DOMMatrix(getComputedStyle(x).transform).m41));
 assert.ok(distance[0]<-60);
 assert.equal(distance[1]>0,!reduced);
 await p.mouse.up();await p.waitForTimeout(360);
 assert.equal(await sel('.home-carousel-slide.active').textContent(),'新手教學');
 assert.equal(await sel('.home-carousel-title').evaluateAll(all=>all.every(t=>!t.style.transform)),true);
 assert.equal(await p.evaluate(()=>sessionStorage.getItem('bgc.home-story.v1')),null);
 await sel('#hub').evaluate(el=>el.scrollIntoView());
 await sel('#hub .lit').waitFor({state:'attached'});
 const article=sel('.home-post-card').nth(3);
 await article.evaluate(el=>el.scrollIntoView({block:'center'}));
 const top=(await article.boundingBox()).y;
 await article.click();await p.waitForURL('**/story/3/');
 await p.goBack();await home();await p.waitForTimeout(120);
 assert.ok(Math.abs((await article.boundingBox()).y-top)<3);
 assert.equal(await sel('.home-just-read').count(),reduced?0:1);
 await p.evaluate(()=>{
   const item=document.querySelector('.home-post-card');
   item.addEventListener('click',e=>e.preventDefault(),{once:true});item.click();fx.stop();
 });
 await p.evaluate(async()=>{
   const {mountHomeReturn}=await import('/news/home-return.mjs');
   const q=s=>document.querySelector(s);
   window.fx=mountHomeReturn(q('.home-post-list'),q('#hub'),q('.home-heading'),q('#homeCarousel'));
   scrollTo(0,35);dispatchEvent(new Event('wheel'));fx.settled();
 });
 await p.waitForTimeout(90);assert.ok(Math.abs(await p.evaluate(()=>scrollY)-35)<4);
 const mountTabs=()=>p.evaluate(async()=>{
   const {managementTabs}=await import('/assets/js/management-tabs.mjs');
   managementTabs(document.querySelector('main'),new AbortController().signal);
 });
 await go('/meetings/admin/');await mountTabs();
 await sel('nav a').nth(2).click();await p.waitForURL('**/meetings/points/');await mountTabs();
 assert.equal(await played('staff-tab'),!reduced);
 await sel('.night-tab-rail').waitFor({state:'detached'});
 assert.equal(await sel('nav [aria-current]').textContent(),'例會點數設定');
 await go('/manage/');await mountTabs();
 await p.evaluate(()=>{
  document.querySelector('nav').onclick=e=>{
   e.currentTarget.querySelector('[aria-current]').removeAttribute('aria-current');
   e.target.setAttribute('aria-current','page');
  };
 });
 await sel('nav button').last().click();await p.waitForTimeout(75);
 assert.equal(await played('staff-tab'),!reduced);
 await p.evaluate(async()=>{
  const {registrationEditor}=await import('/registrations/manage.mjs');
  const {meetingInfo}=await import('/registrations/round-ui.mjs');
  const {results}=await import('/registrations/results.mjs');
  const stamp=ms=>({toMillis:()=>ms,isEqual:other=>other?.toMillis()===ms});
  window.firebase={firestore:{Timestamp:{fromMillis:stamp}}};
  const r={title:'冬夜例會',state:'open',opens:stamp(Date.now()-360000),deadline:stamp(Date.now()+86400000)};
  const detail=document.querySelector('#club-rounds'),info=meetingInfo(detail,r);
  window.saved=0;window.offline=true;
  const db={runTransaction:async op=>{
   if(window.offline)throw Error('測試離線');
   await op({get:async()=>({data:()=>r}),update:(_,v)=>{saved++;Object.assign(r,v);}});
  }};
  function button(text,run,form){
   const b=document.createElement('button');b.type=form?'submit':'button';b.textContent=text;
   if(form)form.onsubmit=async e=>{e.preventDefault();b.disabled=true;await run();b.disabled=false;};
   else b.onclick=run;
   return b;
  }
  const ctx={db,r,button,detail,active:()=>true,say:()=>{},error:e=>e.message};
  registrationEditor(ctx,info);
  const members=new Map(['松果','葉子','海星','澄月','星星','樹芽'].map((name,i)=>['m'+i,{name,active:true,eligible:true}]));
  results({...ctx,r:{state:'archived'},members},['不開桌','主動開桌','需要時可協助'].map((choice,i)=>({uid:'m'+i,choice,plans:[]})));
 });
 const title=sel('.round-edit [name=title]'),save=sel('.round-edit button[type=submit]');
 await p.getByText('編輯報名單',{exact:true}).click();
 assert.equal(await title.evaluate(el=>document.activeElement===el),true);
 assert.equal(await played('staff-field'),!reduced);
 assert.equal(await title.inputValue(),'冬夜例會');
 await title.fill('冬夜例會改名');await save.click();
 await sel('.round-edit [role=alert]').getByText('測試離線').waitFor();
 assert.equal(await title.inputValue(),'冬夜例會改名');
 assert.equal(await played('staff-saved'),false);
 assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
 if(process.env.SURVEY_SHOTS)await p.screenshot({path:process.env.SURVEY_SHOTS+'/round-edit-'+(wk?'wk':'ch')+width+'.png'});
 await p.evaluate(()=>window.offline=false);
 await save.click();await sel('.round-edit').waitFor({state:'hidden'});
 assert.equal(await p.evaluate(()=>window.saved),1);
 assert.equal(await played('staff-saved'),!reduced);
 const choice=sel('[aria-label=篩選開桌意願]');
 await choice.evaluate(el=>el.scrollIntoView({block:'start'}));
 await choice.selectOption('主動開桌');
 await p.waitForFunction(()=>document.querySelectorAll('.attendance-person').length===1);
 assert.ok((await sel('.attendance-person').textContent()).includes('葉子'));
 assert.equal(await played('staff-row-out'),!reduced);
 assert.equal(await played('staff-row-move'),!reduced);
 await choice.selectOption('全部意願');await choice.selectOption('不開桌');await choice.selectOption('被動開桌');
 await p.waitForTimeout(260);assert.match(await sel('.attendance-person').textContent(),/海星/);
 await sel('.round-tools summary').click();
 await sel('.round-tools input').fill('星');
 await p.waitForTimeout(245);
 assert.equal(await sel('.missing-list li').textContent(),'星星');
 await go('/edit/');
 await p.evaluate(async()=>{
  const {editor}=await import('/news/editor.mjs');
  const session={active:()=>true,saved:()=>{}};
  editor(document.querySelector('#newsroom'),{save:async(_,post)=>({...post,id:'mock',status:'draft'})},session);
  document.querySelector('[data-title]').value='編輯預覽';
  const paper=document.querySelector('.press-edit');
  paper.innerHTML=Array.from({length:36},(_,i)=>'<p>測試段落 '+i+'</p>').join('');
  const range=document.createRange(),line=paper.children[20];paper.focus();
  range.setStart(line.firstChild,3);range.collapse(true);
  const s=getSelection();s.removeAllRanges();s.addRange(range);
  paper.scrollTop=line.offsetTop-paper.firstElementChild.offsetTop-32;
  paper.dispatchEvent(new Event('input',{bubbles:true}));
 });
 const editor=sel('.press-edit'),v=await editor.evaluate(el=>el.scrollTop);
 await sel('.press-save button').nth(1).click();await sel('.press-proof .press-story').waitFor();
 assert.ok(!await editor.isVisible());
 await sel('.press-proof button').click();
 assert.ok(await editor.evaluate(el=>el===document.activeElement&&getSelection().anchorNode===el.children[20].firstChild&&getSelection().anchorOffset===3));
 assert.ok(Math.abs(await editor.evaluate(el=>el.scrollTop)-v)<5);
 assert.equal(await played('read-proof'),!reduced);
 assert.equal(await played('write-tools'),!reduced);
 await sel('.press-save button').first().click();await sel('.press-feedback').getByText(/已儲存為草稿/).waitFor();
 assert.equal(await played('staff-saved'),!reduced);
 await p.close();
 assert.deepEqual(errors,[]);
 console.log((wk?'WebKit':'Chrome'),width,dark?'dark':'light',reduced?'reduced':'animated','D01–08 OK');
}
try{
 await check(390,true,false);
 await check(1220,false,false);
 await check(320,false,true);
}finally{await browser.close();}
