import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import vm from 'node:vm';
import {csv,registrations,report} from '../../registrations/reports.mjs';
import {token} from '../chat/emulator.mjs';
import {base,call,commit,id,port,seedMember,str} from '../chat/emulator.mjs';
import {seatTesters} from '../../meetings/config.mjs';
assert.ok([8260,8262,8265].includes(port));
const publicTest=port===8262&&process.argv.includes('--public');
const [tester,absent,third]=Object.keys(seatTesters);
const pilot=publicTest?'realMember'+id():tester,officer='staff'+id(),normal='normal'+id(),sid=id();
const path='/clubMeetingRounds/'+sid, job='/clubMeetingJobs/'+sid;
const now=Date.now(), ts=n=>({timestampValue:new Date(n).toISOString()}),num=n=>({integerValue:String(n)});
const write=(path,fields,clock)=>({update:{name:base+path,fields},...(clock?{updateTransforms:[{fieldPath:clock,setToServerValue:'REQUEST_TIME'}]}:{})});
async function expect(response,status){const r=await response;assert.equal(r.status,status,await r.text());}
async function get(path){return (await (await call('owner',path)).json()).fields;}
const ownerPatch=(path,fields)=>call('owner',path,'PATCH',{fields});
for(const uid of [pilot,absent,third,officer,normal])await seedMember(uid,'測試社員');
await expect(ownerPatch('/clubRoles/'+officer,{active:{booleanValue:true}}),200);
const props=new Map();
const push=[],warnings=[],ctx=vm.createContext({console:{warn:m=>warnings.push(m)},ScriptApp:{getOAuthToken:()=> 'owner'},
 PropertiesService:{getScriptProperties:()=>({getProperty:key=>props.get(key),setProperty:(k,v)=>props.set(k,v)})},
 Utilities:{formatDate:d=>new Date(d.getTime()+28800000).toISOString().slice(0,10).replaceAll('-','/'),DigestAlgorithm:{SHA_256:'sha256'},computeDigest:(a,s)=>Array.from(createHash(a).update(s).digest())},
 UrlFetchApp:{fetch:(url,opts)=>{
   if(url.startsWith('https://fcm.googleapis.com/')){push.push(JSON.parse(opts.payload).message.data);return {getResponseCode:()=>200};}
   assert.ok(url.startsWith('https://firestore.googleapis.com/v1/'));
   const out=execFileSync('curl',['-sS','-X',(opts.method||'GET').toUpperCase(),'-H','Authorization: Bearer owner','-H','Content-Type: application/json',
    ...(opts.payload?['--data-binary','@-']:[]),'-w','\n%{http_code}',url.replace('https://firestore.googleapis.com','http://127.0.0.1:'+port)],
    {input:opts.payload||'',encoding:'utf8'});
   const split=out.lastIndexOf('\n');return {getResponseCode:()=>Number(out.slice(split+1)),getContentText:()=>out.slice(0,split)};
 }}});
