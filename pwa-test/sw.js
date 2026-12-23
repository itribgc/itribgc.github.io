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
  const tag=event.notification.tag,d=event.notification.data||{};
  if(tag.startsWith('bgc-forum-')){
    if(!/^[a-zA-Z0-9]{20}$/.test(d.runId||'')||tag!=='bgc-forum-'+d.runId)return;
    event.notification.close();event.waitUntil(openAppChat(null,null,'guides/post/?from=notification&id='+d.runId));return;
  }
  if(tag.startsWith('bgc-announcement-')||tag.startsWith('bgc-seat-')){
    const news=tag.startsWith('bgc-announcement-');
    const id=news?d.runId:d.sid;
    if(!validMember(id)||(news&&!/^[a-zA-Z0-9]{20}$/.test(id)))return;
    const path=news?'?from=notification&alerts='+id:'meetings/?from=notification&id='+id;
    event.notification.close();event.waitUntil(openAppChat(null,null,path));return;
  }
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
async function openAppChat(member,sid,page) {
  const target = new URL(page||(sid?'registrations/?from=notification':member?'officer-center/?from=notification':'official-chat/?from=notification'), scope);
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
      const chat = !page && !member && client.url === target.href ? client : await client.navigate(target.href);
      if (chat) return await chat.focus();
    } catch { /* The app may have been closed while checking its window. */ }
  }
  return self.clients.openWindow(target.href);
}

async function officialNotice({uid,runId,device,format,kind,member,sid,reminder,adminAuthor}){
  const id=kind.startsWith('meeting-')?sid:runId;
  if(!validMember(uid)||!validMember(id)||(kind!=='meeting-seat'&&!/^[a-zA-Z0-9]{20}$/.test(id))||typeof device!=='string')return;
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
  if(kind==='forum-post'){
    const notice=await read('clubForumPosts/'+runId),post=await read('guides/'+runId);
    const author=post?.authorUid?.stringValue;
    if(!notice||post?.status?.stringValue!=='published'||!validMember(author)||notice.authorUid?.stringValue!==author)return;
    const profile=adminAuthor==='1'?null:await read('users/'+author);
    const name=profile?.displayName?.stringValue;
    const by=adminAuthor==='1'?'管理員':name&&name!==author&&profile.displayNameConfirmed?.booleanValue!==false?name:'社員';
    const cover=post.coverImage?.stringValue||'';
    const thumbnail=/^data:image\/(webp|jpeg|png);base64,[a-zA-Z0-9+/=]+$/.test(cover)||/^\/(?!\/)/.test(cover)?cover:'';
    if(auth.currentUser?.uid!==uid)return;
    await self.registration.showNotification(by+' 在社員論壇發表了文章',{
      body:post.title.stringValue,tag:'bgc-forum-'+runId,data:{runId},
      icon:thumbnail||'/pwa-test/icon-192.png',...(thumbnail?{image:thumbnail}:{})
    });return;
  }
  if(kind==='site-announcement'){
    const notice=await read('pilotOfficialChats/'+key+'/notices/'+runId);
    if(auth.currentUser?.uid!==uid||!notice?.title?.stringValue||!notice.body?.stringValue||notice.kind)return;
    await self.registration.showNotification(notice.title.stringValue,{body:notice.body.stringValue.slice(0,240),
      tag:'bgc-announcement-'+runId,data:{runId},icon:'/pwa-test/icon-192.png'});return;
  }
  if(kind==='meeting-seat'){
    const marker=await read('clubMeetingState/seating');
    if(marker?.sid?.stringValue!==sid)return;
    const link=marker.registrationId?.stringValue;
    if(link&&(await read('clubMeetingState/current'))?.sid?.stringValue!==link)return;
    const meeting=await read('meetingAdminPilot/'+sid);
    if(auth.currentUser?.uid!==uid||meeting?.status?.stringValue!=='開放選位'||!meeting.pilotSeats?.booleanValue||
        !Object.hasOwn(meeting.roster?.mapValue?.fields||{},uid)||
        !(Date.now()>=Number(meeting.opens?.integerValue)&&(meeting.untilEnded?.booleanValue||Date.now()<Number(meeting.closes?.integerValue))))return;
    await self.registration.showNotification('例會開放選位',{body:meeting.name.stringValue,tag:'bgc-seat-'+sid,data:{sid},icon:'/pwa-test/icon-192.png'});return;
  }
  if(kind==='meeting-registration'){
    const [head,round]=await Promise.all([read('clubMeetingState/current'),read('clubMeetingRounds/'+sid)]);
    if(auth.currentUser?.uid!==uid||head?.sid?.stringValue!==sid||round?.state?.stringValue!=='open'||
       !(Date.parse(round.opens.timestampValue)<=Date.now()&&Date.now()<Date.parse(round.deadline.timestampValue)))return;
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
  if(['forum-post','meeting-registration','meeting-seat','site-announcement','scheduled-broadcast','staff-inbox'].includes(payload?.kind)){event.waitUntil(officialNotice(payload));return;}
  if (payload?.kind !== 'pilot-device-test' || !/^[a-zA-Z0-9]{20}$/.test(payload.requestId)) return;
  event.waitUntil(self.registration.showNotification('守夜人桌遊社', {
    body:'已收到社團發送的背景測試通知。點此前往官方聊天室。',
    tag:'bgc-remote-test-'+payload.requestId, icon:'/pwa-test/icon-192.png'
  }));
});
