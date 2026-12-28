import {conversation} from './conversation.mjs?v=e1';
import {hostMail} from './host-mail.mjs?v=e1';
import {officialPortrait} from '../cabin/community.mjs?v=e1';

// Personal and service conversations share presentation, not their data scopes.
// Only the service inbox supplies a recipient. Never accept one from a personal URL.
export function chatWindow({db,user,recipient,memberName,hostOnly=false,countIncoming=true,
  mount=document.body,trigger,draft='',onClose=()=>{}}){
 const staff=!!recipient;
 const dialog=document.createElement('dialog');
 dialog.id=staff?'inbox-thread':'personal-thread';
 dialog.className='club-thread';
 const prefix=staff?'inbox':'personal';
 dialog.setAttribute('aria-labelledby',prefix+'-person');
 dialog.setAttribute('aria-describedby',prefix+'-identity');
 dialog.innerHTML=`<div class="thread-bar">
   <div class="thread-member">
    <strong id="${prefix}-person"></strong>
    <small id="${prefix}-identity"></small>
   </div>
   <button type="button" class="thread-search" aria-label="搜尋歷史訊息" aria-expanded="false" aria-controls="inbox-history-search">
    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><circle cx="10" cy="10" r="6.5"/><path d="m15 15 6 6"/></svg>
   </button>
   <button type="button" class="thread-close" autofocus aria-label="關閉聊天室">
    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="m5 5 14 14M19 5 5 19"/></svg>
   </button>
  </div>
  <section id="official-chat"></section>`;
 const bar=dialog.querySelector('.thread-bar'),toggle=bar.querySelector('.thread-search');
 const thread=dialog.querySelector('#official-chat'),title=bar.querySelector('strong');
 const portrait=staff?document.createElement('night-author'):officialPortrait()[0];
 if(staff){portrait.dataset.uid=recipient;portrait.dataset.faceOnly='';}
 portrait.setAttribute('aria-hidden','true');bar.prepend(portrait);
 title.textContent=staff?memberName:'守夜人-官方';
 bar.querySelector('small').textContent=staff?'以守夜人-官方身分回覆':hostOnly?'桌長通知':'個人官方聊天室';
 if(hostOnly)toggle.remove();
 const viewport=window.visualViewport;
 let closed=false,backdrop=false,opening,leaving,timeout;
 const reduce=matchMedia('(prefers-reduced-motion: reduce)');
 function fit(){
  if(!viewport||viewport.scale>1)return;
  const log=thread.querySelector('ol');
  const atBottom=!hostOnly&&log&&log.scrollHeight-log.scrollTop-log.clientHeight<5;
  dialog.style.setProperty('--room-height',viewport.height+'px');
  dialog.style.setProperty('--room-top',viewport.offsetTop+'px');
  if(atBottom)log.scrollTop=log.scrollHeight;
 }
 // Measure the live source on each trip. A new inbox delivery may reorder
 // contacts while the conversation is open.
 function source(){
  if(!trigger?.isConnected||trigger.hidden)return null;
  const face=staff&&trigger.querySelector('night-author')?.getBoundingClientRect();
  const r=face?.width&&face.height?face:trigger.getBoundingClientRect();
  return r.width&&r.height&&r.bottom>0&&r.top<innerHeight&&r.right>0&&r.left<innerWidth?r:null;
 }
 function atSource(r,box){
  const x=r.left+r.width/2-box.left-box.width/2,y=r.top+r.height/2-box.top-box.height/2;
  const scale=Math.max(.05,Math.min(.16,Math.max(r.width/box.width,r.height/box.height)));
  return 'translate('+x+'px,'+y+'px) scale('+scale+')';
 }
 const canMove=()=>!hostOnly&&dialog.animate&&!document.hidden&&!reduce.matches&&!(viewport?.scale>1);
 function finishOpening(){
  if(!opening)return;
  opening.cancel();opening=null;
  dialog.classList.remove('thread-opening');
  if(!closed&&!dialog.inert)thread.dispatchEvent(new Event('club-thread-ready'));
 }
 function popOpen(){
  if(!canMove())return;
  const r=source(),box=dialog.getBoundingClientRect();
  if(!box.width||!box.height)return;
  // Direct links can have no visible launcher. Keep the same gentle landing.
  const start=r?atSource(r,box):'translate(0,12px) scale(.91)';
  const peak=1+Math.min(.022,Math.max(0,Math.min(box.left,box.top))/Math.max(box.width,box.height));
  opening=dialog.animate([
   {transform:start,opacity:0,easing:'cubic-bezier(.19,.68,.25,1)'},
   {transform:'translate(0,0) scale('+peak+')',opacity:1,offset:.76,easing:'ease-out'},
   {transform:'translate(0,0) scale(1)',opacity:1}
  ],{id:staff?'open-inbox':'open-personal',duration:320,fill:'both'});
  dialog.classList.add('thread-opening');
  opening.finished.then(finishOpening,finishOpening);
 }
 // Account changes, revocation and unmount must always close synchronously,
 // including during an exit. Never clone a conversation to animate it.
 function dismiss(){
  if(closed)return;
  closed=true;
  clearTimeout(timeout);
  finishOpening();
  leaving?.cancel();
  const input=thread.querySelector('.chat-composer textarea');
  release();
  viewport?.removeEventListener('resize',fit);
  viewport?.removeEventListener('scroll',fit);
  dialog.close();dialog.remove();
  if(trigger?.isConnected&&!trigger.hidden&&trigger.getClientRects().length)trigger.focus({preventScroll:true});
  onClose(input&&!input.readOnly?input.value:'');
 }
 function returnToSender(){
  if(closed||leaving)return;
  const r=source();
  if(!canMove()||!r)return dismiss();
  const progress=opening?getComputedStyle(dialog):null;
  const start={transform:progress?.transform||'none',opacity:Number(progress?.opacity??1)};
  dialog.inert=true;
  finishOpening();
  const box=dialog.getBoundingClientRect();
  if(!box.width||!box.height)return dismiss();
  dialog.classList.add('thread-leaving');
  viewport?.removeEventListener('resize',fit);
  viewport?.removeEventListener('scroll',fit);
  leaving=dialog.animate([
   start,
   {opacity:.88*start.opacity,offset:.48},
   {transform:atSource(r,box),opacity:0}
  ],{id:staff?'return-inbox':'return-personal',duration:310,easing:'cubic-bezier(.42,0,.58,1)',fill:'forwards'});
  leaving.finished.then(dismiss,dismiss);
  timeout=setTimeout(dismiss,460);
 }
 const outside=e=>{
  const r=dialog.getBoundingClientRect();
  return e.target===dialog&&(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom);
 };
 dialog.onpointerdown=e=>{backdrop=outside(e);};
 dialog.onclick=e=>{if(backdrop&&outside(e))returnToSender();};
 dialog.oncancel=e=>{e.preventDefault();returnToSender();};
 dialog.onclose=dismiss;
 bar.querySelector('.thread-close').onclick=returnToSender;
 toggle.onclick=()=>{
  const field=thread.querySelector('#inbox-history-search');
  if(!field)return;
  field.hidden=!field.hidden;
  toggle.setAttribute('aria-expanded',String(!field.hidden));
  if(field.hidden){field.value='';field.dispatchEvent(new Event('input'));toggle.focus();}
  else field.focus();
 };
 mount.append(dialog);fit();dialog.showModal();
 popOpen();
 viewport?.addEventListener('resize',fit);
 viewport?.addEventListener('scroll',fit);
 const release=hostOnly?hostMail(thread,db,user.uid):
  conversation(thread,db,user,staff?recipient:user.uid,{staff,memberName,countIncoming});
 if(draft&&!hostOnly)thread.querySelector('textarea').value=draft;
 if(!staff&&!hostOnly)document.dispatchEvent(new Event('club-personal-open'));
 return dismiss;
}
