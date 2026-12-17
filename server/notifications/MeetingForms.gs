// Shares the project's clock trigger, Firestore credentials and FCM sender.
function roundDocs_(collection,filter,parent){
  const out=[],query={from:[{collectionId:collection}],orderBy:[{field:{fieldPath:'__name__'},direction:'ASCENDING'}],limit:100};
  if(filter)query.where={fieldFilter:filter};
  if(filter && filter.op==='LESS_THAN_OR_EQUAL')query.orderBy.unshift({field:filter.field,direction:"ASCENDING"});
  for(;;){
    const response=googleRequest_(DOCUMENTS+(parent?'/'+parent:'')+':runQuery','post',{structuredQuery:query});
    if(response.getResponseCode()!==200)throw Error('例會查詢 HTTP '+response.getResponseCode());
    const page=JSON.parse(response.getContentText()).map(r=>r.document).filter(Boolean);
    out.push(...page);
    if(page.length<query.limit)return out;
    const last=page[page.length-1],values=[];
    if(query.orderBy.length===2)values.push(last.fields[filter.field.fieldPath]);
    values.push({referenceValue:last.name});query.startAt={values,before:false};
  }
}
function roundInt_(n){if(!Number.isSafeInteger(n))throw Error('整數超出範圍');return {integerValue:String(n)};}
function roundPilot_(uid){
  if(getDoc_('clubAccess/'+uid)?.fields.enabled.booleanValue===false)return null;
  return ['jYcMYuQPMgMiWNaMB25xYDaY5Cm2','EqvI6oCBBAcqen3h9674TMg9OdX2','IyV8qPfu5DN4iFVor0xIvPTwzVV2'].includes(uid)?[]:staffProof_(uid);}
