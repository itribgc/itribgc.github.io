// Isolated Firestore only. These scenarios never change an existing club meeting.
import assert from 'node:assert/strict';
import {base,call,commit,id,port,project,seedMember,str} from '../chat/emulator.mjs';
import {seatTesters} from '../../meetings/config.mjs';
import {participant} from '../../registrations/reports.mjs';
import {guestKey,guestStatus} from '../../registrations/guest.mjs';

assert.ok(port>=8381&&port<=8385&&project==='demo-club-chat');
const [member,other,third]=Object.keys(seatTesters);
const officer='staff'+id(),sid=id(),meeting='round-'+sid,now=Date.now();
const r='/clubMeetingRounds/'+sid,b='/meetingAdminPilot/'+meeting;
const entry=uid=>r+'/participants/'+uid;
const fields=o=>Object.fromEntries(Object.entries(o).map(([k,v])=>[k,encode(v)]));
function encode(v){
  if(v instanceof Date)return {timestampValue:v.toISOString()};
  if(Array.isArray(v))return {arrayValue:{values:v.map(encode)}};
  if(typeof v==='string')return str(v);
  if(typeof v==='number')return {integerValue:String(v)};
  if(typeof v==='boolean')return {booleanValue:v};
  return {mapValue:{fields:fields(v)}};
}
async function check(promise,status){
  const result=await promise;
  assert.equal(result.status,status,(await result.text()).slice(0,240));
}
const put=(path,data)=>check(call('owner',path,'PATCH',{fields:fields(data)}),200);
const raw=async path=>(await call('owner',path)).json();
const read=async uid=>participant(await raw(entry(uid)));
const profile={choice:'不開桌',guest:true,plans:[],notes:'保留原報名'};
const write=(path,values,fieldPath='at')=>({update:{name:base+path,fields:fields(values)},updateTransforms:[{fieldPath,setToServerValue:'REQUEST_TIME'}]});
const register=(uid,extra={})=>commit(uid,[write(entry(uid),{...profile,...extra})]);
const verdict=(uid,status='approved',name,by=officer)=>{
  const decision={guestDecision:{status,by},...(name?{guestName:name}:{})};
  return {...write(entry(uid),decision,'guestDecision.at'),updateMask:{fieldPaths:Object.keys(decision)}};
};
const round={title:'攜伴測試例會',state:'open',opens:new Date(now-90000),deadline:new Date(now+86400000),
  starts:new Date(now+90000000),reward:3,by:officer,at:new Date(now-90000)};
const names={[member]:'松果',[other]:'山雀',[third]:'小樹',[officer]:'白貓'};
for(const [uid,name] of Object.entries(names))await seedMember(uid,name,true);
await put('/clubRoles/'+officer,{active:true});
await put(r,round);
await put('/clubMeetingState/current',{sid,publishedAt:new Date(now-80000)});
await check(register(member),200); // An old page can still submit without a name.
await check(register(other,{guest:false}),200);
const first=await read(member);
assert.equal(guestStatus(first),'姓名待補');
await check(register(third,{guestName:'  '}),403);
await check(register(third,{guestName:'訪客',guest:false}),403);
await check(register(third,{guestName:'訪客',guestDecision:{status:'approved'}}),403);
await check(call(other,entry(member)),403);
await check(commit(officer,[verdict(member)]),403);
await check(commit(member,[verdict(member,'approved','訪客',member)]),403);
await check(commit(officer,[verdict(other,'approved','訪客')]),403);
await check(commit(officer,[verdict(member,'approved','訪客',other)]),403);
await check(register(third),200);
await check(commit(officer,[verdict(third,'approved','朋友丙')]),200);
await check(register(third),403); // No stale nameless overwrite.
await check(register(third,{guestName:'朋友丙'}),403); // A client cannot strip a decision by saving the same name.
await check(register(third,{guest:false}),200);
assert.equal((await read(third)).guestDecision,null);
await check(call(third,entry(third),'DELETE'),200);
console.log('通過舊版報名、幹部補名、撤回攜伴、拒絕偽造審核與跨社員讀取。');

