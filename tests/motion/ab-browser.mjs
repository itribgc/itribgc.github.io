// node tests/motion/ab-browser.mjs [--webkit]. No Firebase client or live data.
// Only the browser, styles, views and form logic are real. Remote requests are denied.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {nightKey} from '../../assets/js/night-decor.mjs';
const {chromium,webkit}=createRequire(import.meta.url)('playwright');
const wk=process.argv.includes('--webkit');
const browser=await (wk?webkit.launch():chromium.launch({channel:'chrome'}));
const origin='http://127.0.0.1:4123';
const read=path=>readFile(new URL('../../'+path,import.meta.url),'utf8');
const mock={
  '/site-notices/ids.mjs':'export const forumIds=async()=>new Map();',
  '/cabin/community.mjs':`export const activities=()=>document.createElement('div'),
    officialPortrait=()=>[document.createElement('i'),document.createTextNode('守夜人-官方')],
    memberRealName=async()=>'測試員';`,
  '/cabin/authors.mjs':'export const currentOfficer=async()=>false;',
  '/cabin/store.mjs':`export const cabinStore=()=>({
    load:async()=>({items:[],name:'測試員',balance:0,look:{banner:window.banner,bio:''},owned:new Set(),policy:{}}),
    syncAwards:async()=>[]
  });`
};
const paths=['assets/css/club-navigation','official-chat/chat','activities/survey','site-notices/site','news/press','cabin/style'];
const doc=`<!doctype html><html lang="zh-Hant"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
${paths.map(f=>'<link rel="stylesheet" href="/'+f+'.css">').join('')}
<style>
  body{margin:0;font:16px/1.55 sans-serif;background:#fffbef;color:#193d38}
  body.dark-mode{background:#25292c;color:#faf2e0}
  main{width:min(95vw,790px);margin:0 auto}
  #_sidebar{position:fixed;left:0;top:0;width:min(100vw,330px);height:90vh;background:#133239;z-index:5;transform:translateX(-110%)}
  #homeCarousel{height:240px;background:linear-gradient(#19353a,#2a6760);border-radius:18px}
  .firebase-comment-item{padding:20px;border:1px solid #788f8c;border-radius:1rem}
  night-author{width:35px;height:35px;background:#daae66;border-radius:50%}
  .guide-card-cover{width:100px;height:65px;background:#29716f}
  .guide-editor{display:grid;gap:16px}.guide-editor input{padding:12px}
</style>
<body><div id="_navbar"><div class="nav-btn-bar"></div></div><header id="_sidebar"></header>
<main class="layout-post"></main><script src="/site-notices/discussion.js"></script></body></html>`;
const dest=process.env.MOTION_SHOTS;
for(const [when,expected] of [
  ['2026-12-27T09:59Z',''],['2026-12-27T10:00Z','2026-12-27'],
  ['2026-12-27T16:15Z','2026-12-27'],['2026-12-27T21:59Z','2026-12-27'],
  ['2026-12-27T22:00Z',''],['2026-12-28T10:00Z','2026-12-28']
])assert.equal(nightKey(new Date(when)),expected);
const errors=[];
try{
 for(const [width,reduce,theme] of [[375,false,'dark'],[1180,false,'light'],[320,true,'light'],[1024,true,'dark']]){
  const p=await browser.newPage({viewport:{width,height:810},locale:'zh-TW',hasTouch:width<600,
    reducedMotion:reduce?'reduce':'no-preference',colorScheme:theme});
  p.setDefaultTimeout(5500);
  p.on('pageerror',e=>{errors.push(e.message);console.error(e.stack?.slice(0,350));});
  await p.route('**/*',async r=>{
    const url=new URL(r.request().url()),path=url.pathname;
    if(url.origin!==origin)return r.abort();
    if(path==='/')return r.fulfill({contentType:'text/html',body:doc});
    if(!/^\/[\w./-]+\.(m?js|css)$/.test(path))return r.abort();
    const body=mock[path]??await read(path.slice(1));
    return r.fulfill({contentType:path.endsWith('css')?'text/css':'text/javascript',body});
  });
  const l=s=>p.locator(s);
  const shot=async (name,time)=>{
    if(!dest)return;
    if(time)await p.evaluate(time=>document.getAnimations().forEach(a=>{a.currentTime=time;}),time);
    await p.screenshot({path:dest+'/'+(wk?'wk':'cr')+'-'+width+'-'+name+'.png'});
  };
  const reset=async()=>p.evaluate(()=>{window.scrollTo(0,0);document.querySelector('main').replaceChildren();});
  const active=async query=>l(query).first().evaluate(n=>getComputedStyle(n).animationName!=='none');
  await p.clock.setFixedTime(new Date('2026-12-27T14:00Z'));
  await p.goto(origin);
  await p.evaluate(theme=>{
    document.body.className=theme+'-mode';
    const user=window.actor={uid:'demo'};
    window.subs=new Map();
    const db=window.db={collection(name){return {
      doc(){return this;},collection:db.collection,where(){return this;},orderBy(){return this;},limit(){return this;},
      onSnapshot(a,b){subs.set(name,typeof a==='function'?a:b);return ()=>subs.delete(name);},
      set:async()=>{},get:async()=>({size:0,data:()=>null,docs:name==='guides'?Array.from({length:5},(_,i)=>({
        id:'demo'+i,data:()=>({authorUid:'other',title:'文章 '+i,category:i===4?'社團':'桌遊'})
      })):[]})
    };},runTransaction:async fn=>fn({get:async()=>({exists:false,data:()=>({seen:[]})}),set(){},update(){}})};
    window.staff=true;
    window.firebase={apps:[{}],auth:()=>({currentUser:user}),firestore:()=>db};
    window.BGCMemberLabPolicy={ADMIN_UID:'admin'};
    window.BGCEnrollment={ready:()=>true,staff:()=>staff,watch:fn=>fn(user)};
    window.area=document.querySelector('main');
    window.effects=[];
    const animate=Element.prototype.animate;
    Element.prototype.animate=function(frames,timing){
      if(timing?.id)effects.push([timing.id,this.className?.baseVal||this.className]);
      return animate.call(this,frames,timing);
    };
  },theme);
  // A04. Use a field already filled by the player and an exact game match.
  const defaults=await p.evaluate(async()=>{
    area.innerHTML='<textarea></textarea><div class="survey-limits"><input name="a-minimum" value="4"><input name="a-maximum"><input name="a-minutes"></div>';
    const {attachDefaults}=await import('/registrations/plan-defaults.mjs');
    const title=area.querySelector('textarea');
    attachDefaults(area,s=>s==='測試桌遊'?s:'',()=>({players:'3–6 人',time:'60 分鐘'}));
    title.value='測試桌遊';title.dispatchEvent(new Event('input'));
    const values=[...area.querySelectorAll('input')].map(f=>f.value);
    return {values,count:effects.filter(([id])=>id==='plan-suggested').length};
  });
  assert.deepEqual(defaults,{values:['4','6','60'],count:reduce?0:2});
  // A02. Check both recipients and preserve the document boundary after an acknowledgement.
  for(const inbox of [true,false]){
    await reset();
    await p.evaluate(async inbox=>{
      const {chatWindow}=await import('/official-chat/window.mjs');
      window.exitChat=chatWindow({user:actor,db,memberName:'測試員',recipient:inbox?'peer':undefined});
      window.messages=read=>subs.get('messages')({metadata:{},docs:Array.from({length:12},(_,i)=>({
        id:'msg'+i,ref:{},data:()=>({senderMode:inbox?'member':'official',read:read||i>5,text:'訊息 '+i,
        sentAt:{toDate:()=>new Date(1760000000000-i*60000)}})
      }))});
      messages(false);
    },inbox);
    const line=l('.chat-resume-label');
    await line.waitFor();
    assert.equal(await line.count(),1);
    assert.equal(await line.evaluate(n=>getComputedStyle(n,'::after').animationName),reduce?'none':'chat-first-line');
    assert.equal(await l('.chat-resume p').textContent(),'訊息 5');
    assert.equal(await line.evaluate(n=>{const a=n.getBoundingClientRect(),b=n.closest('ol').getBoundingClientRect();
      return a.left>=b.left-1&&a.right<=b.right+1&&a.top>=b.top-2&&a.top<b.bottom;}),true);
    if(inbox)await shot('chat');
    await p.evaluate(()=>messages(true));
    assert.equal(await line.count(),1);
    await l('.thread-search').click();
    await l('#inbox-history-search').fill('找不到');
    assert.equal(await line.isVisible(),false);
    await l('.thread-close').click();
    await l('.club-thread').waitFor({state:'detached'});
  }
  // A05. Render the actual shadow DOM at fractional / full / missing weights and as a member.
  for(const [weight,staff] of [[174,true],[500,true],[null,true],[174,false]]){
    await p.evaluate(async([weight,staff])=>{
      const {showShelf}=await import('/meetings/rulebooks/shelf.mjs');
      const game={id:'test',name:'試玩桌遊',canonical:'試玩桌遊',books:[],aids:[],tips:['先看一下手牌。'],
        intro:'一起試玩。',players:'5–10 人',time:'30 分鐘',genre:'桌遊',
        art:()=>({cover:'',level:weight?'複雜度 '+(weight/100).toFixed(2)+' / 5':'複雜度未設定',weight100:weight})};
      window.bookAbort=new AbortController();
      await showShelf(new Map([[game.id,game]]),game.id,bookAbort,{profile:()=>({}),edit:staff?()=>{}:null});
    },[weight,staff]);
    const stones=l('.book-gems > i > i');
    if(weight&&staff){
      assert.deepEqual(await stones.evaluateAll(nodes=>nodes.map(n=>n.style.width)),weight===500?Array(5).fill('100%'):['100%','74%','0%','0%','0%']);
      assert.equal(await active('.book-gems > i > i'),!reduce);
      assert.ok(await l('.book-gems').evaluate(n=>n.getBoundingClientRect().right<=innerWidth));
      if(weight===174)await shot('gems');
    }else assert.equal(await stones.count(),0);
    await p.evaluate(()=>bookAbort.abort());
  }
  // A06. Use the real reply button produced by the discussion code.
  await p.evaluate(()=>{
    area.innerHTML='<article class="firebase-comment-item">'+BGCDiscussion.authorLink('p','社員甲')+
      '<p class="firebase-comment-content">下次開桌一起玩。</p><button class="firebase-like-btn">👍</button></article>';
    const controller=BGCDiscussion.controller(db,'guide:test',()=>({user:actor,displayName:'測試員'}));
    controller.afterRender(area,[{id:'main',data:{displayName:'社員甲',likeCount:0}}]);
    area.querySelector('.club-reply').click();
  });
  assert.equal(await l('.club-reply-form textarea').count(),1);
  assert.equal(await p.evaluate(()=>effects.some(([id])=>id==='reply-trace')),!reduce);
  await shot('reply',500);
  await l('.club-reply').click();
  assert.equal(await l('.club-reply-trace').count(),0);
  // A07. Verify real save validation, input focus and no markup inserted in a post.
  await reset();
  await p.evaluate(async()=>{
    area.innerHTML='<div id="newsroom" class="press"></div>';
    const {editor}=await import('/news/editor.mjs');
    editor(area.firstElementChild,{}, {active:()=>true});
  });
  await l('.press-save .press-main').click();
  await l('[data-title][data-missing-entry]').waitFor();
  assert.equal(await active('[data-title]'),!reduce);
  await l('[data-title]').fill('測試標題');
  assert.equal(await l('[data-missing-entry]').count(),0);
  await l('.press-save .press-main').click();
  await l('.press-edit[data-missing-entry]').waitFor();
  assert.equal(await l('.press-edit').innerHTML(),'');
  assert.equal(await p.evaluate(()=>document.activeElement.classList.contains('press-edit')),true);
  await shot('editor',530);
  // A08. Dismissing the bell dot does not acknowledge individual rows.
  await reset();
  await p.evaluate(async()=>{
    const {mountBell}=await import('/site-notices/bell.mjs');
    window.stopBell=mountBell(db,actor,true);
    subs.get('webNoticeReads')({metadata:{},data:()=>({seen:[]})});
    subs.get('notices')({metadata:{},docs:[1,2].map(n=>({id:'n'+n,
      data:()=>({title:'消息 '+n,body:'測試',at:{seconds:n,nanoseconds:0,toDate:()=>new Date(n*1000)}})}))});
  });
  await l('.club-bell').click();
  assert.equal(await l('.club-alert-item.has-wax').count(),2);
  await shot('bell');
  assert.equal(await l('.club-alert-item').first().evaluate(n=>{n.click();return !!document.querySelector('.club-broken-wax');}),!reduce);
  await l('.club-alert-back').click();
  assert.equal(await l('.club-alert-item.is-read').count(),1);
  assert.equal(await l('.club-alert-item.has-wax').count(),1);
  await p.evaluate(()=>stopBell());
  // A10. Filters never change a real count or discard the selected question.
  await p.evaluate(async()=>{
    const {results}=await import('/activities/results.mjs');
    area.innerHTML='<div id="activity-surveys"></div>';
    const store={watch:()=>()=>{},results:(_,fn)=>{window.sendRows=fn;return ()=>{};}};
    results({root:area.firstElementChild,store,staff:true,valid:()=>true,dispose:()=>{}},
      {id:'a',title:'歡迎新夥伴',status:'closed',blocks:[
        {kind:'single',label:'時段',options:['上午','下午']},
        {kind:'text',label:'備註',options:[]},
        {kind:'multi',label:'有興趣的活動',options:['新手教學','自由開桌']}]});
    window.responses=Array.from({length:12},(_,i)=>({id:i,name:'夥伴'+i,going:true,
      answers:{q0:i%2?'上午':'下午',q2:i<7?['新手教學','自由開桌']:['自由開桌']}}));
    sendRows(responses);
  });
  assert.equal(await l('.sv-graphs section:visible').count(),2);
  await l('[data-topic="q2"]').click();
  assert.equal(await l('.sv-graphs section:visible').count(),1);
  assert.deepEqual(await l('[data-graph=q2] strong').allTextContents(),['7 人','12 人']);
  assert.equal(await p.evaluate(()=>effects.some(([id])=>id==='survey-tally')),!reduce);
  await p.evaluate(()=>sendRows(responses.slice(0,9)));
  assert.deepEqual(await l('[data-graph=q2] strong').allTextContents(),['7 人','9 人']);
  assert.equal(await l('[data-topic=q2]').getAttribute('aria-pressed'),'true');
  await shot('poll');
  // B05. Only the first three cover surfaces move, with no motion on repeated selection.
  await reset();
  await p.evaluate(()=>{
    area.innerHTML='<button class="guide-filter-btn" data-category="桌遊">桌遊</button>'+
      '<button class="guide-filter-btn" data-category="社團">社團</button><div id="guideList"></div>';
  });
  await p.addScriptTag({url:'/assets/js/guide-list.js'});
  await l('.guide-card-cover').first().waitFor();
  await l('button[data-category="桌遊"]').click();
  await p.waitForFunction(()=>document.querySelectorAll('.guide-card-cover').length===4);
  await l('button[data-category="桌遊"]').click();
  await p.waitForFunction(()=>document.querySelectorAll('.guide-card-cover').length===4);
  assert.deepEqual(await p.evaluate(()=>effects.filter(([id])=>id==='forum-deal').map(([,cls])=>cls.split(' ')[0])),
    reduce?[]:Array(3).fill('guide-card-cover'));
  await p.evaluate(()=>{staff=false;});
  await l('button[data-category="社團"]').click();
  await p.waitForFunction(()=>document.querySelectorAll('.guide-card-cover').length===1);
  assert.equal(await p.evaluate(()=>effects.filter(([id])=>id==='forum-deal').length),reduce?0:3);
  await p.evaluate(()=>{staff=true;});
  // B06. Built-in backgrounds only, with no effect for a regular member.
  await reset();
  for(const [banner,role,on] of [['starter-color-3','staff',true],['p-banner-0','staff',true],
      ['custom-banner','staff',false],['p-banner-0','member',false]]){
    await p.evaluate(async([banner,role])=>{
      area.innerHTML='<section class="nw" data-cabin="user"><p role="status"></p><div data-room></div></section>';
      const {mount}=await import('/cabin/app.mjs');
      window.banner=banner;
      window.exitRoom=mount(area.firstElementChild,actor,role);
    },[banner,role]);
    await l('.nw-profile').waitFor();
    assert.equal(await l('.nw-lodge').count(),on?1:0);
    if(on){
      assert.equal(await active('.nw-windows'),!reduce);
      assert.ok(await l('.nw-lodge').evaluate(el=>{
        const box=el.getBoundingClientRect(),frame=el.closest('.nw-profile').getBoundingClientRect();
        return box.right<=frame.right&&box.left>=frame.left&&box.left>document.querySelector('.nw-face').getBoundingClientRect().right;
      }));
    }
    if(banner==='starter-color-3')await shot('room',1450);
    await p.evaluate(()=>exitRoom());
  }
  // B01, B02, B03, B08, B10. Start after authentication, never replay the same
  // night's flyby, work after async article rendering and remove every listener.
  await reset();
  await p.evaluate(async()=>{
    document.documentElement.setAttribute('data-watchfire','');
    area.innerHTML='<h1 class="page-title">首頁</h1><section data-directory="club-admin"></section>'+
      '<div id="homeCarousel"></div><article class="post"><header><h1 class="post-title">測試文章</h1></header></article>'+
      '<div style="height:125vh"></div><hr class="dingbat"><footer role="contentinfo">守夜人</footer>';
    window.decor=await import('/assets/js/night-decor.mjs');
    window.end=decor.decorate();
  });
  await p.waitForFunction(()=>!!document.querySelector('link[href*=night-decor]')?.sheet);
  assert.equal(await l('.night-mark').count(),0);
  await p.evaluate(()=>document.documentElement.removeAttribute('data-watchfire'));
  await l('.night-clock.is-awake').waitFor();
  await l('.night-vine.is-awake').waitFor();
  if(!reduce)await l('.night-flight').waitFor({state:'attached'});
  assert.equal(await l('.night-flight').count(),reduce?0:1);
  assert.equal(await active('.night-gear'),!reduce);
  assert.equal(await active('.night-stem'),!reduce);
  assert.equal(await l('.night-stars.is-awake').count(),0);
  await shot('marks',1280);
  await p.evaluate(()=>{document.getElementById('_sidebar').style.transform='none';});
  await l('.night-lantern.is-awake').waitFor();
  assert.equal(await active('.night-swing'),!reduce);
  await shot('lamp');
  await p.evaluate(()=>{document.getElementById('_sidebar').style.transform='';});
  await l('.night-lantern.is-awake').waitFor({state:'detached'});
  await l('footer').scrollIntoViewIfNeeded();
  await l('.night-stars.is-awake').waitFor();
  assert.equal(await active('.night-detail'),!reduce);
  await shot('stars',1980);
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  await p.evaluate(()=>{end();window.scrollTo(0,0);area.className='';area.innerHTML='<h1 class="page-title">首頁</h1><div id="homeCarousel"></div><section id="guideDetail"></section>';window.end=decor.decorate();});
  await l('.night-lantern').waitFor({state:'attached'});
  await p.evaluate(()=>{document.querySelector('#guideDetail').innerHTML='<div class="guide-detail-title-wrap"><h1>論壇文章</h1></div>';});
  await l('.night-vine.is-awake').waitFor();
  assert.equal(await l('.night-flight').count(),0);
  await p.evaluate(()=>{end();area.innerHTML='<div data-mode="read" id="newsroom"><article class="press-story"><h2>首頁新文</h2></article></div>';window.end=decor.decorate();});
  await l('.night-vine').waitFor();
  await p.evaluate(()=>{end();window.end=decor.decorate();end();});
  assert.equal(await l('.night-mark').count(),0);
  assert.deepEqual(errors,[]);
  console.log(wk?'WebKit':'Chrome',width,theme,reduce?'reduced':'animated','14 effects OK');
  await p.close();
 }
}finally{await browser.close();}
