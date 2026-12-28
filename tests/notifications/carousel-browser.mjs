// Standalone Playwright coverage. All article links and network requests stay local.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';
const {chromium,webkit}=createRequire(import.meta.url)('playwright');
const read=file=>readFile(new URL('../../'+file,import.meta.url),'utf8');
const include=await read('_includes/club-home.html');
const legacy=await read('home.md');
const entry=include.match(/<script type="module">[\s\S]*?<\/script>/)[0];
const images=['site_user_guide.png','city_treasure_hunt.jpg','Orientation.jpg'];
const titles=['守夜人桌遊社網站操作手冊','2026 城市尋寶','迎新同樂會'];
const base='https://carousel.invalid';
for(const template of [include,legacy,await read('news/home.mjs'),await read('news/rotation.mjs')]){
  assert.doesNotMatch(template,/carousel-btn|press-prev|press-next/);
}
function homepage(size,preview,old){
  const cards=titles.slice(0,size).map((title,i)=>[String(i),{title,href:'/story/'+i,cover:'/assets/img/'+images[i]}]);
  const section=preview?'<link href="/news/press.css" rel="stylesheet"><script type="module">'+
    'import {rotation} from "/news/rotation.mjs"; document.querySelector("main").append(rotation('+JSON.stringify(cards)+',true).box)</script>':
    (old?legacy:include).match(/<style>[\s\S]*?<\/style>/)[0]+
    '<div class="home-carousel" id="'+(old?'carousel':'homeCarousel')+'"><div class="home-carousel-track '+(old?'carousel-track':'')+'">'+
    cards.map(([i,card])=>'<div class="'+(old?'carousel-slide':'home-carousel-slide')+' '+(i==='0'?'active':'')+'"><a href="'+card.href+'"><img alt="" src="'+card.cover+'"><div class="home-carousel-overlay"><h2 class="home-carousel-title">'+card.title+'</h2></div></a></div>').join('')+
    '</div><div class="home-carousel-dots">'+(old||size<2?'':cards.map(()=>'<button type="button" class="home-carousel-dot"></button>').join(''))+
    '</div></div>'+(old?legacy.match(/<script type="module">[\s\S]*?<\/script>/)[0]:entry);
  return '<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><link href="/news/home-carousel.css" rel="stylesheet">'+
    '<style>body{margin:0;min-height:240vh;background:#292d2e}main{display:block;margin:32px auto;width:94%;max-width:900px}</style><main>'+section+'</main>';
}
async function run(engine,phone){
 const browser=await engine.launch(engine===chromium?{channel:'chrome'}:{});
 try{
  const page=await browser.newPage({viewport:phone?{width:375,height:792}:{width:1300,height:820},hasTouch:phone,isMobile:phone});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',async route=>{
   const {origin,pathname:path,searchParams:q}=new URL(route.request().url());
   if(origin!==base)return route.abort();
   if(path==='/')return route.fulfill({contentType:'text/html; charset=utf-8',body:homepage(Number(q.get('n')),q.has('preview'),q.has('legacy'))});
   if(path.startsWith('/story/'))return route.fulfill({contentType:'text/html',body:'Test story'});
   if(!/^\/(?:news|assets\/img|site-notices)\/[\w./-]+\.(mjs|css|jpg|png)$/.test(path))return route.abort();
   return route.fulfill({path:fileURLToPath(new URL('../..'+path,import.meta.url))});
  });
  const track=page.locator('.home-carousel-track,.press-rail'),dots=page.locator('.home-carousel-dot,.press-pins button');
  const current=async i=>{
   assert.equal(await track.locator(':scope > .active').count(),1);
   assert.equal(await track.locator(':scope > .active').evaluate(s=>s.matches('a')?s.pathname:s.querySelector('a').pathname),'/story/'+i);
   if(await dots.count())assert.equal(await dots.nth(i).getAttribute('aria-pressed'),'true');
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  };
  const open=async(n=3,q='')=>{
   await page.goto(base+'/?n='+n+q);
   if(n>1)await page.locator('.swipe-enabled').waitFor();
   assert.equal(await dots.count(),n>1?n:0);
   if(n)await current(0);
   return track.boundingBox();
  };
  const shot=async name=>{
    if(process.env.CAROUSEL_SHOTS&&engine===chromium){
      await page.locator('.home-carousel,.press-rotation').screenshot({path:join(process.env.CAROUSEL_SHOTS,name+'.png')});
    }
  };
  let rect=await open();
  const x=()=>rect.x+rect.width*.5,y=()=>rect.y+rect.height*.65;
  const mouse=async(dx,dy=0,check=false)=>{
    await page.mouse.move(x(),y());await page.mouse.down();
    await page.mouse.move(x()+dx,y()+dy,{steps:7});
    if(check){
     const delta=await track.locator(':scope > .active').evaluate(el=>new DOMMatrix(getComputedStyle(el).transform).m41);
     assert.ok(Math.abs(delta-dx)<2);await shot('slide-desktop-drag');
    }
    await page.mouse.up();
  };
  // Start a fresh shelf for each initial direction. A short pull must not
  // choose its direction, and returning to one must not choose it again.
  const circle=async (pull,books,dx)=>{
    rect=await open();
    await page.evaluate(async ({url,books})=>{
      const {mountCarousel}=await import(url);
      const root=document.querySelector('#homeCarousel');
      window.rolls=[];
      // Reuse the gesture fixture with one SVG face per numbered selector.
      for(const [index,button] of [...root.querySelectorAll('.home-carousel-dot')].entries()){
        button.innerHTML='<svg aria-hidden="true" width="1" height="1" data-face="'+index+'"></svg>';
        new MutationObserver(records=>{
          for(const record of records)for(const face of record.addedNodes)window.rolls.push([Number(face.dataset.face),index]);
        }).observe(button,{childList:true});
      }
      mountCarousel(root,{paused:true,ordered:true,books});
    },{url:entry.match(/from '([^']+)'/)[1],books});
    await pull(-Math.sign(dx)*20,0);await current(0);
    await pull(dx,0);await current(1);
    if(books){
      const slots=await track.locator(':scope > div').evaluateAll(slides=>slides.map(s=>[
        s.dataset.book,s.inert,s.querySelector('a').getAttribute('aria-current')
      ]));
      assert.deepEqual(slots,[[dx>0?'right':'left',false,'false'],['center',false,'true'],[dx>0?'left':'right',false,'false']]);
      assert.equal(await track.evaluate(t=>t.style.getPropertyValue('--book-pull')),'');
    }
    await pull(dx,0);await current(2);
    await pull(dx,0);await current(0);
    await pull(-dx,0);await current(2);
    await pull(-dx,0);await current(1);
    await pull(-dx,0);await current(0);
    await pull(dx,0);await current(1);
    await pull(-dx,0);await current(0);
    const sequence=[[0,1],[1,2],[2,0],[0,2],[2,1],[1,0],[0,1],[1,0]];
    const reduced=await page.evaluate(()=>matchMedia('(prefers-reduced-motion: reduce)').matches);
    assert.deepEqual(await page.evaluate(()=>window.rolls),reduced?[]:sequence);
    await page.waitForFunction(()=>document.querySelectorAll('.home-carousel-dot svg').length===3);
    assert.deepEqual(await dots.locator('svg').evaluateAll(all=>all.map(svg=>svg.dataset.face)),['0','1','2']);
    await dots.nth(2).click();await current(2);
    await dots.nth(2).press('ArrowRight');await current(0);
    await pull(-dx,0);await current(2);
  };
  const dice=async (pull,books=false)=>{
    for(const dx of [-115,115])await circle(pull,books,dx);
  };
  if(phone){
    await shot('slide-phone');
    const cdp=await page.context().newCDPSession(page);
    const touch=(type,points)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:points});
    const swipe=async(dx,dy,cancel=false)=>{
      const point=(i)=>[{x:x()+dx*i/8,y:y()+dy*i/8,id:1}];
      await touch('touchStart',point(0));
      for(let i=1;i<=8;i++)await touch('touchMove',point(i));
      await touch(cancel?'touchCancel':'touchEnd',[]);
    };
    // A second finger and a cancelled swipe should not change the story.
    await touch('touchStart',[{x:x(),y:y(),id:1}]);
    await touch('touchMove',[{x:x()-70,y:y(),id:1}]);
    await touch('touchStart',[{x:x()-70,y:y(),id:1},{x:x()+80,y:y(),id:2}]);
    await touch('touchEnd',[]);await current(0);
    await swipe(-129,8);await current(1);
    await swipe(100,2);await current(0);
    await swipe(105,0);await current(2);
    await swipe(-120,0,true);await current(2);
    await swipe(-28,3);await current(2);
    await swipe(-18,-160);
    await page.waitForFunction(()=>window.scrollY>20);
    await current(2);
    await page.goto(base+'/?n=3');
    await page.locator('.swipe-enabled').waitFor();
    await swipe(-115,3);await current(1);
    await page.touchscreen.tap(x(),y());
    await page.waitForURL(base+'/story/1');
    rect=await open(2,'&preview');
    await swipe(-125,0);await current(1);
    await swipe(-125,0);await current(0);
    await page.locator('.press-pause').tap();
    assert.equal(await page.locator('.press-pause').getAttribute('aria-label'),'暫停輪播');
    await page.locator('.press-pause').tap();
    assert.equal(await page.locator('.press-pause').getAttribute('aria-label'),'播放輪播');
    rect=await open();
    await swipe(-130,0);await current(1);
    await page.waitForFunction(()=>document.querySelectorAll('.home-carousel-dot')[2].classList.contains('active'),null,{timeout:5400});
    await current(2);
    await dice(swipe);
    await dice(swipe,true);
  }else{
    await mouse(-175,3,true);await current(1);
    await mouse(175);await current(0);
    await mouse(195);await current(2);
    await mouse(-220);await current(0);
    await mouse(-24);await current(0);
    await mouse(-20,60);await current(0);
    await page.mouse.move(x(),y());await page.mouse.down();
    await page.mouse.move(x()-155,y(),{steps:4});await page.mouse.move(x()+205,y(),{steps:6});await page.mouse.up();
    await current(2);
    await page.mouse.move(x(),y());await page.mouse.down();await page.mouse.move(4,y(),{steps:4});await page.mouse.up();
    await current(0);
    await dots.nth(2).click();await current(2);
    await dots.nth(2).focus();
    await page.keyboard.press('ArrowRight');await current(0);
    await page.keyboard.press('ArrowLeft');await current(2);
    await track.locator('.active a').focus();
    await page.keyboard.press('ArrowRight');await current(0);
    await page.keyboard.press('Enter');await page.waitForURL(base+'/story/0');
    rect=await open(2);
    await mouse(-140);await current(1);await mouse(-135);await current(0);
    await page.mouse.click(x(),y());await page.waitForURL(base+'/story/0');
    rect=await open(3,'&legacy');await mouse(-132);await current(1);
    rect=await open(3,'&preview');await mouse(-181);await current(1);
    await page.waitForTimeout(260);await shot('slide-admin-preview');
    await mouse(180);await current(0);
    await open(1,'&preview');rect=await open(1);
    assert.equal(await page.locator('.swipe-enabled').count(),0);
    await page.mouse.click(x(),y());await page.waitForURL(base+'/story/0');
    await open(0);assert.equal(await page.locator('.swipe-enabled').count(),0);
    await page.mouse.move(0,0);
    rect=await open(3);
    await page.waitForFunction(()=>document.querySelectorAll('.home-carousel-dot')[1].classList.contains('active'),null,{timeout:5400});
    await current(1);
    await page.emulateMedia({reducedMotion:'reduce'});
    await page.waitForTimeout(3700);await current(1);
    await mouse(-190);await current(2);
    assert.equal(await track.evaluate(el=>el.getAnimations({subtree:true}).length),0);
    await dice(mouse);
    await dice(mouse,true);
  }
  assert.deepEqual(errors,[]);
  console.log(engine.name(),phone?'touch':'mouse and keyboard','passed');
 }finally{await browser.close();}
}
const results=await Promise.allSettled([run(chromium,false),run(webkit,false),run(chromium,true)]);
for(const [i,result] of results.entries())if(result.status==='rejected'){
  console.error(['Chrome desktop','WebKit desktop','Chrome touch'][i],result.reason);
  process.exitCode=1;
}