for(const file of ['Code.gs','MeetingForms.gs','ClubOperations.gs'])vm.runInContext(readFileSync(new URL('../../server/notifications/'+file,import.meta.url),'utf8').replaceAll('itribgc-0','demo-club-chat'),ctx);
const phone={device:str('a'.repeat(36)),token:str('t'.repeat(40)),since:ts(now-20000)};
await expect(ownerPatch('/pilotBroadcastPhones/'+pilot,phone),200);
await expect(ownerPatch('/pilotBroadcastPhones/'+normal,phone),200);
const round={title:str('模擬例會'),opens:ts(now-10000),deadline:ts(now+15*86400000),starts:{nullValue:null},by:str(officer),reward:num(0),state:str('scheduled')};
const first={sid:str(sid),kind:str('publish'),by:str(officer),due:round.opens,weekly:{booleanValue:true}};
const head='/clubMeetingState/current';
const oldId=id(),oldPath='/clubMeetingRounds/'+oldId;
await expect(ownerPatch(oldPath,{...round,opens:ts(now-600000),deadline:ts(now-200000),starts:ts(now-60000),state:str('closed')}),200);
await expect(call('owner',head,'DELETE'),200);
vm.runInContext('initializeRoundHead_()',ctx);
assert.equal((await get(head)).sid.stringValue,oldId);
await expect(call(pilot,head),200);await expect(call(normal,head),publicTest?200:403);
await expect(commit(officer,[write(head,{sid:str(sid)})]),403);
await expect(commit(pilot,[write(head,{sid:str(sid)})]),403);
const create=[write(path,round,'at'),write(job,first)];
await expect(commit(normal,create),403);
await expect(commit(officer,[write(path,{...round,reward:num(7)},'at'),write(job,first)]),403);
await expect(commit(officer,create),200);
await expect(call(pilot,path),403);
assert.equal((await get(head)).sid.stringValue,oldId);
const runWorker=()=>{vm.runInContext('processMeetingForms_()',ctx);assert.deepEqual(warnings,[]);};
runWorker();assert.equal((await get(path)).state.stringValue,'open');
assert.equal((await get(head)).sid.stringValue,sid);
assert.equal(push.some(d=>d.uid===pilot&&d.sid===sid),!publicTest);assert.ok(!push.some(d=>d.uid===normal));
assert.ok(Date.parse((await get(job)).due.timestampValue)>now);
const checkinPath='/clubMeetingJobs/checkin-'+sid;
await expect(call('owner',checkinPath),404);
const inbox=async uid=>(await (await call('owner','/pilotOfficialChats/'+uid+'/notices')).json()).documents||[];
const entries=async(kind,key)=>(await inbox(officer)).filter(d=>d.fields.sid?.stringValue===key&&d.fields.kind?.stringValue===kind);
assert.equal((await entries('meeting-registration',sid)).length,1);
assert.equal((await inbox(pilot)).length,0);
assert.equal((await inbox(normal)).length,0);
await expect(call(normal,path),publicTest?200:403);
const bool=booleanValue=>({booleanValue}),map=fields=>({mapValue:{fields}}),arr=(...values)=>({arrayValue:{values}});
const part=(uid,fields={})=>write(path+'/participants/'+uid,{choice:str('不開桌'),plans:arr(),guest:bool(false),notes:str(''),...fields},'at');
const plan=(fields={})=>map({own:str('山城,市集'),club:str(''),borrowed:str(''),minimum:num(2),maximum:num(5),minutes:num(45),minutesMax:num(60),...fields});
const other=plan({own:str(''),club:str('花磚物語；風聲'),borrowed:str('阿瓦隆'),minimum:num(5),minutes:num(60)});
const passive={choice:str('需要時可協助'),plans:arr(other)};
await expect(commit(pilot,[part(absent)]),403);
const savedHead=await get(head);
await expect(ownerPatch(head,{sid:str(id()),publishedAt:ts(now)}),200);
await expect(commit(pilot,[part(pilot)]),403);
await expect(commit(officer,[part(officer)]),403);
await expect(call(pilot,path),403);
await expect(call(officer,path),200);
const obsoleteJob='/clubMeetingJobs/'+id(),sent=push.length;
await expect(ownerPatch(obsoleteJob,{...first,kind:str('remind'),due:ts(now-2000)}),200);
runWorker();assert.equal(push.length,sent);assert.equal((await entries('meeting-registration',sid)).length,1);
assert.ok((await get(obsoleteJob)).finishedAt);
await expect(ownerPatch(head,savedHead),200);
await expect(commit(normal,[part(normal)]),publicTest?200:403);
if(publicTest)await expect(call(normal,path+'/participants/'+normal,'DELETE'),200);
await expect(ownerPatch('/clubAccess/'+third,{enabled:bool(false)}),200);
await expect(commit(third,[part(third,passive)]),403);
await expect(ownerPatch('/clubAccess/'+third,{enabled:bool(true)}),200);
for(const invalid of [
  {choice:str('主動開桌')},{choice:passive.choice},{choice:str('路人')},{plans:arr(other)},
  {guest:str('是')},{notes:str('字'.repeat(501))},{reward:num(10)},{...passive,plans:arr(other,other,other)},
  {...passive,plans:arr(str('invalid'))},{...passive,plans:arr(plan({own:str(' ；　')}))},
  {...passive,plans:arr(plan({own:str('')}))},{...passive,plans:arr(other,plan({own:str('長'.repeat(251))}))},
  {...passive,plans:arr(plan({minimum:num(0)}))},{...passive,plans:arr(other,plan({minimum:num(6)}))},
  {...passive,plans:arr(plan({maximum:num(41)}))},{...passive,plans:arr(plan({maximum:str('5')}))},
  {...passive,plans:arr(plan({minutes:num(0)}))},{...passive,plans:arr(other,plan({minutesMax:num(44)}))},
  {...passive,plans:arr(plan({minutesMax:num(1441)}))},{...passive,plans:arr(plan({extra:bool(true)}))},
  {...passive,plans:arr(plan({club:num(1)}))},{...passive,plans:arr(map({own:str('無人數')}))}
])await expect(commit(pilot,[part(pilot,invalid)]),403);
for(const uid of [pilot,absent])await expect(commit(uid,[part(uid)]),200);
const api=globalThis.fetch;
async function readForms(uid,staff){
 globalThis.fetch=(url,opts)=>api(url.replace('https://firestore.googleapis.com','http://127.0.0.1:'+port).replace('pageSize=250','pageSize=1'),opts);
 try{return await registrations('demo-club-chat',{uid,getIdToken:()=>token(uid)},sid,staff);}
 finally{globalThis.fetch=api;}
}
const original=(await readForms(pilot,false))[0];
assert.deepEqual(original.plans,[]);
await expect(commit(pilot,[part(pilot,passive)]),200);
assert.equal((await readForms(pilot,false))[0].plans[0].club,'花磚物語；風聲');
const edited=part(pilot,{choice:str('主動開桌'),plans:arr(plan(),other),guest:bool(true),notes:str('=1+1')});
await expect(commit(pilot,[edited]),200);
const revised=(await readForms(pilot,false))[0];
assert.equal(revised.guest,true);
assert.equal(revised.plans[0].minutesMax,60);
assert.equal(revised.plans[1].borrowed,'阿瓦隆');
await expect(call(absent,path+'/participants/'+pilot),403);
await expect(call(absent,path+'/participants/'+pilot,'DELETE'),403);
await expect(commit(officer,[part(pilot)]),403);
assert.equal(revised.created,original.created);
assert.ok(Date.parse(revised.modified)>Date.parse(original.modified));
await expect(ownerPatch(path+'/participants/'+third,{choice:str('主動開桌'),game:str('舊遊戲'),minimum:num(2),maximum:num(4),minutes:num(50),notes:str('舊備註'),at:ts(now)}),200);
const legacy=(await readForms(third,false))[0];
assert.equal(legacy.plans[0].legacyGame,'舊遊戲');
assert.equal(legacy.notes,'舊備註');
await expect(commit(third,[part(third,{...passive,plans:arr(plan(),other)})]),200);
assert.equal((await readForms(third,false))[0].plans.length,2);
await expect(commit(third,[part(third)]),200);
assert.deepEqual((await readForms(third,false))[0].plans,[]);
assert.equal((await readForms(third,false))[0].created,legacy.created);
await expect(commit(third,[part(third,{...passive,plans:arr(plan({own:str(''),borrowed:str('借來的'),minimum:num(40),maximum:num(40)}))})]),200);
await expect(call(third,path+'/participants/'+third,'DELETE'),200);
assert.deepEqual(await readForms(third,false),[]);
await assert.rejects(readForms(pilot,true));
assert.equal((await readForms(officer,true)).length,2);
await expect(commit(officer,[part(officer)]),200);
const checkin=uid=>write(path+'/arrivals/'+uid,{reason:str('本人簽到'),actor:str(uid)},'at');
await expect(commit(pilot,[checkin(pilot)]),403);
const oldArrival=reason=>write(oldPath+'/arrivals/'+pilot,{reason:str(reason),actor:str(officer)},'at');
await expect(ownerPatch(oldPath+'/participants/'+pilot,part(pilot).update.fields),200);
await expect(commit(pilot,[write(oldPath+'/arrivals/'+pilot,{reason:str('本人簽到'),actor:str(pilot)},'at')]),403);
await expect(commit(pilot,[write(oldPath+'/arrivals/'+pilot,{reason:str('幹部補簽'),actor:str(pilot)},'at')]),403);
await expect(commit(officer,[oldArrival('本人簽到')]),403);
await expect(commit(officer,[oldArrival('核對到場者')]),403);
await expect(call(officer,path+'/participants'),200);await expect(call(pilot,path+'/participants'),403);
const seatPath='/meetingAdminPilot/round-'+sid;
await expect(call('owner',seatPath),404);
// Edit the live round, then run the actual worker before and after the cutoff.
// The existing invitation must remain a single send and the draft uses the new name.
const amended={title:str('改期後的模擬例會'),deadline:ts(now+15.5*86400000)};
const queued=await get(job),pushCount=push.length;
await expect(commit(officer,[{...write(path,amended),updateMask:{fieldPaths:['title','deadline']}}]),200);
runWorker();
assert.equal(push.length,pushCount);
assert.equal((await entries('meeting-registration',sid)).length,1);
assert.deepEqual(await get(job),queued);
assert.equal((await get(path)).state.stringValue,'open');
await expect(call('owner',seatPath),404);
const manual='/meetingAdminPilot/'+id();
await expect(commit(officer,[write(manual,{name:str('手動例會'),status:str('草稿')})]),200);
const earlyId=id(),early='/clubMeetingRounds/'+earlyId;
await expect(ownerPatch(early,{...await get(path),state:str('closed')}),200);
// A closed round already prepared by the old publisher may have table and
// player assignments. Backfill just its own offers without touching the draft.
const priorId=id(),priorPath='/clubMeetingRounds/'+priorId,priorSeat='/meetingAdminPilot/round-'+priorId;
const preserved={id:str('round-'+priorId),registrationId:str(priorId),status:str('草稿'),rev:num(9),
 roster:map({[officer]:str('桌長')}),tables:arr(map({games:arr(map({name:str('舊桌遊')}))})),
 places:map({[officer]:map({table:str('a'),seat:str('1')})})};
