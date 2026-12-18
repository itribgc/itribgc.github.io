const PROJECT = 'itribgc-0';
const ADMIN = 'oZ47YsZDQSdXPgu5igBFk7L3Rrf2';
const DOCUMENTS = 'https://firestore.googleapis.com/v1/projects/' + PROJECT + '/databases/(default)/documents';
const SEND = 'https://fcm.googleapis.com/v1/projects/' + PROJECT + '/messages:send';

function googleRequest_(url, method, body) {
  return UrlFetchApp.fetch(url, {method:method, headers:{Authorization:'Bearer '+ScriptApp.getOAuthToken()},
    contentType:'application/json', payload:JSON.stringify(body), muteHttpExceptions:true});
}

function checkNotificationConnection() {
  const db = googleRequest_(DOCUMENTS+':runQuery','post',{structuredQuery:{from:[{collectionId:'pilotPushDeviceTests'}],limit:1,select:{fields:[{fieldPath:'state'}]}}});
  const push = googleRequest_(SEND,'post',{validate_only:true,message:{topic:'pilot-readiness',data:{check:'1'}}});
  console.log('Firestore query HTTP '+db.getResponseCode()+'; FCM validate_only HTTP '+push.getResponseCode());
  if (db.getResponseCode()!==200 || push.getResponseCode()!==200) throw Error('推播服務連線檢查未通過');
}

function enableDeviceTestQueue() {
  checkNotificationConnection();
  const lock=LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    if (!ScriptApp.getProjectTriggers().some(trigger=>trigger.getHandlerFunction()==='processDeviceTests')) {
      ScriptApp.newTrigger('processDeviceTests').timeBased().everyMinutes(1).create();
    }
    console.log('管理員裝置測試排程已啟用');
  } finally { lock.releaseLock(); }
}

function writeState_(doc, state, removeToken) {
  const masks='updateMask.fieldPaths=state'+(removeToken?'&updateMask.fieldPaths=token':'');
  const url='https://firestore.googleapis.com/v1/'+doc.name+'?'+masks+'&currentDocument.updateTime='+encodeURIComponent(doc.updateTime);
  const response=googleRequest_(url,'patch',{fields:{state:{stringValue:state}}});
  if (response.getResponseCode()===200) return JSON.parse(response.getContentText());
  throw Error('狀態更新未完成 HTTP '+response.getResponseCode());
}

