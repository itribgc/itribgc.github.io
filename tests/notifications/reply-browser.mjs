// Run tests/notifications/preview.mjs with the loopback emulator on 8277.
// The author and reader are separate sessions using the actual discussion transaction.
import {port,call} from '../chat/emulator.mjs';
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
import {join,basename} from 'node:path';
assert.equal(port,8277);
const {chromium,webkit}=createRequire(import.meta.url)('playwright');
const wk=process.argv.includes('--webkit'),reduce=process.argv.includes('--reduce'),shots=process.env.SURVEY_SHOTS;
const browser=await (wk?webkit.launch():chromium.launch({channel:'chrome'}));
const base='http://127.0.0.1:8278',guide='/guides/post/?id=localGuide',errors=[];
try{
  const c=await browser.newContext({viewport:{width:wk?375:390,height:814},locale:'zh-TW',hasTouch:true,
    reducedMotion:reduce?'reduce':'no-preference'});
  c.setDefaultTimeout(10500);
  // WebKit's remote debugging protocol reports an old page's cancelled
  // long poll retry as a pageerror. Check the channel and navigation together.
  const cancelled=new Map(),navigations=[];
  const pollKey=value=>{
    const url=new URL(value),session=url.searchParams.get('SID');
    return session&&url.origin+url.pathname+'?SID='+session;
  };
  c.on('page',p=>{
    p.on('requestfailed',r=>{
      if(wk&&r.failure()?.errorText==='Load request cancelled'&&
        /^http:\/\/127\.0\.0\.1:8277\/google\.firestore\.v1\.Firestore\/(Listen|Write)\/channel\?/.test(r.url()))
        cancelled.set(pollKey(r.url()),{p,at:Date.now()});
    });
    p.on('framenavigated',frame=>{if(frame===p.mainFrame())navigations.push({p,at:Date.now()});});
    p.on('pageerror',e=>errors.push({p,at:Date.now(),message:e.name+':'+e.message}));
  });
  await c.route('**/*',async r=>{
    const u=new URL(r.request().url());
    if(u.hostname==='127.0.0.1'&&['8277','8278'].includes(u.port)){
      if(u.port==='8278'&&r.request().isNavigationRequest()&&(wk||!u.searchParams.has('as'))){
        if(u.pathname==='/guides/post/'&&!u.searchParams.has('as'))u.searchParams.set('as','gm');
        if(!wk)return r.continue({url:u.href});
        const response=await r.fetch({url:u.href});
        const body=(await response.text()).replace('db.useEmulator(', 'db.settings({experimentalForceLongPolling:true});db.useEmulator(');
        return r.fulfill({response,body});
      }
      return r.continue();
    }
    if(u.hostname==='www.gstatic.com'&&/\/firebase-(app|firestore)-compat\.js$/.test(u.pathname))
      return r.fulfill({path:join(process.env.SURVEY_FIREBASE_DIR,basename(u.pathname)),contentType:'text/javascript'});
    return r.abort();
  });
  const author=await c.newPage(),p=await c.newPage();
  const L=sel=>p.locator(sel),peek=L('.club-reply-peek'),bell=L('.club-bell'),dot=L('.club-bell>span');
  const shot=async key=>shots&&p.screenshot({path:shots+'/'+key+(wk?'-wk':'-ch')+(reduce?'-reduce':'')+'.png'});
  const settled=async()=>{await L('#comment-rootB .club-reply').waitFor();await bell.waitFor();await p.waitForTimeout(650);};
  const reply=async id=>author.evaluate(async id=>{
    const db=firebase.firestore(),user=firebase.auth().currentUser,input=document.createElement('textarea');
    input.value='這是本機回覆 '+Date.now();
    const data=(await db.collection('comments').doc(id).get()).data();
    return BGCDiscussion.post(db,user,'管理員','guide:localGuide',input,{id,data});
  },id);
  await author.goto(base+guide+'&as=admin');await author.locator('#comment-rootB .club-reply').waitFor();
  await p.goto(base+guide+'&as=gm'+(wk?'&light=1':''));await p.bringToFront();await settled();
  assert.equal(await L('.club-reading,[aria-label="文章閱讀進度"]').count(),0);
  assert.equal(await peek.count(),0);
  await L('#comment-rootA .club-like-count').click();
  assert.equal(await L('.club-likers a').first().evaluate(n=>n.getAnimations().some(a=>a.id==='club-deal')),!reduce);
  await L('.club-liker-cards .club-member-id').filter({hasText:'小鹿'}).waitFor();
  await p.waitForTimeout(440);await shot('likers');
  assert.equal(await L('.club-liker-cards a').count(),2);
  assert.equal(await L('.club-liker-cards a').first().getAttribute('href'),'/cabin/?uid=localFawn');
  assert(await L('.club-liker-cards').evaluate(n=>n.scrollWidth<=n.clientWidth+1));
  await L('.club-modal-close').click();
  console.log('PASS liker cards show IDs and cabin links');
  await reply('rootA');await p.waitForTimeout(350);
  assert.equal(await peek.count(),0,'an unrelated thread does not ring');
  const first=await reply('rootB');
  await peek.waitFor();await dot.waitFor();
  assert.equal(await peek.getAttribute('data-notice'),'c:'+first);
  assert.ok((await peek.innerText()).includes('有人回覆了你的留言'));
  assert(!(await peek.innerText()).includes('本機回覆'));
  await p.waitForTimeout(300);await shot('reply-peek');
  await peek.locator('button').last().click();
  assert(await dot.isVisible());
  await bell.click();await L('[data-key="c:'+first+'"]:not(.is-read)').waitFor();
  await bell.click();assert(await dot.isHidden());
  await p.addStyleTag({content:'main{padding-bottom:105vh}#guideDetail{padding-top:110vh}'});
  const second=await reply('rootB');await peek.waitFor();await L('#comment-'+second).waitFor();
  await peek.locator('button').first().click();
  const selected='#comment-'+second+'.club-comment-target';
  await L(selected).waitFor();
  await p.waitForTimeout(500);
  assert.equal(await L(selected+' .club-fireflies').count(),reduce?0:1);
  assert.ok(await L(selected).evaluate(n=>n.getBoundingClientRect().top>=0&&n.getBoundingClientRect().bottom<=innerHeight));
  assert.ok(p.url().endsWith('#comment-'+second));await shot('reply-target');
  assert.equal(await L('.club-reading,[aria-label="文章閱讀進度"]').count(),0);
  const receipts=(await (await call('owner','/webNoticeReads/localOwl')).json()).fields.seen.arrayValue.values;
  assert(receipts.some(v=>v.stringValue==='c:'+second)&&!receipts.some(v=>v.stringValue==='c:'+first));
  console.log('PASS unrelated thread, live reply, dismissal, open, read state, precise same-page location');
  await p.reload();await settled();assert.equal(await peek.count(),0);
  await p.goto(base+'/cabin/?as=gm');await L('.nw-profile').waitFor();
  await L('button[data-slot="title"]').click();
  await L('button[data-try][aria-pressed="false"]').first().click();
  const medal=L('.nw-profile .nw-medal');
  assert.equal(await medal.evaluate(n=>n.getAnimations().length>0),!reduce);
  await p.waitForTimeout(500);
  await p.addInitScript(()=>document.addEventListener('DOMContentLoaded',()=>{
    if(location.hash.startsWith('#comment-'))document.documentElement.setAttribute('data-watchfire','testing');
  }));
  const third=await reply('rootB');await peek.waitFor();await peek.locator('button').first().click();
  await L('#comment-'+third).waitFor();
  await p.waitForTimeout(220);
  assert.equal(await L('.club-fireflies').count(),0);
  await p.evaluate(()=>document.documentElement.removeAttribute('data-watchfire'));
  await L('#comment-'+third+'.club-comment-target').waitFor();
  if(!reduce)await L('#comment-'+third+' .club-fireflies').waitFor({state:'attached'});
  console.log('PASS no replay, title preview, cross-page target waits for sign-in');
  const unexpected=errors.filter(({p,at,message})=>{
    // Playwright splits this exception at the scheme and the first slash.
    const url=message.match(/^XMLHttpRequest cannot load (http:\/{1,2}\S+) due to access control checks\.$/)?.[1];
    const key=url&&pollKey(url),request=key&&cancelled.get(key);
    return !request||request.p!==p||Math.abs(request.at-at)>300||
      !navigations.some(n=>n.p===p&&Math.abs(n.at-at)<1000);
  });
  assert.deepEqual(unexpected.map(e=>e.message.split('?')[0]),[]);
  console.log('PASS',wk?'WebKit':'Chrome',reduce?'reduced':'animated','only cancelled polls during navigation:',errors.length);
}finally{await browser.close();}
