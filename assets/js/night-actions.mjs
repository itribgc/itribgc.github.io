import {canMove} from './club-feedback.mjs?v=d1';

// Staff-only artwork. No content, controls, requests or writes are delegated to these cues.
const ease='cubic-bezier(.22,.68,.22,1)';
function art(kind,box,paths){
  const node=document.createElement('span');
  node.className='night-action night-'+kind;
  node.setAttribute('aria-hidden','true');
  node.style.cssText='display:block;pointer-events:none;user-select:none;line-height:0';
  node.innerHTML='<svg xmlns="http://www.w3.org/2000/svg" focusable="false" viewBox="'+box+
    '" style="display:block;width:100%;height:100%;overflow:visible" stroke-linecap="round" stroke-linejoin="round">'+paths+'</svg>';
  return node;
}
function at(node,x,y,width,height){
  Object.assign(node.style,{position:'fixed',left:x+'px',top:y+'px',width:width+'px',height:height+'px',zIndex:1500});
  document.body.append(node);
}
function animate(node,id,frames,duration,delay=0,easing=ease){
  node.animate(frames,{id:'night-'+id,duration,delay,easing,fill:'both'});
}
const visible=r=>r.width>0&&r.height>0&&r.bottom>0&&r.top<innerHeight&&r.right>0&&r.left<innerWidth;
const move=(x,y)=>'translate('+x+'px,'+y+'px)';

// Only a Range is measured. Never insert formatting nodes into the rich editor or
// change the selection, undo stack or posted text. A textarea needs a measuring box.
function inkBounds(input,{start,length}){
  if(!Number.isInteger(start)||start<2||!Number.isInteger(length)||length<1||length>20)return [];
  let mirror;
  try{
    let node;
    if(input instanceof HTMLTextAreaElement){
      const style=getComputedStyle(input),r=input.getBoundingClientRect();
      mirror=document.createElement('div');
      mirror.setAttribute('aria-hidden','true');
      mirror.style.cssText='position:fixed;visibility:hidden;pointer-events:none;box-sizing:border-box;margin:0;border:0;overflow:hidden;';
      for(const key of ['font','letterSpacing','wordSpacing','lineHeight','tabSize','textIndent','textAlign','direction',
        'textTransform','whiteSpace','overflowWrap','wordBreak','padding','fontKerning','fontVariant','lineBreak']){
        mirror.style[key]=style[key];
      }
      Object.assign(mirror.style,{left:(r.left+input.clientLeft)+'px',top:(r.top+input.clientTop)+'px',
        width:input.clientWidth+'px',height:input.clientHeight+'px'});
      node=document.createTextNode(input.value);
      mirror.append(node);
      document.body.append(mirror);
      mirror.scrollTop=input.scrollTop;mirror.scrollLeft=input.scrollLeft;
    }else{
      const caret=window.getSelection();
      node=caret?.anchorNode;
      if(!caret?.isCollapsed||node?.nodeType!==3||!input.contains(node))return [];
      // insertText can split a formatted text node or use a nonbreaking trailing space.
      const end=caret.anchorOffset;
      start=end-length-(/[\s\u00a0]/u.test(node.data[end-1])?2:1);
    }
    if(start<2||node.data.slice(start-2,start)!=='@【'||node.data[start+length]!=='】')return [];
    const range=document.createRange();
    range.setStart(node,start);range.setEnd(node,start+length);
    const clip=input.getBoundingClientRect();
    // WebKit's setRangeText does not always scroll the new caret into view.
    // Reveal just this insertion within the field, leaving the page and caret alone.
    if(mirror&&input.selectionStart===start+length+2){
      const end=range.getBoundingClientRect();
      const dy=end.bottom>clip.bottom-5?Math.ceil(end.bottom-clip.bottom+7):
        end.top<clip.top+5?Math.floor(end.top-clip.top-7):0;
      if(dy){input.scrollTop+=dy;mirror.scrollTop=input.scrollTop;}
    }
    return Array.from(range.getClientRects()).filter(r=>visible(r)&&r.top>=clip.top-1&&r.bottom<=clip.bottom+1);
  }finally{mirror?.remove();}
}
function circleName(input,detail,keep){
  for(const r of inkBounds(input,detail)){
    const ink=art('ink','0 0 100 38',
      '<path d="M75 5C42-2 1 4 2 21C3 40 94 41 98 19C101 5 56 1 24 8" stroke="currentColor" stroke-width="2" vector-effect="non-scaling-stroke" pathLength="1" fill="none"/>');
    ink.firstChild.setAttribute('preserveAspectRatio','none');
    ink.style.color=document.body.classList.contains('dark-mode')?'#f8c271':'#ab591a';
    keep(ink);
    at(ink,r.left-6,r.top-4,r.width+12,r.height+8);
    const line=ink.querySelector('path');
    line.setAttribute('stroke-dasharray','1');
    animate(line,'circle-name',[{strokeDashoffset:'1'},{strokeDashoffset:'0'}],470);
    animate(ink,'ink-dry',[{opacity:1},{opacity:1,offset:.68},{opacity:0}],1020);
  }
}

