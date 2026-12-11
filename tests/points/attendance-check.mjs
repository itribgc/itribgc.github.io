import assert from 'node:assert/strict';
import {base,call,commit,id,port,seedMember,str} from '../chat/emulator.mjs';
import {seatTesters} from '../../meetings/config.mjs';
assert.equal(port,8260);
const [alice,bob,unlisted]=Object.keys(seatTesters), officer='officer'+id(),normal='member'+id();
for(const uid of [alice,bob,unlisted,officer,normal]) await seedMember(uid,'測試');
await call('owner','/clubRoles/'+officer,'PATCH',{fields:{active:{booleanValue:true}}});
const num=n=>({integerValue:String(n)}),ts=ms=>({timestampValue:new Date(ms).toISOString()});
async function check(p,status){const r=await p;assert.equal(r.status,status,await r.text());}
function write(path,fields,clock='at'){
  return {update:{name:base+path,fields},updateTransforms:[{fieldPath:clock,setToServerValue:'REQUEST_TIME'}]};
}
const sid=id(),path='/attendanceSessions/'+sid,now=Date.now();
const session=(start,end,reward=5)=>write(path,{title:str('測試例會'),start:ts(start),end:ts(end),
  eligible:{arrayValue:{values:[alice,bob,normal].map(str)}},reward:num(reward),updatedBy:str(officer)},'updatedAt');
function writes(uid,actor=uid,amount=5,reason='例會簽到'){
  const eid=id(),acct='/pilotMemberPoints/'+uid,common={balance:num(amount),attendanceCount:num(1),revision:num(1),actor:str(actor)};
  return [write(acct,{...common,lastEvent:str(eid)}),write(acct+'/transactions/'+eid,{...common,uid:str(uid),batchId:str(eid),source:str('checkin'),
    reason:str(reason),before:num(0),delta:num(amount),previousAttendance:num(0),sessionId:str(sid)}),
    write(path+'/checkins/'+uid,{actor:str(actor),eventId:str(eid),reason:str(reason)})];
}
for(const uid of [alice,bob])await call('owner','/pilotMemberPoints/'+uid,'DELETE');
await check(commit(officer,[session(now+3600000,now+7200000)]),200);
await check(commit(alice,writes(alice)),403);
await check(commit(officer,[session(now-60000,now+7200000)]),200);
await check(commit(officer,[session(now-60000,now+7200000,8)]),403);
await check(call(normal,path),403);await check(call(unlisted,path),403);await check(call(alice,path),200);
await check(call(alice,'/pilotMemberPoints/'+alice),404);
await check(commit(unlisted,writes(unlisted)),403);
await check(commit(normal,writes(normal)),403);
await check(commit(alice,writes(bob,alice)),403);
await check(commit(alice,writes(alice,alice,7)),403);
const partial=writes(alice);
for(const i of [0,1,2])await check(commit(alice,partial.filter((_,j)=>i!==j)),403);
const race=await Promise.all([commit(alice,writes(alice)),commit(alice,writes(alice))]);
assert.deepEqual(race.map(r=>r.status).sort(),[200,403],await Promise.all(race.map(r=>r.text())).then(v=>v.join(' ')));
await check(commit(alice,writes(alice)),403);
await check(commit(officer,[session(now-120000,now-60000)]),200);
await check(commit(bob,writes(bob)),403);
await check(commit(officer,writes(bob,officer,5,'幹部補簽：在場')),200);
await check(commit(officer,writes(bob,officer,5,'幹部補簽：在場')),403);
await check(call(alice,path+'/checkins/'+bob),403);
await check(call(alice,path+'/checkins/'+alice),200);
const saved=await (await call(officer,'/pilotMemberPoints/'+alice)).json();
assert.equal(saved.fields.attendanceCount.integerValue,'1');assert.equal(saved.fields.balance.integerValue,'5');
console.log('通過資格、名單、伺服器時間、三文件一致、跨裝置競爭、獎勵與補簽測試');
