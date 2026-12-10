import {conversation} from '../official-chat/conversation.mjs';
import {watchStaff} from './role.mjs';
const root=document.querySelector('#officer-inbox');
const states=['待處理','處理中','已結案'];
function inbox(db,user){
 root.innerHTML='<section class="inbox-panel" aria-labelledby="inbox-title"><h2 id="inbox-title">服務收件匣</h2><label>搜尋社員或最近訊息 <input type="search"></label><div class="tickets"></div></section><section class="case inbox-panel" aria-label="社員對話" hidden></section><p role="status"></p>';
 const search=root.querySelector('input'),tickets=root.querySelector('.tickets'),detail=root.querySelector('.case'),status=root.querySelector('[role=status]');
 let rows=[],names=new Map(),active=true,selected=null,closeChat=()=>{},stateSelect;
 function select(row){
  closeChat();selected=row.id;detail.replaceChildren();detail.hidden=false;
  const heading=document.createElement('h2');const memberName=names.get(row.id)||row.id;heading.textContent='社員對話 · '+memberName;detail.append(heading);
  const label=document.createElement('label');label.textContent='案件狀態 ';stateSelect=document.createElement('select');
  for(const s of states)stateSelect.add(new Option(s,s));label.append(stateSelect);detail.append(label);
  stateSelect.onchange=async e=>{
   const control=e.target,next=control.value,old=rows.find(r=>r.id===row.id)?.data().caseState||states[0];
   control.disabled=true;
   try{await db.runTransaction(async tx=>{
    const snap=await tx.get(row.ref);
    if((snap.data()?.caseState||states[0])!==old)throw Error('案件狀態已變更，請重新確認。');
    tx.update(row.ref,{caseState:next});
   });}catch{if(active&&selected===row.id){status.textContent='無法更新案件狀態，請確認最新狀態與權限。';draw();}}
   finally{control.disabled=false;}
  };
  const thread=document.createElement('section');thread.id='official-chat';detail.append(thread);
  closeChat=conversation(thread,db,user,row.id,{staff:true,memberName});
  draw();heading.scrollIntoView({block:'nearest'});
 }
 function draw(){
  if(!active)return;
  tickets.replaceChildren();
  for(const row of rows){
   const d=row.data(),name=names.get(row.id)||row.id,state=d.caseState||states[0];
   if(row.id===selected)stateSelect.value=state;
   if(!(name+' '+row.id+' '+d.lastText).toLowerCase().includes(search.value.trim().toLowerCase()))continue;
   const b=document.createElement('button');b.className='ticket';b.setAttribute('aria-pressed',String(selected===row.id));
   const lastMember=d.lastMode==='member'?d.lastId:d.lastMemberId;
   const unread=d.unreadMembers>0||(lastMember&&d.lastReadMemberId!==lastMember);
   b.textContent=name+' · '+state+' · '+(unread?'有未讀來訊':'無待讀來訊');
   const sub=document.createElement('small');sub.textContent=(d.lastAt?.toDate().toLocaleString('zh-TW',{timeZone:'Asia/Taipei'})||'')+'　'+d.lastText;
   b.append(sub);b.onclick=()=>select(row);tickets.append(b);
  }
  if(!tickets.childElementCount)tickets.textContent='沒有符合的對話。';
 }
 function denied(){if(active){cleanup();root.textContent='無法讀取收件匣，請確認現任幹部權限及網路。';}}
 const stopNames=db.collection('users').onSnapshot(s=>{if(!active)return;names=new Map(s.docs.map(d=>[d.id,d.data().displayName||d.id]));draw();},denied);
 const stopInbox=db.collection('officialChats').orderBy('lastAt','desc').onSnapshot(s=>{if(!active||s.metadata.hasPendingWrites)return;rows=s.docs;draw();},denied);
 function cleanup(){active=false;stopNames();stopInbox();closeChat();rows=[];names.clear();detail.replaceChildren();tickets.replaceChildren();}
 search.oninput=draw;return cleanup;
}
const preview=location.hostname==='127.0.0.1'&&window.chatPreview?.db.app.options.projectId==='demo-club-chat'?window.chatPreview:null;
let stopRole=()=>{},stopInbox=()=>{};
function auth(db,user){
 stopRole();stopInbox();stopInbox=()=>{};
 root.textContent='僅現任幹部及網站管理員可以使用。';
 stopRole=watchStaff(db,user,allowed=>{
  stopInbox();stopInbox=()=>{};root.textContent='僅現任幹部及網站管理員可以使用。';
  if(allowed)stopInbox=inbox(db,user);
 });
}
if(preview)auth(preview.db,preview.user);else firebase.auth().onAuthStateChanged(u=>auth(firebase.firestore(),u));
