// Local HTML, fake accounts, memory-only saves. Never load the real Firebase or mail SDK.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
const {chromium,webkit}=createRequire(import.meta.url)('playwright');
const wk=process.argv.includes('--webkit'),engine=wk?webkit:chromium;
const host='http://127.0.0.1:4246',read=path=>readFile(new URL('../../'+path,import.meta.url),'utf8');
const browser=await engine.launch(wk?{}:{channel:'chrome'});
const admin=(await read('assets/js/guide-editor.js')).match(/const ADMIN_EMAIL = "(.*?)"/)[1];
const editors={};
for(const kind of ['new','edit']){
  editors[kind]=(await read('guides/'+kind+'/index.html')).split('---').slice(2).join('---')
    .replace(/<script src="https:.*?<\/script>/g,'');
}
const points=(await read('_includes/points-panel.html')).split('{%')[0];
const tools='<link rel="stylesheet" href="/activities/survey.css"><section id="activity-surveys"></section>'+
  '<textarea id="comment"></textarea>'+points;
const pageHead='<!doctype html><html lang="zh-Hant"><meta charset="utf-8"><meta name="viewport" content="width=device-width">'+
 '<link rel="stylesheet" href="/site-notices/site.css"><style>body{margin:0;padding:14px;font:16px/1.6 system-ui;color:#142e32;background:#fffdf6}'+
 'body.dark-mode{background:#262e30;color:#eae9df}main{max-width:800px;margin:auto}#comment{box-sizing:border-box;width:100%;padding:9px 12px;border:1px solid;border-radius:10px;'+
 'font:inherit;height:115px;background:transparent;color:inherit}.club-mention-options{display:flex}.guide-editor{margin:auto}</style>';
async function check(width,dark,reduce){
 const errors=[],mobile=width<600;
 const p=await browser.newPage({viewport:{width,height:mobile?844:962},colorScheme:dark?'dark':'light',hasTouch:mobile,
  reducedMotion:reduce?'reduce':'no-preference'});
 p.setDefaultTimeout(5400);
 p.on('pageerror',e=>{errors.push(e.message);console.error(e.message);});
 const l=s=>p.locator(s),hit=el=>mobile?el.tap():el.click();
 const played=name=>p.evaluate(key=>window.effects.includes('night-'+key),name);
 const shot=async(name,selector='main')=>{
  if(!process.env.SURVEY_SHOTS||reduce)return;
  const r=await l(selector).boundingBox();
  if(!r)return;
  const y=Math.max(0,r.y-40);
  if(y>=p.viewportSize().height)return;
  await p.screenshot({path:process.env.SURVEY_SHOTS+'/moments-'+(wk?'wk':'ch')+width+'-'+name+'.png',
    clip:{x:0,y,width,height:Math.min(p.viewportSize().height-y,r.height+90)}});
 };
 await p.route('**/*',async r=>{
  const u=new URL(r.request().url());
  if(u.origin!==host)return r.abort();
  const path=u.pathname;
  if(path.endsWith('/')){
   const body=path==='/tools/'?tools:(editors[path.split('/')[2]]||'');
   return r.fulfill({contentType:'text/html;charset=utf-8',body:pageHead+'<body class="'+(dark?'dark':'light')+
    '-mode"><script src="/site-notices/discussion.js"></script><main>'+body+'</main></body></html>'});
  }
  if(/\.(m?js|css)$/.test(path))return r.fulfill({contentType:path.endsWith('css')?'text/css':'text/javascript',body:await read(path.slice(1))});
  return r.abort();
 });
 await p.addInitScript(({admin})=>{
  const user={uid:'tester',email:location.search.includes('admin')?admin:'demo@example.invalid'};
  window.effects=[];window.writes=[];window.files=[];window.trySave=0;
  const animate=Element.prototype.animate;
  Element.prototype.animate=function(frames,options){effects.push(options?.id);return animate.call(this,frames,options);};
  window.BGCEnrollment={staff:()=>true,watch:fn=>fn(user)};
  window.BGCMemberLabPolicy={ADMIN_UID:'admin'};
  const guide={authorUid:user.uid,category:'活動心得',title:'週末遊記',gameName:'尋寶',status:'published',contentMarkdown:'原始文章',summary:'心得整理'};
  const data={displayName:'小楓'};
  const db=window.db={collection(type){
    return {
     doc:id=>({id:id||'example',type,get:async()=>({exists:true,data:()=>type==='guides'?guide:data})}),
     orderBy:()=>({startAt(){return this;},endAt(){return this;},limit(){return this;},get:async()=>({
       docs:type==='users'?[{id:'friend',data:()=>data}]:[]
     })})
    };
   },batch(){
    const items=[];
    return {set(ref,d){items.push([ref.type,d]);},update(ref,d){items.push([ref.type,d]);},delete(){},
     async commit(){trySave++;if(window.fail)throw Error('隔離測試失敗');writes.push(items);}};
   }};
  const firestore=()=>db;
  firestore.FieldValue={serverTimestamp:()=>1};
  window.firebase={apps:[1],auth:()=>({currentUser:user}),firestore};
  window.showSaveFilePicker=async()=>({createWritable:async()=>({write:async f=>files.push(await f.text()),close:async()=>{}})});
 },{admin});
 async function start(path){
  await p.goto(host+path);
  const mounted=p.waitForResponse(r=>r.url().includes('/assets/js/night-actions.mjs'));
  await p.evaluate(async()=>{
    const {decorate}=await import('/assets/js/night-decor.mjs?v=f1');
    window.stopStaff=decorate();
  });
  await mounted;
  await p.evaluate(async()=>{await import('/assets/js/night-actions.mjs?v=f1');});
 }
 await start('/tools/');
 await p.evaluate(async()=>{
  BGCDiscussion.picker(document.querySelector('#comment'),db,firebase.auth().currentUser);
  const {mountForm}=await import('/activities/form.mjs?v=post2');
  const form={title:'春季活動',status:'open',blocks:[
   {label:'活動偏好',kind:'single',options:['城市尋寶','桌遊大賽','迎新茶會']},
   {label:'桌遊類型',kind:'multi',options:['策略','派對']}]};
  mountForm(document.querySelector('#activity-surveys'),form,{going:true,answers:{q0:'城市尋寶'}});
  const {historyPanel}=await import('/points/history.mjs?v=f1');
  document.querySelector('#club-points').hidden=false;
  const root=document.querySelector('[data-section=history]');root.hidden=false;
  const entry={uid:'測試',delta:4,at:1770000000000,actor:'桌長',reason:'=測試',before:0,balance:4,source:'meeting',revision:1};
  const ledger={collection:()=>({orderBy:()=>({limit:()=>({get:async()=>{
   if(window.noLedger)throw Error('離線');
   return {size:1,docs:[{data:()=>entry}]};
  }})})})};
  await historyPanel({db:ledger,root,active:()=>true,name:s=>s})();
 });
 assert.equal(await played('answer-hop'),false);
 await hit(l('[name=q0]').nth(1));
 assert.equal(await played('answer-hop'),!reduce);
 await p.waitForTimeout(165);
 await shot('hop','[data-item="0"]');
 await l('[name=q0]').nth(1).press('ArrowRight');
 assert.ok(await l('[name=q0]').last().isChecked());
 if(!reduce)assert.equal(await l('.night-meeple').count(),1);
 await hit(l('[data-clear]').first());assert.equal(await l('.night-meeple').count(),0);
 const hops=await p.evaluate(()=>effects.length);
 await hit(l('[name=q1]').first());assert.equal(await p.evaluate(()=>effects.length),hops);
 await hit(l('[name=going][value=no]'));assert.ok(await l('[name=going][value=no]').isChecked());
 const comment=l('#comment');
 await comment.evaluate(el=>el.scrollIntoView({block:'center'}));
 await comment.fill('第一句\n第二行\n第三行\n第四行\n週末一起玩桌遊 @小');
 await comment.press('End');
 await l('.club-mention-options button').first().waitFor();
 await comment.press('Enter');
 assert.match(await comment.inputValue(),/@【小楓】 $/);
 assert.equal(await played('circle-name'),!reduce);
 if(!reduce){
  await p.waitForTimeout(300);
  const bounds=await comment.boundingBox(),ink=await l('.night-ink').first().boundingBox();
  assert.ok(ink&&ink.y>=bounds.y-5&&ink.y+ink.height<=bounds.y+bounds.height+6);
  await shot('name','#comment');
 }
 await comment.press('End');
 await p.keyboard.insertText('先玩這一桌');
 assert.equal(await l('.night-ink').count(),0);
 const csv=l('[data-action=csv]'),download=l('[data-list=history-state] button');
 await p.evaluate(()=>window.noLedger=true);await hit(csv);
 await l('[data-list=history-state]').getByText(/未能取得/).waitFor();
 assert.equal(await played('fold-ledger'),false);
 await p.evaluate(()=>window.noLedger=false);await hit(csv);await download.waitFor();
 assert.equal(await played('fold-ledger'),!reduce);
 await shot('ledger','[data-list=history-state]');
 await hit(download);
 await p.waitForFunction(()=>files.length===1);
 assert.ok(await p.evaluate(()=>files[0].includes("'=測試")));
 await p.evaluate(()=>stopStaff());assert.equal(await l('.night-action').count(),0);
 await hit(l('[name=q0]').first());assert.equal(await l('.night-meeple').count(),0);
 console.log(engine.name(),width,'choice, keyboard, clear, textarea mention, CSV failure & save OK');
 for(const kind of ['new','edit',...(!reduce&&!mobile?['admin']:[])]){
  const edit=kind==='edit',direct=kind==='admin';
  await start('/guides/'+(edit?'edit/?id=test':'new/'+(direct?'?admin':'')));
  const button=l(edit?'#guideSaveBtn':'#guidePublishBtn');
  if(!edit){
   await hit(l('#postRulesConfirmBtn'));
   await l('#guideCategory').selectOption('活動心得');
   await l('#guideTitle').fill('探險日記');await l('#guideGameName').fill('尋寶');
   await l('#guideSummary').fill('本月社團活動');
   const editor=l('.press-edit');
   await editor.click();await p.keyboard.insertText('歡迎 @小');
   await l('.club-mention-options button').first().waitFor();
   await editor.press('Enter');
   assert.equal(await played('circle-name'),!reduce);
   if(!reduce){
    await p.waitForTimeout(310);
    await shot('rich','.press-edit');
   }
   assert.match(await editor.textContent(),/@【小楓】/);
   assert.equal(await editor.locator('.night-action').count(),0);
  }else await l('#guideTitle').fill('補上城市尋寶心得');
  await p.evaluate(()=>window.fail=true);
  await hit(button);
  await p.waitForFunction(()=>trySave===1);
  assert.equal(await played('post-letter'),false);
  await p.evaluate(()=>window.fail=false);
  await hit(button);await p.waitForFunction(()=>writes.length===1);
  assert.equal(await p.evaluate(()=>writes[0].find(a=>a[0]==='guides')[1].status),direct?'published':'pending');
  assert.equal(await played('post-letter'),!direct&&!reduce);
  if(!direct&&!reduce){
    await p.waitForTimeout(357);
    await shot('send-'+kind,edit?'#guideSaveBtn':'#guidePublishBtn');
  }
  assert.equal(await p.evaluate(()=>writes.length),1);
 }
 assert.deepEqual(errors,[]);
 console.log(engine.name(),width,'post, resubmit, rich mention, failure, no duplicate write, reduced='+reduce+' OK');
 await p.close();
}
try{
 await check(390,true,false);
 await check(1280,false,false);
 await check(320,false,true);
}finally{await browser.close();}
