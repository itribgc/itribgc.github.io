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
