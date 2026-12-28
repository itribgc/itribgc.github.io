import {seatTesters} from '../meetings/config.mjs';
import {chatWindow} from './window.mjs?v=d1';
import {watchStaff} from '../officer-center/role.mjs?v=2';
const root=document.querySelector('#personal-chat-launch');
let stop=()=>{};
function openChat(db,user,countIncoming=true){
 stop();
 if(!user||user.isAnonymous){
  root.innerHTML='<p>請先登入社員帳號。</p><a href="/login/">社員登入</a>';stop=()=>{};return;
 }
 root.textContent='正在確認幹部權限…';
 let close, draft='';
 const release=watchStaff(db,user,allowed=>{
  close?.();draft='';
  root.textContent='測試期間僅開放現任幹部及網站管理員使用。';
  if(!allowed&&!(Object.hasOwn(seatTesters,user.uid)&&window.BGCEnrollment?.ready(user.uid)))return;
  const trigger=document.createElement('button');
  trigger.type='button';trigger.setAttribute('aria-haspopup','dialog');
  trigger.textContent=allowed?'開啟個人官方聊天室':'查看桌長通知';
  trigger.openFrom=origin=>{
   if(!close&&root.isConnected)close=chatWindow({db,user,hostOnly:!allowed,trigger:origin,countIncoming,draft,
    onClose(text){draft=text;close=null;}});
  };
  trigger.onclick=()=>trigger.openFrom(trigger);
  root.replaceChildren(trigger);trigger.click();
 });
 stop=()=>{release();close?.();draft='';root.replaceChildren();};
}
const preview=window.chatPreview;
if(location.hostname==='127.0.0.1'&&preview?.db.app.options.projectId==='demo-club-chat')openChat(preview.db,preview.user,preview.legacy!==true);
else firebase.auth().onAuthStateChanged(u=>openChat(firebase.firestore(),u));
