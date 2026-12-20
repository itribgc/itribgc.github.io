// No production login, live notifications, or network resources. Use a private loopback emulator.
import {createRequire} from 'node:module';
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {id,port,project,call,seedMember,str} from '../chat/emulator.mjs';
import policy from '../../admin/member-lab/access-policy.js';

const {chromium}=createRequire(import.meta.url)('playwright');
assert.ok(port>=8366&&port<=8379&&project==='demo-club-chat');
const sdk=process.env.SURVEY_FIREBASE_DIR;
assert.ok(sdk,'Set SURVEY_FIREBASE_DIR to the directory containing firebase-{app,firestore}-compat.js (10.12.2)');
const url='http://127.0.0.1:'+port,dest=process.env.SURVEY_SHOTS;
const officer=id(),member=id(),second=id(),third=id(),admin=policy.ADMIN_UID;
const names={[officer]:'白貓',[member]:'松果',[second]:'山雀',[third]:'橡實',[admin]:'管理員'};
for(const [uid,nick] of Object.entries(names))await seedMember(uid,nick,uid===officer||uid===member);
const put=async(path,fields)=>assert.ok((await call('owner','/'+path,'PATCH',{fields})).ok);
await put('memberNames/'+member,{realName:str('林小禾')});
await put('pilotMemberPoints/'+second,{realName:str('王小竹')});
await put('clubRoles/'+officer,{active:{booleanValue:true}});
const read=path=>readFile(new URL('../../'+path,import.meta.url),'utf8');
const css=(process.env.SURVEY_THEME?await readFile(process.env.SURVEY_THEME,'utf8'):'')+'\n'+await read('assets/css/custom.css')+
  '\nhtml,body{margin:0;padding:0;visibility:visible;opacity:1}body.light-mode{background:#fff9ed;color:#292d31}body.dark-mode{background:#292d31;color:#f1f1f1}main{max-width:940px;margin:0 auto;padding:0 12px;box-sizing:border-box}';
