// Visual feedback for staff workflows. Never use animation events to initiate a write.
export function canMove(){
  return !document.hidden&&typeof Element.prototype.animate==='function'&&
    !matchMedia('(prefers-reduced-motion: reduce)').matches;
}
const ease='cubic-bezier(.2,.78,.2,1)';

// An animation can be interrupted by changing the OS setting, navigating or hiding the tab.
export function completed(animation,limit){
  return new Promise(resolve=>{
    const finish=()=>{
      clearTimeout(timer);
      document.removeEventListener('visibilitychange',finish);
      resolve();
    };
    const timer=setTimeout(finish,limit);
    document.addEventListener('visibilitychange',finish,{once:true});
    animation.finished.then(finish,finish);
  });
}

const cues=new WeakMap();
export async function savedCue(button){
  if(!button?.isConnected||!canMove()||!button.getClientRects().length)return;
  cues.get(button)?.();
  // Keep the accessible name, hit target, width and the original button listener.
  const mark=document.createElement('span'),original=button.style.position;
  mark.setAttribute('aria-hidden','true');
  mark.style.cssText='position:absolute;inset:0;display:grid;place-items:center;pointer-events:none;background:#176354;color:#fff;border-radius:inherit;font:bold 1.16rem/1 system-ui,sans-serif;z-index:1';
  mark.textContent='✓';
  if(getComputedStyle(button).position==='static')button.style.position='relative';
  button.append(mark);
  const clear=()=>{
    if(cues.get(button)!==clear)return;
    cues.delete(button);mark.remove();button.style.position=original;
  };
  cues.set(button,clear);
  try{
    const cue=mark.animate([{opacity:0,transform:'scale(.91)'},{opacity:1,transform:'none',offset:.18},
      {opacity:1,offset:.8},{opacity:0}],{id:'staff-saved',duration:670,easing:'ease-out'});
    await completed(cue,800);
  }catch{
    // A visual failure must not turn a confirmed write into an error or prompt a retry.
  }finally{clear();}
}

export function expandFields(pairs){
  if(!canMove())return;
  for(const [input,from] of pairs){
    if(!input||!from?.width)continue;
    const to=input.getBoundingClientRect();
    if(!to.width||to.top>=innerHeight||to.bottom<=0)continue;
    const dy=Math.max(-60,Math.min(60,from.top-to.top));
    input.animate([
      {transform:'translateY('+dy+'px)',clipPath:'inset(0 9% 24% 0 round 7px)',opacity:.55},
      {transform:'translate(0,0)',clipPath:'inset(0 -5px -5px -5px round 7px)',opacity:1}
    ],{id:'staff-field',duration:260,easing:ease});
  }
}

// Keep identity off the DOM. Never clone a row, its private text or its interactive controls.
const identity=new WeakMap(),runs=new WeakMap();
export function rosterRow(row,item){
  identity.set(row,item);
  return row;
}
export function stopFilter(list){
  const old=runs.get(list);
  if(old)for(const animation of old)animation.cancel();
  runs.delete(list);
}
export function filterRows(list,accept,draw){
  stopFilter(list);
  if(!canMove()||!list.isConnected||!list.getClientRects().length){draw();return;}
  const before=new Map(),out=[],first=list.firstElementChild,animations=[];
  runs.set(list,animations);
  for(const row of list.children){
    const item=identity.get(row);
    if(!item)continue;
    const rect=row.getBoundingClientRect();
    if(accept(item))before.set(item.uid,rect);
    else if(rect.bottom>0&&rect.top<innerHeight)out.push(row);
  }
  function reorder(){
    if(runs.get(list)!==animations)return;
    if(!list.isConnected||first!==list.firstElementChild){stopFilter(list);return;}
    draw();
    if(!canMove()){runs.delete(list);return;}
    for(const row of list.children){
      const item=identity.get(row);
      if(!item)continue;
      const rect=row.getBoundingClientRect(),old=before.get(item.uid);
      if(rect.bottom<0||rect.top>innerHeight)continue;
      const dx=old?old.left-rect.left:0,dy=old?old.top-rect.top:7;
      if(old&&Math.hypot(dx,dy)<1)continue;
      animations.push(row.animate([
        {transform:'translate('+dx+'px,'+dy+'px)',opacity:old?1:0},
        {transform:'translate(0,0)',opacity:1}
      ],{id:'staff-row-move',duration:295,easing:ease}));
    }
    Promise.allSettled(animations.map(a=>a.finished)).then(()=>{
      if(runs.get(list)===animations)runs.delete(list);
    });
  }
  if(!out.length){reorder();return;}
  for(const row of out)animations.push(row.animate([{opacity:1,pointerEvents:'none'},{opacity:0,pointerEvents:'none'}],
    {id:'staff-row-out',duration:105,easing:'ease-in'}));
  Promise.all(animations.map(a=>completed(a,160))).then(reorder);
}
