// Run with tests/notifications/preview.mjs and the local rules emulator.
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
const require=createRequire(import.meta.url);
const {chromium}=require('playwright');
const base='http://127.0.0.1:8278';
const browser=await chromium.launch({channel:'chrome',headless:true});
try {
 const ctx=await browser.newContext({viewport:{width:390,height:832},hasTouch:true,locale:'zh-TW'});
 const p=await ctx.newPage(),L=s=>p.locator(s),delay=ms=>p.waitForTimeout(ms);
 await ctx.route('**/*',route=>{
   const req=route.request(),u=new URL(req.url());
   if(u.hostname==='127.0.0.1'&&['8278','8277'].includes(u.port))return route.continue();
   if(req.method()==='GET'&&['itribgc.github.io','www.gstatic.com','cdnjs.cloudflare.com','cdn.jsdelivr.net','unpkg.com'].includes(u.hostname)&&!u.href.includes('emailjs'))return route.continue();
   return route.abort();
 });
 const errors=[];
 p.on('pageerror',e=>errors.push(e.message));

 const go=(path,as)=>p.goto(base+path+'?as='+as,{waitUntil:'domcontentloaded'});
 const files=require('node:fs').readdirSync('assets/img/news-archive').filter(f=>!f.startsWith("cover-")).slice(0,30).map(f=>'assets/img/news-archive/'+f);
await ctx.route(/\/guides\/post\/\?id=/,route=>route.continue({url:route.request().url()+'&as=admin'}));
p.setDefaultTimeout(18200);
for(const guide of [false,true]){
 await go(guide?'/guides/new/':'/news/admin/','admin');
 await p.waitForFunction(()=>document.documentElement.dataset.community);
 await delay(300);
   if(await p.getByText('稍後再選').isVisible())await p.getByText('稍後再選').click();
 if(guide){
   await L('#postRulesConfirmBtn').click();
   await L('#guideCategory').selectOption({label:'活動心得'});
   await L('#guideTitle').fill('週末遊記 30 張照片 '+Date.now());
   await L('#guideGameName').fill('山間散步');
   await L('#guideSummary').fill('三十張照片測試。');
 }else await L('[data-title]').fill('首頁測試 30 張照片');
 await L('.press-edit').fill('近期活動的照片');
 const input=L('.press-sheet input[type=file]');
 await input.setInputFiles(files);
 await L('.press-edit img').nth(29).waitFor({state:'attached',timeout:65000});
 await input.setInputFiles(files[0]);
 await p.waitForFunction(()=>document.querySelector('.press-feedback')?.textContent.includes('30 張'));
 assert.equal(await L('.press-edit img').count(),30);
 console.log(guide?'forum':'home',await L('.press-feedback').textContent());
 if(await p.getByText('稍後再選').isVisible())await p.getByText('稍後再選').click();
 await L(guide?'#guidePublishBtn':'.press-save .press-main').click();
 await p.waitForFunction(()=>location.search.includes('id=')&&(!document.querySelector('.press-sheet')||!document.querySelector('.press-feedback')?.classList.contains('press-error')),null,{timeout:95000}).catch(async e=>{console.log((await L('body').innerText()).slice(-240));throw e});
 const id=new URL(p.url()).searchParams.get('id');
 if(guide)await L('.guide-detail-content .press-text img').nth(29).waitFor({state:'attached'});
 const data=await p.evaluate(async ({id,guide})=>{
   const db=firebase.firestore(),state=await db.doc((guide?'guides/':'clubNews/')+id).get({source:'server'}),body=(await db.doc((guide?'guideRichBodies/':'clubNewsBodies/')+id).get({source:'server'})).data().html;
   const t=document.createElement('template');t.innerHTML=body;
   const imgs=Array.from(t.content.querySelectorAll('img'));
   return [state.data().status,imgs.length,new TextEncoder().encode(body).length,(state.data().coverImage||state.data().cover).length,imgs.every(i=>/^data:image\/(?:webp|jpeg)/.test(i.src))];
 },{id,guide});
 console.log(data);
 assert(data[0]==='published'&&data[1]===30&&data[2]<=720000&&data[3]<=48000&&data[4]);
}
 assert.deepEqual(errors,[]);
}finally{await browser.close();}
