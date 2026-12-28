// Only the scrollable part of the article counts. Reaching the last visible
// line completes it even when a long discussion continues below the text.
export function readingPercent(top,bottom,viewTop,viewBottom){
  const distance=(bottom-top)-(viewBottom-viewTop);
  if(distance<64||top>=viewBottom||bottom<=viewTop)return null;
  // Scroll positions may be rounded to a CSS pixel even at the very end.
  if(bottom<=viewBottom+1)return 100;
  return Math.max(0,100*(viewTop-top)/distance);
}

export function mountReading(root){
  const nav=document.getElementById('_navbar');
  const viewport=window.visualViewport;
  const sheet=document.createElement('link');
  sheet.rel='stylesheet';
  sheet.href='/news/reading.css?v=motion1';
  const bar=document.createElement('div');
  bar.className='club-reading';
  bar.hidden=true;
  bar.setAttribute('role','progressbar');
  bar.setAttribute('aria-label','文章閱讀進度');
  bar.setAttribute('aria-valuemin','0');
  bar.setAttribute('aria-valuemax','100');
  const track=document.createElement('span');
  track.className='club-reading-path';
  for(let i=0;i<=4;i++)track.append(document.createElement('i'));
  const ns='http://www.w3.org/2000/svg';
  const pawn=document.createElementNS(ns,'svg'),use=document.createElementNS(ns,'use');
  pawn.setAttribute('aria-hidden','true');
  use.setAttribute('href','/news/home-pieces.svg?v=officer4#pawn');
  pawn.append(use);track.append(pawn);
  const label=document.createElement('span');
  bar.append(track,label);
  const controller=new AbortController(),{signal}=controller;
  let frame,content,comments;
  const show=()=>{
    frame=undefined;
    if(signal.aborted)return;
    if(!sheet.sheet||!content?.isConnected||viewport?.scale>1||
        document.activeElement?.matches('input,textarea,[contenteditable="true"]')){
      bar.hidden=true;
      return;
    }
    const top=viewport?.offsetTop||0;
    const bottom=top+(viewport?.height||window.innerHeight);
    const header=Math.max(top,nav?.getBoundingClientRect().bottom||0);
    const box=content.getBoundingClientRect();
    const end=comments?comments.getBoundingClientRect().top:box.bottom;
    const percent=readingPercent(box.top,end,header+32,bottom);
    if(percent===null||end<bottom-Math.min(140,(bottom-top)*.2)||!box.width){
      bar.hidden=true;
      return;
    }
    bar.style.top=Math.round(header)+'px';
    bar.style.left=box.left+'px';
    bar.style.width=box.width+'px';
    bar.style.setProperty('--progress',percent.toFixed(2)+'%');
    const value=String(percent===100?100:Math.min(99,Math.round(percent)));
    if(bar.getAttribute('aria-valuenow')!==value){
      label.textContent=value+'%';
      bar.setAttribute('aria-valuenow',value);
      [...track.children].slice(0,5).forEach((dot,i)=>dot.classList.toggle('passed',Number(value)>=25*i));
    }
    bar.hidden=false;
  };
  function schedule(){
    if(!signal.aborted&&frame===undefined)frame=requestAnimationFrame(show);
  }
  const resize=new ResizeObserver(schedule);
  const refresh=()=>{
    const body=root.matches('article.post')?root:root.querySelector('.press-story > .press-text, .guide-detail-content');
    if(body!==content){
      if(content&&content!==root)resize.unobserve(content);
      content=body;
      if(content)resize.observe(content);
    }
    comments=root===content?root.querySelector(':scope > .post-interactions'):null;
    schedule();
  };
  const changed=new MutationObserver(records=>{
    if(records.some(record=>record.type==='childList'))refresh();
    else schedule();
  });
  changed.observe(root,{childList:true,subtree:!root.matches('article.post')});
  if(nav)changed.observe(nav,{attributes:true,attributeFilter:['style','class']});
  resize.observe(root);
  if(nav)resize.observe(nav);
  for(const target of [window,viewport]){
    target?.addEventListener('scroll',schedule,{passive:true,signal});
    target?.addEventListener('resize',schedule,{passive:true,signal});
  }
  document.addEventListener('focusin',schedule,{signal});
  document.addEventListener('focusout',schedule,{signal});
  sheet.addEventListener('load',schedule,{signal});
  document.head.append(sheet);
  document.body.append(bar);
  refresh();
  return ()=>{
    controller.abort();
    if(frame!==undefined)cancelAnimationFrame(frame);
    changed.disconnect();resize.disconnect();
    bar.remove();sheet.remove();
  };
}
