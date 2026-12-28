// Use the existing pilot registration and phone record, including on pages outside its scope.
const vapidKey='BKdHnYpfj0kk2mPYbl3km9zodYj375HXFh1_BtbeI3kpHURQzvszqyvbECBMSrd6FL_c1wnZ02nfUrDW1Vc4bYw';
const workerPath = '/pwa-test/';
let sdk;
async function messaging() {
  if (!firebase.messaging) {
    sdk ??= new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = 'https://www.gstatic.com/firebasejs/10.12.2/firebase-messaging-compat.js';
      script.onload = resolve;
      script.onerror = () => { sdk = null; reject(Error('sdk')); };
      document.head.append(script);
    });
    await sdk;
  }
  if (!await firebase.messaging.isSupported()) throw Error('unsupported');
  return firebase.messaging();
}
async function phoneToken() {
  const api = await messaging();
  let reg = await navigator.serviceWorker.getRegistration(workerPath);
  if (!reg || new URL(reg.scope).pathname !== workerPath) {
    reg = await navigator.serviceWorker.register(workerPath+'sw.js?v=ops1', {scope:workerPath,updateViaCache:'none'});
  }
  if (!reg.active) {
    const worker = reg.installing || reg.waiting;
    if (!worker) throw Error('inactive');
    await new Promise((resolve,reject) => {
      const done = ok => {
        clearTimeout(timer);
        worker.removeEventListener('statechange', check);
        ok ? resolve() : reject(Error('worker'));
      };
      const check = () => {
        if (worker.state === 'activated') done(true);
        if (worker.state === 'redundant') done(false);
      };
      const timer = setTimeout(()=>done(false),12000);
      worker.addEventListener('statechange', check);
      check();
    });
  }
  if (Notification.permission !== 'granted') throw Error('permission');
  const token = await api.getToken({serviceWorkerRegistration:reg,vapidKey});
  if (!token) throw Error('token');
  return token;
}

