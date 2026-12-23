const clamp=(x,min,max)=>Math.max(min,Math.min(x,max));
export function pagesFor(page,total,single) {
  const n=clamp(page,1,total);
  if(single)return [n];
  const left=n-n%2;
  return [left||0,left+1<=total?left+1:0];
}
export function turnTo(page,total,single,step) {
  const shown=pagesFor(page,total,single).filter(Boolean);
  const target=step===1?shown.at(-1)+1:shown[0]-1;
  return target>=1 && target<=total ? target : null;
}
export function fitPage(width,height,ratio,single) {
  const page=Math.max(1,Math.min(width/(single?1:2),height*ratio));
  return {width:Math.floor(page*(single?1:2)),height:Math.floor(page/ratio)};
}
export function pinchAt(original,from,to,scale,w,h) {
  const z=clamp(scale,1,4);
  const adjust=(axis,size)=>clamp(to[axis]-(from[axis]-original[axis])*z/original.z,size*(1-z),0);
  return {x:adjust('x',w),y:adjust('y',h),z};
}
const point=(x,y)=>({x,y});
const midpoint=(a,b)=>point((a.x+b.x)/2,(a.y+b.y)/2);
const distance=(a,b)=>Math.max(1,Math.hypot(a.x-b.x,a.y-b.y));
const home=()=>({x:0,y:0,z:1});
const node=name=>{const n=document.createElement('div');n.className=name;return n;};

