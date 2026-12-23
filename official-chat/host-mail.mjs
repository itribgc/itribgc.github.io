import {taipeiTime} from '../assets/js/club-csv.mjs?v=ops1';
import {officialPortrait} from '../cabin/community.mjs?v=ops1';

export function watchHostMail(db,uid,show){
 const query=db.collection('pilotOfficialChats').doc(uid).collection('messages')
  .where('system','==','host').orderBy(firebase.firestore.FieldPath.documentId(),'desc').limit(25);
 return query.onSnapshot({includeMetadataChanges:true},snap=>{
  if(!snap.metadata.fromCache&&!snap.metadata.hasPendingWrites)show(snap.docs);
 },()=>show([]));
}
// Pilot members have access only to their own table assignments, never the staff inbox.
export function hostMail(root,db,uid){
 return watchHostMail(db,uid,docs=>{
  root.replaceChildren();
  const p=document.createElement('p');
  p.textContent=docs.length?'桌長通知 · 由守夜人-官方自動傳送':'目前沒有桌長通知。';
  root.append(p);
  const list=document.createElement('ol');root.append(list);
  for(const d of docs.slice().sort((a,b)=>b.data().sentAt.toMillis()-a.data().sentAt.toMillis())){
   const msg=d.data(),li=document.createElement('li'),who=document.createElement('strong'),text=document.createElement('p'),at=document.createElement('small');
   who.append(...officialPortrait());text.textContent=msg.text;at.textContent=taipeiTime(msg.sentAt);
   li.append(who,text,at);list.append(li);
   if(!msg.read&&!document.hidden)d.ref.update({read:true}).catch(()=>{});
  }
 });
}
