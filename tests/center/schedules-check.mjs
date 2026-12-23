import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import vm from 'node:vm';
import {port,id,call,base,commit,str} from '../chat/emulator.mjs';
import {readSchedule} from '../../officer-center/schedules.mjs';
assert.ok([8252,8256].includes(port));
const admin='oZ47YsZDQSdXPgu5igBFk7L3Rrf2',member='regular-'+id(),uid='officer-'+id();
const good=async(response,code)=>{const r=await response;assert.equal(r.status,code,await r.text());};
await good(call('owner','/clubRoles/'+uid,'PATCH',{fields:{active:{booleanValue:true}}}),200);
for(const key of [uid,member]){
  await good(call('owner','/users/'+key,'PATCH',{fields:{displayName:str('測試社員'),displayNameConfirmed:{booleanValue:true}}}),200);
  await good(call('owner','/memberNames/'+key,'PATCH',{fields:{realName:str('隔離測試')}}),200);
}
const clock=new Date(),due={timestampValue:new Date(+clock+60000).toISOString()};
const path='/pilotBroadcastSchedules/'+id();
const fields={title:str('本機排程'),body:str('週會'),recipients:{arrayValue:{values:[uid,member].map(str)}},senderUid:str(admin),audience:str('staffPilot'),group:str('all'),firstAt:due,dueAt:due,repeat:{booleanValue:true},state:str('pending'),revision:{integerValue:'1'}};
const write={update:{name:base+path,fields},updateTransforms:[{fieldPath:'createdAt',setToServerValue:'REQUEST_TIME'}]};
const device='12345678-1234-4234-8234-123456789abc',phone='/pilotBroadcastPhones/'+uid;
const registration={update:{name:base+phone,fields:{device:str(device),token:str('emulator-only-registration-token')}},updateTransforms:[{fieldPath:'since',setToServerValue:'REQUEST_TIME'}]};
await good(commit(admin,[registration]),403);
await good(commit(member,[{...registration,update:{...registration.update,name:base+'/pilotBroadcastPhones/'+member}}]),200);
await good(call(member,'/pilotBroadcastPhones/'+member,'DELETE'),200);
await good(commit(uid,[registration]),200);
await good(call(member,phone),403);
let attempts=0;
const inboxReceivers=[];
const formats=[],properties=new Map();
await good(commit(member,[write]),403);
await good(commit(admin,[write]),200);
await good(call(member,path),403);
const update=(actor,patch,keys)=>commit(actor,[{update:{name:base+path,fields:patch},updateMask:{fieldPaths:keys||Object.keys(patch)}}]);
await good(update(uid,{target:str('https://example.invalid'),revision:{integerValue:'2'},editedBy:str(uid)}),403);
const promoted='/strategy/2026-12-15-new/';
await good(update(uid,{title:str('修改'),target:str(promoted),revision:{integerValue:'2'},editedBy:str(uid)}),200);
await good(update(uid,{state:str('finished'),editedBy:str(uid),revision:{integerValue:'3'}}),403);
await good(update(uid,{title:str('覆蓋'),revision:{integerValue:'2'},editedBy:str(uid)}),403);
const local='http://127.0.0.1:'+port;
const ctx=vm.createContext({console,PropertiesService:{getScriptProperties:()=>({getProperty:k=>properties.get(k),setProperty:(k,v)=>properties.set(k,v)})},Utilities:{DigestAlgorithm:{SHA_256:'sha256'},computeDigest:(a,s)=>Array.from(createHash(a).update(s).digest())},ScriptApp:{getOAuthToken:()=> 'owner'},UrlFetchApp:{fetch(url,opts){
  if(url.startsWith('https://fcm.googleapis.com/')){
    const message=JSON.parse(opts.payload).message;
    if(message.data.kind==='staff-inbox'){
      assert.equal(message.data.member,uid);
      inboxReceivers.push(message.data.uid);
      return {getResponseCode:()=>message.data.uid===admin && inboxReceivers.filter(u=>u===admin).length===1?503:200};
    }
    assert.equal(message.data.uid,uid);assert.equal(message.data.device,device);
    if(message.data.format){formats.push(message.data.format);return {getResponseCode:()=>formats.length===1?503:200};}
    assert.equal(message.data.kind,'site-announcement');
    assert.deepEqual(Object.keys(message.data).sort(),['device','kind','runId','uid']);
    return {getResponseCode:()=>++attempts===1?503:200};
  }
  const addr=url.replace('https://firestore.googleapis.com',local).replace('projects/itribgc-0','projects/demo-club-chat');
  assert.ok(addr.startsWith(local+'/v1/'));
  const args=['--silent','--show-error','--header','Authorization: Bearer owner','--header','Content-Type: application/json','-w','\n%{http_code}',addr];
  if(opts.method)args.push('-X',opts.method.toUpperCase());
  if(opts.payload)args.push('--data-binary','@-');
  const out=execFileSync('curl.exe',args,{input:opts.payload?.replaceAll('projects/itribgc-0','projects/demo-club-chat'),encoding:'utf8'});
  const i=out.lastIndexOf('\n');return {getResponseCode:()=>Number(out.slice(i+1)),getContentText:()=>out.slice(0,i).replaceAll('demo-club-chat','itribgc-0')};
}}});
vm.runInContext(readFileSync('server/notifications/Code.gs','utf8'),ctx);
vm.runInContext(readFileSync('server/notifications/MeetingForms.gs','utf8'),ctx);
ctx.processChatNotices_();
const past={timestampValue:new Date(+clock-120000).toISOString()};
await good(update('owner',{dueAt:past}),200);
ctx.processSchedules_();ctx.processSchedules_();
assert.equal(attempts,0);
let data=(await (await call(admin,path)).json()).fields;
const run=data.lastRun.stringValue;
const queue='/clubMeetingJobs/notice-'+run+'-'+uid;
ctx.processMeetingForms_();
assert.equal(attempts,1);
const retry=(await (await call('owner',queue)).json()).fields;
assert.equal(retry.attempts?.integerValue,'1');
await good(call('owner',queue,'PATCH',{fields:{...retry,due:past}}),200);
ctx.processMeetingForms_();ctx.processMeetingForms_();
assert.equal(attempts,2);
assert.equal((await (await call('owner',queue)).json()).fields.state.stringValue,'accepted');
await good(call('owner','/pilotOfficialChats/'+uid),404);
ctx.processChatNotices_();assert.deepEqual(formats,[]);
assert.equal(data.state.stringValue,'pending');
assert.equal(data.lastSkipped.integerValue,'1');assert.equal(data.lastFailed.integerValue,'0');
assert.equal(Date.parse(data.dueAt.timestampValue)-Date.parse(past.timestampValue),7*86400000);
const notice=await call(uid,'/pilotOfficialChats/'+uid+'/notices/'+run);
assert.equal(notice.status,200);
const bell=(await notice.json()).fields;
assert.equal(bell.title.stringValue,'修改');
assert.equal(bell.body.stringValue,'週會');
assert.equal(bell.target.stringValue,promoted);
await good(call(member,'/pilotOfficialChats/'+uid+'/notices/'+run),403);
await good(call('owner','/pilotOfficialChats/'+member+'/notices/'+run),404);
const chat=base+'/pilotOfficialChats/'+uid;
const dated=(name,fields,fieldPath)=>({update:{name,fields},updateTransforms:[{fieldPath,setToServerValue:'REQUEST_TIME'}]});
await good(commit(admin,[{...registration,update:{...registration.update,name:base+'/pilotBroadcastPhones/'+admin}}]),200);
await good(call('owner','/users/'+uid,'PATCH',{fields:{displayName:str('測試社員')}}),200);
const memberMid=id();
await good(commit(uid,[
 { ...dated(chat,{lastId:str(memberMid),lastMode:str('member'),lastText:str('詢問例會'),unreadMembers:{integerValue:'1'}},'lastAt'),
   updateMask:{fieldPaths:['lastId','lastMode','lastText','unreadMembers']}},
 dated(chat+'/messages/'+memberMid,{text:str('詢問例會'),senderMode:str('member'),senderUid:str(uid),read:{booleanValue:false},counted:{booleanValue:true}},'sentAt')
]),200);
ctx.processChatNotices_();ctx.processChatNotices_();ctx.processChatNotices_();
assert.equal(inboxReceivers.filter(u=>u===admin).length,2);
assert.equal(inboxReceivers.filter(u=>u===uid).length,1);
assert.ok(!inboxReceivers.includes(member));
await good(call(admin,'/pilotBroadcastPhones/'+admin,'DELETE'),200);
async function official(broadcast){
  const mid=id(),text=broadcast?'標題\n立即內容':'幹部回覆',job=base+'/pilotOfficialBroadcasts/'+mid;
  const writes=[{...dated(chat,{lastMode:str('official'),lastId:str(mid),lastMemberId:str(memberMid),lastText:str(text)},'lastAt'),updateMask:{fieldPaths:['lastMode','lastId','lastMemberId','lastText']}},
    dated(chat+'/messages/'+mid,{senderMode:str('official'),read:{booleanValue:false},text:str(text)},'sentAt'),
    dated(chat+'/replyAudit/'+mid,{senderUid:str(admin)},'sentAt')];
  if(broadcast){
    await good(commit(admin,[dated(job,{senderUid:str(admin),title:str('標題'),body:str('立即內容'),recipients:{arrayValue:{values:[str(uid)]}},audience:str('staffPilot')},'createdAt')]),200);
    writes.push(dated(job+'/deliveries/'+uid,{by:str(admin)},'at'));
  }
  await good(commit(admin,writes),200);
}
await official(false);ctx.processChatNotices_();ctx.processChatNotices_();
await official(true);ctx.processChatNotices_();ctx.processChatNotices_();
assert.deepEqual(formats,['official-reply','official-reply','immediate-broadcast']);
await official(false);await official(true);ctx.processChatNotices_();
assert.equal(formats.at(-1),'immediate-broadcast');assert.equal(formats.length,4);
await official(false);
await good(call('owner','/clubRoles/'+uid,'PATCH',{fields:{active:{booleanValue:false}}}),200);
ctx.processChatNotices_();assert.equal(formats.length,4);
await good(call('owner','/clubRoles/'+uid,'PATCH',{fields:{active:{booleanValue:true}}}),200);
await good(call(uid,phone,'DELETE'),200);
await official(false);ctx.processChatNotices_();assert.equal(formats.length,4);
await good(call(admin,'/pilotOfficialBroadcasts/'+run+'/deliveries/'+uid),200);
await good(call(admin,'/pilotOfficialBroadcasts/'+run+'/deliveries/'+member),404);
await good(call(uid,'/pilotOfficialChats/'+uid+'/messages/'+run),404);
await good(update(admin,{state:str('cancelled'),revision:{integerValue:'4'},editedBy:str(admin)},['state','revision','editedBy','dueAt']),200);
assert.throws(()=>readSchedule('once','2027-02-30T11:00',0));
assert.equal(readSchedule('weekly','2026-12-31T00:10',0).due,Date.parse('2026-12-30T16:10Z'));
console.log('排程建立、修改、衝突、權限、受信任投遞、卸任／無權略過、週期與取消均通過');
