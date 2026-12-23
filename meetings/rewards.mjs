import {checkMeetingSize} from './table-info.mjs?v=games1';
export const defaultRates=Object.freeze({host:4,attendee:1});
export const ratesRef=db=>db.collection('clubPointSettings').doc('meeting');
export const leaveRef=(db,id)=>db.collection('clubMeetingLeave').doc(id);
export const closeRef=(db,id)=>db.collection('clubMeetingJobs').doc('close-'+id);
const timestamp=()=>firebase.firestore.FieldValue.serverTimestamp();
export function rate(value){
 if(!/^\d{1,6}$/.test(String(value)))throw Error('請輸入 0 到 999999 的整數點數。');
 return Number(value);
}
export const activeHosts=m=>m.tables.filter(t=>!t.closed&&t.host&&t.games?.length&&m.places[t.host]?.table===t.id&&
 String(m.places[t.host]?.seat)==='1'&&Object.hasOwn(m.roster,t.host));
export function seatedRoles(m,leave=[]){
 const absent=new Set(leave),result=new Map();
 for(const [uid,p] of Object.entries(m.places||{})){
  if(uid.startsWith('~guest~')||absent.has(uid)||!Object.hasOwn(m.roster,uid))continue;
  const t=m.tables.find(t=>t.id===p.table&&!t.closed);
  if(!t||!Number.isInteger(+p.seat)||+p.seat<1||+p.seat>t.capacity||t.locked?.includes(String(p.seat)))continue;
  result.set(uid,t.host===uid&&+p.seat===1?'host':'attendee');
 }
 return result;
}
// Freeze the settings in the same transaction that locks seat changes.
// The trusted worker resolves the final seats and attendance exceptions, never client deltas.
export async function prepareClosing(tx,db,id,uid){
 const data=(await tx.get(ratesRef(db))).data()||defaultRates;
 const order={kind:'closePoints',sid:id,by:uid,host:rate(data.host),attendee:rate(data.attendee),due:timestamp()};
 return ()=>tx.set(closeRef(db,id),order);
}
export async function closeRegistration(db,ref,user){
 await db.runTransaction(async tx=>{
  const r=(await tx.get(ref)).data();
  if(!r||r.deletedAt||!['open','closed'].includes(r.state))throw Error('例會狀態已更新，請重新查詢。');
  if(r.seatingId){
   const board=(await tx.get(db.collection('meetingAdminPilot').doc(r.seatingId))).data();
   if(!board||board.registrationId!==ref.id||board.status==='已結束')throw Error('例會或選位狀態已變更。');
   (await prepareClosing(tx,db,r.seatingId,user.uid))();
  }
  tx.update(ref,{state:'settling',closedBy:user.uid,closedAt:timestamp()});
 });
}
function hostInfo(m,t){
 const day=new Date(m.when+8*3600000).toISOString().slice(0,10);
 const names=t.games.map(g=>typeof g==='string'?g:g.name).filter(Boolean);
 return {day,games:names.join('、'),names:names.map(n=>n.trim()).sort()};
}
async function fingerprint(value){
 const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value));
 return Array.from(new Uint8Array(hash).slice(0,10),n=>n.toString(16).padStart(2,'0')).join('');
}
// Keep in sync with opHostInfo_. Neither table order nor a seat change affects the assignment.
async function hostKey(m,t){
 const {day,names}=hostInfo(m,t);
 return fingerprint(JSON.stringify([m.id,t.host,day,names,t.capacity]));
}
async function messageId(m,t,key,version){
 const {day,games}=hostInfo(m,t);
 // Version zero represents an assignment already queued by the previous site.
 const value=version?'host|'+key+'|'+version:JSON.stringify([m.id,t.host,day,games,t.capacity]);
 return day.replaceAll('-','')+(await fingerprint(value)).slice(0,12);
}
export async function hostId(m,t){
 const key=await hostKey(m,t);
 return messageId(m,t,key,m.hostNoticeRevs?.[key]);
}
export function hostText(m,t,name){
 const {day,games}=hostInfo(m,t);
 return '本週例會('+day.slice(5).replace('-','/')+')就麻煩 '+name+' 開桌，'+games+'，預計人數 '+t.capacity+' 人，謝謝。';
}
// Read only this meeting on the first save after migration. The last legacy job
// contained every host. Earlier versions must not suppress a later change back.
async function legacyAssignments(db,m){
 const jobs=await db.collection('clubMeetingJobs').where('sid','==',m.id).get({source:'server'});
 let last;
 for(const doc of jobs.docs){
  const job=doc.data();
  if(job.kind==='hosts'&&job.rev<m.rev&&(!last||last.rev<job.rev))last=job;
 }
 return new Set(last?.ids||[]);
}

