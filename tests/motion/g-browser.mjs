// Local catalogue, invented chat messages, fake closet. No Firebase or production accounts.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
const {chromium,webkit}=createRequire(import.meta.url)('playwright');
const wk=process.argv.includes('--webkit'),host='http://127.0.0.1:4277',errors=[];
const browser=await (wk?webkit:chromium).launch(wk?{}:{channel:'chrome'});
const load=path=>readFile(new URL('../../'+path,import.meta.url),'utf8');
const fixture={
 '/cabin/community.mjs':'export const activities=()=>document.createElement("section"),memberRealName=async()=>"小樹",officialPortrait=()=>[document.createTextNode("守夜人-官方")];',
 '/cabin/authors.mjs':'export const currentOfficer=async()=>true;',
 '/cabin/store.mjs':"import {gifts,starters} from './starters.mjs';const items=[...starters,...gifts,{id:'user-item',slot:'banner',active:true,name:'自建圖案'}];"+
  "export const cabinStore=()=>({load:async()=>({items,owned:new Set(items.map(i=>i.id)),look:{avatar:'starter-fox',banner:'starter-color-0',title:'starter-title-0',bio:''},balance:0,history:[],policy:{},name:'夜班狐狸'}),syncAwards:async()=>[],save:async()=>{window.saves++}});",
 '/site-notices/articles.mjs':'export const articleInfo=()=>async()=>null;'
};
const frame='<!DOCTYPE html><html lang="zh-Hant"><meta charset="utf-8"><meta name="viewport" content="width=device-width">'+
 '<style>body{margin:0;padding:12px;font:16px/1.5 system-ui;color:#203f3d;background:#fffdf7}body.dark-mode{background:#292c2d;color:#e6f4ee}main{max-width:900px;margin:auto}</style>';
