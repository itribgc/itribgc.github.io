import {seatTesters,MEETINGS_PUBLIC_ENABLED} from '../../meetings/config.mjs';
import {cabinRole} from '../../cabin/access.mjs?v=pilot2';

export function directoryGroups({staff,admin,tester,cabin,member=false}) {
  const sidebar=[], management=[];
  const weekly=staff||tester ? [
    ['例會報名','/registrations/'],['例會選位','/meetings/']
  ] : [];
  if(member||staff) sidebar.push(['守夜人典籍','/meetings/library/']);
  if(staff&&cabin) sidebar.push(['個人小屋','/cabin/']);
  if(staff) sidebar.push(['點數查詢','/rankings/']);
  if(staff) {
    if(admin) sidebar.push(['線上桌遊','/pwa-test/games/']);
    management.push(['例會作業',[
      ['例會報名管理','/registrations/admin/'],['例會管理','/meetings/admin/'],
      ...(admin?[['例會測試室','/admin/meeting-lab/']]:[])
    ]]);
    management.push(['社員行政',[['特殊活動管理','/activities/admin/'],['社員訪問管理','/admin/membership/'],['點數管理系統','/points/'],['通訊管理系統','/officer-center/']]]);
    if(cabin==='staff')management.push(['小屋與商店',[['造型管理','/cabin/admin/'],['造型商店','/cabin/#shop']]]);
  }
  if(staff) {
    const links=[['首頁貼文管理','/news/admin/'],['首頁輪播','/news/admin/#carousel'],['電子報管理','/newsletter/admin/']];
    links.push(['審核文章','/guides/admin/']);
    if(admin)links.push(['幹部權限管理','/admin/officers/']);
    management.push(['網站管理',links]);
  }
  if(management.length) sidebar.push(['後端管理','/club-admin/']);
  return {weekly,sidebar,'club-admin':management};
}

