import {chatWindow} from '../official-chat/window.mjs?v=e1';
import {memberRealName} from '../cabin/community.mjs?v=e1';
import {watchStaff} from './role.mjs?v=2';
import {broadcastCenter} from './broadcasts.mjs?v=tabs1';
const root=document.querySelector('#officer-inbox');

// Animate the committed order using the same ticket buttons, never copies of a
// private conversation. A search, a read receipt or the first snapshot is silent.
function arrivals(tickets){
 const motion=matchMedia('(prefers-reduced-motion: reduce)');
 const playing=new Set(),listeners=new AbortController();
 const cancel=()=>{for(const a of playing)a.cancel();playing.clear();};
 motion.addEventListener('change',cancel,{signal:listeners.signal});
 document.addEventListener('visibilitychange',cancel,{signal:listeners.signal});
 function play(node,id,frames,duration){
  const a=node.animate(frames,{id,duration,easing:'cubic-bezier(.36,.03,.17,1)'});
  playing.add(a);
  a.oncancel=a.onfinish=()=>playing.delete(a);
 }
 function before(incoming){
  const first=tickets.firstElementChild;
  if(!first||incoming===first||document.hidden||motion.matches||!first.animate)return;
  const r=first.getBoundingClientRect();
  if(!r.height||r.bottom<=0||r.top>=innerHeight)return;
  const previous=new Map();
  for(const row of tickets.children){
   const top=row.getBoundingClientRect().top;
   if(top>innerHeight)break;
   previous.set(row,top);
   if(row===incoming)break;
  }
  return ()=>{
   cancel();
   const head=tickets.firstElementChild;
   const y=head.getBoundingClientRect().top;
   const start=previous.has(head)?previous.get(head)-y:Math.min(34,head.offsetHeight*.4);
   const moved=[];
   for(const [row,top] of previous){
    if(row===head||row.hidden||!row.isConnected)continue;
    const dy=top-row.getBoundingClientRect().top;
    if(Math.abs(dy)>1)moved.push([row,dy]);
   }
   const shift=dy=>'translateY('+dy+'px)';
   try{
    for(const [row,dy] of moved)play(row,'night-inbox-shift',[
     {transform:shift(dy)},{transform:shift(dy),offset:.1},{transform:'none'}],440);
    const bg=document.body.classList.contains('dark-mode')?'#284445':'#e1f3ed';
    play(head,'night-inbox-arrival',[
     {transform:shift(start),opacity:previous.has(head)?1:0,zIndex:2,backgroundColor:bg},
     {transform:shift(start-4)+' scale(1.009)',opacity:1,offset:.15,boxShadow:'0 5px 12px #10252933'},
     {transform:'translateY(0) scale(1.009)',backgroundColor:bg,boxShadow:'0 5px 12px #10252933',offset:.79},
     {transform:'none',zIndex:2,backgroundColor:'transparent',boxShadow:'none'}
    ],550);
   }catch{cancel();}
  };
 }
 function hold(value){
  for(const a of playing){
   if(value&&a.playState==='running')a.pause();
   if(!value&&a.playState==='paused')a.play();
  }
 }
 return {before,hold,cancel,stop(){listeners.abort();cancel();}};
}
function inbox(db,user){
 root.innerHTML=`<nav class="ops-tabs" role="tablist" aria-label="通訊管理分頁">
   <button type="button" role="tab" id="tab-notices" aria-controls="center-notices">訊息與通知中心</button>
   <button type="button" role="tab" id="tab-inbox" aria-controls="center-inbox">服務收件匣</button>
  </nav>
  <section class="broadcasts inbox-panel ops" id="center-notices" data-section="notices" role="tabpanel" aria-labelledby="tab-notices" hidden></section>
  <section class="inbox-panel" id="center-inbox" data-section="inbox" role="tabpanel" aria-labelledby="tab-inbox">
   <label class="inbox-search">搜尋社員或最近訊息 <input type="search"></label>
   <div class="tickets"></div>
   <p class="no-tickets" hidden>沒有符合的對話。</p>
  </section>`;
 const tabs=[...root.querySelectorAll('[role=tab]')];
 const notices=root.querySelector('#center-notices');
 let broadcasts;
 const search=root.querySelector('.inbox-search input'),tickets=root.querySelector('.tickets');
 const empty=root.querySelector('.no-tickets');
 const buttons=new Map(),drafts=new Map();
 const motion=arrivals(tickets);
 let rows=[],names=new Map(),active=true,selected=null,closeChat=()=>{};
 let target=new URLSearchParams(location.search).get('member'),nameVersion=0;

 // Keep both panels mounted. Opening a tab must not discard a partially
 // written broadcast, reset a search or create a second chat subscription.
 function activate(chosen){
  motion.cancel();
  for(const tab of tabs){
   const showing=tab===chosen;
   tab.tabIndex=showing?0:-1;
   tab.setAttribute('aria-selected',String(showing));
   if(showing)tab.setAttribute('aria-current','page');
   else tab.removeAttribute('aria-current');
   root.querySelector('#'+tab.getAttribute('aria-controls')).hidden=!showing;
  }
  if(!notices.hidden){
   target=null;
   broadcasts??=broadcastCenter(notices,db,user);
   broadcasts.open();
  }
 }
 for(const tab of tabs){
  tab.onclick=()=>activate(tab);
  tab.onkeydown=e=>{
   if(e.altKey||e.ctrlKey||e.metaKey||!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;
   const next=e.key==='Home'?tabs[0]:e.key==='End'?tabs[1]:tabs.find(t=>t!==tab);
   e.preventDefault();next.focus();next.click();
  };
 }
 // The staff envelope and incoming-message deep links both open the inbox.
 activate(root.querySelector('#tab-inbox'));

 function select(id){
  if(!active||!root.isConnected||selected||!names.has(id))return;
  motion.cancel();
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
 function draw(ordered,next){
  const head=ordered[0],old=head&&rows.find(row=>row.id===head.id);
  const changed=head?.data().lastMode==='member'&&old?.data().lastId!==head.data().lastId;
  const animate=changed&&!target&&!selected&&!search.value&&motion.before(buttons.get(head.id));
  const focused=tickets.contains(document.activeElement)?document.activeElement:null;
  names=next;rows=ordered;
  if(selected&&!names.has(selected))closeChat();
  for(const [id,b] of buttons){
   if(!names.has(id)){b.remove();buttons.delete(id);drafts.delete(id);}
  }
  // Update the list independently, never remount an open conversation.
  rows.forEach((row,i)=>{
   const b=ticket(row);
   if(tickets.children[i]===b)return;
   // A DOM move disconnects night-author until its next visibility callback.
   // Keep the same already-rendered face in this same user's button for that frame.
   const portrait=b.querySelector('night-author'),face=portrait.firstElementChild;
   tickets.insertBefore(b,tickets.children[i]||null);
   if(face&&!portrait.firstElementChild)portrait.append(face);
  });
  filter();
  if(focused?.isConnected&&!focused.hidden&&document.activeElement===document.body)focused.focus({preventScroll:true});
  if(animate)animate();
  if(target&&buttons.has(target)&&!buttons.get(target).hidden)select(target);
 }
 // A live message may arrive between pointerdown and click. Let the original
 // button receive the click before moving it, coalescing any newer snapshots.
 const pointer=new AbortController();
 let held=null,queued=null,releaseTimer;
 tickets.onpointerdown=e=>{
  if(!e.isPrimary||e.button!==0||!e.target.closest('.ticket'))return;
  clearTimeout(releaseTimer);held=e.pointerId;motion.hold(true);
 };
 function release(event){
  if(held==null||(event.pointerId!=null&&held!==event.pointerId))return;
  clearTimeout(releaseTimer);
  releaseTimer=setTimeout(()=>{
   held=null;motion.hold(false);
   const latest=queued;queued=null;
   if(active&&latest)draw(...latest);
  },0);
 }
 for(const type of ['pointerup','pointercancel'])window.addEventListener(type,release,{capture:true,signal:pointer.signal});
 window.addEventListener('blur',release,{signal:pointer.signal});
 function denied(){if(active){cleanup();root.textContent='無法讀取收件匣，請確認現任幹部權限及網路。';}}
 const stopInbox=db.collection('pilotOfficialChats').orderBy('lastAt','desc').onSnapshot({includeMetadataChanges:true},async s=>{
  if(!active||s.metadata.hasPendingWrites||s.metadata.fromCache)return;
  const request=++nameVersion;
  const next=new Map(await Promise.all(s.docs.map(async row=>[row.id,names.get(row.id)||
    await memberRealName(db,row.id).catch(()=>'本名待補')])));
  if(!active||request!==nameVersion)return;
  if(held!=null){queued=[s.docs,next];return;}
  draw(s.docs,next);
 },denied);
 function cleanup(){
  clearTimeout(releaseTimer);queued=null;tickets.onpointerdown=null;pointer.abort();motion.stop();
  active=false;broadcasts?.stop();stopInbox();closeChat();search.oninput=null;
  rows=[];names.clear();buttons.clear();drafts.clear();tickets.replaceChildren();
 }
 search.oninput=()=>{motion.cancel();target=null;filter();};return cleanup;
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
