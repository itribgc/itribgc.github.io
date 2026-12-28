// Presentation only. All choices, including the suggested alternatives,
// still go through the normal server transaction when the member taps.
export function seatFeedback(root){
 let previous,change,retry;
 const full=new Map();
 function clear(){previous=change=retry=null;full.clear();}
 const reduce=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;
 function play(el,id,frames,since,duration){
  const elapsed=performance.now()-since;
  if(el?.animate&&elapsed<duration)el.animate(frames,{id,duration,delay:-elapsed,easing:'ease-out'});
 }
 function suggest(){
  if(!retry||reduce()||performance.now()-retry.since>=2200)return;
  const chairs=[...root.querySelectorAll('button.chair')];
  const same=b=>b.dataset.table===retry.table;
  const source=chairs.find(b=>same(b)&&b.dataset.seat===retry.seat)
    ||[...root.querySelectorAll('[data-auto]')].find(b=>b.dataset.auto===retry.table);
  if(!source)return;
  const origin=source.getBoundingClientRect();
  const options=chairs.filter(b=>!b.disabled&&!b.hasAttribute('data-release')&&!b.classList.contains('mine')&&
   (retry.seat?b!==source:!same(b))).map(b=>{
    const r=b.getBoundingClientRect();
    return {b,rank:same(b)?0:1,distance:Math.hypot(r.left-origin.left,r.top-origin.top)};
   }).sort((a,b)=>a.rank-b.rank||a.distance-b.distance);
  for(const {b} of options.slice(0,3)){
   play(b.querySelector('.seat-icon'),'seat-available',[
    {filter:'drop-shadow(0 0 1px white)'},
    {filter:'drop-shadow(0 0 2px #fff) drop-shadow(0 0 8px #31d6bb)',offset:.18},
    {filter:'drop-shadow(0 0 4px #77e4cc)',offset:.43},
    {filter:'drop-shadow(0 0 2px #fff) drop-shadow(0 0 8px #31d6bb)',offset:.66},
    {filter:'drop-shadow(0 0 1px white)'}
   ],retry.since,2200);
  }
 }
 function conflict(table,seat){
  if(!previous?.canChoose||reduce())return;
  retry={table,seat,since:performance.now()};
  suggest();
 }
 function draw(meeting,canChoose=true){
  if(!meeting||reduce()){clear();return;}
  if(!canChoose)retry=null;
  const now=performance.now(),rider=root.querySelector('[data-rider][aria-pressed=true]')?.dataset.rider;
  if(previous?.id!==meeting.id)clear();
  if(previous?.rider&&rider&&previous.rider!==rider){
   change={rider,since:now};retry=null;
  }
  if(change&&rider===change.rider&&now-change.since<670){
   for(const b of root.querySelectorAll('[data-rider]')){
    const to=b.dataset.rider===rider;
    const dx=(rider==='guest'?1:-1)*(to?-11:6);
    play(b,'seat-rider',to?[
      {transform:'translateX('+dx+'px) scale(.96)'},
      {transform:'translateX(2px) scale(1.025)',boxShadow:'0 0 0 3px #ffe19b,0 0 15px #e8bd63aa',offset:.42},
      {transform:'none'}
    ]:[{transform:'translateX('+dx+'px)'},{transform:'scale(.97)'},{transform:'none'}],change.since,670);
   }
  }
  const tables=new Map();
  for(const article of root.querySelectorAll('.seat-table')){
   const id=article.querySelector('[data-auto]').dataset.auto;
   const filled=article.hasAttribute('data-full');
   tables.set(id,filled);
   if(!filled){full.delete(id);continue;}
   if(previous?.tables.get(id)===false)full.set(id,now);
   if(!full.has(id))continue;
   play(article.querySelector('.tabletop'),'seat-table-full',[
     {boxShadow:'0 0 0 0 #ffe5a100'},
     {boxShadow:'inset 0 0 0 2px #ffda82,0 0 0 2px #ffdd8a,0 0 22px #eda43396',offset:.24},
     {boxShadow:'0 0 0 7px #ffc15100'}
   ],full.get(id),1150);
  }
  previous={id:meeting.id,tables,rider,canChoose};
  suggest();
 }
 return {draw,conflict,clear,chosen(){retry=null;}};
}
