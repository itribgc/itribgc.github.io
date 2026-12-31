// Dedicated owner-deployed web app. No login redirects, general file browser,
// client-specified destinations or caller-supplied Drive IDs. Never log requests.
const VERSION_='catalog-video-1';
const OWNER_='214A29E3786C3A9CF40F50F3BD73ECCA2AAEFBA0970B2D548CC30314FA823572';
const ROOT_='projects/itribgc-0/databases/(default)/documents';
const INDEX_='/clubLessonIndexes/current', RELAY_='/clubLessonRelay/last';
const CHUNK_=3*1024*1024, MAX_=100*1024*1024, DAY_=86400000;
const TYPES_={mp4:'video/mp4',mov:'video/quicktime',webm:'video/webm'};
function props_(){return PropertiesService.getScriptProperties();}
function digest_(value){
 return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,value,Utilities.Charset.UTF_8)
  .map(function(x){return ('0'+(x&255).toString(16)).slice(-2);}).join('').toUpperCase();
}
function fail_(code){throw {catalogCode:code};}
function out_(obj){return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);}
function quota_(){
 const about=Drive.About.get({fields:'user(emailAddress),storageQuota(usage,limit)'});
 if(digest_(String(about.user.emailAddress).trim().toLowerCase())!==OWNER_)fail_('owner');
 const q=about.storageQuota;
 return {remaining:q.limit?Math.max(0,Number(q.limit)-Number(q.usage)):null};
}
// Manually run this once as the designated owner. Existing secrets survive upgrades.
function setup(){
 quota_();
 const p=props_();
 if(!p.getProperty('seal'))p.setProperty('seal',Utilities.getUuid()+Utilities.getUuid());
 const id=Drive.Files.generateIds({count:1,space:'drive'}).ids[0];
 if(!id)fail_('drive');
 p.setProperty('version',VERSION_);
 console.log('Ready '+VERSION_+' / '+digest_(p.getProperty('seal')));
}
// Owner-only integration probe, never reachable from doPost. Never sends the last
// byte or creates/shares a file. Drive expires the unfinished upload itself.
function verifyTransfer(){
 quota_();
 const j={bytes:524288,offset:0,mime:TYPES_.mp4};
 const r=drive_('https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&fields=id','post','application/json',
   {'X-Upload-Content-Type':j.mime,'X-Upload-Content-Length':String(j.bytes)},JSON.stringify({name:'transport-check.mp4',mimeType:j.mime}));
 j.url=header_(r,'location');
 if(r.getResponseCode()!==200||!j.url)throw Error('session '+r.getResponseCode());
 transfer_(j,new Array(262144).fill(0));
 if(j.offset!==262144)throw Error('part');
 transfer_(j,[]);
 if(j.offset!==262144)throw Error('resume');
 console.log('Drive transport verified');
}
// Request metadata belongs only to this verified uploader. No session URL, file
// ID, bearer token, name or other staff member's queue is ever returned.
function inspect_(q){
 const j=JSON.parse(props_().getProperty('open.'+digest_(q.uid))||'null');
 const pending=j&&Date.now()-j.started<DAY_?
   {key:j.key,bgg:j.bgg,rev:j.rev,job:j.job,offset:j.offset,bytes:j.bytes,fingerprint:j.fingerprint}:null;
 return {ok:true,service:VERSION_,remaining:quota_().remaining,chunk:CHUNK_,max:MAX_,pending:pending};
}
function doGet(){
 const p=props_(),seal=p.getProperty('seal');
 return out_({service:VERSION_,ready:!!seal&&p.getProperty('version')===VERSION_,fingerprint:seal?digest_(seal):''});
}
function doPost(e){
 try{
  const raw=e&&e.postData&&e.postData.contents;
  if(!raw||raw.length>CHUNK_*4/3+18000)fail_('request');
  const q=JSON.parse(raw);
  if(!q||!['check','start','part','probe','finish','hide','base'].includes(q.action))fail_('request');
  if(!/^[\w-]{1,128}$/.test(q.uid||'')||typeof q.token!=='string'||q.token.length>12000||
     !/^[\w-]+\.[\w-]+\.[\w-]+$/.test(q.token))fail_('denied');
  if(props_().getProperty('version')!==VERSION_||!props_().getProperty('seal'))fail_('setup');
  authorize_(q);
  if(q.action==='check')return out_(inspect_(q));
  if(typeof q.job!=='string'||!/^[0-9a-f]{32}$/.test(q.job))fail_('request');
  // The lock is held for one slice, never while the browser selects or reads a file.
  const lock=LockService.getScriptLock();
  if(!lock.tryLock(12000))fail_('busy');
  try{return out_(Object.assign({ok:true},dispatch_(q)));}
  finally{lock.releaseLock();}
 }catch(err){
  return out_({ok:false,error:err&&err.catalogCode||'temporary'});
 }
}
function fire_(q,path,payload){
 const opts={method:payload?'post':'get',headers:{Authorization:'Bearer '+q.token},
  muteHttpExceptions:true,followRedirects:false};
 if(payload){opts.contentType='application/json';opts.payload=JSON.stringify(payload);}
 const r=UrlFetchApp.fetch('https://firestore.googleapis.com/v1/'+ROOT_+path,opts),status=r.getResponseCode();
 if(status===404&&!payload)return null;
 if(status===403||status===401)fail_('denied');
 if(status===409||status===412)fail_('conflict');
 if(status!==200)fail_('firestore');
 return JSON.parse(r.getContentText());
}
function authorize_(q){
 // Only Firestore can validate the Firebase token, member access and current role.
 // A missing marker is valid ONLY inside a successful, authorized batchGet reply.
 const path=ROOT_+'/clubLessonGate/'+q.uid;
 const rows=fire_(q,':batchGet',{documents:[path]});
 const row=Array.isArray(rows)?rows[0]:rows;
 if(!row||row.missing!==path)fail_('denied');
}
function str_(s){return {stringValue:s};}
function int_(i){return {integerValue:String(i)};}
function unwrap_(f){
 const c=f&&f.mapValue&&f.mapValue.fields;
 if(!c)return null;
 return {rev:Number(c.rev.integerValue),mode:c.mode.stringValue,drive:c.drive.stringValue,
  seconds:Number(c.seconds.integerValue),bgg:Number(c.bgg.integerValue)};
}
function readIndex_(q,key){
 const src=fire_(q,INDEX_);
 const clips=src?src.fields.clips.mapValue.fields||{}:{};
 const old=unwrap_(clips[key]);
 return {clips:clips,rev:old?old.rev:0,condition:src?{updateTime:src.updateTime}:{exists:false}};
}
function checkEdit_(q){
 if(typeof q.key!=='string'||!q.key||q.key.length>400||/[\x00-\x1f\x7f]|^__.*__$/.test(q.key)||
    Object.prototype.hasOwnProperty.call(Object.prototype,q.key)||!Number.isSafeInteger(q.rev)||q.rev<0||
    !Number.isSafeInteger(q.bgg)||q.bgg<0||q.bgg>999999999)fail_('request');
}
function receipt_(q){
 const record=fire_(q,'/clubLessonChanges/'+q.job);
 if(!record)return null;
 const f=record.fields;
 if(f.uid.stringValue!==q.uid)fail_('denied');
 return {published:true,key:f.key.stringValue,clip:unwrap_(f.clip)};
}
function publish_(q,j,mode,seconds){
 const index=readIndex_(q,j.key);
 if(index.rev!==j.rev)fail_('conflict');
 const clip={mapValue:{fields:{rev:int_(j.rev+1),mode:str_(mode),bgg:int_(j.bgg),
   drive:str_(mode==='show'?j.id:''),seconds:int_(seconds)}}};
 const old=index.clips[j.key]||{nullValue:null};
 index.clips[j.key]=clip;
 const change={uid:str_(q.uid),key:str_(j.key),clip:clip,previous:old,bytes:int_(j.bytes||0)};
 const stamp=[{fieldPath:'at',setToServerValue:'REQUEST_TIME'}];
 const writes=[
  {update:{name:ROOT_+INDEX_,fields:{key:str_(j.key),clips:{mapValue:{fields:index.clips}}}},currentDocument:index.condition},
  {update:{name:ROOT_+RELAY_,fields:{job:str_(q.job),uid:str_(q.uid),proof:str_(props_().getProperty('seal'))}},updateTransforms:stamp},
  {update:{name:ROOT_+'/clubLessonChanges/'+q.job,fields:change},updateTransforms:stamp,currentDocument:{exists:false}}
 ];
 fire_(q,':commit',{writes:writes});
 return {published:true,key:j.key,clip:unwrap_(clip)};
}
function folder_(){
 const p=props_(),old=p.getProperty('folder');
 if(old){
  const f=Drive.Files.get(old,{fields:'id,trashed,ownedByMe,mimeType,permissions(type),appProperties'});
  if(!f.ownedByMe||f.trashed||f.mimeType!=='application/vnd.google-apps.folder'||f.appProperties.catalog!=='lessons'||
     !f.permissions||f.permissions.length!==1)fail_('folder');
  return old;
 }
 const id=Drive.Files.create({name:'守夜人典籍｜規則教學影片',mimeType:'application/vnd.google-apps.folder',
    appProperties:{catalog:'lessons'}},null,{fields:'id'}).id;
 p.setProperty('folder',id);
 return id;
}
function drive_(url,method,type,headers,body){
 if(!/^https:\/\/(?:www|content)\.googleapis\.com\/upload\/drive\/v3\/files\?/.test(url))fail_('drive');
 headers.Authorization='Bearer '+ScriptApp.getOAuthToken();
 return UrlFetchApp.fetch(url,{method:method,contentType:type,headers:headers,payload:body,
    muteHttpExceptions:true,followRedirects:false});
}
function header_(r,key){
 const h=r.getHeaders();
 for(const n in h)if(n.toLowerCase()===key)return String(h[n]);
 return '';
}
function create_(q){
 if(typeof q.ext!=='string'||!Object.prototype.hasOwnProperty.call(TYPES_,q.ext)||
    !Number.isSafeInteger(q.bytes)||q.bytes<128||q.bytes>MAX_||
    typeof q.title!=='string'||!q.title.trim()||q.title.length>200||
    typeof q.fingerprint!=='string'||!/^[a-f0-9]{64}$/.test(q.fingerprint))fail_('file');
 const quota=quota_();
 if(quota.remaining!==null&&quota.remaining<q.bytes)fail_('space');
 if(readIndex_(q,q.key).rev!==q.rev)fail_('conflict');
 const mime=TYPES_[q.ext],id=Drive.Files.generateIds({count:1,space:'drive'}).ids[0],folder=folder_();
 const name=q.title.replace(/[\\/:*?"<>|\x00-\x1f\x7f]/g,' ').trim().slice(0,100);
 const meta={id:id,name:name+'｜規則教學 · '+q.job.slice(0,8)+'.'+q.ext,mimeType:mime,
  parents:[folder],appProperties:{lesson:q.job}};
 const r=drive_('https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&fields=id','post','application/json',
  {'X-Upload-Content-Type':mime,'X-Upload-Content-Length':String(q.bytes)},JSON.stringify(meta));
 const url=header_(r,'location');
 if(r.getResponseCode()!==200||!url)fail_('drive');
 return {job:q.job,started:Date.now(),id:id,folder:folder,mime:mime,bytes:q.bytes,url:url,
  key:q.key,bgg:q.bgg,rev:q.rev,offset:0,fingerprint:q.fingerprint};
}
function meta_(j){
 const data=Drive.Files.get(j.id,{fields:'id,ownedByMe,parents,trashed,mimeType,size,videoMediaMetadata,hasThumbnail,permissions(type,role,allowFileDiscovery),appProperties'});
 if(data.id!==j.id||!data.ownedByMe||data.trashed||!data.parents||data.parents[0]!==j.folder||
   !data.appProperties||data.appProperties.lesson!==j.job||Number(data.size)!==j.bytes||data.mimeType!==j.mime)fail_('verify');
 return data;
}
function transfer_(j,body){
 const end=j.offset+body.length;
 const range='bytes '+(body.length?j.offset+'-'+(end-1):'*')+'/'+j.bytes;
 const r=drive_(j.url,'put',j.mime,{'Content-Range':range},body.length?body:'');
 const code=r.getResponseCode();
 if(code===308){
  const found=header_(r,'range').match(/^bytes=0-(\d+)$/i);
  j.offset=found?Number(found[1])+1:0;
 }else if(code===200||code===201){
  if(JSON.parse(r.getContentText()).id!==j.id)fail_('verify');
  j.offset=j.bytes;
 }else if(code===404||code===410||code===409){
  // A lost response on the last PUT may mean the file is already complete.
  try{meta_(j);}catch(err){fail_('expired');}
  j.offset=j.bytes;
 }else if(code===403||code===507)fail_('space');
 else if(code>=500||code===429)fail_('temporary');
 else fail_('probe');
 if(j.offset<0||j.offset>j.bytes)fail_('verify');
}
function bytes_(q,j){
 const n=Math.min(j.bytes-j.offset,CHUNK_);
 if(n<=0||typeof q.data!=='string'||q.data.length!==4*Math.ceil(n/3))fail_('file');
 const bytes=Utilities.base64Decode(q.data);
 if(bytes.length!==n)fail_('file');
 if(!j.offset){
  const head=bytes.slice(0,16).map(function(b){return b&255;});
  if(j.mime==='video/webm'?(head.slice(0,4).join(',')!=='26,69,223,163'):
    String.fromCharCode.apply(null,head.slice(4,8))!=='ftyp')fail_('file');
 }
 return bytes;
}
function complete_(q,j){
 const data=meta_(j),video=data.videoMediaMetadata;
 if(!video||!video.width||!video.height||!Number(video.durationMillis)||!data.hasThumbnail)return {processing:true};
 const seconds=Math.ceil(Number(video.durationMillis)/1000);
 if(!Number.isSafeInteger(seconds)||seconds<1||seconds>600)fail_('duration');
 if(readIndex_(q,j.key).rev!==j.rev)fail_('conflict');
 function shared(f){
  return (f.permissions||[]).some(function(p){return p.type==='anyone'&&p.role==='reader'&&p.allowFileDiscovery!==true;});
 }
 if(!shared(data)){
  Drive.Permissions.create({type:'anyone',role:'reader',allowFileDiscovery:false},j.id,{fields:'id'});
  if(!shared(meta_(j)))fail_('sharing');
 }
 return publish_(q,j,'show',seconds);
}
function dispatch_(q){
 const p=props_(),slot='open.'+digest_(q.uid);
 let j=JSON.parse(p.getProperty(slot)||'null');
 if(q.action==='hide'||q.action==='base'){
  checkEdit_(q);
  return receipt_(q)||publish_(q,q,q.action,0);
 }
 if(q.action==='start'){
  checkEdit_(q);
  if(j&&j.job===q.job){
   if(j.key!==q.key||j.rev!==q.rev||j.fingerprint!==q.fingerprint||j.bytes!==q.bytes)fail_('conflict');
  }else{
   const prior=receipt_(q);
   if(prior)return prior;
   if(j&&Date.now()-j.started<DAY_&&q.replace!==j.job)fail_('pending');
   j=create_(q);
   p.setProperty(slot,JSON.stringify(j));
   return {offset:0};
  }
 }
 if(!j||j.job!==q.job)return receipt_(q)||fail_('expired');
 if(Date.now()-j.started>DAY_)fail_('expired');
 if(q.action==='finish'){
  if(j.offset!==j.bytes)fail_('probe');
  const old=receipt_(q);
  const result=old||complete_(q,j);
  if(result.published)p.deleteProperty(slot);
  return result;
 }
 if(j.offset<j.bytes){
  if(q.action==='part'&&q.offset===j.offset)transfer_(j,bytes_(q,j));
  else if(q.action!=='part')transfer_(j,[]);
  p.setProperty(slot,JSON.stringify(j));
 }
 return {offset:j.offset};
}
