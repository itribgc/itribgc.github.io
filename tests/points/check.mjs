import assert from 'node:assert/strict';
import {port,id,base,seedMember,call,commit,str} from '../chat/emulator.mjs';
import {project,integer} from '../../points/ledger.mjs';
assert.equal(port,8260);
const admin='oZ47YsZDQSdXPgu5igBFk7L3Rrf2',officer='officer-'+id(),member='member-'+id(),target='/pilotMemberPoints/'+member;
for(const uid of [admin,officer,member])await seedMember(uid,'規則測試');
const role=active=>call('owner','/clubRoles/'+officer,'PATCH',{fields:{active:{booleanValue:active}}});
await role(true);
const num=n=>({integerValue:String(n)});
const check=async(result,code)=>{const r=await result;assert.equal(r.status,code,await r.text());};
function pair(actor,source,rev,before,delta,prevAtt,att){
  const batch=id(),common={actor:str(actor),revision:num(rev),balance:num(before+delta),attendanceCount:num(att)};
  const write=(path,fields)=>({update:{name:base+path,fields},updateTransforms:[{fieldPath:'at',setToServerValue:'REQUEST_TIME'}]});
  return [write(target,{...common,lastEvent:str(batch)}),write(target+'/transactions/'+batch,{...common,uid:str(member),batchId:str(batch),source:str(source),before:num(before),delta:num(delta),previousAttendance:num(prevAtt),reason:str('驗證')})];
}
await check(commit(member,pair(member,'manual',1,0,5,0,0)),403);
await check(commit(officer,pair(officer,'import',1,0,5,0,4)),403);
const first=pair(admin,'import',1,0,-6,0,4);
await check(commit(admin,[first[0]]),403);
await check(commit(admin,[first[1]]),403);
await check(commit(admin,first),200);
await check(commit(admin,first),403);
await check(commit(admin,pair(admin,'import',2,-6,5,4,1)),403);
await check(commit(officer,pair(officer,'manual',2,-6,-2,4,6)),403);
const race=await Promise.all([2,-3].map(d=>commit(officer,pair(officer,'manual',2,-6,d,4,4))));
assert.deepEqual(race.map(r=>r.status).sort(),[200,403]);
await check(call(member,target),403);await check(call(null,target),403);
const entry=first[1].update.name.slice(base.length);
await check(call(member,entry),403);await check(call(officer,entry),200);
await check(call(admin,entry,'DELETE'),403);
const snapshot=await (await call(admin,target)).json();
const balance=Number(snapshot.fields.balance.integerValue);
function lifecycle(actor,source,rev,old,delta,enabled){
  const writes=pair(actor,source,rev,old,delta,4,4);
  writes[0].update.fields.enabled={booleanValue:enabled};
  return writes;
}
await check(commit(officer,lifecycle(officer,'reset',3,balance,-balance,true)),403);
await check(commit(admin,lifecycle(admin,'reset',3,balance,-balance,true)),200);
await check(commit(admin,lifecycle(admin,'disable',4,0,0,false)),200);
await check(commit(officer,pair(officer,'manual',5,0,9,4,4)),403);
await check(commit(admin,lifecycle(admin,'enable',5,0,0,true)),200);
await check(commit(officer,pair(officer,'manual',6,0,9,4,4)),200);
await role(false);await check(call(officer,entry),403);
assert.equal(project({balance:0},-8,4).balance,-8);
assert.throws(()=>integer('','點數'));assert.throws(()=>project({balance:1},Number.MAX_SAFE_INTEGER,0));
console.log('已驗證負點數、首次匯入、帳本稽核、並行調整、出席獨立與撤權');