function processDeviceTests() {
  const lock=LockService.getScriptLock();
  if (!lock.tryLock(1000)) return;
  try {
    try { processSchedules_(); } catch (error) { console.warn('廣播排程查詢失敗 '+error.message); }
    try { processMeetingForms_(); } catch (error) { console.warn('通知或例會任務待重試 '+error.message); }
    try { processChatNotices_(); } catch (error) { console.warn('聊天室通知待重試 '+error.message); }
    const query={structuredQuery:{from:[{collectionId:'pilotPushDeviceTests'}],where:{fieldFilter:{
      field:{fieldPath:'state'},op:'EQUAL',value:{stringValue:'pending'}}},limit:10}};
    const response=googleRequest_(DOCUMENTS+':runQuery','post',query);
    if (response.getResponseCode()!==200) throw Error('無法取得待處理測試 HTTP '+response.getResponseCode());
    for (const row of JSON.parse(response.getContentText())) {
      const doc=row.document;
      if (!doc) continue;
      const fields=doc.fields, id=doc.name.split('/').pop(), token=fields.token?.stringValue;
      const age=Date.now()-Date.parse(fields.requestedAt?.timestampValue);
      if (fields.uid?.stringValue!==ADMIN || !/^[a-zA-Z0-9]{20}$/.test(id) ||
          !token || token.length>4096 || !Number.isFinite(age) || age<0 || age>600000) {
        writeState_(doc,'expired',true);
        continue;
      }
      // Claim before contacting FCM. An ambiguous network failure must not trigger a duplicate.
      const claimed=writeState_(doc,'attempted',true);
      const result=googleRequest_(SEND,'post',{message:{token,data:{kind:'pilot-device-test',requestId:id},webpush:{headers:{TTL:'300'}}}});
      writeState_(claimed,result.getResponseCode()===200?'accepted':'failed',false);
    }
  } finally { lock.releaseLock(); }
}
const DB_NAME_ = 'projects/'+PROJECT+'/databases/(default)/documents/';
const WEEK_MS_ = 7*86400000;
function getDoc_(path) {
  const res=UrlFetchApp.fetch(DOCUMENTS+'/'+path,{headers:{Authorization:'Bearer '+ScriptApp.getOAuthToken()},muteHttpExceptions:true});
  if(res.getResponseCode()===404)return null;
  if(res.getResponseCode()!==200)throw Error('資料讀取 HTTP '+res.getResponseCode());
  return JSON.parse(res.getContentText());
}
function commit_(writes) {
  const res=googleRequest_(DOCUMENTS+':commit','post',{writes});
  if(res.getResponseCode()!==200)throw Error('資料交易 HTTP '+res.getResponseCode());
}
function change_(doc, fields, remove) {
  return {update:{name:doc.name,fields},updateMask:{fieldPaths:Object.keys(fields).concat(remove||[])},
    currentDocument:{updateTime:doc.updateTime}};
}
function textField_(s){return {stringValue:s};}
function stamp_(t){return {timestampValue:new Date(t).toISOString()};}
function identifier_(s){
  return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,s).slice(0,10).map(b=>('0'+((b+256)%256).toString(16)).slice(-2)).join('');
}
function staffProof_(uid){
  if(uid===ADMIN)return [];
  if(typeof uid!=='string'||!uid||uid.length>128||uid.includes('/'))return null;
  if(getDoc_('clubAccess/'+uid)?.fields.enabled.booleanValue===false)return null;
  const role=getDoc_('clubRoles/'+uid);
  return role?.fields.active?.booleanValue===true?[{verify:role.name,currentDocument:{updateTime:role.updateTime}}]:null;
}
function newDoc_(path,fields){return {update:{name:DB_NAME_+path,fields},currentDocument:{exists:false}};}

function sendPhone_(phone,data) {
  const result=googleRequest_(SEND,'post',{message:{token:phone.fields.token.stringValue,
    data:{...data,device:phone.fields.device.stringValue},
    webpush:{headers:{TTL:'3600',Urgency:'high'}}}});
  const status=result.getResponseCode();
  if(status!==200 && status!==404 && status!==400)throw Error('手機通知 HTTP '+status);
  return textField_(status===200?'accepted':status===404?'expired':'rejected');
}
function notifyPhone_(receipt,when,runId,uid,kind) {
  if(receipt.fields.push)return;
  const phone=getDoc_('pilotBroadcastPhones/'+uid);
  if(!phone||Date.parse(phone.fields.since.timestampValue)>Date.parse(when))return;
  const push=sendPhone_(phone,{kind:'scheduled-broadcast',runId,uid,...(kind==='scheduled-broadcast'?{}:{format:kind})});
  commit_([change_(receipt,{push})]);
}
function notifyStaffPhones_(member,runId,when){
  const msgPath='pilotOfficialChats/'+member+'/messages/'+runId;
  const msg=getDoc_(msgPath);
  if(!msg||msg.fields.read?.booleanValue!==false||msg.fields.senderUid?.stringValue!==member)return;
  const query={from:[{collectionId:'pilotBroadcastPhones'}],orderBy:[{field:{fieldPath:'__name__'},direction:'ASCENDING'}],limit:40};
  let failed=false;
  while(true){
    const response=googleRequest_(DOCUMENTS+':runQuery','post',{structuredQuery:query});
    if(response.getResponseCode()!==200)throw Error('無法讀取測試裝置');
    const phones=JSON.parse(response.getContentText()).map(row=>row.document).filter(Boolean);
    for(const phone of phones){
      const uid=phone.name.split('/').pop();
      try{
        if(Date.parse(phone.fields.since.timestampValue)>Date.parse(when)||!staffProof_(uid))continue;
        const receipt=msgPath+'/staffPushReceipts/'+uid;
        if(getDoc_(receipt))continue;
        const push=sendPhone_(phone,{kind:'staff-inbox',uid,member,runId});
        commit_([newDoc_(receipt,{push})]);
      }catch(error){failed=true;console.warn('幹部裝置待重試 '+error.message);}
    }
    if(phones.length<query.limit)break;
    query.startAt={values:[{referenceValue:phones[phones.length-1].name}],before:false};
  }
  if(failed)throw Error('部分幹部裝置待重試');
}
function notifyScheduled_(receiptPath,runId,uid) {
  const receipt=getDoc_(receiptPath);
  notifyPhone_(receipt,receipt.fields.at.timestampValue,runId,uid,'scheduled-broadcast');
}

