// Do not load the rehearsal or open its local store until Auth, annual
// enrollment and an admin-only Firestore *server* read all agree.
const root=document.getElementById('meeting-lab');
const auth=firebase.auth(),policy=window.BGCMemberLabPolicy,gate=window.BGCEnrollment;
const locked='例會測試室僅限網站管理員使用。';
let session,unwatch,unlisten,started=false;
function reset(text){
 session?.abort();
 session=null;
 delete root.dataset.open;
 root.replaceChildren();
 const state=document.createElement('p');state.setAttribute('role','status');
 state.textContent=text;root.append(state);
}
function allowed(user){
 return !!user&&!user.isAnonymous&&user.uid===policy?.ADMIN_UID&&auth.currentUser?.uid===user.uid&&
  gate?.ready(user.uid)&&gate.staff(user.uid)&&root.isConnected;
}
async function verify(){
 const user=auth.currentUser;
 if(!allowed(user)){reset(locked);return;}
 if(session)return;
 reset('正在確認管理員權限…');
 const controller=new AbortController(),{signal}=controller;
 session=controller;
 const active=()=>!signal.aborted&&allowed(user);
 try{
  const token=await user.getIdTokenResult();
  if(!active())return;
  if(!policy.isAllowed(user,token)){reset(locked);return;}
  const db=firebase.firestore();
  // roleAdmin() is the only reader of role events, even for an officer.
  // This reserved non-event ID cannot be a real role event. No data is used.
  const receipt=await db.collection('clubRoles').doc(user.uid).collection('events')
   .doc('meeting-lab-access').get({source:'server'});
  if(!active())return;
  if(receipt.metadata.fromCache||receipt.metadata.hasPendingWrites)throw Error('verification');
  const {mount}=await import('./lab.mjs?v=1');
  if(!active())return;
  // The only optional reference is the shared lending list (names only).
  // Never pass a Firebase handle, credentials or a real member list into the lab.
  let stock;
  const readStock=()=>{
   if(!active())return Promise.reject(Error('請重新驗證管理員身分。'));
   return stock??=import('../../meetings/club-stock.mjs?v=ops1')
    .then(module=>{if(!active())throw Error('已離開測試室');return module.readStock(db);})
    .catch(error=>{stock=null;throw error;});
  };
  await mount(root,{owner:user.uid,signal,active,readStock});
 }catch(error){
  if(signal.aborted)return;
  if(error.code==='permission-denied'){reset(locked);return;}
  reset('無法驗證權限或開啟本機資料。請確認網路及瀏覽器儲存權限後重試。');
  const retry=document.createElement('button');retry.type='button';retry.textContent='重新確認';retry.onclick=verify;
  root.append(retry);
 }
}
function attach(){
 if(started||!root.isConnected)return;
 started=true;
 if(!gate||!policy){reset(locked);return;}
 unwatch=gate.watch(verify);
 unlisten=auth.onAuthStateChanged(verify);
}
function detach(){
 started=false;unwatch?.();unlisten?.();reset(locked);
}
window.addEventListener('pagehide',detach);
window.addEventListener('pageshow',attach);
window.addEventListener('hy-push-state-load',()=>{if(!root.isConnected)detach();});
attach();