const roster={[member]:names[member],[other]:names[other]};
const table={id:'a',name:'第 1 桌',games:['阿瓦隆'],chairs:6,capacity:6,order:1,locked:['6'],holds:{5:other},host:'',closed:false};
async function close(titles=table.games,attendees=roster){
  await put(b,{id:meeting,registrationId:sid,rev:1,name:round.title,when:now+3600000,location:'測試教室',opens:now-2000,
    status:'開放選位',pilotSeats:true,roster:attendees,cancel:true,swap:true,untilEnded:true,seatReaders:Object.keys(attendees),places:{},tables:[table]});
  await put(b+'/guides/offers',{titles});
  await put(r,{...round,state:'closed',deadline:new Date(now-1000),starts:new Date(now+3600000),seatingId:meeting,gamePoolReady:true});
  await put('/clubMeetingState/seating',{sid:meeting,registrationId:sid,at:new Date(now),rev:1,by:officer});
}
const seat=n=>encode({table:'a',seat:String(n)});
const places=async()=>(await raw(b)).fields.places.mapValue.fields||{};
async function move(person,who,n,extra={}){
  const board=(await raw(b)).fields;
  const old=board.places.mapValue.fields||{};
  const update={...old,...extra,[who]:seat(n)};
  const data={...board,rev:encode(Number(board.rev.integerValue)+1),places:{mapValue:{fields:update}},
    sourceIndex:encode(who in old?0:-1),targetIndex:encode(0)};
  return commit(person,[{update:{name:base+b,fields:data}}]);
}
const key=guestKey(member);
if(!process.argv.includes('--browser')){
  await check(register(member,{guestName:'朋友甲'}),200);
  await close();
  await check(move(member,key,2),403);
  await check(register(member,{guestName:'朋友乙'}),403);
  await check(commit(officer,[verdict(member)]),200);
  assert.equal((await read(member)).created,first.created);
  await check(move(member,key,6),403);
  await check(move(member,key,5),403);
  await check(move(member,key,2,{[member]:seat(1)}),403);
  await check(move(other,key,1),403);
  await check(move(member,guestKey(other),2),403);
  await check(move(other,guestKey(other),2),403);
  await check(move(member,member,1),200);
  await check(move(member,key,1),403);
  const race=await Promise.all([move(member,key,2),move(other,other,2)]);
  assert.deepEqual(race.map(v=>v.status).sort(),[200,403]);
  const winners=Object.keys(await places());
  assert.ok(winners.includes(member)&&winners.length===2);
  await check(move(member,key,3),200);
  await check(move(member,member,3),403);
  await check(move(member,key,4),200);
  await check(commit(officer,[verdict(member,'rejected')]),403);
  await check(move(member,guestKey(key),2),403);
  assert.ok(!JSON.stringify(await raw(b)).includes('朋友甲'));
  await put('/clubAccess/'+member,{enabled:false});
  await check(move(member,key,3),403);
  await put('/clubAccess/'+member,{enabled:true});
  await put('/clubMeetingState/current',{sid:id()});
  await check(move(member,key,3),403);
  console.log('通過截止後審核、切換及搶位、拒絕跨帳號代選、超額、鎖定、保留、停權與舊場次。');
  // A host can choose a guest seat while their own chair remains fixed.
  await put('/clubMeetingState/current',{sid});
  await put(r,round);
  await put('/clubAccess/'+officer,{enabled:true});
  const plan={own:'阿瓦隆',borrowed:'',club:'',minimum:5,maximum:8,minutes:60,minutesMax:90};
  await check(register(officer,{guestName:'朋友丁',choice:'主動開桌',plans:[plan,{...plan,own:'花磚物語'}]}),200);
  await check(commit(officer,[verdict(officer)]),200);
  roster[officer]=names[officer];
  table.host=officer;
  await close();
  const board=(await raw(b)).fields;
  board.places=encode({[officer]:{table:'a',seat:'1'}});
  await check(call('owner',b,'PATCH',{fields:board}),200);
  await check(move(officer,guestKey(officer),2),200);
  await check(move(officer,guestKey(officer),3),200);
  assert.equal((await places())[officer].mapValue.fields.seat.stringValue,'1');
  await check(move(member,key,1),403);
  console.log('通過幹部主動開桌雙劇本、桌長保留席及代朋友選位和換位。');
}
export {member,other,third,officer,first,sid,meeting,names,close,read,places,check,move,key,seat,verdict};
