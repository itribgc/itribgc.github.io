// Run only with the local Firestore emulator and the patched current rules.
import assert from 'node:assert/strict';
import {ADMIN_UID} from '../../admin/member-space-next/config.mjs';
import {seatTesters} from '../../meetings/config.mjs';
import {base,call,commit,id,port,seedMember,str} from '../chat/emulator.mjs';
assert.equal(port,8265);
const admin=ADMIN_UID,staff='officer'+id(),former='former'+id(),disabled='disabled'+id();
const member=Object.keys(seatTesters)[0],other='other'+id();
const sid=id(),path='/clubMeetingRounds/'+sid,head='/clubMeetingState/current';
const now=Date.now(),ts=delta=>({timestampValue:new Date(now+delta).toISOString()});
const round={title:str('週三例會'),state:str('open'),opens:ts(-3600000),deadline:ts(3600000),
  starts:{nullValue:null},at:ts(-7200000),by:str(staff),reward:{integerValue:'7'}};
const patch=(key,fields)=>call('owner',key,'PATCH',{fields});
const read=async key=>(await (await call('owner',key)).json()).fields;
const update=(uid,fields)=>commit(uid,[{update:{name:base+path,fields},updateMask:{fieldPaths:Object.keys(fields)}}]);
let checks=0;
async function expect(promise,status,label){
  const response=await promise;
  assert.equal(response.status,status,label+' (HTTP '+response.status+')');
  checks++;
}
for(const uid of [admin,staff,former,disabled,member,other])await seedMember(uid,'模擬使用者');
for(const uid of [staff,former,disabled])await expect(patch('/clubRoles/'+uid,{active:{booleanValue:uid!==former}}),200,'role');
await expect(patch('/clubAccess/'+disabled,{enabled:{booleanValue:false}}),200,'membership');
await expect(patch(head,{sid:str(sid)}),200,'current');
await expect(patch(path,round),200,'round');
const related=[
  [path+'/participants/'+member,{guest:{booleanValue:true},guestName:str('同行者'),guestDecision:{mapValue:{fields:{status:str('approved')}}}}],
  [path+'/arrivals/'+member,{at:ts(-8000)}],
  ['/clubMeetingJobs/'+sid,{kind:str('publish'),by:str(staff),due:ts(1800000),sid:str(sid),weekly:{booleanValue:true}}]
];
for(const [key,fields] of related)await expect(patch(key,fields),200,'fixture');
const before=await read(path),snapshots=await Promise.all(related.map(([key])=>read(key)));
await expect(update(staff,{title:str('週三同樂會')}),200,'rename');
assert.deepEqual(await read(path),{...before,title:str('週三同樂會')});
await expect(update(admin,{deadline:ts(5400000)}),200,'extend');
await expect(update(staff,{deadline:ts(1200000),title:str('改期例會')}),200,'shorten and rename');
assert.deepEqual(await read(path),{...before,title:str('改期例會'),deadline:ts(1200000)});
assert.deepEqual(await Promise.all(related.map(([key])=>read(key))),snapshots);
for(const uid of [null,member,other,former,disabled]){
  await expect(update(uid,{title:str('不可變更')}),403,'not active staff');
  await expect(update(uid,{deadline:ts(4200000)}),403,'not active staff');
}
for(const fields of [
  {title:str('')},{title:str('  　 ')},{title:str('a\nb')},{title:str('a\rb')},{title:str('測'.repeat(101))},
  {title:{integerValue:'19'}},{deadline:ts(-1000)},{deadline:str('2032-03-01')},{deadline:{nullValue:null}},
  {title:str('不可夾帶變更'),reward:{integerValue:'200'}},{deadline:ts(120000),opens:ts(-1800)},
  {deadline:ts(3700000),by:str(admin)},{title:str('不可關閉'),state:str('closed')},
  {title:str('不可改開場'),starts:ts(4000000)},{deadline:ts(3600000),extra:str('x')}
])await expect(update(staff,fields),403,'invalid fields '+Object.keys(fields));
for(const key of ['title','deadline','reward']){
  await expect(commit(admin,[{update:{name:base+path,fields:{}},updateMask:{fieldPaths:[key]}}]),403,'field deletion');
}
assert.deepEqual(await read(path),{...before,title:str('改期例會'),deadline:ts(1200000)});
for(const overrides of [
  ...['closed','settling','archived','cancelled'].map(state=>({state:str(state)})),
  {deletedAt:ts(-8000)},{seatingId:str('round-'+sid)},{deadline:ts(-1000)},
  {state:str('scheduled'),deadline:ts(-1000)}
]){
  await expect(patch(path,{...round,...overrides}),200,'seed ineligible round');
  await expect(update(admin,{deadline:ts(7200000),title:str('不能重開')}),403,'ineligible round');
}
await expect(patch(path,round),200,'restore');
await expect(patch(head,{sid:str(id())}),200,'new current round');
await expect(update(staff,{deadline:ts(7200000)}),403,'superseded');
await expect(patch(path,{...round,state:str('scheduled'),opens:ts(1000000),starts:ts(4800000)}),200,'scheduled');
await expect(update(staff,{deadline:ts(1000000)}),403,'not after opens');
await expect(update(staff,{deadline:ts(4801000)}),403,'after start');
await expect(update(admin,{deadline:ts(4800000),title:str('新名稱')}),200,'scheduled, equal to legacy start');
await expect(update(staff,{state:str('closed')}),200,'existing close action');
console.log(checks+' emulator checks passed; registration, guest review, arrival and job unchanged.');
