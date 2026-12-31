import {cleanBody} from '../../news/content.mjs?v=ed1';

const bookIcon='<svg viewBox="0 0 32 32" height="26" width="26" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8" aria-hidden="true"><path d="M4 6Q10 4 16 8Q22 4 28 6V25Q21 23 16 27Q11 23 4 25ZM16 8V27M8 12L12 13M8 17L12 18M20 13L24 12M20 18L24 17"/></svg>';

// Keep native selection and paste in the light DOM, outside the game form.
// A second native modal also works when a game is being edited from the shelf.
export function windowFrame(name,label,signal,leave){
 const frame=document.createElement('dialog');
 frame.dataset.scribe='';
 frame.setAttribute('aria-label',label+' · '+name);
 frame.innerHTML='<header class="wr-top">'+bookIcon+
  '<div><small></small><strong></strong></div><button type="button" class="wr-x" aria-label="關閉">×</button></header>'+
  '<div class="wr-bar"></div><div class="wr-body"></div><div class="wr-actions"></div>';
 const q=s=>frame.querySelector(s);
 q('.wr-top small').textContent=label;
 q('.wr-top strong').textContent=name;
 q('.wr-top strong').title=name;
 const before=document.documentElement.style.overflow;
 const life=new AbortController();
 function close(){
  if(life.signal.aborted)return;
  life.abort();signal.removeEventListener('abort',close);
  if(frame.open)frame.close();
  frame.remove();
  if(document.documentElement.style.overflow==='hidden')document.documentElement.style.overflow=before;
 }
 signal.addEventListener('abort',close,{once:true});
 frame.oncancel=e=>{e.preventDefault();leave();};
 q('.wr-x').onclick=leave;
 function show(){
  if(signal.aborted){close();return;}
  document.body.append(frame);
  document.documentElement.style.overflow='hidden';
  frame.showModal();
  const viewport=window.visualViewport;
  if(viewport&&frame.dataset.scribe==='editor'){
   function fit(){
    const keyboard=viewport.scale===1&&innerHeight-viewport.height>100;
    frame.toggleAttribute('data-keyboard',keyboard);
    frame.style.setProperty('--wr-keyboard',viewport.height+'px');
    frame.style.setProperty('--wr-offset',viewport.offsetTop+'px');
   }
   for(const event of ['resize','scroll'])viewport.addEventListener(event,fit,{signal:life.signal});
   fit();
  }
 }
 return {frame,q,show,close,signal:life.signal};
}

function magnify(img,parent){
 const overlay=document.createElement('dialog');
 overlay.dataset.scribe='image';
 overlay.setAttribute('aria-label','規則插圖');
 overlay.innerHTML='<div class="wr-bar"><button type="button" aria-label="縮小">−</button><button type="button" title="還原">100%</button><button type="button" aria-label="放大">＋</button><button type="button" class="wr-x" aria-label="關閉插圖">×</button></div><div class="wr-image"></div>';
 const [less,reset,more,exit]=overlay.querySelectorAll('button');
 const pane=overlay.lastElementChild,copy=img.cloneNode(false);
 copy.loading='eager';copy.removeAttribute('tabindex');copy.removeAttribute('role');
 pane.append(copy);
 let zoom=1;
 function scale(n){
  const x=(pane.scrollLeft+pane.clientWidth/2)/Math.max(pane.scrollWidth,1);
  const y=(pane.scrollTop+pane.clientHeight/2)/Math.max(pane.scrollHeight,1);
  zoom=Math.max(1,Math.min(4,n));
  reset.textContent=Math.round(zoom*100)+'%';less.disabled=zoom===1;more.disabled=zoom===4;
  copy.style.width=zoom*100+'%';copy.style.maxHeight=(pane.clientHeight*zoom)+'px';
  pane.scrollLeft=x*pane.scrollWidth-pane.clientWidth/2;
  pane.scrollTop=y*pane.scrollHeight-pane.clientHeight/2;
 }
 const end=()=>{if(overlay.open)overlay.close();overlay.remove();parent.removeEventListener('abort',end);};
 parent.addEventListener('abort',end,{once:true});overlay.oncancel=e=>{e.preventDefault();end();};
 less.onclick=()=>scale(zoom-.5);more.onclick=()=>scale(zoom+.5);reset.onclick=()=>scale(1);exit.onclick=end;
 copy.onclick=()=>scale(zoom===1?2:1);
 document.body.append(overlay);overlay.showModal();scale(1);
}

export function typeset(article,html,signal){
 const {out,lost}=cleanBody(html);
 if(lost||(!out.textContent.trim()&&!out.querySelector('img')))throw Error('這份規則書無法完整顯示，請通知幹部確認內容。');
 article.replaceChildren(...out.childNodes);
 for(const a of article.querySelectorAll('a')){
  a.target='_blank';a.rel='noopener noreferrer';a.classList.add('no-push-state');
 }
 for(const img of article.querySelectorAll('img:not(a img)')){
  img.tabIndex=0;img.setAttribute('role','button');img.setAttribute('aria-label','放大插圖'+(img.alt?'，'+img.alt:''));
  img.onclick=()=>magnify(img,signal);
  img.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();img.click();}};
 }
}
export function chapters(bar,article,pane){
 const heads=Array.from(article.querySelectorAll('h2,h3')).filter(h=>h.textContent.trim());
 bar.replaceChildren();bar.hidden=heads.length===0;
 if(!heads.length)return;
 const jump=document.createElement('select');jump.setAttribute('aria-label','跳到章節');
 jump.add(new Option('跳到章節',''));
 heads.forEach((h,i)=>jump.add(new Option(h.textContent.trim().slice(0,52),String(i))));
 jump.onchange=()=>{
  if(jump.value==='')return;
  const h=heads[Number(jump.value)];
  pane.scrollTop+=h.getBoundingClientRect().top-pane.getBoundingClientRect().top-12;
  jump.value='';
 };
 bar.append(jump);
}

export async function readWritten(game,read,signal){
 if(signal.aborted)return;
 const {frame,q,show,close,signal:live}=windowFrame(game.name,'守夜人典籍　圖文規則',signal,()=>close());
 frame.dataset.scribe='reader';
 const bar=q('.wr-bar'),body=q('.wr-body');bar.hidden=true;
 body.tabIndex=0;body.setAttribute('role','region');body.setAttribute('aria-label','圖文規則內容');
 frame.lastElementChild.remove();
 show();
 async function load(){
  body.innerHTML='<p class="wr-notice" role="status">正在開啟規則書…</p>';
  try{
   const html=await read();
   if(live.aborted)return;
   const article=document.createElement('article');article.className='wr-page press-text';
   typeset(article,html,live);
   body.replaceChildren(article);chapters(bar,article,body);
   body.scrollTop=0;
  }catch{
   if(live.aborted)return;
   body.innerHTML='<p class="wr-notice" role="alert">目前無法開啟這份規則。請確認登入狀態，或重新開啟桌遊。<br><button type="button">重新讀取</button></p>';
   q('.wr-notice button').onclick=load;
  }
 }
 await load();
}
