// Local Chrome or WebKit + isolated emulator. Use --browser with a local Firebase SDK.
import {createRequire} from 'node:module';
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
import {port,project,token,commit} from '../chat/emulator.mjs';
import policy from '../../admin/member-lab/access-policy.js';
import {member,other,officer,first,sid,meeting,close,read,places,check,move,key,verdict} from './guest-check.mjs';
import {checkForm,checkPlanner} from './title-browser.mjs';
const {chromium,webkit}=createRequire(import.meta.url)('playwright');
const url='http://127.0.0.1:'+port,sdk=process.env.SURVEY_FIREBASE_DIR,dest=process.env.SURVEY_SHOTS;
assert.ok(sdk&&process.argv.includes('--browser'));
const source=path=>readFile(new URL('../../'+path,import.meta.url),'utf8');
const css=(process.env.SURVEY_THEME?await readFile(process.env.SURVEY_THEME,'utf8'):'')+'\n'+await source('assets/css/custom.css')+
  '\nhtml,body{margin:0;padding:0;visibility:visible;opacity:1}body.light-mode{background:#fff9ed;color:#292d31}body.dark-mode{background:#292d31;color:#f1f1f1}main{max-width:940px;margin:0 auto;padding:0 12px;box-sizing:border-box}';
const browser=await (process.argv.includes('--webkit')?webkit.launch({headless:true}):chromium.launch({headless:true,channel:'chrome'}));
const errors=[],pages=[];
const pdfs=new Set();
if(process.argv.includes('--books')&&process.argv.includes('--network-pdf')){
 const {guides}=await import('../../meetings/rulebooks/guides.mjs');
 const {allowed}=await import('../../meetings/rulebooks/shelf.mjs');
 for(const g of guides)for(const f of allowed([...g.books,...g.aids]))pdfs.add(f.url);
}
const watch=(page,text)=>page.getByText(text,{exact:false}).first().waitFor({state:'visible'});
const shot=async (el,name)=>{if(dest)await el.screenshot({path:resolve(dest,name+'.png')});};
const visit=async(page,path)=>{
  // The emulated WebKit transport otherwise reports aborted long polls as
  // access-control errors while navigating between two test documents.
  if(process.argv.includes('--webkit')&&page.url().startsWith(url+'/'))
    await page.evaluate(()=>window.firebase?.firestore().terminate());
  return page.goto(url+path,{waitUntil:'domcontentloaded',timeout:18000});
};
const wide=async page=>assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);
async function actor(uid,width,theme){
  const ctx=await browser.newContext({viewport:{width,height:920},locale:'zh-TW',timezoneId:'Asia/Taipei',hasTouch:width<600,colorScheme:theme});
  const p=await ctx.newPage();pages.push(p);p.setDefaultTimeout(9000);
  p.on('pageerror',e=>errors.push(e.message));
  p.on('dialog',d=>d.accept());
  // Keep every network request isolated, but allow browser-local blob previews.
  await ctx.route(/^https?:/,async route=>{
    const u=new URL(route.request().url()),path=u.pathname;
    if(pdfs.has(u.href)&&route.request().method()==='GET')return route.continue();
    if(u.origin!==url)return route.abort();
    if(path.startsWith('/google.firestore.')||path.startsWith('/v1/'))return route.continue();
    try{
      if(path==='/theme.css')return route.fulfill({contentType:'text/css',body:css});
      if(['/registrations/','/registrations/admin/','/meetings/','/meetings/admin/','/meetings/library/'].includes(path)){
        const view=path.includes('admin')?'admin':'member';
        const panel=path.startsWith('/meetings/')?(await source(path.slice(1)+'index.html')).split('---').at(-1).replace(/{%.*?%}/g,''):
          (await source('_includes/rounds.html')).replace('{{ include.view }}',view)
          .replace("{% if include.view == 'admin' or include.view == 'history' %}choice1{% else %}names1{% endif %}",view==='admin'?'choice1':'names1')
          .replace(/{% if include.view == "publish" %}([\s\S]+?){% else %}([\s\S]+?){% endif %}/,'$2')
          .replace(/{% unless include.view == "checkin" or include.view == "member" %}([\s\S]+?){% endunless %}/,(_,picker)=>view==='member'?'':picker);
        const body=`<!doctype html><html lang="zh-Hant" data-service-role="${uid===officer?'staff':'member'}"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
          <link rel="stylesheet" href="/theme.css"><body class="${theme}-mode">
          <script src="/firebase-app-compat.js"></script><script src="/firebase-firestore-compat.js"></script>
          <script>
            const api=window.fetch;
            window.fetch=(url,options)=>api(typeof url==='string'?url.replace('https://firestore.googleapis.com','${url}'):url,options);
            const person={uid:'${uid}',getIdTokenResult:async()=>({}),getIdToken:async()=>'${token(uid)}'};
            firebase.initializeApp({projectId:'${project}',apiKey:'demo-key',appId:'demo-app'});
            if(${process.argv.includes('--webkit')})firebase.firestore().settings({experimentalForceLongPolling:true});
            firebase.firestore().useEmulator('127.0.0.1',${port},{mockUserToken:'${token(uid)}'});
            firebase.auth=()=>({currentUser:person,onAuthStateChanged:fn=>fn(person)});
            window.BGCMemberLabPolicy={ADMIN_UID:'${policy.ADMIN_UID}',isAllowed:u=>u.uid==='${policy.ADMIN_UID}'};
            if(location.pathname==='/meetings/library/'||${process.argv.includes('--motion')}){
              let current=person,staff=${uid===officer||uid===policy.ADMIN_UID},update;
              window.BGCEnrollment={
                ready:id=>current?.uid===id,
                staff:id=>staff&&current?.uid===id,
                watch(fn){update=fn;fn(current);return ()=>{};}
              };
              window.simulateRole=value=>{current=value==='logout'?null:person;staff=value==='staff';update(current);};
            }
          </script><main>${panel}</main></body></html>`;
        return route.fulfill({contentType:'text/html;charset=utf-8',body});
      }
      if(/^\/firebase-(app|firestore)-compat\.js$/.test(path))return route.fulfill({contentType:'text/javascript',path:resolve(sdk,path.slice(1))});
      if(/^\/(admin|assets|meetings|attendance|registrations|officer-center|points)\/[\w./-]+\.(m?js|css|ttf|woff2?|webp|wasm|icc)$/.test(path)&&!path.includes('..')){
        const body=await readFile(new URL('../../'+path.slice(1),import.meta.url));
        const type={css:'text/css',webp:'image/webp',ttf:'font/ttf',woff2:'font/woff2',wasm:'application/wasm',icc:'application/octet-stream'}[path.split('.').at(-1)]||'text/javascript';
        return route.fulfill({body,contentType:type});
      }
    }catch(e){errors.push(String(e).slice(0,100));}
    return route.fulfill({status:404});
  });
  return p;
}
if(process.argv.includes('--motion')){
  try{
    const {checkMotion}=await import('./motion-browser.mjs');
    await checkMotion({actor,wide,visit,shot,watch});
    assert.deepEqual(errors,[]);
  }finally{await browser.close();}
}else if(process.argv.includes('--reader')){
  try{
    const {checkReader}=await import('./reader-browser.mjs');
    await checkReader({actor,wide,visit,shot,watch});
    assert.deepEqual(errors,[]);
  }finally{await browser.close();}
}else if(process.argv.includes('--stock')){
  try{
    const {checkStockBrowser}=await import('./stock-browser.mjs');
    await checkStockBrowser({actor,wide,visit,shot,watch});
    assert.deepEqual(errors,[]);
  }finally{await browser.close();}
}else if(process.argv.includes('--books')){
  try{
    const {checkBooks}=await import('./rulebook-browser.mjs');
    await checkBooks({actor,wide,visit,shot,watch,online:!!pdfs.size});
    assert.deepEqual(errors,[]);
  }finally{await browser.close();}
}else if(process.argv.includes('--preview')){
  try{
    const {checkPreview}=await import('./preview-browser.mjs');
    await checkPreview({actor,wide,visit,shot,watch});
    assert.deepEqual(errors,[]);
  }finally{await browser.close();}
}else try{
  const [p,admin,manager,q]=await Promise.all([actor(member,375,'dark'),actor(officer,1240,'light'),actor(officer,1100,'dark'),actor(other,360,'light')]);
  const staff=admin.locator('.round-record').filter({hasText:'松果'}),personal=p.locator('.guest-state');
  const open=()=>p.getByText('修改報名與開桌意願',{exact:true}).click();
  const name=p.locator('[name=guestName]');
  const save=async()=>{await p.locator('.survey-save').click();await name.waitFor({state:'hidden'});};
  await Promise.all([visit(p,'/registrations/'),visit(q,'/registrations/'),visit(admin,'/registrations/admin/?id='+sid)]);
  await watch(p,'你的報名已保留');
  await watch(admin,'攜伴姓名待補');
  assert.deepEqual(await read(member),first);
  // Leave just the non-hosting applicant in this isolated round.
  await q.getByText('取消本場報名',{exact:true}).tap();
  await watch(q,'填寫報名資料');
  const summary=async(page,hosts,seats,approved)=>{
    await watch(page,'所需座位 '+seats+' 席');
    await watch(page,'有開桌意願 '+hosts+' 人');
    await watch(page,'社員 '+(seats-approved)+' 人 ＋ 核准攜伴 '+approved+' 人');
    assert.equal(await page.getByText('開桌共').count(),0);
  };
  await summary(admin,0,1,0);
  const willingness=admin.getByRole('combobox',{name:'篩選開桌意願'});
  assert.equal(await admin.locator('[placeholder="搜尋社員、朋友或桌遊"],[aria-label="篩選簽到狀況"],[aria-label="篩選攜伴狀態"]').count(),0);
  assert.equal(await admin.getByText(/匯出報名結果|匯出簽到名單|匯出本場全部報名者|即時簽到看板/).count(),0);
  await willingness.selectOption('主動開桌');
  await watch(admin,'沒有符合條件的報名社員');
  await willingness.selectOption('不開桌');await staff.waitFor();
  await willingness.selectOption('全部意願');
  console.log('報名結果只留下意願篩選，未顯示舊連結、匯出按鈕及說明。');
  await open();
  await p.locator('.survey-save').click();
  await watch(p,'請填寫一位朋友的姓名');
  assert.equal((await read(member)).modified,first.modified);
  await name.fill(' 測試朋友 ');
  await wide(p);await shot(p.locator('.survey-extra'),'mobile-form');
  await save();
  await watch(p,'測試朋友（待審核）');
  await staff.getByText('測試朋友（待審核）').waitFor();
  await summary(admin,0,1,0);
  await watch(admin,'攜伴待審核 1 人');
  await watch(admin,'主動開桌 0 人');
  await watch(admin,'被動開桌 0 人');
  await watch(admin,'不開桌 1 人');
  await manager.setViewportSize({width:360,height:800});
  await visit(manager,'/registrations/admin/?id='+sid);
  await summary(manager,0,1,0);
  await wide(manager);
  await shot(manager.locator('.round-block').filter({hasText:'報名結果'}).last(),'registration-summary-mobile');
  await manager.setViewportSize({width:1100,height:920});
  await shot(staff,'desktop-review');
  await staff.locator('.guest-accept').click();
  await summary(admin,0,2,1);
  await watch(admin,'不開桌 1 人');
  await watch(admin,'已報名 1 人');
  assert.equal(await admin.getByText(/簽到|補簽/).count(),0);
  await wide(admin);
  await shot(admin.locator('.round-block').filter({hasText:'報名結果'}).last(),'registration-summary-desktop');
  await q.locator('.survey-direct').tap();
  await summary(admin,0,3,1);
  assert.equal((await read(member)).created,first.created);
  await open();
  await p.locator('[name=notes]').fill('新的備註');
  await save();
  await watch(p,'測試朋友（已同意）');
  await open();
  await name.fill('新朋友');
  await save();
  await watch(p,'新朋友（待審核）');
  await summary(admin,0,2,0);
  assert.equal((await read(member)).guestDecision,null);
  console.log('通過手機舊單補名、保留報名時間、幹部同意、僅更新備註保留核准、換人重審。');
  await visit(q,'/registrations/');
  const titles=await checkForm(q,{wide,shot,watch});
  await summary(admin,1,2,0);
  for(const [value,title] of [['需要時可協助','被動開桌'],['主動開桌','主動開桌']]){
    await q.getByText('修改報名與開桌意願',{exact:true}).tap();
    await q.locator('input[name=choice][value="'+value+'"]').check();
    await q.locator('.survey-save').tap();
    await q.locator('.survey-save').waitFor({state:'hidden'});
    await watch(admin,title+' 1 人');
    await summary(admin,1,2,0);
  }
  console.log('通過單人不開桌攜伴、核准才多一席、社員人數不變、主動與被動開桌各只計本人。');
  const submitted=await read(other);
  await close(['阿瓦隆',...titles]);
  await watch(p,'目前沒有例會可以報名');
  await visit(manager,'/meetings/admin/?id='+meeting);
  const total=n=>manager.locator('[data-total=registered]').filter({hasText:new RegExp('^'+n+'$')}).waitFor();
  await total(2);
  await Promise.all([visit(p,'/meetings/'),visit(q,'/meetings/')]);
  await watch(p,'攜伴申請待審核');
  await p.locator('[data-seat="1"]').tap();
  await p.locator('[data-seat="1"][data-release]').waitFor();
  await staff.locator('.guest-accept').click();
  await total(3);
  await summary(admin,1,3,1);
  const friend=p.locator('[data-rider=guest]'),self=p.locator('[data-rider=self]');
  const switched=async()=>{
   await p.locator('.guest-prompt').waitFor();
   assert.equal(await friend.getAttribute('aria-pressed'),'true');
   assert.equal(await self.getAttribute('aria-pressed'),'false');
  };
  await switched(); // Approval came after the player picked their first seat.
  await p.locator('[data-action=dismiss-guest]').tap();
  assert.equal(await friend.getAttribute('aria-pressed'),'true');
  assert.equal(await p.locator('.guest-prompt').count(),0);
  for(const selector of ['[data-auto=a]','[data-seat="1"]']){
   await p.locator('[data-seat="1"][data-release]').tap();
   await p.locator('[data-seat="1"]:not([data-release])').waitFor();
   assert.equal(await p.locator('.guest-prompt').count(),0);
   await self.tap();
   await p.locator(selector).tap();
   await switched();
   assert.deepEqual(Object.keys(await places()),[member]);
  }
  await shot(p.locator('#meeting-app'),'guest-next');
  await p.locator('[data-seat="2"]').tap();
  await p.locator('[data-seat="2"][data-friend]').waitFor();
  await watch(q,'同行朋友');
  assert.ok(!(await q.locator('body').innerText()).includes('新朋友'));
  assert.ok(!(await p.locator('body').innerText()).includes('undefined'));
  await watch(manager,'新朋友（松果 攜伴）');
  await wide(p);await wide(q);
  await shot(p.locator('#meeting-app'),'mobile-seats');
  await shot(manager.locator('[data-seat-results]'),'desktop-seats');
  await self.tap();
  for(const n of [4,1]){
   await p.locator('[data-seat="'+n+'"]').tap();
   await p.locator('[data-seat="'+n+'"][data-release]').waitFor();
   assert.equal(await self.getAttribute('aria-pressed'),'true');
   assert.equal(await p.locator('.guest-prompt').count(),0);
   assert.equal((await places())[key].mapValue.fields.seat.stringValue,'2');
  }
  console.log('通過先選後核准、點桌自動選位、點椅選位自動切換，已有朋友席時本人換位不切換。');
  await p.locator('[data-seat="2"]').tap();
  await p.locator('[data-seat="2"]:not([data-friend])').waitFor();
  assert.deepEqual(Object.keys(await places()),[member]);
  await friend.tap();
  await p.locator('[data-seat="2"]').tap();
  await p.locator('[data-seat="2"][data-friend]').waitFor();
  await p.locator('[data-seat="3"]').tap();
  await p.locator('[data-seat="3"][data-friend]').waitFor();
  await check(commit(officer,[verdict(member,'rejected')]),403);
  const previous=await read(member);
  await staff.locator('.guest-deny').click();
  await watch(admin,'已拒絕攜伴');
  await total(2);
  await summary(admin,1,2,0);
  await watch(p,'攜伴申請已拒絕');
  assert.equal(await friend.count(),0);
  assert.deepEqual(Object.keys(await places()),[member]);
  assert.equal((await read(member)).modified,previous.modified);
  await check(move(member,key,2),403);
  await q.locator('[data-seat="3"]:enabled').tap();
  await q.locator('[data-seat="3"][data-release]').waitFor();
  assert.ok((await places())[member]&&(await places())[other]);
  console.log('通過幹部截止後審核、攜伴只增減所需座位、本人與朋友分選／換位／單獨取消、隱私和改拒絕釋位。');
  await q.locator('[data-seat="3"][data-release]').tap();
  await q.locator('[data-seat="3"]:not([data-release])').waitFor();
  await checkPlanner(manager,q,{wide,shot,watch});
  assert.deepEqual(await read(other),submitted);
  assert.equal((await places())[member].mapValue.fields.seat.stringValue,'1');
  assert.deepEqual(errors,[]);
}catch(e){
  for(const p of pages){
    console.log(new URL(p.url()).pathname,(await p.locator('body').innerText().catch(()=>'' )).replace(/[A-Za-z0-9]{20,}/g,'***').slice(0,250));
  }
  console.log(errors.map(e=>e.replace(/[A-Za-z0-9]{20,}/g,'***')).slice(0,3));throw e;
}finally{await browser.close();}
