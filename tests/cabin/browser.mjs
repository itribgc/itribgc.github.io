import {createRequire} from 'node:module';
import {readFile} from 'node:fs/promises';
import {createServer} from 'node:http';
import {id,port,project,seedMember,call,str} from '../chat/emulator.mjs';
import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)('playwright');
assert.equal(port,8265);
const uid=id(),admin='oZ47YsZDQSdXPgu5igBFk7L3Rrf2',root=new URL('../../',import.meta.url);
await seedMember(uid,'模擬幹部');
await seedMember(admin,'模擬管理員');
assert.ok((await call('owner','/clubRoles/'+uid,'PATCH',{fields:{active:{booleanValue:true}}})).ok);
const server=createServer(async(req,res)=>{
  try{
    const url=new URL(req.url,'http://127.0.0.1'),path=url.pathname;
    if(['/cabin/admin/','/cabin/'].includes(path)){
      const page=(await readFile(new URL('.'+path+'index.html',root),'utf8')).split('---')[2];
      const actor=path==='/cabin/admin/'?admin:uid;
      res.setHeader('Content-Type','text/html;charset=utf-8');
      return res.end(`<!doctype html><html lang="zh-Hant"><meta charset="utf-8">
        <meta name="viewport" content="width=device-width,initial-scale=1"><style>body{max-width:920px;margin:20px auto;padding:0 16px;font:17px/1.5 sans-serif;background:#faf5e7}</style>
        <link rel="stylesheet" href="/assets/css/club-navigation.css">
        <main>${page}</main><night-author data-uid="${uid}"></night-author>
        <script src="https://www.gstatic.com/firebasejs/10.12.2/firebase-app-compat.js"></script>
        <script src="https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore-compat.js"></script>
        <script type="module">
          import {setCabinAccess} from '/cabin/entry.mjs';
          window.BGCMemberLabPolicy={ADMIN_UID:'${admin}'};
          const user={uid:'${actor}'};
          firebase.initializeApp({projectId:'${project}',apiKey:'demo-key',appId:'demo-app'});
          firebase.auth=()=>({currentUser:user});
          firebase.firestore().useEmulator('127.0.0.1',${port},{mockUserToken:{sub:user.uid,firebase:{sign_in_provider:'password'}}});
          setCabinAccess(user);window.revoke=()=>setCabinAccess(null);
        </script></html>`);
    }
    if(!/^\/(cabin|admin\/member-space-next|assets\/css)\/[a-z0-9/-]+\.(css|mjs|png)$/.test(path))throw Error();
    res.setHeader('Content-Type',path.endsWith('.css')?'text/css':path.endsWith('.png')?'image/png':'text/javascript');
    res.end(await readFile(new URL('.'+path,root)));
  }catch{res.writeHead(404);res.end();}
});
await new Promise(ok=>server.listen(0,'127.0.0.1',ok));
const origin='http://127.0.0.1:'+server.address().port;
let browser,page;
try{
  browser=await chromium.launch({channel:'chrome',headless:true});
  page=await browser.newPage({viewport:{width:980,height:850}});
  page.setDefaultTimeout(8500);
  page.on('dialog',d=>d.accept());
  page.on('pageerror',e=>console.log(e.message));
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
  await page.locator('night-author a').filter({hasText:'星夜棋士'}).waitFor();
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
  assert.equal(await page.locator('night-author a,.nw-profile').count(),0);
  console.log('PASS upload, awards, wallet, shop, save, forum badge, reload, 980/390/320px, revocation');
} catch(e){
  if(page)console.log((await page.locator('body').innerText()).slice(0,260));
  throw e;
} finally{await browser?.close();server.closeAllConnections();server.close();}
