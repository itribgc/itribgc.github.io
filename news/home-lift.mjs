// The staff preview owns these nodes. Do not watch the whole page or the
// individual slides, which the carousel hides and reveals during a swipe.
const features='[data-channel="issue"] .home-track, .home-forum > .home-lead, .home-games > .home-game';

export function mountHomeLift(list,hub){
  const motion=window.matchMedia('(max-width: 768px) and (prefers-reduced-motion: no-preference)');
  const viewport=window.visualViewport;
  let cards=[],lifted,frame,watching=false;

  function measure(){
    frame=undefined;
    const height=viewport?.height||window.innerHeight;
    const middle=(viewport?.offsetTop||0)+height/2;
    const radius=Math.min(150,height*.17);
    let next,distance=Infinity;
    if(!(viewport?.scale>1)){
      for(const card of cards){
        const rect=card.getBoundingClientRect();
        if(!rect.height||rect.bottom<=middle-radius||rect.top>=middle+radius)continue;
        // A little hysteresis keeps the 7px lift from retriggering itself.
        const delta=Math.abs(rect.top+rect.height/2-middle)-(card===lifted?14:0);
        if(delta<=radius&&delta<distance){next=card;distance=delta;}
      }
    }
    if(next===lifted)return;
    if(lifted)lifted.dataset.homeLift='rest';
    if(next)next.dataset.homeLift='up';
    lifted=next;
  }
  function schedule(){
    if(watching&&frame===undefined)frame=requestAnimationFrame(measure);
  }
  function collect(){
    const current=[...list.querySelectorAll(':scope > a.home-post-card'),...hub.querySelectorAll(features)];
    for(const card of cards)if(!current.includes(card))delete card.dataset.homeLift;
    cards=current;
    if(!cards.includes(lifted))lifted=undefined;
    for(const card of cards)if(card!==lifted)card.dataset.homeLift='rest';
    schedule();
  }
  const changed=new MutationObserver(collect);
  const resized=window.ResizeObserver&&new ResizeObserver(schedule);
  function watch(enable){
    if(enable===watching)return;
    watching=enable;
    for(const target of [window,viewport]){
      if(!target)continue;
      for(const event of ['scroll','resize']){
        if(enable)target.addEventListener(event,schedule,{passive:true});
        else target.removeEventListener(event,schedule);
      }
    }
    if(enable){
      changed.observe(list,{childList:true});
      changed.observe(hub,{childList:true,subtree:true});
      resized?.observe(list);
      resized?.observe(hub);
      collect();
    }else{
      changed.disconnect();
      resized?.disconnect();
      if(frame!==undefined)cancelAnimationFrame(frame);
      frame=lifted=undefined;
      for(const card of cards)delete card.dataset.homeLift;
      cards=[];
    }
  }
  const sync=()=>watch(motion.matches);
  motion.addEventListener('change',sync);
  sync();
  return ()=>{
    motion.removeEventListener('change',sync);
    watch(false);
  };
}
