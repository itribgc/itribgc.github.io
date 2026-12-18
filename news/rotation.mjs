import {el,link,picture,button,kind} from './views.mjs?v=20261218r';

// Shared by the preview and the staff homepage. The static GitHub
// carousel is left intact so permissions changing never leaves pilot data.
export function rotation(slides,preview=false){
  const box=el('section','press press-rotation');
  box.setAttribute('aria-label',preview?'輪播預覽':'精選文章');
  box.setAttribute('aria-roledescription','輪播');
  if(!slides.length){box.hidden=true;return {box,stop(){}};}
  const rail=el('div','press-rail'),nav=el('div','press-pins');
  const motion=matchMedia('(prefers-reduced-motion: reduce)');
  const controls=new AbortController(),{signal}=controls;
  let index=0,timer,paused=preview||motion.matches,touch=null;
  const pause=button('Ⅱ',()=>{
    paused=!paused;state();start();
  },'press-pause');
  function state(){
    pause.textContent=paused?'▶':'Ⅱ';
    pause.setAttribute('aria-label',paused?'播放輪播':'暫停輪播');
  }
  function start(){
    clearTimeout(timer);
    const reading=box.matches(':hover,:focus-within')&&document.activeElement!==pause;
    if(!signal.aborted&&!paused&&!document.hidden&&!reading&&slides.length>1)timer=setTimeout(()=>go(index+1),5500);
  }
  function go(i){
    index=(i+slides.length)%slides.length;
    for(let j=0;j<slides.length;j++){
      const active=j===index;
      rail.children[j].classList.toggle('active',active);
      rail.children[j].tabIndex=active?0:-1;
      rail.children[j].setAttribute('aria-hidden',String(!active));
      nav.children[j].setAttribute('aria-current',String(active));
    }
    start();
  }
  for(const [i,[key,meta]] of slides.entries()){
    const a=link('',meta.href,'press-slide');
    if(preview){a.target='_blank';a.rel='noopener';}
    const body=el('div','press-caption');
    body.append(el('small','',kind(key)+'　◆　'+(i+1)+' / '+slides.length),el('h2','',meta.title));
    if(meta.summary)body.append(el('p','',meta.summary));
    a.append(picture(meta,i>0),body);rail.append(a);
    const dot=button('',()=>go(i));dot.setAttribute('aria-label','切換到第 '+(i+1)+' 篇　'+meta.title);nav.append(dot);
  }
  box.append(rail);
  if(slides.length>1){
    const prev=button('‹',()=>go(index-1),'press-prev'),next=button('›',()=>go(index+1),'press-next');
    prev.setAttribute('aria-label','上一篇');next.setAttribute('aria-label','下一篇');
    box.append(prev,next,nav,pause);state();
    for(const event of ['mouseenter','focusin'])box.addEventListener(event,()=>clearTimeout(timer));
    for(const event of ['mouseleave','focusout'])box.addEventListener(event,()=>queueMicrotask(start));
    box.addEventListener('touchstart',e=>{touch=e.touches.length===1?e.touches[0]:null;},{passive:true});
    box.addEventListener('touchend',e=>{
      if(!touch)return;
      const point=e.changedTouches[0],dx=point.clientX-touch.clientX;
      if(Math.abs(dx)>50&&Math.abs(dx)>Math.abs(point.clientY-touch.clientY)*1.5)go(index+(dx<0?1:-1));
      touch=null;
    },{passive:true});
    document.addEventListener('visibilitychange',start,{signal});
  }
  go(0);
  return {box,stop(){controls.abort();clearTimeout(timer);box.remove();}};
}
