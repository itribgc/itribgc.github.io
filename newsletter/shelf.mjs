import {monthLabel,defaultTitle} from './catalog.mjs?v=ed1';
import {issues} from './store.mjs?v=ed1';
import {node,link,button,jacket,screen} from './ui.mjs?v=ed1';

function coverLink(item,featured=false,newest=false){
  const a=link(item.path,featured?'ed-feature':'ed-back');
  a.setAttribute('aria-label','翻閱 '+item.title);
  const copy=node('span','ed-details');
  if(featured){
    const label=node('span','ed-flag',newest?'最新一期':'本年精選');
    copy.append(label);
  }
  const custom=item.title!==defaultTitle(item.period);
  const stamp=monthLabel(item.period);
  const head=node('strong','ed-name',custom?item.title:stamp);
  copy.append(head,node('span','ed-pages',(custom?stamp+'　·　':'')+'共 '+item.pages+' 頁'));
  if(item.summary)copy.append(node('span','ed-desc',item.summary));
  const action=node('span','ed-open',featured?'翻閱本期':'翻閱');
  action.append(node('span','',' →'));copy.append(action);
  const art=node('span','ed-art');
  art.append(jacket(item,!featured));
  a.append(art,copy);
  return a;
}

screen('shelf',async({root,staff,active,db})=>{
  root.append(node('p','ed-muted','正在整理電子報…'));
  const list=await issues(db);
  if(!active())return;
  const tools=node('div','ed-row'),periods=node('div','ed-years'),main=node('div','ed-stack');
  if(staff)main.classList.add('ed-lift-corners');
  periods.setAttribute('role','group');periods.setAttribute('aria-label','依年份選刊');
  tools.append(periods);
  if(staff)tools.append(link('/newsletter/admin/','ed-link','管理電子報 ↗'));
  const years=[...new Set(list.map(item=>item.period.slice(0,4)))];
  const status=node('span','ed-sr');
  status.setAttribute('role','status');
  const render=year=>{
    for(const b of periods.children)b.setAttribute('aria-pressed',String(b.dataset.year===year));
    const rows=year?list.filter(item=>item.period.startsWith(year)):list;
    main.replaceChildren();
    status.textContent=(year||'全部')+'，共 '+rows.length+' 期';
    if(!rows.length){main.append(node('p','ed-muted','目前還沒有上架的電子報。'));return;}
    main.append(coverLink(rows[0],true,rows[0]===list[0]));
    if(rows.length>1){
      const head=node('h2','ed-heading','往期回顧'),grid=node('div','ed-grid');
      head.append(node('small','',rows.length-1+' 期'));
      for(const item of rows.slice(1))grid.append(coverLink(item));
      main.append(head,grid);
    }
  };
  for(const year of ['',...years]){
    const tab=button(year?year+' 年':'全部期數',()=>render(year));
    tab.dataset.year=year;periods.append(tab);
  }
  root.replaceChildren(tools,status,main);render('');
});