function notifyLatestChat_(chat){
  const fields=chat.fields,uid=chat.name.split('/').pop(),mid=fields.lastId?.stringValue;
  if(!/^[a-zA-Z0-9]{20}$/.test(mid)||!staffProof_(uid))return;
  if(fields.lastMode?.stringValue==='member')return notifyStaffPhones_(uid,mid,fields.lastAt.timestampValue);
  if(fields.lastMode?.stringValue!=='official')return;
  const audit=getDoc_('pilotOfficialChats/'+uid+'/replyAudit/'+mid);
  if(!audit||audit.fields.scheduled||audit.fields.push||!staffProof_(audit.fields.senderUid.stringValue))return;
  const delivery=getDoc_('pilotOfficialBroadcasts/'+mid+'/deliveries/'+uid);
  if(delivery?.fields.push)return;
  notifyPhone_(audit,fields.lastAt.timestampValue,mid,uid,delivery?'immediate-broadcast':'official-reply');
}

// Observe committed chat summaries, including writes from older clients. When several
// messages arrive in a burst, the phone only needs the latest one in each conversation.
function processChatNotices_(){
  const properties=PropertiesService.getScriptProperties(),key='pilotLatestChatCursor';
  const saved=properties.getProperty(key);
  if(!saved){properties.setProperty(key,JSON.stringify({time:new Date().toISOString()}));return;}
  const cursor=JSON.parse(saved),oldest=Date.now()-3600000;
  if(Date.parse(cursor.time)<oldest){cursor.time=new Date(oldest).toISOString();delete cursor.name;}
  const values=[{timestampValue:cursor.time}];
  if(cursor.name)values.push({referenceValue:cursor.name});
  const query={from:[{collectionId:'pilotOfficialChats'}],
    select:{fields:['lastId','lastMode','lastAt'].map(fieldPath=>({fieldPath}))},
    orderBy:['lastAt','__name__'].map(fieldPath=>({field:{fieldPath},direction:'ASCENDING'})),
    startAt:{values,before:false},limit:40};
  const response=googleRequest_(DOCUMENTS+':runQuery','post',{structuredQuery:query});
  if(response.getResponseCode()!==200)throw Error('聊天室查詢 HTTP '+response.getResponseCode());
  const rows=JSON.parse(response.getContentText());
  let checkpoint=null,failed=false;
  for(const {document} of rows){
    if(!document)continue;
    try{notifyLatestChat_(document);}
    catch(error){failed=true;console.warn('手機通知待重試 '+error.message);}
    if(!failed)checkpoint={time:document.fields.lastAt.timestampValue,name:document.name};
  }
  if(checkpoint)properties.setProperty(key,JSON.stringify(checkpoint));
}

