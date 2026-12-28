// Only mounted during the verified staff session. Hydejack can keep the same
// document, replace the navbar, or perform a full navigation for the same link.
const journeyKey='bgc.night-passage.v1';
const menu='.sidebar-nav .club-menu a.sidebar-nav-item';
const story='a.home-post-card,[data-channel="forum"] a.home-pick,#homeCarousel .home-carousel-slide.active a';
const enabled=()=>!document.hidden&&!matchMedia('(prefers-reduced-motion: reduce)').matches&&
  !(window.visualViewport?.scale>1);

function daylight(signal){
  if(!document.startViewTransition||!window.CSS?.supports('selector(::view-transition-new(root))'))return;
  const root=document.documentElement;
  let running,replaying=false;
  function clean(){
    delete root.dataset.clubDaybreak;
    for(const key of ['x','y','r'])root.style.removeProperty('--sun-'+key);
  }
  document.addEventListener('click',event=>{
    const toggle=event.target.closest?.('#_dark-mode');
    if(!toggle||replaying||event.defaultPrevented||!enabled())return;
    // Leave fast repeat clicks to Hydejack. Each click still switches once.
    if(running){running.skipTransition();return;}
    const box=toggle.getBoundingClientRect();
    const x=box.left+box.width/2,y=box.top+box.height/2;
    const radius=Math.hypot(Math.max(x,innerWidth-x),Math.max(y,innerHeight-y));
    if(!box.width||!box.height)return;
    root.style.setProperty('--sun-x',x+'px');
    root.style.setProperty('--sun-y',y+'px');
    root.style.setProperty('--sun-r',Math.ceil(radius)+'px');
    root.dataset.clubDaybreak='';
    try{
      // Run the original switch inside the snapshot, including the user's
      // stored preference, theme event, and existing sun/moon decoration.
      running=document.startViewTransition(()=>{
        if(!signal.aborted&&toggle.isConnected){
          replaying=true;
          try{toggle.click();}finally{replaying=false;}
        }
      });
    }catch{clean();return;}
    event.preventDefault();event.stopImmediatePropagation();
    running.ready.catch(()=>{}); // Resizing / background tabs may skip a snapshot.
    const done=()=>{running=null;clean();};
    running.finished.then(done,done);
  },{signal,capture:true});
  signal.addEventListener('abort',()=>{running?.skipTransition();clean();},{once:true});
}

function trail(links,start,end,signal){
  const nav=links[end]?.closest('.sidebar-nav');
  if(!nav||!nav.animate||!enabled())return;
  const box=nav.getBoundingClientRect(),rects=links.map(link=>link.getBoundingClientRect());
  if(!box.width||box.right<=0||box.left>=innerWidth||!rects[end].height)return;
  const y=r=>r.top+r.height/2-box.top;
  const from=rects[start]?y(rects[start]):y(rects[0])-18,to=y(rects[end]);
  const left=Math.max(4,Math.min(...rects.filter(r=>r.width).map(r=>r.left))-box.left-13);
  nav.querySelector('.night-waypoint')?.remove();
  const line=document.createElement('span');
  line.className='night-waypoint';
  line.setAttribute('aria-hidden','true');
  line.style.left=left+'px';
  line.style.top=Math.min(from,to)+'px';
  line.style.height=Math.max(1,Math.abs(to-from))+'px';
  line.classList.toggle('ascending',to<from);
  nav.append(line);
  const motion=line.animate([
    {transform:'scaleY(.02)',opacity:0,easing:'ease-out'},
    {transform:'scaleY(.22)',opacity:1,offset:.13,easing:'ease-out'},
    {transform:'scaleY(1)',opacity:1,offset:.58},
    {transform:'scaleY(1)',opacity:0}
  ],{id:'night-waypoint',duration:580});
  const glow=links[end].animate([
    {},{color:'#ffdc8f',textShadow:'0 0 14px #ffaf41',offset:.4},{}
  ],{id:'night-arrival',duration:540,delay:120});
  function remove(){line.remove();signal.removeEventListener('abort',stop);}
  function stop(){motion.cancel();glow.cancel();remove();}
  motion.finished.then(remove,remove);
  signal.addEventListener('abort',stop,{once:true});
}

