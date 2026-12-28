// Local fixtures only. Uses the production modules with in-memory responses.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
const {chromium,webkit}=createRequire(import.meta.url)('playwright');
const safari=process.argv.includes('--webkit');
const browser=await (safari?webkit.launch():chromium.launch({channel:'chrome'}));
const local='http://127.0.0.1:4123';
const read=path=>readFile(new URL('../../'+path,import.meta.url),'utf8');
const part=async p=>(await read(p)).split('---').at(-1).split('<script')[0];
const html=`<!doctype html><html lang="zh-Hant"><meta charset="utf-8">
  <link rel="stylesheet" href="/site-notices/site.css">
  <link rel="stylesheet" href="/newsletter/editions.css">
  <body><div id="_navbar"><div class="nav-btn-bar"></div></div>
  <article class="club-comment" id="comment-123"><button>讚</button></article>
  <section data-editions="shelf"></section>
  ${await part('rankings/index.html')}${await part('cabin/index.html')}
  <script src="/site-notices/discussion.js"></script></body></html>`;
const overrides={
  '/newsletter/store.mjs':`export const issues=async()=>[{path:'/test/',period:'20260606',
    pages:2,title:'試閱',cover:'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg" width="46" height="64"><rect width="46" height="64" fill="teal"/></svg>'}]`,
  '/cabin/community.mjs':"export const activities=()=>document.createElement('div');",
  '/cabin/authors.mjs':'export const currentOfficer=async()=>false;',
  '/cabin/store.mjs':`export const cabinStore=()=>({
    load:async()=>({items:[],name:'測試員',balance:33,look:{bio:''},owned:new Set(),policy:{}}),
    syncAwards:async()=>window.earned.splice(0)
  });`
};
const errors=[];
try{
  for(const reduce of [false,true]){
    const page=await browser.newPage({viewport:{width:1060,height:920},reducedMotion:reduce?'reduce':'no-preference'});
    page.setDefaultTimeout(4500);
    page.on('pageerror',e=>errors.push(e.message));
    await page.route('**/*',async r=>{
      const url=new URL(r.request().url()),path=url.pathname;
      if(url.origin!==local)return r.abort();
      if(path==='/')return r.fulfill({contentType:'text/html',body:html});
      if(!/\.(m?js|css)$/.test(path))return r.abort();
      const body=overrides[path]??await read(path.slice(1));
      return r.fulfill({contentType:path.endsWith('.css')?'text/css':'text/javascript',body});
    });
    await page.goto(local);
    await page.evaluate(async()=>{
      const uid='demo',user={uid},subscriptions=new Map();
      const db={collection(name){return {
        doc(){return this;},collection:db.collection,where(){return this;},orderBy(){return this;},limit(){return this;},
        onSnapshot(options,listener){subscriptions.set(name,listener);return ()=>subscriptions.delete(name);},
        set:async()=>{},get:async()=>({data:()=>null})
      };}};
      window.firebase={auth:()=>({currentUser:user}),firestore:()=>db};
      window.BGCMemberLabPolicy={ADMIN_UID:'admin'};
      window.staff=true;
      window.BGCEnrollment={ready:()=>true,staff:()=>window.staff,watch:fn=>fn(user)};
      const {mountBell}=await import('/site-notices/bell.mjs');
      window.stop=mountBell(db,user,true);
      subscriptions.get('webNoticeReads')({metadata:{},data:()=>({seen:[]})});
      window.receive=(seconds,metadata={})=>subscriptions.get('notices')({metadata,
        docs:[{id:'notice'+seconds,data:()=>({title:'本週讀物',body:'測試',at:{seconds,nanoseconds:0,toDate:()=>new Date(seconds*1000)}})}]});
      window.chiming=()=>document.querySelector('.bell-glyph').getAnimations().some(a=>a.id==='notice-chime');
      await import('/newsletter/shelf.mjs');
      const {rankingView}=await import('/rankings/display.mjs'),panel=document.querySelector('#ranking');
      panel.hidden=false;
      const view=rankingView(panel);
      window.update=(n,viewer='demo')=>view.show([
        {rank:1,uid:'demo',name:'甲',points:n,attendance:2},
        {rank:2,uid:'other',name:'乙',points:-n,attendance:1}
      ],viewer);
      window.earned=['首次入住小屋','首次留言'];
      const {mount}=await import('/cabin/app.mjs');
      window.enter=()=>mount(document.querySelector('[data-cabin]'),user,'staff');
      window.leave=window.enter();
    });
    const readBell=await page.evaluate(()=>{
      const result=[];
      for(const [id,meta] of [[1,{}],[2,{fromCache:true}],[2,{hasPendingWrites:true}],[2,{}],[2,{}]]){
        receive(id,meta);
        result.push(chiming());
        for(const a of document.querySelector('.bell-glyph').getAnimations())a.cancel();
      }
      return result;
    });
    assert.deepEqual(readBell,[false,false,false,!reduce,false]);
    const dot=page.locator('.club-bell span');
    assert.ok(await dot.isVisible());
    await page.locator('.club-bell').click();
    assert.equal(await dot.isVisible(),false);
    assert.equal(await page.locator('.club-alert-item:not(.is-read)').count(),1);
    await page.keyboard.press('Escape');
    await page.locator('.nw-credit').first().waitFor();
    assert.equal(await page.locator('.nw-credit').count(),2);
    assert.equal(await page.locator('.nw-credit').first().evaluate(n=>getComputedStyle(n,'::before').animationName),reduce?'none':'nw-award');
    await page.evaluate(()=>{leave();window.leave=enter();});
    await page.locator('.nw-profile').waitFor();
    assert.equal(await page.locator('.nw-credit').count(),0);
    const cover=page.locator('.ed-feature .ed-cover');
    await cover.hover();
    await page.waitForFunction(reduce=>getComputedStyle(document.querySelector('.ed-cover'),'::before').content!=='none'?!reduce:reduce,reduce);
    const cues=await page.evaluate(()=>{
      const card=document.querySelector('.club-comment');
      const redraw=liked=>{
        const button=document.createElement('button');
        button.className=liked?'liked':'';
        card.replaceChildren(button);
        BGCDiscussion.splitLike(button,{likeCount:liked?1:0});
        return button;
      };
      const marked=()=>!!card.querySelector('.club-stamp');
      const result=[];
      redraw(true);result.push(marked());
      redraw(false).click();
      redraw(true);result.push(marked());
      result.push(card.querySelector('.club-like-count').getAnimations().some(a=>a.id==='like-count'));
      BGCDiscussion.spotlight(card);result.push(card.querySelectorAll('.club-fireflies i').length);
      card.replaceChildren();window.staff=false;
      BGCDiscussion.spotlight(card);result.push(card.querySelectorAll('.club-fireflies i').length);
      window.staff=true;
      return result;
    });
    assert.deepEqual(cues,[false,!reduce,!reduce,reduce?0:6,0]);
    const changes=await page.evaluate(()=>{
      const deltas=()=>[...document.querySelectorAll('[data-roster] .rank-change')].map(x=>x.textContent);
      update(0);const first=deltas();
      update(4);const changed=deltas();
      return [first,changed];
    });
    assert.deepEqual(changes,[[],reduce?[]:['+4','-4']]);
    await page.waitForFunction(()=>!document.querySelector('.rank-rolling,.rank-change'));
    assert.deepEqual(await page.locator('[data-roster] td:nth-child(3)').allTextContents(),['4','-4']);
    await page.locator('[data-search]').fill('甲');
    assert.equal(await page.locator('[data-roster] .rank-change').count(),0);
    await page.evaluate(()=>update(7,'other'));
    assert.equal(await page.locator('.rank-change').count(),0);
    await page.close();
    assert.deepEqual(errors,[]);
    console.log(safari?'WebKit':'Chromium',reduce?'reduced':'animated','passed bell, reactions, comment focus, cover, credits, scores');
  }
}finally{await browser.close();}
