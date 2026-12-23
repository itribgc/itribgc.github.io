// Shares the project's clock trigger, Firestore credentials and FCM sender.
function roundDocs_(collection,filter,parent,columns){
  const out=[],query={from:[{collectionId:collection}],orderBy:[{field:{fieldPath:'__name__'},direction:'ASCENDING'}],limit:100};
  if(columns)query.select={fields:columns.map(fieldPath=>({fieldPath}))};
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
const ROUND_TESTERS_=['jYcMYuQPMgMiWNaMB25xYDaY5Cm2','EqvI6oCBBAcqen3h9674TMg9OdX2','IyV8qPfu5DN4iFVor0xIvPTwzVV2'];
function roundPilot_(uid){
  if(getDoc_('clubAccess/'+uid)?.fields.enabled.booleanValue===false)return null;
  return ROUND_TESTERS_.includes(uid)?[]:staffProof_(uid);}
function roundVerify_(d){return {verify:d.name,currentDocument:{updateTime:d.updateTime}};}
// Only the existing trusted publisher advances this pointer. A scheduled form,
// an expired job, a reminder and an archive must never select another round.
const ROUND_HEAD_='clubMeetingState/current';
function initializeRoundHead_(){
  const properties=PropertiesService.getScriptProperties();
  const key='meetingCheckinHead.v1';
  if(properties.getProperty(key))return;
  if(!getDoc_(ROUND_HEAD_)){
    // One-time bootstrap for rounds published before this release.
    const existing=roundDocs_('clubMeetingRounds',{field:{fieldPath:'state'},op:'IN',
      value:{arrayValue:{values:['open','closed','settling','archived'].map(textField_)}}});
    const published=existing.filter(r=>Date.parse(r.fields.opens.timestampValue)<=Date.now() &&
      !(r.fields.state.stringValue==='closed' && Date.parse(r.updateTime)<Date.parse(r.fields.opens.timestampValue)));
    published.sort((a,b)=>Date.parse(b.fields.opens.timestampValue)-Date.parse(a.fields.opens.timestampValue) ||
      Date.parse(b.createTime)-Date.parse(a.createTime) || b.name.localeCompare(a.name));
    if(published.length){
      const r=published[0];
      commit_([roundVerify_(r),newDoc_(ROUND_HEAD_,{sid:textField_(r.name.split('/').pop()),publishedAt:r.fields.opens})]);
    }
  }
  properties.setProperty(key,'ready');
}
// Write one bell entry for each eligible officer even when that person has
// no device. The existing seat-test accounts can receive only meeting pushes.
function meetingAlerts_(options){
  const {job,kind,sid,title,body,proof,root,until,reminder}=options;
  let people=options.people;
  const ignore=options.ignore||new Set();
  if(!people){
    const roles=roundDocs_('clubRoles',{field:{fieldPath:'active'},op:'EQUAL',value:{booleanValue:true}});
    people=new Set([ADMIN,...roles.map(d=>d.name.split('/').pop()),...ROUND_TESTERS_]);
  }
  for(const uid of people){
    if(Date.now()>=until)break;
    if(ignore.has(uid)||typeof uid!=='string'||!/^[a-zA-Z0-9_-]{1,128}$/.test(uid))continue;
    const pilot=ROUND_TESTERS_.includes(uid);
    const staff=staffProof_(uid);
    if(!staff&&!pilot)continue;
    const role=staff||roundPilot_(uid);
    if(!role||!getDoc_('users/'+uid))continue;
    const id=identifier_(options.key+'|'+uid),path=root+'/notices/'+id;
    if(getDoc_(path))continue;
    const phone=getDoc_('pilotBroadcastPhones/'+uid);
    const push=phone&&Date.parse(phone.fields.since.timestampValue)<=Date.now();
    if(!staff&&!push)continue;
    const claim=newDoc_(path,{uid:textField_(uid),state:textField_(push?'attempted':'not-registered')});
    const checks=[roundVerify_(job),...proof,...role];
    if(push)checks.push(roundVerify_(phone));
    const writes=Array.from(new Map(checks.map(w=>[w.verify,w])).values());
    if(staff){
      const bell=newDoc_('pilotOfficialChats/'+uid+'/notices/'+id,{
        title:textField_(title),body:textField_(body),sid:textField_(sid),kind:textField_(kind)
      });
      bell.updateTransforms=[{fieldPath:'at',setToServerValue:'REQUEST_TIME'}];
      writes.push(bell);
    }
    commit_(writes.concat(claim));
    if(!push)continue;
    let result;
    try{
      result=sendPhone_(phone,{kind,uid,sid,...(kind==='meeting-registration'?{reminder:reminder?'1':'0'}:{})});
    }catch{result=textField_('unconfirmed');}
    commit_([change_(getDoc_(path),{state:result})]);
  }
}

function timedMeetingAlert_(job){
  const f=job.fields,sid=f.sid.stringValue;
  const finish=()=>commit_([change_(job,{finishedAt:stamp_(Date.now())},['due'])]);
  const wait=when=>commit_([change_(job,{due:stamp_(when)})]);
  const seatHead=getDoc_('clubMeetingState/seating');
  if(seatHead?.fields.sid?.stringValue!==sid){finish();return;}
  const root='meetingAdminPilot/'+sid,doc=getDoc_(root),m=doc?.fields;
  const opens=Number(m?.opens?.integerValue),closes=m?.untilEnded?.booleanValue?Infinity:Number(m?.closes?.integerValue);
  if(m?.status?.stringValue!=='開放選位'||!m.pilotSeats?.booleanValue||!m.tables?.arrayValue?.values?.length||
     !(opens<closes)||Date.now()>=closes){finish();return;}
  if(Date.now()<opens){wait(opens);return;}
  const roster=new Set(Object.keys(m.roster?.mapValue?.fields||{}));
  const proof=[roundVerify_(seatHead)];
  const registration=m.registrationId?.stringValue;
  if(registration){
    const latest=getDoc_(ROUND_HEAD_);
    if(latest?.fields.sid?.stringValue!==registration){finish();return;}
    proof.push(roundVerify_(latest));
    const link=getDoc_('clubMeetingRounds/'+registration);
    if(link?.fields.state.stringValue!=='closed'||link.fields.seatingId?.stringValue!==sid){finish();return;}
    proof.push(roundVerify_(link));
    const entries=new Set(roundDocs_('participants',null,'clubMeetingRounds/'+registration).map(d=>d.name.split('/').pop()));
    for(const uid of roster)if(!entries.has(uid))roster.delete(uid);
  }
  // Only a settings change queues the job. Do not take a lock on the live
  // seating revision while members are choosing chairs.
  meetingAlerts_({job,kind:'meeting-seat',sid,title:m.name.stringValue,body:'已開放選位，點這裡選擇桌次。',
    proof,root,until:closes,people:roster,key:'seat|'+sid+'|'+opens});
  finish();
}

// Seed only upcoming openings for meetings created before the new job types.
// No scan per clock tick and no retroactive notifications on rollout.
function seedMeetingAlerts_(){
  const props=PropertiesService.getScriptProperties(),key='meetingAlertJobs.v2';
  if(props.getProperty(key))return;
  let latest;
  for(const doc of roundDocs_('meetingAdminPilot',{field:{fieldPath:'status'},op:'EQUAL',value:textField_('開放選位')})){
    const m=doc.fields,opens=Number(m.opens?.integerValue),id=doc.name.split('/').pop();
    if(!m.pilotSeats?.booleanValue||!m.tables?.arrayValue?.values?.length||(!m.untilEnded?.booleanValue&&!(Number(m.closes?.integerValue)>Date.now()))||
       (m.registrationId&&m.registrationId.stringValue!==sid))continue;
    if(!latest||opens>latest.opens)latest={id,m,opens};
    if(!(opens>Date.now()))continue;
    const path='clubMeetingJobs/seat-'+id+'-'+m.rev.integerValue;
    if(!getDoc_(path))commit_([newDoc_(path,{kind:textField_('seat'),sid:textField_(id),due:stamp_(opens)})]);
  }
  if(latest&&!getDoc_('clubMeetingState/seating')){
    const m=latest.m;
    commit_([newDoc_('clubMeetingState/seating',{sid:textField_(latest.id),registrationId:m.registrationId||textField_(''),
      rev:m.rev,at:stamp_(Date.now())})]);
  }
  props.setProperty(key,'ready');
}

// Deletion is authorised by the same atomic write as the cancellation.
// Preserve historical records and member ledgers on every retry.
function removeForm_(job){
  const sid=job.fields.sid.stringValue,root='clubMeetingRounds/'+sid;
  const round=getDoc_(root),r=round?.fields;
  if(!r?.deletedAt||r.deletedBy.stringValue!==job.fields.by.stringValue||
     !['cancelled','settling','archived'].includes(r.state.stringValue))throw Error('無法驗證報名單刪除要求');
  if(r.state.stringValue==='settling')return;
  const cancelled=r.state.stringValue==='cancelled',board='round-'+sid;
  const changes=[];
  let receipt={},discard=null;
  if(cancelled&&r.cancelledAt){
    // The dedicated cancellation and removal jobs may arrive in either order.
    // Keep the locked board and every response until the mail job is complete.
    const order=getDoc_('clubMeetingJobs/cancel-'+board),o=opData_(order);
    if(o?.due)return;
    const locked=getDoc_('meetingAdminPilot/'+board),m=opData_(locked);
    if(o?.kind!=='cancelMeeting'||o.sid!==board||!['done','blocked'].includes(o.state)||
       m?.status!=='已取消'||m.registrationId!==sid||m.rev!==o.rev||
       m.cancelledAt!==r.cancelledAt.timestampValue||m.cancelledBy!==r.cancelledBy.stringValue)
      throw Error('無法驗證已取消的例會');
    discard={delete:locked.name,currentDocument:{updateTime:locked.updateTime}};
  }
  const signed=cancelled&&roundDocs_('arrivals',null,root).length>0;
  const participants=roundDocs_('participants',null,root);
  for(const p of participants){
    if(cancelled)changes.push({delete:p.name});
    else if(!p.fields.retained)changes.push({update:{name:p.name,fields:{retained:{booleanValue:true}}}});
  }
  if(cancelled){
    const prefix=DB_NAME_+'meetingAdminPilot/'+board+'/guides/';
    changes.push({delete:prefix+'offers'},{delete:prefix+'weekly'});
  }
  for(const key of [sid,board]){
    const jobs=roundDocs_('clubMeetingJobs',{field:{fieldPath:'sid'},op:'EQUAL',value:textField_(key)});
    // A cached client could have removed the board atomically with the form.
    // Check only the linked round's participants before removing their responses.
    if(cancelled&&!r.cancelledAt&&key===board&&r.seatingId?.stringValue===board&&
       jobs.some(j=>j.fields.kind.stringValue==='hosts')){
      const proof=staffProof_(job.fields.by.stringValue);
      if(proof)receipt=opReleaseMeeting_(job,proof.concat(roundVerify_(round)),board,
        participants.map(p=>p.name.split('/').pop()));
    }
    for(const pending of jobs){
      if(pending.fields.due&&['publish','remind','seat','checkin'].includes(pending.fields.kind.stringValue))
        changes.push(change_(pending,{finishedAt:stamp_(Date.now())},['due']));
    }
  }
  while(changes.length>300)commit_([roundVerify_(round),roundVerify_(job)].concat(changes.splice(0,300)));
  if(cancelled){
    if(discard)changes.push(discard);
    for(const path of [ROUND_HEAD_,'clubMeetingState/seating']){
      const head=getDoc_(path);
      if(head?.fields.sid.stringValue===(path===ROUND_HEAD_?sid:board))
        changes.push({delete:head.name,currentDocument:{updateTime:head.updateTime}});
    }
    changes.push(signed?change_(round,{retainedAttendance:{booleanValue:true}},['seatingId','gamePoolReady']):
      {delete:round.name,currentDocument:{updateTime:round.updateTime}});
  }else changes.push(roundVerify_(round));
  changes.push(change_(job,{finishedAt:stamp_(Date.now()),...opFields_(receipt)},['due']));
  commit_(changes);
}

function roundJob_(job){
  const kind=job.fields.kind.stringValue;
  if(kind==='forum'){
    if(!job.fields.nextTry||Date.now()>=Date.parse(job.fields.nextTry.timestampValue))opForum_(job);
    return;
  }
  if(kind==='hosts')return opHosts_(job);
  if(kind==='cancelMeeting')return opCancelMeeting_(job);
  if(kind==='activity')return opEvent_(job);
  if(kind==='yearReset')return opYear_(job);
  if(kind==='closePoints')return finishPoints_(job);
  if(kind==='remove')return removeForm_(job);
  if(kind==='announcement')return announcementJob_(job);
  if(kind==='seat')return timedMeetingAlert_(job);
  // Retire queued legacy jobs without notifying people or touching their balances.
  if(kind==='checkin'||kind==='makeup')return commit_([change_(job,{finishedAt:stamp_(Date.now())},['due'])]);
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
    const publishedAt=stamp_(Date.now());
    commit_(proof.concat([change_(round,{state:textField_('open'),publishedAt}),roundVerify_(job),
      {update:{name:DB_NAME_+ROUND_HEAD_,fields:{sid:f.sid,publishedAt}}}]));
    round=getDoc_(root);
  }
  // A weekly reminder for a past form must not lead to the new registration page.
  const current=getDoc_(ROUND_HEAD_);
  if(current?.fields.sid.stringValue!==sid){finish();return;}
  const reminder=f.kind.stringValue==='remind'||!!f.lastRun;
  const members=reminder?new Set(roundDocs_('participants',null,root).map(d=>d.name.split('/').pop())):new Set();
  meetingAlerts_({job,kind:'meeting-registration',sid,root,title:round.fields.title.stringValue,
    body:reminder?'報名即將截止，記得填寫例會報名單。':'例會報名已開放，點這裡填寫報名單。',
    proof:proof.concat(roundVerify_(round),roundVerify_(current)),until:Date.parse(round.fields.deadline.timestampValue),
    reminder,ignore:members,key:notice});
  const next=due+Math.max(1,Math.floor((Date.now()-due)/WEEK_MS_)+1)*WEEK_MS_;
  if(f.weekly.booleanValue && next<Date.parse(round.fields.deadline.timestampValue)){
    commit_([change_(job,{lastRun:textField_(notice),due:stamp_(next)})]);
  }else finish();
}
function settleRound_(round){
  const root=round.name.slice(DB_NAME_.length),sid=root.split('/').pop();
  // Legacy sessions without an explicit staff close order only archive.
  // Never issue points by scanning past meetings or by closing registration.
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
    const order=getDoc_('clubMeetingJobs/close-'+round.fields.seatingId.stringValue);
    if(order?.fields.due)return finishPoints_(order,{round,board:seating,writes:finish});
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
  const when=Date.parse(f.starts?.timestampValue),opens=Number.isFinite(when)?when-15*60000:Date.now();
  const draft={id:textField_(id),registrationId:textField_(sid),name:f.title,when:Number.isFinite(when)?roundInt_(when):{nullValue:null},
    opens:roundInt_(opens),...(Number.isFinite(when)?{closes:roundInt_(Math.max(when,opens+3600000))}:{untilEnded:{booleanValue:true}}),location:textField_('待定'),
    status:textField_('草稿'),pilotSeats:{booleanValue:false},cancel:{booleanValue:true},swap:{booleanValue:true},
    tables:{arrayValue:{values:[]}},places:{mapValue:{fields:{}}},roster:{mapValue:{fields}},rev:roundInt_(1)};
  if(state==='open')link.state=textField_('closed');
  commit_([newDoc_('meetingAdminPilot/'+id,draft),pool,change_(round,link)]);
}
function processMeetingForms_(){
  try{initializeRoundHead_();}catch(e){console.warn('例會場次初始化待重試 '+e.message);}
  try{seedMeetingAlerts_();}catch(e){console.warn('例會提醒初始化待重試 '+e.message);}
  const pending=roundDocs_('clubMeetingRounds',{field:{fieldPath:'state'},op:'IN',
    value:{arrayValue:{values:['open','closed','settling'].map(textField_)}}});
  for(const round of pending){
    try{prepareSeating_(round);}catch(e){console.warn('開桌草稿待重試 '+e.message);}
  }
  for(const round of roundDocs_('clubMeetingRounds',{field:{fieldPath:'state'},op:'EQUAL',value:textField_('settling')})){
    try{if(round.fields.seatingId)settleRound_(round);}catch(e){console.warn('例會封存待重試 '+e.message);}
  }
  for(const job of roundDocs_('clubMeetingJobs',{field:{fieldPath:'due'},op:'LESS_THAN_OR_EQUAL',value:stamp_(Date.now())})){
    try{roundJob_(job);}catch(e){console.warn('例會通知待重試 '+e.message);}
  }
}
