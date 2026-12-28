import {conversation} from '../official-chat/conversation.mjs?v=flow1';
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
  </section>
  <dialog id="inbox-thread" aria-labelledby="inbox-person" aria-describedby="inbox-identity">
   <div class="thread-bar">
    <div class="thread-member">
     <strong id="inbox-person"></strong>
     <small id="inbox-identity">以守夜人-官方身分回覆</small>
    </div>
    <button type="button" class="thread-search" aria-label="搜尋歷史訊息" aria-expanded="false" aria-controls="inbox-history-search">
     <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><circle cx="10" cy="10" r="6.5"/><path d="m15 15 6 6"/></svg>
    </button>
    <button type="button" class="thread-close" autofocus aria-label="關閉聊天室">
     <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="m5 5 14 14M19 5 5 19"/></svg>
    </button>
   </div>
  </dialog>`;
 const stopBroadcasts=broadcastCenter(root.querySelector('.broadcasts'),db,user);
 const search=root.querySelector('#inbox-title + label input'),tickets=root.querySelector('.tickets');
 const detail=root.querySelector('#inbox-thread'),empty=root.querySelector('.no-tickets');
 const title=detail.querySelector('#inbox-person'),toggleSearch=detail.querySelector('.thread-search');
 const viewport=window.visualViewport;
 const buttons=new Map(),drafts=new Map();
 let rows=[],names=new Map(),active=true,selected=null,closeChat=()=>{};
 let target=new URLSearchParams(location.search).get('member'),nameVersion=0;

 function sizeDialog(){
  // Android and iOS keyboards can shrink the visual viewport alone.
  if(!viewport||viewport.scale>1)return;
  const log=detail.querySelector('ol');
  const atBottom=log&&log.scrollHeight-log.scrollTop-log.clientHeight<5;
  detail.style.setProperty('--room-height',viewport.height+'px');
  detail.style.setProperty('--room-top',viewport.offsetTop+'px');
  if(atBottom)log.scrollTop=log.scrollHeight;
 }
 function dismiss(){
  if(!selected)return;
  const input=detail.querySelector('.chat-composer textarea');
  // Keep unsent text only for this member in this live staff session.
  if(active&&input?.value&&!input.readOnly)drafts.set(selected,input.value);
  closeChat();
  viewport?.removeEventListener('resize',sizeDialog);
  viewport?.removeEventListener('scroll',sizeDialog);
  const trigger=buttons.get(selected);
  selected=null;closeChat=()=>{};
  detail.close();
  detail.querySelector('#official-chat')?.remove();
  detail.querySelector('.thread-bar night-author')?.remove();
  title.textContent='';toggleSearch.setAttribute('aria-expanded','false');
  if(active)(trigger?.isConnected&&!trigger.hidden?trigger:search).focus({preventScroll:true});
 }
 detail.querySelector('.thread-close').onclick=dismiss;
 detail.oncancel=e=>{e.preventDefault();dismiss();};
 detail.onclose=()=>{if(!detail.open)dismiss();};
 const outside=e=>{
  const r=detail.getBoundingClientRect();
  return e.target===detail&&(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom);
 };
 let backdrop=false;
 detail.onpointerdown=e=>{backdrop=outside(e);};
 detail.onclick=e=>{if(backdrop&&outside(e))dismiss();};
 toggleSearch.onclick=()=>{
  const field=detail.querySelector('#inbox-history-search');
  if(!field)return;
  field.hidden=!field.hidden;
  toggleSearch.setAttribute('aria-expanded',String(!field.hidden));
  if(field.hidden){field.value='';field.dispatchEvent(new Event('input'));toggleSearch.focus();}
  else field.focus();
 };
 function select(id){
  if(!active||!detail.isConnected||selected||!names.has(id))return;
  target=null;
  const memberName=names.get(id)||'本名待補';
  selected=id;
  title.textContent=memberName;
  const portrait=document.createElement('night-author');
  portrait.dataset.uid=id;portrait.dataset.faceOnly='';portrait.setAttribute('aria-hidden','true');
  title.parentElement.before(portrait);
  const thread=document.createElement('section');thread.id='official-chat';
  detail.append(thread);sizeDialog();detail.showModal();
  viewport?.addEventListener('resize',sizeDialog);
  viewport?.addEventListener('scroll',sizeDialog);
  closeChat=conversation(thread,db,user,id,{staff:true,memberName});
  if(drafts.has(id)){
   thread.querySelector('.chat-composer textarea').value=drafts.get(id);
   drafts.delete(id);
  }
 }
 function ticket(row){
  const d=row.data(),name=names.get(row.id)||'本名待補';
  let b=buttons.get(row.id);
  if(!b){
   b=document.createElement('button');b.type='button';b.className='ticket';
   b.setAttribute('aria-haspopup','dialog');b.setAttribute('aria-controls',detail.id);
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
  if(selected&&!names.has(selected))dismiss();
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
  active=false;stopBroadcasts();stopInbox();dismiss();search.oninput=null;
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
