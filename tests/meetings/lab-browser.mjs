// Isolated browser tests, no live Auth, writes or notifications. Run from repo root.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
const {chromium,webkit}=createRequire(import.meta.url)('playwright');
const wk=process.argv.includes('--webkit'),origin='http://127.0.0.1:4257',lab=origin+'/admin/meeting-lab/';
const assets=new Map(),bad=[],loaded=new Set();
const browser=await (wk?webkit:chromium).launch(wk?{}:{channel:'chrome'});
const get=async path=>{
 if(!assets.has(path))assets.set(path,await readFile(new URL('../../'+path,import.meta.url)));
 return assets.get(path);
};
const source=(await get('admin/meeting-lab/index.html')).toString().split('---').slice(2).join('---');
const skeleton='<!DOCTYPE html><html lang="zh-Hant"><meta charset="utf-8"><meta name="viewport" content="width=device-width">'+
 '<style>body{margin:0;padding:12px;font:16px/1.5 system-ui;color:#263230;background:#fffcf8}'+
 'body.dark-mode{background:#292c2e;color:#f9f7f1}main{max-width:920px;margin:auto}button{font:inherit}h2{font-size:1.4rem}</style>'+
 '<body><main><div class="club-weekly">正式報名</div>'+source+'</main></body></html>';
