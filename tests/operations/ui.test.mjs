import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFile} from 'node:fs/promises';
import {prepareChanges} from '../../meetings/planning.mjs';
import {redirectForNotification,notificationTarget} from '../../pwa-test/notification-route.mjs';
import {csvText,saveCSV,taipeiTime} from '../../assets/js/club-csv.mjs';

test('planner may correct a wildly inaccurate survey estimate without removing the table size guard',()=>{
 const m={id:'board',registrationId:'registration',status:'草稿',tables:[],roster:{host:'甲'},places:{}};
 const games=['阿瓦隆'];
 const row={host:'host',order:'1',source:'survey',selected:true,planNumber:1,
  original:games,games,minimum:200,maximum:300,capacity:'5',minutes:60,minutesMax:120};
 const [{table}]=prepareChanges(m,[row],games);
 assert.equal(table.capacity,5);
 assert.equal(table.chairs,5);
 assert.equal(table.source,'survey');
 assert.equal(row.minimum,200);
 for(const capacity of ['0','2.5','41'])assert.throws(()=>prepareChanges(m,[{...row,capacity}],games),/安排人數/);
});

test('CSV retains Traditional Chinese, quotes and dates, neutralizes formula text, and keeps actual negative points',()=>{
 const csv=csvText([['本名','增減','事由'],['社員甲',-4,'「說明」"第一行"\n第二行'],['  =FORMULA',0,'＋文字']]);
 assert.ok(csv.startsWith('\uFEFF"本名","增減","事由"\r\n'));
 assert.ok(csv.includes('"社員甲","-4","「說明」""第一行""\n第二行"'));
 assert.ok(csv.includes('"\u0027  =FORMULA","0","\u0027＋文字"'));
 assert.equal(taipeiTime(Date.UTC(2026,11,31,16,5,17)),'2027/01/01 00:05:17');
});

test('a cancelled file picker does not run a bulk query or try to download again',async t=>{
 const restore=Object.getOwnPropertyDescriptor(globalThis,'window');
 t.after(()=>{if(restore)Object.defineProperty(globalThis,'window',restore);else delete globalThis.window;});
 globalThis.window={showSaveFilePicker:async({suggestedName})=>{
  assert.equal(suggestedName,'桌次_名單.csv');throw new DOMException('cancel','AbortError');
 }};
 assert.match(await saveCSV('桌次/名單',()=>assert.fail('cancelled')),/取消/);
});

const script=await readFile(new URL('../../pwa-test/sw.js',import.meta.url),'utf8');
const scope='https://club.example.invalid/pwa-test/',runId='abcdef1234567890ABCD';
function setup(){
 const handlers={},sent=[],opened=[],uid='memberA',author='writerA',device='dev';
 const user={uid,getIdToken:async()=>'demo'};
 const auth={currentUser:user,onAuthStateChanged:cb=>{queueMicrotask(()=>cb(user));return ()=>{};}};
 const fields={
  ['pilotBroadcastPhones/'+uid]:{device:{stringValue:device}},
  ['users/'+author]:{displayName:{stringValue:'測試暱稱'},displayNameConfirmed:{booleanValue:true}},
  ['clubForumPosts/'+runId]:{authorUid:{stringValue:author}},
  ['guides/'+runId]:{authorUid:{stringValue:author},status:{stringValue:'published'},
    title:{stringValue:'週五來玩'},coverImage:{stringValue:'/img/test.jpg'}}
 };
 const self={registration:{scope,showNotification:(title,data)=>sent.push({title,...data})},
  clients:{matchAll:async()=>[],openWindow:url=>opened.push(url)},
  addEventListener:(name,fn)=>handlers[name]=fn};
 const fetch=async url=>{
  const entry=fields[url.split('/documents/')[1]];
  return {ok:!!entry,json:async()=>({fields:entry})};
 };
 vm.runInNewContext(script,{self,firebase:{auth:()=>auth},fetch,URL});
 const emit=async (name,event)=>{
  const promises=[];
  handlers[name]({...event,waitUntil:p=>promises.push(p)});
  await Promise.all(promises);
 };
 const send=opts=>emit('push',{data:{json:()=>({data:{uid,runId,device,kind:'forum-post',...opts}})}});
 const click=notice=>emit('notificationclick',{notification:{...notice,close(){}}});
 return {fields,sent,opened,send,click};
}

test('app push uses authenticated author ID, title and image and goes to the same forum article after login',async()=>{
 const {sent,opened,send,click}=setup();
 await send();
 assert.equal(sent.length,1);
 assert.equal(sent[0].title,'測試暱稱 在社員論壇發表了文章');
 assert.equal(sent[0].body,'週五來玩');
 assert.equal(sent[0].image,'/img/test.jpg');
 await click(sent[0]);
 assert.deepEqual(opened,[scope+'guides/post/?from=notification&id='+runId]);
 const path='/pwa-test/guides/post/?id='+runId;
 const login=redirectForNotification('/login/',new URL(opened[0]));
 assert.equal(redirectForNotification('/',new URL(login,scope)),path);
 assert.equal(notificationTarget(path+'&redirect=untrusted'),null);
 await click({...sent[0],data:{runId:'../../outside'}});
 assert.equal(opened.length,1);
});
test('a different account, replaced phone, or unpublished post cannot show a forum alert',async()=>{
 const {fields,sent,send}=setup();
 await send({uid:'other'});
 await send({device:'previous'});
 await send({runId:'untrusted'});
 fields['guides/'+runId].status.stringValue='pending';
 await send();
 assert.equal(sent.length,0);
});
