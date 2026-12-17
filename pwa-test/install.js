import {seatTesters} from '../meetings/config.mjs';
import {eligible} from './config.js';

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
    link.rel = rel; link.href = '/pwa-test/' + href; link.dataset.pwaPilot = '';
    document.head.append(link);
  }
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('/pwa-test/sw.js', {scope:'/pwa-test/',updateViaCache:'none'}).catch(() => {
    // The homepage stays usable even without offline support.
  });
}
function lock() {
  stopGameLink();
  stopGameLink = () => {};
  const games = document.getElementById('game-launch');
  if (games) games.hidden = true;
  uid = null;
  document.querySelectorAll('[data-pwa-pilot]').forEach(link => link.remove());
  closeDialog(); render();
}
async function start() {
  const status = document.getElementById('pwa-status');
  if (!window.firebase?.apps.length || !window.BGCMemberLabPolicy) {
    if (status) status.textContent = '登入服務無法載入，請連線後重新整理。';
    return;
  }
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
      if (pilot) installMetadata();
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
  new MutationObserver(() => {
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