await expect(ownerPatch(priorPath,{...await get(early),seatingId:preserved.id}),200);
await expect(ownerPatch(priorSeat,preserved),200);
await expect(ownerPatch(priorPath+'/participants/'+officer,{choice:str('需要時可協助'),game:str('瘋狂詭宅+擴充長蛇之路；《A, B》、無')}),200);
await expect(ownerPatch(priorPath+'/participants/'+pilot,edited.update.fields),200);
await expect(ownerPatch(path,{...await get(path),reward:num(7),deadline:ts(now-2000),starts:ts(now-1000)}),200);
runWorker();
assert.deepEqual(await get(priorSeat),preserved);
assert.deepEqual((await get(priorSeat+'/guides/offers')).titles.arrayValue.values.map(x=>x.stringValue),['瘋狂詭宅+擴充長蛇之路','《A, B》']);
assert.equal((await get(early)).seatingId.stringValue,'round-'+earlyId);
assert.equal((await get(path)).state.stringValue,'closed');
const draft=await get(seatPath);
const poolPath=seatPath+'/guides/offers',guidePath=seatPath+'/guides/weekly';
assert.deepEqual((await get(poolPath)).titles.arrayValue.values.map(t=>t.stringValue).sort(),['山城','市集','花磚物語','風聲','阿瓦隆'].sort());
assert.equal((await get(path)).gamePoolReady.booleanValue,true);
await expect(call(officer,poolPath),200);
await expect(call(pilot,poolPath),403);
await expect(commit(officer,[write(poolPath,{titles:arr(str('私加桌遊'))})]),403);
assert.deepEqual(draft.name,amended.title);assert.equal(draft.status.stringValue,'草稿');
assert.deepEqual(Object.keys(draft.roster.mapValue.fields).sort(),[pilot,absent,officer].sort());
await expect(call(pilot,seatPath),403);await expect(call(normal,seatPath),403);
await expect(commit(officer,[write(seatPath,{...draft,location:str('編輯過的地點')})]),200);
runWorker();
assert.equal((await get(seatPath)).location.stringValue,'編輯過的地點');
assert.equal((await get(manual)).name.stringValue,'手動例會');
await expect(commit(pilot,[part(pilot)]),403);
await expect(commit(third,[checkin(third)]),403);
const account='/pilotMemberPoints/'+pilot;
await expect(ownerPatch(account,{balance:num(4),attendanceCount:num(2),revision:num(1)}),200);
const beforeAttendance=await get(account);
const races=await Promise.all([commit(pilot,[checkin(pilot)]),commit(pilot,[checkin(pilot)])]);
assert.deepEqual(races.map(r=>r.status),[403,403]);
// A real rollout may have pre-existing, uncredited arrivals. They must not be changed.
const legacyEntry={at:ts(now-100),actor:str(pilot),reason:str('歷史紀錄')};
await expect(ownerPatch(path+'/arrivals/'+pilot,legacyEntry),200);
await expect(call(pilot,path+'/arrivals/'+pilot),200);
await expect(call(third,path+'/arrivals/'+pilot),403);
await expect(commit(pilot,[checkin(pilot)]),403);
const table=(key,names=['花磚物語'])=>map({id:str(key),games:arr(...names.map(str)),chairs:num(2),capacity:num(2),closed:bool(false),locked:arr(),holds:map({}),host:str(''),image:str('dummy')});
const group=['阿瓦隆','風聲','市集'];
for(const list of [[],['花磚物語','私加桌遊'],['阿瓦隆','阿瓦隆'],['已撤回的桌遊']]){
 await expect(commit(officer,[write(seatPath,{...draft,tables:arr(table('one',list))})]),403);
}
const one=table('one',group);
const stage={...draft,rev:num(2),guideRev:num(2),tables:arr(one)};
const cards={rev:num(2),cards:arr(map({name:str('阿瓦隆'),how:str('測試玩法')}))};
await expect(commit(officer,[write(guidePath,cards)]),403);
await expect(commit(officer,[write(seatPath,stage)]),403);
await expect(commit(officer,[write(seatPath,stage),write(guidePath,cards)]),200);
await expect(call(pilot,guidePath),403);
await expect(commit(officer,[write(seatPath,{...stage,tables:arr(table('one',['其他']))})]),403);
const open={...stage,rev:num(3),pilotSeats:bool(true),status:str('開放選位'),seatReaders:arr(str(pilot),str(absent),str(officer)),
 tables:arr(one,table('two')),opens:num(now-5000),closes:num(now+3600000)};
