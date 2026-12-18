import {recordAttendance} from './record.mjs?v=plan1';
import {node,link,block,optionList,searchBox,roundUrl} from '../registrations/round-ui.mjs?v=plan1';
import {time,report,download} from '../registrations/reports.mjs?v=plan1';

export function canMakeUp(r,m){
  return !m.arrival&&m.access==='本場範圍'&&['open','closed','archived'].includes(r.state)
    &&!!r.starts&&Date.now()>=r.starts.toMillis();
}

// Shared by the live roster and the full results list. Only submit from an
// explicit reason form, never from a single tap on a name.
export function makeUpForm(parent,{db,r,user,say,error,active}){
  const form=node('form','','makeup-form');
  const heading=node('strong'),note=node('small'),reason=node('input');
  reason.required=true;reason.maxLength=200;
  reason.placeholder='例如 已向桌長確認本人到場';
  const label=node('label','補簽原因');
  label.append(reason);
  const submit=node('button','確認補簽','primary-action'),cancel=node('button','取消');
  cancel.type='button';submit.type='submit';
  const actions=node('div','','round-controls'),message=node('span','','form-error');
  message.setAttribute('role','alert');
  actions.append(submit,cancel);
  form.append(heading,note,label,actions,message);
  form.hidden=true;
  parent.append(form);
  let target=null;
  cancel.onclick=()=>{form.hidden=true;target=null;};
  form.onsubmit=async ev=>{
    ev.preventDefault();
    if(!target||submit.disabled||!active())return;
    const value=reason.value.trim();
    if(!value||value==='本人簽到'){message.textContent='請填寫實際補簽原因。';reason.focus();return;}
    submit.disabled=cancel.disabled=true;
    try{
      const result=await recordAttendance(db,r.id,target.uid,user.uid,value);
      if(!active())return;
      form.hidden=true;target=null;
      say(result==='duplicate'?'這位社員已簽到。':result==='queued'?'補簽成功，排程將只補算這位社員的出席與點數。':'補簽成功，封存時一併結算。');
    }catch(err){if(active())message.textContent=error(err);}
    finally{submit.disabled=cancel.disabled=false;}
  };
  return {
    open(m){
      if(submit.disabled)return;
      target=m;
      heading.textContent='替「'+m.name+'」補簽';
      note.textContent=r.title+' · '+(r.state==='archived'?'本場已封存。補簽後將補計一次出席，並依原場次設定補發點數。':'本場將在封存時結算。');
      form.hidden=false;message.textContent=reason.value='';
      reason.focus();form.scrollIntoView({block:'nearest'});
    },
    sync(signed){
      if(target&&signed.has(target.uid)&&!submit.disabled){
        cancel.onclick();say('已收到這位社員的簽到紀錄。');
      }
    }
  };
}

export function watchBoard(ctx){
  const {ref,r,detail,members,say,error,active}=ctx;
  const panel=block(detail,'即時簽到看板','roll-board');
  const counts=node('p','','roll-counts');
  counts.setAttribute('aria-live','polite');
  const progress=node('progress');
  progress.setAttribute('aria-label','報名社員簽到進度');
  const sync=node('small','正在連線…','sync-state');
  const controls=node('div','','round-controls');
  const search=searchBox('搜尋報名姓名');
  const filter=optionList('篩選簽到狀況',['全部狀態','未簽到','已簽到','幹部補簽']);
  controls.append(search,filter);
  const grid=node('ul','','roll-grid');
  grid.setAttribute('aria-label','本場報名社員簽到狀況');
  const csv=node('button','匯出簽到名單 CSV');
  csv.type='button';csv.disabled=true;
  const foot=node('div','','round-controls');
  foot.append(csv);
  if(!r.deletedAt)foot.append(link('查看報名結果',roundUrl('admin',r.id)));
  panel.append(counts,progress,sync,controls);
  const makeup=makeUpForm(panel,ctx);
  panel.append(grid,foot);
  let people,signed,all,timer,failed=false;
  const ready={participants:false,arrivals:false};
  function draw(){
    if(!active())return;
    const current=ready.participants&&ready.arrivals&&!failed;
    sync.textContent=failed?'同步中斷，請更新場次。':current?'● 即時同步中':'連線確認中，名單可能尚未更新。';
    csv.disabled=!current;
    if(!people||!signed)return;
    makeup.sync(signed);
    all=report(members,r.state==='cancelled'?[...signed.keys()].map(uid=>({uid})):people,signed);
    const total=all.registered.length,count=all.registered.filter(m=>m.arrival).length;
    counts.replaceChildren(node('span',(r.state==='cancelled'?'保留紀錄 ':'已報名 ')+total+' 人'),node('strong','已簽到 '+count+' 人','arrived-label'),
      node('strong','未簽到 '+(total-count)+' 人','waiting-label'));
    progress.max=total||1;progress.value=count;
    grid.replaceChildren();
    const term=search.value.trim().toLowerCase();
    for(const m of all.registered){
      const a=m.arrival;
      if(!m.name.toLowerCase().includes(term)||!['全部狀態',m.method,a?'已簽到':'未簽到'].includes(filter.value))continue;
      const li=node('li','',a?'roll-in':'roll-out');
      const state=a?m.method==='幹部補簽'?'✓ 已補簽':'✓ 已簽到':'○ 未簽到';
      li.append(node('strong',m.name),node('span',state));
      if(a){
        li.append(node('small',time(a.at).slice(5,16)));
        if(r.state==='archived'&&!a.settledAt)li.append(node('small','等待補算'));
      }else if(canMakeUp(r,m)){
        const action=node('button','補簽');
        action.type='button';action.disabled=!current;
        action.setAttribute('aria-label','替'+m.name+'補簽');
        action.onclick=()=>makeup.open(m);
        li.append(action);
      }else if(m.access!=='本場範圍')li.append(node('small',m.access));
      grid.append(li);
    }
    if(!grid.children.length)grid.append(node('li',total?'沒有符合條件的社員。':'目前尚無社員報名。','roll-empty'));
    clearTimeout(timer);
    const delay=r.starts?.toMillis()-Date.now();
    if(delay>0)timer=setTimeout(draw,Math.min(delay+50,2147483647));
  }
  filter.onchange=search.oninput=draw;
  csv.onclick=()=>{if(all&&active())download(r,all,'簽到名單');};
  const listeners=['participants','arrivals'].map(collection=>
    ref.collection(collection).onSnapshot({includeMetadataChanges:true},snap=>{
      if(!active()||snap.metadata.hasPendingWrites)return;
      ready[collection]=!snap.metadata.fromCache;
      if(ready[collection]){
        if(collection==='participants')people=snap.docs.map(doc=>({uid:doc.id}));
        else signed=new Map(snap.docs.map(doc=>[doc.id,doc.data()]));
      }
      draw();
    },err=>{
      if(!active())return;
      failed=true;
      if(err.code==='permission-denied')detail.replaceChildren();
      draw();say(error(err));
    }));
  return ()=>{clearTimeout(timer);listeners.forEach(stop=>stop());};
}
