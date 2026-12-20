import {createRequire} from 'node:module';
import {readFile} from 'node:fs/promises';
import {createServer} from 'node:http';
import {id,port,project,seedMember,call} from '../chat/emulator.mjs';
import {seatTesters} from '../../meetings/config.mjs';
import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)('playwright');
assert.equal(port,8265);
const uid=id(),admin='oZ47YsZDQSdXPgu5igBFk7L3Rrf2',root=new URL('../../',import.meta.url);
const pilots=Object.keys(seatTesters),ordinary=id();
assert.equal(pilots.length,3);
await seedMember(ordinary,'模擬社員');
for(const [i,actor] of pilots.entries()){
  await seedMember(actor,'測試社員 '+(i+1));
  assert.ok((await call('owner','/clubRoles/'+actor,'PATCH',{fields:{active:{booleanValue:false}}})).ok);
}
await seedMember(uid,'模擬幹部');
await seedMember(admin,'模擬管理員');
assert.ok((await call('owner','/clubRoles/'+uid,'PATCH',{fields:{active:{booleanValue:true}}})).ok);
for(const actor of [uid,admin,...pilots]) {
  assert.ok((await call('owner','/memberFaces/'+actor,'PATCH',{fields:{avatar:{stringValue:'starter-cat'}}})).ok);
}
const server=createServer(async(req,res)=>{
  try{
    const url=new URL(req.url,'http://127.0.0.1'),path=url.pathname;
    if(['/cabin/admin/','/cabin/','/club-admin/'].includes(path)){
      const page=(await readFile(new URL('.'+path+'index.html',root),'utf8')).split('---')[2];
      const actor=[ordinary,...pilots][Number(url.searchParams.get('as')??-1)]||(path==='/cabin/admin/'?admin:uid);
      res.setHeader('Content-Type','text/html;charset=utf-8');
      return res.end(`<!doctype html><html lang="zh-Hant"><meta charset="utf-8">
        <meta name="viewport" content="width=device-width,initial-scale=1"><style>body{max-width:920px;margin:20px auto;padding:0 16px;font:17px/1.5 sans-serif;background:#faf5e7}</style>
        <link rel="stylesheet" href="/assets/css/club-navigation.css">
        <div id="_navbar"><div class="nav-btn-bar"><span class="nav-span"></span></div></div>
        <nav class="sidebar-nav"></nav>
        <main>${page}</main><night-author data-uid="${uid}"></night-author>
        <script src="https://www.gstatic.com/firebasejs/10.12.2/firebase-app-compat.js"></script>
        <script src="https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore-compat.js"></script>
        <script type="module">
          window.BGCMemberLabPolicy={ADMIN_UID:'${admin}',isAllowed:u=>u.uid==='${admin}'};
          const user={uid:'${actor}',getIdTokenResult:async()=>({})};
          firebase.initializeApp({projectId:'${project}',apiKey:'demo-key',appId:'demo-app'});
          const auth={currentUser:user,onAuthStateChanged(cb){this.cb=cb;cb(user)}};
          firebase.auth=()=>auth;
          firebase.firestore().useEmulator('127.0.0.1',${port},{mockUserToken:{sub:user.uid,firebase:{sign_in_provider:'password'}}});
          window.revoke=()=>{auth.currentUser=null;auth.cb(null);};
          window.BGCAccountCheck={uid:user.uid,confirmed:true,displayName:'測試社員'};
          await import('/assets/js/first-login-id.js');
          await import('/official-chat/entry.mjs');
          window.ready=true;
        </script></html>`);
    }
    if(!/^\/(cabin|admin\/member-space-next|assets\/css|assets\/js|site-notices|pwa-test|official-chat|officer-center|meetings)\/[a-z0-9/-]+\.(css|js|mjs|png|webp)$/.test(path))throw Error();
    res.setHeader('Content-Type',path.endsWith('.css')?'text/css':path.endsWith('.png')?'image/png':path.endsWith('.webp')?'image/webp':'text/javascript');
    res.end(await readFile(new URL('.'+path,root)));
  }catch{res.writeHead(404);res.end();}
});
await new Promise(ok=>server.listen(0,'127.0.0.1',ok));
const origin='http://127.0.0.1:'+server.address().port;
let browser,page,retired;
try{
  browser=await chromium.launch({channel:'chrome',headless:true});
  page=await browser.newPage({viewport:{width:980,height:850}});
  page.setDefaultTimeout(8500);
  page.on('dialog',d=>d.accept());
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('requestfailed',req=>console.log(req.url().split('?')[0],req.failure()?.errorText));
  const btn=name=>page.getByRole('button',{name,exact:true}).first().click();
  const wait=text=>page.locator('[role=status]').filter({hasText:text}).waitFor();
  await page.goto(origin+'/cabin/admin/');
  await page.locator('[name=welcome]').fill('2400');
  await btn('儲存獎勵設定');await wait('已儲存變更');
  await page.locator('[name=name]').fill('測試典藏');
  await page.locator('input[type=file]').setInputFiles(new URL('../../admin/member-space-next/assets/portraits-a.png',import.meta.url).pathname.replace(/^\/([A-Z]:)/,'$1'));
  await wait('請確認裁切');
  await btn('確認上架');await wait('已儲存變更');
  await page.locator('.nw-product').filter({hasText:'測試典藏'}).first().waitFor();
  await btn('稱號');
  await page.locator('[name=name]').fill('星夜棋士');
  await page.locator('[data-add] [name=price]').fill('88');
  await btn('確認上架');await wait('已儲存變更');
  await page.goto(origin+'/cabin/');
  await wait('守夜幣已入帳');
  assert.match(await page.innerText('.nw-coins'),/2,400/);
  await btn('造型商店');
  await page.locator('[data-buy="p-avatar-1"]').click();
  await wait('兌換成功');assert.match(await page.innerText('.nw-coins'),/1,150/);
  await btn('稱號');
  await page.locator('.nw-item').filter({hasText:'星夜棋士'}).first().getByText('兌換',{exact:true}).click();
  await wait('兌換成功');
  await page.locator('[name=bio]').fill('測試留言 <script>');
  await btn('儲存造型');await wait('造型已儲存');
  await page.evaluate(()=>window.scrollTo(0,document.body.scrollHeight));
  await page.locator('night-author').filter({hasText:'星夜棋士'}).waitFor();
  await page.reload();
  await page.locator('.nw-profile').filter({hasText:'星夜棋士'}).waitFor();
  assert.match(await page.innerText('.nw-coins'),/1,062/);
  for(const width of [980,390,320]){
    await page.setViewportSize({width,height:850});
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    if(process.env.CABIN_SCREENSHOTS)await page.screenshot({path:process.env.CABIN_SCREENSHOTS+'/cabin-'+width+'.png'});
  }
  await btn('守夜幣紀錄');assert.equal(await page.locator('section.nw-card:last-child .nw-row').count(),3);
  await page.evaluate(()=>window.revoke());
  assert.equal(await page.locator('night-author .club-face,.nw-profile').count(),0);
  console.log('PASS upload, awards, wallet, shop, save, forum badge, reload, 980/390/320px, revocation');
  for(const [i,actor] of pilots.entries()){
    const query='?as='+(i+1);
    await page.setViewportSize({width:[390,980,320][i],height:850});
    await page.goto(origin+'/cabin/'+query+'#shop');
    await page.waitForSelector('html[data-community="member"]');
    await wait('目前僅開放');
    assert.deepEqual(await page.locator('.club-sidebar-entry a').allTextContents(),['守夜人典籍']);
    assert.equal(await page.locator('.club-weekly a').count(),3);
    assert.equal(await page.locator('.nw-coins,.nw-profile,.club-face,.club-bell,a[href="/cabin/"],a[href="/club-admin/"]').count(),0);
    // Simulate an independent officer appointment. The test identity must never manage the store.
    const role=active=>call('owner','/clubRoles/'+actor,'PATCH',{fields:{active:{booleanValue:active}}});
    assert.ok((await role(true)).ok);
    await wait('守夜幣已入帳');
    assert.equal(await page.locator('.club-sidebar-entry a[href="/cabin/"]').count(),1);
    assert.equal(await page.locator('.club-sidebar-entry a[href="/pwa-test/games/"]').count(),0);
    assert.match(await page.innerText('.nw-coins'),/2,400/);
    await page.locator('[data-buy="p-avatar-1"]').click();
    await wait('兌換成功');
    await page.locator('[name=bio]').fill('社員測試');
    await btn('儲存造型');await wait('造型已儲存');
    await page.reload();
    await page.locator('.nw-bio').filter({hasText:'社員測試'}).waitFor();
    assert.match(await page.innerText('.nw-coins'),/1,150/);
    assert.equal(await page.locator('[data-buy="p-avatar-1"]').count(),0);
    if(i!==1)await page.evaluate(()=>{document.body.classList.add('dark-mode');document.body.style.cssText='background:#292c2f;color:#eee';});
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    if(process.env.CABIN_SCREENSHOTS)await page.screenshot({path:process.env.CABIN_SCREENSHOTS+'/member-'+(i+1)+'.png'});
    await btn('守夜幣紀錄');
    assert.equal(await page.locator('[data-opening]').count(),0);
    assert.equal(await page.locator('section.nw-card:last-child .nw-row').count(),2);
    if(i===0){
      await btn('造型商店');await btn('稱號');
      const featured=page.locator('.nw-item').filter({hasText:'星夜棋士'}).first();
      retired=await featured.locator('[data-buy]').getAttribute('data-buy');
      await featured.locator('[data-buy]').click();await wait('兌換成功');
      await btn('儲存造型');await wait('造型已儲存');
      const path='/nightItems/'+retired;
      assert.ok((await call('owner',path+'?updateMask.fieldPaths=active','PATCH',{fields:{active:{booleanValue:false}}})).ok);
      await page.reload();await page.locator('.nw-profile').filter({hasText:'星夜棋士'}).waitFor();
      await btn('稱號');
      assert.equal(await page.locator('[data-try="'+retired+'"]').count(),0);
      await btn('我的收藏');
      assert.equal(await page.locator('[data-try="'+retired+'"]').count(),1);
    }
    await page.goto(origin+'/cabin/'+query+'&uid='+uid);
    await page.locator('.nw-profile').filter({hasText:'星夜棋士'}).waitFor();
    assert.equal(await page.locator('.nw-coins,.nw-edit,.nw-tabs,[data-buy]').count(),0);
    await page.goto(origin+'/cabin/admin/'+query);
    await page.waitForFunction(()=>window.ready);
    await wait('造型管理僅限');
    assert.equal(await page.locator('[data-add],[data-policy]').count(),0);
    assert.ok((await role(false)).ok);
    await page.waitForSelector('html[data-community="member"]');
    await page.goto(origin+'/club-admin/'+query);
    await page.waitForFunction(()=>window.ready);
    await wait('沒有可用的項目');
    assert.equal(await page.locator('[data-directory] a').count(),0);
    await page.evaluate(()=>window.revoke());
    assert.equal(await page.locator('.club-sidebar-entry a,.club-weekly,night-author .club-face').count(),0);
  }
  await page.goto(origin+'/cabin/?as=0');
  await page.waitForFunction(()=>window.ready);
  await wait('目前僅開放');
  assert.equal(await page.locator('night-author .club-face,.nw-profile').count(),0);
  assert.deepEqual(await page.locator('.club-sidebar-entry a').allTextContents(),['守夜人典籍']);
  assert.deepEqual(errors,[]);
  console.log('PASS member navigation, checkout, receipts, visiting, role restrictions, sign-out and ordinary account');
} catch(e){
  if(page)console.log((await page.locator('body').innerText()).slice(0,260));
  throw e;
} finally{
  await browser?.close();server.closeAllConnections();server.close();
  if(retired)assert.ok((await call('owner','/nightWallets/'+pilots[0]+'/entries/buy-'+retired,'DELETE')).ok);
  for(const actor of pilots){
    const book='/nightWallets/'+actor;
    for(const path of [book+'/entries/buy-p-avatar-1',book+'/entries/welcome',book,'/nightLooks/'+actor])
      assert.ok((await call('owner',path,'DELETE')).ok);
  }
}
