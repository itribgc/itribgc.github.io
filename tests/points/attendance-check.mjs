import assert from 'node:assert/strict';
import {base,call,commit,id,port,seedMember,str} from '../chat/emulator.mjs';
import {seatTesters} from '../../meetings/config.mjs';
assert.ok([8260,8262,8265].includes(port));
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
// Historical rosters remain readable, but their old sign-in + points path is retired.
const setup=session(now-30000,now+90000);
await check(commit(officer,[setup]),403);
await check(call('owner',path,'PATCH',{fields:setup.update.fields}),200);
await check(commit(officer,[setup]),403);
await check(call(alice,path),200);
await check(call(normal,path),403);
await check(commit(alice,writes(alice)),403);
await check(commit(officer,writes(bob,officer,5,'幹部補簽：在場')),403);
await check(call('owner',path+'/checkins/'+bob),404);
await check(call('owner',path+'/checkins/'+alice),404);
console.log('通過舊名單唯讀、禁用手動場次及舊版簽到入帳途徑。');
