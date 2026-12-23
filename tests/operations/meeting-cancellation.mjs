// Exercise the real cancellation transactions and trusted scheduler against the
// isolated demo emulator. No Firebase credentials, external chat or pushes.
import assert from 'node:assert/strict';
import {id,member,seatTesters,patch,writer,update,del,write,grant,deny,read,raw,board,query,
  runtime as gas,checks,call,ADMIN_UID} from './local.mjs';
import {cancelMeeting,removeRegistration} from '../../meetings/cancellation.mjs';
import {prepareHosts} from '../../meetings/rewards.mjs';

const [alice,bob,carol]=Object.keys(seatTesters),staff='op'+id(),reader='r'+id();
await Promise.all([member(staff,true),member(ADMIN_UID),member(alice),member(bob),member(carol),member(reader)]);
const now=Symbol('server time');
globalThis.firebase={firestore:{FieldValue:{serverTimestamp:()=>now}}};
const chat=u=>'pilotOfficialChats/'+u;
const job=m=>'clubMeetingJobs/cancel-'+m.id;
const root=m=>'meetingAdminPilot/'+m.id;
const form=m=>'clubMeetingRounds/'+m.registrationId;
const cleanup=m=>'clubMeetingJobs/remove-'+m.registrationId;
const close=m=>'clubMeetingJobs/close-'+m.id;
const head='clubMeetingState/current',pointer='clubMeetingState/seating';
const fieldRef=path=>({path,id:path.split('/').pop(),collection:name=>db.collection(path+'/'+name)});
const db={collection:p=>({doc:key=>fieldRef(p+'/'+key)})};
function put(fn,ref,data){
  const clocks=Object.keys(data).filter(key=>data[key]===now);
  return fn(ref.path,Object.fromEntries(Object.entries(data).filter(([key])=>!clocks.includes(key))),clocks);
}
async function capture(run){
  const batch=[];
  const tx={
    get:async ref=>{
      assert.equal(batch.length,0,'all reads precede writes');
      const d=await read(ref.path);
      if(d?.deadline){const value=d.deadline;d.deadline={isEqual:other=>value===other};}
      return {data:()=>d};
    },
    delete:ref=>batch.push(del(ref.path)),
    update:(ref,data)=>batch.push(put(update,ref,data)),
    set:(ref,data)=>batch.push(put(writer,ref,data))
  };
  await run(tx);
  return batch;
}
db.runTransaction=capture;
async function plan(m,who=staff){
  m.rev++;
  const batch=await capture(async tx=>{
    const order=await prepareHosts(db,m,who,tx);
    tx.set(fieldRef(root(m)),m);order?.(tx);
  });
  await grant(write(who,...batch),'save hosts');
  return raw('clubMeetingJobs/hosts-'+m.id+'-'+m.rev);
}
async function fixture(linked=true,send=true){
  const sid=id(),m=board(linked?'round-'+sid:sid,alice,bob,carol);
  m.hostNoticeRevs={};
  m.tables.push({...m.tables[0],id:'B',name:'第 2 桌',order:2,host:bob});
  m.places[bob]={table:'B',seat:'1'};
  if(linked){
    m.registrationId=sid;
    await patch(form(m),{seatingId:m.id,state:'closed',deadline:'sample',title:m.name,gamePoolReady:true});
    for(const u of [alice,bob,carol])await patch(form(m)+'/participants/'+u,{choice:'不開桌'});
    await patch(head,{sid});
  }
  await patch(pointer,{sid:m.id});
  await patch(root(m),m);
  const queued=await plan(m);
  if(send)gas.roundJob_(queued);
  return {m,queued};
}
async function messages(m,u){
  const docs=gas.roundDocs_('messages',{field:{fieldPath:'board'},op:'EQUAL',value:gas.textField_(m.id)},chat(u));
  return docs.map(d=>({...gas.opData_(d),id:d.name.split('/').pop()}));
}
const cancels=async(m,u)=>(await messages(m,u)).filter(v=>v.table===-1);
const remove=async(m,who=staff)=>removeRegistration(db,fieldRef(form(m)),await read(form(m)),{uid:who});
const cancel=async(m,who=staff)=>cancelMeeting(db,m,who);
const apply=async (m,kind='cancel',who=staff)=>{
  const batch=kind==='delete'?await remove(m,who):await cancel(m,who);
  await grant(write(who,...batch),kind+' '+(m.registrationId?'linked':'manual'));
  return raw(job(m));
};
async function checkStopped(m){
  const a=await read(root(m));
  assert.equal(a.status,'已取消');assert.equal(a.pilotSeats,false);assert.deepEqual(Array.from(a.seatReaders),[]);
  assert.equal(await read(close(m)),null);
  if(m.registrationId){
    assert.equal((await read(form(m))).state,'cancelled');
    assert.equal(await read(head),null);
    await deny(query(alice,'/'+form(m)),'no member reads of a cancelled form');
    await grant(query(staff,'/'+form(m)+'/participants/'+carol),'staff retains results while locked');
  }
  await deny(query(alice,'/'+root(m)),'seat access stopped');
  await deny(write(staff,writer(root(m),m)),'cannot reopen a cancelled meeting');
  await deny(write(staff,update(root(m),{status:'已結束',rev:a.rev+1}),
    writer(close(m),{sid:m.id,kind:'closePoints',host:4,attendee:1,by:staff},['due'])),'cannot settle after cancelling');
}

