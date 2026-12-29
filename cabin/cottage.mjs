// Transition between two previews without cloning images or changing the saved look.
export function stainedGlass(cover,old){
 if(!cover||!old||!cover.animate||matchMedia('(prefers-reduced-motion: reduce)').matches)return;
 const artwork=cover.querySelector('.nw-art');
 if(!artwork)return;
 const start=()=>{
  if(!cover.isConnected)return;
  const ns='http://www.w3.org/2000/svg',glass=document.createElementNS(ns,'svg');
  const cols=Math.max(5,Math.min(12,Math.round(cover.clientWidth/69)));
  glass.setAttribute('viewBox','0 0 '+cols*80+' 180');
  glass.setAttribute('preserveAspectRatio','none');
  glass.setAttribute('aria-hidden','true');
  glass.classList.add('nw-glass');
  const wash=artwork.style.backgroundColor;
  const solid=wash&&old.style.backgroundColor;
  const facets=[];
  for(let y=0;y<3;y++)for(let x=-1;x<cols;x++){
   const a=x*80+(y%2)*40,b=x*80+(1-y%2)*40,t=y*60;
   [[a,t,a+80,t,b,t+60],[a+80,t,b+80,t+60,b,t+60]].forEach((points,i)=>{
    const pane=document.createElementNS(ns,'polygon');
    pane.setAttribute('points',points.join(' '));
    pane.setAttribute('fill',wash||['#2e766f','#7f688a','#635842','#548e98'][(x+1+y+i)%4]);
    pane.setAttribute('fill-opacity',String(.68+(x+1+y*2+i)%4*.1));
    glass.append(pane);
    facets.push([pane,Math.round(54*Math.hypot(x-cols/2+.65,y-1)+(x+2*y+3*i+1)%3*37)]);
   });
  }
  for(const [pane,delay] of facets)pane.animate([
   {opacity:0,transform:'scaleX(.08) scaleY(.5)'},{opacity:1,transform:'scale(1)',offset:.74},{opacity:1,transform:'scale(1)'}
  ],{id:'night-glass',duration:510,delay,fill:'both',easing:'ease-out'});
  old.animate([{opacity:1},{opacity:1,offset:solid ? .63 : .32},{opacity:0}],{duration:850,fill:'forwards'});
  const fade=glass.animate([{opacity:1},{opacity:0}],{duration:340,delay:775,fill:'forwards'});
  fade.onfinish=fade.oncancel=()=>{glass.remove();old.remove();};
  old.hidden=false;
  old.after(glass);
 };
 old.setAttribute('aria-hidden','true');
 old.classList.add('nw-previous');
 artwork.after(old);
 if(artwork.tagName==='IMG'&&(!artwork.complete||!artwork.naturalWidth)){
  // A lazy custom background may fail before it even receives a src.
  // Do not let a stale preview obscure that loading error.
  const failed=()=>{clearTimeout(limit);old.remove();};
  const limit=setTimeout(failed,6000);
  artwork.addEventListener('load',()=>{clearTimeout(limit);if(old.isConnected)start();},{once:true});
  artwork.addEventListener('error',failed,{once:true});
 }else start();
}

// Draw only on built-in starter backgrounds. Never modify the selected artwork.
export function cottage(enter){
  return `<svg aria-hidden="true" focusable="false" viewBox="0 0 215 135" class="nw-lodge${enter?' nw-arrival':''}">
    <path d="M0 136Q38 111 99 112T215 121V136" fill="#11282c" opacity=".72"/>
    <g stroke="#16272b" stroke-linejoin="round" stroke-width="3">
      <path d="M115 76V50H126V76M112 44H129V51H112Z" fill="#965237"/>
      <path d="M55 83L82 57L110 81V116H55Z" fill="#ae6540"/>
      <path d="M108 82H148V116H108Z" fill="#724535"/>
      <path d="M82 50L125 60L154 87H106ZM46 87L81 50L116 87H103L82 66L58 87Z" fill="#28534e"/>
      <path d="M48 84L81 50L125 60L151 84M87 55L115 84" stroke="#94c8b2" fill="none" stroke-width="2"/>
      <path d="M58 93H105M58 101H105M58 109H105M111 96H146M111 108H146" stroke-width="1.5" opacity=".65"/>
      <path d="M73 116V90Q82 83 91 90V116Z" fill="#513129"/>
      <circle cx="86" cy="103" r="2" fill="#f7cb7e" stroke="none"/>
      <path class="nw-windows" d="M117 92H138V108H117ZM78 74H86V82H78Z" fill="#ffde8d" stroke-width="2"/>
      <path d="M127 92V108M117 100H138" stroke-width="2"/>
    </g>
    <path d="M72 117H93L120 135H32Z" fill="#829494" opacity=".45"/>
    <path fill="#10262c" d="M174 48L158 78H164L151 96H159L145 116H204L188 96H196L183 78H189ZM28 75L17 93H21L10 108H16L6 123H52L40 108H45L35 93H39Z"/>
    <g class="nw-smoke" stroke="#fff3d2" stroke-width="3.4" stroke-linecap="round" fill="none">
      <path pathLength="1" d="M120 40C119 27 136 37 132 25S141 17 152 12"/>
      <path pathLength="1" d="M121 40C131 32 138 39 138 29S158 26 162 15"/>
    </g>
  </svg>`;
}
