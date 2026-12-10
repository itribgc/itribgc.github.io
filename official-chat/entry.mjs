import {watchStaff} from '../officer-center/role.mjs';

class HomeServiceLinks extends HTMLElement {
  connectedCallback() {
    const center = this.querySelector('a[href="/officer-center/"]');
    const chat = this.querySelector('a[href="/official-chat/"]');
    const auth = firebase.auth();
    center.hidden = chat.hidden = true;
    this.stopAuth = auth.onAuthStateChanged(user => {
      this.stopRole?.();
      center.hidden = true;
      chat.hidden = !user || user.isAnonymous;
      this.stopRole = watchStaff(firebase.firestore(), user, allowed => {
        center.hidden = !allowed || auth.currentUser?.uid !== user?.uid;
      });
    });
  }

  disconnectedCallback() {
    this.stopAuth?.();
    this.stopRole?.();
  }
}

customElements.define('home-service-links', HomeServiceLinks);