const {m}=await fixture();
const action=await cancel(m);
assert.equal(action.length,4);
await deny(write(reader,...await cancel(m,reader)),'member cannot cancel');
await deny(write(alice,...await cancel(m,alice)),'test member cannot cancel');
await deny(write(staff,...action.slice(0,-1)),'no board cancellation without job');
await deny(write(staff,action.at(-1)),'no standalone cancellation job');
await deny(write(staff,...action,writer(close(m),{sid:m.id,kind:'closePoints',host:4,attendee:1,by:staff},['due'])),
  'cannot schedule settlement and cancellation together');
await deny(write(staff,...action.filter(w=>!w.update?.name.endsWith('/'+form(m)))),'linked form required');
const forged=structuredClone(action);
forged.at(-1).update.fields.uids=gas.opField_([carol]);
await deny(write(staff,...forged),'cannot supply recipients');
const unlocked=structuredClone(action);
unlocked.at(-2).update.fields.pilotSeats=gas.opField_(true);
await deny(write(staff,...unlocked),'must disable seating');
await assert.rejects(cancel({...m,rev:m.rev-1}),/變動/);
const order=await apply(m);
await checkStopped(m);
await deny(write(staff,...action),'replay denied');
await patch(pointer,{sid:'otherBoard'});
gas.roundJob_(order);
assert.equal((await read(job(m))).released,2);
assert.equal((await read(pointer)).sid,'otherBoard');
assert.equal((await read(form(m))).deletedAt,undefined);
for(const u of [alice,bob]){
  const list=await cancels(m,u);assert.equal(list.length,1);
  const msg=list[0];assert.equal(msg.senderMode,'official');assert.equal(msg.read,false);
  assert.equal(msg.text,'原訂 12/22 的例會已取消，這次你不用開桌了，謝謝你的支援！');
  assert.equal((await read(chat(u))).lastId,msg.id);
  assert.equal((await read(chat(u)+'/replyAudit/'+msg.id)).senderUid,staff);
  await grant(query(u,'/'+chat(u)+'/messages/'+msg.id),'message visible to recipient');
  await deny(query(carol,'/'+chat(u)+'/messages/'+msg.id),'private to recipient');
}
assert.equal((await messages(m,carol)).length,0);
await grant(write(staff,...await remove(m)),'may delete retained form');
gas.roundJob_(await raw(cleanup(m)));
assert.equal(await read(form(m)),null);
assert.equal(await read(root(m)),null);
assert.equal((await cancels(m,alice)).length,1);
console.log('Whole meeting cancellation and subsequent form deletion passed.',checks);

const {m:drop}=await fixture();
const rm=await remove(drop);
await deny(write(reader,...await remove(drop,reader)),'member cannot remove a live registration');
await deny(write(staff,...rm.slice(0,-1)),'removal must schedule cleanup');
await grant(write(staff,...rm),'direct form deletion while a meeting is live');
await checkStopped(drop);
assert((await read(form(drop))).deletedAt);
const pending=await raw(cleanup(drop));
gas.roundJob_(pending);
assert((await read(root(drop))).hostMail);
assert(await read(form(drop)+'/participants/'+alice));
assert((await read(cleanup(drop))).due);
const cancelJob=await raw(job(drop));
const commit=gas.commit_;
let deliveries=0;
gas.commit_=writes=>{
  if(writes.some(w=>w.update?.name.includes('/messages/'))&&++deliveries===2){
    throw Error('simulated interruption');
  }
  return commit(writes);
};
try{assert.throws(()=>gas.roundJob_(cancelJob),/simulated interruption/);}finally{gas.commit_=commit;}
assert.equal((await cancels(drop,alice)).length+(await cancels(drop,bob)).length,1);
assert((await read(job(drop))).due);
gas.roundJob_(cancelJob);
assert.equal((await read(job(drop))).released,2);
assert.equal((await cancels(drop,alice)).length,1);
assert.equal((await cancels(drop,bob)).length,1);
gas.roundJob_(pending);
assert.equal(await read(form(drop)),null);assert.equal(await read(root(drop)),null);
assert.equal(await read(form(drop)+'/participants/'+alice),null);
assert.equal(await read(pointer),null);assert.equal(await read(close(drop)),null);
assert.equal((await messages(drop,carol)).length,0);
console.log('Deletion, out-of-order cleanup and partial delivery retries passed.',checks);

