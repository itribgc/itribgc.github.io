import {conversation} from '../official-chat/conversation.mjs?v=20261218r';
import {memberRealName} from '../cabin/community.mjs?v=20261218r';
import {watchStaff} from './role.mjs?v=2';
import {broadcastCenter} from './broadcasts.mjs?v=20261218r';
const root=document.querySelector('#officer-inbox');
function inbox(db,user){
 root.innerHTML='<section class="broadcasts inbox-panel"></section><section class="inbox-panel" aria-labelledby="inbox-title"><h2 id="inbox-title">服務收件匣</h2><label>搜尋社員或最近訊息 <input type="search"></label><div class="tickets"></div></section><section class="case inbox-panel" aria-label="社員對話" hidden></section>';
 const stopBroadcasts=broadcastCenter(root.querySelector('.broadcasts'),db,user);
 const search=root.querySelector('input[type="search"]'),tickets=root.querySelector('.tickets'),detail=root.querySelector('.case');
 let rows=[],names=new Map(),active=true,selected=null,closeChat=()=>{};
 let target=new URLSearchParams(location.search).get('member'),nameVersion=0;
 function openTarget(){
  if(!target||!names.has(target))return;
  const row=rows.find(item=>item.id===target);
  if(row){target=null;select(row);}
 }
 function select(row){
  closeChat();selected=row.id;detail.replaceChildren();detail.hidden=false;
  const heading=document.createElement('h2');const memberName=names.get(row.id)||'本名待補';heading.textContent='社員對話 · '+memberName;detail.append(heading);
  const thread=document.createElement('section');thread.id='official-chat';detail.append(thread);
  closeChat=conversation(thread,db,user,row.id,{staff:true,memberName});
  draw();heading.scrollIntoView({block:'nearest'});
 }
 function draw(){
  if(!active)return;
  tickets.replaceChildren();
  for(const row of rows){
   const d=row.data(),name=names.get(row.id)||'本名待補';
   if(!(name+' '+d.lastText).toLowerCase().includes(search.value.trim().toLowerCase()))continue;
   const b=document.createElement('button');b.className='ticket';b.setAttribute('aria-pressed',String(selected===row.id));
   const portrait=document.createElement('night-author'),identity=document.createElement('span');
   identity.className='member-id';portrait.dataset.uid=row.id;portrait.dataset.faceOnly='';
   identity.append(portrait,document.createTextNode(name));b.append(identity);
   if(Number.isSafeInteger(d.unreadMembers)&&d.unreadMembers>0){
    const badge=document.createElement('span');
    badge.className='unread-badge';
    badge.textContent=String(d.unreadMembers);
    badge.setAttribute('aria-hidden','true');
    b.append(badge);
    b.setAttribute('aria-label',name+'，'+d.unreadMembers+' 則未讀來訊，'+d.lastText);
   }
   const sub=document.createElement('small');sub.textContent=(d.lastAt?.toDate().toLocaleString('zh-TW',{timeZone:'Asia/Taipei'})||'')+'　'+d.lastText;
   b.append(sub);b.onclick=()=>{target=null;select(row);};tickets.append(b);
  }
  if(!tickets.childElementCount)tickets.textContent='沒有符合的對話。';
 }
 function denied(){if(active){cleanup();root.textContent='無法讀取收件匣，請確認現任幹部權限及網路。';}}
 const stopInbox=db.collection('pilotOfficialChats').orderBy('lastAt','desc').onSnapshot({includeMetadataChanges:true},async s=>{
  if(!active||s.metadata.hasPendingWrites||s.metadata.fromCache)return;
  const request=++nameVersion;
  const next=new Map(await Promise.all(s.docs.map(async row=>[row.id,names.get(row.id)||
    await memberRealName(db,row.id).catch(()=>'本名待補')])));
  if(!active||request!==nameVersion)return;
  names=next;rows=s.docs;draw();openTarget();
 },denied);
 function cleanup(){active=false;stopBroadcasts();stopInbox();closeChat();rows=[];names.clear();detail.replaceChildren();tickets.replaceChildren();}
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
