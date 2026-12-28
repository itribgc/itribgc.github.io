import {conversation} from './conversation.mjs?v=glow1';
import {hostMail} from './host-mail.mjs?v=ops1';
import {officialPortrait} from '../cabin/community.mjs?v=ops1';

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
 let closed=false,backdrop=false;
 function fit(){
  if(!viewport||viewport.scale>1)return;
  const log=thread.querySelector('ol');
  const atBottom=!hostOnly&&log&&log.scrollHeight-log.scrollTop-log.clientHeight<5;
  dialog.style.setProperty('--room-height',viewport.height+'px');
  dialog.style.setProperty('--room-top',viewport.offsetTop+'px');
  if(atBottom)log.scrollTop=log.scrollHeight;
 }
 function dismiss(){
  if(closed)return;
  closed=true;
  const input=thread.querySelector('.chat-composer textarea');
  release();
  viewport?.removeEventListener('resize',fit);
  viewport?.removeEventListener('scroll',fit);
  dialog.close();dialog.remove();
  if(trigger?.isConnected&&!trigger.hidden)trigger.focus({preventScroll:true});
  onClose(input&&!input.readOnly?input.value:'');
 }
 const outside=e=>{
  const r=dialog.getBoundingClientRect();
  return e.target===dialog&&(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom);
 };
 dialog.onpointerdown=e=>{backdrop=outside(e);};
 dialog.onclick=e=>{if(backdrop&&outside(e))dismiss();};
 dialog.oncancel=e=>{e.preventDefault();dismiss();};
 dialog.onclose=dismiss;
 bar.querySelector('.thread-close').onclick=dismiss;
 toggle.onclick=()=>{
  const field=thread.querySelector('#inbox-history-search');
  if(!field)return;
  field.hidden=!field.hidden;
  toggle.setAttribute('aria-expanded',String(!field.hidden));
  if(field.hidden){field.value='';field.dispatchEvent(new Event('input'));toggle.focus();}
  else field.focus();
 };
 mount.append(dialog);fit();dialog.showModal();
 viewport?.addEventListener('resize',fit);
 viewport?.addEventListener('scroll',fit);
 const release=hostOnly?hostMail(thread,db,user.uid):
  conversation(thread,db,user,staff?recipient:user.uid,{staff,memberName,countIncoming});
 if(draft&&!hostOnly)thread.querySelector('textarea').value=draft;
 if(!staff&&!hostOnly)document.dispatchEvent(new Event('club-personal-open'));
 return dismiss;
}