await expect(commit(officer,[write(seatPath,{...open,roster:map({...draft.roster.mapValue.fields,[third]:str('新增')})})]),403);
await expect(commit(officer,[write(seatPath,{...open,registrationId:str(earlyId)})]),403);
const seatingJob=write('/clubMeetingJobs/seat-round-'+sid+'-3',{kind:str('seat'),sid:str('round-'+sid),rev:num(3),by:str(officer)},'due');
await expect(commit(officer,[seatingJob]),403);
const currentSeat='/clubMeetingState/seating',pointer=write(currentSeat,{sid:str('round-'+sid),registrationId:str(sid),rev:num(3),by:str(officer)},'at');
await expect(commit(officer,[pointer]),403);
await expect(commit(pilot,[pointer]),403);
await expect(commit(officer,[write(seatPath,open),seatingJob]),403);
await expect(commit(officer,[write(seatPath,open),seatingJob,pointer]),200);
await expect(call(pilot,currentSeat),200);
await expect(call(normal,currentSeat),publicTest?200:403);
await expect(commit(officer,[seatingJob]),403);
await expect(ownerPatch(checkinPath,{kind:str('checkin'),sid:str(sid),due:ts(now-1000)}),200);
await expect(ownerPatch('/pilotBroadcastPhones/'+absent,phone),200);
runWorker();runWorker();
assert.equal((await entries('meeting-seat','round-'+sid)).length,1);
assert.equal((await entries('meeting-checkin',sid)).length,0);
assert.equal((await get(checkinPath)).due,undefined);
assert.equal(push.filter(v=>v.kind==='meeting-seat'&&v.sid==='round-'+sid&&v.uid===absent).length,1);
assert.equal(push.filter(v=>v.kind==='meeting-checkin'&&v.sid===sid&&v.uid===absent).length,0);
assert.equal(push.filter(v=>v.kind==='meeting-checkin'&&v.uid===pilot).length,0);
assert.equal(push.filter(v=>v.uid===normal).length,0);
await expect(call(pilot,poolPath),403);await expect(call(pilot,guidePath),200);
await expect(call(third,guidePath),403);await expect(commit(pilot,[write(guidePath,cards)]),403);
await expect(commit(officer,[write(seatPath,{...open,tables:arr(table('two',['不在名單']),one)})]),403);
await expect(call(third,seatPath),403);await expect(call(normal,seatPath),403);
await expect(call(pilot,seatPath),200);
const visible=async uid=>{
 const res=await call(uid,':runQuery','POST',{structuredQuery:{from:[{collectionId:'meetingAdminPilot'}],
  where:{fieldFilter:{field:{fieldPath:'seatReaders'},op:'ARRAY_CONTAINS',value:str(uid)}}}});
 return res.status;
};
assert.equal(await visible(pilot),403);assert.equal(await visible(third),403);
assert.equal(await visible(officer),200);
await expect(call(pilot,'/meetingAdminPilot'),403);
const move=(m,uid,seat,table=0)=>{
 const places={...m.places.mapValue.fields},prior=places[uid];
 if(seat)places[uid]=map({table:str(table?'two':'one'),seat:str(seat)});else delete places[uid];
 const source=prior?(prior.mapValue.fields.table.stringValue==='one'?0:1):-1;
 return write(seatPath,{...m,places:map(places),rev:num(Number(m.rev.integerValue)+1),sourceIndex:num(source),targetIndex:num(seat?table:-1)});
};
await expect(commit(third,[move(open,third,'1')]),403);
const savedSeat=await get(currentSeat);
await expect(ownerPatch(currentSeat,{sid:str(id())}),200);
await expect(call(pilot,seatPath),403);
await expect(call(pilot,guidePath),403);
await expect(commit(pilot,[move(open,pilot,'1')]),403);
await expect(ownerPatch(currentSeat,savedSeat),200);
await expect(ownerPatch(head,{sid:str(id()),publishedAt:ts(now)}),200);
await expect(commit(pilot,[move(open,pilot,'1')]),403);
await expect(ownerPatch(head,savedHead),200);
await expect(commit(pilot,[move(open,absent,'1')]),403);
const access='/clubAccess/'+absent;
await expect(ownerPatch(access,{enabled:bool(false)}),200);
await expect(commit(absent,[move(open,absent,'1')]),403);
const assist=move(open,absent,'2');assist.update.fields.assignedUid=str(absent);
await expect(commit(officer,[assist]),403);
await expect(commit(officer,[write(path+'/arrivals/'+absent,{reason:str('測試'),actor:str(officer)},'at')]),403);
await expect(ownerPatch(access,{enabled:bool(true)}),200);
const race=await Promise.all([pilot,absent].map(uid=>commit(uid,[move(open,uid,'1')])));
assert.deepEqual(race.map(r=>r.status).sort(),[200,403]);
const won=race[0].ok?pilot:absent,lost=won===pilot?absent:pilot;
const play=async (uid,seat,index,code=200)=>expect(commit(uid,[move(await get(seatPath),uid,seat,index)]),code);
await play(lost,'2',0);
await play(won,'2',0,403);
assert.equal((await get(seatPath)).places.mapValue.fields[won].mapValue.fields.seat.stringValue,'1');
await play(won,'1',1);await play(lost,'1',0);await play(lost,null);
const adjusted=move(await get(seatPath),lost,'2',1);adjusted.update.fields.assignedUid=str(lost);
await expect(commit(officer,[adjusted]),200);
const supplement=write(path+'/arrivals/'+officer,{reason:str('幹部核對'),actor:str(officer)},'at');
await expect(commit(officer,[supplement]),403);
// The clock trigger must never alter any balances on retries.
runWorker();
assert.deepEqual(await get(account),beforeAttendance);
assert.equal((await get(path+'/arrivals/'+pilot)).awarded,undefined);
const badEnd=write(path,{state:str('settling'),reward:num(9),closedBy:str(officer)},'closedAt');
badEnd.updateMask={fieldPaths:['state','reward','closedBy']};
await expect(commit(officer,[badEnd]),403);
const end=write(path,{state:str('settling'),closedBy:str(officer)},'closedAt');
end.updateMask={fieldPaths:['state','closedBy']};
await expect(commit(officer,[end]),403);
// For the retired arrival feature, explicitly configure zero seat points and assert no balance changes.
await expect(commit(officer,[write('/clubPointSettings/meeting',{by:str(officer),host:num(0),attendee:num(0)},'at')]),200);
const closing=write('/clubMeetingJobs/close-round-'+sid,{by:str(officer),kind:str('closePoints'),sid:str('round-'+sid),host:num(0),attendee:num(0)},'due');
await expect(commit(officer,[end,closing]),200);await expect(commit(absent,[checkin(absent)]),403);
assert.deepEqual(await get(account),beforeAttendance);
await play(won,'2',0,403);
const absentAccount=await get('/pilotMemberPoints/'+absent);
runWorker();runWorker();assert.equal((await get(path)).state.stringValue,'archived');
assert.deepEqual(await get('/pilotMemberPoints/'+absent),absentAccount);
assert.deepEqual(await get(account),beforeAttendance);
assert.deepEqual(await get(path+'/arrivals/'+pilot),legacyEntry);
assert.equal((await get(seatPath)).status.stringValue,'已結束');
assert.equal(await visible(pilot),403);
await expect(call(pilot,seatPath),403);
assert.equal((await get(seatPath)).tables.arrayValue.values[0].mapValue.fields.image,undefined);
await expect(call('owner',guidePath),404);
await expect(call('owner',poolPath),404);
await expect(call('owner',priorSeat+'/guides/offers'),200);
assert.equal((await get(seatPath)).guideRev,undefined);
const roster=await readForms(officer,true);
await expect(call(officer,path+'/arrivals'),200);
const members=new Map([pilot,absent,officer,third,normal,'disabled'].map((uid,i)=>[uid,{name:'社員'+i,active:uid!=='disabled',eligible:uid!==normal}]));
const data=report(members,roster),event={title:'例會',starts:(await get(path)).starts.timestampValue};
assert.deepEqual(data.missing.map(m=>m.uid),[third,normal]);
const results=csv(event,data,'報名結果');
assert.ok(results.includes('山城,市集')&&results.includes("'=1+1")&&!results.includes(pilot));
assert.ok(results.includes('花磚物語；風聲')&&results.includes('阿瓦隆')&&results.includes('45～60'));
assert.throws(()=>csv(event,data,'簽到名單'),/未知的報表類型/);
console.log('通過兩套劇本、被動開桌、來源與時間、舊報名、跨帳號隔離及不合法欄位拒絕。');
assert.doesNotMatch(results,/補簽|簽到|幹部核對/);
assert.equal(csv(event,data,'未報名社員').split('\r\n').length,3);
// Archived corrections also stay disabled, even for authorized staff.
const late= (uid,by=officer,reason='核對歷史出席')=>[
 write(path+'/arrivals/'+uid,{actor:str(by),reason:str(reason)},'at'),
 write('/clubMeetingJobs/makeup-'+sid+'-'+uid,{kind:str('makeup'),by:str(by),sid:str(sid),uid:str(uid)},'due')];
