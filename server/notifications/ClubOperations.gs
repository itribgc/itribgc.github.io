// Officer operations use the existing clock and indexed due queue. No work runs
// against old records unless a staff member explicitly submits a new request.
function opFields_(object){
  return Object.fromEntries(Object.entries(object).map(([k,v])=>[k,opField_(v)]));
}
function opField_(v){
  if(v==null)return {nullValue:null};
  if(typeof v==='number')return roundInt_(v);
  if(typeof v==='boolean')return {booleanValue:v};
  if(typeof v==='string')return textField_(v);
  if(v instanceof Date)return stamp_(v.getTime());
  if(Array.isArray(v))return {arrayValue:{values:v.map(opField_)}};
  return {mapValue:{fields:opFields_(v)}};
}
function opDecode_(v){
  if(!v)return null;
  if(v.mapValue)return opRead_(v.mapValue.fields);
  if(v.arrayValue)return (v.arrayValue.values||[]).map(opDecode_);
  if('integerValue' in v)return Number(v.integerValue);
  if('booleanValue' in v)return v.booleanValue;
  if('stringValue' in v)return v.stringValue;
  return v.timestampValue||null;
}
function opRead_(fields){
  return Object.fromEntries(Object.entries(fields||{}).map(([k,v])=>[k,opDecode_(v)]));
}
function opData_(doc){return doc?opRead_(doc.fields):null;}
function opPath_(doc){return doc.name.slice(DB_NAME_.length);}
function opId_(s){return typeof s==='string'&&/^[a-zA-Z0-9_-]{1,128}$/.test(s);}
function opOwn_(map,k){return Object.prototype.hasOwnProperty.call(map,k);}
function opCall_(action,data){
  const response=googleRequest_(DOCUMENTS+':'+action,'post',data);
  if(response.getResponseCode()!==200)throw Error('帳務交易 '+action+' HTTP '+response.getResponseCode());
  return JSON.parse(response.getContentText()||'{}');
}
function opDocuments_(paths,transaction,mask){
  const unique=Array.from(new Set(paths)),docs=new Map();
  for(let i=0;i<unique.length;i+=100){
    const names=unique.slice(i,i+100).map(p=>DB_NAME_+p);
    const rows=opCall_('batchGet',{documents:names,...(transaction?{transaction}:{}),...(mask?{mask:{fieldPaths:mask}}:{})});
    for(const row of rows){
      if(row.found)docs.set(opPath_(row.found),row.found);
      else if(row.missing)docs.set(row.missing.slice(DB_NAME_.length),null);
    }
  }
  if(docs.size!==unique.length)throw Error('讀取結果不完整，未執行異動');
  return docs;
}
function opAtomic_(build){
  const transaction=opCall_('beginTransaction',{options:{readWrite:{}}}).transaction;
  if(!transaction)throw Error('無法啟動帳務交易');
  try{
    const writes=build(transaction);
    if(!writes?.length){opCall_('rollback',{transaction});return;}
    opCall_('commit',{transaction,writes});
  }catch(err){
    try{opCall_('rollback',{transaction});}catch(ignored){}
    throw err;
  }
}
function opActor_(uid,transaction){
  if(!opId_(uid))return false;
  const docs=opDocuments_(['users/'+uid,'clubRoles/'+uid,'clubAccess/'+uid,'memberNames/'+uid],transaction,['active','enabled','realName']);
  return !!docs.get('users/'+uid)&&(uid===ADMIN||
    (docs.get('clubRoles/'+uid)?.fields?.active?.booleanValue===true&&
     docs.get('clubAccess/'+uid)?.fields?.enabled?.booleanValue!==false&&
     !!docs.get('memberNames/'+uid)));
}
function opEnd_(job,state,detail){
  return change_(job,{...opFields_(detail||{}),state:textField_(state),finishedAt:stamp_(Date.now())},['due']);
}
function opRate_(x){return Number.isSafeInteger(x)&&x>=0&&x<=999999;}
function opDate_(time){return Utilities.formatDate(new Date(time),'Asia/Taipei','yyyy/MM/dd');}