async function context(width=390,dark=true){
 const ctx=await browser.newContext({viewport:{width,height:850},hasTouch:width<640,serviceWorkers:'block',colorScheme:dark?'dark':'light'});
 ctx.setDefaultTimeout(4500);
 await ctx.route('**/*',async route=>{
  const {origin:remote,pathname:path}=new URL(route.request().url());
  if(origin!==remote||route.request().method()!=='GET'){bad.push('external request or mutation');return route.abort();}
  if(path==='/admin/meeting-lab/')return route.fulfill({contentType:'text/html;charset=utf-8',body:skeleton});
  if(!/\.(?:m?js|css|png|jpg|webp|svg|json)$/.test(path))return route.abort();
  loaded.add(path);
  try{
   const contentType=path.endsWith('css')?'text/css':path.endsWith('js')?'text/javascript':path.endsWith('json')?'application/json':'image/'+path.split('.').pop();
   return await route.fulfill({contentType,body:await get(path.slice(1))});
  }catch(e){if(e.code==='ENOENT')bad.push('Missing '+path);return route.abort().catch(()=>{});}
 });
 ctx.on('page',p=>{
  p.on('pageerror',e=>{bad.push(e.message);console.error(e);});
  p.on('dialog',d=>d.accept());
 });
 await ctx.addInitScript(({dark})=>{
  document.addEventListener('DOMContentLoaded',()=>document.body.classList.add(dark?'dark-mode':'light-mode'));
  const who=location.search.slice(1)||'admin';
  const user=who==='none'?null:{uid:['officer','member'].includes(who)?who:'admin',isAnonymous:who==='anonymous',
    getIdTokenResult:async()=>({valid:who!=='expired'})};
  window.BGCMemberLabPolicy={ADMIN_UID:'admin',isAllowed:(u,t)=>t.valid&&u.uid==='admin'};
  let check,changed;
  window.BGCEnrollment={staff:()=>who!=='member',ready:()=>who!=='suspended',watch:f=>{check=f;f(user);return ()=>{};}};
  const auth={currentUser:user,onAuthStateChanged:f=>{changed=f;f(user);return ()=>{};}};
  window.drop=()=>{auth.currentUser=null;changed();check();};
  const log=window.log=[];
  const ref=path=>({
   collection:k=>ref(path+'/'+k),doc:k=>ref(path+'/'+k),
   async get(opts){
    log.push([path,opts?.source]);
    if(opts.source!=='server')throw Error('source');
    if(path==='/meetingClubGames/current')return {data:()=>({rev:1,titles:'阿瓦隆；花磚物語'})};
    if(path!=='/clubRoles/admin/events/meeting-lab-access'||who==='denied')throw Object.assign(Error(),{code:'permission-denied'});
    return {exists:false,metadata:{fromCache:who==='cache',hasPendingWrites:who==='pending'}};
   }
  });
  window.firebase={auth:()=>auth,firestore:()=>ref('')};
 },{dark});
 return ctx;
}
async function open(ctx,role){
 const p=await ctx.newPage();
 await p.goto(lab+(role?'?'+role:''));
 await p.waitForLoadState('load');
 if(!role){
  await p.locator('#meeting-lab[data-open]').waitFor();
  assert.equal(await p.locator('.club-weekly').isVisible(),false);
 }
 return p;
}
async function screenshot(p,name){
 const width=p.viewportSize().width;
 const overflow=await p.evaluate(()=>document.documentElement.scrollWidth-window.innerWidth);
 assert.ok(overflow<=1,name+' overflow by '+overflow+'px at '+width);
 if(process.env.SURVEY_SHOTS)await p.screenshot({path:process.env.SURVEY_SHOTS+'/lab-'+(wk?'wk':'cr')+width+'-'+name+'.png',fullPage:true});
}
const a=key=>'[data-lab="'+key+'"]',tab=key=>'[data-lab-tab="'+key+'"]',who='[data-lab-player]',status='[data-lab-status]';
const action=(p,k)=>p.locator(a(k)).first().click();
const goto=(p,k)=>p.click(tab(k));
const actAs=(p,index)=>p.selectOption(who,{index});
const wait=(p,t)=>p.locator(status).filter({hasText:t}).waitFor();
async function denial(){
 const ctx=await context();
 for(const role of ['none','member','officer','anonymous','expired','suspended','denied','cache','pending']){
  const p=await open(ctx,role);
  await p.getByText(/僅限網站管理員|無法驗證權限/).waitFor();
  assert.equal(await p.locator('[data-lab-work]').count(),0);
  assert.equal(await p.evaluate(()=>log.length),['denied','cache','pending'].includes(role)?1:0);
  assert.ok(!loaded.has('/admin/meeting-lab/lab.mjs'));
  await p.close();
 }
 await ctx.close();
 console.log('blocked signed-out, anonymous, officer, member, suspended, expired, server denial, stale and pending credentials');
}
async function run(width,dark){
 const ctx=await context(width,dark);
 const p=await open(ctx);
 await screenshot(p,'entry');
 await action(p,'example');
 await p.waitForSelector('.survey-direct');
 await screenshot(p,'signup');
 await p.click('.survey-direct');
 await wait(p,'已儲存這位');
 await p.click('.lab-options summary');
 await p.fill('[name=notes]','本機測試 <b>無外送</b>');
 await p.click('.survey-save');await wait(p,'已儲存這位');
 await p.locator('.lab-receipt .survey-feedback').waitFor().catch(async error=>{
  await screenshot(p,'failed');
  console.log(await p.innerText('#meeting-lab'));throw error;
 });
 assert.match(await p.textContent('.lab-receipt .survey-feedback'),/<b>無外送<\/b>/);
 await goto(p,'people');
 await action(p,'approve');await wait(p,'已核准');
 await screenshot(p,'people');
 await action(p,'close');
 await p.waitForSelector('[data-save-plan]');
 assert.equal(await p.textContent('[data-total="registered"]'),'7');
 await p.locator('[data-choose]').first().check();
 await p.locator('[data-field=capacity]').first().fill('7');
 await p.locator('[data-field=order]').first().fill('1');
 await p.click('[data-save-plan]');
 await p.waitForSelector('[data-lab-form=schedule]');
 await screenshot(p,'plan');
 await p.click('button[value=timed]');
 await p.waitForSelector('[data-auto]');
 assert.equal(await p.locator('.chair:not([disabled])').count(),0);
 await screenshot(p,'preview');
 await goto(p,'plan');await p.click('button[value=now]');
 await p.waitForSelector('[data-auto]:enabled');
 await actAs(p,3);
 await p.click('[data-auto]');
 await p.waitForSelector('[data-rider=guest][aria-pressed=true]');
 await p.click('[data-seat="3"]');
 await p.waitForSelector('[data-friend][data-seat="3"]');
 await screenshot(p,'seats');
 await p.click('[data-seat="3"]');
 await p.waitForSelector('[data-friend]',{state:'detached'});
 assert.equal(await p.locator('.chair.mine').count(),1);
 await p.click('[data-seat="3"]');await p.waitForSelector('[data-friend]');
 const other=await open(ctx);
 await actAs(other,4);
 await other.click('[data-seat="4"]');
 await p.waitForSelector('[data-seat="4"].occupied');
 await p.click('[data-rider=self]');
 await p.click('[data-seat="6"]');
 await other.waitForSelector('[data-seat="6"].occupied');
 await other.click('[data-seat="4"]');
 await p.waitForSelector('[data-seat="4"]:enabled');
 await actAs(p,5);
 const race=await Promise.all([p,other].map(page=>page.evaluate(async()=>{
   const {openWorkspace}=await import('./workspace.mjs?v=1');
   const store=await openWorkspace('admin',new AbortController().signal,()=>true);
   window.testRace={store,seen:await store.read(),uid:document.querySelector('[data-lab-player]').value};
   return testRace.seen.rev;
 })));
 assert.equal(race[0],race[1]);
 const results=await Promise.all([p,other].map(page=>page.evaluate(async()=>{
   const {store,seen,uid}=testRace;
   try{await store.update({type:'seat',uid,target:{table:seen.meeting.tables[0].id,seat:'5'}},seen);return 'success';}
   catch(e){return e.code;}
 })));
 assert.deepEqual(results.sort(),['seat-unavailable','success']);
 for(const page of [p,other])await page.waitForSelector('[data-seat="5"]:is(.occupied,.mine)');
 await other.close();
 await p.reload();await p.waitForSelector('[data-seat="5"]:disabled');
 await goto(p,'people');
 await p.locator('[data-lab-leave]').nth(1).check();await wait(p,'已註記請假');
 await action(p,'reject');await wait(p,'攜伴未核准');
 await goto(p,'plan');
 await p.click('.lab-options summary');
 await p.click('[data-lab-form=end] button');await p.getByText('點數試算',{exact:true}).waitFor();
 assert.ok((await p.textContent('[data-lab-panel]')).includes('請假'));
 await screenshot(p,'result');
 await action(p,'clear');await p.waitForSelector(a('example'));
 await p.fill('[name=count]','4');
 await p.selectOption('[name=mode]','later');
 await p.click('[data-lab-form=new] button');await action(p,'publish');
 await p.click('.lab-actors summary');
 await p.fill('[name=alias]','椰子貓');
 await p.click('[data-lab-form=add] button[type=submit]');await wait(p,'已新增虛擬社員');
 assert.match(await p.textContent(who+' option:checked'),/椰子貓/);
 await action(p,'add-five');await wait(p,'已在本機新增');
 assert.equal(await p.locator(who+' option').count(),10);
 await action(p,'remove');await wait(p,'已移除');
 assert.equal(await p.locator(who+' option').count(),9);
 await p.locator('.survey-choice').first().click();
 await p.click('[name=plan0-club]');
 await p.getByRole('option',{name:/阿瓦隆/}).last().click();
 await p.selectOption('[name=plan0-minimum]','5');await p.selectOption('[name=plan0-maximum]','10');
 await p.fill('[name=plan0-minutes]','30');
 await p.click('.survey-save');await wait(p,'已儲存這位');
 await goto(p,'people');await action(p,'fill');await wait(p,'皆已報名');
 await action(p,'cancel');await wait(p,'已取消');
 const reads=await p.evaluate(()=>log);
 assert.deepEqual(reads,[['/clubRoles/admin/events/meeting-lab-access','server'],['/meetingClubGames/current','server']]);
 await p.evaluate(()=>drop());assert.equal(await p.locator('[data-lab-work]').count(),0);
 assert.doesNotMatch(await p.textContent('#meeting-lab'),/試玩員|椰子貓/);
 await ctx.close();
 console.log((wk?'WebKit':'Chromium')+' '+width+(dark?' dark':' light')+' enrollment, plan, race, preview, guest, points, reset, stock lookup, logout passed');
}
try{
 await denial();
 for(const [width,dark] of [[390,true],[320,false],[1280,false]])await run(width,dark);
 assert.deepEqual(bad,[]);
}finally{await browser.close();}