function postLetter(button,keep){
  const r=button.getBoundingClientRect();
  if(!visible(r))return;
  const icon=art('submission','0 0 128 46',
    '<rect x="0" y="0" width="128" height="46" rx="8" fill="#164846"/>'+
    '<path d="M83 40H120M101 31V40" stroke="#b77549" stroke-width="4"/>'+
    '<path d="M84 33V18Q84 7 95 7H106Q117 7 117 18V33Z" fill="#39847c" stroke="#0d2428" stroke-width="1.7"/>'+
    '<path d="M89 17H107" stroke="#092329" stroke-width="4"/>'+
    '<path d="M90 20H106" stroke="#efbd70"/>'+
    '<g class="flag"><path d="M114 22V3" stroke="#e6b160" stroke-width="2.3"/><path d="M114 2H125L122 6L125 10H114Z" fill="#ff8358"/><circle cx="114" cy="22" r="3" fill="#ffca79"/></g>'+
    '<g class="paper"><rect x="11" y="5" width="27" height="35" rx="2" fill="#fde8b6"/><path d="M17 14H32M17 20H32M17 26H27" stroke="#a4683a" stroke-width="2"/></g>'+
    '<g class="letter"><rect x="6" y="12" width="36" height="23" rx="2" fill="#fff0c3"/><path d="M7 13L24 26L41 13" fill="#edc581" stroke="#925631"/><circle cx="24" cy="25" r="3.7" fill="#b74732"/></g>');
  keep(icon);
  at(icon,r.left,r.top,r.width,r.height);
  icon.style.background='#164846';icon.style.borderRadius=getComputedStyle(button).borderRadius;
  for(const el of icon.querySelectorAll('g'))Object.assign(el.style,{transformBox:'fill-box',transformOrigin:'center'});
  const flag=icon.querySelector('.flag');flag.style.transformOrigin='3px 20px';
  animate(icon.querySelector('.paper'),'fold-letter',[
    {transform:'rotate(-7deg)'},{transform:'rotateX(55deg) scaleY(.64)',opacity:1,offset:.7},
    {transform:'rotateX(80deg)',opacity:0}],260);
  animate(icon.querySelector('.letter'),'post-letter',[
    {transform:'scaleY(.05)',opacity:0},{transform:'scaleY(1)',opacity:1,offset:.18},
    {transform:'translate(33px,-10px) rotate(-9deg) scale(.83)',offset:.56},
    {transform:'translate(74px,-6px) scale(.51,.14)',opacity:1,offset:.93},
    {transform:'translate(74px,-6px) scale(.45,.01)',opacity:0}],455,168,'ease-in-out');
  animate(flag,'review-flag',[{transform:'rotate(148deg)'},{transform:'rotate(-6deg)',offset:.73},{transform:'rotate(0deg)'}],205,565);
  animate(icon,'stamp',[{opacity:0},{opacity:1,offset:.06},{opacity:1,offset:.91},{opacity:0}],880);
}

function hop(previous,input,keep){
  const to=input.getBoundingClientRect();
  if(!visible(to))return;
  const from=previous?.isConnected&&previous!==input?previous.getBoundingClientRect():null;
  const short=from&&visible(from)&&Math.abs(from.top-to.top)<360;
  const dx=short?from.left-to.left:0,dy=short?from.top-to.top:-14;
  const pawn=art('meeple','0 0 32 32',
    '<ellipse cx="16" cy="28.5" rx="11" ry="2.5" fill="#432617" opacity=".25"/>'+
    '<g><path d="M11 10C8 0 24 0 21 10L29 15L27 20L22 18L26 28H18L16 23L14 28H6L10 18L5 20L3 15Z" fill="#cd7733" stroke="#61381d" stroke-width="2"/>'+
    '<path d="M11 8C11 1 21 1 21 8L20 10L28 15L26 17L19 14L23 25H19L16 20L13 25H9L13 14L6 17L4 15L12 10Z" fill="#f7ba64"/>'+
    '<path d="M14 6Q16 4 18 6M7 14L12 11" fill="none" stroke="#fff0b7" stroke-width="1.8"/></g>');
  keep(pawn);
  at(pawn,to.left+to.width/2-14,to.top+to.height/2-14,28,28);
  const wood=pawn.querySelector('g');wood.style.transformOrigin='16px 28px';
  animate(pawn,'answer-hop',[{transform:move(dx,dy)},{transform:move(0,0)}],415,0,'ease-in-out');
  animate(wood,'answer-arc',[{transform:'scale(1.12,.84)'},
    {transform:'translate(4px,-16px) rotate(14deg) scale(1.1)',offset:.36},
    {transform:'scale(1.13,.83)',offset:.77},{transform:'translateY(-2px) scale(.95,1.06)',offset:.89},
    {transform:'none'}],530,0,'ease-in-out');
  animate(pawn,'land',[{opacity:1},{opacity:1,offset:.71},{opacity:0}],840);
}