function sendScheduled_(job, runId, uid, actorProof) {
  if(typeof uid!=='string'||!uid||uid.length>128||uid.includes('/'))return false;
  const root='pilotOfficialBroadcasts/'+runId;
  const recipientProof=staffProof_(uid);
  if(!recipientProof)return false;
  const receiptPath=root+'/deliveries/'+uid;
  const f=job.fields,all=f.group?.stringValue==='all',chatPath='pilotOfficialChats/'+uid;
  if(getDoc_(receiptPath)){if(!all)notifyScheduled_(receiptPath,runId,uid);return true;}
  const proofs=actorProof.concat(uid===f.senderUid.stringValue?[]:recipientProof);
  if(all){
    const notice=newDoc_(chatPath+'/notices/'+runId,{title:f.title,body:f.body,target:f.target||textField_('')});
    const receipt=newDoc_(receiptPath,{by:f.senderUid});
    const queued=newDoc_('clubMeetingJobs/notice-'+runId+'-'+uid,{kind:textField_('announcement'),bid:textField_(runId),uid:textField_(uid)});
    for(const [write,fieldPath] of [[notice,'at'],[receipt,'at'],[queued,'due']])
      write.updateTransforms=[{fieldPath,setToServerValue:'REQUEST_TIME'}];
    commit_(proofs.concat([notice,receipt,queued]));
    return true;
  }
  const chat=getDoc_(chatPath);
  const text=textField_(f.title.stringValue+'\n'+f.body.stringValue);
  const summary={lastId:textField_(runId),lastMode:textField_('official'),lastText:text,
    lastMemberId:chat?.fields.lastMode?.stringValue==='member'?chat.fields.lastId:chat?.fields.lastMemberId||{nullValue:null}};
  const head=chat?change_(chat,summary):newDoc_(chatPath,summary);
  const message=newDoc_(chatPath+'/messages/'+runId,{text,senderMode:textField_('official'),read:{booleanValue:false}});
  if(f.target?.stringValue)message.update.fields.target=f.target;
  const audit=newDoc_(chatPath+'/replyAudit/'+runId,{senderUid:f.senderUid,scheduled:{booleanValue:true}});
  const receipt=newDoc_(root+'/deliveries/'+uid,{by:f.senderUid});
  for(const [write,fieldPath] of [[head,'lastAt'],[message,'sentAt'],[audit,'sentAt'],[receipt,'at']])
    write.updateTransforms=[{fieldPath,setToServerValue:'REQUEST_TIME'}];
  commit_(proofs.concat([head,message,audit,receipt]));
  notifyScheduled_(receiptPath,runId,uid);
  return true;
}

// Reuse the existing clock query. A phone never receives the message body or a URL
// via FCM: the signed-in worker reads its own authorised notice when the push arrives.
function announcementJob_(job) {
  const f=job.fields,uid=f.uid.stringValue,bid=f.bid.stringValue,root='pilotOfficialBroadcasts/'+bid;
  const path=root+'/deliveries/'+uid,delivery=getDoc_(path);
  const finish=state=>commit_([change_(job,{finishedAt:stamp_(Date.now()),state:textField_(state)},['due'])]);
  if(!delivery||delivery.fields.push){finish(delivery?.fields.push?.stringValue||'skipped');return;}
  const sender=staffProof_(delivery.fields.by.stringValue),recipient=staffProof_(uid);
  if(!sender||!recipient||Date.now()-Date.parse(delivery.fields.at.timestampValue)>3600000){finish('skipped');return;}
  const phone=getDoc_('pilotBroadcastPhones/'+uid);
  if(!phone||Date.parse(phone.fields.since.timestampValue)>Date.parse(delivery.fields.at.timestampValue)){
    finish('not-registered');return;
  }
  const notice=getDoc_('pilotOfficialChats/'+uid+'/notices/'+bid);
  if(!notice?.fields.body||notice.fields.at.timestampValue!==delivery.fields.at.timestampValue){finish('skipped');return;}
  // Claim before the external call. Never automatically resend after an ambiguous timeout.
  const proof=sender.concat(uid===delivery.fields.by.stringValue?[]:recipient);
  commit_(proof.concat([roundVerify_(phone),roundVerify_(notice),roundVerify_(job),change_(delivery,{push:textField_('attempted')})]));
  let state;
  try{
    state=sendPhone_(phone,{kind:'site-announcement',runId:bid,uid}).stringValue;
  }catch(err){
    const attempts=Number(f.attempts?.integerValue||0)+1;
    if(/HTTP (429|5[0-9]{2})$/.test(err.message)&&attempts<4){
      commit_([change_(getDoc_(path),{},['push']),change_(job,{attempts:roundInt_(attempts),due:stamp_(Date.now()+attempts*60000)})]);
      return;
    }
    state='unconfirmed';
  }
  commit_([change_(getDoc_(path),{push:textField_(state)}),change_(job,{finishedAt:stamp_(Date.now()),state:textField_(state)},['due'])]);
}

