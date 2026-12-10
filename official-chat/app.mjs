const root=document.querySelector('#official-chat'),limit=25;
const date=new Intl.DateTimeFormat('zh-TW',{dateStyle:'short',timeStyle:'short',timeZone:'Asia/Taipei'});
let stop=()=>{},epoch=0;

function openChat(db,user){
 stop();const session=++epoch;
 if(!user||user.isAnonymous){
  root.innerHTML='<p>請先登入社員帳號。</p><a href="/login/">社員登入</a>';stop=()=>{};return;
 }
 root.innerHTML='<p>這是你與官方幹部群的私人對話。</p><button id="older" hidden>載入更早的 25 則</button><ol aria-label="訊息"></ol><p role="status">讀取中…</p><form><label>訊息<textarea required maxlength="2000" rows="3"></textarea></label><button>送出訊息</button></form><p role="alert"></p>';
 const find=s=>root.querySelector(s),list=find('ol'),older=find('#older'),status=find('[role=status]'),error=find('[role=alert]'),form=find('form'),input=find('textarea'),send=find('form button');
 const chat=db.collection('officialChats').doc(user.uid),messages=chat.collection('messages'),query=messages.orderBy('sentAt','desc');
 let docs=[],more=false,loading=false,pending=null,windowIds=new Set(),version=0;
 const current=()=>epoch===session;
 const unread=new Map(),writing=new Set(),confirmed=new Set();
 const foreground=()=>current()&&document.visibilityState==='visible'&&document.hasFocus();
 async function acknowledge(snap){
  if(!foreground()||writing.has(snap.id)||confirmed.has(snap.id))return;
  writing.add(snap.id);
  try{
   await db.runTransaction(async tx=>{
    const doc=await tx.get(snap.ref);
    if(!current()||!doc.exists)return;
    if(doc.data().senderMode==='official'&&!doc.data().read)tx.update(snap.ref,{read:true});
   });
   if(current()){confirmed.add(snap.id);render();}
  }catch{if(current())error.textContent='已讀狀態尚未同步，恢復連線或返回聊天室後會再試。';}
  finally{writing.delete(snap.id);}
 }
 const observer=new IntersectionObserver(entries=>{
  for(const entry of entries){
   const snap=unread.get(entry.target);
   if(snap&&entry.isIntersecting&&entry.intersectionRect.height>0&&entry.intersectionRect.width>0)acknowledge(snap);
  }
 });
 function observeAgain(){
  observer.disconnect();
  if(foreground())for(const row of unread.keys())observer.observe(row);
 }
 document.addEventListener('visibilitychange',observeAgain);
 window.addEventListener('focus',observeAgain);
 window.addEventListener('online',observeAgain);
 function render(){
  observer.disconnect();unread.clear();list.replaceChildren();
  for(const snap of [...docs].reverse()){
   const m=snap.data(),mine=m.senderMode==='member',li=document.createElement('li');
   if(mine)li.className='mine';
   const who=document.createElement('strong'),p=document.createElement('p'),meta=document.createElement('small');
   who.textContent=mine?'我':'官方幹部群';p.textContent=m.text;
   meta.textContent=date.format(m.sentAt.toDate())+'（臺灣時間） · '+(m.read||confirmed.has(snap.id)?'已讀':'未讀');
   li.append(who,p,meta);
   if(m.senderMode==='official'&&!m.read&&!confirmed.has(snap.id)){
    unread.set(li,snap);observer.observe(li);
   }
   list.append(li);
  }
  older.hidden=!more;older.disabled=loading;
  status.textContent=docs.length?'已顯示 '+docs.length+' 則訊息':'尚無訊息，可以開始對話。';
 }
 const unsubscribe=query.limit(limit).onSnapshot(s=>{
  if(!current()||s.metadata.hasPendingWrites)return;
  const live=s.docs,newIds=new Set(live.map(d=>d.id));
  // A disconnected window may miss more than one page. Restart the cursor at the known window.
  if(!docs.length||!live.some(d=>windowIds.has(d.id))){docs=live;more=live.length===limit;version++;}
  else docs=[...live,...docs.filter(d=>!newIds.has(d.id))];
  windowIds=newIds;render();
 },()=>{if(current()){++epoch;docs=[];root.textContent='無法讀取個人對話，請確認社員資格與網路後重新整理。';}});
 older.onclick=async()=>{
  if(loading||!more)return;
  const cursor=docs.at(-1),start=version;loading=true;older.disabled=true;
  try{const s=await query.startAfter(cursor).limit(limit).get({source:'server'});
   if(current()&&start===version){const ids=new Set(docs.map(d=>d.id));docs.push(...s.docs.filter(d=>!ids.has(d.id)));more=s.size===limit;}
  }catch{if(current())error.textContent='無法載入歷史訊息，請再試一次。';}
  finally{loading=false;if(current())render();}
 };
 form.onsubmit=async e=>{
  e.preventDefault();const text=input.value.trim();if(!text||send.disabled)return;
  if(!pending||pending.text!==text)pending={text,ref:messages.doc()};
  const ref=pending.ref;send.disabled=true;input.readOnly=true;error.textContent='';
  try{
   await db.runTransaction(async tx=>{
    if((await tx.get(ref)).exists)return;
    const now=firebase.firestore.FieldValue.serverTimestamp();
    tx.set(ref,{text,senderUid:user.uid,senderMode:'member',sentAt:now,read:false});
    tx.set(chat,{lastId:ref.id,lastText:text,lastMode:'member',lastAt:now},{merge:true});
   });
   if(current()){input.value='';pending=null;}
  }catch{if(current())error.textContent='訊息未確認送達。保留原文再按送出即可重試。';}
  finally{if(current()){send.disabled=false;input.readOnly=false;}}
 };
 stop=()=>{
  unsubscribe();observer.disconnect();unread.clear();
  document.removeEventListener('visibilitychange',observeAgain);
  window.removeEventListener('focus',observeAgain);
  window.removeEventListener('online',observeAgain);
 };
}
const preview=window.chatPreview;
if(location.hostname==='127.0.0.1'&&preview?.db.app.options.projectId==='demo-club-chat')openChat(preview.db,preview.user);
else firebase.auth().onAuthStateChanged(u=>openChat(firebase.firestore(),u));
