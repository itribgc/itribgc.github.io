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
 const games=t.games.map(g=>typeof g==='string'?g:g.name).filter(Boolean).join('、');
 const signature=JSON.stringify([m.id,t.host,day,games,t.capacity]);
 return {day,games,signature};
}
export async function hostId(m,t){
 const {day,signature}=hostInfo(m,t);
 const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(signature));
 return day.replaceAll('-','')+Array.from(new Uint8Array(hash).slice(0,6),n=>n.toString(16).padStart(2,'0')).join('');
}
export function hostText(m,t,name){
 const {day,games}=hostInfo(m,t);
 return '本週例會('+day.slice(5).replace('-','/')+')就麻煩 '+name+' 開桌，'+games+'，預計人數 '+t.capacity+' 人，謝謝。';
}
export async function scheduleHosts(tx,db,m,by){
 if(m?.status==='已結束'||!m?.when||!activeHosts(m).length)return;
 tx.set(db.collection('clubMeetingJobs').doc('hosts-'+m.id+'-'+m.rev),
  {kind:'hosts',sid:m.id,by,rev:m.rev,ids:await Promise.all(activeHosts(m).map(t=>hostId(m,t))),due:timestamp()});
}

// An immediate write and the durable worker share the same message ID. A saved board
// remains valid if the tab closes or the network drops before the chat commit.
export async function notifyHosts(db,m,by){
 if(!m?.when||m.status==='已結束')return;
 const hosts=activeHosts(m);
 const results=await Promise.allSettled(hosts.map(async t=>{
  const uid=t.host,mid=await hostId(m,t),chat=db.collection('pilotOfficialChats').doc(uid);
  const message=chat.collection('messages').doc(mid);
  return db.runTransaction(async tx=>{
   if((await tx.get(message)).exists)return;
   const [previous,person,book]=await Promise.all([tx.get(chat),tx.get(db.collection('memberNames').doc(uid)),tx.get(db.collection('pilotMemberPoints').doc(uid))]);
   const name=person.data()?.realName||book.data()?.realName||m.roster[uid];
   const text=hostText(m,t,name),now=timestamp(),old=previous.data();
   const lastMemberId=old?.lastMode==='member'?old.lastId:old?.lastMemberId??null;
   tx.set(chat.collection('replyAudit').doc(mid),{senderUid:by,scheduled:true,sentAt:now});
   tx.set(message,{text,senderMode:'official',read:false,sentAt:now,system:'host',board:m.id,rev:m.rev,table:m.tables.indexOf(t)});
   tx.set(chat,{lastId:mid,lastText:text,lastMode:'official',lastAt:now,lastMemberId},{merge:true});
  });
 }));
 return results.every(r=>r.status==='fulfilled');
}
