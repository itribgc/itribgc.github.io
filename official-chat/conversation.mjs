import {memberRealName,officialPortrait} from '../cabin/community.mjs?v=e1';
import {articleInfo} from '../site-notices/articles.mjs?v=20261218r';
const limit=25;
// Only the outgoing sender sees these. Rebuilds (e.g. several receipts
// arriving in succession) resume the same walk instead of restarting it.
function receiptTrail(elapsed){
 const track=document.createElement('span');
 track.className='chat-trail';track.setAttribute('aria-hidden','true');
 if(elapsed>=0&&elapsed<1340){
  track.innerHTML='<svg viewBox="0 0 54 24" focusable="false">'+[0,1,2,3].map(i=>
   '<g transform="translate('+(7+13*i)+' '+(i%2?7:16)+') rotate(76)"><g style="animation-delay:'+(i*175-elapsed)+'ms">'+
   '<ellipse cx="-4" cy="-1.6" rx="1.3" ry="1.8"/><ellipse cx="-1.5" cy="-4" rx="1.4" ry="1.9"/>'+
   '<ellipse cx="1.7" cy="-4" rx="1.4" ry="1.9"/><ellipse cx="4.2" cy="-1.6" rx="1.3" ry="1.8"/>'+
   '<path d="M-4 3Q0-4 4 3C5 7 2 5 0 5S-5 7-4 3Z"/></g></g>').join('')+'</svg>';
 }
 return track;
}
const date=new Intl.DateTimeFormat('zh-TW',{dateStyle:'short',timeStyle:'short',timeZone:'Asia/Taipei'});
export function conversation(root,db,user,memberUid,{staff=false,memberName='社員',countIncoming=true}={}){
 let active=true;
 const lookup=articleInfo(db);
 if(!staff)memberRealName(db,memberUid).then(name=>{
   if(!active)return;
   memberName=name;
   for(const label of root.querySelectorAll('[data-member-real]'))label.textContent=name;
 }).catch(()=>{});
 root.innerHTML='<p>這是你與守夜人-官方的私人對話。</p><button id="older" hidden>載入更早的 25 則</button><ol aria-label="訊息"></ol><p role="status">讀取中…</p><form class="chat-composer"><label><span class="composer-label">訊息</span><textarea aria-label="訊息" required maxlength="2000" rows="3"></textarea></label><button type="submit" aria-label="送出訊息"><span class="send-label">送出訊息</span><svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path fill="currentColor" d="M3 3.5 22 12 3 20.5 5 13l10-1-10-1z"/></svg></button></form><p role="alert"></p>';
 const room=root.closest('dialog.club-thread'),inWindow=!!room;
 if(inWindow)root.firstElementChild.remove(); // The dialog header identifies the member and sender.
 const find=s=>root.querySelector(s),list=find('ol'),older=find('#older'),status=find('[role=status]'),error=find('[role=alert]'),form=find('form'),input=find('textarea'),send=find('form button');
 const chat=db.collection('pilotOfficialChats').doc(memberUid),messages=chat.collection('messages'),query=messages.orderBy('sentAt','desc');
 let docs=[],more=false,loading=false,pending=null,windowIds=new Set(),version=0;
 const current=()=>active;
 const unread=new Map(),writing=new Set(),confirmed=new Set();
 // A scaled, still-opening bubble isn't a read receipt. Re-evaluate visibility
 // after landing, and never mark a message read during a cancelled opening.
 const foreground=()=>current()&&document.visibilityState==='visible'&&document.hasFocus()&&
  (!room||(room.open&&!room.inert&&!room.classList.contains('thread-opening')));
 async function acknowledge(snap){
  if(!foreground()||writing.has(snap.id)||confirmed.has(snap.id))return;
  writing.add(snap.id);
  try{
   const marked=await db.runTransaction(async tx=>{
    const doc=await tx.get(snap.ref);
    if(!foreground()||!doc.exists)return false;
    if(doc.data().senderMode===(staff?'member':'official')&&!doc.data().read){
     const summary=staff?(await tx.get(chat)).data():null;
     if(!foreground())return false;
     tx.update(snap.ref,{read:true});
     if(staff){
      const updates={};
      if(doc.data().counted)updates.unreadMembers=firebase.firestore.FieldValue.increment(-1);
      if((summary?.lastMode==='member'?summary.lastId:summary?.lastMemberId)===snap.id)updates.lastReadMemberId=snap.id;
      if(Object.keys(updates).length)tx.update(chat,{...updates,receiptId:snap.id});
     }
    }
    return true;
   });
   if(marked&&current()){confirmed.add(snap.id);render();}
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
 root.addEventListener('club-thread-ready',observeAgain);
 window.addEventListener('focus',observeAgain);
 window.addEventListener('online',observeAgain);
 // Only the private service inbox resolves audit records. Never attach staff names to messages.
 const audits=new Map(),staffNames=new Map();
 async function resolveStaff(ids){
  const missing=ids.filter(id=>!audits.has(id));
  for(let i=0;i<missing.length;i+=10){
   const keys=missing.slice(i,i+10);
   const result=chat.collection('replyAudit').where(firebase.firestore.FieldPath.documentId(),'in',keys)
    .get({source:'server'}).then(s=>new Map(s.docs.map(d=>[d.id,d.data()]))).catch(()=>{
     for(const id of keys)audits.delete(id);
     return new Map();
    });
   for(const id of keys)audits.set(id,result);
  }
  for(const label of list.querySelectorAll('[data-staff-reply]')){
   const id=label.dataset.staffReply;
   const audit=(await audits.get(id))?.get(id);
   if(!active||!list.contains(label))return;
   if(!audit?.senderUid||audit.scheduled)continue;
   const uid=audit.senderUid;
   if(!staffNames.has(uid))staffNames.set(uid,memberRealName(db,uid,{includeAdmin:true}).catch(()=>{
    staffNames.delete(uid);return '本名待補';
   }));
   const name=await staffNames.get(uid);
   if(active&&list.contains(label))label.textContent=name;
  }
 }
 let filterMessages,search,jump,seeking=false;
 // Anchor the initial reading boundary to a document, not to an array
 // index. Receipts rebuild the list and must not advance or replay the line.
 let boundary,markedAt;
 const markStart=()=>inWindow&&(staff||window.BGCEnrollment?.staff?.(user.uid));
 const walks=new Map();
 let unreadOutgoing=new Set();
 const atEnd=()=>list.scrollHeight-list.clientHeight-list.scrollTop<=5;
 const waiting=new Set();
 function clearJump(){
  waiting.clear();
  jump.hidden=true;
 }
 function render(prepend=false,arrived=[]){
  const top=inWindow?list.scrollTop:0,height=inWindow?list.scrollHeight:0;
  const follow=inWindow&&(seeking||atEnd());
  const first=boundary===undefined&&markStart()&&docs.length>0;
  if(first){
   boundary=[...docs].reverse().find(s=>{
    const m=s.data();
    return m.senderMode===(staff?'member':'official')&&!m.read;
   })?.id||null;
   markedAt=performance.now();
  }
  observer.disconnect();unread.clear();list.replaceChildren();
  for(const snap of [...docs].reverse()){
   const m=snap.data(),mine=m.senderMode===(staff?'official':'member'),li=document.createElement('li');
   if(mine)li.className='mine';
   const who=document.createElement('strong'),p=document.createElement('p'),meta=document.createElement('small');
   if(m.senderMode==='official'){
    who.append(...officialPortrait());
    if(staff&&!m.system){
     const label=document.createElement('span');label.dataset.staffReply=snap.id;
     label.textContent=who.lastChild.textContent;who.lastChild.replaceWith(label);
    }
   }
   else {
    const icon=document.createElement('night-author'),label=document.createElement('span');
    icon.dataset.uid=memberUid;icon.dataset.faceOnly='';
    label.dataset.memberReal='';label.textContent=memberName;
    who.append(icon,label);
   }
   p.textContent=m.text;
   if(m.senderMode==='official'&&m.target)lookup(m.target).then(meta=>{
     if(!active||!p.isConnected||!meta)return;
     const a=document.createElement('a');a.href=meta.href;a.textContent='閱讀文章 · '+meta.title;
     p.append(document.createElement('br'),a);
   });
   meta.textContent=date.format(m.sentAt.toDate())+'（臺灣時間）';
   if(mine){
    if(markStart()){
     const label=document.createElement('span');
     label.className='chat-receipt';
     label.append(receiptTrail(performance.now()-walks.get(snap.id)),m.read?' · 已讀':' · 未讀');
     meta.append(label);
    }else meta.textContent+=m.read?' · 已讀':' · 未讀';
   }
   li.append(who,p,meta);
   if(snap.id===boundary&&markStart()){
    li.classList.add('chat-resume');
    const marker=document.createElement('span');
    marker.className='chat-resume-label';
    marker.textContent='從這裡接著讀';
    const elapsed=performance.now()-markedAt;
    if(elapsed<480)marker.style.setProperty('--resume-delay',-elapsed+'ms');
    li.prepend(marker);
   }
   if(!mine&&!m.read&&!confirmed.has(snap.id)){
    unread.set(li,snap);observer.observe(li);
   }
   list.append(li);
  }
  older.hidden=!more;older.disabled=loading;
  if(inWindow){
   filterMessages();
   if(arrived.length&&(!follow||search.value.trim())){
    for(const d of arrived)waiting.add(d.id);
    jump.textContent='↓ '+waiting.size+' 則新訊息';
    jump.hidden=false;
   }
   list.scrollTop=prepend?top+list.scrollHeight-height:follow?list.scrollHeight:top;
   const line=first&&list.querySelector('.chat-resume-label');
   if(line&&!search.value.trim()){
    const box=list.getBoundingClientRect();
    // getBoundingClientRect includes the pop-open scale. scrollTop doesn't.
    const scale=box.height/list.offsetHeight||1;
    list.scrollTop+=(line.getBoundingClientRect().top-box.top)/scale-8;
   }
   if(staff)void resolveStaff(Array.from(list.querySelectorAll('[data-staff-reply]'),el=>el.dataset.staffReply));
  }else status.textContent=summary();
 }
 function summary(){return docs.length?'已顯示 '+docs.length+' 則訊息':'尚無訊息，可以開始對話。';}
 if(inWindow){
  input.placeholder=staff?'輸入回覆…':'輸入訊息…';
  search=document.createElement('input');search.type='search';search.placeholder='搜尋已載入的歷史訊息';
  search.id='inbox-history-search';search.hidden=true;
  search.setAttribute('aria-label',search.placeholder);root.insertBefore(search,older);
  const history=document.createElement('div');history.className='chat-history';
  list.before(history);history.append(status,older);
  const anchor=document.createElement('div');anchor.className='chat-jump';
  anchor.setAttribute('aria-live','polite');
  jump=document.createElement('button');jump.type='button';jump.hidden=true;
  jump.textContent='↓ 有新訊息';jump.setAttribute('aria-label','查看最新訊息');
  anchor.append(jump);list.after(anchor);
  // A read receipt can rebuild the log before a smooth jump finishes.
  list.onscroll=()=>{if(atEnd()){seeking=false;if(!search.value.trim())clearJump();}};
  list.onpointerdown=list.onwheel=list.onkeydown=()=>{seeking=false;};
  jump.onclick=()=>{
   search.value='';filterMessages();clearJump();
   list.focus({preventScroll:true});
   seeking=!atEnd();
   list.scrollTo({top:list.scrollHeight,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
  };
  filterMessages=()=>{
   const key=search.value.trim().toLowerCase();
   list.classList.toggle('chat-filtered',!!key);
   let matches=0;
   for(const row of list.children){
    row.hidden=!!key&&!row.querySelector('p').textContent.toLowerCase().includes(key);
    if(!row.hidden)matches++;
   }
   status.textContent=key?'符合 '+matches+' 則訊息':summary();
  };
  list.tabIndex=0;
  search.oninput=()=>{filterMessages();list.scrollTop=list.scrollHeight;if(!search.value.trim())clearJump();};
 }
 const unsubscribe=query.limit(limit).onSnapshot({includeMetadataChanges:!!markStart()},s=>{
  if(!current()||s.metadata.hasPendingWrites)return;
  const live=s.docs,newIds=new Set(live.map(d=>d.id));
  if(markStart()&&!s.metadata.fromCache){
   const now=performance.now(),next=new Set();
   for(const [id,start] of walks)if(!newIds.has(id)||now-start>=1340)walks.delete(id);
   for(const d of live){
    const m=d.data();
    if(m.senderMode!==(staff?'official':'member'))continue;
    if(m.read===false)next.add(d.id);
    else if(m.read===true&&unreadOutgoing.has(d.id)&&foreground()&&!matchMedia('(prefers-reduced-motion: reduce)').matches)
     walks.set(d.id,now);
   }
   unreadOutgoing=next;
  }
  // The latest window may also change on read receipts or reconnection.
  // Only a new incoming document warrants a jump prompt.
  const arrived=inWindow&&docs.length?live.filter(d=>!windowIds.has(d.id)&&
   d.data().senderMode===(staff?'member':'official')&&!d.data().read):[];
  // A disconnected window may miss more than one page. Restart the cursor at the known window.
  if(!docs.length||!live.some(d=>windowIds.has(d.id))){docs=live;more=live.length===limit;version++;}
  else docs=[...live,...docs.filter(d=>!newIds.has(d.id))];
  windowIds=newIds;render(false,arrived);
 },()=>{if(current()){active=false;docs=[];root.textContent='無法讀取個人對話，請確認社員資格與網路後重新整理。';}});
 older.onclick=async()=>{
  if(loading||!more)return;
  const cursor=docs.at(-1),start=version;loading=true;older.disabled=true;
  try{const s=await query.startAfter(cursor).limit(limit).get({source:'server'});
   if(current()&&start===version){const ids=new Set(docs.map(d=>d.id));docs.push(...s.docs.filter(d=>!ids.has(d.id)));more=s.size===limit;}
  }catch{if(current())error.textContent='無法載入歷史訊息，請再試一次。';}
  finally{loading=false;if(current())render(true);}
 };
 const desktopKeyboard = window.matchMedia('(hover: hover) and (pointer: fine)');
 let composing = false;
 let compositionEndedAt = -Infinity;
 input.oncompositionstart = () => { composing = true; };
 input.oncompositionend = () => {
  composing = false;
  compositionEndedAt = performance.now();
 };
 input.onkeydown = event => {
  if (!desktopKeyboard.matches || event.key !== 'Enter' || event.shiftKey ||
      event.altKey || event.ctrlKey || event.metaKey || event.defaultPrevented) return;
  // Some IMEs finish composition just before delivering the same Enter keydown.
  if (composing || event.isComposing || event.keyCode === 229 ||
      performance.now() - compositionEndedAt < 40) return;
  event.preventDefault();
  if (current() && !event.repeat && !send.disabled && input.value.trim()) form.requestSubmit(send);
 };
 form.onsubmit=async e=>{
  e.preventDefault();const text=input.value.trim();if(!text||send.disabled)return;
  if(!pending||pending.text!==text)pending={text,ref:messages.doc()};
  const ref=pending.ref;send.disabled=true;input.readOnly=true;error.textContent='';
  try{
   await db.runTransaction(async tx=>{
    if((await tx.get(ref)).exists)return;
    const previous=staff?(await tx.get(chat)).data():null;
    const now=firebase.firestore.FieldValue.serverTimestamp();
    const mode=staff?'official':'member';
    const message={text,senderMode:mode,sentAt:now,read:false};
    const summary={lastId:ref.id,lastText:text,lastMode:mode,lastAt:now};
    if(staff){
     summary.lastMemberId=previous?.lastMode==='member'?previous.lastId:previous?.lastMemberId??null;
     tx.set(chat.collection('replyAudit').doc(ref.id),{senderUid:user.uid,sentAt:now});
    }else{
     message.senderUid=user.uid;
     if(countIncoming){message.counted=true;summary.unreadMembers=firebase.firestore.FieldValue.increment(1);}
    }
    tx.set(ref,message);tx.set(chat,summary,{merge:true});
   });
   if(current()){input.value='';pending=null;}
  }catch{if(current())error.textContent='訊息未確認送達。保留原文再按送出即可重試。';}
  finally{if(current()){send.disabled=false;input.readOnly=false;}}
 };
 return ()=>{
  active=false;
  unsubscribe();observer.disconnect();unread.clear();
  document.removeEventListener('visibilitychange',observeAgain);
  root.removeEventListener('club-thread-ready',observeAgain);
  window.removeEventListener('focus',observeAgain);
  window.removeEventListener('online',observeAgain);
 };
}
