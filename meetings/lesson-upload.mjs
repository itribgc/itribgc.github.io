// The public Apps Script deployment ID is pinned here. Never use a caller URL,
// forward the owner's Drive token or put an officer's Firebase token in a URL.
const GATEWAY='https://script.google.com/macros/s/AKfycbwVyRKXmf2ERp1A-TqU_fces2VdUTQ-I38VBXn7rDE1L_-KMm3sNkpmIKu99KEV7G99/exec';
export const MAX_BYTES=100*1024*1024,CHUNK=3*1024*1024;
const transient=new Set(['busy','network','temporary','probe','firestore']);
export const explanations={
 request:'請更新網頁，再開啟影片管理。',denied:'無法確認上架權限，請重新登入並確認幹部資格。',
 setup:'影片服務還沒連線，請稍後再試。',owner:'影片專用帳號設定有誤，請洽管理員。',
 folder:'請管理員確認影片資料夾仍是私人資料夾。',space:'專用雲端硬碟可用空間不足，請洽管理員。',
 drive:'尚未連上影片硬碟，請再試一次。',firestore:'暫時無法更新典籍，請稍後重試。',
 pending:'另有一支影片待處理，請重新開啟影片管理。',expired:'續傳已過期，請重新選檔。',
 conflict:'這款遊戲的影片已更新，請重新整理後確認最新版本。',
 verify:'Drive 無法確認影片資料，請檢查檔案後再試。',sharing:'無法確認影片分享狀態，請稍後重試。',
 size:'影片需在 100 MB 以內，建議匯出成 720p 的 MP4。',duration:'請選擇 10 分鐘以內的影片。',
 file:'無法讀取這支影片，請改用可播放的 MP4、MOV 或 WebM 檔。',codec:'這台裝置無法預覽，建議改用 H.264 編碼的 MP4。',
 network:'連線中斷，請確認網路後再試。',stopped:'上傳已暫停，可選擇繼續。',busy:'目前有其他影片在傳送，請稍後再試。',
 temporary:'影片服務暫時忙碌，請稍後重試。',probe:'尚未確認進度，請按「繼續上傳」。',
 processing:'Drive 還在處理影片。可以先離開，24 小時內回來按「確認上架」。',
 changed:'請先儲存變更後的桌遊名稱或 BGG 編號，再上傳影片。',
 source:'請選擇先前的同一個檔案，或確認要改傳其他影片。'
};
export const problem=code=>Object.assign(Error(explanations[code]||explanations.temporary),{code});
const hex=bytes=>Array.from(bytes,v=>v.toString(16).padStart(2,'0')).join('');
export const jobId=()=>hex(crypto.getRandomValues(new Uint8Array(16)));
export const sizeText=n=>n>=1024**3?(n/1024**3).toFixed(1)+' GB':n>=1024**2?(n/1024**2).toFixed(1)+' MB':Math.ceil(n/1024)+' KB';
function ensure(signal){if(signal?.aborted)throw problem('stopped');}
function delay(ms,signal){
 ensure(signal);
 return new Promise((resolve,reject)=>{
  function abort(){clearTimeout(t);reject(problem('stopped'));}
  const t=setTimeout(()=>{signal?.removeEventListener('abort',abort);resolve();},ms);
  signal?.addEventListener('abort',abort,{once:true});
 });
}
export async function inspectFile(file){
 if(!file||file.size<128)throw problem('file');
 if(file.size>MAX_BYTES)throw problem('size');
 const ext=file.name.split('.').pop().toLowerCase();
 const head=new Uint8Array(await file.slice(0,12).arrayBuffer());
 if(!['mp4','mov','webm'].includes(ext)||(ext==='webm'?head.slice(0,4).join(',')!=='26,69,223,163':
   String.fromCharCode(...head.slice(4,8))!=='ftyp'))throw problem('file');
 return ext;
}
// Bind resume to the exact file even on a different device. Work one chunk
// at a time so phones need not materialize a complete movie in memory.
export async function fingerprint(file,signal){
 const hashes=[];
 for(let at=0;at<file.size;at+=CHUNK){
  ensure(signal);
  const part=await file.slice(at,at+CHUNK).arrayBuffer();
  hashes.push(hex(new Uint8Array(await crypto.subtle.digest('SHA-256',part))));
 }
 return hex(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(hashes.join('')))));
}
async function encoded(blob){
 return new Promise((resolve,reject)=>{
  const reader=new FileReader();
  reader.onload=()=>resolve(reader.result.split(',')[1]);
  reader.onerror=()=>reject(problem('file'));
  reader.readAsDataURL(blob);
 });
}
export function lessonClient(uid,active){
 async function send(action,payload={},signal,refresh=false){
  ensure(signal);
  const user=firebase.auth().currentUser;
  if(!active()||user?.uid!==uid||user.isAnonymous)throw problem('denied');
  if(!GATEWAY)throw problem('setup');
  const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),90000);
  const interrupt=()=>controller.abort();
  signal?.addEventListener('abort',interrupt,{once:true});
  let data;
  try{
   const token=await user.getIdToken(refresh);
   if(!active()||user.uid!==uid)throw problem('denied');
   ensure(signal);
   const response=await fetch(GATEWAY,{method:'POST',mode:'cors',redirect:'follow',credentials:'omit',
    cache:'no-store',referrerPolicy:'no-referrer',signal:controller.signal,
    headers:{'Content-Type':'text/plain;charset=UTF-8'},
    body:JSON.stringify({...payload,action,uid,token})});
   if(!response.ok)throw problem('network');
   data=await response.json();
  }catch(err){
   ensure(signal);throw err.code==='denied'?err:problem('network');
  }finally{
   clearTimeout(timeout);signal?.removeEventListener('abort',interrupt);
  }
  ensure(signal);
  if(!active())throw problem('denied');
  if(data?.error==='denied'&&!refresh)return send(action,payload,signal,true);
  if(!data?.ok)throw problem(Object.hasOwn(explanations,data?.error)?data.error:'temporary');
  if(action==='check'&&(data.chunk!==CHUNK||data.max!==MAX_BYTES||data.service!=='catalog-video-1'))throw problem('setup');
  return data;
 }
 return send;
}
export async function uploadLesson({send,file,job,request,signal,progress,wait=delay}){
 const ask=async(action,payload)=>{
  for(let i=0;;i++){
   ensure(signal);
   try{return await send(action,{...payload,job},signal);}
   catch(e){
    ensure(signal);
    if(i>=2||!transient.has(e.code))throw e;
    progress('retry',i+1);
    await wait(1500*(i+1),signal);
    if(action==='part'){action='probe';payload={};}
   }
  }
 };
 let result=await ask(file?'start':'probe',request);
 if(result.published)return result;
 const total=request.bytes;
 let stalled=0;
 while(Number.isSafeInteger(result.offset)&&result.offset>=0&&result.offset<total){
  const start=result.offset;
  if(!file||file.size!==total)throw problem('source');
  ensure(signal);
  progress('send',start/total);
  const data=await encoded(file.slice(start,start+CHUNK));
  result=await ask('part',{offset:start,data});
  if(result.published)return result;
  if(result.offset<=start){
   if(++stalled>2)throw problem('probe');
   result=await ask('probe',{});
   if(result.published)return result;
  }else stalled=0;
 }
 if(result.offset!==total)throw problem('probe');
 for(let n=0;n<12;n++){
  if(n){
   progress('processing',n);
   await wait(Math.min(10000,n*2500),signal);
  }
  progress('finish',n);
  result=await ask('finish',{});
  if(result.published)return result;
  if(!result.processing)throw problem('verify');
 }
 throw problem('processing');
}
