import {node,block,link,roundUrl,optionList,searchBox} from './round-ui.mjs?v=plan1';
import {time,report,download} from './reports.mjs?v=g1';
import {guestStatus,guestApproved,reviewGuest} from './guest.mjs?v=seats1';
import {choiceLabel,choices,sources} from './survey.mjs';
import {showResponse} from './survey-form.mjs?v=g1';
import {canMakeUp,makeUpForm} from '../attendance/board.mjs';

export function results(ctx,entries){
  const {r,detail,ref,members,active,say,button,error,readMembers,readPeople}=ctx;
  let people=entries,signed=new Map(),revision=0,connected=false;
  const roster=block(detail,'報名結果'),counts=node('p','','roll-counts');
  const controls=node('div','','round-controls');
  const filter=optionList('篩選簽到狀況',['全部狀態','未簽到','已簽到','幹部補簽']);
  const choice=optionList('篩選開桌意願',['全部意願',...Object.values(choices)]);
  const search=searchBox('搜尋社員、朋友或桌遊'),ul=node('ul','','round-people');
  const review=optionList('篩選攜伴狀態',['全部攜伴狀態','有攜伴申請','姓名待補','待審核','已同意','已拒絕']);
  const names=new Map();
  controls.append(search,choice,filter,review);
  const totals=node('div','','survey-totals'),seats=node('div','','survey-totals');
  const exports=node('div','','round-controls');
  roster.append(counts,totals,seats,controls,exports);
  const makeup=makeUpForm(roster,ctx);
  roster.append(ul);
  const unregistered=node('details','','round-tools'),summary=node('summary','未報名社員');
  const missingList=node('ul','','missing-list');
  const scope=optionList('未報名範圍',['本場範圍','尚未開放','全部有效社員']);
  const findMissing=searchBox('搜尋未報名社員姓名');
  const missingTools=node('div','','round-controls');
  missingTools.append(scope,findMissing);
  unregistered.append(summary,node('small','依目前啟用的社員名單比對，已停用帳號不列入。歷屆場次也使用目前名單。'),missingTools,
    node('small','依上方範圍匯出，不受姓名搜尋影響。'),missingList);
  detail.append(unregistered);
  const byScope=rows=>rows.filter(m=>scope.value==='全部有效社員'||m.eligible===(scope.value==='本場範圍'));
  const receipts=snap=>new Map(snap.docs.map(d=>[d.id,d.data()]));
  function exportButton(kind){
    return button('匯出'+kind+' CSV',async()=>{
      const [profiles,participants,arrivals,latest]=await Promise.all([readMembers(),readPeople(),
        ref.collection('arrivals').get({source:'server'}),ref.get({source:'server'})]);
      if(!active())return;
      const data=report(profiles,participants,receipts(arrivals));
      if(kind==='未報名社員')data.missing=byScope(data.missing);
      download(latest.data(),data,kind);
      say('已匯出'+kind+'，共 '+(kind==='未報名社員'?data.missing:data.registered).length+' 人。');
    });
  }
  exports.append(exportButton('報名結果'),exportButton('簽到名單'),link('即時簽到看板',roundUrl('overview',r.id)),
    node('small','匯出本場全部報名者，不受搜尋與篩選影響。時間採臺灣時間。'));
  missingTools.append(exportButton('未報名社員'));
  function actions(body,m){
    if(!m.guest)return;
    if(m.guestDecision?.at)body.append(node('small','審核時間 '+time(m.guestDecision.at)));
    if(!['open','closed'].includes(r.state)||r.deletedAt)return;
    const row=node('div','','guest-review');
    let name;
    if(!m.guestName){
      const label=node('label','朋友姓名（可代補）');
      name=node('input');name.type='text';name.maxLength=50;name.autocomplete='off';
      name.placeholder='確認姓名後可同意';name.value=names.get(m.uid)||'';
      name.oninput=()=>names.set(m.uid,name.value);
      label.append(name);row.append(label);
    }
    const decide=approve=>async()=>{
      if(!active())return;
      const who=m.name+' 的朋友'+(m.guestName?'「'+m.guestName+'」':'');
      if(approve&&name&&!name.value.trim()){name.focus();throw Error('請先確認並填寫朋友姓名。');}
      if(!approve&&!confirm('確定拒絕'+who+'的攜伴申請？'+(guestApproved(m)?'若朋友已選位，將一併釋出該席。':'')+'社員本人的報名與座位不受影響。'))return;
      await reviewGuest(ctx,m,approve,name?.value);
      names.delete(m.uid);
      if(active())say(approve?'已同意攜伴，所需座位增加 1 席。':'已拒絕攜伴，保留社員本人的報名。');
    };
    if(!guestApproved(m)){
      const accept=button('同意攜伴',decide(true));accept.className='guest-accept';row.append(accept);
    }
    if(m.guestDecision?.status!=='rejected'){
      const deny=button('拒絕攜伴',decide(false));deny.className='guest-deny';row.append(deny);
    }
    body.append(row);
  }
  function draw(){
    if(!active()||!connected)return;
    makeup.sync(signed);
    const {registered,missing}=report(members,people,signed);
    const checked=registered.filter(m=>m.arrival).length,pending=missing.filter(m=>m.eligible).length;
    counts.replaceChildren(node('span','已報名 '+registered.length+' 人'),node('span','已簽到 '+checked+' 人'),
      node('span','未簽到 '+(registered.length-checked)+' 人'));
    const willing=registered.filter(m=>m.choice==='主動開桌'||m.choice==='需要時可協助').length;
    totals.replaceChildren(node('strong','有開桌意願 '+willing+' 人'),
      ...Object.entries(choices).map(([value,title])=>
        node('span',title+' '+registered.filter(m=>m.choice===value).length+' 人')));
    const guests=registered.filter(m=>m.guest);
    const approved=guests.filter(guestApproved).length;
    seats.replaceChildren(node('strong','所需座位 '+(registered.length+approved)+' 席'),
      node('small','社員 '+registered.length+' 人 ＋ 核准攜伴 '+approved+' 人'));
    if(guests.length){
      for(const status of ['姓名待補','待審核','已同意','已拒絕']){
        const n=guests.filter(m=>guestStatus(m)===status).length;
        if(n)seats.append(node('span','攜伴'+status+' '+n+' 人'));
      }
    }
    summary.textContent='未報名社員 · 本場 '+pending+' 人（尚未開放 '+(missing.length-pending)+' 人）';
    missingList.replaceChildren();
    for(const m of byScope(missing)){
      if(m.name.includes(findMissing.value.trim()))missingList.append(node('li',m.name+(m.eligible?'':' · 尚未開放')));
    }
    if(!missingList.children.length)missingList.append(node('li','沒有符合條件的未報名社員。'));
    ul.replaceChildren();
    const term=search.value.trim().toLowerCase();
    for(const m of registered){
      const state=m.arrival?'已簽到':'未簽到';
      if(review.selectedIndex>0&&(!m.guest||(review.selectedIndex>1&&guestStatus(m)!==review.value)))continue;
      const matched=m.name.toLowerCase().includes(term)||m.guestName?.toLowerCase().includes(term)||m.plans.some(plan=>
        [...Object.keys(sources),'legacyGame'].some(k=>plan[k]?.toLowerCase().includes(term)));
      if(!matched||!['全部狀態',state,m.method].includes(filter.value)||
        !['全部意願',choiceLabel(m.choice)].includes(choice.value))continue;
      const li=node('li','','attendance-person');
      const body=node('div','','round-record');
      body.append(node('strong',m.name+' · '+(m.arrival?'已簽到（'+m.method+'）':state)+(m.access==='本場範圍'?'':' · '+m.access)));
      showResponse(body,m);
      actions(body,m);
      body.append(node('small','報名時間 '+time(m.created)),node('small','最後修改時間 '+time(m.modified)));
      if(m.arrival)body.append(node('small','簽到時間 '+time(m.arrival.at)+(m.method==='幹部補簽'?' · '+m.actor+' · '+m.arrival.reason:'')+
        (r.state==='archived'&&!m.arrival.settledAt?' · 等待補算':'')));
      li.append(body);
      if(canMakeUp(r,m))li.append(button('補簽',()=>makeup.open(m)));
      ul.append(li);
    }
    if(!ul.children.length)ul.append(node('li','沒有符合條件的報名社員。'));
  }
  review.onchange=scope.onchange=filter.onchange=choice.onchange=search.oninput=findMissing.oninput=draw;
  const fail=err=>{
    if(!active())return;
    if(err.code==='permission-denied')detail.replaceChildren();
    say(error(err),true);
  };
  const listeners=[ref.collection('arrivals').onSnapshot({includeMetadataChanges:true},snap=>{
    if(!active()||snap.metadata.hasPendingWrites||snap.metadata.fromCache)return;
    signed=receipts(snap);connected=true;draw();
  },fail)];
  // Preserve original createTime from REST. Only re-fetch when a submission
  // actually changed, not for every check-in or local filter operation.
  if(['open','closed'].includes(r.state)){
    listeners.push(ref.collection('participants').onSnapshot({includeMetadataChanges:true},async snap=>{
      if(!active()||snap.metadata.fromCache||snap.metadata.hasPendingWrites)return;
      const token=++revision;
      const stored=new Map(people.map(p=>[p.uid,p]));
      if(stored.size===snap.size&&snap.docs.every(d=>{
        const p=stored.get(d.id),v=d.data();
        return p&&Date.parse(p.modified)===Math.floor(v.at?.toMillis())&&
          p.guestName===(v.guestName||'')&&p.guestDecision?.status===v.guestDecision?.status;
      }))return;
      try{const rows=await readPeople();if(active()&&token===revision){people=rows;draw();}}catch(err){fail(err);}
    },fail));
  }
  return ()=>listeners.forEach(stop=>stop());
}
