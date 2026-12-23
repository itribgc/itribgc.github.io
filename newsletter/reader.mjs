import {mountReader} from '../assets/js/newsletter-reader.mjs?v=ed1';
import {issue,download} from './store.mjs?v=ed1';
import {issueError} from './catalog.mjs?v=ed1';

function attach(root){
  if(root.dataset.attached)return;
  root.dataset.attached='1';
  const status=root.previousElementSibling,open=root.querySelector('[data-edition-pdf]');
  const title=document.querySelector('#_main .page-title');
  const note=document.querySelector('#_main .page>header>.note-sm');
  const id=root.dataset.edition||new URL(location.href).searchParams.get('id');
  let version=0,stopReader,blobURL;
  function reset(){
    ++version;stopReader?.();stopReader=null;
    root.hidden=true;status.hidden=false;
    if(note)note.hidden=true;
    if(title)title.textContent='電子報報';
    if(blobURL)URL.revokeObjectURL(blobURL);
    blobURL=null;open.removeAttribute('href');
  }
  function message(text,retry=false){
    const back=document.createElement('a');back.href='/newsletter/';back.className='no-push-state';back.textContent='返回電子報報';
    status.replaceChildren(text,'　',back);
    if(retry){
      const reload=document.createElement('button');reload.type='button';reload.textContent='重試';
      reload.onclick=()=>location.reload();status.append('　',reload);
    }
  }
  async function load(user){
    reset();
    if(!user){status.textContent='請先登入社員帳號。';return;}
    const current=version,active=()=>current===version&&root.isConnected&&window.BGCEnrollment.ready(user.uid);
    status.textContent='正在讀取本期電子報…';
    try{
      const db=firebase.firestore(),item=await issue(db,id);
      if(!active())return;
      if(!item){message('找不到這期電子報，可能已移除。');return;}
      if(title)title.textContent=item.title;
      if(note){note.textContent=item.summary;note.hidden=!item.summary;}
      document.title=item.title+' | 守夜人-桌遊社';
      root.setAttribute('aria-label',item.title);
      const source=item.pdf||await download(db,item,active,n=>status.textContent='正在讀取本期電子報　'+n+'%');
      if(!active())return;
      open.href=item.pdf||(blobURL=URL.createObjectURL(source));
      open.textContent=item.pdf?'PDF 原檔 ↗':'開啟 PDF ↗';
      status.hidden=true;root.hidden=false;
      stopReader=mountReader(root,source);
    }catch(error){if(active())message(issueError(error),true);}
  }
  const unwatch=window.BGCEnrollment?.watch(load);
  const revisit=e=>{if(e.persisted&&root.isConnected)load(firebase.auth().currentUser);};
  const detach=()=>{
    if(root.isConnected)return;
    unwatch?.();reset();
    window.removeEventListener('pageshow',revisit);
    document.removeEventListener('hy-push-state-load',detach);
  };
  document.addEventListener('hy-push-state-load',detach);
  window.addEventListener('pageshow',revisit);
}
const boot=()=>document.querySelectorAll('.club-reader[data-edition]').forEach(attach);
boot();
document.addEventListener('hy-push-state-load',boot);
