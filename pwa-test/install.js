import {seatTesters} from '../meetings/config.mjs';
import {eligible} from './config.js';
import {installGuide,installPath} from './install-guide.mjs?v=20261218i';

const pilot = ['/pwa-test/','/pwa-test/index.html'].includes(location.pathname);
const display = matchMedia('(display-mode: standalone)');
const standalone = () => display.matches || navigator.standalone === true;
const guide=installGuide(navigator);
const mount=document.getElementById('pwa-entry');
let generation=0,uid=null,installed=false,expanded=false;
let stopGameLink=()=>{};
function part(tag,text=''){
  const node=document.createElement(tag);
  node.textContent=text;
  return node;
}
function button(label,work){
  const b=part('button',label);
  b.type='button';b.className='bgc-install-button';b.onclick=work;
  return b;
}
function copyLink(parent){
  const url=new URL(installPath,location.origin).href;
  const status=part('div');status.setAttribute('role','status');
  const address=part('input');address.type='text';address.readOnly=true;address.hidden=true;
  address.value=url;address.setAttribute('aria-label','安裝網址');
  address.onclick=()=>address.select();
  const copy=button('複製安裝網址',async()=>{
    try{
      await navigator.clipboard.writeText(url);
      status.textContent='已複製，請貼到 '+(guide.kind==='embedded'?guide.browser:'Safari')+' 的網址列。';
    }catch{
      address.hidden=false;address.focus();address.select();
      status.textContent='請長按選取的網址，再點「複製」。';
    }
  });
  parent.append(copy,address,status);
}
function remember(){
  if(uid)try{localStorage.setItem('bgc-pwa-later-'+uid,'1');}catch{}
  expanded=false;
  if(pilot&&location.hash==='#install')history.replaceState(history.state,'',location.pathname+location.search);
  render();
  mount.querySelector('button')?.focus({preventScroll:true});
}
function openGuide(){
  if(!pilot&&guide.kind!=='embedded'&&guide.kind!=='legacy'){
    location.assign(installPath);return;
  }
  expanded=true;render();
  mount.querySelector('h2')?.focus({preventScroll:true});
  mount.scrollIntoView({block:'nearest'});
}
function render(){
  mount.replaceChildren();
  if(!uid||!guide||installed||standalone())return;
  if(!expanded){mount.append(button('安裝 App',openGuide));return;}
  const box=part('section'),head=part('div'),icon=new Image();
  box.id='pwa-invite';box.setAttribute('aria-labelledby','pwa-heading');
  icon.src='/pwa-test/icon-192.png';icon.width=44;icon.height=44;icon.alt='';
  const external=guide.kind==='embedded'||guide.kind==='legacy';
  const heading=part('h2',guide.kind==='embedded'?'請用手機瀏覽器開啟':external?'請用 Safari 開啟':pilot?'加入主畫面':'把守夜人加到主畫面');
  heading.id='pwa-heading';heading.tabIndex=-1;
  head.className='pwa-heading-row';head.append(icon,heading);box.append(head);
  const controls=part('div');controls.className='pwa-install-actions';
  if(!pilot&&!external){
    box.append(part('p','從手機主畫面直接開啟例會、論壇和聊天室。'));
    controls.append(button('安裝 App',openGuide));
  }else{
    const steps=part('ol');
    for(const text of guide.steps)steps.append(part('li',text));
    if(guide.kind==='android'&&window.bgcInstallPrompt){
      const install=button('安裝 App',async()=>{
        const prompt=window.bgcInstallPrompt;
        if(!uid||standalone()||!prompt)return;
        window.bgcInstallPrompt=null;
        try{await prompt.prompt();await prompt.userChoice;}catch{/* Keep the manual steps visible. */}
        install.remove();
      });
      controls.append(install);
    }
    box.append(steps);
    if(external)copyLink(box);
    else{
      box.append(part('p','完成後，請回到手機主畫面點「守夜人」圖示。'));
      if(guide.tip){
        const help=part('details');
        help.append(part('summary','找不到「加入主畫面」？'),part('p',guide.tip));
        copyLink(help);box.append(help);
      }
    }
  }
  const later=button(pilot||external?'收起說明':'稍後再說',remember);
  later.id='pwa-later';controls.append(later);box.append(controls);mount.append(box);
}
function start(){
  const enrollment=window.BGCEnrollment;
  if(!mount||!window.firebase?.apps.length||!window.BGCMemberLabPolicy||!enrollment)return;
  const auth=firebase.auth(),games=document.getElementById('game-launch');
  if(pilot&&games&&games.parentElement===mount.parentElement)games.before(mount);
  const admin=window.BGCMemberLabPolicy.ADMIN_UID;
  const requested=()=>pilot&&location.hash==='#install';
  enrollment.watch(async user=>{
    const check=++generation;
    stopGameLink();stopGameLink=()=>{};
    if(games)games.hidden=true;
    uid=null;render();
    if(!user||user.isAnonymous)return;
    const current=()=>check===generation&&auth.currentUser?.uid===user.uid;
    // Reuse the server-verified role. The same pilot already has access on
    // /pwa-test/. Do not expose the install banner to ordinary members.
    const staffPilot=enrollment.staff(user.uid)||Object.hasOwn(seatTesters,user.uid);
    try{
      const token=await user.getIdTokenResult();
      if(!current())return;
      const allow=eligible(user,token,window.BGCMemberLabPolicy)||
        (staffPilot&&user.uid!==admin);
      if(!allow){
        if(requested()&&guide&&!standalone())mount.append(part('p','這個帳號目前未開放 App 安裝測試。'));
        return;
      }
      uid=user.uid;
      let deferred=false;
      try{deferred=!!localStorage.getItem('bgc-pwa-later-'+uid);}catch{}
      expanded=requested()||(!deferred&&!new URLSearchParams(location.search).has('alerts'));
      render();
      if(!pilot)return;
      if(navigator.serviceWorker)navigator.serviceWorker.register('/pwa-test/sw.js',{scope:'/pwa-test/',updateViaCache:'none'}).catch(()=>{});
      if(staffPilot&&games){
        import('./games/access.mjs').then(({watchGameAccess})=>{
          if(!current())return;
          stopGameLink=watchGameAccess(auth,firebase.firestore(),admin,state=>{
            if(current())games.hidden=state!=='ready';
          });
        }).catch(()=>{if(current())games.hidden=true;});
      }
    }catch{
      if(current()&&requested())mount.textContent='無法確認登入狀態，請連線後重新整理。';
    }
  });
  window.addEventListener('hashchange',()=>{
    if(uid&&requested()&&guide&&!standalone())openGuide();
  });
  display.addEventListener?.('change',render);
  window.addEventListener('appinstalled',()=>{installed=true;render();});
  window.addEventListener('beforeinstallprompt',()=>{if(pilot&&guide?.kind==='android')render();});
}
if(location.pathname.startsWith('/pwa-test/')){
  navigator.serviceWorker?.addEventListener('message',event=>{
    if(event.data==='bgc-standalone-window')event.ports[0]?.postMessage(standalone());
  });
}
start();
