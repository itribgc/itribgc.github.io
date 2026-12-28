import {canMove,completed} from '../assets/js/club-feedback.mjs?v=d1';

// Keep the actual contenteditable (including its undo stack and Range) while showing sanitized prose.
export function proofing(surface,editor,session){
  const {paper,remember,focusPaper}=surface;
  const tools=editor.querySelector('.press-tools');
  let current=null;
  function leave(focus=true){
    if(!current)return;
    const {proof,reset,top,inside,display,fold}=current;
    current=null;
    fold?.cancel();
    proof.hidden=true;proof.style.display='none';reset();
    editor.hidden=false;editor.style.display=display;
    if(!focus||!session.active())return;
    focusPaper();
    paper.scrollTop=inside;
    scrollTo({top,behavior:'instant'});
    const range=getSelection();
    const cursor=range?.rangeCount?range.getRangeAt(0).getBoundingClientRect():null;
    const pos=cursor?.height?cursor:paper.getBoundingClientRect();
    if(pos.top<85||pos.top>innerHeight-60)scrollBy({top:pos.top-innerHeight*.45,behavior:'instant'});
    if(canMove()){
      tools.animate([{opacity:0,clipPath:'inset(0 0 100%)'},{opacity:1,clipPath:'inset(0)'}],
        {id:'write-tools',duration:230,easing:'ease-out'});
    }
  }
  async function show(proof,back,reset){
    if(current||!session.active())return;
    remember();
    const state=current={proof,reset,top:scrollY,inside:paper.scrollTop,display:editor.style.display};
    back.onclick=()=>leave();
    if(canMove()){
      const fold=state.fold=tools.animate([
        {height:tools.offsetHeight+'px',overflow:'hidden'},
        {height:'0px',paddingBlock:'0',opacity:0,overflow:'hidden'}
      ],{id:'read-tools',duration:180,easing:'ease-in-out',fill:'forwards'});
      await completed(fold,260);
      if(state!==current)return;
      if(!session.active()){leave(false);return;}
    }
    editor.hidden=true;editor.style.display='none';
    state.fold?.cancel();
    proof.hidden=false;proof.style.display='block';
    back.focus({preventScroll:true});
    const diff=proof.getBoundingClientRect().top-Math.min(116,innerHeight*.25);
    if(diff<0||diff>innerHeight*.22)scrollBy({top:diff,behavior:'instant'});
    if(canMove())proof.animate([{opacity:.22,transform:'translateY(9px)'},{opacity:1,transform:'translateY(0)'}],
      {id:'read-proof',duration:240,easing:'ease-out'});
  }
  return {show,leave,open:()=>!!current};
}
