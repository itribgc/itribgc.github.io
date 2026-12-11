const CACHE = 'bgc-pwa-test-static-v1';
if(typeof importScripts==='function'){
  importScripts('https://www.gstatic.com/firebasejs/10.12.2/firebase-app-compat.js','https://www.gstatic.com/firebasejs/10.12.2/firebase-auth-compat.js');
  firebase.initializeApp({apiKey:'AIzaSyARLnYPUUSVIXiK3UJnlSw93AeAm3_sSz8',projectId:'itribgc-0',appId:'1:535892877472:web:2270ac423ffd6f38b1e9c5',authDomain:'itribgc-0.firebaseapp.com'});
}
const scope = self.registration.scope;
const assets = ['offline.html', 'icon-192.png', 'icon-512.png', 'apple-touch-icon.png'].map(path => new URL(path, scope).href);
self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(assets)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) {
      if (key.startsWith('bgc-pwa-test-static-') && key !== CACHE) await caches.delete(key);
    }
    await self.clients.claim();
  })());
});
self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET' || request.headers.has('Authorization')) return;
  if (request.mode === 'navigate' && request.url === scope) {
    event.respondWith(fetch(request).catch(() => caches.open(CACHE).then(cache => cache.match(assets[0]))));
  } else if (assets.includes(request.url)) {
    event.respondWith(caches.open(CACHE).then(async cache => await cache.match(request.url) || fetch(request)));
  }
});

self.addEventListener('notificationclick', event => {
  if(event.notification.tag.startsWith('bgc-meeting-')){
    const sid=event.notification.data?.sid;if(!/^[a-zA-Z0-9]{20}$/.test(sid))return;
    event.notification.close();event.waitUntil(openAppChat(null,sid));return;
  }
  const staff=event.notification.tag.startsWith('bgc-inbox-');
  const member=staff?event.notification.data?.member:null;
  if(staff && !validMember(member))return;
  if (!staff && event.notification.tag !== 'bgc-device-test' && !event.notification.tag.startsWith('bgc-remote-test-') && !event.notification.tag.startsWith('bgc-broadcast-')) return;
  event.notification.close();
  event.waitUntil(openAppChat(member));
});

function validMember(value){return typeof value==='string' && /^[a-zA-Z0-9_-]{1,128}$/.test(value);}
async function openAppChat(member,sid) {
  const target = new URL(sid?'registrations/?from=notification':member?'officer-center/?from=notification':'official-chat/?from=notification', scope);
  if(sid)target.searchParams.set('id',sid);
  if(member)target.searchParams.set('member',member);
  const windows = await self.clients.matchAll({type:'window'});
  for (const client of windows) {
    if (!client.url.startsWith(scope)) continue;
    const standalone = await new Promise(resolve => {
      const channel = new MessageChannel();
      const finish = value => { clearTimeout(timer); channel.port1.close(); resolve(value); };
      const timer = setTimeout(() => finish(false), 250);
      channel.port1.onmessage = event => finish(event.data === true);
      try { client.postMessage('bgc-standalone-window', [channel.port2]); }
      catch { finish(false); }
    });
    if (!standalone) continue;
    try {
      const chat = !member && client.url === target.href ? client : await client.navigate(target.href);
      if (chat) return await chat.focus();
    } catch { /* The app may have been closed while checking its window. */ }
  }
  return self.clients.openWindow(target.href);
}

async function officialNotice({uid,runId,device,format,kind,member,sid,reminder}){
  if(typeof uid!=='string'||uid.includes('/')||!uid||!/^\w{20}$/.test(kind==='meeting-registration'?sid:runId)||typeof device!=='string')return;
  const auth=firebase.auth();
  const user=await new Promise(resolve=>{const stop=auth.onAuthStateChanged(u=>{stop();resolve(u);});});
  if(user?.uid!==uid)return;
  const token=await user.getIdToken();
  const read=async path=>{
    const response=await fetch('https://firestore.googleapis.com/v1/projects/itribgc-0/databases/(default)/documents/'+path,
      {headers:{Authorization:'Bearer '+token},cache:'no-store'});
    return response.ok?(await response.json()).fields:null;
  };
  const key=encodeURIComponent(uid);
  const phone=await read('pilotBroadcastPhones/'+key);
  if(phone?.device?.stringValue!==device)return;
  if(kind==='meeting-registration'){
    const round=await read('clubMeetingRounds/'+sid);
    if(auth.currentUser?.uid!==uid || round?.state?.stringValue!=='open' || Date.now()>=Date.parse(round.deadline.timestampValue))return;
    await self.registration.showNotification(reminder==='1'?'例會報名提醒':'例會開放報名',{body:round.title.stringValue,tag:'bgc-meeting-'+sid,data:{sid},icon:'/pwa-test/icon-192.png'});return;
  }
  const staff=kind==='staff-inbox';
  if(staff && !validMember(member))return;
  const thread=staff?encodeURIComponent(member):key;
  const chat=await read('pilotOfficialChats/'+thread);
  if(chat?.lastId?.stringValue!==runId || chat.lastMode?.stringValue!==(staff?'member':'official') || auth.currentUser?.uid!==uid)return;
  if(staff){
    const [profile,msg]=await Promise.all([read('users/'+thread),read('pilotOfficialChats/'+thread+'/messages/'+runId)]);
    if(msg?.read?.booleanValue!==false || msg.senderUid?.stringValue!==member || auth.currentUser?.uid!==uid)return;
    await self.registration.showNotification((profile?.displayName?.stringValue||member)+' 傳來訊息',{
      body:msg.text.stringValue.slice(0,240),tag:'bgc-inbox-'+member,data:{member},icon:'/pwa-test/icon-192.png'
    });
    return;
  }
  const lines=chat.lastText.stringValue.split('\n');
  const title=format==='official-reply'?'守夜人，你有一則訊息':lines.shift()||'守夜人桌遊社';
  await self.registration.showNotification(title,{
    body:lines.join('\n').trim().slice(0,240),tag:'bgc-broadcast-'+uid,icon:'/pwa-test/icon-192.png'
  });
}

self.addEventListener('push', event => {
  let payload;
  try { payload = event.data?.json()?.data; } catch { return; }
  if(payload?.kind==='meeting-registration'||payload?.kind==='scheduled-broadcast'||payload?.kind==='staff-inbox'){event.waitUntil(officialNotice(payload));return;}
  if (payload?.kind !== 'pilot-device-test' || !/^[a-zA-Z0-9]{20}$/.test(payload.requestId)) return;
  event.waitUntil(self.registration.showNotification('守夜人桌遊社', {
    body:'已收到社團發送的背景測試通知。點此前往官方聊天室。',
    tag:'bgc-remote-test-'+payload.requestId, icon:'/pwa-test/icon-192.png'
  }));
});