const {m:manual}=await fixture(false);
const original=manual.hostMail[alice].mid;
manual.tables[0].capacity=4;
const stale=await plan(manual);
assert.equal(manual.hostMail[alice].confirmed,original);
const manualCancel=await apply(manual,'cancel',ADMIN_UID);
gas.roundJob_(stale);
assert.equal((await read('clubMeetingJobs/hosts-'+manual.id+'-'+manual.rev)).state,'skipped');
await checkStopped(manual);
gas.roundJob_(manualCancel);
assert.equal((await read(job(manual))).released,2);
assert.equal((await messages(manual,alice)).length,2);
assert.equal((await cancels(manual,bob)).length,1);

const {m:unused,queued}=await fixture(true,false);
const empty=await apply(unused,'delete');
gas.roundJob_(empty);
gas.roundJob_(queued);
assert.equal((await read(job(unused))).released,0);
assert.equal((await messages(unused,alice)).length,0);
gas.roundJob_(await raw(cleanup(unused)));
assert.equal(await read(form(unused)),null);

const {m:changed}=await fixture(false);
changed.tables.pop();delete changed.places[bob];
gas.roundJob_(await plan(changed));
assert.equal((await cancels(changed,bob)).length,1);
gas.roundJob_(await apply(changed));
assert.equal((await read(job(changed))).released,1);
assert.equal((await cancels(changed,alice)).length,1);
assert.equal((await cancels(changed,bob)).length,1);
const {m:delayed}=await fixture(false);
delayed.tables.pop();delete delayed.places[bob];
const pendingRelease=await plan(delayed);
const all=await apply(delayed);
gas.roundJob_(pendingRelease);gas.roundJob_(all);
assert.equal((await read(job(delayed))).released,2);
assert.equal((await cancels(delayed,bob)).length,1);
console.log('Manual meeting, no receipt, pending and already delivered withdrawals passed.',checks);

// Legacy boards and old browser tabs that delete the board in the same transaction.
const {m:legacy}=await fixture();
delete legacy.hostMail;
await patch(root(legacy),legacy);
gas.roundJob_(await apply(legacy));
assert.equal((await read(job(legacy))).released,2);
assert.equal((await messages(legacy,carol)).length,0);
const {m:partial}=await fixture();
delete partial.hostMail[bob];
await patch(root(partial),partial);
gas.roundJob_(await apply(partial));
assert.equal((await read(job(partial))).released,2);
assert.equal((await cancels(partial,bob)).length,1);
const {m:old}=await fixture();
await grant(write(staff,update(form(old),{state:'cancelled',deletedBy:staff},['deletedAt']),
  del(root(old)),del(head),writer(cleanup(old),{kind:'remove',sid:old.registrationId,by:staff},['due'])),'cached deletion');
gas.roundJob_(await raw(cleanup(old)));
assert.equal((await read(cleanup(old))).released,2);
assert.equal((await cancels(old,alice)).length,1);
assert.equal((await messages(old,carol)).length,0);
assert.equal(await read(form(old)),null);

const {m:archived}=await fixture();
await patch(root(archived),{...archived,status:'已結束'});
await patch(form(archived),{...(await read(form(archived))),state:'archived'});
await assert.rejects(cancel(archived),/變動/);
await grant(write(staff,...await remove(archived)),'delete only archived form');
gas.roundJob_(await raw(cleanup(archived)));
assert.equal(await read(job(archived)),null);
assert.equal((await read(root(archived))).status,'已結束');
assert.equal((await cancels(archived,alice)).length,0);
assert.equal((await read(form(archived))).state,'archived');
const {m:disabled}=await fixture(false);
const stop=await cancel(disabled);
await patch('clubAccess/'+staff,{enabled:false});
await deny(write(staff,...stop),'suspended officer cannot cancel a meeting');
await call('owner','/clubAccess/'+staff,'DELETE');
await patch('clubAccess/'+bob,{enabled:false});
try{
  const task=await apply(disabled);gas.roundJob_(task);
  assert.equal((await read(job(disabled))).released,1);
  assert.equal((await read(job(disabled))).skipped,1);
  assert.equal((await cancels(disabled,bob)).length,0);
}finally{await call('owner','/clubAccess/'+bob,'DELETE');}
console.log('Legacy, access and archive checks passed. Total Firestore assertions:',checks);