const correction=late(absent);
await expect(commit(absent,late(absent,absent)),403);
await expect(commit(officer,late(third)),403);
await expect(commit(officer,late(pilot)),403);
await expect(commit(officer,late(absent,officer,'本人簽到')),403);
await expect(commit(officer,late(absent,officer,' 　')),403);
await expect(commit(officer,[correction[0]]),403);
await expect(commit(officer,[correction[1]]),403);
const wrong=late(absent);wrong[1].update.fields.reward=num(777);
await expect(commit(officer,wrong),403);
await expect(ownerPatch('/clubAccess/'+absent,{enabled:bool(false)}),200);
await expect(commit(officer,correction),403);
await expect(ownerPatch('/clubAccess/'+absent,{enabled:bool(true)}),200);
await expect(ownerPatch('/clubAccess/'+officer,{enabled:bool(false)}),200);
await expect(commit(officer,correction),403);
await expect(ownerPatch('/clubAccess/'+officer,{enabled:bool(true)}),200);
const simultaneous=await Promise.all([commit(officer,correction),commit(officer,correction)]);
assert.deepEqual(simultaneous.map(r=>r.status),[403,403]);
const legacyJob='/clubMeetingJobs/makeup-'+sid+'-'+absent;
await expect(ownerPatch(legacyJob,{kind:str('makeup'),sid:str(sid),uid:str(absent),by:str(officer),due:ts(now-1)}),200);
await expect(call(officer,'/clubMeetingJobs/makeup-'+sid+'-'+absent,'DELETE'),403);
const standby=await get('/pilotMemberPoints/'+absent),prior=await get(account);
runWorker();runWorker();
const updated=await get('/pilotMemberPoints/'+absent);
assert.deepEqual(updated,standby);
assert.deepEqual(await get(account),prior);
await expect(call('owner',path+'/arrivals/'+absent),404);
assert.equal((await get(path)).state.stringValue,'archived');
assert.equal((await get(head)).sid.stringValue,sid);
assert.equal((await get('/clubMeetingJobs/makeup-'+sid+'-'+absent)).due,undefined);
await expect(commit(officer,correction),403);
console.log('通過舊版寫入拒絕、停權、歷史紀錄保留、舊任務重試不通知與不發點。');
console.log('通過發布、每週提醒、名單、選位、跨桌、例會封存及報名資料匯出。');

