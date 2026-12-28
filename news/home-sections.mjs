import {el,link} from './views.mjs?v=20261218r';
import {safeCover} from '../site-notices/articles.mjs?v=20261218r';
import {defaultTitle,monthLabel} from '../newsletter/catalog.mjs?v=ed2';
import {jacket} from '../newsletter/ui.mjs?v=ed1';
import {mountCarousel} from './home-carousel.mjs?v=officer4';
import {recentIssues,editionCopy,homeReader,topThree} from './home-data.mjs?v=games1';

function piece(id){
  const ns='http://www.w3.org/2000/svg';
  const svg=document.createElementNS(ns,'svg'),use=document.createElementNS(ns,'use');
  svg.setAttribute('aria-hidden','true');
  svg.setAttribute('focusable','false');
  use.setAttribute('href','/news/home-pieces.svg?v=officer4#'+id);
  svg.append(use);
  return svg;
}

function preview(item,style){
  const a=link('',item.href,'home-pick no-mark '+style);
  a.title=item.title;
  const frame=el('span','home-art');
  const source=safeCover(item.cover);
  if(source){
    const image=new Image();
    image.alt='';image.decoding='async';image.loading='lazy';image.referrerPolicy='no-referrer';
    image.onerror=()=>frame.replaceChildren(piece('cards'));
    frame.append(image);
    image.src=source;
  }else frame.append(piece('cards'));
  const text=el('span','home-copy');
  if(item.label&&style!=='home-lead')text.append(el('span','home-label',item.label));
  text.append(el('strong','home-title',item.title));
  if(style==='home-game'){
    if(item.summary)text.append(el('span','home-summary',item.summary));
    text.append(el('span','home-detail','查看玩法 →'));
  }
  a.append(frame,text);
  if(style==='home-lead')a.append(el('span','home-flag','最新貼文'));
  if(style==='home-game')frame.append(piece('pawn'));
  return a;
}

function edition(item,index){
  const a=link('',item.path,'home-pick no-mark home-issue');
  a.setAttribute('aria-label','翻閱 '+item.title);
  const custom=item.title!==defaultTitle(item.period);
  const month=monthLabel(item.period);
  const art=el('span','home-jacket');
  art.append(jacket({...item,cover:safeCover(item.cover)},index!==0));
  const text=el('span','home-copy');
  text.append(el('strong','home-title',custom?item.title:month),
    el('span','home-pages',(custom?month+'　·　':'')+'共 '+item.pages+' 頁'));
  const {summary,game,play}=editionCopy(item);
  if(summary)text.append(el('span','home-summary',summary));
  if(game&&play){
    const note=el('span','home-issue-note');
    const title=el('strong','home-issue-game');
    title.append(piece('pawn'),el('span','','桌遊簡介'),el('span','','《'+game+'》'));
    note.append(title,el('span','home-issue-play',play));
    text.append(note);
    a.setAttribute('aria-label','翻閱 '+item.title+'，桌遊簡介《'+game+'》。'+play);
  }
  text.append(el('span','home-read','翻閱本期 →'));
  a.append(el('span','home-flag',index?'往期回顧':'最新一期'),art,text);
  return a;
}

// All three shelves are manual and independent. Paging does not fetch again.
function shelf(items,label,build,signal){
  const box=el('div','home-shelf'),track=el('ol','home-track');
  track.dataset.swipeTrack='';
  track.setAttribute('aria-label',label);
  const pins=el('div','home-dice');
  pins.setAttribute('role','group');
  pins.setAttribute('aria-label','切換'+label);
  items.forEach((item,i)=>{
    const slide=el('li',i?'':'active');
    slide.append(build(item,i));track.append(slide);
    if(items.length<2)return;
    const button=el('button','home-die');
    button.type='button';
    button.dataset.swipePage=String(i+1);
    button.title=item.title;
    button.setAttribute('aria-label',label+' '+(i+1)+' / '+items.length+'，'+item.title);
    button.append(piece('die'+(i+1)));
    pins.append(button);
  });
  box.append(track);
  if(items.length>1){
    box.append(pins);
    const stop=mountCarousel(box,{paused:true,ordered:true});
    signal.addEventListener('abort',stop,{once:true});
  }
  return box;
}

function featured([lead,...others],signal,game=false){
  const section=el('div','home-featured '+(game?'home-games':'home-forum'));
  section.append(preview(lead,game?'home-game':'home-lead'));
  if(others.length)section.append(shelf(others,game?'更多推薦桌遊':'更多論壇文章',
    item=>preview(item,'home-brief'),signal));
  return section;
}

function scoreboard(rows){
  const list=el('ol','home-scores');
  for(const {rank,name,points} of rows){
    const row=el('li');
    row.dataset.place=rank;
    const place=el('span','home-place');
    place.setAttribute('role','img');
    place.setAttribute('aria-label','第 '+rank+' 名');
    place.append(piece('crown'),el('span','',String(rank)));
    const score=el('strong','home-score',points.toLocaleString('zh-TW'));
    score.append(el('span','',' 點'));
    row.append(place,el('span','home-player',name),score);
    list.append(row);
  }
  return list;
}

export function mountSections(hub,db,user,staff){
  if(!hub||!staff)return;
  const controller=new AbortController();
  const {signal}=controller;
  const active=()=>!signal.aborted&&hub.isConnected&&
    firebase.auth().currentUser?.uid===user.uid&&window.BGCEnrollment?.ready(user.uid)&&
    window.BGCEnrollment.staff(user.uid)===staff;
  if(!active())return;
  hub.hidden=false;
  hub.classList.toggle('home-with-points',staff);
  hub.querySelector('[data-channel="points"]').hidden=!staff;
  let reader;
  const read=()=>reader??=homeReader(firebase.app().options.projectId,user,signal);
  const channels={
    issue:()=>recentIssues(db,active),
    forum:()=>read().forum(),
    game:async()=>{
      const {recommendations}=await import('./home-game.mjs?v=games1');
      if(active())return recommendations(db,user,staff,active);
    },
    points:()=>staff&&topThree(db,read(),active)
  };
  const render={
    issue:rows=>shelf(rows,'電子報',edition,signal),
    forum:rows=>featured(rows,signal),
    game:rows=>featured(rows,signal,true),
    points:scoreboard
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
      box.replaceChildren(result.length?render[key](result):el('p','home-quiet',empty[key]));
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
