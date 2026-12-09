import {ADMIN_UID,FIREBASE_CONFIG} from './config.mjs';
const $=id=>document.getElementById(id);let auth,epoch=0;
function lock(message,login=false){window.BGC_MEMBER_SESSION=null;$('member-area').hidden=true;$('member-area').inert=true;$('access-gate').hidden=false;$('gate-message').textContent=message;$('login-form').hidden=!login;document.querySelectorAll('dialog[open]').forEach(d=>d.close());window.dispatchEvent(new Event('member-locked'));}
function unlock(session){window.BGC_MEMBER_SESSION=session;$('access-gate').hidden=true;$('member-area').hidden=false;$('member-area').inert=false;window.dispatchEvent(new CustomEvent('member-ready',{detail:session}));}
async function timeout(promise){let timer;try{return await Promise.race([promise,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('登入驗證逾時，請稍後重試。')),15000);})]);}finally{clearTimeout(timer);}}
async function script(src){return timeout(new Promise((resolve,reject)=>{const s=document.createElement('script');s.src=src;s.onload=resolve;s.onerror=()=>reject(Error('Firebase 資源載入失敗，請檢查網路。'));document.head.appendChild(s);}));}
async function start(){
 // The local engineering server injects this flag only into a read-only visual fixture.
 // It never grants a JWT, wallet or API authority. The hosted HTML does not set it.
 if(window.BGC_VISUAL_FIXTURE===true){unlock({uid:'visual-fixture',name:'守夜旅人',visual:true,isCurrent:()=>true,getToken:async()=>{throw Error('唯讀預覽沒有登入憑證。');}});return;}
 try{if(!window.firebase){await script('https://www.gstatic.com/firebasejs/10.12.2/firebase-app-compat.js');await script('https://www.gstatic.com/firebasejs/10.12.2/firebase-auth-compat.js');}if(!firebase.apps.length)firebase.initializeApp(FIREBASE_CONFIG);auth=firebase.auth();auth.languageCode='zh-TW';
 auth.onAuthStateChanged(async user=>{const check=++epoch;lock(user?'正在驗證管理員權限…':'請使用社團管理員帳號登入。',!user);$('switch-account').hidden=!user;if(!user)return;try{if(user.isAnonymous||user.uid!==ADMIN_UID)throw Error('目前僅開放管理員帳號。');await timeout(user.reload());const token=await timeout(user.getIdTokenResult(true));const c=token.claims;if(check!==epoch||auth.currentUser?.uid!==user.uid)return;if(c.sub!==ADMIN_UID||c.aud!==FIREBASE_CONFIG.projectId||c.iss!==`https://securetoken.google.com/${FIREBASE_CONFIG.projectId}`||c.exp*1000<=Date.now())throw Error('無法驗證管理員權限。');const isCurrent=()=>check===epoch&&auth.currentUser?.uid===user.uid;unlock({uid:user.uid,name:user.displayName||'守夜旅人',visual:false,isCurrent,getToken:async()=>{if(!isCurrent())throw Error('登入狀態已變更。');return auth.currentUser.getIdToken();}});}catch(e){if(check===epoch)lock(e.message||'管理員驗證失敗。');}});
 $('login-form').addEventListener('submit',async e=>{e.preventDefault();$('login-submit').disabled=true;$('gate-message').textContent='正在登入…';try{await auth.signInWithEmailAndPassword($('login-email').value.trim(),$('login-password').value);}catch{lock('登入失敗，請確認帳號密碼與網路。',true);}finally{$('login-password').value='';$('login-submit').disabled=false;}});
 async function signout(){++epoch;lock('正在登出…');try{await auth.signOut();}catch{lock('登出未完成，請重新整理後再試。');}}
 $('signout').addEventListener('click',signout);$('switch-account').addEventListener('click',signout);
 }catch(e){lock(e.message||'登入服務未能載入。');}
}
start();
