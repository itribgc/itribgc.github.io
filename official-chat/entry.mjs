import {updateClubNavigation} from '../assets/js/club-navigation.mjs?v=ed1';
import {setCabinAccess} from '../cabin/entry.mjs?v=eng1';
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
let stopNotices = () => {}, noticeVersion=0;
function syncNotices(user,staff) {
  const current=++noticeVersion;
  stopNotices();
  stopNotices=()=>{};
  if(!user || user.isAnonymous)return;
  import('../site-notices/bell.mjs?v=eng1').then(({mountBell})=>{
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
let stopHomepage=()=>{},homeVersion=0,homeRoot=null,homeUid;
function homepage(user,staff){
  const root=user&&staff?document.querySelector('main #homeCarousel,main template[data-home-preview]'):null;
  if(root&&root===homeRoot&&homeUid===user.uid)return;
  const version=++homeVersion;
  stopHomepage();stopHomepage=()=>{};
  homeRoot=root;homeUid=user?.uid;
  if(!root)return;
  import('../news/home.mjs?v=officer4').then(({home})=>{
    if(version===homeVersion&&root.isConnected&&auth.currentUser?.uid===user.uid)
      stopHomepage=home(firebase.firestore(),user,staff);
  }).catch(()=>{
    if(version===homeVersion)homeRoot=null;
    console.warn('首頁貼文暫時無法載入。');
  });
}
function session(user) {
  const staff=!!user && window.BGCEnrollment.staff(user.uid);
  clearCounts();
  if(user)document.documentElement.dataset.serviceRole=staff?'staff':'member';
  else delete document.documentElement.dataset.serviceRole;
  updateClubNavigation(user,staff);
  setCabinAccess(user,staff);
  syncNotices(user,staff);
  homepage(user,staff);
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
  homepage(user,!!user&&window.BGCEnrollment?.staff(user.uid));
});