const catalog=(await load('meetings/library/index.html')).split('---').slice(2).join('---');
const cabin=(await load('cabin/index.html')).split('---').slice(2).join('---');
const room='<link rel="stylesheet" href="/official-chat/chat.css"><dialog class="club-thread" open><section id="official-chat"></section></dialog>';
async function run(width,dark,reduce,staff){
 const p=await browser.newPage({viewport:{width,height:860},hasTouch:width<640,serviceWorkers:'block',colorScheme:dark?'dark':'light',reducedMotion:reduce?'reduce':'no-preference'});
 p.setDefaultTimeout(5000);
 p.on('pageerror',e=>{errors.push(String(e));console.error(e);});
 const animated=staff&&!reduce;
 async function shot(tag){
  if(!process.env.SURVEY_SHOTS||!animated)return;
  await p.screenshot({path:process.env.SURVEY_SHOTS+'/g-'+(wk?'wk':'cr')+width+'-'+tag+'.png'});
 }
 await p.addInitScript(staff=>{
  const me={uid:'test-admin'},record={
   orderBy(){return this;},where(){return this;},limit(){return this;},doc(){return this;},collection(){return this;},
   get:async()=>({size:0,docs:[],exists:false,data:()=>undefined}),onSnapshot(opts,fn){window.live=fn;return ()=>{};}
  };
  window.db=record;window.saves=0;
  window.BGCMemberLabPolicy={ADMIN_UID:'other'};
  window.BGCEnrollment={watch:f=>f(me),ready:()=>true,staff:()=>staff};
  window.firebase={auth:()=>({currentUser:me}),firestore:Object.assign(()=>record,{FieldPath:{documentId(){return 'id';}}})};
 },staff);
 await p.route('**/*',async route=>{
  const {origin,pathname}=new URL(route.request().url());
  if(origin!==host||route.request().method()!=='GET'){errors.push('unexpected request');return route.abort();}
  if(pathname.endsWith('/')){
   const html=pathname==='/catalog/'?catalog:pathname==='/cabin/'?cabin:room;
   return route.fulfill({contentType:'text/html;charset=utf-8',body:frame+'<body class="'+(dark?'dark':'light')+'-mode"><main>'+html+'</main></body></html>'});
  }
  if(/\.(m?js|css)$/.test(pathname))return route.fulfill({contentType:pathname.endsWith('.css')?'text/css':'text/javascript',body:fixture[pathname]||await load(pathname.slice(1))});
  if(pathname.endsWith('.webp'))return route.fulfill({contentType:'image/webp',body:await readFile(new URL('../../'+pathname.slice(1),import.meta.url)).catch(()=>Buffer.from(''))});
  return route.abort();
 });
 await p.goto(host+'/catalog/');
 const query=p.locator('.catalog-find input');
 await query.fill('查無此遊戲 #ZZ');
 await p.waitForSelector('.catalog-empty');
 await p.waitForTimeout(335);
 const dial=p.locator('.lost-compass');
 assert.equal(await dial.count(),Number(staff));
 if(staff){
  const pointer=await dial.evaluate(d=>{
   const hand=d.querySelector('.compass-hand'),a=d.getBoundingClientRect(),b=document.querySelector('[data-clear]').getBoundingClientRect();
   const ideal=90+Math.atan2(b.top+b.height/2-a.top-a.height/2,b.left+b.width/2-a.left-a.width/2)*180/Math.PI;
   return {angle:parseFloat(hand.style.transform.slice(7)),ideal,focus:document.activeElement.matches('input[type=search]'),
    spinning:hand.getAnimations().some(a=>a.id==='night-compass'),overflow:document.documentElement.scrollWidth>innerWidth};
  });
  assert.equal(pointer.spinning,animated);assert.ok(Math.abs(pointer.angle-pointer.ideal)<.1);assert.ok(pointer.focus&&!pointer.overflow);
  await shot('catalog');
 }
 await p.click('[data-clear]');await p.waitForSelector('[data-detail]');
 assert.equal(await query.inputValue(),'');assert.equal(await dial.count(),0);
 await p.goto(host+'/cabin/');
 await p.evaluate(async staff=>{
   const mod=await import('/cabin/app.mjs');window.stopRoom=mod.mount(document.querySelector('[data-cabin]'),{uid:'viewer'},staff?'staff':'member');
 },staff);
 await p.click('[data-slot=banner]');
 await p.click('[data-try=starter-color-3]');
 const glass=p.locator('.nw-glass');
 assert.equal(await glass.count(),Number(animated));
 if(animated){
  assert.ok(await glass.locator('polygon').count()>=36);
  await p.waitForTimeout(365);await shot('glass');
 }
 await p.click('[data-try=starter-color-6]');
 await p.click('[data-reset]');
 assert.equal(await p.locator('.nw-glass').count(),Number(animated));
 await p.waitForSelector('.nw-glass',{state:'detached'});
 assert.equal(await p.locator('.nw-cover .nw-art').count(),1);
 assert.equal(await p.locator('.nw-cover>.nw-art').evaluate(el=>el.style.backgroundColor),'rgb(50, 85, 114)');
 assert.equal(await p.evaluate(()=>saves),0);
 for(const inbox of staff?[true,false]:[false]){
  await p.goto(host+'/chat/');await p.bringToFront();
  await p.evaluate(async inbox=>{
   const {conversation}=await import('/official-chat/conversation.mjs');
   const dialog=document.querySelector('dialog');dialog.close();dialog.showModal();window.stopChat=conversation(dialog.querySelector('section'),db,{uid:'viewer'},'member',{staff:inbox});
   window.feed=(read,info={})=>{
    const doc=(id,read)=>({id,data:()=>({sentAt:{toDate:()=>new Date(2026,11,29,20,5)},senderMode:inbox?'official':'member',read,text:'週三見，我會帶阿瓦隆。'})});
    live({docs:[doc('item',read),doc('prior',true)],metadata:{fromCache:false,hasPendingWrites:false,...info}});
   };
   feed(true);feed(false);
  },inbox);
  const trails=p.locator('.chat-trail svg');
  assert.equal(await trails.count(),0);
  await p.evaluate(()=>feed(true,{hasPendingWrites:true}));
  assert.equal(await trails.count(),0);
  await p.evaluate(()=>feed(true,{fromCache:true}));
  assert.equal(await trails.count(),0);
  await p.evaluate(()=>feed(true));
  assert.match(await p.locator('li.mine').last().innerText(),/已讀/);
  assert.equal(await trails.count(),Number(animated));
  if(animated){
   assert.equal(await trails.locator('g g').count(),4);
   await p.waitForTimeout(380);await shot(inbox?'inbox':'personal');
   await p.evaluate(()=>feed(true));
   const delay=await trails.locator('g g').first().evaluate(el=>parseFloat(el.style.animationDelay));
   assert.ok(delay<0);
   await p.waitForTimeout(1100);await p.evaluate(()=>feed(true));
   assert.equal(await trails.count(),0);
  }
  await p.evaluate(()=>{feed(false);document.querySelector('dialog').inert=true;feed(true);});
  assert.equal(await trails.count(),0);await p.evaluate(()=>stopChat());
 }
 await p.close();
 console.log((wk?'WebKit':'Chromium')+' '+[width,dark?'dark':'light',reduce?'reduced':'motion',staff?'staff':'member'].join(' ')+' G02/04/07 OK');
}
try{
 for(const args of [[390,true,false,true],[1280,false,false,true],[320,false,true,true],[375,true,false,false]])await run(...args);
 assert.deepEqual(errors,[]);
}finally{await browser.close();}
