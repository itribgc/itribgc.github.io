// Demo emulator only. Reuse the deployed worker with its local Firestore transport.
import assert from 'node:assert/strict';
import {id,member,seatTesters,patch,writer,write,grant,deny,read,raw,board,query,runtime as gas,checks} from './local.mjs';
import {prepareHosts,releaseText} from '../../meetings/rewards.mjs';
import {removeTable} from '../../meetings/model.mjs';

const [former,other]=Object.keys(seatTesters),staff='staff'+id().slice(0,6);
await Promise.all([member(staff,true),member(former),member(other)]);
const path=uid=>'pilotOfficialChats/'+uid;
const ref=uid=>path(uid)+'/messages/';
const audit=uid=>path(uid)+'/replyAudit/';
const queue=(m,uid,extra={})=>writer('clubMeetingJobs/hosts-'+m.id+'-'+m.rev,
 {...extra,kind:'hosts',by:uid,sid:m.id,rev:m.rev},['due']);
globalThis.firebase={firestore:{FieldValue:{serverTimestamp:()=>null}}};
const db={collection:p=>({doc:key=>({path:p+'/'+key,collection:name=>db.collection(p+'/'+key+'/'+name)})})};
async function save(m){
 m.rev++;
 const batch=[];
 const tx={get:async doc=>{const data=await read(doc.path);return {data:()=>data};},
  set:(doc,data)=>{delete data.due;batch.push(writer(doc.path,data,['due']));}};
 const stage=await prepareHosts(db,m,staff,tx);
 stage?.(tx);
 await grant(write(staff,writer('meetingAdminPilot/'+m.id,m),...batch),'commit settings');
 return raw('clubMeetingJobs/hosts-'+m.id+'-'+m.rev);
}
async function opened(){
 const m=board('board'+id(),former,other,staff);
 m.hostNoticeRevs={};
 m.places={[former]:{table:'A',seat:'1'}};
 await patch('meetingAdminPilot/'+m.id,m);
 gas.roundJob_(await save(m));
 assert.equal((await read(ref(former)+m.hostMail[former].mid)).table,0);
 return m;
}
async function withdraw(m){
 removeTable(m,'A');
 m.rev++;
 await grant(write(staff,writer('meetingAdminPilot/'+m.id,m)),'planning removes last table');
 const order=await save(m);
 assert(order);
 return order;
}
function direct(m,uid,as=staff){
 const mid=m.hostMail[former].mid,text=releaseText(mid);
 return write(as,writer(audit(uid)+mid,{senderUid:as,scheduled:true},['sentAt']),
  writer(ref(uid)+mid,{text,senderMode:'official',read:false,system:'host',board:m.id,rev:m.rev,table:-1},['sentAt']),
  writer(path(uid),{lastId:mid,lastText:text,lastMode:'official',lastMemberId:null},['lastAt']));
}
const m=await opened(),first=m.hostMail[former].mid,order=await withdraw(m);
const mid=m.hostMail[former].mid;
assert.equal(gas.opData_(order).removed[former],first);
await deny(direct(m,former,other),'member cannot send a release');
await deny(direct(m,other),'staff cannot redirect a release to another member');
await grant(direct(m,former),'staff release with receipt');
await deny(direct(m,former),'replay rejected');
gas.roundJob_(order);
assert.equal((await read('clubMeetingJobs/hosts-'+m.id+'-'+m.rev)).released,1);
assert.equal((await read(ref(former)+mid)).text,releaseText(first));
await grant(query(former,'/'+ref(former)+mid),'recipient reads their own cancellation');
await deny(query(other,'/'+ref(former)+mid),'another member cannot read cancellation');
await deny(query(former,'/'+audit(former)+mid),'audit remains staff-only');
assert.equal(await save(m),null);
const delayed=await opened(),pending=await withdraw(delayed);
assert.equal(await save(delayed),null);
gas.roundJob_(pending);
assert.equal((await read(ref(former)+delayed.hostMail[former].mid)).table,-1);
const stale=await opened(),table=stale.tables[0],outdated=await withdraw(stale);
const skipped=stale.hostMail[former].mid;
stale.tables=[table];stale.places[former]={table:'A',seat:'1'};
const replacement=await save(stale);
gas.roundJob_(outdated);
assert.equal(await read(ref(former)+skipped),null);
gas.roundJob_(replacement);
assert.equal((await read(ref(former)+stale.hostMail[former].mid)).table,0);
const forged=await opened(),sid=forged.id;
removeTable(forged,'A');
forged.rev++;
await grant(write(staff,writer('meetingAdminPilot/'+sid,forged)),'edit table before release test');
forged.rev++;
const wrong=first.slice(0,8)+gas.identifier_('release|'+sid+'|'+former+'|'+first).slice(0,12);
forged.hostMail[former]={mid:wrong,rev:forged.rev,removed:true};
const put=writer('meetingAdminPilot/'+sid,forged);
await deny(write(staff,put,queue(forged,staff,{ids:[wrong]})),'no unpaired notice for an empty board');
await deny(write(staff,put,queue(forged,staff,{ids:[wrong],removed:{[other]:first}})),'unrelated host is not in previous snapshot');
await grant(write(staff,put,queue(forged,staff,{ids:[wrong],removed:{[former]:first}})),'enqueue a mismatched previous receipt to check verification at delivery');
await deny(direct(forged,former),'a previous invitation from a different meeting cannot authorize a cancellation');
gas.roundJob_(await raw('clubMeetingJobs/hosts-'+sid+'-'+forged.rev));
assert.equal(await read(ref(former)+wrong),null);
console.log('Host cancellation, privacy, duplicate prevention, stale and invalid jobs passed. Firestore assertions:',checks);