function executeSchedule_(job) {
  let f=job.fields;
  if(!['pending','running'].includes(f.state?.stringValue))return;
  const actorProof=staffProof_(f.senderUid.stringValue);
  if(!actorProof){commit_([change_(job,{state:textField_('blocked')},['dueAt'])]);return;}
  const due=Date.parse((f.occurrenceAt||f.dueAt).timestampValue);
  const runId=identifier_(job.name+'|'+due), root='pilotOfficialBroadcasts/'+runId;
  if(f.state.stringValue==='pending'){
    const record=newDoc_(root,{title:f.title,body:f.body,audience:f.audience,recipients:f.recipients,senderUid:f.senderUid});
    if(f.group)record.update.fields.group=f.group;
    if(f.target)record.update.fields.target=f.target;
    record.updateTransforms=[{fieldPath:'createdAt',setToServerValue:'REQUEST_TIME'}];
    commit_(actorProof.concat([record,change_(job,{state:textField_('running'),occurrenceAt:stamp_(due)})]));
    job=getDoc_(job.name.slice(DB_NAME_.length));f=job.fields;
  }
  let failed=0, skipped=0;
  for(const value of f.recipients.arrayValue.values){
    try{if(!sendScheduled_(job,runId,value.stringValue,actorProof))skipped++;}
    catch{failed++;}
  }
  const attempts=Number(f.attempts?.integerValue||0)+1;
  if(failed && attempts<4){
    commit_([change_(job,{attempts:{integerValue:String(attempts)},dueAt:stamp_(Date.now()+attempts*60000)})]);return;
  }
  const next={lastRun:textField_(runId),lastSkipped:{integerValue:String(skipped)},lastFailed:{integerValue:String(failed)},
    revision:{integerValue:String(Number(f.revision.integerValue)+1)}};
  const remove=['occurrenceAt','attempts'];
  if(f.repeat.booleanValue){
    next.state=textField_('pending');next.dueAt=stamp_(due+Math.max(1,Math.floor((Date.now()-due)/WEEK_MS_)+1)*WEEK_MS_);
  }else{next.state=textField_(failed?'partial':'finished');remove.push('dueAt');}
  commit_([change_(job,next,remove)]);
}
function processSchedules_(){
  const query={structuredQuery:{from:[{collectionId:'pilotBroadcastSchedules'}],where:{fieldFilter:{
    field:{fieldPath:'dueAt'},op:'LESS_THAN_OR_EQUAL',value:stamp_(Date.now())}},orderBy:[{field:{fieldPath:'dueAt'},direction:'ASCENDING'}],limit:5}};
  const res=googleRequest_(DOCUMENTS+':runQuery','post',query);
  if(res.getResponseCode()!==200)throw Error('排程查詢 HTTP '+res.getResponseCode());
  for(const row of JSON.parse(res.getContentText())){
    if(row.document){try{executeSchedule_(row.document);}catch(e){console.warn('排程待重試 '+e.message);}}
  }
}
