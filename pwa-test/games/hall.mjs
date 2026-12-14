import {ADMIN_UID, FIREBASE_CONFIG} from '../../admin/member-space-next/config.mjs';
import {gameSlot, watchGameAccess} from './access.mjs';

const $ = selector => document.querySelector(selector);
const play = $('#play'), veil = $('#veil'), guide = $('#guide'), help = $('dialog');
const progress = $('progress'), message = $('#status'), note = $('#note');
const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
if (standalone()) {
  $('#back').href = '/pwa-test/';
  $('#back').lastChild.textContent = ' 回到 App';
}
navigator.serviceWorker?.addEventListener('message', event => {
  if (event.data === 'bgc-standalone-window') event.ports[0]?.postMessage(standalone());
});
$('#retry').onclick = () => location.reload();
guide.onclick = () => help.showModal();
help.onclose = () => { if (veil.hidden) play.focus(); };

const messages = {
  'signed-out':'請用社團帳號登入後再試玩。',
  checking:'正在確認試玩資格…',
  denied:'目前僅開放管理員、幹部及指定的選位測試帳號。',
  password:'請先完成首次登入的密碼設定。',
  unavailable:'無法確認試玩資格，請確認網路後重試。',
  loading:'正在準備遊戲大廳…',
  failed:'遊戲載入失敗，請檢查連線後重試。',
  graphics:'目前無法使用 WebGL 2，請更新瀏覽器或改用支援的裝置。'
};
let state, owner, player, timer, finished = false;
function cover(next) {
  state = next;
  clearTimeout(timer);
  veil.hidden = false;
  play.inert = true;
  if (help.open) help.close();
  guide.hidden = next !== 'loading';
  veil.classList.toggle('waiting', next === 'checking' || next === 'loading');
  progress.hidden = next !== 'loading';
  message.textContent = messages[next];
  note.textContent = next === 'loading' ? '首次載入約 11 MB，進度保留在這台裝置。' : '';
  $('#login').hidden = next !== 'signed-out';
  $('#password').hidden = next !== 'password';
  $('#retry').hidden = !['failed','unavailable','graphics'].includes(next);
  if (next === 'checking' || next === 'loading') {
    timer = setTimeout(() => {
      note.textContent = '等候時間較長，請確認網路連線，或重新載入。';
      $('#retry').hidden = false;
    }, next === 'loading' ? 60000 : 12000);
  }
}
function showPlayer() {
  clearTimeout(timer);
  state = 'playing';
  play.inert = false;
  veil.hidden = true;
  guide.hidden = false;
  if (!help.open) play.focus();
}
function fail(error) {
  if (finished || state !== 'loading' && state !== 'playing') return;
  finished = true;
  cover(/webgl|graphics/i.test(String(error)) ? 'graphics' : 'failed');
}
play.addEventListener('webglcontextlost', () => fail('graphics'));

function loadScript() {
  return new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.onload = resolve;
    script.onerror = () => reject(new Error('loader'));
    script.src = './v1/Web.loader.js';
    document.head.append(script);
  });
}
async function launch(uid) {
  owner = uid;
  cover('loading');
  const valid = () => !finished && state === 'loading' && firebase.auth().currentUser?.uid === uid;
  const slot = await gameSlot(uid);
  if (!valid()) return;
  window.nightTableSlot = slot;
  await loadScript();
  if (!valid()) return;
  const config = {
    dataUrl:'./v1/Web.data.unityweb', frameworkUrl:'./v1/Web.framework.js.unityweb',
    codeUrl:'./v1/Web.wasm.unityweb', streamingAssetsUrl:'./v1/StreamingAssets',
    companyName:'NightWatch BGC', productName:'Night Table', productVersion:'0.3.1',
    matchWebGLToCanvasSize:true, devicePixelRatio:Math.min(devicePixelRatio || 1, 1.8),
    showBanner:(text, kind) => { if (kind === 'error') fail(text); },
    errorHandler:reason => { fail(reason); return true; }
  };
  const instance = await window.createUnityInstance(play, config, fraction => {
    if (!valid()) return;
    const percent = Math.floor(fraction * 100);
    progress.value = percent;
    message.textContent = (percent < 90 ? '載入三款遊戲　' : '點亮桌燈　') + percent + '%';
  });
  if (!valid()) { instance.Quit(); return; }
  player = instance;
  showPlayer();
}
function access(next, uid) {
  if (finished) return;
  if (next === 'ready') {
    if (!owner) { launch(uid).catch(fail); return; }
    if (owner === uid) {
      if (player && state === 'checking') showPlayer();
      return;
    }
  }
  // Do not let a second account inherit the first account's Unity heap.
  // Hide the canvas immediately, even during a download or a profile change.
  cover(next === 'ready' ? 'checking' : next);
  if (!owner || (next === 'checking' && player)) return;
  finished = true;
  if (player) player.Quit();
  location.reload();
}
window.addEventListener('pagehide', () => {
  finished = true;
  play.inert = true;
  veil.hidden = false;
});
window.addEventListener('pageshow', event => { if (event.persisted) location.reload(); });

cover('checking');
try {
  if (!firebase.apps.length) firebase.initializeApp(FIREBASE_CONFIG);
  await import('/assets/js/membership-guard.js');
  watchGameAccess(firebase.auth(), firebase.firestore(), ADMIN_UID, access);
} catch {
  cover('unavailable');
}
