import {lessonFor,originalLesson} from './rulebooks/lessons.mjs?v=film167';
import {describeTime,lessonState} from './rulebooks/lesson-index.mjs?v=1';
import {inspectFile,movieInfo,problem,explanations,lessonClient,uploadLesson,jobId,fingerprint,sizeText} from './lesson-upload.mjs?v=2';

// Mounted only from the two authenticated editor entry points. Publishing and
// saving the catalogue form are separate actions. Never submit an implicit file.
export function mountStudio(host,{game,uid,key,index,live,freeze,selecting,unchanged}){
 const root=host.querySelector('[data-studio]');
 if(!root)return ()=>{};
 const find=sel=>root.querySelector(sel);
 root.innerHTML=`<button type="button" class="ls-fold" aria-expanded="false" aria-controls="lesson-controls">
  <span class="ls-ticket" aria-hidden="true"><svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round">
   <rect x="4" y="11" width="40" height="28" rx="5"/><path d="M12 11v28m24-28v28M5 20h6m-6 9h6m26-9h6m-6 9h6"/>
   <path d="M21 20v10l8-5z" fill="currentColor"/><path d="M39 3v6m-3-3h6"/></svg></span>
  <span class="ls-title"><strong>規則教學影片</strong><small data-summary></small></span>
  <span class="ls-manage"><span data-label></span><svg viewBox="0 0 20 20" aria-hidden="true"><path d="m5 8 5 5 5-5" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round"/></svg></span>
 </button>
 <div id="lesson-controls" hidden>
  <div class="ls-current" hidden>
   <a target="_blank" rel="noopener noreferrer" data-watch>觀看現有影片 ↗</a>
   <span class="ls-alter"><button type="button" data-original>恢復原版</button><button type="button" data-hide-lesson>下架</button></span>
  </div>
  <div class="ls-work">
   <div class="ls-media">
    <button type="button" data-pick>
     <svg viewBox="0 0 64 54" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="m7 22 46-12 2 8L9 30zM17 20l7 6m5-9 7 6m5-9 7 6M9 30v15a4 4 0 0 0 4 4h39a4 4 0 0 0 4-4V30H9"/>
      <path d="m30 35 7 4-7 4z" fill="currentColor"/><path d="M10 4v10m-5-5h10m10-6v6m-3-3h6"/></svg>
     <strong>選擇影片</strong><small data-pick-hint>從裝置選檔<span class="ls-drag">，或拖放至此</span></small>
     <small data-no-preview hidden>此裝置無法預覽，點此重新選檔</small>
    </button>
    <input type="file" hidden aria-label="選擇規則教學影片" accept=".mp4,.mov,.webm,video/mp4,video/quicktime,video/webm">
    <video hidden controls playsinline preload="metadata" aria-label="本機影片預覽"></video>
   </div>
   <div class="ls-side">
    <strong data-filename>上傳教學影片</strong>
    <span data-info>MP4、MOV 或 WebM，最多 100 MB、10 分鐘。建議使用 720p 的 MP4。</span>
    <div class="ls-file-actions" hidden><button type="button" data-another>重新選檔</button><button type="button" data-clear-lesson>取消選檔</button></div>
    <div class="ls-quota"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M7 18a5 5 0 1 1 0-10 6 6 0 0 1 11 2 4 4 0 0 1 0 8Z"/></svg><span data-quota></span></div>
    <div class="ls-track" hidden>
     <div class="ls-stages" aria-hidden="true"><span>檢查</span><span>上傳</span><span>上架</span></div>
     <progress max="100" value="0" aria-label="影片上架進度"></progress>
    </div>
    <div class="ls-report" role="status" aria-live="polite" aria-atomic="true"></div>
    <button type="button" data-again hidden>重新連線</button>
    <button type="button" class="primary" data-publish hidden>上傳並上架</button>
    <button type="button" data-pause hidden>暫停上傳</button>
   </div>
  </div>
  <small class="ls-foot">上架後，知道連結的人都能觀看。新片確認完成前仍會播放原片，影片和桌遊資料分開儲存。</small>
 </div>`;
 const fold=find('.ls-fold'),controls=find('#lesson-controls'),watch=find('[data-watch]'),hide=find('[data-hide-lesson]');
 const base=find('[data-original]'),pick=find('[data-pick]'),input=find('input'),video=find('video'),report=find('.ls-report');
 const publish=find('[data-publish]'),pause=find('[data-pause]'),again=find('[data-again]'),track=find('.ls-track'),progress=find('progress');
 const detail=find('[data-info]'),hint=detail.textContent,quota=find('[data-quota]'),title=find('[data-filename]');
 const origin=originalLesson(game);
 let alive=true,busy=false,service,loading,chosen,operation,previewUrl,revision=0,queued=false,savedRequest,waiting=false;
 const active=()=>alive&&live()&&root.isConnected;
 const send=lessonClient(uid,active);
 const session=new AbortController();
 const status=(text='',kind='')=>{report.textContent=text;report.dataset.kind=kind;};
 function current(){
  const now=lessonFor(game),remote=lessonState(key);
  const state=now?'已上架 · '+now.length:remote?.mode==='hide'?'已下架':remote?.mode==='show'?'版本資料不符':'尚未上架';
  find('[data-summary]').textContent=index.ready?state:'待連線確認';
  find('[data-label]').textContent=now||remote?'管理影片':'上傳影片';
  root.classList.toggle('ls-on',!!now);
  watch.hidden=hide.hidden=!now;
  if(now)watch.href='https://drive.google.com/file/d/'+now.drive+'/view';else watch.removeAttribute('href');
  base.hidden=!origin||!remote||remote.mode==='base';
  find('.ls-current').hidden=watch.hidden&&base.hidden;
 }
 function draw(){
  const resume=service?.pending;
  const match=resume?.key===key&&resume.rev===(lessonState(key)?.rev||0)&&resume.bgg===(game.bgg||0);
  waiting=!!(match&&resume.offset===resume.bytes&&!chosen);
  const ready=!!service&&index.ready&&!busy;
  const resumeFile=match&&chosen?.signature===resume?.fingerprint;
  publish.hidden=!(chosen?.valid||waiting)||busy;
  publish.disabled=!ready||!!(chosen&&!resumeFile&&service?.remaining!=null&&chosen.file.size>service.remaining);
  publish.textContent=waiting?'確認上架':resumeFile||queued?'繼續上傳':lessonFor(game)?'上傳並取代':'上傳並上架';
  base.disabled=hide.disabled=!ready||!!chosen;
  input.disabled=pick.disabled=busy;
  fold.disabled=busy;
  find('.ls-file-actions').hidden=!chosen||busy;
  again.hidden=!!service||busy||!!loading;
  if(busy)return;
  pause.hidden=track.hidden=true;
  if(!chosen){
   title.textContent=waiting?'影片已上傳，等待上架':match?'有一支影片尚未傳完':lessonFor(game)?'更換教學影片':'上傳教學影片';
   detail.textContent=waiting?'再次確認 Drive 處理結果，就能完成上架。':match?'請重選同一支影片，接續已傳送的 '+sizeText(resume.offset)+'。':hint;
  }
 }
 function releasePreview(){
  video.onloadedmetadata=video.onerror=null;
  video.pause();video.removeAttribute('src');video.load();video.hidden=true;
  if(previewUrl)URL.revokeObjectURL(previewUrl);
  previewUrl=null;
 }
 function fileTile(selected){
  pick.hidden=false;
  find('[data-pick] strong').textContent=selected?'已選取影片':'選擇影片';
  find('[data-no-preview]').hidden=!selected;
  find('[data-pick-hint]').hidden=find('[data-another]').hidden=selected;
 }
 function discard(){
  revision++;chosen=null;queued=false;savedRequest=null;selecting(false);
  releasePreview();input.value='';fileTile(false);
 }
 function progressAt(event,n){
  if(!active())return;
  const stage=event==='send'?1:event==='check'?0:2;
  track.hidden=false;
  if(event!=='retry'){
   track.dataset.stage=String(stage);
   progress.value=event==='send'?Math.floor(n*90)+5:stage===2?97:3;
  }
  pause.hidden=!['check','send','processing'].includes(event)||!operation;
  pause.textContent=event==='processing'?'稍後再確認':'暫停上傳';
  status(event==='retry'?'正在重新連線，第 '+n+' 次…':event==='check'?'正在檢查影片…':
    event==='send'?'已傳送 '+Math.floor(n*100)+'% · 請保持畫面開啟':
    event==='processing'?'Drive 正在處理影片，完成後自動上架。':'正在確認影片與分享權限…');
 }
 function showError(e){
  const code=Object.hasOwn(explanations,e?.code)?e.code:'temporary';
  status(explanations[code],['stopped','processing'].includes(code)?'info':'error');
 }
 async function connect(){
  if(loading||!active())return;
  quota.textContent='正在確認雲端空間…';again.hidden=true;
  loading=true;
  try{
   const [check,read]=await Promise.all([send('check',{},session.signal),index.load()]);
   if(!active())return;
   if(!read)throw problem('firestore');
   service=check;
   current();
   quota.textContent=check.remaining==null?'專用雲端硬碟已連線':'雲端可用 '+sizeText(check.remaining);
   if(chosen&&check.remaining!=null&&chosen.file.size>check.remaining)status(explanations.space,'error');
  }catch(e){
   if(active()){service=null;quota.textContent='尚未連線';showError(e);}
  }finally{loading=false;if(active())draw();}
 }
 async function select(file){
  if(!file||busy||!active())return;
  discard();const id=revision;status();
  chosen={file,valid:false};selecting(true);
  title.textContent=file.name;detail.textContent='正在讀取影片…';draw();
  const relevant=()=>active()&&id===revision;
  try{
   const ext=await inspectFile(file);
   if(!relevant())return;
   previewUrl=URL.createObjectURL(file);pick.hidden=true;video.hidden=false;
   const metadata=new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>reject(problem('codec')),16000);
    video.onerror=()=>{clearTimeout(timer);reject(problem('codec'));};
    video.onloadedmetadata=()=>{
     clearTimeout(timer);
     const {videoWidth:width,videoHeight:height,duration}=video;
     if(width&&height&&Number.isFinite(duration)&&duration>0)resolve({width,height,duration});
     else reject(problem('codec'));
    };
    video.src=previewUrl;video.load();
   }).catch(error=>{
    if(!relevant()||ext==='webm')throw error;
    return movieInfo(file);
   });
   const [signature,info]=await Promise.all([fingerprint(file,session.signal),metadata]);
   if(!relevant())return;
   if(info.duration>600)throw problem('duration');
   if(info.offline){releasePreview();fileTile(true);}
   detail.textContent=[describeTime(Math.ceil(info.duration)),info.width+' × '+info.height,sizeText(file.size)].join(' · ');
   chosen={file,signature,ext,valid:true};
   if(service?.remaining!=null&&file.size>service.remaining)status(explanations.space,'error');
   else if(info.offline)status('已讀取影片資訊。請先在相簿或播放器確認內容，再按上傳。');
   else if(service)status('選檔完成，可先預覽影片。');
  }catch(e){if(relevant()){discard();showError(e);}}
  finally{if(active())draw();}
 }
 function lock(value){
  busy=value;freeze(value);root.classList.toggle('ls-busy',value);
  root.setAttribute('aria-busy',String(value));draw();
 }
 async function act(action){
  if(!active()||!service||busy)return;
  const prev=lessonState(key),rev=prev?.rev||0,bgg=game.bgg||0;
  if(!unchanged()){showError(problem('changed'));return;}
  const pending=service.pending;
  const resume=pending?.key===key&&pending.rev===rev&&pending.bgg===bgg&&(!chosen||pending.fingerprint===chosen.signature);
  const upload=action==='start';
  if(upload){
   if(!chosen?.valid&&!waiting)return;
   if(!resume&&pending&&!confirm('你有一支尚未完成的影片。改傳這支影片後，前一筆將無法續傳。確定繼續？'))return;
  }else if(!confirm(action==='hide'?'確定下架「'+game.name+'」的教學影片？Drive 原檔會保留。':'確定改回典籍內建的原版影片？Drive 上傳檔會保留。'))return;
  const info={key,bgg,rev};
  const job=upload?(resume?pending.job:savedRequest||jobId()):jobId();
  operation=new AbortController();const signal=operation.signal;
  lock(true);video.pause();status();
  try{
   let result;
   if(upload){
    savedRequest=job;queued=true;
    progressAt('check',0);
    const request=chosen?{...info,title:game.name,ext:chosen.ext,bytes:chosen.file.size,fingerprint:chosen.signature,replace:pending?.job||''}:{bytes:pending.bytes};
    result=await uploadLesson({send,file:chosen?.file,job,request,signal,progress:progressAt});
   }else{
    status('正在更新影片…');result=await send(action,{...info,job},signal);
   }
   if(!active())return;
   if(!result?.published||result.key!==key||result.clip?.rev!==rev+1||!index.accept(key,result.clip))throw problem('conflict');
   service.pending=null;
   if(upload&&chosen&&service.remaining!=null&&!resume){
    service.remaining=Math.max(0,service.remaining-chosen.file.size);
    quota.textContent='雲端可用約 '+sizeText(service.remaining);
   }
   discard();current();
   status(upload?'教學影片已上架。':action==='hide'?'已下架，Drive 原檔仍保留。':'已恢復內建影片。','done');
   fold.focus({preventScroll:true});
  }catch(e){
   if(!active())return;
   if(e.code==='processing'||e.code==='stopped'&&pause.textContent==='稍後再確認'){
    if(chosen)service.pending={...info,job,bytes:chosen.file.size,offset:chosen.file.size,fingerprint:chosen.signature};
    discard();showError(problem('processing'));
   }else{
    if(e.code==='expired'||e.code==='pending'){savedRequest=null;queued=false;service=null;}
    else if(e.code==='stopped')connect();
    if(e.code==='conflict')service=null;
    showError(e);
   }
  }finally{
   operation=null;
   if(active())lock(false);
  }
 }
 fold.onclick=()=>{
  if(busy)return;
  controls.hidden=!controls.hidden;
  fold.setAttribute('aria-expanded',String(!controls.hidden));
  if(controls.hidden)video.pause();
  else if(!service)connect();
 };
 again.onclick=()=>{status();connect();};
 pick.onclick=find('[data-another]').onclick=()=>input.click();
 input.oninput=e=>e.stopPropagation();
 input.onchange=()=>{const file=input.files?.[0];input.value='';select(file);};
 find('[data-clear-lesson]').onclick=()=>{discard();status();draw();};
 const drop=find('.ls-media');
 drop.ondragover=e=>{e.preventDefault();if(!busy)drop.classList.add('ls-over');};
 drop.ondragleave=()=>drop.classList.remove('ls-over');
 drop.ondrop=e=>{e.preventDefault();drop.classList.remove('ls-over');select(e.dataTransfer.files[0]);};
 publish.onclick=()=>act('start');hide.onclick=()=>act('hide');base.onclick=()=>act('base');
 pause.onclick=()=>operation?.abort();
 current();draw();
 return ()=>{alive=false;session.abort();operation?.abort();discard();};
}
