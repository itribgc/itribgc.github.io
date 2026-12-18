// Run tests/notifications/preview.mjs and a clean loopback emulator on 8277.
import {port,call,id,str} from '../chat/emulator.mjs';
import policy from '../../admin/member-lab/access-policy.js';
// No production credentials, review email or real Firestore writes.
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)('playwright');
const browser=await chromium.launch({channel:'chrome',headless:true});
try{
  const base='http://127.0.0.1:8278';
  const ctx=await browser.newContext({viewport:{width:390,height:832},hasTouch:true,locale:'zh-TW'});
  const p=await ctx.newPage(),L=s=>p.locator(s),delay=n=>p.waitForTimeout(n);
  const go=(path,as='gm',params='')=>p.goto(base+path+'?as='+as+params,{waitUntil:'domcontentloaded'});
  p.setDefaultTimeout(15000);
  const errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  await ctx.route('**/*',route=>{
    const req=route.request(),url=new URL(req.url());
    if(url.hostname==='127.0.0.1'&&['8277','8278'].includes(url.port))return route.continue();
    if(req.method()==='GET'&&['www.gstatic.com','cdnjs.cloudflare.com','cdn.jsdelivr.net','unpkg.com'].includes(url.hostname)&&!url.href.includes('emailjs'))return route.continue();
    return route.abort();
  });
  assert.equal(port,8277);
  const seed=async(path,fields)=>{
    const res=await call('owner','/'+path,'PATCH',{fields});assert.equal(res.status,200);
  };
  const time=()=>({timestampValue:new Date(Date.now()-150).toISOString()});
  const notify=async()=>{
    const key=id();
    await seed('pilotOfficialChats/localOwl/notices/'+key,{title:str('本機通知 '+key),body:str('開啟通知清單'),at:time()});
    return '[data-key="b:'+key+'"]';
  };
  const first=await notify(),dot=L('.club-bell>span'),bell=L('.club-bell');
  await go('/');await dot.waitFor();await bell.click();
  await L(first).waitFor();assert(await dot.isHidden());assert.equal(await L(first+'.is-read').count(),0);
  await bell.click();
  const state=async()=> (await (await call('owner','/webNoticeReads/localOwl')).json()).fields;
  for(let i=0;i<30&&!(await state())?.openedAt;i++)await delay(100);
  assert.ok((await state()).openedAt);assert(!(await state()).seen?.arrayValue?.values?.some(v=>first.includes(v.stringValue)));
  await p.reload();await bell.waitFor();
  await p.waitForFunction(()=>document.querySelector('.club-bell')?.getAttribute('aria-label')?.includes('未讀'));
  assert(await dot.isHidden());
  const second=await ctx.newPage();await second.goto(base+'/?as=gm');
  await second.waitForFunction(()=>document.querySelector('.club-bell')?.getAttribute('aria-label')?.includes('未讀'));
  assert(await second.locator('.club-bell>span').isHidden());
  await notify();await dot.waitFor();
  await second.bringToFront();await second.locator('.club-bell>span').waitFor();
  await second.locator('.club-bell').click();await dot.waitFor({state:'hidden'});
  await second.close();await p.bringToFront();
  await bell.click();await L(first).click();
  await L('.club-alert-back').click();
  await L(first+'.is-read').waitFor();
  assert((await L('.club-alert-item:not(.is-read)').count())>0);
  assert(await dot.isHidden());assert.ok((await state()).openedAt);
  console.log('PASS bell open, reload, second tab, next notice, independent read state');
  for(const role of ['me','gm']){
    await go('/guides/',role);
    await L('.guide-card-meta').filter({hasText:'貓頭鷹'}).first().waitFor();
    assert(!((await L('main').innerText()).includes('不應顯示的舊署名')));
    await go('/guides/post/',role,'&id=localGuide');
    await L('#guideDetail').filter({hasText:'貓頭鷹'}).waitFor();
    await L('.firebase-comment-name').filter({hasText:'貓頭鷹'}).first().waitFor();
    assert(!((await L('main').innerText()).includes('不應顯示的舊署名')));
  }
  await L('night-author .club-officer').first().waitFor();
  assert.equal(await L('.club-warden').count(),0);
  console.log('PASS legacy forum bylines, staff and member views');
  const uid=policy.ADMIN_UID;
  await seed('nightLooks/'+uid,{avatar:str('p-avatar-0'),title:str('p-title-0'),banner:str('starter-color-3'),bio:str('管理員舊的簡介'),at:time()});
  const avatar='.nw-profile .club-warden img[src$="nightwarden.webp"]';
  await go('/cabin/','admin');await L(avatar).waitFor();await L('.nw-profile .nw-medal').filter({hasText:'全能者'}).waitFor();
  const ring=await L('.nw-profile .club-warden').evaluate(node=>{
    const s=getComputedStyle(node,'::before');return [s.animationName,s.backgroundImage];
  });
  assert.equal(ring[0],'club-term-ring');assert(ring[1].includes('conic-gradient'));
  await L('[data-try="starter-cat"]').click();await L('[data-save]').click();
  await L('.nw [role=status]').filter({hasText:'造型已儲存'}).waitFor();
  await p.reload();await L('.nw-profile img[src$="cat.webp"]').waitFor();
  await L('[data-try="admin-nightwarden"]').click();await L('[data-save]').click();
  await L('.nw [role=status]').filter({hasText:'造型已儲存'}).waitFor();
  await go('/cabin/','gm','&uid='+uid);await L(avatar).waitFor();assert((await L('.nw-profile').innerText()).includes('全能者'));
  await go('/cabin/','gm');await L('.nw-profile').waitFor();
  assert.equal(await L('[data-try^="admin-"],.club-warden').count(),0);
  assert(!(await L('.nw-profile').innerText()).includes('全能者'));
  console.log('PASS administrator default, outfit switch and re-equip, public preview, staff restrictions');
  assert.deepEqual(errors,[]);
}finally{await browser.close();}
