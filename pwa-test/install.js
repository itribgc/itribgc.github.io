import {seatTesters} from '../meetings/config.mjs';
import {eligible} from './config.js';
import {FIREBASE_CONFIG} from '../admin/member-space-next/config.mjs';

const pilot = location.pathname === '/pwa-test/' || location.pathname === '/pwa-test/index.html';
const display = matchMedia('(display-mode: standalone)');
const standalone = () => display.matches || navigator.standalone === true;
const agent = navigator.userAgent;
const ios = /iPhone|iPad|iPod/i.test(agent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const embedded = /Line\/|FBAN|FBAV|Instagram/i.test(agent);
const mobile = ios || /Android/i.test(agent);
let generation = 0;
let uid = null;
let dialog;
let installed = false;
let invited = false;
let stopGameLink = () => {};
const vapidKey='BKdHnYpfj0kk2mPYbl3km9zodYj375HXFh1_BtbeI3kpHURQzvszqyvbECBMSrd6FL_c1wnZ02nfUrDW1Vc4bYw';

async function setupScheduled(user, check) {
  const panel=document.querySelector('#scheduled-notices'), status=panel.querySelector('[role=status]');
  const enable=panel.querySelector('#subscribe-scheduled'), disable=panel.querySelector('#unsubscribe-scheduled');
  const current=()=>check===generation && firebase.auth().currentUser?.uid===user.uid;
  const db=firebase.firestore(), ref=db.collection('pilotBroadcastPhones').doc(user.uid);
  panel.hidden=false; enable.disabled=true; disable.hidden=true;
  try {
    if (!('Notification' in window) || !navigator.serviceWorker || !(await firebase.messaging.isSupported()) || (ios && !standalone())) {
      status.textContent='請從支援通知的瀏覽器安裝，再從主畫面開啟。';return;
    }
    let device=localStorage.getItem('bgc-broadcast-phone');
    if (!device) {device=crypto.randomUUID();localStorage.setItem('bgc-broadcast-phone',device);}
    const show=on=>{enable.hidden=on; disable.hidden=!on; enable.disabled=false;disable.disabled=false;
      status.textContent=on?'此手機已啟用社團通知。':'此手機尚未啟用社團通知。';};
    const saved=await ref.get({source:'server'});
    if (!current())return;
    const registered=saved.data()?.device===device;
    if(registered && Notification.permission==='granted'){
      const reg=await navigator.serviceWorker.ready;
      const token=await firebase.messaging().getToken({serviceWorkerRegistration:reg,vapidKey});
      if(!current())return;
      if(token && token!==saved.data().token){
        await db.runTransaction(async tx=>{
          const record=(await tx.get(ref)).data();
          if(record?.device===device && record.token===saved.data().token)
            tx.update(ref,{token,since:firebase.firestore.FieldValue.serverTimestamp()});
        });
      }
    }
    if(!current())return;
    show(registered && Notification.permission==='granted');
    async function change(on){
      enable.disabled=disable.disabled=true;
      try{
        if(on){
          if(await Notification.requestPermission()!=='granted')throw Error('請在系統設定允許通知。');
          const reg=await navigator.serviceWorker.ready;
          const token=await firebase.messaging().getToken({serviceWorkerRegistration:reg,vapidKey});
          if(!current()||!token)return;
          await ref.set({device,token,since:firebase.firestore.FieldValue.serverTimestamp()});
        }else{
          await db.runTransaction(async tx=>{
            if((await tx.get(ref)).data()?.device===device)tx.delete(ref);
          });
        }
        if(current())show(on);
      }catch(error){if(current())status.textContent='設定失敗，'+(error.code||error.message);}
      finally{if(current())enable.disabled=disable.disabled=false;}
    }
    enable.onclick=()=>change(true); disable.onclick=()=>change(false);
  }catch{if(current())status.textContent='通知設定載入失敗，請確認身分及網路後重新整理。';}
}

function guidance() {
  if (embedded) return ios ? '請從選單選擇「以 Safari 開啟」，或複製此頁網址到 Safari。' : '請從選單選擇以 Chrome 開啟此頁。';
  if (ios) return '在 Safari 開啟此頁，點「分享」（部分版面在「更多」內），選「加入主畫面」。若出現「打開為網頁 App」，請開啟後點「加入」。';
  if (/Android/i.test(agent)) return '請打開 Chrome 選單，尋找「安裝應用程式」或「加到主畫面」。可用項目依瀏覽器而異。';
  return '請查看瀏覽器網址列或選單是否提供安裝選項，也可在手機登入同一帳號測試。';
}
function button(label, action) {
  const element = document.createElement('button');
  element.type = 'button';
  element.className = 'bgc-install-button';
  element.textContent = label;
  element.onclick = action;
  return element;
}
function closeDialog() {
  dialog?.close();
  dialog?.remove();
  dialog = null;
}
function remember() {
  try { localStorage.setItem('bgc-pwa-later-' + uid, '1'); } catch {}
  closeDialog();
}
function invite() {
  if (!uid || installed || standalone() || dialog?.open) return;
  dialog = document.createElement('dialog');
  dialog.id = 'pwa-invite';
  dialog.setAttribute('aria-labelledby','pwa-heading');
  dialog.innerHTML = '<img src="/pwa-test/icon-192.png" width="64" height="64" alt=""><h2 id="pwa-heading">把守夜人桌遊社裝進手機！</h2><p>隨時查看桌遊攻略、社員論壇、留言與揪團資訊</p><p role="status"></p>';
  const help = dialog.querySelector('[role=status]');
  const install = button('安裝 App', async () => {
    if (!uid || standalone()) return;
    if (!pilot) { location.assign('/pwa-test/#install'); return; }
    const prompt = window.bgcInstallPrompt;
    if (!prompt || embedded) { help.textContent = guidance(); return; }
    window.bgcInstallPrompt = null;
    try { await prompt.prompt(); await prompt.userChoice; } catch { help.textContent = guidance(); }
  });
  const later = button('稍後再說', remember);
  later.id = 'pwa-later';
  dialog.append(install, later);
  dialog.oncancel = event => { event.preventDefault(); remember(); };
  document.body.append(dialog);
  dialog.showModal();
}
function render() {
  const mount = document.getElementById('pwa-entry');
  if (!mount) { closeDialog(); return; }
  if ((!pilot && !mobile) || !uid || standalone() || installed) {
    mount.replaceChildren(); closeDialog(); return;
  }
  if (!mount.firstChild) mount.append(button('安裝 App', invite));
  if (invited) return;
  invited = true;
  let deferred = false;
  try { deferred = !!localStorage.getItem('bgc-pwa-later-' + uid); } catch {}
  if ((pilot && location.hash === '#install') || (mobile && !deferred)) invite();
}
function installMetadata() {
  for (const [rel,href] of [['manifest','manifest.webmanifest'],['apple-touch-icon','apple-touch-icon.png']]) {
    const link = document.createElement('link');
    link.rel = rel; link.href = './' + href; link.dataset.pwaPilot = '';
    document.head.append(link);
  }
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js', {scope:'./',updateViaCache:'none'}).catch(() => {
    if (uid) document.getElementById('pwa-status').textContent = '目前無法啟用離線功能。';
  });
}
function setupDeviceTest() {
  const panel = document.getElementById('notification-test');
  if (!panel) return;
  panel.hidden = false;
  const action = panel.querySelector('button'), status = panel.querySelector('[role=status]');
  status.textContent = '';
  action.disabled = !('Notification' in window && 'serviceWorker' in navigator) || (ios && !standalone());
  const remote = panel.querySelector('#request-remote-test'), remoteStatus = panel.querySelector('#remote-status');
  remoteStatus.textContent = '';
  remote.disabled = action.disabled || !firebase.messaging?.isSupported();
  remote.onclick = async () => {
    const check = generation;
    remote.disabled = true;
    try {
      if (await Notification.requestPermission() !== 'granted') throw Error('請先允許系統通知。');
      const registration = await navigator.serviceWorker.getRegistration(location.href);
      if (!registration?.active) throw Error('請重新整理後再試。');
      const token = await firebase.messaging().getToken({
        serviceWorkerRegistration:registration,
        vapidKey
      });
      if (!token || check !== generation || firebase.auth().currentUser?.uid !== uid) return;
      const request = firebase.firestore().collection('pilotPushDeviceTests').doc();
      await request.set({uid, token, state:'pending', requestedAt:firebase.firestore.FieldValue.serverTimestamp()});
      if (check === generation) remoteStatus.textContent = '已登記。現在可將 App 切到背景，等候約一至兩分鐘。測試要求十分鐘後失效。';
    } catch (error) {
      if (check === generation) remoteStatus.textContent = '無法登記測試：'+(error.code || error.message);
    } finally { if (check === generation) remote.disabled = false; }
  };
  if (action.disabled) status.textContent = ios ? '請先加入主畫面，再從主畫面開啟測試。' : '目前瀏覽器無法顯示系統通知。';
  action.onclick = async () => {
    const owner = uid, check = generation;
    if (!owner) return;
    action.disabled = true;
    try {
      const permission = await Notification.requestPermission();
      if (generation !== check) return;
      if (permission !== 'granted') { status.textContent = '尚未取得通知權限，可在瀏覽器或系統設定調整。'; return; }
      const registration = await navigator.serviceWorker.getRegistration(location.href);
      if (!registration?.active) { status.textContent = '通知服務尚未就緒，請稍後再試。'; return; }
      if (generation !== check || firebase.auth().currentUser?.uid !== owner) return;
      await registration.showNotification('守夜人桌遊社', {body:'裝置測試成功，點此前往官方聊天室。',
        icon:'/pwa-test/icon-192.png', tag:'bgc-device-test'});
      if (generation === check) status.textContent = '已請系統顯示通知，請查看通知中心。';
    } catch { if (generation === check) status.textContent = '裝置無法顯示通知，請檢查系統設定。'; }
    finally { if (generation === check) action.disabled = false; }
  };
}
function lock() {
  stopGameLink();
  stopGameLink = () => {};
  const games = document.getElementById('game-launch');
  if (games) games.hidden = true;
  const notices=document.getElementById('scheduled-notices');
  if(notices)notices.hidden=true;
  const panel = document.getElementById('notification-test');
  if (panel) panel.hidden = true;
  uid = null;
  document.querySelectorAll('[data-pwa-pilot]').forEach(link => link.remove());
  closeDialog(); render();
}
async function start() {
  const status = document.getElementById('pwa-status');
  if (pilot && window.firebase && !firebase.apps.length) firebase.initializeApp({...FIREBASE_CONFIG, messagingSenderId:FIREBASE_CONFIG.appId.split(':')[1]});
  if (!window.firebase?.apps.length || !window.BGCMemberLabPolicy) {
    if (status) status.textContent = '登入服務無法載入，請連線後重新整理。';
    return;
  }
  if(pilot)await import("/assets/js/membership-guard.js");
  const auth = firebase.auth();
  auth.onIdTokenChanged(async user => {
    const check = ++generation;
    const previous = uid;
    lock();
    if (status) status.textContent = user ? '正在確認登入狀態…' : '請先登入社團帳號。';
    if (!user) { invited = false; return; }
    try {
      const token = await user.getIdTokenResult();
      if (check !== generation || auth.currentUser?.uid !== user.uid) return;
      const adminEligible=eligible(user, token, window.BGCMemberLabPolicy);
      const staffPilot=pilot && !user.isAnonymous && (Object.hasOwn(seatTesters,user.uid) || user.uid===window.BGCMemberLabPolicy.ADMIN_UID ||
        (await firebase.firestore().collection('clubRoles').doc(user.uid).get({source:'server'})).data()?.active===true);
      if(check!==generation)return;
      if (!adminEligible && !staffPilot) {
        if (status) status.textContent = '目前帳號無法使用此入口。';
        return;
      }
      uid = user.uid;
      if (previous !== uid) invited = false;
      if (status) status.textContent = '已登入，可從下方進入社團首頁。';
      if (pilot) { installMetadata(); if(user.uid===window.BGCMemberLabPolicy.ADMIN_UID)setupDeviceTest(); if(staffPilot)setupScheduled(user,check); }
      const games = document.getElementById('game-launch');
      if (pilot && staffPilot && games) {
        import('./games/access.mjs').then(({watchGameAccess}) => {
          if (check !== generation || auth.currentUser?.uid !== user.uid) return;
          stopGameLink = watchGameAccess(auth, firebase.firestore(), window.BGCMemberLabPolicy.ADMIN_UID, state => {
            if (check === generation && auth.currentUser?.uid === user.uid) games.hidden = state !== 'ready';
          });
        }).catch(() => { if (check === generation) games.hidden = true; });
      }
      render();
    } catch { if (status && check === generation) status.textContent = '無法確認登入狀態，請重新整理。'; }
  });
  if (!pilot) new MutationObserver(() => {
    const mount = document.getElementById('pwa-entry');
    if ((mobile && mount && !mount.firstChild && uid && !standalone() && !installed) || (!mount && dialog)) render();
  }).observe(document.body,{childList:true,subtree:true});
  display.addEventListener?.('change', render);
  window.addEventListener('appinstalled', () => { installed = true; render(); });
}
if (location.pathname.startsWith('/pwa-test/')) {
  navigator.serviceWorker?.addEventListener('message', event => {
    if (event.data === 'bgc-standalone-window') event.ports[0]?.postMessage(standalone());
  });
}
start();
