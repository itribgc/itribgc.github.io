export function listenMembers(db,render,onError){
 let users,roles,names,live=true;
 const fallback=new Map();
 function emit(){
  if(!live||!users||!roles||!names)return;
  render(users.map(u=>{
   // Excel imports are keyed by the matched account, never by a mutable nickname.
   if(!names.has(u.uid)&&!fallback.has(u.uid)){
    fallback.set(u.uid,'');
    db.collection('memberNames').doc(u.uid).get({source:'server'}).then(doc=>{
     if(!live)return;
     const value=doc.data()?.realName?.trim();
     if(value){fallback.set(u.uid,value);emit();}
    }).catch(()=>{if(live){fallback.set(u.uid,'暫時無法讀取');emit();}});
   }
   return {...u,realName:names.get(u.uid)||fallback.get(u.uid)||'未登錄',role:roles.get(u.uid)};
  }));
 }
 const stopNames=db.collection('pilotMemberPoints').onSnapshot(s=>{
  names=new Map(s.docs.map(d=>[d.id,d.data().realName?.trim()]).filter(([,name])=>name));emit();
 },onError);
 const stopUsers=db.collection('users').onSnapshot(s=>{
  users=s.docs.map(d=>({uid:d.id,name:d.data().displayName?.trim()||'尚未設定 ID'}));emit();
 },onError);
 const stopRoles=db.collection('clubRoles').onSnapshot(s=>{
  if(s.metadata.hasPendingWrites)return;
  roles=new Map(s.docs.map(d=>[d.id,d.data()]));emit();
 },onError);
 return ()=>{live=false;stopUsers();stopRoles();stopNames();};
}

export async function changeRole(db,actor,member,active,year){
 const role=db.collection('clubRoles').doc(member.uid),event=role.collection('events').doc();
 await db.runTransaction(async tx=>{
  const previous=(await tx.get(role)).data();
  if((previous?.revision??0)!==(member.role?.revision??0))throw Error('名單已變更，請核對最新狀態後重試。');
  const data={active,year,revision:(previous?.revision??0)+1,by:actor,lastEvent:event.id,at:firebase.firestore.FieldValue.serverTimestamp()};
  tx.set(role,data);tx.set(event,data);
 });
}
