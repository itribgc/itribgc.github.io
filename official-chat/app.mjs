import {conversation} from './conversation.mjs';
const root=document.querySelector('#official-chat');
let stop=()=>{};
function openChat(db,user,countIncoming=true){
 stop();
 if(!user||user.isAnonymous){
  root.innerHTML='<p>請先登入社員帳號。</p><a href="/login/">社員登入</a>';stop=()=>{};return;
 }
 stop=conversation(root,db,user,user.uid,{countIncoming});
}
const preview=window.chatPreview;
if(location.hostname==='127.0.0.1'&&preview?.db.app.options.projectId==='demo-club-chat')openChat(preview.db,preview.user,preview.legacy!==true);
else firebase.auth().onAuthStateChanged(u=>openChat(firebase.firestore(),u));
