import {seatTesters,MEETINGS_PUBLIC_ENABLED} from '../../meetings/config.mjs';
import {cabinRole} from '../../cabin/access.mjs';
import {isGamePilot} from '../../pwa-test/games/access.mjs';

export function directoryGroups({staff,admin,tester,cabin,games}) {
  const sidebar=[], management=[];
  const weekly=staff||tester ? [
    ['例會報名','/registrations/'],['例會選位','/meetings/'],['例會簽到','/attendance/check-in/']
  ] : [];
  if(cabin) sidebar.push(['個人小屋','/cabin/']);
  if(staff) sidebar.push(['點數查詢','/rankings/']);
  if(games) sidebar.push(['線上桌遊','/pwa-test/games/']);
  if(staff) {
    management.push(['例會作業',[
      ['例會報名管理','/registrations/admin/'],['例會管理','/meetings/admin/'],
      ['出席管理系統','/attendance/']
    ]]);
    management.push(['社員行政',[['社員訪問管理','/admin/membership/'],['點數管理系統','/points/'],['通訊管理系統','/officer-center/']]]);
    if(cabin==='staff')management.push(['小屋與商店',[['造型管理','/cabin/admin/'],['造型商店','/cabin/#shop']]]);
  }
  if(admin) management.push(['網站管理',[
    ['審核文章','/guides/admin/'],['幹部權限管理','/admin/officers/']
  ]]);
  if(management.length) sidebar.push(['後端管理','/club-admin/']);
  return {weekly,sidebar,'club-admin':management};
}

let version=0, groups=directoryGroups({}), status='正在確認登入身分…';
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
function render(){
  renderWeekly();
  const nav=document.querySelector('.sidebar-nav, .sidebar-sticky nav, .sidebar nav');
  if(nav){
    const list=nav.querySelector('ul') || nav;
    list.classList.add('club-menu');
    for(const old of list.querySelectorAll('.club-sidebar-entry')) old.remove();
    // Provide the same layout to members without granting pilot access.
    const entries=new Map(groups.sidebar);
    if(document.documentElement.dataset.serviceRole){
      for(const label of ['個人小屋','點數查詢','線上桌遊','後端管理']){
        const path=entries.get(label);
        if(!path && label==='後端管理') continue;
        const item=document.createElement('li');
        item.className='club-sidebar-entry';
        const a=path?link(label,path):document.createElement('span');
        a.className='sidebar-nav-item';
        if(!path){
          a.textContent=label;
          a.setAttribute('aria-disabled','true');
          a.title='測試中，尚未對此帳號開放';
          a.setAttribute('aria-label',label+'，測試中');
        } else if(location.pathname===a.pathname)a.setAttribute('aria-current','page');
        item.append(a);list.append(item);
      }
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
  const cabin=cabinRole(user,staff)||(signedIn?'basic':null);
  const games=isGamePilot(user,staff);
  groups=directoryGroups({staff:signedIn&&staff,tester,cabin,games});
  status=signedIn?'此帳號目前沒有可用的項目。':'請先登入社員帳號。';
  render();
  const policy=window.BGCMemberLabPolicy;
  if(!signedIn||!staff||user.uid!==policy?.ADMIN_UID)return;
  try {
    const token=await user.getIdTokenResult();
    if(current!==version||firebase.auth().currentUser?.uid!==user.uid)return;
    groups=directoryGroups({staff,tester,cabin,games,admin:policy.isAllowed(user,token)});render();
  }catch{ /* Keep the confirmed staff entries. */ }
}
document.addEventListener('hy-push-state-load',render);
