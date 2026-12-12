import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import vm from 'node:vm';
import {base,call,commit,id,port,seedMember,str} from '../chat/emulator.mjs';
import {seatTesters} from '../../meetings/config.mjs';
assert.ok([8260,8262,8265].includes(port));
const [pilot,absent]=Object.keys(seatTesters),officer='staff'+id(),normal='normal'+id(),sid=id();
const path='/clubMeetingRounds/'+sid, job='/clubMeetingJobs/'+sid;
const now=Date.now(), ts=n=>({timestampValue:new Date(n).toISOString()}),num=n=>({integerValue:String(n)});
const write=(path,fields,clock)=>({update:{name:base+path,fields},...(clock?{updateTransforms:[{fieldPath:clock,setToServerValue:'REQUEST_TIME'}]}:{})});
async function expect(response,status){const r=await response;assert.equal(r.status,status,await r.text());}
async function get(path){return (await (await call('owner',path)).json()).fields;}
const ownerPatch=(path,fields)=>call('owner',path,'PATCH',{fields});
for(const uid of [pilot,absent,officer,normal])await seedMember(uid,'測試社員');
await expect(ownerPatch('/clubRoles/'+officer,{active:{booleanValue:true}}),200);
const push=[],warnings=[],ctx=vm.createContext({console:{warn:m=>warnings.push(m)},ScriptApp:{getOAuthToken:()=> 'owner'},
 Utilities:{DigestAlgorithm:{SHA_256:'sha256'},computeDigest:(a,s)=>Array.from(createHash(a).update(s).digest())},
 UrlFetchApp:{fetch:(url,opts)=>{
   if(url.startsWith('https://fcm.googleapis.com/')){push.push(JSON.parse(opts.payload).message.data);return {getResponseCode:()=>200};}
   assert.ok(url.startsWith('https://firestore.googleapis.com/v1/'));
   const out=execFileSync('curl',['-sS','-X',(opts.method||'GET').toUpperCase(),'-H','Authorization: Bearer owner','-H','Content-Type: application/json',
    ...(opts.payload?['--data-binary','@-']:[]),'-w','\n%{http_code}',url.replace('https://firestore.googleapis.com','http://127.0.0.1:'+port)],
    {input:opts.payload||'',encoding:'utf8'});
   const split=out.lastIndexOf('\n');return {getResponseCode:()=>Number(out.slice(split+1)),getContentText:()=>out.slice(0,split)};
 }}});
for(const file of ['Code.gs','MeetingForms.gs'])vm.runInContext(readFileSync(new URL('../../server/notifications/'+file,import.meta.url),'utf8').replaceAll('itribgc-0','demo-club-chat'),ctx);
const phone={device:str('a'.repeat(36)),token:str('t'.repeat(40)),since:ts(now-20000)};
await expect(ownerPatch('/pilotBroadcastPhones/'+pilot,phone),200);
await expect(ownerPatch('/pilotBroadcastPhones/'+normal,phone),200);
const round={title:str('模擬例會'),opens:ts(now-10000),deadline:ts(now+15*86400000),starts:ts(now+16*86400000),by:str(officer),reward:num(7),state:str('scheduled')};
const first={sid:str(sid),kind:str('publish'),by:str(officer),due:round.opens,weekly:{booleanValue:true}};
const create=[write(path,round,'at'),write(job,first)];
await expect(commit(normal,create),403);await expect(commit(officer,create),200);
await expect(call(pilot,path),403);
const process=()=>{vm.runInContext('processMeetingForms_()',ctx);assert.deepEqual(warnings,[]);};
process();assert.equal((await get(path)).state.stringValue,'open');
assert.ok(push.some(d=>d.uid===pilot&&d.sid===sid));assert.ok(!push.some(d=>d.uid===normal));
assert.ok(Date.parse((await get(job)).due.timestampValue)>now);
await expect(call(normal,path),403);
const part=uid=>write(path+'/participants/'+uid,{choice:str('不開桌'),game:str(''),notes:str(''),minutes:num(0),minimum:num(0),maximum:num(0)},'at');
await expect(commit(pilot,[part(absent)]),403);
for(const uid of [pilot,absent])await expect(commit(uid,[part(uid)]),200);
const checkin=uid=>write(path+'/arrivals/'+uid,{reason:str('本人簽到'),actor:str(uid)},'at');
await expect(commit(pilot,[checkin(pilot)]),403);
await expect(call(officer,path+'/participants'),200);await expect(call(pilot,path+'/participants'),403);
const seatPath='/meetingAdminPilot/round-'+sid;
await expect(call('owner',seatPath),404);
const manual='/meetingAdminPilot/'+id();
await expect(commit(officer,[write(manual,{name:str('手動例會'),status:str('草稿')})]),200);
const earlyId=id(),early='/clubMeetingRounds/'+earlyId;
await expect(ownerPatch(early,{...await get(path),state:str('closed')}),200);
await expect(ownerPatch(path,{...await get(path),deadline:ts(now-2000),starts:ts(now-1000)}),200);
process();
assert.equal((await get(early)).seatingId.stringValue,'round-'+earlyId);
assert.equal((await get(path)).state.stringValue,'closed');
const draft=await get(seatPath);
assert.equal(draft.name.stringValue,'模擬例會');assert.equal(draft.status.stringValue,'草稿');
assert.deepEqual(Object.keys(draft.roster.mapValue.fields).sort(),[pilot,absent].sort());
await expect(call(pilot,seatPath),403);await expect(call(normal,seatPath),403);
await expect(commit(officer,[write(seatPath,{...draft,location:str('編輯過的地點')})]),200);
process();
assert.equal((await get(seatPath)).location.stringValue,'編輯過的地點');
assert.equal((await get(manual)).name.stringValue,'手動例會');
await expect(commit(pilot,[part(pilot)]),403);await expect(commit(pilot,[checkin(pilot)]),200);await expect(commit(pilot,[checkin(pilot)]),403);
const account='/pilotMemberPoints/'+pilot;
await expect(ownerPatch(account,{balance:num(4),attendanceCount:num(2),revision:num(1)}),200);
const end=write(path,{state:str('settling'),reward:num(7),closedBy:str(officer)},'closedAt');end.updateMask={fieldPaths:['state','reward','closedBy']};
await expect(commit(officer,[end]),200);await expect(commit(absent,[checkin(absent)]),403);
const absentAccount=await get('/pilotMemberPoints/'+absent);
process();process();assert.equal((await get(path)).state.stringValue,'archived');
assert.deepEqual(await get('/pilotMemberPoints/'+absent),absentAccount);
assert.equal((await get(account)).balance.integerValue,'11');assert.equal((await get(account)).attendanceCount.integerValue,'3');
console.log('通過發布、試用身分、通知範圍、每週排程、報名、名單讀取、簽到、重複結算及缺席者測試。');
