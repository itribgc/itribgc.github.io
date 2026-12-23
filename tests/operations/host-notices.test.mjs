import test from 'node:test';
import assert from 'node:assert/strict';
import {removeTable} from '../../meetings/model.mjs';
import {hostId,prepareHosts,notifyHosts,rememberHosts} from '../../meetings/rewards.mjs';

function meeting(){
 const tables=['a','b','c'].map((host,i)=>({id:'t'+i,host,locked:[],holds:{},capacity:5,games:['風聲','太陽神']}));
 return {id:'demo',rev:1,when:Date.parse('2026-12-22T19:00:00+08:00'),status:'草稿',tables,
  roster:{a:'甲',b:'乙',c:'丙',d:'丁'},places:Object.fromEntries(tables.map(t=>[t.host,{table:t.id,seat:'1'}]))};
}
function fixture(jobs=[]){
 const reads=[],messages=new Map();
 const db={
  collection:path=>({
   doc:id=>({path:path+'/'+id,collection:key=>db.collection(path+'/'+id+'/'+key)}),
   where(...query){
    assert.equal(path,'clubMeetingJobs');
    assert.deepEqual(query,['sid','==','demo']);
    reads.push(query);
    return {get:async opts=>{
     assert.equal(opts.source,'server');
     return {docs:jobs.map(job=>({data:()=>job}))};
    }};
   }
  }),
  runTransaction:fn=>fn({
   get:async ref=>({exists:messages.has(ref.path),data:()=>messages.get(ref.path)}),
   set:(ref,value)=>messages.set(ref.path,value)
  })
 };
 const save=async (m,expected,cancel=[])=>{
  m.rev++;
  const enqueue=await db.runTransaction(tx=>prepareHosts(db,m,'staff',tx));
  const writes=[];
  enqueue?.({set:(ref,doc)=>writes.push([ref.path,doc])});
  assert.equal(writes.length,expected.length+cancel.length?1:0);
  if(!expected.length&&!cancel.length)return [];
  const [path,job]=writes[0];
  assert.equal(path,'clubMeetingJobs/hosts-demo-'+m.rev);
  const ids=await Promise.all(expected.map(uid=>hostId(m,m.tables.find(t=>t.host===uid))));
  assert.deepEqual(Object.keys(job.removed||{}),cancel);
  for(const uid of cancel)ids.push(m.hostMail[uid].mid);
  assert.deepEqual(job.ids,ids);
  return ids;
 };
 return {db,reads,save,messages};
}
test.before(()=>{globalThis.firebase={firestore:{FieldValue:{serverTimestamp:()=>1}}};});
test.after(()=>{delete globalThis.firebase;});

test('a saved plan notifies only changed hosts, including returning to an earlier size',async()=>{
 const {save,db,reads,messages}=fixture(),m=meeting();
 const initial=await save(m,['a','b','c']);
 assert.deepEqual(await notifyHosts(db,m,'staff'),{sent:3,released:0,pending:0,unchanged:0});
 const originals=new Map(messages);
 m.rev+=2; // edits to individual tables do not advance the notification snapshot
 m.tables[1].capacity=6;
 const [changed]=await save(m,['b']);
 assert.deepEqual(await notifyHosts(db,m,'staff'),{sent:1,released:0,pending:0,unchanged:2});
 assert.match(messages.get('pilotOfficialChats/b/messages/'+changed).text,/預計人數 6 人/);
 await notifyHosts(db,m,'staff');
 for(const host of ['a','c']){
  const path='pilotOfficialChats/'+host;
  assert.equal(messages.get(path),originals.get(path));
 }
 assert.equal([...messages.keys()].filter(p=>p.includes('/messages/')).length,4);
 await save(m,[]);
 assert.deepEqual(await notifyHosts(db,m,'staff'),{sent:0,released:0,pending:0,unchanged:3});
 m.tables[1].capacity=5;
 const [again]=await save(m,['b']);
 assert.notEqual(again,initial[1]);
 assert.notEqual(again,changed);
 m.tables[2].games=['伊斯坦堡'];
 await save(m,['c']);
 assert.equal(reads.length,1);
});

test('unrelated edits, table order, list order and time on the same Taiwan day are ignored',async()=>{
 const {save}=fixture(),m=meeting();
 const original=await save(m,['a','b','c']);
 m.tables.reverse();
 m.tables[0].games=[{name:'太陽神',minutes:90},{name:'風聲'}];
 m.when=Date.parse('2026-12-22T23:59:59+08:00');
 m.places.d={table:'t1',seat:'2'};
 m.name='冬季例會';
 await save(m,[]);
 assert.equal(await hostId(m,m.tables[0]),original[2]);
 m.when+=1000;
 await save(m,['c','b','a']);
});

test('never-delivered assignments need no cancellation',async()=>{
 const {save}=fixture(),m=meeting();
 await save(m,['a','b','c']);
 m.tables[0].host='d';
 m.places.d=m.places.a;delete m.places.a;
 await save(m,['d']);
 m.tables[0].closed=true;
 await save(m,[]);
 m.tables[0].closed=false;
 await save(m,['d']);
 m.tables=[];
 await save(m,[]);
 assert.deepEqual(m.hostNoticeRevs,{});
});