function cover(main,start,signal){
  const article=main.querySelector('article.post,#guideDetail,#newsroom[data-mode="read"]');
  if(!article||!start||!article.animate||location.hash||!enabled()||
     ![start.x,start.y,start.w,start.h].every(Number.isFinite)||start.w<1||start.h<1)return;
  let frame,flight,fade,limit;
  const watch=new MutationObserver(queue);
  function stop(){
    clearTimeout(limit);watch.disconnect();cancelAnimationFrame(frame);
    article.removeEventListener('load',queue,true);
    for(const name of ['wheel','touchstart','pointerdown','keydown','resize'])window.removeEventListener(name,stop);
    signal.removeEventListener('abort',stop);
    flight?.cancel();fade?.cancel();
  }
  function queue(){
    cancelAnimationFrame(frame);
    frame=requestAnimationFrame(show);
  }
  function show(){
    const img=article.querySelector('header .flip-project-img img,.guide-detail-cover,.guide-detail-content img,.press-story .press-text img');
    if(!img?.complete||!img.naturalWidth)return;
    const r=img.getBoundingClientRect();
    if(!r.width||!r.height)return;
    watch.disconnect();article.removeEventListener('load',queue,true);
    if(!enabled()||r.top>=innerHeight||r.bottom<=0||!article.isConnected){stop();return;}
    // The real picture may be clipped by the theme's aspect-ratio wrapper.
    // Only the loaded image flies. No HTML, URL or private image is stored.
    const copy=new Image();
    copy.alt='';copy.setAttribute('aria-hidden','true');copy.className='night-story-flight';
    copy.referrerPolicy=img.referrerPolicy;copy.src=img.currentSrc||img.src;
    Object.assign(copy.style,{left:r.left+'px',top:r.top+'px',width:r.width+'px',height:r.height+'px'});
    document.body.append(copy);
    const dx=start.x+start.w/2-r.left-r.width/2,dy=start.y+start.h/2-r.top-r.height/2;
    const scale=Math.max(start.w/r.width,start.h/r.height);
    const clipX=Math.max(0,(1-start.w/r.width/scale)*50),clipY=Math.max(0,(1-start.h/r.height/scale)*50);
    const timing={duration:450,easing:'cubic-bezier(.21,.76,.25,1)'};
    flight=copy.animate([
      {transform:'translate('+dx+'px,'+dy+'px) scale('+scale+')',clipPath:'inset('+clipY+'% '+clipX+'% round 18px)',opacity:.85},
      {transform:'none',clipPath:'inset(0% 0% round 0px)',opacity:1,offset:.86},
      {transform:'none',clipPath:'inset(0% 0% round 0px)',opacity:0}
    ],{...timing,id:'night-story-cover'});
    fade=img.animate([{opacity:0},{opacity:0,offset:.76},{opacity:1}],timing);
    const done=()=>{copy.remove();stop();};
    flight.finished.then(done,done);
  }
  signal.addEventListener('abort',stop,{once:true});
  for(const name of ['wheel','touchstart','pointerdown','keydown','resize'])window.addEventListener(name,stop,{passive:true});
  watch.observe(article,{childList:true,subtree:true,attributes:true,attributeFilter:['src']});
  article.addEventListener('load',queue,true);
  limit=setTimeout(stop,5000);
  queue();
}

export function nightPassage(main,signal){
  daylight(signal);
  const links=()=>[...document.querySelectorAll(menu)];
  const here=location.pathname+location.search;
  let last;
  try{
    last=JSON.parse(sessionStorage.getItem(journeyKey));
    sessionStorage.removeItem(journeyKey);
  }catch{}
  if(last?.to===here&&Date.now()-last.at<15000&&enabled()){
    if(last.start)cover(main,last.start,signal);
    else if(Number.isInteger(last.index)&&Date.now()-last.at<1200){
      const all=links();
      trail(all,last.index,all.findIndex(a=>a.pathname+a.search===here),signal);
    }
  }
  document.addEventListener('click',event=>{
    if(event.button||event.altKey||event.metaKey||event.ctrlKey||event.shiftKey||!enabled())return;
    const link=event.target.closest?.(menu+','+story);
    if(!link||link.origin!==location.origin||link.target==='_blank'||link.closest('[inert]'))return;
    const record={at:Date.now(),to:link.pathname+link.search};
    if(link.matches(menu)){
      const all=links();
      const current=all.filter(a=>location.pathname.startsWith(a.pathname)).sort((a,b)=>b.pathname.length-a.pathname.length)[0];
      record.index=all.indexOf(current);
      trail(all,record.index,all.indexOf(link),signal);
    }else{
      const img=link.querySelector('img');
      if(!img?.naturalWidth||!main.contains(img))return;
      const {left:x,top:y,width:w,height:h}=img.getBoundingClientRect();
      if(!w||!h||y>=innerHeight||y+h<0)return;
      record.start={x,y,w,h};
    }
    try{sessionStorage.setItem(journeyKey,JSON.stringify(record));}catch{}
  },{signal});
}
