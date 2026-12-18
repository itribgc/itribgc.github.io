import {updateClubNavigation} from '../assets/js/club-navigation.mjs?v=20261218r';
import {setCabinAccess} from '../cabin/entry.mjs?v=20261218r';
import {seatTesters} from '../meetings/config.mjs';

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
  if(!staff){
    // The meeting pilot still has device settings on Home, independent of the staff bell.
    const anchor=document.querySelector('#pwa-entry');
    if(anchor&&Object.hasOwn(seatTesters,user.uid)){
      import('../pwa-test/phone.mjs?v=20261218r').then(({mountPhone})=>{
        if(current!==noticeVersion||auth.currentUser?.uid!==user.uid)return;
        const settings=document.createElement('div');anchor.after(settings);
        const stop=mountPhone({db:firebase.firestore(),user,staff:false,tester:true,settings,closeList(){}});
        stopNotices=()=>{stop();settings.remove();};
      }).catch(()=>console.warn('暫時無法載入例會手機通知設定。'));
    }
    return;
  }
  import('../site-notices/bell.mjs?v=20261218r').then(({mountBell})=>{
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
  stopCounts = () => {};
  for (const path of counts.keys()) counts.set(path, 0);
  renderBadges();
}
let stopHomepage=()=>{},homeVersion=0;
function homepage(user,staff){
  const version=++homeVersion;
  stopHomepage();stopHomepage=()=>{};
  if(!staff||!(document.querySelector('#homeCarousel,#carousel')||location.pathname==='/example/'))return;
  import('../news/home.mjs?v=20261218r').then(({staffHome})=>{
    if(version===homeVersion&&auth.currentUser?.uid===user.uid)stopHomepage=staffHome(firebase.firestore(),user);
  }).catch(()=>console.warn('首頁貼文暫時無法載入。'));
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
}
window.BGCEnrollment?.watch(session);
