import {time} from './reports.mjs?v=plan1';

export function node(tag,value='',className=''){
  const el=document.createElement(tag);
  el.textContent=value;
  if(className)el.className=className;
  return el;
}

export function link(title,href){
  const a=node('a',title);
  a.href=href;
  return a;
}

export function block(parent,title,cls=''){
  const section=node('section','','round-block '+cls);
  section.append(node('h2',title));
  parent.append(section);
  return section;
}

export function optionList(label,values){
  const control=node('select');
  control.setAttribute('aria-label',label);
  control.append(...values.map(x=>new Option(x,x)));
  return control;
}

export function searchBox(label){
  const field=node('input');
  field.type='search';
  field.placeholder=label;
  field.setAttribute('aria-label',label);
  return field;
}

export const paths={
  publish:'/registrations/admin/publish/',admin:'/registrations/admin/',overview:'/attendance/',
  member:'/registrations/',checkin:'/attendance/check-in/'
};
export const roundUrl=(view,id)=>paths[view]+(id?'?id='+encodeURIComponent(id):'');

export function managementTabs(body,view){
  const tabs=node('nav','','round-tabs');
  tabs.setAttribute('aria-label','例會報名管理');
  for(const [key,label] of [['publish','發布報名單'],['admin','查看報名結果']]){
    const item=link(label,paths[key]);
    if(view===key)item.setAttribute('aria-current','page');
    tabs.append(item);
  }
  body.prepend(tabs);
}

export function statusLabel(r){
  if(r.state==='open')return Date.now()>=r.deadline.toMillis()?'報名已截止':'開放報名';
  return {cancelled:'已取消，僅保留簽到紀錄',scheduled:'等待發布',closed:'報名已關閉',settling:'結算中',archived:'已封存'}[r.state]||'尚未開放';
}

export function meetingInfo(parent,r,personal){
  const section=block(parent,r.title,'round-facts');
  const list=node('dl');
  const row=(key,value,cls)=>list.append(node('dt',key),node('dd',value,cls));
  row('報名狀態',statusLabel(r),'round-state');
  row('開放報名',time(r.opens));
  row('報名截止',time(r.deadline),'round-deadline');
  row('例會開始',r.starts?time(r.starts):'待設定');
  if(personal){
    row('我的報名',personal.p?'已報名':'尚未報名');
    if(personal.p)row('報名時間',time(personal.p.created));
    if(personal.a)row('簽到時間',time(personal.a.at));
  }
  const awarded=personal?.a?.awarded;
  row('簽到點數',r.state==='cancelled'?'已取消，不結算':awarded!=null?'已發 '+awarded+' 點':r.reward+' 點'+(r.state==='archived'?'':r.state==='settling'?'（結算中）':'（例會結束後入帳）'));
  section.append(list);
  return section;
}

// Leave the survey and any unsaved answers mounted when staff edit a form.
export function updateMeetingInfo(section,r){
  if(!section)return;
  section.querySelector('h2').textContent=r.title;
  section.querySelector('.round-state').textContent=statusLabel(r);
  section.querySelector('.round-deadline').textContent=time(r.deadline);
}
