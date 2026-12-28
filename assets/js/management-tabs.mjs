import {canMove} from './club-feedback.mjs?v=d1';

const navs='nav.round-tabs,nav.ops-tabs,nav.press-tabs';
const key='bgc.management-tab.v1';
const options=nav=>[...nav.children].filter(item=>item.matches('a,button'));
const current=nav=>options(nav).find(item=>item.getAttribute('aria-current')==='page');

// Link tabs keep normal navigation, history, and dirty-form checks. Only the route and
// tab position survive a page change. The destination still checks its own permissions.
export function managementTabs(main,signal){
  let running,fade,watch,timer,frame;
  function stop(){
    running?.cancel();fade?.cancel();
    watch?.disconnect();clearTimeout(timer);cancelAnimationFrame(frame);
  }
  function arrive(info){
    const nav=[...main.querySelectorAll(navs)].find(item=>item.getAttribute('aria-label')===info.label);
    if(!nav)return false;
    const to=current(nav),from=options(nav)[info.from];
    if(!to||!from||from===to||!to.offsetWidth)return false;
    stop();
    if(!canMove()||signal.aborted)return true;
    const a=from.getBoundingClientRect(),b=to.getBoundingClientRect();
    const rail=document.createElement('span');
    rail.className='night-tab-rail';rail.setAttribute('aria-hidden','true');
    to.append(rail);
    running=rail.animate([
      {transform:'translate('+(a.left-b.left)+'px,'+(a.bottom-b.bottom)+'px)',width:a.width+'px'},
      {transform:'translate(0,0)',width:b.width+'px'}
    ],{id:'staff-tab',duration:335,easing:'cubic-bezier(.2,.72,.22,1)'});
    const clear=()=>rail.remove();
    running.finished.then(clear,clear);
    const panel=nav.parentElement.querySelector(':scope > .press-panel,:scope > [data-section]:not([hidden]),:scope > [data-publish],:scope > .round-picker,:scope > #meeting-app,:scope > #meeting-rewards,:scope > #activity-surveys,:scope > #event-admin');
    if(panel)fade=panel.animate([{opacity:.42},{opacity:1}],{id:'staff-tab-content',duration:225,easing:'ease-out'});
    return true;
  }
  let last;
  try{
    last=JSON.parse(sessionStorage.getItem(key));
    sessionStorage.removeItem(key);
  }catch{}
  if(last&&last.path===location.pathname&&Date.now()-last.time<20000&&canMove()&&!arrive(last)){
    const rounds=main.querySelector('#club-rounds');
    if(rounds){
      watch=new MutationObserver(()=>arrive(last));
      watch.observe(rounds,{childList:true,attributes:true,attributeFilter:['hidden'],subtree:true});
      timer=setTimeout(()=>watch.disconnect(),10000);
    }
  }
  main.addEventListener('click',e=>{
    if(e.button||e.ctrlKey||e.metaKey||e.shiftKey||e.altKey||!canMove())return;
    const tab=e.target.closest?.('a,button'),nav=tab?.parentElement;
    if(!nav?.matches(navs))return;
    const from=options(nav).indexOf(current(nav));
    if(from<0||current(nav)===tab)return;
    const info={from,label:nav.getAttribute('aria-label')};
    if(tab.tagName==='A'){
      if(tab.target==='_blank'||tab.origin!==location.origin)return;
      try{sessionStorage.setItem(key,JSON.stringify({...info,path:tab.pathname,time:Date.now()}));}catch{}
    }else{
      cancelAnimationFrame(frame);
      frame=requestAnimationFrame(()=>arrive(info));
    }
  },{capture:true,signal});
  signal.addEventListener('abort',stop,{once:true});
}
