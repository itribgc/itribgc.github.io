import assert from 'node:assert/strict';
import {id,base,port,call,commit,seedMember,str} from '../chat/emulator.mjs';
assert.equal(port,8222);
const a='a-'+id(),b='b-'+id(),staff='staff-'+id(),admin='oZ47YsZDQSdXPgu5igBFk7L3Rrf2';
const bid=id(),job='/pilotOfficialBroadcasts/'+bid;
const title='例會提醒',body='週五見';
const flag=booleanValue=>({booleanValue});
const write=(path,fields,time)=>({update:{name:base+path,fields},updateTransforms:[{fieldPath:time,setToServerValue:'REQUEST_TIME'}]});
const expect=async(op,status)=>{const r=await op;assert.equal(r.status,status,await r.text());};
for(const uid of [a,b,staff])await seedMember(uid,uid);
await expect(call('owner','/clubRoles/'+staff,'PATCH',{fields:{active:flag(true)}}),200);
const record=write(job,{title:str(title),body:str(body),audience:str('staffPilot'),senderUid:str(staff),recipients:{arrayValue:{values:[str(a),str(b)]}}},'createdAt');
await expect(commit(a,[record]),403);
await expect(commit(staff,[record]),200);
await expect(commit(staff,[record]),403);
await expect(call(a,job),403);
function delivery(actor,uid,text=title+'\n'+body){
 const chat='/pilotOfficialChats/'+uid;
 return [
  write(chat,{lastMode:str('official'),lastText:str(text),lastId:str(bid),lastMemberId:{nullValue:null}},'lastAt'),
  write(chat+'/messages/'+bid,{senderMode:str('official'),text:str(text),read:flag(false)},'sentAt'),
  write(chat+'/replyAudit/'+bid,{senderUid:str(actor)},'sentAt'),
  write(job+'/deliveries/'+uid,{by:str(actor)},'at')
 ];
}
await expect(commit(staff,delivery(staff,a).slice(-1)),403);
await expect(commit(staff,delivery(staff,a,'其他內容')),403);
await expect(commit(staff,delivery(staff,staff)),403);
await expect(commit(staff,delivery(staff,a)),403);
await expect(call(a,'/officialChats/'+a),403);
await expect(call(a,'/pilotOfficialChats/'+a),403);
await expect(call(staff,'/officialBroadcasts/'+bid),403);
for(const uid of [a,b])await expect(call('owner','/clubRoles/'+uid,'PATCH',{fields:{active:flag(true)}}),200);
await expect(commit(staff,delivery(staff,a)),200);
await expect(call(admin,job+'/deliveries/'+b),404);
await expect(call('ordinary','/pilotOfficialChats/'+a+'/messages/'+bid),403);
await expect(call(a,'/pilotOfficialChats/'+a+'/messages/'+bid),200);
const parallel=await Promise.all([staff,admin].map(actor=>commit(actor,delivery(actor,b))));
assert.deepEqual(parallel.map(r=>r.status).sort(),[200,403]);
await expect(commit(staff,delivery(staff,a)),403);
await expect(call('owner','/clubRoles/'+staff,'PATCH',{fields:{active:flag(false)}}),200);
await expect(call(staff,job),403);
await expect(call(admin,job+'/deliveries/'+a),200);
await expect(call(admin,job+'/deliveries/'+b),200);
console.log('廣播通過：首次開聊天室、逐人原子投遞、部分完成、雙幹部競爭補送、權限及稽核。');