let version=0, staffMenu=false, groups=directoryGroups({}), status='正在確認登入身分…';
function link(label,href) {
  const a=document.createElement('a');a.textContent=label;a.href=href;
  return a;
}
function renderWeekly(){
  const bar=document.querySelector('#_navbar .nav-btn-bar');
  if(!bar)return;
  let weekly=bar.querySelector('.club-weekly');
  if(!groups.weekly.length){weekly?.remove();return;}
  if(weekly)return;
  weekly=document.createElement('nav');weekly.className='club-weekly';
  weekly.setAttribute('aria-label','例會活動');
  for(const [label,path] of groups.weekly){
    const a=link(label,path), icon=document.createElement('i');
    icon.setAttribute('aria-hidden','true');a.prepend(icon);weekly.append(a);
  }
  // Hydejack inserts the theme switch before this spacer, sometimes after sign-in.
  const spacer=bar.querySelector('.nav-span');
  if(spacer)spacer.after(weekly);
  else bar.insertBefore(weekly,bar.querySelector('staff-service-links'));
}
// Keep the return link in sync with the actual entries available to this
// account, including subpages that share a management section.
function renderReturn(){
  document.querySelector('[data-club-return]')?.remove();
  if(!staffMenu)return;
  const path=location.pathname.replace(/index\.html$/,'').replace(/\/?$/,'/');
  const parent={
    '/registrations/admin/publish/':'/registrations/admin/',
    '/meetings/history/':'/meetings/admin/',
    '/pwa-test/officer-center/':'/officer-center/'
  }[path]||path;
  const visible=groups['club-admin'].some(([,links])=>links.some(([,url])=>{
    const [target,hash]=url.split('#');
    return target===parent&&(!hash||location.hash==='#'+hash);
  }));
  if(!visible)return;
  const heading=document.querySelector('main h1.page-title,main h1,#_main h1');
  const back=link('← 返回後端管理','/club-admin/');
  back.dataset.clubReturn='';
  if(heading)heading.before(back);
  else document.querySelector('main,#_main')?.prepend(back);
}
function render(){
  renderWeekly();
  renderReturn();
  const nav=document.querySelector('.sidebar-nav, .sidebar-sticky nav, .sidebar nav');
  if(nav){
    const list=nav.querySelector('ul') || nav;
    list.classList.toggle('club-menu',staffMenu);
    for(const old of list.querySelectorAll('.club-sidebar-entry')) old.remove();
    // The static menu stays in the original order until officer access is confirmed.
    const articles=list.querySelector('a[href$="/example/"]')?.closest('li');
    const newsletter=list.querySelector('a[href$="/newsletter/"]')?.closest('li');
    const forum=list.querySelector('a[href$="/guides/"]')?.closest('li');
    if(articles&&newsletter&&forum){
      if(staffMenu)articles.after(newsletter);
      else forum.before(newsletter);
    }
    for(const [label,path] of groups.sidebar){
      const item=document.createElement('li');
      item.className='club-sidebar-entry';
      const a=link(label,path);
      a.className='sidebar-nav-item';
      if(location.pathname===a.pathname)a.setAttribute('aria-current','page');
      item.append(a);list.append(item);
    }
  }
  const page=document.querySelector('[data-directory]');
  if(!page)return;
  page.replaceChildren();
  const sections=groups[page.dataset.directory]||[];
  if(!sections.length){
    const p=document.createElement('p');p.setAttribute('role','status');p.textContent=status;page.append(p);
  }
  for(const [name,links] of sections){
    const section=document.createElement('section'),heading=document.createElement('h2'),list=document.createElement('ul');
    heading.textContent=name;section.append(heading,list);
    for(const [label,path] of links){
      const item=document.createElement('li');item.append(link(label,path));list.append(item);
    }
    page.append(section);
  }
}
export async function updateClubNavigation(user,staff){
  const current=++version, signedIn=user&&!user.isAnonymous;
  const tester=Boolean(signedIn&&(MEETINGS_PUBLIC_ENABLED||Object.hasOwn(seatTesters,user.uid)));
  const cabin=cabinRole(user,staff);
  staffMenu=Boolean(signedIn&&staff);
  groups=directoryGroups({staff:staffMenu,tester,cabin,member:!!signedIn});
  status=signedIn?'此帳號目前沒有可用的項目。':'請先登入社員帳號。';
  render();
  const policy=window.BGCMemberLabPolicy;
  if(!signedIn||!staff||user.uid!==policy?.ADMIN_UID)return;
  try {
    const token=await user.getIdTokenResult();
    if(current!==version||firebase.auth().currentUser?.uid!==user.uid)return;
    groups=directoryGroups({staff,tester,cabin,admin:policy.isAllowed(user,token)});render();
  }catch{ /* Keep the confirmed staff entries. */ }
}
document.addEventListener('hy-push-state-load',render);
// Hydejack owns the actual switch and remembers the selected mode. Only
// decorate its explicit toggle event, never the initial preference restore.
document.addEventListener('hydejack-dark-mode-toggle',event=>{
  const dark=event.detail;
  if(!staffMenu||typeof dark!=='boolean'||!window.matchMedia('(prefers-reduced-motion: no-preference)').matches)return;
  const toggle=document.querySelector('#_dark-mode');
  if(!toggle)return;
  toggle.querySelector('.club-sky')?.remove();
  const sky=document.createElement('span');
  sky.className='club-sky '+(dark?'night':'day');
  sky.setAttribute('aria-hidden','true');
  toggle.append(sky);
  setTimeout(()=>sky.remove(),940);
  const forest=document.querySelector('#_sidebar .sidebar-bg');
  if(forest?.animate){
    for(const motion of forest.getAnimations())if(motion.id==='club-light')motion.cancel();
    forest.animate([{filter:dark?'brightness(1.16) sepia(.22)':'brightness(.77) saturate(.76)'},
      {filter:'none'}],{id:'club-light',duration:820,easing:'ease-out'});
  }
});
if(typeof window!=='undefined')window.addEventListener?.('hashchange',renderReturn);
