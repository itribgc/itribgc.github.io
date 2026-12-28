import {el,link} from './views.mjs?v=20261218r';
import {safeCover} from '../site-notices/articles.mjs?v=20261218r';
import {latestIssue,homeReader,topThree} from './home-data.mjs?v=hub1';

function preview(item){
  const a=link('',item.href,'home-pick no-mark');
  const source=safeCover(item.cover);
  a.title=item.title;
  if(source){
    const frame=el('span','home-art');
    const image=new Image();
    image.alt='';image.decoding='async';image.loading='lazy';image.referrerPolicy='no-referrer';
    image.onerror=()=>frame.remove();
    frame.append(image);
    a.append(frame);
    image.src=source;
  }
  const text=el('span','home-copy');
  if(item.label)text.append(el('span','home-label',item.label));
  text.append(el('strong','home-title',item.title));
  if(item.summary)text.append(el('span','home-summary',item.summary));
  a.append(text);
  return a;
}

function scoreboard(rows){
  const list=el('ol','home-scores');
  for(const {rank,name,points} of rows){
    const row=el('li');
    const place=el('span','home-place',String(rank));
    place.setAttribute('role','img');
    place.setAttribute('aria-label','第 '+rank+' 名');
    place.dataset.place=rank;
    const score=el('strong','home-score',points.toLocaleString('zh-TW'));
    score.append(el('span','',' 點'));
    row.append(place,el('span','home-player',name),score);
    list.append(row);
  }
  return list;
}

export function mountSections(hub,db,user,staff){
  if(!hub)return;
  const controller=new AbortController();
  const active=()=>!controller.signal.aborted&&hub.isConnected&&
    firebase.auth().currentUser?.uid===user.uid&&window.BGCEnrollment?.ready(user.uid)&&
    window.BGCEnrollment.staff(user.uid)===staff;
  if(!active())return;
  hub.hidden=false;
  hub.classList.toggle('home-with-points',staff);
  hub.querySelector('[data-channel="points"]').hidden=!staff;
  let reader;
  const read=()=>reader??=homeReader(firebase.app().options.projectId,user,controller.signal);
  const channels={
    issue:async()=>{
      const issue=await latestIssue(db,active);
      return issue&&{...issue,href:issue.path,label:issue.pages?'共 '+issue.pages+' 頁':''};
    },
    forum:()=>read().forum(),
    game:async()=>{
      const {recommendation}=await import('./home-game.mjs?v=hub1');
      if(active())return recommendation(db,user,staff,active);
    },
    points:()=>staff&&topThree(db,read(),active)
  };
  const empty={
    issue:'目前沒有上架的電子報。',forum:'目前沒有公開文章。',
    game:'目前沒有可推薦的桌遊。',points:'目前沒有點數紀錄。'
  };
  async function load(section){
    if(!active()||section.hidden)return;
    const key=section.dataset.channel;
    const box=section.querySelector('.home-preview');
    box.setAttribute('aria-busy','true');
    try{
      const result=await channels[key]();
      if(!active())return;
      const node=key==='points'?result?.length&&scoreboard(result):result&&preview(result);
      box.replaceChildren(node||el('p','home-quiet',empty[key]));
    }catch{
      if(!active())return;
      const message=el('p','home-quiet','暫時無法載入。');
      const retry=el('button','home-retry','再試一次');
      retry.type='button';
      retry.onclick=()=>{retry.disabled=true;load(section);};
      message.append(retry);
      box.replaceChildren(message);
    }finally{
      if(active())box.removeAttribute('aria-busy');
    }
  }
  // No subscription on the home page. Read once per visible section and
  // forget both the preview and any personal data when the session changes.
  const observer='IntersectionObserver' in window?new IntersectionObserver(entries=>{
    for(const entry of entries)if(entry.isIntersecting){
      observer.unobserve(entry.target);
      load(entry.target);
    }
  },{rootMargin:'400px 0px'}):null;
  for(const section of hub.querySelectorAll('[data-channel]:not([hidden])')){
    section.querySelector('.home-preview').replaceChildren(el('p','home-quiet','載入中…'));
    if(observer)observer.observe(section);
    else load(section);
  }
  return ()=>{
    controller.abort();
    observer?.disconnect();
    hub.hidden=true;
    hub.querySelector('[data-channel="points"]').hidden=true;
    for(const box of hub.querySelectorAll('.home-preview')){
      box.removeAttribute('aria-busy');
      box.replaceChildren();
    }
  };
}