// Deleting the form must never delete attendance, reverse a settlement or
// leave behind a live seat map or a future reminder for a cancelled round.
const removal=async(key,cancel=true)=>{
 const root='/clubMeetingRounds/'+key,r=await get(root);
 return [write(root,{...r,deletedBy:str(officer),...(cancel?{state:str('cancelled')}:{})},'deletedAt'),
   write('/clubMeetingJobs/remove-'+key,{kind:str('remove'),sid:str(key),by:str(officer)},'due')];
};
const archivedRemoval=await removal(sid,false),signedBefore=await get(path+'/arrivals/'+pilot);
await expect(commit(officer,[archivedRemoval[0]]),403);
await expect(commit(normal,archivedRemoval),403);
await expect(commit(officer,archivedRemoval),200);
runWorker();runWorker();
assert.equal((await get(path)).state.stringValue,'archived');
assert.equal((await get(seatPath)).status.stringValue,'已結束');
assert.deepEqual(await get(path+'/participants/'+pilot),{retained:bool(true)});
assert.deepEqual(await get(path+'/arrivals/'+pilot),signedBefore);
assert.deepEqual(await get(account),prior);
assert.deepEqual(await get('/pilotMemberPoints/'+absent),updated);

const newForm=async(key,scheduled=false)=>{
 const root='/clubMeetingRounds/'+key;
 const opens=scheduled?ts(Date.now()+3600000):round.opens;
 const body={...round,starts:{nullValue:null},opens};
 const pub={...first,sid:str(key),due:opens};
 await expect(commit(officer,[write(root,body,'at'),write('/clubMeetingJobs/'+key,pub)]),200);
 runWorker();
 assert.equal((await get(root)).state.stringValue,scheduled?'scheduled':'open');
 await expect(call('owner','/clubMeetingJobs/checkin-'+key),404);
 return root;
};
const key=id(),root=await newForm(key),boardPath='/meetingAdminPilot/round-'+key,alarm='/clubMeetingJobs/checkin-'+key;
const self=write(root+'/arrivals/'+pilot,{actor:str(pilot),reason:str('本人簽到')},'at');
await expect(commit(pilot,[write(root+'/participants/'+pilot,part(pilot).update.fields,'at')]),200);
await expect(commit(pilot,[self]),403);
await expect(commit(officer,[write(root,{...await get(root),state:str('closed')})]),200);
runWorker();
const pending=await get(boardPath),closedRound=await get(root);
assert.ok('nullValue' in pending.when);
await expect(commit(pilot,[self]),403);
const timed=(when,rev=2,opens=when-900000)=>[
 write(boardPath,{...pending,when:num(when),opens:num(opens),rev:num(rev)}),
 write(root,{...closedRound,starts:ts(when)}),
 write(alarm,{kind:str('checkin'),sid:str(key),due:ts(when)})];