// The settings and table editors commit separately. Bootstrap the last assignment
// before an edit removes the only remaining reference to its original host.
export async function rememberHosts(m){
 if(m.hostMail||!m.when||m.status==='已結束')return;
 const pairs=await Promise.all(activeHosts(m).map(async t=>[t.host,{mid:await hostId(m,t)}]));
 m.hostMail=Object.fromEntries(pairs);
}
export function releaseText(mid){
 const date=mid.slice(4,6)+'/'+mid.slice(6,8);
 return '原訂 '+date+' 的例會開桌安排已調整，這次例會你不用開桌了，謝謝你的支援！';
}
const messagesFor=(db,uid)=>db.collection('pilotOfficialChats').doc(uid).collection('messages');
async function deliveredAssignment(tx,db,m,uid,entry){
 // An undelivered invitation must not be followed by a confusing cancellation.
 // A fast second edit can supersede an update that is still in the worker queue.
 for(const mid of [entry.mid,entry.confirmed]){
  if(!mid)continue;
  const msg=(await tx.get(messagesFor(db,uid).doc(mid))).data();
  if(msg?.system==='host'&&msg.board===m.id&&msg.table>=0&&msg.rev<m.rev)return mid;
 }
 return null;
}

// Only a settings save advances this snapshot. Assignments, withdrawals and
// the job are committed together. Reassigning a host invalidates older retries.
export async function prepareHosts(db,m,by,tx){
 if(m.status==='已結束'||!m.when)return;
 const tables=activeHosts(m),previous=m.hostNoticeRevs;
 const legacy=!previous&&tables.length?await legacyAssignments(db,m):null;
 const revisions={},ids=[],removed={},mail={...m.hostMail};
 for(const t of tables){
  const key=await hostKey(m,t),old=mail[t.host];
  if(previous&&Object.hasOwn(previous,key))revisions[key]=previous[key];
  else if(legacy&&legacy.has(await messageId(m,t,key,0)))revisions[key]=0;
  else revisions[key]=m.rev;
  if(revisions[key]!==m.rev&&old&&!old.removed)continue;
  const mid=await messageId(m,t,key,revisions[key]);
  const entry={mid,rev:revisions[key]};
  if(revisions[key]===m.rev){
   ids.push(mid);
   if(old&&!old.removed){
    const confirmed=await deliveredAssignment(tx,db,m,t.host,old);
    if(confirmed)entry.confirmed=confirmed;
   }
  }
  mail[t.host]=entry;
 }
 // A temporarily closed table still has its host. Moving a host to another
 // table in the same plan must never send them a release.
 const assigned=new Set(m.tables.map(t=>t.host));
 for(const [uid,entry] of Object.entries(mail)){
  if(entry.removed||assigned.has(uid))continue;
  const prior=await deliveredAssignment(tx,db,m,uid,entry);
  if(!prior){delete mail[uid];continue;}
  const mid=prior.slice(0,8)+(await fingerprint('release|'+m.id+'|'+uid+'|'+prior)).slice(0,12);
  removed[uid]=prior;
  mail[uid]={mid,rev:m.rev,removed:true};
  ids.push(mid);
 }
 m.hostNoticeRevs=revisions;
 m.hostMail=mail;
 checkMeetingSize(m);
 if(!ids.length)return;
 const job=db.collection('clubMeetingJobs').doc('hosts-'+m.id+'-'+m.rev);
 const extra=Object.keys(removed).length?{removed}:{};
 return batch=>batch.set(job,{kind:'hosts',sid:m.id,by,rev:m.rev,ids,...extra,due:timestamp()});
}

// An older cached store module imports this name until its next refresh.
export async function scheduleHosts(tx,db,m,by){
 const queue=await prepareHosts(db,m,by,tx);
 if(queue)queue(tx);
}

// An immediate write and the durable worker share the same message ID. A saved board
// remains valid if the tab closes or the network drops before the chat commit.
export async function notifyHosts(db,m,by){
 if(!m?.when||m.status==='已結束')return;
 const hosts=activeHosts(m);
 const changed=hosts.filter(t=>m.hostMail?.[t.host]?.rev===m.rev);
 const letters=changed.map(t=>({uid:t.host,t}));
 for(const [uid,entry] of Object.entries(m.hostMail||{})){
  if(entry.removed&&entry.rev===m.rev)letters.push({uid});
 }
 const results=await Promise.allSettled(letters.map(async ({uid,t})=>{
  const {mid}=m.hostMail[uid],chat=db.collection('pilotOfficialChats').doc(uid);
  const message=chat.collection('messages').doc(mid);
  return db.runTransaction(async tx=>{
   if((await tx.get(message)).exists)return;
   const old=(await tx.get(chat)).data(),now=timestamp();
   let text;
   if(t){
    const [person,book]=await Promise.all([tx.get(db.collection('memberNames').doc(uid)),tx.get(db.collection('pilotMemberPoints').doc(uid))]);
    text=hostText(m,t,person.data()?.realName||book.data()?.realName||m.roster[uid]);
   }else text=releaseText(mid);
   const lastMemberId=old?.lastMode==='member'?old.lastId:old?.lastMemberId??null;
   tx.set(chat.collection('replyAudit').doc(mid),{senderUid:by,scheduled:true,sentAt:now});
   tx.set(message,{text,senderMode:'official',read:false,sentAt:now,system:'host',board:m.id,rev:m.rev,table:t?m.tables.indexOf(t):-1});
   tx.set(chat,{lastId:mid,lastText:text,lastMode:'official',lastAt:now,lastMemberId},{merge:true});
  });
 }));
 const sent=results.slice(0,changed.length).filter(r=>r.status==='fulfilled').length;
 const released=results.slice(changed.length).filter(r=>r.status==='fulfilled').length;
 return {sent,released,pending:letters.length-sent-released,unchanged:hosts.length-changed.length};
}
