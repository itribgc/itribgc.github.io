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
function roundJob_(job){
  const f=job.fields,sid=f.sid.stringValue,root='clubMeetingRounds/'+sid;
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
    commit_(proof.concat([change_(round,{state:textField_('open')}),roundVerify_(job)]));round=getDoc_(root);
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
function settleRound_(round){
  const root=round.name.slice(DB_NAME_.length),sid=root.split('/').pop(),actor=round.fields.closedBy;
  for(const arrival of roundDocs_('arrivals',null,root)){
    if(arrival.fields.settledAt)continue;
    const uid=arrival.name.split('/').pop(),bookPath='pilotMemberPoints/'+uid,book=getDoc_(bookPath),prev=book?book.fields:{};
    const before=Number(prev.balance?.integerValue||0),att=Number(prev.attendanceCount?.integerValue||0);
    const delta=prev.enabled?.booleanValue===false?0:Number(round.fields.reward.integerValue);
    const batch=identifier_('registration-settle|'+sid+'|'+uid),now=stamp_(Date.now());
    const common={balance:roundInt_(before+delta),attendanceCount:roundInt_(att+1),revision:roundInt_(Number(prev.revision?.integerValue||0)+1),actor,at:now};
    const fields=Object.assign({lastEvent:textField_(batch)},common);
    commit_([roundVerify_(round),book?change_(book,fields):newDoc_(bookPath,fields),
      newDoc_(bookPath+'/transactions/'+batch,Object.assign({uid:textField_(uid),batchId:textField_(batch),source:textField_('archive'),
        sessionId:textField_(sid),before:roundInt_(before),previousAttendance:roundInt_(att),delta:roundInt_(delta),reason:textField_('例會封存：'+round.fields.title.stringValue)},common)),
      change_(arrival,{settledAt:now,awarded:roundInt_(delta)})]);
  }
  // Publish both history records together. Concurrent edits retry the close without repeating awards.
  const finish=[change_(round,{state:textField_('archived'),archivedAt:stamp_(Date.now())})];
  const seating=getDoc_('meetingAdminPilot/'+round.fields.seatingId.stringValue);
  if(seating && seating.fields.registrationId?.stringValue===sid){
    const tables=seating.fields.tables;
    for(const table of tables.arrayValue.values||[])delete table.mapValue.fields.image;
    finish.push(change_(seating,{status:textField_('已結束'),pilotSeats:{booleanValue:false},seatReaders:{arrayValue:{values:[]}},
      rev:roundInt_(Number(seating.fields.rev.integerValue)+1),tables}));
  }
  commit_(finish);
}
// Freeze the registration roster and create its seating draft in one commit.
function prepareSeating_(round){
  const f=round.fields, state=f.state.stringValue;
  if(f.seatingId || (state==='open' && Date.now()<Date.parse(f.deadline.timestampValue)))return;
  const sid=round.name.split('/').pop(), id='round-'+sid;
  const fields=Object.create(null);
  for(const participant of roundDocs_('participants',null,'clubMeetingRounds/'+sid)){
    const uid=participant.name.split('/').pop();
    const book=getDoc_('pilotMemberPoints/'+uid),profile=getDoc_('users/'+uid);
    if(!profile||getDoc_('clubAccess/'+uid)?.fields.enabled.booleanValue===false)continue;
    fields[uid]=book?.fields.realName||profile.fields.displayName||textField_('姓名待補');
  }
  const when=Date.parse(f.starts.timestampValue),opens=Date.now();
  const draft={id:textField_(id),registrationId:textField_(sid),name:f.title,when:roundInt_(when),
    opens:roundInt_(opens),closes:roundInt_(Math.max(when,opens+3600000)),location:textField_('待定'),
    status:textField_('草稿'),pilotSeats:{booleanValue:false},cancel:{booleanValue:true},swap:{booleanValue:true},
    tables:{arrayValue:{values:[]}},places:{mapValue:{fields:{}}},roster:{mapValue:{fields}},rev:roundInt_(1)};
  const link={seatingId:textField_(id)};
  if(state==='open')link.state=textField_('closed');
  commit_([newDoc_('meetingAdminPilot/'+id,draft),change_(round,link)]);
}
function processMeetingForms_(){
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