export function mountReader(root,source) {
  if(root.dataset.ready)return;
  root.dataset.ready='yes';
  const get=s=>root.querySelector(s);
  const main=root.closest('#_main');
  const header=main?.querySelector('.page>header'),title=header?.querySelector('.page-title');
  const bar=get('.reader-bar'),desktop=matchMedia('screen and (min-width:761px)');
  function placeTitle(){
    if(!title)return;
    if(desktop.matches)bar.firstElementChild.after(title);
    else header.prepend(title);
  }
  const stage=get('.reader-stage'), book=get('.reader-book'), progress=get('[data-position]');
  const back=get('[data-page="-1"]'),next=get('[data-page="1"]'), zoom=get('[data-fit]');
  const loading=get('.reader-loading'),warning=get('[data-error]'),tip=get('[data-tip]');
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  let doc,task,ratio=1,single=true,page=1,zoomAt=home(),width=0,height=0;
  let busy=true,paint=0,alive=true,frame,resizeId,sharpenId;
  let gesture=null,turn=null,taps=null,interactive=false;
  const pointers=new Map(),cache=new Map(), tasks=new Set();
  const target=step=>doc && turnTo(page,doc.numPages,single,step);
  function update() {
    back.disabled=busy || !target(-1);
    next.disabled=busy || !target(1);
    zoom.textContent=Math.round(zoomAt.z*100)+'%';
    zoom.disabled=busy;
    get('[data-zoom="-1"]').disabled=busy || zoomAt.z<=1;
    get('[data-zoom="1"]').disabled=busy || zoomAt.z>=4;
    if(!doc)return;
    const numbers=pagesFor(page,doc.numPages,single).filter(Boolean);
    progress.textContent='第 '+numbers.join('–')+' / '+doc.numPages+' 頁';
    tip.textContent=!interactive?'使用下方按鈕或鍵盤方向鍵翻頁。':zoomAt.z>1?'拖曳移動頁面，點百分比還原後即可翻頁。':
      single?'左右滑動翻頁，雙指可放大想看的位置。':'將右頁往左拖，或將左頁往右拖。也可使用鍵盤 ← → 翻頁。';
    stage.setAttribute('aria-busy',String(busy));
  }
  function transform(value) {
    zoomAt=value;
    book.style.transform='translate3d('+value.x+'px,'+value.y+'px,0) scale('+value.z+')';
    stage.classList.toggle('is-zoomed',value.z>1);
    update();
  }
  function scaleAt(center,value) {
    transform(pinchAt(zoomAt,center,center,value,width,height));
    sharpen();
  }
  function sharpen() {
    clearTimeout(sharpenId);
    sharpenId=setTimeout(async()=>{
      if(!alive || !doc || busy || pointers.size || turn)return;
      const version=paint;
      const nodes=[...book.querySelectorAll('[data-pdf-page]')];
      try {
        await Promise.all(nodes.map(async paper=>{
          const sharper=await raster(Number(paper.dataset.pdfPage),zoomAt.z);
          if(alive && paint===version && !turn && paper.isConnected)paper.replaceChildren(sharper);
        }));
      } catch { /* Retain the readable page if a higher-resolution pass fails. */ }
    },180);
  }
  function raster(n,level=1) {
    const css=width/(single?1:2);
    // Limit decoded canvas area even when a phone requests 4x zoom.
    const desired=Math.ceil(css*Math.max(1.6,Math.min(devicePixelRatio||1,2.8))*level);
    const px=Math.floor(Math.min(desired,3650*ratio,Math.sqrt(6200000*ratio)));
    const key=n+'-'+px;
    if(cache.has(key)){
      const old=cache.get(key);cache.delete(key);cache.set(key,old);return old;
    }
    const render=(async()=>{
      const p=await doc.getPage(n);
      if(!alive)throw Error('closed');
      const view=p.getViewport({scale:px/p.getViewport({scale:1}).width});
      const canvas=document.createElement('canvas');
      canvas.width=Math.ceil(view.width);canvas.height=Math.ceil(view.height);
      canvas.setAttribute('aria-label','電子報第 '+n+' 頁');
      const op=p.render({canvasContext:canvas.getContext('2d',{alpha:false}),viewport:view});
      tasks.add(op);
      try {await op.promise;return canvas;} finally {tasks.delete(op);}
    })();
    cache.set(key,render);
    render.catch(()=>{if(cache.get(key)===render)cache.delete(key);});
    while(cache.size>(single?4:6))cache.delete(cache.keys().next().value);
    return render;
  }
  function paper(n,index) {
    const pageNode=node('paper '+(single?'single':index?'right':'left'));
    pageNode.style.left=index?'50%':'0';
    pageNode.style.width=single?'100%':'50%';
    if(n){
      pageNode.dataset.pdfPage=n;
    } else {
      pageNode.classList.add('endpaper');
      const title=document.createElement('b'),subtitle=document.createElement('span');
      title.textContent=index?'本期完':'守夜人桌遊社';
      subtitle.textContent=index?'電子報報':'電子報報　·　共 '+doc.numPages+' 頁';
      pageNode.append(title,subtitle);
    }
    return pageNode;
  }
  async function spread(n) {
    const numbers=pagesFor(n,doc.numPages,single);
    const canvases=await Promise.all(numbers.map(i=>i?raster(i):null));
    return numbers.map((v,i)=>{
      const sheet=paper(v,i);
      if(v)sheet.append(canvases[i]);
      return sheet;
    });
  }
  function prefetch() {
    if(!alive || !doc || busy || turn || zoomAt.z>1)return;
    for (const step of [1,-1]) {
      const n=target(step);
      if(n)for(const i of pagesFor(n,doc.numPages,single)) if(i)raster(i).catch(()=>{});
    }
  }
  function settle() {
    busy=false;turn=null;gesture=null;
    loading.hidden=true;update();
    requestAnimationFrame(prefetch);
  }
  function fail() {
    loading.hidden=true;warning.hidden=false;busy=false;turn=null;gesture=null;
    if(!doc) progress.textContent='讀取失敗';
    update();
  }
  async function layout(force=false) {
    if(!doc || !alive)return;
    const narrow=innerWidth<=760 || root.clientWidth<630 ||
      (matchMedia('(pointer: coarse)').matches && Math.min(innerWidth,innerHeight)<550);
    // Measure relative to the document, so paging or scrolling never changes
    // the fit. Leave the zoom bar, paging controls and help in view.
    const viewport=window.visualViewport?.height||innerHeight;
    let reserved=Math.min(208,innerHeight*.24);
    if(!narrow && main){
      const box=stage.getBoundingClientRect();
      const above=box.top-main.getBoundingClientRect().top;
      const below=tip.getBoundingClientRect().bottom-box.bottom;
      reserved=above+below+12;
    }
    const maxHeight=Math.max(210,viewport-reserved);
    const fit=fitPage(root.clientWidth,maxHeight,ratio,narrow);
    if(!force && single===narrow && width===fit.width && height===fit.height)return;
    cancelAnimationFrame(frame);clearTimeout(sharpenId);pointers.clear();turn=null;gesture=null;
    single=narrow;width=fit.width;height=fit.height;
    const version=++paint;
    busy=true;transform(home());warning.hidden=true;
    (main||root).style.setProperty('--reader-spread',width+'px');
    stage.style.width=width+'px';stage.style.height=height+'px';
    try {
      const sheets=await spread(page);
      if(!alive || version!==paint)return;
      book.replaceChildren(...sheets);settle();
    } catch { if(version===paint && alive)fail(); }
  }
  // Desktop turns the actual front and reverse around the binding. On phones
  // a single leaf folds out, with the next page underneath it.
  async function startFlip(dir) {
    const dest=target(dir);
    if(!dest || busy || turn)return;
    const turnState=turn={dir,dest,fraction:0,ready:false,finish:null};
    const current=[...book.children];
    warning.hidden=true;
    try {
      const upcoming=await spread(dest);
      if(!alive || turn!==turnState)return;
      const leaf=node('leaf');
      const index=dir===1?1:0,reverse=1-index;
      const face=current[single?0:index];
      leaf.style.cssText='width:'+(single?'100':'50')+'%;left:'+(single||!index?'0':'50')+'%;transform-origin:'+(dir===1?'left':'right')+' center';
      const position=(sheet,back)=>{
        sheet.style.left='0';sheet.style.width='100%';sheet.classList.toggle('back',back);leaf.append(sheet);
      };
      position(face,false);
      if(single)book.replaceChildren(upcoming[0],leaf);
      else {
        position(upcoming[reverse],true);
        book.replaceChildren(current[reverse],upcoming[index],leaf);
      }
      Object.assign(turnState,{leaf,upcoming,current,ready:true});
      preview(turnState.fraction);
      if(turnState.finish!==null)animate(turnState.finish);
    } catch {
      if(turn===turnState && alive)fail();
    }
  }
  function preview(progress) {
    if(!turn)return;
    turn.fraction=clamp(progress,0,1);
    if(!turn.ready)return;
    const t=turn.fraction;
    turn.leaf.style.transform='rotateY('+(-turn.dir*(single?114:180)*t)+'deg)';
    turn.leaf.style.setProperty('--shade',Math.sin(t*Math.PI));
  }
  function animate(commit) {
    if(!turn)return;
    if(!turn.ready){
      if(!commit){turn=null;gesture=null;return;}
      turn.finish=true;busy=true;update();return;
    }
    const goal=commit?1:0,from=turn.fraction,started=performance.now();
    const ms=reduced.matches?0:Math.max(110,(single?390:520)*Math.abs(from-goal));
    const active=turn;
    busy=true;update();
    function tick(now) {
      if(turn!==active || !alive)return;
      const t=ms?clamp((now-started)/ms,0,1):1;
      preview(from+(goal-from)*(t*t*(3-2*t)));
      if(t<1){frame=requestAnimationFrame(tick);return;}
      if(commit)page=turn.dest;
      const sheets=commit?turn.upcoming:turn.current;
      sheets.forEach((sheet,i)=>{
        sheet.style.width=single?'100%':'50%';sheet.style.left=i?'50%':'0';sheet.classList.remove('back');
      });
      book.replaceChildren(...sheets);
      settle();
    }
    frame=requestAnimationFrame(tick);
  }
  function turnPage(dir) {
    if(!doc || busy || pointers.size || turn || !target(dir))return;
    if(!interactive){page=target(dir);layout(true);return;}
    transform(home());startFlip(dir);animate(true);
  }

  function pos(e) {
    const rect=stage.getBoundingClientRect();
    return point(e.clientX-rect.left,e.clientY-rect.top);
  }
  function down(e) {
    if(!interactive || !doc || busy || e.button!==0 || pointers.size>=2)return;
    if(e.pointerType==='mouse')e.preventDefault();
    stage.setPointerCapture(e.pointerId);
    const start=pos(e);
    pointers.set(e.pointerId,start);
    if(pointers.size===2){
      // A second finger cancels an incipient page turn, never finishes it.
      if(turn?.ready){
        turn.current.forEach((sheet,i)=>{sheet.style.left=i?'50%':'0';sheet.style.width=single?'100%':'50%';});
        book.replaceChildren(...turn.current);
      }
      turn=null;taps=null;
      const [a,b]=[...pointers.values()];
      gesture={mode:'pinch',mid:midpoint(a,b),distance:distance(a,b),initial:zoomAt};
    } else {
      gesture={mode:zoomAt.z>1?'move':'wait',start,time:e.timeStamp,initial:zoomAt};
    }
  }
  function move(e) {
    if(!pointers.has(e.pointerId) || !gesture || busy)return;
    const p=pos(e);
    pointers.set(e.pointerId,p);
    if(gesture.mode==='pinch') {
      const [a,b]=[...pointers.values()];
      if(b) transform(pinchAt(gesture.initial,gesture.mid,midpoint(a,b),gesture.initial.z*distance(a,b)/gesture.distance,width,height));
      return;
    }
    const dx=p.x-gesture.start.x,dy=p.y-gesture.start.y;
    if(gesture.mode==='move'){
      transform(pinchAt(gesture.initial,gesture.start,p,zoomAt.z,width,height));return;
    }
    if(gesture.mode==='wait' && Math.max(Math.abs(dx),Math.abs(dy))>7){
      const dir=dx<0?1:-1;
      if(Math.abs(dy)>=Math.abs(dx) || !target(dir) ||
        (!single && (dir===1?gesture.start.x<width/2:gesture.start.x>width/2))){
        gesture.mode='ignore';return;
      }
      gesture.mode='turn';startFlip(dir);
    }
    if(gesture.mode==='turn' && turn) preview(-turn.dir*dx/(width*(single?.92:.77)));
  }
  function up(e) {
    if(!pointers.has(e.pointerId))return;
    const p=pos(e);
    pointers.delete(e.pointerId);
    if(!gesture)return;
    if(gesture.mode==='pinch'){
      sharpen();
      if(pointers.size)gesture={mode:'move',start:[...pointers.values()][0],time:0,initial:zoomAt};
      else gesture=null;
      return;
    }
    const elapsed=Math.max(1,e.timeStamp-gesture.time);
    if(turn){
      const delta=(gesture.start.x-p.x)*turn.dir;
      animate(e.type==='pointerup' && (turn.fraction>=.28 || (delta>25 && delta/elapsed>.48)));
    } else if(e.type==='pointerup' && elapsed<300 && distance(gesture.start,p)<8 && gesture.mode!=='ignore'){
      if(taps && e.timeStamp-taps.time<320 && distance(p,taps.point)<32) {
        scaleAt(p,zoomAt.z>1?1:2);taps=null;
      }else taps={time:e.timeStamp,point:p};
    }
    gesture=null;
  }
  const lifecycle=new AbortController(),opts={signal:lifecycle.signal};
  function configure(){
    const allowed=window.BGCEnrollment?.staff()===true;
    get('.reader-tools').hidden=!allowed;
    stage.setAttribute('aria-label',allowed?'電子報內容，方向鍵或左右拖曳翻頁':'電子報內容，使用方向鍵或下方按鈕翻頁');
    root.classList.toggle('interactive',allowed);
    if(allowed===interactive)return;
    interactive=allowed;
    taps=null;
    if(!interactive&&(turn||pointers.size||zoomAt.z!==1))layout(true);
    else update();
  }
  window.addEventListener('bgc-community-change',configure,opts);
  configure();
  stage.addEventListener('pointerdown',down,opts);
  stage.addEventListener('pointermove',move,opts);
  for(const event of ['pointerup','pointercancel','lostpointercapture'])stage.addEventListener(event,up,opts);
  // Keep native vertical scrolling for one finger. Pinch only controls the
  // reader, not the whole Hydejack page (including on Safari).
  stage.addEventListener('touchmove',e=>{
    if(interactive && e.cancelable && (e.touches.length>=2 || zoomAt.z>1))e.preventDefault();
  },{...opts,passive:false});
  for(const event of ['gesturestart','gesturechange'])stage.addEventListener(event,e=>{if(interactive)e.preventDefault();},{...opts,passive:false});
  for(const btn of root.querySelectorAll('[data-page]'))btn.onclick=()=>turnPage(Number(btn.dataset.page));
  for(const btn of root.querySelectorAll('[data-zoom]'))btn.onclick=()=>{
    if(interactive && !busy && !turn)scaleAt(point(width/2,height/2),zoomAt.z+Number(btn.dataset.zoom)*.5);
  };
  zoom.onclick=()=>{if(interactive && !busy && !turn)scaleAt(point(0,0),1);};
  document.addEventListener('keydown',e=>{
    if(e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey ||
      e.target.closest?.('input,select,textarea,dialog,[contenteditable],.club-alerts') || !root.isConnected)return;
    if(e.key==='ArrowLeft' || e.key==='ArrowRight'){e.preventDefault();turnPage(e.key==='ArrowLeft'?-1:1);}
    if(e.key==='Escape' && zoomAt.z>1)zoom.click();
  },opts);
  const resize=()=>{clearTimeout(resizeId);resizeId=setTimeout(()=>layout(),170);};
  const observer=new ResizeObserver(resize);observer.observe(root);
  placeTitle();
  desktop.addEventListener('change',placeTitle,opts);
  observer.observe(bar);
  window.addEventListener('resize',resize,opts);
  async function start() {
    try{
      busy=true;loading.hidden=false;warning.hidden=true;update();
      const {openPDF}=await import('../../newsletter/pdf.mjs?v=ed1');
      const input=source instanceof Blob?{data:await source.arrayBuffer()}:
        {url:source||root.dataset.pdf,disableStream:true,disableAutoFetch:true,rangeChunkSize:262144};
      if(!alive)return;
      task=await openPDF(input);
      if(!alive){task.destroy();return;}
      const loaded=await task.promise;
      const v=(await loaded.getPage(1)).getViewport({scale:1});
      if(!alive)return;
      doc=loaded;ratio=v.width/v.height;await layout(true);
    } catch {if(alive)fail();}
  }
  get('[data-retry]').onclick=()=>{if(busy)return;if(doc)layout(true);else{task?.destroy();start();}};
  function stop() {
    if(!alive)return;
    alive=false;cancelAnimationFrame(frame);clearTimeout(resizeId);clearTimeout(sharpenId);
    observer.disconnect();lifecycle.abort();
    (main||root).style.removeProperty('--reader-spread');
    if(title && bar.contains(title))header.prepend(title);
    for (const op of tasks)op.cancel();
    cache.clear();task?.destroy();book.replaceChildren();delete root.dataset.ready;
  }
  document.addEventListener('hy-push-state-load',()=>{if(!root.isConnected)stop();},opts);
  window.addEventListener('pagehide',e=>{if(!e.persisted)stop();},opts);
  start();
  return stop;
}
if(typeof document!=='undefined'){
  const boot=()=>document.querySelectorAll('.club-reader[data-pdf]').forEach(root=>mountReader(root));
  if(document.readyState==='complete')boot();
  else window.addEventListener('DOMContentLoaded',boot,{once:true});
  document.addEventListener('hy-push-state-load',boot);
}