// Deterministic IDs and exists:false on both ledger entries make a retry safe even
// when the first commit succeeded but its response was lost.
function opLedger_(writes,book,uid,batchId,actor,source,reason,delta,at){
  const current=opData_(book)||{revision:0,balance:0,attendanceCount:0};
  const before=current.balance,attendanceCount=current.attendanceCount;
  const account={balance:before+delta,attendanceCount,revision:current.revision+1,actor};
  if(![current.revision,before,delta,account.balance,account.revision,attendanceCount].every(Number.isSafeInteger)||
    attendanceCount<0||current.revision<0)throw Error('帳本資料不符合整數範圍');
  const common={...opFields_(account),at};
  const path='pilotMemberPoints/'+uid;
  const event={...common,...opFields_({uid,batchId,source,reason,before,delta,previousAttendance:attendanceCount})};
  const next={...common,lastEvent:textField_(batchId)};
  if(!book)next.enabled={booleanValue:true};
  writes.push(book?change_(book,next):newDoc_(path,next),
    newDoc_(path+'/transactions/'+batchId,event),
    newDoc_('clubPointFeed/'+uid+'_'+batchId,event));
}
function opAward_(transaction,job,assignments,source,roundId){
  const {by}=opData_(job),batch=identifier_('points|'+opPath_(job));
  const paths=[];
  for(const {uid} of assignments){
    paths.push('users/'+uid,'clubAccess/'+uid,'pilotMemberPoints/'+uid,'memberNames/'+uid);
    if(roundId)paths.push('clubMeetingRounds/'+roundId+'/participants/'+uid);
  }
  const docs=opDocuments_(paths,transaction,['displayName','realName','enabled','balance','attendanceCount','revision']);
  const writes=[],results=Object.create(null),at=stamp_(Date.now());
  let count=0,skipped=0,total=0;
  for(const {uid,points,reason,role} of assignments){
    if(opOwn_(results,uid)||!opRate_(points))throw Error('計點規則重複或超出範圍');
    const person=docs.get('users/'+uid),book=docs.get('pilotMemberPoints/'+uid);
    const name=docs.get('memberNames/'+uid)?.fields?.realName?.stringValue||book?.fields?.realName?.stringValue||
      (uid===ADMIN?'管理員':person?.fields?.displayName?.stringValue||'姓名待補');
    if(!person||docs.get('clubAccess/'+uid)?.fields?.enabled?.booleanValue===false||
      book?.fields?.enabled?.booleanValue===false||roundId&&!docs.get('clubMeetingRounds/'+roundId+'/participants/'+uid)){
      results[uid]={name,role,points:0,skipped:true};skipped++;continue;
    }
    results[uid]={name,role,points};count++;total+=points;
    if(points)opLedger_(writes,book,uid,batch,by,source,reason,points,at);
  }
  return {writes,summary:{count,skipped,total,results}};
}
function seatAwards_(m,order,absent){
  const leave=new Set(absent),taken=new Set(),assignments=[];
  const day=opDate_(m.when||Date.parse(order.due));
  for(const [uid,p] of Object.entries(m.places||{})){
    if(!opId_(uid)||leave.has(uid)||!opOwn_(m.roster,uid))continue;
    const table=m.tables.find(t=>t.id===p.table&&!t.closed);
    if(!table||!Number.isInteger(+p.seat)||+p.seat<1||+p.seat>table.capacity||table.locked?.includes(String(p.seat)))continue;
    const key=JSON.stringify([table.id,+p.seat]);
    if(taken.has(key))throw Error('重複座位，尚未發點');
    taken.add(key);
    const host=table.host===uid&&+p.seat===1;
    assignments.push({uid,role:host?'桌長':'參加者',points:host?order.host:order.attendee,
      reason:day+' '+(host?'開桌桌長':'參加例會')+' · '+m.name});
  }
  return assignments;
}
function finishPoints_(job,archive){
  const order=opData_(job);
  if(order.kind!=='closePoints'||!order.due||!opId_(order.sid)||!opRate_(order.host)||!opRate_(order.attendee))return;
  const id=order.sid,root='meetingAdminPilot/'+id,absence='clubMeetingLeave/'+id;
  opAtomic_(transaction=>{
    const docs=opDocuments_([opPath_(job),root,absence],transaction);
    const live=docs.get(opPath_(job)),board=opData_(docs.get(root));
    if(!live?.fields?.due||live.updateTime!==job.updateTime)return [];
    if(!board||board.id!==id)throw Error('結算場次遺失');
    // Linked boards are finalized only alongside their archived registration.
    if(board.registrationId&&!archive)return [];
    if(archive){
      const linked=opPath_(archive.round);
      if(linked!=='clubMeetingRounds/'+board.registrationId||archive.round.fields.closedBy?.stringValue!==order.by||
        archive.round.fields.state.stringValue!=='settling'||archive.board.updateTime!==docs.get(root).updateTime)
        throw Error('場次狀態異動，待重新確認');
    }else if(board.status!=='已結束')throw Error('尚未停止選位');
    const writes=archive?archive.writes.slice():[];
    if(!opActor_(order.by,transaction))return writes.concat(opEnd_(job,'blocked'));
    const leave=opData_(docs.get(absence))?.members||[];
    const rows=seatAwards_(board,order,leave);
    const pay=opAward_(transaction,job,rows,'meeting',board.registrationId);
    return writes.concat(pay.writes,opEnd_(job,'done',pay.summary));
  });
}

