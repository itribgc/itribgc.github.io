// Local Firebase SDK and demo-club-chat only. See tests/operations/README.md.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createRequire} from 'node:module';
import {runInContext} from 'node:vm';
import {port,ADMIN_UID,member,patch,makeToken,read,runtime} from '../operations/local.mjs';

const {chromium,webkit}=createRequire(import.meta.url)('playwright');
const sdk=process.env.SURVEY_FIREBASE_DIR,shots=process.env.SURVEY_SHOTS;
assert.ok(sdk&&port===8265);
const host='http://127.0.0.1:'+port;
const FixtureDate=runInContext('Date',runtime);
const file=path=>readFile(new URL('../../'+path,import.meta.url),'utf8');
const html=await file('_includes/officer-inbox.html');
const direct=await file('_includes/official-chat-thread.html');
const navbar=await file('_includes/staff-service-navbar.html');
const theme=process.env.SURVEY_THEME?await readFile(process.env.SURVEY_THEME,'utf8'):'';
const engine=process.argv.includes('--webkit')?webkit:chromium;
const small=!process.argv.includes('--desktop'),dark=!process.argv.includes('--light');
const operator=process.argv.includes('--admin')?ADMIN_UID:'inboxOperator';
const users=[['inboxFirst','松果'],['inboxMiddle','小樹'],['inboxLast','山雀']];
const chat=uid=>'pilotOfficialChats/'+uid;
const now=Date.now();
async function incoming(uid,number,text,at,unread=false,count=unread?1:0){
 const mid=String(number).padStart(20,'0'),stamp=new FixtureDate(at);
 await patch(chat(uid)+'/messages/'+mid,{senderMode:'member',senderUid:uid,read:!unread,counted:true,sentAt:stamp,text});
 await patch(chat(uid),{lastMode:'member',lastText:text,lastId:mid,lastAt:stamp,unreadMembers:count});
}
await member(operator,true);
await patch('memberNames/'+operator,{realName:'測試幹部',at:new FixtureDate(now)});
await member('inboxGuest');
for(const [i,[uid,name]] of users.entries()){
 await member(uid,true);
 await patch('memberNames/'+uid,{realName:name,at:new FixtureDate(now)});
 await incoming(uid,1,'例會提問 '+(i+1),now-i*4000,i===1);
}
for(let j=1;j<=30;j++){
 await incoming('inboxLast',j,'遊戲討論 '+j,now-60000+j*1000);
}
const browser=await engine.launch(engine===chromium?{channel:'chrome'}:{});
const errors=[];
async function visit(uid,memberId='',route='/officer-center/'){
 const width=Number(process.env.WIDTH)||(small?390:1280);
 const p=await browser.newPage({viewport:{width,height:small?844:920},hasTouch:small,colorScheme:dark?'dark':'light',locale:'zh-TW'});
 p.setDefaultTimeout(10500);
 await p.addInitScript(()=>{
  const original=Element.prototype.animate;
  window.returns=[];window.opens=[];window.arrivals=[];window.portraitAtStart=false;
  Element.prototype.animate=function(frames,options){
   if(options?.id?.startsWith('return-'))window.returns.push(options.id);
   if(options?.id?.startsWith('open-'))window.opens.push(options.id);
   if(options?.id?.startsWith('night-inbox-'))window.arrivals.push(options.id);
   if(options?.id==='night-inbox-arrival')window.portraitAtStart=!!this.querySelector('night-author .club-face');
   return original.call(this,frames,options);
  };
 });
 p.on('pageerror',e=>errors.push(e.name));
 await p.route('**/*',async r=>{
  const url=new URL(r.request().url()),path=url.pathname;
  if(url.origin!==host)return r.abort();
  if(/^\/(google\.firestore\.|v1\/)/.test(path))return r.continue();
  if(path===route){
   const who=JSON.stringify({uid});
   const role=uid===operator?'staff':'member';
   const shell=route==='/shell/';
   const page=shell?`<div id="_navbar"><div class="nav-btn-bar"></div></div>${navbar}
     <link rel="stylesheet" href="/official-chat/chat.css?v=e1">
     <script>window.BGCEnrollment={staff:()=>${uid===operator},ready:()=>true,watch:f=>{f(user);return ()=>{}}}</script>
     <script type="module" src="/official-chat/entry.mjs?v=f2"></script>`:
     route==='/official-chat/'?direct:html;
   return r.fulfill({contentType:'text/html;charset=utf-8',body:`<!doctype html>
    <html lang="zh-Hant" data-service-role="${role}" data-community="${role}">
    <meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
    <link rel="stylesheet" href="/theme.css"><link rel="stylesheet" href="/cabin/community.css">
    <body class="${dark?'dark':'light'}-mode">
    <script src="/firebase-app-compat.js"></script><script src="/firebase-firestore-compat.js"></script>
    <script>
     const user=${who};
     sessionStorage.setItem('club-avatar-v1:'+user.uid+':chosen',String(Date.now()+60000));
     window.BGCMemberLabPolicy={ADMIN_UID:${JSON.stringify(ADMIN_UID)}};
     firebase.initializeApp({projectId:'demo-club-chat',apiKey:'demo-key',appId:'demo-app'});
     const db=firebase.firestore();db.settings({experimentalForceLongPolling:true});
     db.useEmulator('127.0.0.1',${port},{mockUserToken:${JSON.stringify(makeToken(uid))}});
     firebase.auth=()=>({currentUser:user});window.chatPreview={db,user};
    </script>
    <script type="module">import {setCabinAccess} from '/cabin/entry.mjs';setCabinAccess(user,${uid===operator});</script>
    <main>${page}</main></body></html>`});
  }
  if(/^\/firebase-(app|firestore)-compat\.js$/.test(path))return r.fulfill({contentType:'text/javascript',path:resolve(sdk,path.slice(1))});
  if(path==='/theme.css')return r.fulfill({contentType:'text/css',body:theme+'\n'+await file('assets/css/custom.css')+
    '\nhtml,body{margin:0;padding:0;visibility:visible;opacity:1}body.light-mode{background:#fff9ed;color:#292d31}body.dark-mode{background:#292d31;color:#f1f1f1}main{max-width:920px;padding:1rem .7rem;margin:auto;box-sizing:border-box}'});
  if(/^\/(cabin|news|admin|site-notices|pwa-test|newsletter|officer-center|official-chat|assets|meetings|points|guides|membership)\/[\w./-]+\.(m?js|css|woff2?|ttf|webp|png|svg)$/.test(path)&&!path.includes('..')){
   return r.fulfill({path:fileURLToPath(new URL('../..'+path,import.meta.url)),
    ...(path.endsWith('.mjs')?{contentType:'text/javascript'}:{})});
  }
  return r.fulfill({status:404});
 });
 await p.goto(host+route+(memberId?'?from=notification&member='+memberId:''));
 return p;
}
const quit=p=>p.evaluate(()=>firebase.firestore().terminate());
const hit=el=>small?el.tap():el.click();
try{
 const p=await visit(operator);
 const ticket=who=>p.locator('.ticket').filter({hasText:who});
 const [a,b,c]=users.map(([,name])=>ticket(name));
 const thread=p.locator('#official-chat'),input=thread.locator('textarea');
 const filter=p.locator('.inbox-search input');
 const dialog=p.getByRole('dialog');
 const close=p.getByRole('button',{name:'關閉聊天室'});
 const magnifier=p.getByRole('button',{name:'搜尋歷史訊息'});
 const log=thread.locator('ol');
 const attached=async row=>{
  await input.waitFor();
  assert.equal(await dialog.count(),1);
  assert.equal(await row.getAttribute('aria-haspopup'),'dialog');
  assert.equal(await dialog.getAttribute('id'),await row.getAttribute('aria-controls'));
  assert.equal(await dialog.locator('#inbox-person').textContent(),await row.locator('.member-id').evaluate(e=>e.childNodes[1].textContent));
  assert.ok(await dialog.evaluate(el=>{
   const r=el.getBoundingClientRect(),field=el.querySelector('textarea').getBoundingClientRect();
   return el.matches(':modal')&&r.left>=0&&r.right<=innerWidth+1&&r.top>=-1&&r.bottom<=innerHeight+1&&
    field.top>r.top&&field.bottom<=r.bottom&&el.scrollWidth<=el.clientWidth+1&&document.documentElement.scrollWidth<=innerWidth+1;
  }));
 };
 const closed=async()=>{
  await p.locator('#inbox-thread[open]').waitFor({state:'detached'});
  assert.equal(await p.locator('#official-chat').count(),0);
 };
 await b.waitFor();await b.locator('.unread-badge').waitFor();
 const inboxTab=p.getByRole('tab',{name:'服務收件匣'});
 const noticesTab=p.getByRole('tab',{name:'訊息與通知中心'});
 const title=p.locator('.broadcasts input[name=title]');
 assert.equal(await inboxTab.getAttribute('aria-selected'),'true');
 assert.equal(await title.count(),0);
 const sameRow=await p.locator('.ops-tabs button').evaluateAll(tabs=>tabs.map(el=>el.offsetTop));
 assert.ok(sameRow.length===2&&sameRow[0]===sameRow[1]);
 await filter.fill('小樹');
 await hit(noticesTab);
 await title.waitFor();
 assert.equal(await filter.isVisible(),false);
 assert.equal(await p.getByRole('tabpanel').count(),1);
 await title.fill('未送出的廣播草稿');
 await p.locator('.broadcasts textarea[name=body]').fill('切回來時還在');
 assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
 if(shots)await p.screenshot({path:resolve(shots,'notices-'+engine.name()+'-'+p.viewportSize().width+'.png')});
 await noticesTab.press('ArrowRight');
 assert.equal(await inboxTab.getAttribute('aria-selected'),'true');
 assert.equal(await filter.inputValue(),'小樹');
 assert.equal(await p.locator('.ticket:visible').count(),1);
 await inboxTab.press('Home');
 assert.equal(await title.inputValue(),'未送出的廣播草稿');
 assert.equal(await p.locator('.broadcasts textarea[name=body]').inputValue(),'切回來時還在');
 await hit(inboxTab);
 await filter.fill('');
 if(shots)await p.screenshot({path:resolve(shots,'tickets-'+engine.name()+'-'+p.viewportSize().width+'.png')});
 console.log('PASS staff tabs, draft, filter, lazy history, keyboard navigation');
 // No initial movement. Keep a held ticket in place until the pointer is released.
 assert.deepEqual(await p.evaluate(()=>window.arrivals),[]);
 await b.locator('night-author .club-face').waitFor();
 await a.evaluate(el=>el.dispatchEvent(new PointerEvent('pointerdown',{pointerId:4,isPrimary:true,bubbles:true})));
 await incoming('inboxMiddle',10,'已收到試閱資料',now+700,true);
 await p.waitForTimeout(260);
 assert.match(await p.locator('.ticket').first().textContent(),/松果/);
 await p.evaluate(()=>window.dispatchEvent(new PointerEvent('pointercancel',{pointerId:4,isPrimary:true})));
 await p.locator('.ticket').first().filter({hasText:'已收到試閱資料'}).waitFor();
 await p.waitForFunction(()=>window.arrivals.includes('night-inbox-arrival'));
 assert.ok(await p.evaluate(()=>window.arrivals.includes('night-inbox-shift')));
 assert.equal(await p.evaluate(()=>window.portraitAtStart),true);
 if(shots)await p.screenshot({path:resolve(shots,'arrival-'+engine.name()+'-'+p.viewportSize().width+'.png')});
 await p.emulateMedia({reducedMotion:'reduce'});
 await incoming('inboxFirst',10,'本機動態測試',now+800);
 await p.locator('.ticket').first().filter({hasText:'本機動態測試'}).waitFor();
 assert.equal(await p.evaluate(()=>window.arrivals.filter(n=>n==='night-inbox-arrival').length),1);
 await p.emulateMedia({reducedMotion:'no-preference'});
 console.log('PASS incoming sort, held ticket and reduced motion');
 // A long results page should stay in place behind the dialog.
 await p.locator('main').evaluate(el=>{el.style.paddingBlock='125vh';});
 const before=await b.evaluate(el=>{el.scrollIntoView({block:'center',behavior:'instant'});return scrollY;});
 assert.ok(before>0);
 await hit(b);await attached(b);
 assert.deepEqual(await p.evaluate(()=>window.opens),['open-inbox']);
 await thread.getByText('例會提問 2',{exact:true}).waitFor();
 await b.locator('.unread-badge').waitFor({state:'detached'});
 assert.equal(await dialog.locator('input[type=search]:visible').count(),0);
 if(shots)await p.screenshot({path:resolve(shots,'chat-'+engine.name()+'-'+(small?'phone':'desktop')+'.png')});
 await input.fill('小樹的回覆草稿');
 await input.evaluate(el=>{el.dataset.marker='same';el.setSelectionRange(1,4);});
 await incoming('inboxMiddle',2,'補充訊息',now+2000);
 await p.locator('.ticket').first().filter({hasText:'補充訊息'}).waitFor();
 await thread.getByText('補充訊息',{exact:true}).waitFor();
 await attached(b);
 assert.ok(await input.evaluate(el=>document.activeElement===el&&el.dataset.marker==='same'&&el.selectionStart===1&&el.selectionEnd===4));
 await incoming('inboxFirst',2,'後續問題',now+3000);
 await p.locator('.ticket').first().filter({hasText:'後續問題'}).waitFor();
 await attached(b);assert.equal(await input.inputValue(),'小樹的回覆草稿');
 await hit(close);await closed();
 assert.deepEqual(await p.evaluate(()=>window.returns),['return-inbox']);
 assert.ok(Math.abs(await p.evaluate(()=>scrollY)-before)<3,'restore inbox scroll position');
 assert.ok(await b.evaluate(el=>el===document.activeElement));
 await hit(a);await attached(a);assert.equal(await input.inputValue(),'');
 await input.fill('松果的回覆草稿');
 await p.keyboard.press('Escape');await closed();
 await hit(b);await attached(b);assert.equal(await input.inputValue(),'小樹的回覆草稿');
 if(small)await p.touchscreen.tap(3,3);else await p.mouse.click(3,3);
 await closed();
 await filter.fill('找不到這個人');await p.getByText('沒有符合的對話。').waitFor();
 await filter.fill('補充訊息');assert.equal(await p.locator('.ticket:visible').count(),1);
 await hit(b);await attached(b);await hit(close);await closed();
 assert.equal(await filter.inputValue(),'補充訊息');
 await filter.fill('');await hit(c);await attached(c);
 await thread.getByText('遊戲討論 30',{exact:true}).waitFor();
 assert.equal(await log.locator('li').count(),25);
 await log.locator('li:last-child night-author .club-face').waitFor();
 if(shots)await p.screenshot({path:resolve(shots,'chat-long-'+engine.name()+'-'+(small?'phone':'desktop')+'.png')});
 const latest=()=>log.evaluate(el=>el.scrollTop>0&&el.scrollHeight-el.clientHeight-el.scrollTop<3);
 assert.ok(await latest(),'open directly at the latest message');
 if(small){
  await input.focus();
  await p.setViewportSize({width:p.viewportSize().width,height:420});
  await p.waitForFunction(()=>document.querySelector('dialog').getBoundingClientRect().bottom<=innerHeight);
  await attached(c);
  assert.ok(await latest(),'keep last message visible after viewport shrinks');
  if(shots)await p.screenshot({path:resolve(shots,'chat-compact-'+engine.name()+'.png')});
  await p.setViewportSize({width:p.viewportSize().width,height:844});
  await p.waitForFunction(()=>document.querySelector('dialog').getBoundingClientRect().height>600);
 }
 await log.evaluate(el=>el.scrollTop=0);
 await hit(thread.locator('#older'));
 await thread.getByText('遊戲討論 1',{exact:true}).waitFor({state:'attached'});
 assert.equal(await log.locator('li').count(),30);
 await log.evaluate(el=>el.scrollTop=60);
 await incoming('inboxLast',31,'新來訊',now+4000,true);
 await thread.getByText('新來訊',{exact:true}).waitFor({state:'attached'});
 assert.ok(Math.abs(await log.evaluate(el=>el.scrollTop)-60)<3,'incoming message must not interrupt reading older history');
 const jump=thread.getByRole('button',{name:'查看最新訊息'});
 await jump.waitFor();
 assert.equal(await jump.textContent(),'↓ 1 則新訊息');
 await incoming('inboxLast',32,'第二個訊息',now+4200,true,2);
 await jump.filter({hasText:'2 則新訊息'}).waitFor();
 assert.ok(await jump.evaluate(el=>{
  const box=el.getBoundingClientRect(),room=el.closest('#official-chat');
  return box.top>=room.querySelector('ol').getBoundingClientRect().bottom-1&&
   box.bottom<=room.querySelector('.chat-composer').getBoundingClientRect().top+1;
 }));
 assert.ok(Math.abs(await log.evaluate(el=>el.scrollTop)-60)<3);
 assert.equal((await read(chat('inboxLast'))).unreadMembers,2);
 await hit(jump);
 await p.waitForFunction(()=>{const l=document.querySelector('#official-chat ol');return l.scrollHeight-l.scrollTop-l.clientHeight<4;});
 await jump.waitFor({state:'hidden'});
 await c.locator('.unread-badge').waitFor({state:'detached'});
 await hit(magnifier);
 const search=thread.locator('input[type=search]');
 await search.fill('遊戲討論 19');assert.equal(await log.locator('li:visible').count(),1);
 await hit(magnifier);
 assert.equal(await log.locator('li:visible').count(),32);
 assert.ok(await latest());
 await hit(close);await closed();
 await hit(a);await attached(a);
 assert.equal(await input.inputValue(),'松果的回覆草稿');
 await hit(thread.locator('button[type=submit]'));
 await thread.locator('li.mine').getByText('松果的回覆草稿').waitFor();
 await thread.locator('[data-staff-reply]').filter({hasText:'測試幹部'}).waitFor();
 assert.equal((await read(chat('inboxFirst'))).lastText,'松果的回覆草稿');
 assert.equal((await read(chat('inboxMiddle'))).lastText,'補充訊息');
 assert.equal(await input.inputValue(),'');
 await quit(p);await p.close();
 // Toolbar and notification links both open only the signed-in account.
 const personal=await visit(operator,'','/shell/');
 const button=personal.locator('staff-service-links a[href="/official-chat/"]');
 const own=personal.locator('#personal-thread[open]');
 await hit(button);
 await own.locator('textarea').fill('只給官方的測試');
 assert.deepEqual(await personal.evaluate(()=>window.opens),['open-personal']);
 await personal.waitForFunction(()=>!document.querySelector('.thread-opening'));
 assert.equal(new URL(personal.url()).pathname,'/shell/');
 assert.equal(await own.locator('#personal-person').textContent(),'守夜人-官方');
 if(shots)await personal.screenshot({path:resolve(shots,'personal-'+engine.name()+'-'+(small?'phone':'desktop')+'.png')});
 await hit(own.locator('.thread-close'));
 await own.waitFor({state:'detached'});
 assert.deepEqual(await personal.evaluate(()=>window.returns),['return-personal']);
 assert.equal(await button.evaluate(el=>document.activeElement===el),true);
 assert.equal(await personal.locator('dialog.club-thread').count(),0);
 await hit(button);
 await own.waitFor();
 assert.equal(await own.locator('textarea').inputValue(),'只給官方的測試');
 await hit(own.locator('button[type=submit]'));
 await own.getByText('只給官方的測試',{exact:true}).waitFor();
 assert.equal((await read(chat(operator))).lastText,'只給官方的測試');
 await personal.emulateMedia({reducedMotion:'reduce'});
 await hit(own.locator('.thread-close'));
 await own.waitFor({state:'detached'});
 assert.deepEqual(await personal.evaluate(()=>window.returns),['return-personal']);
 await hit(button);await own.waitFor();
 assert.deepEqual(await personal.evaluate(()=>window.opens),['open-personal','open-personal']);
 await personal.keyboard.press('Escape');await own.waitFor({state:'detached'});
 await quit(personal);await personal.close();
 // Interrupt the landing while a real unread document is already rendered.
 // Scaling a bubble into view must not by itself generate a read receipt.
 const mail=n=>chat(operator)+'/messages/'+String(n).padStart(20,'0');
 const deliver=(n,read=false)=>patch(mail(n),{senderMode:'official',system:true,
   text:'官方訊息 '+n,sentAt:new FixtureDate(Date.now()+n*1000),read});
 for(let i=1;i<=15;i++)await deliver(i,i!==15);
 const quick=await visit(operator,'','/shell/'),room=quick.locator('#personal-thread');
 const launch=quick.locator('staff-service-links a[href="/official-chat/"]');
 await quick.evaluate(()=>{
   const run=Element.prototype.animate;
   Element.prototype.animate=function(k,o){
     const a=run.call(this,k,o);
     if(o?.id==='open-personal'){a.pause();a.currentTime=120;}
     return a;
   };
 });
 await hit(launch);
 await room.getByText('官方訊息 15',{exact:true}).waitFor();
 await quick.waitForTimeout(140);
 await quick.keyboard.press('Escape');await room.waitFor({state:'detached'});
 assert.equal((await read(mail(15))).read,false);
 await quit(quick);await quick.close();
 const fromPhone=await visit(operator,'inboxMiddle','/official-chat/');
 const chatPage=fromPhone.locator('#personal-thread[open]');
 await chatPage.getByText('只給官方的測試',{exact:true}).waitFor();
 assert.equal(await chatPage.getByText('補充訊息',{exact:true}).count(),0);
 await fromPhone.waitForFunction(()=>!document.querySelector('.thread-opening'));
 const personalLog=chatPage.locator('ol');
 await personalLog.evaluate(el=>el.scrollTop=35);
 await deliver(16);await deliver(17);
 const recent=chatPage.getByRole('button',{name:'查看最新訊息'});
 await recent.filter({hasText:'2 則新訊息'}).waitFor();
 assert.ok(Math.abs(await personalLog.evaluate(el=>el.scrollTop)-35)<3);
 await hit(recent);
 await fromPhone.waitForFunction(()=>{const log=document.querySelector('#personal-thread ol');return log.scrollHeight-log.clientHeight-log.scrollTop<5;});
 await recent.waitFor({state:'hidden'});
 console.log('PASS interrupted opening stays unread, personal chat batches and jumps');
 await hit(chatPage.locator('.thread-close'));
 await chatPage.waitFor({state:'detached'});
 assert.deepEqual(await fromPhone.evaluate(()=>window.returns),['return-personal']);
 await hit(fromPhone.locator('#personal-chat-launch button'));
 await chatPage.waitFor();
 await quit(fromPhone);await fromPhone.close();
 const linked=await visit(operator,'inboxMiddle');
 await linked.locator('#inbox-thread[open]').getByText('補充訊息',{exact:true}).waitFor();
 assert.equal(await linked.locator('#tab-inbox').getAttribute('aria-selected'),'true');
 if(operator!==ADMIN_UID){
  await patch('clubRoles/'+operator,{active:false});
  await linked.getByText('僅現任幹部及網站管理員可以使用。').waitFor();
  assert.equal(await linked.locator('#official-chat,.ticket').count(),0);
 }
 await quit(linked);await linked.close();
 const guest=await visit('inboxGuest','inboxMiddle');
 await guest.getByText('僅現任幹部及網站管理員可以使用。').waitFor();
 await guest.waitForTimeout(360);
 assert.equal(await guest.locator('#official-chat,.ticket,.ops-tabs,.broadcasts').count(),0);
 await quit(guest);await guest.close();
 const noChat=await visit('inboxGuest','','/official-chat/');
 await noChat.getByText('測試期間僅開放現任幹部及網站管理員使用。').waitFor();
 assert.equal(await noChat.locator('dialog.club-thread').count(),0);
 await quit(noChat);await noChat.close();
 assert.deepEqual(errors,[]);
 console.log(engine.name(),small?'mobile':'desktop',dark?'dark':'light','passed modal, dismiss, read, reorder, focus, draft, filter, history, send, direct link, roles');
}finally{await browser.close();}