const nav=process.env.SURVEY_STAGED?execFileSync('git',['show',':assets/js/club-navigation.mjs'],{encoding:'utf8'}):await read('assets/js/club-navigation.mjs');
const browser=await chromium.launch({headless:true,channel:'chrome'});
const errors=[],pages=[];
const wait=(p,str)=>p.getByText(str,{exact:false}).first().waitFor({state:'visible'});
const at=(p,path)=>p.goto(url+path,{waitUntil:'domcontentloaded',timeout:18000});
async function actor(uid,width,theme='light'){
  const ctx=await browser.newContext({viewport:{width,height:940},deviceScaleFactor:dest?1.5:1,
    locale:'zh-TW',timezoneId:'Asia/Taipei',hasTouch:width<600,colorScheme:theme});
  const p=await ctx.newPage();
  pages.push(p);
  p.setDefaultTimeout(11000);
  p.on('pageerror',e=>errors.push(e.message));
  p.on('console',m=>{if(m.type()==='error'&&!m.text().includes('Failed to load resource'))errors.push(m.text().slice(0,240));});
  p.on('dialog',d=>d.accept());
  await ctx.route('**/*',async route=>{
    const u=new URL(route.request().url()),path=u.pathname;
    if(u.origin!==url)return route.abort();
    if(path.startsWith('/google.firestore.')||path.startsWith('/v1/'))return route.continue();
    try{
      if(path==='/theme.css')return route.fulfill({contentType:'text/css',body:css});
      if(path==='/assets/js/club-navigation.mjs')return route.fulfill({contentType:'text/javascript',body:nav});
      if(['/activities/','/activities/admin/','/club-admin/','/','/guides/','/pwa-test/'].includes(path)){
        const html=['/','/guides/','/pwa-test/'].includes(path)?
          (await read('_includes/activity-posts.html')).replace('{{ include.channel }}',path==='/guides/'?'forum':'home'):
          (await read(path.slice(1)+'index.html')).split('---')[2];
        const body=`<!doctype html><html lang="zh-Hant"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
          <link rel="stylesheet" href="/theme.css"><link rel="stylesheet" href="/assets/css/club-navigation.css">
          <body class="${theme}-mode"><nav class="sidebar-nav" hidden><ul></ul></nav>
          <script src="/firebase-app-compat.js"></script><script src="/firebase-firestore-compat.js"></script>
          <script src="/admin/member-lab/access-policy.js"></script><script>
            const person={uid:'${uid}',getIdTokenResult:async()=>({})};
            firebase.initializeApp({projectId:'${project}',apiKey:'demo-key',appId:'demo-app'});
            const account={currentUser:person,onAuthStateChanged(cb){this.cb=cb;cb(person)}};
            firebase.auth=()=>account;
            firebase.firestore().useEmulator('127.0.0.1',${port},{mockUserToken:{sub:person.uid,firebase:{sign_in_provider:'password'}}});
            window.BGCAccountCheck={uid:person.uid,confirmed:true,displayName:'${names[uid]}'};
            window.revoke=()=>{account.currentUser=null;account.cb(null);};
          </script>
          <script src="/assets/js/first-login-id.js"></script>
          <script type="module">import {updateClubNavigation} from '/assets/js/club-navigation.mjs';
            BGCEnrollment.watch(u=>updateClubNavigation(u,BGCEnrollment.staff()));</script>
          <main><h1 class="page-title">${path==='/club-admin/'?'後端管理':path.includes('admin')?'活動調查管理':'活動調查'}</h1>${html}</main></body></html>`;
        return route.fulfill({contentType:'text/html;charset=utf-8',body});
      }
      if(/^\/firebase-(app|firestore)-compat\.js$/.test(path))
        return route.fulfill({contentType:'text/javascript',path:resolve(sdk,path.slice(1))});
      if(/^\/(admin|activities|assets|meetings|cabin|pwa-test)\/[\w./-]+\.(m?js|css|ttf|woff2?)$/.test(path)&&!path.includes('..')){
        const file=new URL('../../'+path.slice(1),import.meta.url);
        const body=await readFile(file);
        return route.fulfill({body,contentType:path.endsWith('.css')?'text/css':path.endsWith('.ttf')?'font/ttf':'text/javascript'});
      }
    }catch(e){errors.push(String(e).slice(0,120));}
    return route.fulfill({status:404});
  });
  return p;
}
async function check(p){
  await p.evaluate(()=>document.fonts.ready);
  const overflow=await p.locator('#activity-surveys').evaluate(root=>{
    const {left,right}=root.getBoundingClientRect();
    const bad=[...root.querySelectorAll('button,a,input,select,textarea,legend,progress,summary,dd')].find(el=>{
      const rect=el.getBoundingClientRect();
      return rect.width&&(rect.left<left-1||rect.right>right+1);
    });
    return bad?bad.outerHTML.slice(0,110):document.documentElement.scrollWidth>innerWidth?'page':'';
  });
  assert.equal(overflow,'',p.url()+' overflow '+overflow);
}
async function snap(p,name,sel='#activity-surveys'){
  await p.evaluate(()=>document.fonts.ready);
  if(dest)await p.locator(sel).first().screenshot({path:resolve(dest,name+'.png'),animations:'disabled'});
}
const field=(p,key)=>p.locator('[data-main="'+key+'"]');
const click=(p,act)=>p.locator('[data-do="'+act+'"]:visible').first().click();
const surveyTitle='城市尋寶｜舊城探險隊';
let surveyId;
try{
  const gm=await actor(officer,940,'dark'),me=await actor(member,390),b=await actor(second,320,'dark');
  await at(gm,'/club-admin/');
  const manage=gm.locator('[data-directory] a[href="/activities/admin/"]');
  await manage.waitFor();
  await snap(gm,'admin-menu','[data-directory] section:has(a[href="/activities/admin/"])');
  await manage.click();
  await wait(gm,'新增調查');
  await gm.locator('a[href="?view=new"]').click();
  await click(gm,'preview');await wait(gm,'請填寫活動名稱');
  await field(gm,'title').fill(surveyTitle);
  await field(gm,'description').fill('1 月 16 日（六）在舊城廣場集合，四人一組解開沿途線索。\n請選擇集合時段，並勾選你有興趣的任務。');
  const future=(new Date().getUTCFullYear()+1)+'-01-12T20:00';
  await field(gm,'deadline').fill(future);
  await check(gm);await snap(gm,'setup','[data-compose]');
  async function add(kind,label,index,opts=[],required=false){
    await gm.locator('[data-kind="'+kind+'"]').click();
    const part=gm.locator('[data-part="'+index+'"]');
    await part.locator('[data-field=label]').fill(label);
    for(const [i,text] of opts.entries()){
      if(i>=2)await part.locator('[data-do=option]').click();
      await part.locator('[data-idx="'+i+'"]').fill(text);
    }
    if(required)await part.locator('[data-field=required]').check();
  }
  await add('single','你想參加哪個時段？',0,['上午 10 點','下午 2 點'],true);
  await snap(gm,'single','[data-part="0"]');
  await add('multi','你對哪些任務有興趣？',1,['尋找地標','解開謎題','拍照記錄']);
  await add('info','遇雨改在市民中心集合，請留意行前公告。',2);
  await add('text','其他建議或需要協助的地方',3);
  await gm.locator('[data-part="3"] [data-field=onlyGoing]').uncheck();
  await gm.locator('[data-part="2"] [data-do=up]').click();
  await gm.locator('[data-part="1"] [data-do=down]').click();
  await gm.locator('[data-kind="text"]').click();
  await gm.locator('[data-part="4"] [data-do=drop]').click();
  await check(gm);
  await snap(gm,'multi','[data-part="1"]');
  await snap(gm,'add','.sv-add');
  await click(gm,'save');await wait(gm,'草稿已儲存');
  const surveyRow=gm.locator('.sv-list-item').filter({hasText:surveyTitle}).first();
  await surveyRow.getByText('編輯草稿').click();
  await gm.locator('[data-part="3"]').waitFor();
  assert.equal(await field(gm,'deadline').inputValue(),future);
  surveyId=new URL(gm.url()).searchParams.get('id');
  const path='/activities/?id='+surveyId;
  await at(me,'/activities/admin/');await wait(me,'此頁限現任幹部');
  assert.equal(await me.locator('.club-sidebar-entry a[href*="activities"]').count(),0);
  await at(me,'/activities/');await wait(me,'請從首頁或社員論壇');
  assert.equal(await me.locator('.sv-list-item').count(),0);
  await gm.locator('[data-place="onHome"]').uncheck();
  await click(gm,'preview');await wait(gm,'請選擇要發布到首頁');
  await gm.locator('[data-place="onHome"]').check();
  await click(gm,'preview');await wait(gm,'社員填答預覽');
  await gm.locator('[name=going][value=yes]').check();
  await gm.locator('[name=q0][value="0"]').check();
  await gm.locator('[name=going][value=no]').check();
  assert.equal(await gm.locator('[data-item="0"]').isVisible(),false);
  assert.equal(await gm.locator('[data-item="3"]').isVisible(),true);
  await snap(gm,'publish','[data-preview] footer');
  await click(gm,'publish');await wait(gm,'還沒有社員回覆');
  console.log('PASS controls, role guard, draft, preview, publish, empty results');
  const card=p=>p.locator('.sv-post[href*="id='+surveyId+'"]');
  await at(me,'/');
  const link=card(me);
  await link.waitFor();
  await snap(me,'directory','[data-survey-board]');
  assert.ok((await link.getAttribute('href')).endsWith('from=home'));
  const forum=await actor(member,390);
  await at(forum,'/guides/');
  await forum.waitForFunction(()=>window.BGCEnrollment?.ready(firebase.auth().currentUser.uid));
  assert.equal(await card(forum).count(),0);
  await gm.locator('details[data-location] summary').click();
  await gm.locator('[data-place=onForum]').check();
  await gm.locator('[data-apply]').click();
  await wait(gm,'已更新發布位置');
  await card(forum).waitFor();
  assert.equal(await link.count(),1);
  await snap(forum,'forum-card','[data-survey-board]');
  await gm.locator('details[data-location] summary').click();
  await gm.locator('[data-place=onHome]').uncheck();
  await gm.locator('[data-apply]').click();
  await link.waitFor({state:'detached'});
  await card(forum).waitFor();
  await at(me,'/guides/');
  await card(me).click();
  await wait(me,'返回社員論壇');
  console.log('PASS share one survey on two boards and relocate it without a duplicate');
  await me.locator('form button[type=submit]').click();await wait(me,'請選擇是否參加');
  const btn=p=>p.locator('form button[type=submit]');
  const rsvp=(p,s)=>p.locator('[name=going][value='+s+']').check();
  const pick=(p,key,val)=>p.locator('[name='+key+'][value="'+val+'"]').check();
  await rsvp(me,'yes');await btn(me).click();await wait(me,'請回答「你想參加哪個時段');
  await pick(me,'q0',0);await pick(me,'q1',0);await pick(me,'q1',2);
  await me.locator('[name=q3]').fill('我可以幫忙帶隊。');
  await check(me);await snap(me,'member-form','[data-sheet]');
  await btn(me).click();await wait(me,'已收到你的回覆');
  await snap(me,'receipt','[data-sheet]');
  await wait(gm,'林小禾');
  const stale=await actor(member,880);
  await at(stale,path);await wait(stale,'更新回覆');
  await me.locator('[data-edit]').click();await wait(me,'更新回覆');
  assert.equal(await me.locator('[name=q3]').inputValue(),'我可以幫忙帶隊。');
  await pick(me,'q0',1);await btn(me).click();await wait(me,'已更新你的回覆');
  await rsvp(stale,'no');await btn(stale).click();await wait(stale,'其他視窗更新');
  await stale.close();
  await at(b,path);await rsvp(b,'yes');await pick(b,'q0',0);
  await rsvp(b,'no');await check(b);await snap(b,'no','[data-sheet]');
  assert.deepEqual(await b.locator('.sv-number:visible').allTextContents(),['1.','2.']);
  await b.locator('[name=q3]').fill('這次時間無法配合，下次想參加。');
  await btn(b).click();await wait(b,'已收到你的回覆');await wait(gm,'王小竹');
  const c=await actor(third,430,'light');
  await at(c,path);await rsvp(c,'yes');await pick(c,'q0',0);await pick(c,'q1',1);await pick(c,'q1',0);
  await btn(c).click();await wait(c,'已收到你的回覆');await wait(gm,'橡實');
  await check(gm);
  assert.deepEqual(await gm.locator('.sv-totals strong').allTextContents(),['3','2','1']);
  assert.deepEqual(await gm.locator('.sv-bar strong').allTextContents(),['1 人','1 人','2 人','1 人','1 人']);
  await snap(gm,'stats','[data-totals]');
  await snap(gm,'result-head','.sv-head');
  await snap(gm,'result-tools','.sv-title:has([data-export])');
  await snap(gm,'all-results');
  await gm.locator('[type=search]').fill('帶隊');
  await gm.locator('select').selectOption('yes');
  assert.equal(await gm.locator('.sv-person').count(),1);
  await gm.locator('.sv-person summary').click();
  await wait(gm,'我可以幫忙帶隊');
  await snap(gm,'person','[data-people]');
  await snap(gm,'search','.sv-filters');
  await snap(gm,'filtered');
  const [download]=await Promise.all([gm.waitForEvent('download'),gm.locator('[data-export]').click()]);
  const csv=await readFile(await download.path(),'utf8');
  assert.ok(csv.startsWith('\uFEFF'));
  assert.ok(csv.includes('帶隊')&&csv.includes('橡實')&&csv.includes('王小竹')&&csv.includes('不適用'));
  assert.ok(!csv.includes(member)&&!csv.includes('example.invalid'));
  await gm.setViewportSize({width:320,height:880});await check(gm);
  await gm.setViewportSize({width:940,height:940});
  console.log('PASS member submission, edit, stale write, live report, optional field, CSV, 320/390/430/940px');
  const manager=await actor(admin,840);
  await at(manager,'/activities/admin/');await manager.locator('[href="?view=results&id='+surveyId+'"]').waitFor();
  await snap(manager,'manager-directory');
  await manager.locator('[href="?view=results&id='+surveyId+'"]').click();
  await wait(manager,'林小禾');
  await snap(manager,'light-results');
  await at(b,path);await wait(b,'更新回覆');
  await gm.locator('[data-close]').click();await wait(gm,'所有回覆已保留');
  await wait(manager,'已截止');await wait(b,'這份調查已截止');
  assert.equal(await btn(b).isVisible(),false);
  await gm.locator('[href*="view=copy"]').click();
  await wait(gm,'已複製說明');
  assert.equal(await field(gm,'title').inputValue(),surveyTitle);
  assert.equal(await field(gm,'deadline').inputValue(),'');
  await gm.setViewportSize({width:320,height:930});await check(gm);
  await gm.setViewportSize({width:390,height:930});await check(gm);
  await at(me,'/activities/');await wait(me,'請從首頁或社員論壇');
  assert.equal(await me.locator('.sv-list-item').count(),0);
  await card(forum).waitFor({state:'detached'});
  await manager.evaluate(()=>window.revoke());await wait(manager,'請先登入社員帳號');
  assert.equal(await manager.locator('.sv-person').count(),0);
  assert.deepEqual(errors,[]);
  console.log('PASS admin view, manual close, live lock, copy without deadline/responses, mobile editor, sign-out');
}catch(e){
  console.log(errors.slice(-5));
  for(const p of pages.filter(pg=>!pg.isClosed()&&pg.url().startsWith(url)))console.log(p.url(),(await p.locator('main').innerText().catch(()=>'-')).slice(-280));
  throw e;
}finally{await browser.close();}
