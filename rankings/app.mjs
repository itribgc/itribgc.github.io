import {watchStaff} from '../officer-center/role.mjs';
import {rankMembers} from './model.mjs';
import {rankingView} from './display.mjs?v=glow1';

const panel=document.querySelector('#ranking'),status=document.querySelector('#ranking-status');
const view=rankingView(panel),refresh=panel.querySelector('[data-refresh]');
const db=firebase.firestore();
let stopRole=()=>{}, version=0;
function clear(message) {
  ++version;
  panel.hidden=true;refresh.onclick=null;view.clear();status.textContent=message;
}
firebase.auth().onAuthStateChanged(user=>{
  stopRole();
  clear(user&&!user.isAnonymous?'正在確認查看權限…':'請先登入社員帳號。');
  if(!user||user.isAnonymous)return;
  stopRole=watchStaff(db,user,allowed=>{
    clear(allowed?'正在讀取社員排名…':'點數排行榜目前僅開放幹部與管理員測試。');
    if(!allowed)return;
    const current=version;
    async function load() {
      refresh.disabled=true;
      try {
        const [members,points]=await Promise.all(['users','pilotMemberPoints'].map(collection=>db.collection(collection).get({source:'server'})));
        if(version!==current)return;
        const accounts=new Map(points.docs.map(doc=>[doc.id,doc.data()]));
        view.show(rankMembers(members.docs.map(doc=>doc.id),accounts),user.uid);
        panel.hidden=false;status.textContent='';
      } catch {
        if(version!==current)return;
        panel.hidden=true;view.clear();
        status.textContent='無法讀取排行榜，請確認網路與帳號權限後重新整理頁面。';
      } finally {if(version===current)refresh.disabled=false;}
    }
    refresh.onclick=load;load();
  });
});