function roundVerify_(d){return {verify:d.name,currentDocument:{updateTime:d.updateTime}};}
// Only the existing trusted publisher advances this pointer. A scheduled form,
// an expired job, a reminder and an archive must never select another round.
const CHECKIN_HEAD_='clubMeetingState/current';
function initializeCheckin_(){
  const properties=PropertiesService.getScriptProperties();
  const key='meetingCheckinHead.v1';
  if(properties.getProperty(key))return;
  if(!getDoc_(CHECKIN_HEAD_)){
    // One-time bootstrap for rounds published before this release.
    const existing=roundDocs_('clubMeetingRounds',{field:{fieldPath:'state'},op:'IN',
      value:{arrayValue:{values:['open','closed','settling','archived'].map(textField_)}}});
    const published=existing.filter(r=>Date.parse(r.fields.opens.timestampValue)<=Date.now() &&
      !(r.fields.state.stringValue==='closed' && Date.parse(r.updateTime)<Date.parse(r.fields.opens.timestampValue)));
    published.sort((a,b)=>Date.parse(b.fields.opens.timestampValue)-Date.parse(a.fields.opens.timestampValue) ||
      Date.parse(b.createTime)-Date.parse(a.createTime) || b.name.localeCompare(a.name));
    if(published.length){
      const r=published[0];
      commit_([roundVerify_(r),newDoc_(CHECKIN_HEAD_,{sid:textField_(r.name.split('/').pop()),publishedAt:r.fields.opens})]);
    }
  }
  properties.setProperty(key,'ready');
}
function roundJob_(job){
  const f=job.fields,sid=f.sid.stringValue,root='clubMeetingRounds/'+sid;
  if(f.kind.stringValue==='makeup'){settleMakeup_(job,root);return;}
  const due=Date.parse(f.due.timestampValue),notice=identifier_(job.name+'|'+due);
  let round=getDoc_(root);
  const finish=()=>commit_([change_(job,{finishedAt:stamp_(Date.now())},['due'])]);
  const proof=staffProof_(f.by.stringValue);
  if(!round||!proof||!['scheduled','open'].includes(round.fields.state.stringValue)){finish();return;}
  if(Date.now()>=Date.parse(round.fields.deadline.timestampValue)){
    if(round.fields.state.stringValue==='scheduled' && f.kind.stringValue==='publish'){
      commit_(proof.concat([change_(round,{state:textField_('closed')}),change_(job,{finishedAt:stamp_(Date.now())},['due'])]));
    }else finish();
    return;
  }
  if(round.fields.state.stringValue==='scheduled'){
    if(f.kind.stringValue!=='publish')return;
    const publishedAt=stamp_(Date.now());
    commit_(proof.concat([change_(round,{state:textField_('open'),publishedAt}),roundVerify_(job),
      {update:{name:DB_NAME_+CHECKIN_HEAD_,fields:{sid:f.sid,publishedAt}}}]));
    round=getDoc_(root);
  }
  const reminder=f.kind.stringValue==='remind'||!!f.lastRun;
  const members=reminder?new Set(roundDocs_('participants',null,root).map(d=>d.name.split('/').pop())):new Set();
  for(const phone of roundDocs_('pilotBroadcastPhones')){
    const uid=phone.name.split('/').pop(),recipient=roundPilot_(uid);
    if(!recipient||members.has(uid)||Date.parse(phone.fields.since.timestampValue)>Date.now()||!getDoc_('users/'+uid))continue;
    const receipt=root+'/notices/'+identifier_(notice+'|'+uid);
    if(getDoc_(receipt))continue;
    if(Date.now()>=Date.parse(round.fields.deadline.timestampValue))break;
    const claim=newDoc_(receipt,{uid:textField_(uid),state:textField_('attempted')});
    commit_([roundVerify_(round),roundVerify_(job),roundVerify_(phone),claim].concat(proof,uid===f.by.stringValue?[]:recipient));
    const result=sendPhone_(phone,{kind:'meeting-registration',uid,sid,reminder:reminder?'1':'0'});
    commit_([change_(getDoc_(receipt),{state:result})]);
  }
  const next=due+Math.max(1,Math.floor((Date.now()-due)/WEEK_MS_)+1)*WEEK_MS_;
  if(f.weekly.booleanValue && next<Date.parse(round.fields.deadline.timestampValue)){
    commit_([change_(job,{lastRun:textField_(notice),due:stamp_(next)})]);
  }else finish();
}
// Each member/round has exactly one ledger key, even after a late correction.
function awardArrival_(round,arrival,job){
    const sid=round.name.split('/').pop(),actor=job?arrival.fields.actor:round.fields.closedBy;
    const uid=arrival.name.split('/').pop(),bookPath='pilotMemberPoints/'+uid,book=getDoc_(bookPath),prev=book?book.fields:{};
    const before=Number(prev.balance?.integerValue||0),att=Number(prev.attendanceCount?.integerValue||0);
    const delta=prev.enabled?.booleanValue===false?0:Number(round.fields.reward.integerValue);
    const batch=identifier_('registration-settle|'+sid+'|'+uid),now=stamp_(Date.now());
    const common={balance:roundInt_(before+delta),attendanceCount:roundInt_(att+1),revision:roundInt_(Number(prev.revision?.integerValue||0)+1),actor,at:now};
    const fields=Object.assign({lastEvent:textField_(batch)},common);
    const reason=job?'例會補簽：'+round.fields.title.stringValue+'｜'+arrival.fields.reason.stringValue:'例會封存：'+round.fields.title.stringValue;
    const changes=[roundVerify_(round),book?change_(book,fields):newDoc_(bookPath,fields),
      newDoc_(bookPath+'/transactions/'+batch,Object.assign({uid:textField_(uid),batchId:textField_(batch),source:textField_('archive'),
        sessionId:textField_(sid),before:roundInt_(before),previousAttendance:roundInt_(att),delta:roundInt_(delta),reason:textField_(reason)},common)),
      change_(arrival,{settledAt:now,awarded:roundInt_(delta)})];
    if(job)changes.push(change_(job,{finishedAt:now},['due']));
    commit_(changes);
}
function settleMakeup_(job,root){
  // Rules admit only an immutable, paired staff receipt + job. Do not re-open
  // the archived round or re-award any of its other participants.
  const f=job.fields,uid=f.uid.stringValue;
  const round=getDoc_(root),arrival=getDoc_(root+'/arrivals/'+uid);
  if(!round || round.fields.state.stringValue!=='archived' || !arrival ||
      arrival.fields.settledAt || arrival.fields.actor.stringValue!==f.by.stringValue ||
      arrival.fields.reason.stringValue==='本人簽到' || !getDoc_(root+'/participants/'+uid)){
    throw Error('已封存例會的補簽紀錄不一致');
  }
  awardArrival_(round,arrival,job);
}
function settleRound_(round){
  const root=round.name.slice(DB_NAME_.length),sid=root.split('/').pop();
  for(const arrival of roundDocs_('arrivals',null,root)){
    if(!arrival.fields.settledAt)awardArrival_(round,arrival);
  }
  // Publish both history records together. Concurrent edits retry the close without repeating awards.
  const finish=[change_(round,{state:textField_('archived'),archivedAt:stamp_(Date.now())})];
  const seating=getDoc_('meetingAdminPilot/'+round.fields.seatingId.stringValue);
  // Firestore does not delete child documents with a parent. Keep the
  // original responses and final table names, discard the temporary pool.
  if(round.fields.gamePoolReady?.booleanValue){
    const path=DB_NAME_+'meetingAdminPilot/'+round.fields.seatingId.stringValue+'/guides/';
    finish.push({delete:path+'offers'});
    if(!seating)finish.push({delete:path+'weekly'});
  }
  if(seating && seating.fields.registrationId?.stringValue===sid){
    const tables=seating.fields.tables;
    for(const table of tables.arrayValue.values||[])delete table.mapValue.fields.image;
    if(seating.fields.guideRev)finish.push({delete:seating.name+'/guides/weekly'});
    finish.push(change_(seating,{status:textField_('已結束'),pilotSeats:{booleanValue:false},seatReaders:{arrayValue:{values:[]}},
      rev:roundInt_(Number(seating.fields.rev.integerValue)+1),tables},['guideRev']));
  }
  commit_(finish);
}
// Modern survey fields already have separators normalized by the form. Also
// accept legacy lists, keeping subtitles, quoted commas and "+擴充" together.
function submittedTitles_(entry){
  if(!['主動開桌','需要時可協助'].includes(entry.choice?.stringValue))return [];
  const titles=[],pairs={'《':'》','「':'」','『':'』','（':'）','(':')','【':'】','[':']','"':'"'};
  function split(value){
    const s=value?.stringValue||'',stack=[];
    if(/^\s*n\s*\/\s*a\s*$/i.test(s))return;
    let item='';
    function add(){
      const name=item.trim().replace(/[\u0000-\u001f\u007f]/g,' ');
      if(name&&!/^(?:無|沒[有帶]|不借|不用|無需|n\/?a|none|[-—]+)$/i.test(name))titles.push(name);
      item='';
    }
    for(let i=0;i<s.length;i++){
      const ch=s[i];
      if(stack.length && ch===stack[stack.length-1])stack.pop();
      else if(pairs[ch])stack.push(pairs[ch]);
      else if(!stack.length && /[;；、,，\r\n/／+＋|｜]/.test(ch) &&
          !(/[+＋]/.test(ch)&&item.trim()&&/^\s*(擴充|擴展|延伸包|資料片|DLC\b|expansion\b)/i.test(s.slice(i+1)))){
        add();continue;
      }
      item+=ch;
    }
    add();
  }
  if(!entry.plans)split(entry.game);
  for(const plan of entry.plans?.arrayValue.values||[]){
    const p=plan.mapValue.fields;
    for(const key of ['own','club','borrowed'])split(p[key]);
  }
  return titles;
}
// Freeze the registration roster and create its seating draft in one commit.
function prepareSeating_(round){
  const f=round.fields, state=f.state.stringValue;
  if((f.seatingId && (f.gamePoolReady || state!=='closed')) || (state==='open' && Date.now()<Date.parse(f.deadline.timestampValue)))return;
  const sid=round.name.split('/').pop(), id='round-'+sid;
  const fields=Object.create(null),titles=new Map();
  // A prior release may already have created a draft. Never overwrite its
  // roster, tables or assignments when adding the staff-only game list.
  const existing=f.seatingId?getDoc_('meetingAdminPilot/'+id):null;
  if(f.seatingId && (!existing || existing.fields.registrationId?.stringValue!==sid))return;
  for(const participant of roundDocs_('participants',null,'clubMeetingRounds/'+sid)){
    const uid=participant.name.split('/').pop();
    if(existing){
      if(!existing.fields.roster.mapValue.fields?.[uid])continue;
    }else{
      const book=getDoc_('pilotMemberPoints/'+uid),profile=getDoc_('users/'+uid);
      if(!profile||getDoc_('clubAccess/'+uid)?.fields.enabled.booleanValue===false)continue;
      fields[uid]=book?.fields.realName||profile.fields.displayName||textField_('姓名待補');
    }
    for(const title of submittedTitles_(participant.fields)){
      const key=title.normalize('NFKC').replace(/\s+/g,' ').toLowerCase();
      if(!titles.has(key))titles.set(key,title);
    }
  }
  const pool=newDoc_('meetingAdminPilot/'+id+'/guides/offers',{
    titles:{arrayValue:{values:Array.from(titles.values(),textField_)}}
  });
  const link={seatingId:textField_(id),gamePoolReady:{booleanValue:true}};
  if(existing){commit_([roundVerify_(existing),pool,change_(round,link)]);return;}
  const when=Date.parse(f.starts.timestampValue),opens=Date.now();
  const draft={id:textField_(id),registrationId:textField_(sid),name:f.title,when:roundInt_(when),
    opens:roundInt_(opens),closes:roundInt_(Math.max(when,opens+3600000)),location:textField_('待定'),
    status:textField_('草稿'),pilotSeats:{booleanValue:false},cancel:{booleanValue:true},swap:{booleanValue:true},
    tables:{arrayValue:{values:[]}},places:{mapValue:{fields:{}}},roster:{mapValue:{fields}},rev:roundInt_(1)};
  if(state==='open')link.state=textField_('closed');
  commit_([newDoc_('meetingAdminPilot/'+id,draft),pool,change_(round,link)]);
}
function processMeetingForms_(){
  try{initializeCheckin_();}catch(e){console.warn('簽到場次初始化待重試 '+e.message);}
  const pending=roundDocs_('clubMeetingRounds',{field:{fieldPath:'state'},op:'IN',
    value:{arrayValue:{values:['open','closed','settling'].map(textField_)}}});
  for(const round of pending){
    try{prepareSeating_(round);}catch(e){console.warn('開桌草稿待重試 '+e.message);}
  }
  for(const round of roundDocs_('clubMeetingRounds',{field:{fieldPath:'state'},op:'EQUAL',value:textField_('settling')})){
    try{if(round.fields.seatingId)settleRound_(round);}catch(e){console.warn('例會結算待重試 '+e.message);}
  }
  for(const job of roundDocs_('clubMeetingJobs',{field:{fieldPath:'due'},op:'LESS_THAN_OR_EQUAL',value:stamp_(Date.now())})){
    try{roundJob_(job);}catch(e){console.warn('例會通知待重試 '+e.message);}
  }
}