test('a legacy meeting uses the most recent full job, including already completed jobs',async()=>{
 const m=meeting(),ids=()=>Promise.all(m.tables.map(table=>hostId(m,table)));
 const first=await ids();
 m.tables[1].capacity=6;
 const last=await ids();
 m.rev=9;
 m.tables[1].capacity=5;
 const {save,reads}=fixture([
  {kind:'hosts',rev:7,ids:last,state:'done'},{kind:'seat',rev:8},
  {kind:'hosts',rev:2,ids:first},{kind:'hosts',rev:11,ids:first}
 ]);
 const [changed]=await save(m,['b']);
 assert.notEqual(changed,first[1]);
 assert.equal(await hostId(m,m.tables[0]),first[0]);
 await save(m,[]);
 assert.equal(reads.length,1);
});

test('a failed legacy lookup stops the save instead of notifying everyone',async()=>{
 const m=meeting();
 await assert.rejects(prepareHosts({collection(){throw Error('offline');}},m,'staff'),/offline/);
 assert.equal(m.hostNoticeRevs,undefined);
});

test('replacing a notified host sends one cancellation and one new assignment',async()=>{
 const {db,messages,save}=fixture(),m=meeting();
 const first=await save(m,['a','b','c']);
 await notifyHosts(db,m,'staff');
 m.tables[0].host='d';m.places.d=m.places.a;delete m.places.a;
 const [invitation,withdrawal]=await save(m,['d'],['a']);
 assert.deepEqual(await notifyHosts(db,m,'staff'),{sent:1,released:1,pending:0,unchanged:2});
 assert.notEqual(first[0],withdrawal);
 const notice=messages.get('pilotOfficialChats/a/messages/'+withdrawal);
 assert.equal(notice.table,-1);
 assert.equal(notice.text,'原訂 12/22 的例會開桌安排已調整，這次例會你不用開桌了，謝謝你的支援！');
 assert.match(messages.get('pilotOfficialChats/d/messages/'+invitation).text,/丁 開桌，風聲、太陽神，預計人數 5 人/);
 await notifyHosts(db,m,'staff');
 await save(m,[]);
 await notifyHosts(db,m,'staff');
 assert.equal([...messages.keys()].filter(k=>k.includes('/messages/')).length,5);
});

test('removing the final table, reassigning and removing again are independent actions',async()=>{
 const {db,save}=fixture(),m=meeting();
 m.tables=m.tables.slice(0,1);
 const copy=structuredClone(m.tables[0]);
 await save(m,['a']);await notifyHosts(db,m,'staff');
 removeTable(m,copy.id);
 assert.equal(m.places.a,undefined);
 const [first]=await save(m,[],['a']);
 assert.deepEqual(await notifyHosts(db,m,'staff'),{sent:0,released:1,pending:0,unchanged:0});
 await save(m,[]);
 m.tables.push(copy);m.places.a={table:copy.id,seat:'1'};
 await save(m,['a']);await notifyHosts(db,m,'staff');
 removeTable(m,copy.id);
 const [second]=await save(m,[],['a']);
 assert.notEqual(first,second);
});

test('moving to another table and temporary closure do not release a host',async()=>{
 const {db,save}=fixture(),m=meeting();
 await save(m,['a','b','c']);await notifyHosts(db,m,'staff');
 m.tables[0].id='new';m.places.a.table='new';m.tables[0].games=['伊斯坦堡'];
 await save(m,['a']);await notifyHosts(db,m,'staff');
 m.tables[0].closed=true;
 await save(m,[]);
 removeTable(m,'new');
 await save(m,[],['a']);
});

test('a previously delivered invitation survives an undelivered update',async()=>{
 const {db,save}=fixture(),m=meeting();
 await save(m,['a','b','c']);await notifyHosts(db,m,'staff');
 m.tables[0].capacity=6;
 await save(m,['a']);
 removeTable(m,'t0');
 await save(m,[],['a']);
});

test('old boards remember the recipient before the first planning edit',async()=>{
 const {db,save}=fixture(),m=meeting();
 await save(m,['a','b','c']);await notifyHosts(db,m,'staff');
 delete m.hostMail;
 await rememberHosts(m);
 removeTable(m,'t1');
 await save(m,[],['b']);
});

test('a table cannot be removed over participants, guests, locks or held seats',()=>{
 for(const [uid,kind] of [['d','player'],['~guest~d','guest'],['d','held'],['d','locked']]){
  const m=meeting(),t=m.tables[0];
  if(kind==='held')t.holds[2]=uid;
  else if(kind==='locked')t.locked=['2'];
  else m.places[uid]={table:t.id,seat:'2'};
  const previous=structuredClone(m);
  assert.throws(()=>removeTable(m,t.id),/請先處理/);
  assert.deepEqual(m,previous);
 }
});
