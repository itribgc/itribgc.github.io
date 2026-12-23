import assert from 'node:assert/strict';
import {id,base,port,call,commit,pilotPair as pair,seedMember,str} from '../chat/emulator.mjs';
assert.equal(port,8202);
const member='member-'+id(),officer='officer-'+id(),admin='oZ47YsZDQSdXPgu5igBFk7L3Rrf2';
const path='/pilotOfficialChats/'+member,first=id();
const flag=booleanValue=>({booleanValue});
async function expect(req,code){const r=await req;assert.equal(r.status,code,await r.text());}
async function active(value){await expect(call('owner','/clubRoles/'+officer,'PATCH',{fields:{active:flag(value)}}),200);}
function reply(uid,mid,previous,author=officer){
 const writes=pair(uid,mid,'服務中心回覆','official');
 delete writes[1].update.fields.senderUid;
 writes[0].update.fields.lastMemberId=str(previous);
 writes[0].updateMask={fieldPaths:Object.keys(writes[0].update.fields)};
 writes.push({update:{name:base+'/pilotOfficialChats/'+uid+'/replyAudit/'+mid,fields:{senderUid:str(author)}},updateTransforms:[{fieldPath:'sentAt',setToServerValue:'REQUEST_TIME'}]});
 return writes;
}
await seedMember(member,'測試社員');await seedMember(officer,'測試幹部');await active(true);
const pilot=(uid,value)=>expect(call('owner','/clubRoles/'+uid,'PATCH',{fields:{active:flag(value)}}),200);
await pilot(member,true);
const incoming=pair(member,first,'服務請求');
incoming[0].update.fields.unreadMembers={integerValue:'1'};incoming[1].update.fields.counted=flag(true);
await expect(commit(member,incoming),200);
for(const actor of [officer,admin])await expect(call(actor,path),200);
await expect(call(member,'/clubRoles/'+officer),403);
await expect(call(officer,'/clubRoles/'+officer),200);
const ack=[{update:{name:base+path+'/messages/'+first,fields:{read:flag(true)}},updateMask:{fieldPaths:['read']}},
 {update:{name:base+path,fields:{receiptId:str(first),lastReadMemberId:str(first),unreadMembers:{integerValue:'0'}}},updateMask:{fieldPaths:['receiptId','unreadMembers','lastReadMemberId']}}];
await expect(commit(officer,ack.slice(0,1)),403);
await expect(commit(officer,ack.slice(1)),403);
await expect(commit(officer,ack),200);
const mid=id();await expect(commit(officer,reply(member,mid,first).slice(0,2)),403);
await expect(commit(officer,reply(member,mid,first,admin)),403);
await expect(commit(officer,reply(member,mid,first)),200);
await expect(call(member,path+'/replyAudit/'+mid),200); // This tester is also an officer.
await pilot(member,false);
await expect(call(member,path+'/replyAudit/'+mid),403);
await expect(stateAsMember(member),403);
function stateAsMember(uid){return call(uid,path+'?updateMask.fieldPaths=caseState','PATCH',{fields:{caseState:str('已結案')}});}
await pilot(member,true);
await expect(call(admin,path+'/replyAudit/'+mid),200);
const publicMessage=await (await call(member,path+'/messages/'+mid)).json();
assert.equal(publicMessage.fields.senderUid,undefined);
const state=(actor,value)=>call(actor,path+'?updateMask.fieldPaths=caseState','PATCH',{fields:{caseState:str(value)}});
await expect(state(officer,'錯誤'),403);await expect(state(officer,'處理中'),200);
const own=id();await expect(commit(officer,pair(officer,own,'我自己的問題')),200);
await expect(commit(officer,reply(officer,id(),own)),200);
const concurrent=[id(),id()];
await Promise.all(concurrent.map(key=>expect(commit(officer,reply(member,key,first)),200)));
for(const key of concurrent){
 await expect(call(member,path+'/messages/'+key),200);
 await expect(call(admin,path+'/replyAudit/'+key),200);
}
const latest=await (await call(member,path)).json();
assert.ok(concurrent.includes(latest.fields.lastId.stringValue));
// Two recipients opening the same incoming message share one read receipt.
const thread='badge-'+id(),queue=[id(),id()];
await seedMember(thread,'未讀測試');await pilot(thread,true);
for(const [index,key] of queue.entries()){
 const writes=pair(thread,key,'新訊息');
 writes[0].update.fields.unreadMembers={integerValue:String(index+1)};
 writes[1].update.fields.counted=flag(true);
 await expect(commit(thread,writes),200);
}
const badgePath='/pilotOfficialChats/'+thread;
async function count(actor){
 const res=await call(actor,badgePath);
 assert.equal(res.status,200);
 return Number((await res.json()).fields.unreadMembers.integerValue);
}
function mark(key,remaining,latest){
 const fields={receiptId:str(key),unreadMembers:{integerValue:String(remaining)}};
 if(latest)fields.lastReadMemberId=str(key);
 return [{update:{name:base+badgePath+'/messages/'+key,fields:{read:flag(true)}},updateMask:{fieldPaths:['read']}},
  {update:{name:base+badgePath,fields},updateMask:{fieldPaths:Object.keys(fields)}}];
}
assert.equal(await count(admin),2);
const competing=await Promise.all([admin,officer].map(actor=>commit(actor,mark(queue[0],1,false))));
assert.deepEqual(competing.map(r=>r.status).sort(),[200,403]);
assert.equal(await count(officer),1);
await expect(commit(officer,mark(queue[1],0,true)),200);
assert.equal(await count(admin),0);
await active(false);await expect(call(officer,path),403);await expect(state(officer,'已結案'),403);
await expect(commit(officer,reply(member,id(),first)),403);await expect(call(officer,'/pilotOfficialChats/'+officer),403);
console.log('通過：案件權限、雙向已讀交易、新舊格式、實際發送人稽核、雙重身分與卸任。');
