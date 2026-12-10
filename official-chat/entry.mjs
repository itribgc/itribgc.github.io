import {watchStaff} from '../officer-center/role.mjs';

function mountServiceLinks() {
  const bar = document.querySelector('#_navbar .nav-btn-bar');
  const template = document.getElementById('service-links-template');
  if (bar && template && !bar.querySelector('staff-service-links')) {
    bar.append(template.content.cloneNode(true));
  }
}

mountServiceLinks();
document.addEventListener('hy-push-state-load', mountServiceLinks);

const auth = firebase.auth();
let stopRole = () => {};
auth.onAuthStateChanged(user => {
  stopRole();
  delete document.documentElement.dataset.serviceRole;
  if (!user || user.isAnonymous) return;
  document.documentElement.dataset.serviceRole = 'member';
  stopRole = watchStaff(firebase.firestore(), user, allowed => {
    if (auth.currentUser?.uid === user.uid) {
      document.documentElement.dataset.serviceRole = allowed ? 'staff' : 'member';
    }
  });
});
