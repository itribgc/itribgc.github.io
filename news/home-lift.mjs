// The staff preview owns these nodes. Do not watch the whole page or the
// individual slides, which the carousel hides and reveals during a swipe.
const features='[data-channel="issue"] .home-track, .home-forum > .home-lead, .home-games > .home-game';

export function mountHomeLift(list,hub,banner){
  const motion=window.matchMedia('(prefers-reduced-motion: no-preference)');
  const mobile=window.matchMedia('(max-width: 768px)');
  const viewport=window.visualViewport;
  let cards=[],lifted,deck,frame,watching=false;

  function measure(){
    frame=undefined;
    const height=viewport?.height||window.innerHeight;
    const middle=(viewport?.offsetTop||0)+height/2;
    const radius=Math.min(150,height*.17);
    let next,distance=Infinity,spread=0;
    const zoomed=viewport?.scale>1;
    const scene=banner?.getBoundingClientRect();
    const depth=!zoomed&&scene?.height?(middle-scene.top-scene.height/2)/((height+scene.height)/2):0;
    const game=deck&&!zoomed?deck.getBoundingClientRect():null;
    if(game?.height&&height){
      // Start fanning as the cover enters, hold it open in the reading zone.
      const offset=Math.abs(game.top+game.height/2-middle)/height;
      const t=Math.min(1,Math.max(0,(.46-offset)/.34));
      spread=Math.round(t*t*(3-2*t)*100)/100;
    }
    if(!zoomed){
      for(const card of cards){
        const rect=card===deck?game:card.getBoundingClientRect();
        if(!rect.height||rect.bottom<=middle-radius||rect.top>=middle+radius)continue;
        // A little hysteresis keeps the 7px lift from retriggering itself.
        const delta=Math.abs(rect.top+rect.height/2-middle)-(card===lifted?14:0);
        if(delta<=radius&&delta<distance){next=card;distance=delta;}
      }
    }
    if(scene){
      banner.toggleAttribute?.('data-resting',zoomed||!scene.height||scene.bottom<=middle-height/2||scene.top>=middle+height/2);
      const value=Math.max(-1,Math.min(1,depth)).toFixed(3);
      if(banner.style.getPropertyValue('--depth')!==value)banner.style.setProperty('--depth',value);
    }
    if(deck&&deck.style.getPropertyValue('--fan')!==String(spread))deck.style.setProperty('--fan',spread);
    if(next===lifted)return;
    if(lifted)lifted.dataset.homeLift='rest';
    if(next)next.dataset.homeLift='up';
    lifted=next;
  }
  function schedule(){
    if(watching&&frame===undefined)frame=requestAnimationFrame(measure);
  }
  function collect(){
    const game=hub.querySelector('.home-games > .home-game');
    if(game!==deck)deck?.style.removeProperty('--fan');
    deck=game;
    const current=mobile.matches?[...list.querySelectorAll(':scope > a.home-post-card'),...hub.querySelectorAll(features)]:[];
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
      banner?.setAttribute('data-forest','');
      if(banner)resized?.observe(banner);
      mobile.addEventListener('change',collect);
      changed.observe(list,{childList:true});
      changed.observe(hub,{childList:true,subtree:true});
      resized?.observe(list);
      resized?.observe(hub);
      collect();
    }else{
      banner?.removeAttribute('data-forest');
      banner?.removeAttribute('data-resting');
      banner?.style.removeProperty('--depth');
      mobile.removeEventListener('change',collect);
      deck?.style.removeProperty('--fan');
      deck=undefined;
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
