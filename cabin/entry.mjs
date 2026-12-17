import {cabinRole} from './access.mjs';
import {basicRoom,offerStarter,likeDirectory} from './community.mjs';
import {validId} from '../site-notices/articles.mjs';
let viewer, role, closeRoom, watchers, session, generation=0;
function room(){return document.querySelector('section.nw[data-cabin]');}
function updateRoom(){
  const root=room(), version=++generation;
  closeRoom?.();closeRoom=null;
  if(!root)return;
  const message=root.querySelector('[role="status"]');
  root.querySelector('[data-room]').replaceChildren();
  if(root.dataset.cabin==='admin'&&role!=='staff'){
    message.textContent='造型管理僅限有管理權限的幹部與管理員使用。';
    return;
  }
  if(!viewer){
    message.textContent='請先登入並完成社員資料設定。';
    return;
  }
  message.textContent='正在讀取小屋…';
  if(!role){closeRoom=basicRoom(root,viewer);return;}
  import('./app.mjs?v=3').then(module=>{
    if(version===generation&&root.isConnected)closeRoom=module.mount(root,viewer,role);
  }).catch(()=>{if(version===generation)message.textContent='小屋載入失敗，請重新整理。';});
}
export function setCabinAccess(user,staff=false){
  role=cabinRole(user,staff);
  viewer=user&&!user.isAnonymous?user:null;
  session?.abort();session=new AbortController();
  if(viewer){
    const db=firebase.firestore();
    likeDirectory(db,session.signal);
    offerStarter(db,viewer,!!role,session.signal);
  }
  watchers?.clear();
  watchers=null;
  document.querySelectorAll('night-author').forEach(node=>{
    node.replaceChildren();
    if(viewer)node.connect?.();
  });
  updateRoom();
}

class Author extends HTMLElement{
  connectedCallback(){this.connect();}
  disconnectedCallback(){watchers?.remove(this);this.replaceChildren();}
  async connect(){
    const user=viewer;
    if(!user||!validId(this.dataset.uid))return;
    try{
      const mod=await import('./authors.mjs?v=2');
      if(user!==viewer||!this.isConnected)return;
      watchers??=mod.authors(firebase.firestore(),!!role);
      watchers.add(this);
    }catch{ /* Always keep the original author name visible. */ }
  }
}
if(!customElements.get('night-author'))customElements.define('night-author',Author);
document.addEventListener('hy-push-state-load',updateRoom);
window.addEventListener('club-avatar-change',()=>{if(role&&room()?.dataset.cabin==='home')updateRoom();});
