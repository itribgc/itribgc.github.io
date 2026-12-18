// Read the four published originals, then exercise the one-time migration
// against a disposable local Firestore. Never pass a credential to Pages.
import {strict as assert} from 'node:assert';
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {port,project,call,str} from '../chat/emulator.mjs';

assert.equal(project,'demo-club-chat');
assert.equal(port,8277);
const origin='https://itribgc.github.io',index='/site-notices/posts.json';
const sources=new Map();
async function read(path){
  assert.ok(path===index||/^\/example\/2026-[\w-]+\/$/.test(path));
  const page=await fetch(origin+path);
  assert.ok(page.ok);sources.set(origin+path,await page.text());
}
await read(index);
const list=JSON.parse(sources.get(origin+index)).filter(row=>/^\/example\/2026-(06-08|05-16|04-08|04-01)-/.test(row.path));
assert.equal(list.length,4);
await Promise.all(list.map(row=>read(row.path)));
const writes=[];
const ctx=vm.createContext({console,ScriptApp:{getOAuthToken:()=> 'owner'},UrlFetchApp:{fetch:(url,opts)=>{
  if(url.startsWith(origin+'/')){
    assert.equal(opts.headers,undefined);assert.ok(sources.has(url));
    return {getResponseCode:()=>200,getContentText:()=>sources.get(url)};
  }
  assert.ok(url.startsWith('https://firestore.googleapis.com/v1/projects/demo-club-chat/'));
  if(opts.payload)writes.push(JSON.parse(opts.payload).writes.length);
  const out=execFileSync('curl',['-sS','-X',(opts.method||'GET').toUpperCase(),'-H','Authorization: Bearer owner','-H','Content-Type: application/json',
    ...(opts.payload?['--data-binary','@-']:[]),'-w','\n%{http_code}',url.replace('https://firestore.googleapis.com','http://127.0.0.1:'+port)],
    {input:opts.payload||'',encoding:'utf8'});
  const split=out.lastIndexOf('\n');return {getResponseCode:()=>Number(out.slice(split+1)),getContentText:()=>out.slice(0,split)};
}}});
for(const f of ['Code.gs','HomeArchive.gs'])vm.runInContext(readFileSync(new URL('../../server/notifications/'+f,import.meta.url),'utf8')
  .replaceAll('itribgc-0','demo-club-chat'),ctx);
const apply=()=>vm.runInContext('importOriginalHomePosts()',ctx);
const get=async path=>(await (await call('owner',path)).json()).fields;
const config='/clubNewsSettings/home';
const first=await get(config);
const schedule=items=>({arrayValue:{values:items.map(str)}});
const keys=list.map(x=>'news:club'+x.path.slice(9,19).replaceAll('-','')+'original');
if(!first){
  const path=origin+list.at(-1).path,old=sources.get(path);
  sources.set(path,'<article>missing</article>');
  assert.throws(apply,/版型/);
  assert.equal(await get('/clubNews/'+keys[0].slice(5)),undefined);
  sources.set(path,old);
}
apply();
if(!first)assert.deepEqual((await get(config)).items,schedule(keys));
for(const [i,key] of keys.entries()){
  const id=key.slice(5),card=await get('/clubNews/'+id),body=await get('/clubNewsBodies/'+id);
  assert.equal(id.length,20);
  assert.deepEqual(card.rev,body.rev);
  if(card.rev.integerValue==='1'){
    assert.equal(card.title.stringValue,list[i].title);
    assert.ok(card.summary.stringValue);
    const photos=[...body.html.stringValue.matchAll(/src="(\/assets\/img\/news-archive\/[\w-]+\.webp)"/g)].map(x=>x[1]);
    assert.ok(photos.length>=5&&photos.length<=30);
    for(const file of [card.cover.stringValue,...photos]){
      const data=readFileSync(new URL('../../'+file.slice(1),import.meta.url));
      assert.equal(data.toString('ascii',8,12),'WEBP');
      assert.ok(data.length<=180000);
    }
    assert.ok(body.html.stringValue.length>400);
  }
}
const before=await get(config),count=writes.length;
apply();
assert.equal(writes.length,count);
assert.deepEqual(await get(config),before);
console.log('通過 4 篇現有文章、封面與日期、輪播排序及重試不重複寫入。');
