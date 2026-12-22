import {updateMeetingInfo} from './round-ui.mjs?v=paper1';

// "This week" is the last form actually published by the club, including a
// form whose registration window crosses Sunday. A future draft never wins.
export function openRegistration(r,now=Date.now()){
  return r?.state==='open' && r.opens.toMillis()<=now && now<r.deadline.toMillis();
}
export function watchRegistration({db,rounds,detail,active,say,error},render){
  const head=db.collection('clubMeetingState').doc('current');
  let live=true,stop=()=>{},generation=0,round=null,ref=null,timer,visibleForm=false;
  function clear(){
    clearTimeout(timer);++generation;detail.replaceChildren();
  }
  function fail(e){
    if(!live||!active())return;
    clear();round=null;say(error(e),true);
  }
  function schedule(){
    clearTimeout(timer);
    if(round?.state==='open'){
      const next=Date.now()<round.opens.toMillis()?round.opens.toMillis():round.deadline.toMillis();
      if(next>Date.now())timer=setTimeout(()=>{
        if(openRegistration(round)!==visibleForm)show();
        else schedule();
      },Math.min(2147000000,next-Date.now()+10));
    }
  }
  function show(){
    if(!live||!active())return;
    clear();
    schedule();
    visibleForm=openRegistration(round);
    if(!visibleForm){
      say('');detail.textContent='目前沒有例會可以報名';return;
    }
    const id=generation,current=()=>live&&active()&&generation===id&&openRegistration(round);
    render(round,ref,current,show).catch(e=>{if(current())fail(e);});
  }
  function visible(){
    if(!document.hidden&&live&&active()&&round&&openRegistration(round)!==visibleForm)show();
  }
  const off=head.onSnapshot({includeMetadataChanges:true},snap=>{
    if(!live||!active()||snap.metadata.fromCache||snap.metadata.hasPendingWrites)return;
    const sid=snap.data()?.sid;
    if(ref?.id===sid&&ref)return;
    stop();ref=null;round=null;clear();say('');
    if(!sid){show();return;}
    ref=rounds.doc(sid);
    stop=ref.onSnapshot({includeMetadataChanges:true},row=>{
      if(!live||!active()||ref?.id!==sid||row.metadata.fromCache||row.metadata.hasPendingWrites)return;
      const next=row.exists?{...row.data(),id:sid}:null;
      if(round&&next&&round.state===next.state&&round.opens.isEqual(next.opens)&&
        round.reward===next.reward&&visibleForm===openRegistration(next)){
        if(round.deadline.isEqual(next.deadline)&&round.title===next.title)return;
        // The submit handler also holds this object and must see the new deadline.
        Object.assign(round,next);
        schedule();
        if(visibleForm)updateMeetingInfo(detail.querySelector('.round-facts'),round);
        return;
      }
      round=next;show();
    },e=>{if(ref?.id===sid)fail(e);});
  },fail);
  document.addEventListener('visibilitychange',visible);
  return ()=>{live=false;off();stop();clear();document.removeEventListener('visibilitychange',visible);};
}
