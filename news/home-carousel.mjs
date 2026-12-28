const running=new WeakMap();

// The original homepage, curated slides and editor preview share one set of
// gestures. Replacing a staff selection also drops the previous timer/drag.
export function mountCarousel(root,{interval=3500,paused=false,ordered=false,books=false}={}){
  if(!root)return;
  running.get(root)?.();
  const track=root.querySelector('.home-carousel-track,.press-rail,[data-swipe-track]');
  if(!track||track.children.length<2)return;
  const slides=[...track.children],dots=[...root.querySelectorAll('.home-carousel-dot,.press-pins button,[data-swipe-page]')];
  const linkOf=slide=>slide.matches('a')?slide:slide.querySelector('a');
  const play=root.querySelector('.press-pause');
  const motion=matchMedia('(prefers-reduced-motion: reduce)');
  const controller=new AbortController(),{signal}=controller;
  const on=(el,type,fn,options)=>el?.addEventListener(type,fn,{signal,...options});
  let index=0,forward=books?-1:1,timer,hover=false,drag,blockClick=false,animations=[],outgoing;
  let learnDirection=ordered;
  const wrap=i=>(i+slides.length)%slides.length;
  const stop=()=>clearTimeout(timer);
  function schedule(){
    stop();
    if(signal.aborted||drag||paused||document.hidden||(!play&&motion.matches))return;
    if(document.activeElement!==play&&(hover||root.contains(document.activeElement)))return;
    timer=setTimeout(()=>root.isConnected?go(index+1):dispose(),interval);
  }
  function dispose(){
    stop();controller.abort();cancelMotion();clearDrag();
    track.classList.remove('swipe-enabled');
    running.delete(root);
  }
  function select(next){
    const previous=index;
    index=wrap(next);
    slides.forEach((slide,i)=>{
      const active=i===index;
      slide.classList.toggle('active',active);
      if(books){
        // The edition on either side is a real, independently readable link.
        // A rightward pull from the newest issue brings issue two to the front.
        slide.inert=false;
        slide.removeAttribute('aria-hidden');
        const right=slides.length===2?(i-index)*forward>0:i===wrap(index+forward);
        slide.dataset.book=active?'center':right?'right':'left';
        linkOf(slide).setAttribute('aria-current',String(active));
      }else{
        slide.inert=!active;
        slide.setAttribute('aria-hidden',String(!active));
      }
      dots[i]?.classList.toggle('active',active);
      dots[i]?.setAttribute('aria-pressed',String(active));
    });
    if(ordered&&previous!==index&&!motion.matches)rollDie(previous,index);
  }
  function cancelMotion(){
    for(const animation of animations)animation.cancel();
    animations=[];
    outgoing?.remove();
    outgoing=null;
  }
  // Keep the real page buttons still. The gold die alone travels and turns,
  // revealing the selected face halfway through the hop.
  function rollDie(from,to){
    const face=dots[to]?.querySelector('svg'),prior=dots[from]?.querySelector('svg');
    if(!face?.animate||!prior)return;
    const dx=dots[from].offsetLeft-dots[to].offsetLeft;
    const side=Math.sign(dx);
    const old=outgoing=prior.cloneNode(true);
    old.setAttribute('aria-hidden','true');
    dots[to].append(old);
    const start='translate('+dx+'px,-2px) rotate(-9deg) scale(1.13)';
    const edge='translate('+dx/2+'px,-10px) rotate('+(-side*12)+'deg) scale(.04,1.1)';
    const end='translate(0,-2px) rotate(-9deg) scale(1.13)';
    const exit=old.animate([{transform:start},{transform:edge}],{duration:150,easing:'ease-out',fill:'forwards'});
    exit.onfinish=exit.oncancel=()=>{
      old.remove();
      if(outgoing===old)outgoing=null;
    };
    animations.push(exit,face.animate([
      {transform:edge},{transform:'translateY(0) rotate('+(side*6)+'deg) scale(1.16,1)',offset:.7},{transform:end}
    ],{duration:200,delay:150,fill:'backwards',easing:'ease-out'}));
  }
  function animate(slide,frames,duration){
    if(!motion.matches&&slide.animate)animations.push(slide.animate(frames,{duration,easing:'ease-out'}));
  }
  function go(next){
    if(drag)return;
    const before=slides[index];
    cancelMotion();
    select(next);
    if(!books&&before!==slides[index]){
      animate(before,[{opacity:1},{opacity:0}],450);
      animate(slides[index],[{opacity:0},{opacity:1}],450);
    }
    schedule();
  }

  const offset=x=>'translate3d('+x+'px,0,0)';
  // Move only the lettering inside the existing shade. The photo, forest,
  // fire and the clickable footprint continue to follow the pointer exactly.
  const captions=slides.map(slide=>[...slide.querySelectorAll('.home-carousel-title,.home-carousel-desc')]);
  function drift(delta,width){
    return !width||motion.matches||!root.hasAttribute('data-forest')?0:
      -Math.min(width*.12,62)*Math.sin(Math.PI*delta/width);
  }
  function reset(slide){
    if(!slide)return;
    slide.style.removeProperty('transform');
    slide.style.removeProperty('opacity');
    for(const label of captions[slides.indexOf(slide)])label.style.removeProperty('transform');
  }
  function clearDrag(){
    if(!drag)return;
    const {link,id,other}=drag;
    drag=null;
    if(books)track.style.removeProperty('--book-pull');
    else {reset(slides[index]);reset(other);}
    track.classList.remove('swiping');
    if(link.hasPointerCapture(id))link.releasePointerCapture(id);
  }
  function move(e){
    if(e.pointerId!==drag?.id)return;
    const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
    if(!drag.axis){
      if(Math.max(Math.abs(dx),Math.abs(dy))<8)return;
      blockClick=true;
      drag.axis=Math.abs(dx)>Math.abs(dy)*1.2?'x':'y';
    }
    if(drag.axis!=='x')return;
    const {width}=drag,delta=Math.max(-width,Math.min(width,dx));
    // Only the first completed pull from the opening page sets the direction.
    // Once learned, reversing at page 1 must wrap to the last face.
    const direction=delta<0?1:-1;
    const next=wrap(index+(learnDirection&&index===0?1:direction*forward));
    const other=slides[next];
    if(drag.other!==other)reset(drag.other);
    Object.assign(drag,{other,direction,delta,next});
    track.classList.add('swiping');
    if(books){
      if(!motion.matches)track.style.setProperty('--book-pull',String(delta/width));
      return;
    }
    slides[index].style.transform=offset(delta);
    other.style.opacity='1';
    other.style.transform=offset(delta+direction*width);
    const lag=drift(delta,width);
    for(const label of [...captions[index],...captions[next]])label.style.transform=lag?offset(lag):'';
  }
  function finish(e,cancel=false){
    if(e.pointerId!==drag?.id)return;
    if(!cancel)move(e);
    const {other,direction,delta,width,next}=drag,previous=index;
    clearDrag();
    if(other){
      const change=!cancel&&Math.abs(delta)>=Math.min(64,width*.14);
      const end=change?-direction*width:0;
      const leaving=change?slides[index]:other;
      if(change){
        if(learnDirection&&index===0)forward=direction;
        learnDirection=false;
        select(next);
      }
      if(books){schedule();return;}
      const frames=shift=>[delta,end].map(x=>({transform:offset(x+shift),opacity:1}));
      animate(leaving,frames(change?0:direction*width),230);
      // The selected link must stay under the entire viewport, even if the
      // reader taps before its image and caption have finished sliding in.
      for(const child of linkOf(slides[index]).children){
        animate(child,frames(change?direction*width:0),230);
      }
      const lag=drift(delta,width);
      if(lag)for(const label of [...captions[previous],...captions[next]]){
        animate(label,[{transform:offset(lag)},{transform:offset(0)}],230);
      }
    }
    schedule();
  }
  on(track,'pointerdown',e=>{
    if(drag){
      if(!e.isPrimary){blockClick=true;finish({pointerId:drag.id},true);}
      return;
    }
    if(e.button!==0||!e.isPrimary)return;
    stop();cancelMotion();blockClick=false;
    // Keep the link as the capture target so a normal tap still follows it.
    const link=e.target.closest('a')||track;
    drag={id:e.pointerId,x:e.clientX,y:e.clientY,width:track.clientWidth,link};
    link.setPointerCapture(e.pointerId);
  });
  on(track,'pointermove',move);
  // Avoid a browser fling consuming the next tap. Never intercept scrolling
  // or pinch zoom, and leave pointer events in charge of advancing the slide.
  on(track,'touchmove',e=>{
    if(drag?.axis==='x'&&e.touches.length===1&&e.cancelable)e.preventDefault();
  },{passive:false});
  on(track,'pointerup',e=>finish(e));
  for(const type of ['pointercancel','lostpointercapture'])on(track,type,e=>finish(e,true));
  on(track,'dragstart',e=>e.preventDefault());
  on(track,'click',e=>{
    if(!blockClick||e.detail===0)return;
    e.preventDefault();e.stopImmediatePropagation();
  },{capture:true});

  dots.forEach((dot,i)=>on(dot,'click',()=>go(i)));
  on(root,'keydown',e=>{
    if(drag||e.altKey||e.ctrlKey||e.metaKey||!['ArrowLeft','ArrowRight'].includes(e.key))return;
    e.preventDefault();
    go(index+(e.key==='ArrowRight'?1:-1));
    const slide=slides[index];
    if(e.target!==play)(dots.includes(e.target)?dots[index]:linkOf(slide))?.focus({preventScroll:true});
  });
  function state(){
    if(!play)return;
    play.textContent=paused?'▶':'Ⅱ';
    play.setAttribute('aria-label',paused?'播放輪播':'暫停輪播');
  }
  on(play,'click',()=>{paused=!paused;state();schedule();});
  on(root,'pointerenter',e=>{if(e.pointerType==='mouse'){hover=true;stop();}});
  on(root,'pointerleave',e=>{if(e.pointerType==='mouse'){hover=false;schedule();}});
  on(root,'focusin',stop);
  on(root,'focusout',()=>queueMicrotask(schedule));
  on(document,'visibilitychange',()=>{if(document.hidden)clearDrag();schedule();});
  on(document,'hy-push-state-load',()=>{if(!root.isConnected)dispose();});
  on(motion,'change',()=>{if(motion.matches){cancelMotion();if(play)paused=true;}state();schedule();});
  track.classList.add('swipe-enabled');
  running.set(root,dispose);
  select(0);state();schedule();
  return dispose;
}