const future=Date.now()+3600000,live=timed(future);
await expect(commit(officer,live),403);
await expect(commit(officer,[live[0]]),403);
await expect(commit(officer,[live[1]]),403);
await expect(commit(officer,live.slice(1)),403);
await expect(commit(officer,[live[0],live[1],timed(future-1)[2]]),403);
await expect(commit(officer,timed(future,2,future).slice(0,2)),403);
await expect(commit(pilot,live.slice(0,2)),403);
await expect(commit(officer,live.slice(0,2)),200);
await expect(commit(pilot,[self]),403);
const past=Date.now()-2000;
await expect(commit(officer,timed(past,3).slice(0,2)),200);
assert.equal(Date.parse((await get(root)).starts.timestampValue),past);
await expect(call('owner',alarm),404);
await expect(commit(pilot,[self]),403);
await expect(ownerPatch(root+'/arrivals/'+pilot,legacyEntry),200);
const sign=await get(root+'/arrivals/'+pilot);
const cancel=await removal(key);
await expect(commit(officer,cancel),403);
cancel.push({delete:base+head},{delete:base+boardPath});
await expect(commit(pilot,cancel),403);
await expect(commit(officer,cancel),200);
await expect(call('owner',head),404);
await expect(call('owner',boardPath),404);
await expect(commit(pilot,[self]),403);
runWorker();runWorker();
assert.equal((await get(root)).retainedAttendance.booleanValue,true);
await expect(call('owner',alarm),404);
await expect(call('owner',root+'/participants/'+pilot),404);
await expect(call('owner',boardPath+'/guides/offers'),404);
assert.deepEqual(await get(root+'/arrivals/'+pilot),sign);
assert.deepEqual(await get(account),prior);
for(const scheduled of [false,true]){
 const key=id(),p=await newForm(key,scheduled),reminder='/clubMeetingJobs/'+id();
 await expect(commit(officer,[write(reminder,{kind:str('remind'),sid:str(key),due:ts(Date.now()+7200000),weekly:bool(true),by:str(officer)})]),200);
 const deletion=await removal(key);
 if(!scheduled)deletion.push({delete:base+head});
 await expect(commit(officer,deletion),200);
 runWorker();runWorker();
 await expect(call('owner',p),404);
 assert.equal((await get(reminder)).due,undefined);
 assert.equal((await get('/clubMeetingJobs/'+key)).due,undefined);
}
console.log('通過改期、無提醒排程、取消各階段報名、保留既有歷史紀錄。');
const entryPath='/meetingGameLibrary/'+'a'.repeat(64);
const entry={name:str('桌遊測試'),key:str('桌遊測試'),how:str('玩法'),tip:str('攻略'),rev:num(1)};
const saveEntry=(fields={})=>[write(entryPath,{...entry,...fields},'at')];
await expect(commit(pilot,saveEntry()),403);
await expect(commit(normal,saveEntry()),403);
await expect(commit(officer,saveEntry({tip:str('長'.repeat(401))})),403);
await expect(commit(officer,saveEntry()),200);
await expect(call(pilot,entryPath),403);
await expect(call(officer,entryPath),200);
await expect(commit(officer,saveEntry()),403);
await expect(commit(officer,saveEntry({name:str('換成別款'),rev:num(2)})),403);
await expect(commit(officer,saveEntry({hidden:bool(true),rev:num(2)})),200);
await expect(commit(officer,saveEntry({hidden:bool(false),rev:num(3)})),200);
console.log('通過資料庫編輯、移除、復原、版本與角色限制。');
