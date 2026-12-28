// Run after preview.mjs on an isolated 8277 demo project. No real messages or accounts.
import {call,port,id,str} from '../chat/emulator.mjs';
import policy from '../../admin/member-lab/access-policy.js';
import assert from 'node:assert/strict';
import {basename,join} from 'node:path';
import {createRequire} from 'node:module';
assert.equal(port,8277);
const {chromium,webkit}=createRequire(import.meta.url)('playwright');
const wk=process.argv.includes('--webkit'),desktop=process.argv.includes('--desktop'),light=process.argv.includes('--light');
const path='http://127.0.0.1:8278', guide='/guides/post/?id=localGuide&profile=1';
const shots=process.env.SURVEY_SHOTS, width=desktop?1280:360;
const parent=id(),child=id(),legacy=id(),stale=id(),now=Date.now();
const own=id();
const at=ms=>({timestampValue:new Date(ms).toISOString()});
async function seed(cid,text,extra={}){
  const fields={postPath:str('guide:localGuide'),uid:str('localReed'),displayName:str('蘆葦'),
    content:str(text),likeCount:{integerValue:'0'},likedBy:{mapValue:{fields:{}}},
    createdAt:at(now),updatedAt:at(now),...extra};
  assert.ok((await call('owner','/comments/'+cid,'PATCH',{fields})).ok);
}
await seed(parent,'這是要移除的父留言',{likeCount:{integerValue:'1'},likedBy:{mapValue:{fields:{localOwl:{booleanValue:true}}}}});
await seed(child,'這是要留下的子留言',{uid:str('localOwl'),displayName:str('貓頭鷹'),replyTo:str(parent),threadId:str(parent),replyToUid:str('localReed')});
await seed(legacy,'',{deletedAt:at(now)});
await seed(stale,'確認時內容還沒改');
await seed(own,'管理員本人的留言',{uid:str(policy.ADMIN_UID),displayName:str('管理員')});
const total=async()=>Number((await (await call('owner','/forumCommentXp/localReed')).json()).fields?.total.integerValue||0);
const before=await total(),errors=[];
const browser=await (wk?webkit.launch():chromium.launch({channel:'chrome'}));
try{
  const ctx=await browser.newContext({viewport:{width,height:desktop?900:790},locale:'zh-TW',hasTouch:!desktop});
  ctx.setDefaultTimeout(13000);
  ctx.on('page',p=>p.on('pageerror',e=>errors.push(e.message.slice(0,114))));
  await ctx.route('**/*',async r=>{
    const url=new URL(r.request().url());
    if(url.hostname==='www.gstatic.com'&&/^\/firebasejs\/.+\/firebase-(app|firestore)-compat\.js$/.test(url.pathname)){
      return r.fulfill({path:join(process.env.SURVEY_FIREBASE_DIR,basename(url.pathname)),contentType:'text/javascript'});
    }
    if(url.hostname!=='127.0.0.1'||!['8277','8278'].includes(url.port))return r.abort();
    if(wk&&url.port==='8278'&&r.request().isNavigationRequest()){
      const res=await r.fetch();
      const body=(await res.text()).replace('db.useEmulator(', 'db.settings({experimentalForceLongPolling:true});db.useEmulator(');
      return r.fulfill({response:res,body});
    }
    return r.continue();
  });
  async function visit(who){
    const p=await ctx.newPage();
    await p.goto(path+guide+'&as='+who+(light?'&light=1':''));
    await p.locator('#comment-'+parent).waitFor().catch(async e=>{
      console.log(who,'errors',errors,'loaded',await p.evaluate(()=>({
        role:document.documentElement.dataset.serviceRole,form:!!document.getElementById('firebaseCommentSection'),
        summary:document.querySelector('#commentList')?.textContent?.trim().slice(0,64),
        account:!!window.BGCAccountCheck,profile:!!window.BGCProfile,enrolled:!!window.BGCEnrollment,
        guide:document.querySelector('#guideDetail')?.textContent?.trim()?.slice(0,24)
      })));
      throw e;
    });
    return p;
  }
  const author=await visit('me'),gm=await visit('gm');
  for(const page of [author,gm])assert.equal(await page.locator('.firebase-purge-btn').count(),0);
  await gm.evaluate(()=>firebase.firestore().terminate());
  await gm.close();
  const xp=author.locator('#bgcProfileXpSource');
  await xp.getByText(/留言獲讚 XP/).waitFor();
  const history=await xp.textContent();
  const p=await visit('admin'),card=key=>p.locator('#comment-'+key);
  const dialog=p.locator('.forum-purge-dialog[open]');
  const erase=key=>card(key).getByRole('button',{name:'完全刪除',exact:true});
  const click=el=>desktop?el.click():el.tap();
  const screenshot=async name=>shots&&p.screenshot({path:join(shots,'purge-'+name+'-'+(wk?'wk':'ch')+'-'+width+'.png')});
  await erase(legacy).waitFor();
  await p.locator('#bgcProfileLevel').filter({hasText:'Lv.9999'}).waitFor();
  assert.equal(await card(own).locator('.firebase-delete-btn,.firebase-purge-btn').count(),2);
  assert.equal(await p.locator('.firebase-purge-btn').count(),await p.locator('.firebase-comment-item').count());
  const counter=p.locator('#guideCommentCount');
  const count=Number((await counter.innerText()).split(' ').at(-1));
  await click(erase(stale));
  await seed(stale,'確認視窗開啟後已經編輯',{editedAt:at(now+10)});
  await click(dialog.locator('.confirm'));
  await dialog.getByText(/剛有變動/).waitFor();
  await click(dialog.getByRole('button',{name:'取消'}));
  assert.ok((await call('owner','/comments/'+stale)).ok);
  await click(erase(legacy));
  assert.ok((await dialog.textContent()).includes('該留言已被作者刪除'));
  await click(dialog.getByRole('button',{name:'取消'}));
  assert.ok((await call('owner','/comments/'+legacy)).ok);
  await card(legacy).evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}));
  await screenshot('option');
  await click(erase(legacy));
  await click(dialog.locator('.confirm'));
  await card(legacy).waitFor({state:'detached'});
  await click(erase(parent));
  await dialog.waitFor();
  await screenshot('dialog');
  assert.ok(await dialog.evaluate(el=>el.matches(':modal') && el.scrollWidth<=el.clientWidth+1));
  await click(dialog.locator('.confirm'));
  await dialog.waitFor({state:'detached'});
  await card(parent).waitFor({state:'detached'});
  assert.equal((await call('owner','/comments/'+parent)).status,404);
  assert.equal((await call('owner','/comments/'+legacy)).status,404);
  assert.equal(await total(),before+1);
  await card(child).getByText(/原留言已刪除/).waitFor();
  assert.ok((await card(child).textContent()).includes('這是要留下的子留言'));
  assert.equal((await counter.innerText()).trim(),'💬 '+(count-2));
  await author.locator('#comment-'+parent).waitFor({state:'detached'});
  await author.evaluate(()=>{document.querySelector('#bgcProfileXpSource').replaceChildren();window.dispatchEvent(new Event('bgc-xp-refresh'));});
  await xp.getByText(/留言獲讚 XP/).waitFor();
  assert.equal(await xp.textContent(),history);
  await click(author.locator('#comment-'+stale+' .firebase-delete-btn'));
  await click(author.locator('#deleteCommentConfirmBtn'));
  await card(stale).getByText(/該留言已被作者刪除/).waitFor();
  await erase(stale).waitFor();
  assert.ok((await call('owner','/comments/'+stale)).ok);
  await click(erase(stale));
  await click(dialog.locator('.confirm'));
  await card(stale).waitFor({state:'detached'});
  await dialog.waitFor({state:'detached'});
  assert.equal((await call('owner','/comments/'+stale)).status,404);
  const batch=[id(),id()];
  for(const key of batch)await seed(key,'同作者並行刪除',{likeCount:{integerValue:'2'}});
  const results=await p.evaluate(async ids=>{
    const {eraseForumComment}=await import('/assets/js/forum-moderation.mjs?v=mod1');
    const db=firebase.firestore(),options={db,postPath:'guide:localGuide',allowed:()=>true,getLikeCount:d=>d.likeCount};
    const inputs=await Promise.all(ids.map(async key=>({id:key,data:(await db.collection('comments').doc(key).get()).data()})));
    return Promise.all([...inputs,inputs[0]].map(row=>eraseForumComment(options,row)));
  },batch);
  assert.equal(results.filter(Boolean).length,2);
  assert.equal(await total(),before+5);
  assert.deepEqual(errors,[]);
  console.log('PASS live and gray deletion, stale edits, child, counts, historical XP, permissions, contention and duplicate requests',wk?'WebKit':'Chromium',width);
}finally{await browser.close();}
