// This enhancement follows the staff homepage lifetime, including same-document navigation.
const marker='bgc.home-story.v1';
let sameDocument;
const post='a.home-post-card, [data-channel="forum"] a.home-pick, #homeCarousel .home-carousel-slide a';
function read(){
  try{return JSON.parse(sessionStorage.getItem(marker));}catch{return null;}
}
function clear(){try{sessionStorage.removeItem(marker);}catch{}}
function headings(items,signal){
  const pending=new Map();
  const observer=window.IntersectionObserver&&new IntersectionObserver(entries=>{
    for(const entry of entries)if(entry.isIntersecting){
      pending.get(entry.target)?.classList.add('lit');
      observer.unobserve(entry.target);
    }
  },{threshold:.45,rootMargin:'0px 0px -4% 0px'});
  // Showing the hub and loading fonts can resize several headings at once.
  // Batch all reads before writes, outside WebKit's ResizeObserver delivery.
  let frame;
  function fit(){
    frame=undefined;
    const placements=[];
    for(const [head,line] of pending){
      const box=head.getBoundingClientRect();
      if(!box.width)continue;
      const start=head.querySelector('h2').getBoundingClientRect(),end=head.querySelector('a').getBoundingClientRect();
      const spare=end.left-start.right-22;
      const below=spare<32;
      placements.push([line,below?0:start.right-box.left+11,
        below?box.height+2:start.top-box.top+start.height/2,below?box.width:spare]);
    }
    for(const [line,left,top,width] of placements){
      line.style.left=left+'px';
      line.style.top=top+'px';
      line.style.width=width+'px';
    }
  }
  const resize=window.ResizeObserver&&new ResizeObserver(()=>{
    if(frame===undefined&&!signal.aborted)frame=requestAnimationFrame(fit);
  });
  for(const head of items){
    if(!head.querySelector('h2')||!head.querySelector('a'))continue;
    const line=document.createElement('span');
    line.className='home-divider';
    line.setAttribute('aria-hidden','true');
    head.append(line);pending.set(head,line);
    if(observer)observer.observe(head);else line.classList.add('lit');
    resize?.observe(head);
    resize?.observe(head.querySelector('h2'));
    resize?.observe(head.querySelector('a'));
  }
  fit();
  signal.addEventListener('abort',()=>{
    observer?.disconnect();resize?.disconnect();
    if(frame!==undefined)cancelAnimationFrame(frame);
    for(const el of pending.values())el.remove();
    pending.clear();
  },{once:true});
}

export function mountHomeReturn(list,hub,title,banner){
  const control=new AbortController(),{signal}=control;
  const main=list.closest('main');
  headings([title,...hub.querySelectorAll('.home-heading')],signal);
  let pending,ready=false,frame=0,observer,limit;
  function cancel(){
    pending=null;observer?.disconnect();clearTimeout(limit);cancelAnimationFrame(frame);
  }
  function remember(e){
    const link=e.target.closest?.(post);
    if(!link||e.button||e.ctrlKey||e.shiftKey||e.altKey||e.metaKey||link.target==='_blank'||
      link.origin!==location.origin||link.closest('[inert]'))return;
    cancel();
    const card=link.closest('#homeCarousel')||link;
    const record={key:link.pathname+link.search,offset:card.getBoundingClientRect().top,
      y:scrollY,height:innerHeight,at:Date.now(),source:card===banner?'hero':hub.contains(link)?'forum':'list'};
    sameDocument=record.at;
    try{sessionStorage.setItem(marker,JSON.stringify(record));}catch{}
  }
  function locate(){
    if(!pending||!ready||!list.isConnected||document.documentElement.hasAttribute('data-watchfire'))return;
    const box=pending.source==='forum'?hub:pending.source==='hero'?banner:list;
    const target=[...(box?.querySelectorAll(post)||[])].find(a=>a.pathname+a.search===pending.key);
    if(!target)return;
    const card=box===banner?banner:target;
    if(box===banner){
      const index=[...banner.querySelectorAll('.home-carousel-slide')].findIndex(slide=>slide.contains(target));
      const dot=banner.querySelectorAll('.home-carousel-dot')[index];
      if(dot&&!dot.classList.contains('active'))dot.click();
    }
    if(box===hub){
      const rail=card.closest('[data-swipe-track]');
      if(rail&&card.closest('[inert]')){
        const index=[...rail.children].findIndex(child=>child.contains(card));
        rail.parentElement.querySelectorAll('[data-swipe-page]')[index]?.click();
      }
    }
    if(!card.getClientRects().length)return;
    const {offset,height}=pending;
    cancel();
    frame=requestAnimationFrame(()=>{
      if(signal.aborted||!card.isConnected)return;
      const bounds=card.getBoundingClientRect();
      const wanted=height===innerHeight?offset:Math.max(72,Math.min(offset,innerHeight-65));
      const delta=bounds.top-wanted;
      if(Math.abs(delta)>2)scrollBy({top:delta,behavior:'instant'});
      if(!matchMedia('(prefers-reduced-motion: reduce)').matches){
        card.classList.remove('home-just-read');
        void card.offsetWidth;
        card.classList.add('home-just-read');
        const reset=()=>card.classList.remove('home-just-read');
        const timer=setTimeout(reset,1750);
        signal.addEventListener('abort',()=>{clearTimeout(timer);reset();},{once:true});
      }
    });
  }
  function restore(fromCache=false){
    cancel();
    const last=read();
    if(!last)return;
    clear();
    if(typeof last.key!=='string'||!Number.isFinite(last.offset)||!Number.isFinite(last.y)||
      !Number.isFinite(last.at)||Date.now()-last.at>3600000)return;
    // A normal visit from a different page must not pull the reader down.
    if(!fromCache&&performance.getEntriesByType('navigation')[0]?.type!=='back_forward'&&
       document.referrer!==location.origin+last.key&&sameDocument!==last.at)return;
    sameDocument=undefined;
    pending=last;
    observer=new MutationObserver(locate);
    observer.observe(document.documentElement,{attributes:true,attributeFilter:['data-watchfire']});
    if(last.source==='forum'){
      observer.observe(hub,{childList:true,subtree:true});
      if(!fromCache)scrollTo({top:last.y,behavior:'instant'});
    }
    limit=setTimeout(cancel,12000);
    locate();
  }
  // A drag suppresses the ensuing click on the track. Don't record those as reads.
  main.addEventListener('click',remember,{signal});
  window.addEventListener('pageshow',e=>{if(e.persisted)restore(true);},{signal});
  for(const name of ['wheel','touchstart','pointerdown','keydown'])window.addEventListener(name,cancel,{signal,passive:true});
  signal.addEventListener('abort',cancel,{once:true});
  restore();
  return {settled(){ready=true;locate();},stop(){control.abort();}};
}