export function phoneContext(path,staff,standalone) {
  const route = path.replace(/index\.html$/,'').replace(/^\/pwa-test\//,'/');
  if (standalone && route === '/') return 'home';
  if (staff && route === '/official-chat/') return 'chat';
  if (staff && route === '/officer-center/') return 'inbox';
  return null;
}
export function phoneAvailable(nav,standalone) {
  const ios = /iPhone|iPad|iPod/i.test(nav.userAgent) || (nav.platform==='MacIntel' && nav.maxTouchPoints>1);
  return (ios ? standalone : /Android/i.test(nav.userAgent)) && !/Line\/|FBAN|FBAV|Instagram/i.test(nav.userAgent);
}

function button(label,click) {
  const b = document.createElement('button');
  b.type='button'; b.textContent=label; b.onclick=click;
  return b;
}
const shown = new Set();
const wasShown = key => {
  try { return shown.has(key) || localStorage.getItem(key)==='1'; } catch { return shown.has(key); }
};
const remember = key => {
  shown.add(key);
  try { localStorage.setItem(key,'1'); } catch {}
};

export function mountPhone({db,user,staff,tester,settings,closeList}) {
  const standalone=()=>matchMedia('(display-mode: standalone)').matches || navigator.standalone===true;
  if (!phoneAvailable(navigator,standalone()) ||
      !('Notification' in window) || !navigator.serviceWorker || !window.PushManager) return ()=>{};
  const uid=user.uid, ref=db.collection('pilotBroadcastPhones').doc(uid);
  const dialog=document.createElement('dialog');
  dialog.className='club-phone';dialog.setAttribute('aria-label','手機通知設定');
  const panel=document.createElement('section');
  panel.className='club-phone'; panel.setAttribute('aria-label','開啟手機通知');
  const text=document.createElement('p'),status=document.createElement('p');
  status.setAttribute('role','status');
  const title=document.createElement('strong');
  const action=button('開啟通知',()=>change(!registered)), later=button('稍後再說',dismiss);
  const controls = document.createElement('div');
  controls.append(action,later);
  panel.append(title,text,status,controls);
  const trigger=button('手機通知設定',()=>{closeList(); check(true);});
  settings.append(trigger);
  const seenKey=where=>'bgc-notify-prompt:'+uid+':'+where;
  let serial=0, live=true, busy=false, device='', saved, registered=false, context=null;
  const current = n=>live && n===serial && firebase.auth().currentUser?.uid===uid;
  function dismiss() {
    if (busy) return;
    if (context) remember(seenKey(context));
    reset();
  }
  function reset() {
    serial++;
    panel.remove();
    if (dialog.open) dialog.close();
    dialog.remove();
    context=null;
  }
  dialog.oncancel=e=>{e.preventDefault();dismiss();};
  function update(message='') {
    const blocked=Notification.permission==='denied';
    title.textContent=registered?'這支手機已開啟通知':blocked?'手機通知已被封鎖':'要開啟手機通知嗎？';
    text.textContent=blocked?'請至系統或瀏覽器設定允許通知，再回到此處開啟。':
      (staff?'接收社員論壇新文章、例會、廣播及聊天室來訊。':tester?'接收社員論壇新文章、例會報名與選位提醒。':'接收社員論壇新文章提醒。')+
      '鎖定畫面可能顯示發文者的 ID 和標題。'+
      (saved && saved.device!==device?' 啟用後將取代原本接收通知的手機。':' 每個帳號可使用一支手機。');
    status.textContent=message;
    action.hidden=blocked && !registered;
    action.disabled=busy;
    action.textContent=registered?'停用這支手機的通知':saved && saved.device!==device?'改用這支手機':'開啟通知';
    later.disabled=busy;
    later.textContent=dialog.open || registered || blocked ? '關閉':'稍後再說';
  }
  async function change(on) {
    if (busy || !current(serial)) return;
    const n=serial;
    busy=true;
    update('正在設定…');
    try {
      // Request the OS prompt only during this explicit click, never on page load.
      if (on && Notification.permission!=='granted' && await Notification.requestPermission()!=='granted') {
        if (current(n)) { if (context) remember(seenKey(context)); update('尚未開啟，之後可從鈴鐺重新設定。'); }
        return;
      }
      if (!current(n)) return;
      const token=on?await phoneToken():null;
      if (!current(n)) return;
      await db.runTransaction(async tx=>{
        const row=(await tx.get(ref)).data();
        if (!current(n) || row?.device!==saved?.device || row?.token!==saved?.token) throw Error('changed');
        if (on) tx.set(ref,{device,token,since:firebase.firestore.FieldValue.serverTimestamp()});
        else if (row?.device===device) tx.delete(ref);
        else throw Error('changed');
      });
      if (!current(n)) return;
      saved=on?{device,token}:undefined;
      registered=on;
      if (context) remember(seenKey(context));
      if (!on) for (const key of ['home','chat','inbox']) remember(seenKey(key));
      update(on?'已啟用，之後可從鈴鐺調整。':'已停用這支手機的通知。');
    } catch (err) {
      if(current(n)) update(err.message==='changed'?'設定已有變動，請關閉後重新開啟確認。':'設定未完成，請確認通知權限及網路後重試。');
    } finally {
      busy=false;
      if(current(n)) update(status.textContent);
    }
  }
  async function check(manual=false) {
    if (!live || busy) return;
    reset();
    const n=serial;
    const room=staff&&document.querySelector('#personal-thread[open] #official-chat');
    context=room?'chat':phoneContext(location.pathname,staff,standalone());
    if (!manual && !context) return;
    const anchor=room||document.querySelector('#pwa-entry, #personal-chat-launch, #officer-inbox');
    if (manual) {
      dialog.append(panel);document.body.append(dialog);dialog.showModal();
      update('正在確認這支手機的設定…'); action.hidden=true;
    }
    try {
      device=localStorage.getItem('bgc-broadcast-phone');
      if (!device) {device=crypto.randomUUID();localStorage.setItem('bgc-broadcast-phone',device);}
      const snap=await ref.get({source:'server'});
      if(!current(n)) return;
      saved=snap.data();
      registered=saved?.device===device && Notification.permission==='granted';
      if (registered) {
        const token=await phoneToken();
        if (!current(n)) return;
        if (token!==saved.token) {
          await db.runTransaction(async tx=>{
            const row=(await tx.get(ref)).data();
            if (!current(n) || row?.device!==device || row.token!==saved.token) throw Error('changed');
            tx.update(ref,{token,since:firebase.firestore.FieldValue.serverTimestamp()});
          });
          if (!current(n)) return;
          saved={device,token};
        }
      }
      if (!manual) {
        if(registered || !anchor?.isConnected || wasShown(seenKey(context))) return;
        anchor.before(panel);
        remember(seenKey(context));
      }
      update();
    } catch {
      if (!current(n)) return;
      if (manual) {
        title.textContent='手機通知設定';text.textContent='暫時無法確認狀態，請檢查網路與瀏覽器設定後重試。';
        status.textContent=''; action.hidden=true; later.disabled=false;
      }
    }
  }
  const visit=()=>check();
  document.addEventListener('club-personal-open',visit);
  document.addEventListener('hy-push-state-load',visit);
  visit();
  return ()=>{live=false;reset();trigger.remove();document.removeEventListener('club-personal-open',visit);document.removeEventListener('hy-push-state-load',visit);};
}
