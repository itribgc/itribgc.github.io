import {chatWindow} from '../official-chat/window.mjs?v=glow1';
import {memberRealName} from '../cabin/community.mjs?v=ops1';
import {watchStaff} from './role.mjs?v=2';
import {broadcastCenter} from './broadcasts.mjs?v=20261218r';
const root=document.querySelector('#officer-inbox');
function inbox(db,user){
 root.innerHTML=`<section class="broadcasts inbox-panel"></section>
  <section class="inbox-panel" aria-labelledby="inbox-title">
   <h2 id="inbox-title">服務收件匣</h2>
   <label>搜尋社員或最近訊息 <input type="search"></label>
   <div class="tickets"></div>
   <p class="no-tickets" hidden>沒有符合的對話。</p>
  </section>`;
 const stopBroadcasts=broadcastCenter(root.querySelector('.broadcasts'),db,user);
 const search=root.querySelector('#inbox-title + label input'),tickets=root.querySelector('.tickets');
 const empty=root.querySelector('.no-tickets');
 const buttons=new Map(),drafts=new Map();
 let rows=[],names=new Map(),active=true,selected=null,closeChat=()=>{};
 let target=new URLSearchParams(location.search).get('member'),nameVersion=0;

 function select(id){
  if(!active||!root.isConnected||selected||!names.has(id))return;
  target=null;selected=id;
  closeChat=chatWindow({db,user,recipient:id,memberName:names.get(id)||'本名待補',
   mount:root,trigger:buttons.get(id),draft:drafts.get(id),
   onClose(text){
    selected=null;closeChat=()=>{};
    if(active&&text&&names.has(id))drafts.set(id,text);
    else drafts.delete(id);
   }
  });
 }
 function ticket(row){
  const d=row.data(),name=names.get(row.id)||'本名待補';
  let b=buttons.get(row.id);
  if(!b){
   b=document.createElement('button');b.type='button';b.className='ticket';
   b.setAttribute('aria-haspopup','dialog');b.setAttribute('aria-controls','inbox-thread');
   const portrait=document.createElement('night-author'),identity=document.createElement('span');
   identity.className='member-id';portrait.dataset.uid=row.id;portrait.dataset.faceOnly='';
   identity.append(portrait,document.createTextNode(name));
   b.append(identity,document.createElement('small'));
   const id=row.id;
   b.onclick=()=>select(id);
   buttons.set(row.id,b);
  }
  let badge=b.querySelector('.unread-badge');
  if(Number.isSafeInteger(d.unreadMembers)&&d.unreadMembers>0){
   if(!badge){
    badge=document.createElement('span');badge.className='unread-badge';
    badge.setAttribute('aria-hidden','true');
    b.querySelector('.member-id').append(badge);
   }
   badge.textContent=String(d.unreadMembers);
   b.setAttribute('aria-label',name+'，'+d.unreadMembers+' 則未讀來訊，'+d.lastText);
  }else{
   badge?.remove();b.removeAttribute('aria-label');
  }
  b.querySelector('small').textContent=(d.lastAt?.toDate().toLocaleString('zh-TW',{timeZone:'Asia/Taipei'})||'')+'　'+d.lastText;
  return b;
 }
 function filter(){
  const keyword=search.value.trim().toLowerCase();
  let count=0;
  for(const row of rows){
   const match=((names.get(row.id)||'本名待補')+' '+row.data().lastText).toLowerCase().includes(keyword);
   buttons.get(row.id).hidden=!match;
   if(match)count++;
  }
  empty.hidden=count>0;
 }
 function draw(){
  if(selected&&!names.has(selected))closeChat();
  for(const [id,b] of buttons){
   if(!names.has(id)){b.remove();buttons.delete(id);drafts.delete(id);}
  }
  // Update the list independently, never remount an open conversation.
  rows.forEach((row,i)=>{
   const b=ticket(row);
   if(tickets.children[i]!==b)tickets.insertBefore(b,tickets.children[i]||null);
  });
  filter();
  if(target&&buttons.has(target)&&!buttons.get(target).hidden)select(target);
 }
 function denied(){if(active){cleanup();root.textContent='無法讀取收件匣，請確認現任幹部權限及網路。';}}
 const stopInbox=db.collection('pilotOfficialChats').orderBy('lastAt','desc').onSnapshot({includeMetadataChanges:true},async s=>{
  if(!active||s.metadata.hasPendingWrites||s.metadata.fromCache)return;
  const request=++nameVersion;
  const next=new Map(await Promise.all(s.docs.map(async row=>[row.id,names.get(row.id)||
    await memberRealName(db,row.id).catch(()=>'本名待補')])));
  if(!active||request!==nameVersion)return;
  names=next;rows=s.docs;draw();
 },denied);
 function cleanup(){
  active=false;stopBroadcasts();stopInbox();closeChat();search.oninput=null;
  rows=[];names.clear();buttons.clear();drafts.clear();tickets.replaceChildren();
 }
 search.oninput=()=>{target=null;filter();};return cleanup;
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
