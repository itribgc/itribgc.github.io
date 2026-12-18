import {recordAttendance} from './record.mjs?v=plan1';
import {registrations} from '../registrations/reports.mjs?v=plan1';
import {node,link,meetingInfo,roundUrl} from '../registrations/round-ui.mjs?v=plan1';

function pawn(){
  // A custom two-tone wooden meeple. Keep the control name in selectable text.
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
  svg.setAttribute('viewBox','0 0 48 48');
  svg.setAttribute('aria-hidden','true');
  const shape='M16 15a9 9 0 1 1 16 0l12 6q3 2 1 6l-2 3-10-3 6 13q1 4-3 4h-6l-6-9-6 9h-6q-4 0-3-4l6-13-10 3-2-3q-2-4 1-6Z';
  for(const [fill,y] of [['#844321',2],['#ffc867',0]]){
    const path=document.createElementNS(svg.namespaceURI,'path');
    path.setAttribute('d',shape);
    path.setAttribute('fill',fill);
    path.setAttribute('transform','translate(0 '+y+')');
    svg.append(path);
  }
  return svg;
}

export function checkinState(r,p,a,now=Date.now()){
  if(a)return ['已完成簽到',(a.reason==='本人簽到'?'已收到你的簽到紀錄。':'幹部已協助補簽。')+
    (a.awarded!=null?'':r.state==='archived'||r.state==='settling'?'正在結算。':'例會結束後才會累計出席並發放點數。')];
  if(!['open','closed'].includes(r.state))return ['簽到已結束','如有出席但未簽到，請聯繫幹部。'];
  if(!p)return ['尚未報名',r.state==='open'&&now<r.deadline.toMillis()?'請先完成本場例會報名。':'本場已截止報名，請聯繫幹部。'];
  if(!r.starts)return ['尚未開放簽到','幹部還未設定例會開始時間，設定後會在例會開始時開放簽到。'];
  if(now<r.starts.toMillis())return ['尚未開放簽到','例會開始後，這裡會自動開放簽到。'];
  return ['立即簽到','請於到場後簽到。下一場發布或本場封存後，請洽幹部補簽。',true];
}

// Follow the publisher's single current round. Never trust a sid from a link
// or fall back to an earlier round when this member has not registered.
export function watchCheckin({db,user,detail,say,error}){
  const head=db.collection('clubMeetingState').doc('current');
  let stopped=false,stopRound=()=>{},last=null;
  const fail=err=>{
    if(stopped)return;
    stopRound();
    last=null;
    const retry=node('button','重新載入');
    retry.type='button';
    retry.onclick=()=>location.reload();
    detail.replaceChildren(retry);
    say(error(err));
  };
  const unsub=head.onSnapshot({includeMetadataChanges:true},snap=>{
    if(stopped||snap.metadata.fromCache)return;
    const sid=snap.data()?.sid;
    if(last===sid)return;
    stopRound();
    last=sid;
    detail.replaceChildren();
    say('');
    if(!sid){detail.textContent='目前沒有已發布的例會。';return;}
    const ref=db.collection('clubMeetingRounds').doc(sid);
    let live=true,r,p,a,timer,saving=false,refreshing=0;
    const listeners=[];
    stopRound=()=>{
      live=false;
      clearTimeout(timer);
      listeners.forEach(stop=>stop());
      document.removeEventListener('visibilitychange',resume);
    };
    const abort=err=>{if(live)fail(err);};
    function draw(){
      if(!live||!r||p===undefined||a===undefined)return;
      clearTimeout(timer);
      detail.replaceChildren();
      const info=meetingInfo(detail,r,{p,a});
      const [label,tip,enabled]=checkinState(r,p,a);
      const button=node('button','','checkin-button');
      button.type='button';
      button.disabled=!enabled||saving;
      button.classList.toggle('checked-in',!!a);
      button.append(pawn(),node('span',saving&&!a?'簽到中…':label));
      info.append(button,node('small',tip,'checkin-help'));
      if(!p&&r.state==='open'&&Date.now()<r.deadline.toMillis()){
        info.append(link('前往例會報名',roundUrl('member',sid)));
      }
      button.onclick=async()=>{
        if(saving||!live||!enabled)return;
        saving=true;
        draw();
        try{
          const result=await recordAttendance(db,sid,user.uid,user.uid);
          if(!live)return;
          say(result==='duplicate'?'已完成簽到，無須重複操作。':'簽到成功！');
          // The live receipt is authoritative, including signs from another device.
          if(!a)a=(await ref.collection('arrivals').doc(user.uid).get({source:'server'})).data()||null;
        }catch(e){if(live)say(error(e));}
        finally{saving=false;draw();}
      };
      const now=Date.now();
      const next=[r.deadline.toMillis(),r.starts?.toMillis()].filter(t=>t>now).sort((a,b)=>a-b)[0];
      if(next)timer=setTimeout(draw,Math.min(2147483647,next-now+50));
    }
    async function loadPersonal(){
      const revision=++refreshing;
      try{
        const people=await registrations(firebase.app().options.projectId,user,sid,false);
        if(live&&revision===refreshing){p=people[0]||null;draw();}
      }catch(err){if(revision===refreshing)abort(err);}
    }
    function resume(){
      if(!document.hidden&&live){draw();loadPersonal();}
    }
    document.addEventListener('visibilitychange',resume);
    detail.textContent='正在確認本場報名資料…';
    listeners.push(ref.onSnapshot({includeMetadataChanges:true},snapshot=>{
      if(!live||snapshot.metadata.fromCache)return;
      if(!snapshot.exists){abort(Error('無法取得最新的例會。'));return;}
      r=snapshot.data();draw();
    },abort));
    listeners.push(ref.collection('arrivals').doc(user.uid).onSnapshot({includeMetadataChanges:true},snapshot=>{
      if(!live||snapshot.metadata.fromCache||snapshot.metadata.hasPendingWrites)return;
      a=snapshot.data()||null;draw();
    },abort));
    loadPersonal();
  },fail);
  return ()=>{stopped=true;unsub();stopRound();};
}
