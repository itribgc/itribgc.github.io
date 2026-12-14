import {cabinRole} from './access.mjs';
let viewer, role, closeRoom, watchers, generation=0;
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
    message.textContent='個人小屋目前僅開放指定測試帳號、現任幹部與管理員。';
    return;
  }
  message.textContent='正在讀取小屋…';
  import('./app.mjs?v=2').then(module=>{
    if(version===generation&&root.isConnected)closeRoom=module.mount(root,viewer,role);
  }).catch(()=>{if(version===generation)message.textContent='小屋載入失敗，請重新整理。';});
}
export function setCabinAccess(user,staff=false){
  role=cabinRole(user,staff);
  viewer=role?user:null;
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
    if(!user||!this.dataset.uid||this.dataset.uid.includes('/'))return;
    try{
      const mod=await import('./authors.mjs');
      if(user!==viewer||!this.isConnected)return;
      watchers??=mod.authors(firebase.firestore());
      watchers.add(this);
    }catch{ /* Always keep the original author name visible. */ }
  }
}
if(!customElements.get('night-author'))customElements.define('night-author',Author);
document.addEventListener('hy-push-state-load',updateRoom);