function foldLedger(button,keep){
  // The native save/share picker keeps its original synchronous click handler.
  const icon=art('ledger','0 0 36 36',
    '<g class="strips">'+[0,1,2,3].map(i=>'<path d="M2 '+(4+7*i)+'h32v7H2Z" fill="'+(i%2?'#d2e5d9':'#fff1c5')+'" stroke="#36615c"/>'+
      '<path d="M12 '+(4+7*i)+'v7m11 0v-7" stroke="#36615c"/>').join('')+'</g>'+
    '<g class="file"><path d="M7 2H22L30 10V34H7Z" fill="#ffebbc" stroke="#563b20" stroke-width="1.6"/><path d="M22 2V10H30" fill="#d89949" stroke="#563b20"/>'+
    '<path d="M11 15H26V28H11ZM11 21H26M17 15V28" fill="none" stroke="#23786d" stroke-width="2"/></g>');
  keep(icon);
  icon.style.cssText+=';display:inline-block;vertical-align:middle;width:1.4em;height:1.4em;margin-right:.36em';
  button.prepend(icon);
  Array.from(icon.querySelectorAll('.strips path')).forEach((line,i)=>{
    const j=Math.floor(i/2);
    line.style.transformOrigin='18px '+(7.5+7*j)+'px';
    animate(line,'fold-row',[{transform:'none'},{transform:move(0,(1.5-j)*3.5)+' rotateX('+(j%2?65:-65)+'deg)',offset:.5},
      {transform:move(0,(1.5-j)*7)}],410,Math.abs(1.5-j)*55,'ease-in-out');
  });
  const strips=icon.querySelector('.strips'),file=icon.querySelector('.file');
  strips.style.transformOrigin=file.style.transformOrigin='18px 18px';
  animate(strips,'fold-ledger',[{transform:'none',opacity:1},{transform:'scaleX(.4)',opacity:0}],200,350);
  animate(file,'ledger-file',[{transform:'scale(.55,.15)',opacity:0},{transform:'scale(1.06)',opacity:1,offset:.65},{transform:'none',opacity:1}],350,435);
}

export function nightActions(main,signal){
  const opt={signal},answers=new WeakMap(),running=new Map();
  function clear(key){
    const run=running.get(key);
    if(!run)return;
    clearTimeout(run.timer);
    for(const node of run.nodes)node.remove();
    running.delete(key);
  }
  function reset(){for(const key of running.keys())clear(key);}
  function show(key,render,ms){
    clear(key);
    if(signal.aborted||!canMove())return;
    const run={nodes:[]};
    running.set(key,run);
    try{
      render(node=>run.nodes.push(node));
      // The file icon can stay on the button. Release our reference so the
      // completed export and its rows can be reclaimed as soon as it goes away.
      run.timer=setTimeout(()=>ms?clear(key):running.delete(key),ms||885);
    }catch{clear(key);}
  }
  const dismiss=()=>{clear('name');clear('post');clear('hop');};
  signal.addEventListener('abort',reset,{once:true});
  document.addEventListener('visibilitychange',dismiss,opt);
  matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change',reset,opt);
  window.addEventListener('scroll',event=>{
    const ink=running.get('name');
    if(ink?.field===event.target&&ink.top===event.target.scrollTop)return;
    dismiss();
  },{signal,capture:true,passive:true});
  window.addEventListener('resize',dismiss,opt);
  main.addEventListener('bgc-mention-inserted',e=>show('name',keep=>{
    circleName(e.target,e.detail,keep);
    Object.assign(running.get('name'),{field:e.target,top:e.target.scrollTop});
  },1060),opt);
  main.addEventListener('bgc-review-submitted',e=>show('post',keep=>postLetter(e.target,keep),890),opt);
  main.addEventListener('bgc-ledger-ready',e=>show('csv',keep=>foldLedger(e.target,keep)),opt);
  main.addEventListener('input',()=>clear('name'),opt);
  const surveys=main.querySelector('#activity-surveys');
  if(!surveys)return;
  function before(event){
    const group=event.target.closest('.sv-choices');
    if(group)answers.set(group,group.querySelector('input[type=radio]:checked'));
  }
  for(const type of ['pointerdown','keydown'])surveys.addEventListener(type,before,{signal,capture:true});
  surveys.addEventListener('change',e=>{
    const input=e.target,group=input.closest('.sv-choices');
    if(!group||!input.matches('.sv-choice input[type=radio]:checked'))return;
    const previous=answers.get(group);
    answers.set(group,input);
    show('hop',keep=>hop(previous,input,keep),875);
  },opt);
  surveys.addEventListener('click',e=>{
    if(e.target.closest('[data-clear]')){
      answers.delete(e.target.closest('fieldset').querySelector('.sv-choices'));
      clear('hop');
    }
  },opt);
}