function opEvent_(job){
  const order=opData_(job),id=order.sid,path='clubSpecialActivities/'+id;
  if(!/^[a-f0-9]{20}$/.test(id))return;
  opAtomic_(transaction=>{
    const docs=opDocuments_([opPath_(job),path],transaction);
    if(docs.get(opPath_(job))?.updateTime!==job.updateTime)return [];
    const doc=docs.get(path),d=opData_(doc);
    if(!doc||d.state!=='pending'||d.by!==order.by)return [opEnd_(job,'blocked')];
    const stop=()=>[opEnd_(job,'blocked'),change_(doc,{state:textField_('blocked'),finishedAt:stamp_(Date.now())})];
    if(!opActor_(d.by,transaction)||!Array.isArray(d.roles)||!d.roles.length||
      !/^\d{4}-\d{2}-\d{2}$/.test(d.day)||!Number.isFinite(Date.parse(d.day))||
      new Date(d.day).toISOString().slice(0,10)!==d.day||!d.title?.trim()||d.title.length>60||
      id!==identifier_(d.day+'|'+d.title.normalize('NFKC').toLowerCase().replace(/\s+/gu,'')))return stop();
    const names=new Set();
    for(const role of d.roles){
      if(!role||typeof role.name!=='string'||!role.name.trim()||role.name.length>24||!opRate_(role.points))return stop();
      names.add(role.name.trim().normalize('NFKC').toLowerCase());
    }
    if(names.size!==d.roles.length||d.roles[0].name!=='一般參加者')return stop();
    const rows=[];
    for(const [uid,index] of Object.entries(d.members||{})){
      if(!opId_(uid)||!Number.isInteger(index)||!d.roles[index])return stop();
      const role=d.roles[index];
      rows.push({uid,role:role.name,points:role.points,reason:d.day.replace(/-/g,'/')+' '+d.title+' · '+role.name});
    }
    if(!rows.length)return stop();
    const pay=opAward_(transaction,job,rows,'activity',null);
    pay.writes.push(change_(doc,{...opFields_(pay.summary),finishedAt:stamp_(Date.now()),state:textField_('done')}),
      opEnd_(job,'done',{count:pay.summary.count,total:pay.summary.total}));
    return pay.writes;
  });
}

function opYear_(job){
  const {by,sid,due}=opData_(job),path='clubPointYears/'+sid;
  if(!/^\d{4}$/.test(sid))return;
  opAtomic_(transaction=>{
    const docs=opDocuments_([opPath_(job),path],transaction);
    if(docs.get(opPath_(job))?.updateTime!==job.updateTime)return [];
    const gate=docs.get(path),d=opData_(gate);
    if(!gate||d.state!=='pending'||d.by!==by||opPath_(job)!=='clubMeetingJobs/'+d.job)return [opEnd_(job,'blocked')];
    // Discard only a rejected preview guard. The rejected attempt stays in the job log.
    const stale=()=>[opEnd_(job,'stale'),{delete:gate.name,currentDocument:{updateTime:gate.updateTime}}];
    if(!opActor_(by,transaction)||String(d.year)!==sid||opDate_(Date.parse(due)).slice(0,4)!==sid||
      !d.reason?.trim()||d.reason.length>140)return stale();
    const records=opCall_('runQuery',{structuredQuery:{from:[{collectionId:'pilotMemberPoints'}]},transaction})
      .map(row=>row.document).filter(Boolean);
    if(!records.length||records.length!==Object.keys(d.revisions).length)return stale();
    const batch=identifier_('year|'+sid),at=stamp_(Date.now()),writes=[];
    let changed=0;
    for(const account of records){
      const uid=opPath_(account).split('/').pop(),book=opData_(account);
      if(!opId_(uid)||!opOwn_(d.revisions,uid)||d.revisions[uid]!==book.revision)return stale();
      if(book.balance!==0)changed++;
      opLedger_(writes,account,uid,batch,by,'year',sid+' 年度重置 · '+d.reason,-book.balance,at);
    }
    if(!changed)return stale();
    const summary={count:records.length,changed};
    writes.push(change_(gate,{state:textField_('done'),finishedAt:at,...opFields_(summary)},['revisions']),
      opEnd_(job,'done',summary));
    return writes;
  });
}

