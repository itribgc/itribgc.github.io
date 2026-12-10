export function listenMembers(db,render,onError){
 let users,roles;
 const emit=()=>{if(users&&roles)render(users.map(u=>({...u,role:roles.get(u.uid)})));};
 const stopUsers=db.collection('users').onSnapshot(s=>{
  users=s.docs.map(d=>({uid:d.id,name:d.data().displayName?.trim()||'尚未設定姓名'}));emit();
 },onError);
 const stopRoles=db.collection('clubRoles').onSnapshot(s=>{
  if(s.metadata.hasPendingWrites)return;
  roles=new Map(s.docs.map(d=>[d.id,d.data()]));emit();
 },onError);
 return ()=>{stopUsers();stopRoles();};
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
