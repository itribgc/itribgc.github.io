import {updateClubNavigation} from '../assets/js/club-navigation.mjs?v=6';
import {setCabinAccess} from '../cabin/entry.mjs?v=3';
import {watchStaff} from '../officer-center/role.mjs';

import {watchPersonalUnread} from './unread.mjs';

const counts = new Map([['/officer-center/', 0], ['/official-chat/', 0]]);
function renderBadges() {
  for (const link of document.querySelectorAll('#_navbar staff-service-links a')) {
    const count = counts.get(link.getAttribute('href')) || 0;
    const badge = link.querySelector('.nav-unread');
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
  import('../site-notices/bell.mjs?v=2').then(({mountBell})=>{
    if(current===noticeVersion && auth.currentUser?.uid===user.uid){
      stopNotices=mountBell(firebase.firestore(),user,staff);
    }
  }).catch(()=>console.warn('站內通知元件暫時無法載入。'));
}
let stopRole = () => {};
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
  stopCounts = () => {};
  for (const path of counts.keys()) counts.set(path, 0);
  renderBadges();
}
let identified=null;
function session(user) {
  if(user && identified===user.uid)return;
  identified=null;
  clearCounts();
  syncNotices(null,false);
  stopRole();
  delete document.documentElement.dataset.serviceRole;
  updateClubNavigation(null,false);
  setCabinAccess(null);
  if (!user || user.isAnonymous || (window.BGCEnrollment&&!window.BGCEnrollment.ready(user.uid)))return;
  identified=user.uid;
  document.documentElement.dataset.serviceRole = 'member';
  stopRole = watchStaff(firebase.firestore(), user, allowed => {
    if (auth.currentUser?.uid === user.uid) {
      clearCounts();
      document.documentElement.dataset.serviceRole = allowed ? 'staff' : 'member';
      updateClubNavigation(user,allowed);
      setCabinAccess(user,allowed);
      syncNotices(user,allowed);
      if (allowed) stopCounts = watchCounts(firebase.firestore(), user.uid);
    }
  });
}
auth.onAuthStateChanged(session);
window.addEventListener('bgc-identity-ready',()=>session(auth.currentUser));
