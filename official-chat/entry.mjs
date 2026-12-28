import {updateClubNavigation} from '../assets/js/club-navigation.mjs?v=glow1';
import {setCabinAccess} from '../cabin/entry.mjs?v=ab1';
import {watchHostMail} from './host-mail.mjs?v=ops1';
import {seatTesters} from '../meetings/config.mjs';

import {watchPersonalUnread} from './unread.mjs';

const counts = new Map([['/officer-center/', 0], ['/official-chat/', 0]]);
function renderBadges() {
  for (const link of document.querySelectorAll('#_navbar staff-service-links a')) {
    const badge = link.querySelector('.nav-unread');
    if (!badge) continue;
    const count = counts.get(link.getAttribute('href')) || 0;
    badge.hidden = count === 0;
    badge.textContent = count ? String(count) : '';
    link.setAttribute('aria-label', count ? link.title + '，' + count + ' 則未讀' : link.title);
  }
}
function mountServiceLinks() {
  const bar = document.querySelector('#_navbar .nav-btn-bar');
  const template = document.getElementById('service-links-template');
  if (bar && template && !bar.querySelector('staff-service-links')) {
    bar.append(template.content.cloneNode(true));
    renderBadges();
  }
}

mountServiceLinks();
document.addEventListener('hy-push-state-load', mountServiceLinks);

const auth = firebase.auth();
let personal, draft='', chatVersion=0;
function stopPersonal(){
  ++chatVersion;personal?.();personal=null;draft='';
}
// Keep the current page and scroll position. A normal link still works when
// opened in a separate tab or from a phone notification.
document.addEventListener('click',e=>{
  if(e.defaultPrevented||e.button!==0||e.altKey||e.metaKey||e.ctrlKey||e.shiftKey)return;
  const trigger=e.target.closest?.('staff-service-links a[href="/official-chat/"]');
  if(!trigger)return;
  const user=auth.currentUser;
  if(!user||!window.BGCEnrollment?.ready(user.uid))return;
  const staff=window.BGCEnrollment.staff(user.uid);
  if(!staff&&!Object.hasOwn(seatTesters,user.uid))return;
  e.preventDefault();e.stopPropagation();
  const launch=document.querySelector('#personal-chat-launch button');
  if(launch){if(launch.openFrom)launch.openFrom(trigger);else launch.click();return;}
  if(personal||document.querySelector('dialog.club-thread[open]'))return;
  const version=++chatVersion;
  import('./window.mjs?v=d1').then(({chatWindow})=>{
    if(version!==chatVersion||auth.currentUser?.uid!==user.uid||!trigger.isConnected||
      !window.BGCEnrollment.ready(user.uid)||staff!==window.BGCEnrollment.staff(user.uid))return;
    personal=chatWindow({db:firebase.firestore(),user,hostOnly:!staff,trigger,draft,
      onClose(text){personal=null;draft=text;}});
  }).catch(()=>{if(version===chatVersion)location.assign(trigger.href);});
},true);
let stopNotices = () => {}, noticeVersion=0;
function syncNotices(user,staff) {
  const current=++noticeVersion;
  stopNotices();
  stopNotices=()=>{};
  if(!user || user.isAnonymous)return;
  import('../site-notices/bell.mjs?v=ab1').then(({mountBell})=>{
    if(current===noticeVersion && auth.currentUser?.uid===user.uid){
      stopNotices=mountBell(firebase.firestore(),user,staff);
    }
  }).catch(()=>console.warn('站內通知元件暫時無法載入。'));
}
let stopCounts = () => {};
function watchCounts(db, uid) {
  let active = true;
  function set(path, count) {
    if (!active || auth.currentUser?.uid !== uid) return;
    counts.set(path, count);
    renderBadges();
  }
  const chats = db.collection('pilotOfficialChats');
  const stopGroup = chats.where('unreadMembers', '>', 0).onSnapshot({includeMetadataChanges:true}, snapshot => {
    if (!snapshot.metadata.fromCache && !snapshot.metadata.hasPendingWrites) {
      set('/officer-center/', snapshot.docs.reduce((sum, doc) => sum + doc.data().unreadMembers, 0));
    }
  }, () => set('/officer-center/', 0));
  const stopPersonal = watchPersonalUnread(chats.doc(uid).collection('messages'), count => set('/official-chat/', count));
  return () => { active = false; stopGroup(); stopPersonal(); };
}
function clearCounts() {
  stopCounts();
  delete document.documentElement.dataset.hostMail;
  stopCounts = () => {};
  for (const path of counts.keys()) counts.set(path, 0);
  renderBadges();
}
// Hydejack replaces <main> on navigation. Keep just one staff preview alive
// and reject late imports after a page, session or role change.
let stopPreview=()=>{},previewVersion=0,previewRoot=null,previewUid;
function previewPage(user,staff){
  const main=user&&staff?document.querySelector('main'):null;
  const article=main?.querySelector(':scope.layout-post > article.post, #guideDetail, #newsroom[data-mode="read"]');
  const root=article||main?.querySelector('#homeCarousel,template[data-home-preview]')||null;
  if(root&&root===previewRoot&&previewUid===user.uid)return;
  const version=++previewVersion;
  stopPreview();stopPreview=()=>{};
  previewRoot=root;previewUid=user?.uid;
  if(!root)return;
  const load=article?import('../news/reading.mjs?v=motion1'):import('../news/home.mjs?v=d1');
  load.then(module=>{
    if(version!==previewVersion||!root.isConnected||auth.currentUser?.uid!==user.uid||
        !window.BGCEnrollment?.ready(user.uid)||!window.BGCEnrollment.staff(user.uid))return;
    stopPreview=article?module.mountReading(article):module.home(firebase.firestore(),user,staff);
  }).catch(()=>{
    if(version===previewVersion)previewRoot=null;
    console.warn('暫時無法載入首頁或文章預覽。');
  });
}
let stopDecor=()=>{},decorVersion=0;
function syncDecor(user,staff){
  const version=++decorVersion;
  stopDecor();
  stopDecor=()=>{};
  if(!staff||user.isAnonymous)return;
  import('../assets/js/night-decor.mjs?v=d1').then(({decorate})=>{
    if(version===decorVersion&&auth.currentUser?.uid===user.uid&&window.BGCEnrollment.staff(user.uid)){
      stopDecor=decorate();
    }
  }).catch(()=>console.warn('暫時無法載入夜間裝飾。'));
}
function session(user) {
  stopPersonal();
  const staff=!!user && window.BGCEnrollment.staff(user.uid);
  clearCounts();
  if(user)document.documentElement.dataset.serviceRole=staff?'staff':'member';
  else delete document.documentElement.dataset.serviceRole;
  updateClubNavigation(user,staff);
  setCabinAccess(user,staff);
  syncNotices(user,staff);
  previewPage(user,staff);
  syncDecor(user,staff);
  if(staff)stopCounts=watchCounts(firebase.firestore(),user.uid);
  else if(user&&Object.hasOwn(seatTesters,user.uid)){
    stopCounts=watchHostMail(firebase.firestore(),user.uid,docs=>{
      if(user.uid!==auth.currentUser?.uid)return;
      document.documentElement.dataset.hostMail=docs.length?'ready':'';
      counts.set('/official-chat/',docs.filter(d=>!d.data().read).length);renderBadges();
    });
  }
}
window.BGCEnrollment?.watch(session);
document.addEventListener('hy-push-state-load',()=>{
  const user=auth.currentUser;
  const staff=!!user&&window.BGCEnrollment?.staff(user.uid);
  previewPage(user,staff);
  syncDecor(user,staff);
});