function opHostInfo_(m,t){
  const day=opDate_(m.when).replace(/\//g,'-');
  const names=t.games.map(g=>typeof g==='string'?g:g.name).filter(Boolean);
  const games=names.join('、');
  // Same assignment and version as meetings/rewards.mjs. Unrelated saves preserve
  // pending deliveries, while a newer assignment supersedes an obsolete retry.
  const key=identifier_(JSON.stringify([m.id,t.host,day,names.map(n=>n.trim()).sort(),t.capacity]));
  const version=m.hostNoticeRevs?.[key];
  const signature=version?'host|'+key+'|'+version:JSON.stringify([m.id,t.host,day,games,t.capacity]);
  const mid=day.replace(/-/g,'')+identifier_(signature).slice(0,12);
  return {mid,games,date:day.slice(5).replace('-','/')};
}
function opDeliverHost_(job,proof,sid,rev,uid,mid,index,textFor){
  const by=job.fields.by.stringValue;
  const path='pilotOfficialChats/'+uid,ref=path+'/messages/'+mid;
  const existing=opData_(getDoc_(ref));
  if(existing)return existing.board===sid&&existing.system==='host'&&
    existing.rev===rev&&(existing.table===-1)===(index===-1);
  const receiver=roundPilot_(uid),user=getDoc_('users/'+uid);
  if(!receiver||!user)return false;
  const text=textFor();
  const chat=getDoc_(path),old=opData_(chat);
  const header=opFields_({lastId:mid,lastMode:'official',lastText:text,
    lastMemberId:old?.lastMode==='member'?old.lastId:old?.lastMemberId||null});
  const head=chat?change_(chat,header):newDoc_(path,header);
  const message=newDoc_(ref,opFields_({text,read:false,senderMode:'official',system:'host',board:sid,rev,table:index}));
  const audit=newDoc_(path+'/replyAudit/'+mid,opFields_({senderUid:by,scheduled:true}));
  for(const [w,fieldPath] of [[head,'lastAt'],[message,'sentAt'],[audit,'sentAt']])
    w.updateTransforms=[{fieldPath,setToServerValue:'REQUEST_TIME'}];
  commit_(proof.concat(uid===by?[]:receiver,[roundVerify_(user),roundVerify_(job),head,message,audit]));
  return true;
}

function opReleaseId_(sid,uid,prior){
  return prior.slice(0,8)+identifier_('release|'+sid+'|'+uid+'|'+prior).slice(0,12);
}

// Use only the delivery metadata for this board. A queued invitation is not a
// delivery and an earlier withdrawal may already have relieved this person.
function opLastAssignment_(sid,uid,cutoff){
  const docs=roundDocs_('messages',{field:{fieldPath:'board'},op:'EQUAL',value:textField_(sid)},
    'pilotOfficialChats/'+uid,['senderMode','system','board','rev','table','sentAt']);
  let last=null;
  for(const doc of docs){
    const msg=opData_(doc),mid=doc.name.split('/').pop();
    if(msg.system!=='host'||msg.senderMode!=='official'||msg.board!==sid||
       !Number.isInteger(msg.rev)||!Number.isInteger(msg.table)||msg.table< -1||
       !/^[0-9]{8}[0-9a-f]{12}$/.test(mid)||!(Date.parse(msg.sentAt)<=cutoff))continue;
    if(!last||msg.rev>last.rev||(msg.rev===last.rev&&msg.table===-1))last={...msg,mid};
  }
  return last&&last.table>=0?last:null;
}

function opReleaseMeeting_(job,proof,sid,people,rev){
  const cutoff=Date.parse(job.fields.due.timestampValue);
  let released=0,skipped=0;
  for(const uid of new Set(people)){
    if(!opId_(uid))continue;
    const prior=opLastAssignment_(sid,uid,cutoff);
    if(!prior||(rev&&prior.rev>=rev))continue;
    const mid=opReleaseId_(sid,uid,prior.mid);
    const date=mid.slice(4,6)+'/'+mid.slice(6,8);
    const text='原訂 '+date+' 的例會已取消，這次你不用開桌了，謝謝你的支援！';
    if(opDeliverHost_(job,proof,sid,rev||prior.rev+1,uid,mid,-1,()=>text))released++;
    else skipped++;
  }
  return {released,skipped};
}

function opCancelMeeting_(job){
  const d=opData_(job);
  if(!d.due||!opId_(d.sid)||opPath_(job)!=='clubMeetingJobs/cancel-'+d.sid)return;
  const board=getDoc_('meetingAdminPilot/'+d.sid),m=opData_(board);
  if(!m||m.id!==d.sid||m.status!=='已取消'||m.pilotSeats!==false||m.rev!==d.rev||
     m.cancelledBy!==d.by||m.cancelledAt!==d.due)throw Error('無法驗證例會取消紀錄');
  const proof=[roundVerify_(board)];
  if(m.registrationId){
    const round=getDoc_('clubMeetingRounds/'+m.registrationId),r=opData_(round);
    if(r?.state!=='cancelled'||r.seatingId!==d.sid||r.cancelledAt!==d.due||
       r.cancelledBy!==d.by||d.sid!=='round-'+m.registrationId)throw Error('無法驗證報名關聯');
    proof.push(roundVerify_(round));
  }
  const sender=staffProof_(d.by);
  // Older boards did not store the last notified UIDs. Restrict that fallback
  // to this one roster and only when the meeting had host mail scheduled.
  const candidates=m.hostMail?Object.keys(m.hostMail):[];
  // A save from an older tab may have left a partial snapshot. A table host
  // is only a candidate and still needs a matching delivered invitation.
  if(m.hostMail)for(const table of m.tables||[])if(table.host)candidates.push(table.host);
  if(m.when&&!m.hostMail&&roundDocs_('clubMeetingJobs',{field:{fieldPath:'sid'},op:'EQUAL',value:textField_(d.sid)})
     .some(j=>j.fields.kind.stringValue==='hosts'))candidates.push(...Object.keys(m.roster||{}));
  const result=sender?opReleaseMeeting_(job,proof.concat(sender),d.sid,candidates,d.rev):{released:0};
  const marker=getDoc_('clubMeetingState/seating'),writes=proof.slice();
  if(marker?.fields.sid?.stringValue===d.sid)writes.push({delete:marker.name,currentDocument:{updateTime:marker.updateTime}});
  writes.push(opEnd_(job,sender?'done':'blocked',result));
  commit_(writes);
}

function opHosts_(job){
  const d=opData_(job);
  if(!opId_(d.sid))return;
  const board=getDoc_('meetingAdminPilot/'+d.sid),m=opData_(board);
  const sender=staffProof_(d.by);
  if(!sender||!m||m.id!==d.sid||!m.when||['已結束','已取消'].includes(m.status)||m.rev<d.rev)return commit_([opEnd_(job,'skipped')]);
  const proof=sender.concat(roundVerify_(board));
  if(m.registrationId){
    const linked=getDoc_('clubMeetingRounds/'+m.registrationId);
    if(linked?.fields.state.stringValue!=='closed')return commit_([opEnd_(job,'skipped')]);
    proof.push(roundVerify_(linked));
  }
  let count=0,released=0;
  const deliver=(...args)=>opDeliverHost_(job,proof,m.id,d.rev,...args);
  for(const [index,t] of m.tables.entries()){
    const uid=t.host;
    if(t.closed||!opId_(uid)||!t.games?.length||!opOwn_(m.roster,uid)||m.places[uid]?.table!==t.id||+m.places[uid].seat!==1)continue;
    const {mid,games,date}=opHostInfo_(m,t);
    if(!d.ids.includes(mid))continue;
    if(deliver(uid,mid,index,()=>{
      const name=getDoc_('memberNames/'+uid)?.fields.realName?.stringValue||
        getDoc_('pilotMemberPoints/'+uid)?.fields.realName?.stringValue||m.roster[uid];
      return '本週例會('+date+')就麻煩 '+name+' 開桌，'+games+'，預計人數 '+t.capacity+' 人，謝謝。';
    }))count++;
  }
  // A withdrawal must reference an actual invitation in this recipient's private
  // conversation. A newer assignment invalidates this request, even after a retry.
  for(const [uid,prior] of Object.entries(d.removed||{})){
    const entry=m.hostMail?.[uid];
    if(!opId_(uid)||!entry?.removed||entry.rev!==d.rev||m.tables.some(t=>t.host===uid)||
        !/^[0-9]{8}[0-9a-f]{12}$/.test(prior))continue;
    const mid=opReleaseId_(m.id,uid,prior);
    if(entry.mid!==mid||!d.ids.includes(mid))continue;
    const old=opData_(getDoc_('pilotOfficialChats/'+uid+'/messages/'+prior));
    if(old?.board!==m.id||old.system!=='host'||old.senderMode!=='official'||!(old.table>=0&&old.rev<d.rev)||
        !(Date.parse(old.sentAt)<=Date.parse(d.due)))continue;
    const date=mid.slice(4,6)+'/'+mid.slice(6,8);
    if(deliver(uid,mid,-1,()=>'原訂 '+date+' 的例會開桌安排已調整，這次例會你不用開桌了，謝謝你的支援！')){
      count++;released++;
    }
  }
  commit_([opEnd_(job,'done',{count,released})]);
}

// The site bell reads the same small feed item for every member. Only registered
// phones need a delivery receipt. FCM data never contains a title, a name or a URL.
function opForum_(job){
  const {sid,by,due}=opData_(job);
  const card=getDoc_('clubForumPosts/'+sid),post=getDoc_('guides/'+sid);
  const proof=staffProof_(by);
  const age=Date.now()-Date.parse(due);
  if(!proof||!card||!post||post.fields.status?.stringValue!=='published'||
    card.fields.at.timestampValue!==due||post.fields.forumNotifiedAt?.timestampValue!==due||age>3600000)
    return commit_([opEnd_(job,'skipped')]);
  const root=opPath_(job)+'/phones/';
  const phones=roundDocs_('pilotBroadcastPhones').filter(phone=>Date.parse(phone.fields.since?.timestampValue)<=Date.parse(due));
  const ids=phones.map(p=>p.name.split('/').pop()).filter(opId_);
  const docs=opDocuments_(ids.flatMap(uid=>['users/'+uid,'clubAccess/'+uid,root+uid]),null,['enabled','state']);
  const start=Date.now();
  let attempts=0,accepted=0,unconfirmed=0;
  for(const phone of phones){
    const uid=phone.name.split('/').pop();
    if(!opId_(uid)||!docs.get('users/'+uid)||docs.get('clubAccess/'+uid)?.fields?.enabled?.booleanValue===false)continue;
    const receipt=root+uid,prior=docs.get(receipt);
    if(prior){
      attempts++;
      if(prior.fields?.state.stringValue==='accepted')accepted++;
      if(['attempted','unconfirmed'].includes(prior.fields?.state.stringValue))unconfirmed++;
      continue;
    }
    if(Date.now()-start>40000)return;
    const claim=newDoc_(receipt,{state:textField_('attempted'),at:stamp_(Date.now())});
    const checks=proof.concat([roundVerify_(phone),roundVerify_(card),roundVerify_(job),roundVerify_(docs.get('users/'+uid))]);
    const access=docs.get('clubAccess/'+uid);
    if(access)checks.push(roundVerify_(access));
    commit_(checks.concat(claim));
    attempts++;
    let state='unconfirmed';
    try{
      state=sendPhone_(phone,{kind:'forum-post',runId:sid,uid,adminAuthor:card.fields.authorUid.stringValue===ADMIN?'1':'0'}).stringValue;
    }catch(err){
      // Retry only explicit throttling or server rejection. A timeout could mean delivered.
      const n=Number(job.fields.retries?.integerValue||0);
      if(/HTTP (429|5[0-9]{2})$/.test(err.message)&&n<3){
        const retry=change_(job,{retries:roundInt_(n+1),nextTry:stamp_(Date.now()+60000*(n+1))});
        commit_([retry,{delete:DB_NAME_+receipt}]);return;
      }
    }
    commit_([change_(getDoc_(receipt),{state:textField_(state)})]);
    if(state==='accepted')accepted++;
    if(state==='unconfirmed')unconfirmed++;
  }
  commit_([opEnd_(job,'done',{attempts,accepted,unconfirmed})]);
}
