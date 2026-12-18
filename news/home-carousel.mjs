const running=new WeakMap();

// Jekyll and the staff preview use the same controls, timing and layout.
export function mountCarousel(root){
  if(!root)return;
  running.get(root)?.();
  const slides=[...root.querySelectorAll('.home-carousel-slide')];
  const dots=[...root.querySelectorAll('.home-carousel-dot')];
  if(slides.length<2)return;
  const controller=new AbortController();
  const on=(el,type,fn)=>el?.addEventListener(type,fn,{signal:controller.signal});
  let index=0,timer;
  const pause=()=>clearInterval(timer);
  const dispose=()=>{pause();controller.abort();running.delete(root);};
  running.set(root,dispose);
  function show(next){
    index=(next+slides.length)%slides.length;
    slides.forEach((slide,i)=>{
      slide.classList.toggle('active',i===index);
      slide.inert=i!==index;
      dots[i]?.classList.toggle('active',i===index);
      dots[i]?.setAttribute('aria-pressed',String(i===index));
    });
  }
  function resume(){
    pause();
    if(!root.isConnected)return dispose();
    if(!document.hidden&&!matchMedia('(prefers-reduced-motion: reduce)').matches)
      timer=setInterval(()=>root.isConnected?show(index+1):dispose(),3500);
  }
  function go(i){show(i);resume();}
  on(root.querySelector('.next'),'click',()=>go(index+1));
  on(root.querySelector('.prev'),'click',()=>go(index-1));
  dots.forEach((dot,i)=>on(dot,'click',()=>go(i)));
  on(root,'mouseenter',pause);
  on(root,'mouseleave',resume);
  on(root,'focusin',pause);
  on(root,'focusout',resume);
  on(document,'visibilitychange',resume);
  on(document,'hy-push-state-load',()=>{if(!root.isConnected)dispose();});
  show(0);resume();
}
