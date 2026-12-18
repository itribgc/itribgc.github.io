import {conversation} from './conversation.mjs?v=20261218r';
import {watchStaff} from '../officer-center/role.mjs?v=2';
const root=document.querySelector('#official-chat');
let stop=()=>{};
function openChat(db,user,countIncoming=true){
 stop();
 if(!user||user.isAnonymous){
  root.innerHTML='<p>請先登入社員帳號。</p><a href="/login/">社員登入</a>';stop=()=>{};return;
 }
 root.textContent='正在確認幹部權限…';
 let close=()=>{};
 const release=watchStaff(db,user,allowed=>{
  close(); close=()=>{};
  root.textContent='測試期間僅開放現任幹部及網站管理員使用。';
  if(allowed)close=conversation(root,db,user,user.uid,{countIncoming});
 });
 stop=()=>{release();close();root.replaceChildren();};
}
const preview=window.chatPreview;
if(location.hostname==='127.0.0.1'&&preview?.db.app.options.projectId==='demo-club-chat')openChat(preview.db,preview.user,preview.legacy!==true);
else firebase.auth().onAuthStateChanged(u=>openChat(firebase.firestore(),u));
