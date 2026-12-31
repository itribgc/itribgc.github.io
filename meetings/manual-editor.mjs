import {lessonClient,sizeText} from './lesson-upload.mjs?v=2';
import {searchManual,browserSources} from './rulebooks/manual-search.mjs?v=2';
import {introLink,addIntroLink} from './rulebooks/intro-link.mjs?v=1';
import {isWritten,writtenBook} from './rulebooks/written-store.mjs?v=w1';
import {classifyLink,drivePreview,languages,publishers,validManual,linkType,cleanLink} from './rulebooks/manual-source.mjs?v=2';

const panel='<div class="manual-head"><h3><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true"><path d="M12 5Q6 2 2 4v15q4-2 10 1 6-3 10-1V4q-4-2-10 1v15M5 8l4 1M5 12l4 1"/></svg>規則書</h3><small>選填</small></div>'+
 '<div class="manual-tabs" role="group" aria-label="規則書來源">'+
 '<button type="button" data-mode="auto" aria-pressed="true">自動尋找</button>'+
 '<button type="button" data-mode="link" aria-pressed="false">貼上網址</button>'+
 '<button type="button" data-mode="upload" aria-pressed="false">上傳 PDF</button>'+
 '<button type="button" data-mode="write" aria-pressed="false">撰寫規則</button></div>'+
 '<div data-article hidden><span><b>圖文規則書</b><small data-article-state></small></span><button type="button" data-edit-text>編輯圖文</button></div>'+
 '<div data-existing hidden><span></span>　<a target="_blank" rel="noopener noreferrer" data-current>開啟原檔 ↗</a></div>'+
 '<div data-link hidden><label>規則網址<input type="text" data-url inputmode="url" autocomplete="off" maxlength="1600" spellcheck="false" placeholder="https://…" disabled></label>'+
 '<small>請貼上社員能開啟的公開網頁、PDF 或 Google Drive 分享連結。</small></div>'+
 '<div data-upload hidden><input data-file type="file" aria-label="選擇 PDF 檔案" accept="application/pdf,.pdf" hidden disabled>'+
 '<button type="button" data-pick><span data-thumbnail aria-hidden="true"></span><span><b>選擇 PDF 檔案</b><small>單一檔案，最多 25 MB</small></span></button>'+
 '<small>儲存桌遊時才會上傳至社團雲端硬碟。知道連結的人都能閱讀，請確認你有權分享。</small></div>'+
 '<div class="manual-options" hidden><label data-kind>開啟方式<select><option value="detect">自動辨識</option><option value="pdf">PDF 閱讀器</option><option value="web">網頁原文</option></select></label>'+
 '<label>規則語言<select data-lang><option value="zh-Hant">繁體中文</option><option value="zh-Hans">簡體中文</option><option value="other">其他語言</option></select></label></div>'+
 '<div class="manual-result"><span data-match role="status" aria-live="polite"></span> '+
 '<a data-preview target="_blank" rel="noopener noreferrer" hidden>預覽原文 ↗</a> '+
 '<div data-choices hidden></div>'+
 '<button type="button" data-retry-match hidden>再找一次</button></div>'+
 '<div data-ref-info hidden><small>儲存時會在「桌遊簡介／玩法」末尾加入一行規則網址。觀看權限與簡介相同。</small><small data-ref-count></small></div>'+
 '<progress aria-label="規則書上傳進度" max="1" hidden></progress>';
const describe=kind=>kind==='written'?'圖文規則書':kind==='drive'?'Google Drive 預覽':kind==='pdf'?'PDF 閱讀器':'另開網頁原文';

export function manualEditor({host,uid,entry,original,current,canonical,title,bgg,how,store,active,markDirty,canPublish,canUpload}){
 const life=new AbortController(),live=()=>active()&&!life.signal.aborted;
 const send=lessonClient(uid,live);
 host.innerHTML=panel;
 const q=s=>host.querySelector(s),modes=[...host.querySelectorAll('[data-mode]')];
 const message=q('[data-match]'),again=q('[data-retry-match]'),preview=q('[data-preview]'),choose=q('[data-choices]');
 const input=q('[data-url]'),file=q('[data-file]'),kind=q('[data-kind] select'),lang=q('[data-lang]'),pick=q('[data-pick]');
 const bar=q('progress');
 let mode='auto',saved=null,previous=false,touched=false,loadingError=false;
 let timer,lookup,probe,selection,fileCheck,controller,inlineBook;
 let article,opening=false,writing=false;
 const writeTab=q('[data-mode=write]'),articleCard=q('[data-article]');
 function statusOfText(){
  const line=q('[data-article-state]');
  if(article?.applied)line.textContent=article.words+' 字 · '+article.pictures+' 張圖，尚未儲存';
  else line.textContent=original?.hidden?'已保留，將隨桌遊一起復原。':'已上架，點「編輯圖文」可繼續修改。';
  display(article?.applied?(original?.hidden?'按「復原桌遊」後一併套用。':'按「儲存桌遊」後，社員就能從「查看規則」閱讀。'):'保留現有圖文，或選擇其他來源替換。');
 }
 async function openWriter(){
  if(!canPublish||opening||writing||!live()||loadingError)return;
  opening=true;
  host.setAttribute('aria-busy','true');host.inert=true;
  display('正在開啟規則編輯器…');
  try{
   const [{composeWritten},old]=await Promise.all([
    import('./rulebooks/written-editor.mjs?v=w1'),
    article||(!canonical?null:store.text(canonical,saved?.textRev,true))
   ]);
   if(!live())return;
   article=old||{rev:0,html:''};
   writing=true;
   composeWritten({name:title.value.trim()||current.name||'未命名桌遊',initial:article.html,active:live,signal:life.signal,
    onDirty:markDirty,restoring:!!original?.hidden,
    onDismiss(){
     writing=false;
     changeMode(mode,false);
     writeTab.focus({preventScroll:true});
    },
    onApply(html){
     const t=document.createElement('template');t.innerHTML=html;
     article={...article,applied:true,html,words:Array.from(t.content.textContent.trim()).length,pictures:t.content.querySelectorAll('img').length};
     writing=false;changeMode('write');writeTab.focus({preventScroll:true});
    }});
   if(mode==='write')statusOfText();
  }catch(e){
   writing=false;
   display('無法載入圖文規則。請確認網路及編輯權限後重試。', '',true);
  }finally{opening=false;host.inert=false;host.removeAttribute('aria-busy');}
 }
 q('[data-edit-text]').onclick=openWriter;
 const refCount=q('[data-ref-count]');
 function introCount(){
  if(canPublish)return;
  const text=inlineBook?addIntroLink(how.value,inlineBook):how.value.trim();
  const left=how.maxLength-text.length;
  refCount.classList.toggle('manual-error',left<0);
  refCount.textContent=left<0?'簡介與連結合計超出 '+(-left)+' 字，請使用較短的網址或縮短簡介。':
   '簡介與連結共 '+text.length+' / '+how.maxLength+' 字';
 }
 how.addEventListener('input',introCount,{signal:life.signal});
 function display(text,url='',error=false){
  if(!live())return;
  message.textContent=text;
  message.classList.toggle('manual-error',error);
  preview.hidden=!url;
  if(url)preview.href=url;else preview.removeAttribute('href');
  again.hidden=choose.hidden=true;
 }
 function reset(){
  clearTimeout(timer);lookup?.abort();probe?.abort();
  probe=lookup=null;bar.hidden=true;inlineBook=null;introCount();
 }
 function changeMode(next,manual=true){
  if(!live())return;
  reset();mode=next;
  if(manual){markDirty();touched=true;}
  for(const button of modes)button.setAttribute('aria-pressed',String(button.dataset.mode===mode));
  q('.manual-options').hidden=mode==='auto'||mode==='write';
  articleCard.hidden=mode!=='write';
  q('[data-ref-info]').hidden=canPublish||mode!=='link';
  q('[data-kind]').hidden=q('[data-link]').hidden=input.disabled=mode!=='link';
  q('[data-upload]').hidden=file.disabled=mode!=='upload';
  if(mode==='write'){
   statusOfText();
  }else if(mode==='auto'){
   if(previous&&!touched)display('儲存時會保留目前的規則書。');
   else search();
  }else if(mode==='link'){
   if(manual)input.focus({preventScroll:true});
   checkLink();
  }else{
   if(selection)showFile(selection);
   else display('請選擇要分享的規則書。');
  }
 }
 function search(retry=false){
  if(mode!=='auto'||!live()||previous&&!touched)return;
  clearTimeout(timer);
  const label=title.value.trim();
  if(!bgg.validity.valid||(!label&&!bgg.value.trim())){display('輸入名稱或 BGG 編號後，會先找繁中規則，再找簡中。');return;}
  const number=entry.parseBGG(bgg.value),key=JSON.stringify([label,number]);
  if(!retry&&lookup?.key===key)return lookup.result;
  reset();
  const token=lookup=new AbortController();
  token.key=key;
  display('正在比對館藏、出版社及中文規則目錄…');
  token.result=(async()=>{
   const limit=setTimeout(()=>token.abort(),8500);
   try{
    const hit=await searchManual({entry,canonical,label,number,original,signal:token.signal,
      localOnly:!canPublish,fetchRows:()=>canUpload?send('manualSources',{},token.signal):browserSources(token.signal)});
    if(!live()||lookup!==token)return;
    if(hit.built)display('已收錄「'+hit.name+'」的'+(hit.language==='zh-Hans'?'簡中':'繁中')+hit.kind+'規則。',hit.url);
    else if(hit.book)display('找到'+publishers.get(hit.book.provider)+'的'+(hit.book.kind==='web'?'繁中規則介紹':'繁中 PDF')+'，儲存後可在「查看規則」開啟。',hit.url);
    else if(hit.source)display('找到 BGG #'+hit.number+' 的'+languages.get(hit.source.language)+'圖文規則，儲存時一併連結。',hit.url);
    else if(hit.candidates?.length){
     display('找到同名資料，請先預覽後再選擇版本。未選擇時不會自動套用。');
     choose.hidden=false;choose.replaceChildren();
     for(const [index,book] of hit.candidates.entries()){
      const row=document.createElement('div'),open=document.createElement('a'),apply=document.createElement('button');
      open.textContent=publishers.get(book.provider)+' · 版本 '+(index+1)+' ↗';open.href=book.url;
      open.rel='noopener noreferrer';open.target='_blank';
      apply.type='button';apply.textContent='採用這份';
      apply.onclick=()=>{input.value=book.url;kind.value=book.kind;lang.value=book.lang;changeMode('link');};
      row.append(open,apply);choose.append(row);
     }
    }else{
     display(hit.ambiguous?'有多個可能的版本，請核對 BGG 編號。':
      hit.offline?'部分目錄暫時無法連線，可先儲存桌遊。':'尚未找到相符規則，可先儲存桌遊。');
     again.hidden=false;
    }
    return hit;
   }catch{
    if(live()&&lookup===token){display('查詢逾時，可先儲存桌遊。');again.hidden=false;}
   }finally{clearTimeout(limit);}
  })();
  return token.result;
 }
 function checkLink(){
  clearTimeout(timer);
  const url=input.value.trim();
  if(!live()||mode!=='link')return;
  if(!url){display('貼上網址後會自動辨識格式。');return;}
  const key=JSON.stringify([url,kind.value,lang.value]);
  if(probe?.key===key)return probe.result;
  reset();
  const token=probe=new AbortController();token.key=key;
  display('正在確認連結格式…');
  token.result=(async()=>{
   const limit=setTimeout(()=>token.abort(),5500);
   try{
    let hit;
    try{hit=await classifyLink(url,token.signal);}
    catch(e){
     if(!token.signal.aborted||probe!==token)throw e;
     hit={kind:linkType(url),url:cleanLink(url),checked:false};
    }
    if(!live()||probe!==token)return;
    const type=kind.value==='web'?'web':hit.kind==='drive'?'drive':kind.value==='pdf'?'pdf':hit.kind;
    const target=type==='drive'?drivePreview(hit.url).replace('/preview','/view'):hit.url;
    const book={provider:'link',kind:type,url:target,lang:lang.value};
    if(!validManual(book))throw Error('請輸入公開可讀的 https:// 網址。');
    const hint=type==='drive'?'請確認已開放連結檢視權限。':
      !hit.checked?'來源未開放檢查，請先預覽。':hit.kind!==type?'與檢查結果不同，請先預覽。':'';
    inlineBook=book;introCount();
    display(describe(type)+' · '+new URL(target).hostname+' '+hint,target);
    return book;
   }catch(e){
    if(live()&&probe===token)display(e.message,'',true);
   }finally{clearTimeout(limit);}
  })();
  return token.result;
 }
 function showFile(f){
  q('[data-thumbnail]').replaceChildren(f.canvas);
  q('[data-pick] b').textContent=f.file.name;
  q('[data-pick] small').textContent=f.pages+' 頁 · '+sizeText(f.file.size)+' · 點選更換';
  display('已檢查首頁與頁數。按「儲存桌遊」完成上架。');
 }
 pick.onclick=()=>file.click();
 file.onchange=()=>{
  const selected=file.files[0];if(!selected)return;
  file.value='';markDirty();controller?.abort();controller=new AbortController();
  const {signal}=controller;
  selection=null;q('[data-thumbnail]').replaceChildren();
  q('[data-pick] b').textContent='選擇 PDF 檔案';q('[data-pick] small').textContent='單一檔案，最多 25 MB';
  display('正在檢查規則書首頁…');
  fileCheck=import('./rulebooks/manual-upload.mjs?v=1').then(m=>m.inspectPDF(selected,signal)).then(info=>{
   if(!live()||signal.aborted)return;
   selection=info;if(mode==='upload')showFile(info);
  }).catch(e=>{if(live()&&!signal.aborted&&mode==='upload')display(e.message,'',true);});
 };
 for(const btn of modes)btn.onclick=()=>btn===writeTab?openWriter():changeMode(btn.dataset.mode);
 again.onclick=()=>search(true);
 for(const field of [title,bgg]){
  field.addEventListener('input',()=>{
   if(mode!=='auto'||previous&&!touched)return;
   reset();display('輸入後會自動比對中文規則。');timer=setTimeout(search,700);
  },{signal:life.signal});
  field.addEventListener('change',()=>search(),{signal:life.signal});
 }
 input.oninput=()=>{reset();display('輸入後會辨識格式。');timer=setTimeout(checkLink,520);};
 input.onchange=kind.onchange=lang.onchange=()=>checkLink();
 const init=(async()=>{
  host.inert=true;
  q('[data-mode=upload]').hidden=!canUpload;
  writeTab.hidden=!canPublish;
  try{
   if(original&&canPublish){
    display('正在確認目前的規則書…');
    saved=await store.get(canonical,true);
   }
   if(!live())return;
   previous=!!saved&&saved.kind!=='auto'||!saved&&!!current.manual;
   if(previous){
    const activeBook=saved||current.manual;
    if(isWritten(activeBook)){changeMode('write',false);return;}
    q('[data-existing]').hidden=false;
    q('[data-existing] span').textContent='目前使用 '+languages.get(activeBook.lang)+' · '+describe(activeBook.kind);
    q('[data-current]').href=activeBook.url;
    lang.value=activeBook.lang;
    if(activeBook.provider==='link'){
     input.value=activeBook.url;kind.value=activeBook.kind==='drive'?'detect':activeBook.kind;
    }
    display(saved?'保留目前的規則書，或選擇上方來源來替換。':'沿用簡介末尾的規則網址，選「自動尋找」可移除這行連結。');
    for(const btn of modes)btn.setAttribute('aria-pressed','false');
   }else changeMode('auto',false);
  }catch(e){loadingError=true;display(e.message,'',true);}
  finally{host.inert=loadingError;}
 })();
 async function prepare(hide,name,label,changes){
  await init;
  if(!live())throw Error('請重新登入。');
  if(opening||writing)throw Error('請先完成圖文規則的編輯。');
  if(loadingError)throw Error('尚未確認目前的規則書。請重新整理後再儲存。');
  let book=saved,matched,intro=how.value.trim();
  const line=introLink(intro);
  if(!saved&&line&&!touched)book=line.book;
  if(!hide&&(!previous||touched)){
   if(mode==='write'){
    if(!article?.applied)throw Error('請先撰寫規則並套用圖文。');
    book=writtenBook(article.rev);
   }else if(mode==='auto'){
    matched=await search();
    book=matched?.book;
    if(matched?.source){changes.ruleSource=matched.source;changes.bggId=matched.number;}
    if(matched?.number&&matched.book)changes.bggId=matched.number;
    if(previous&&!isWritten(saved)&&!book&&!matched?.source&&!matched?.built&&!confirm('目前找不到相符規則。確定要移除原本的規則連結？原檔會保留。'))
     throw Error('尚未變更原本的規則書。');
   }else if(mode==='link'){
    book=await checkLink();
    if(!book)throw Error('請確認規則書網址，或選擇「自動尋找」。');
   }else{
    await fileCheck;
    if(!selection)throw Error('請先選擇可開啟的 PDF。');
    if(!selection.book){
     const {uploadManual}=await import('./rulebooks/manual-upload.mjs?v=1');
     bar.hidden=false;bar.value=0;display('準備上傳規則書…');
     try{
      selection.book=await uploadManual({uid,active:live,title:label,selection,signal:life.signal,progress:(stage,n)=>{
       if(!live())return;
       if(stage==='send'){bar.value=n;display('上傳規則書中 · '+Math.round(n*100)+'%');}
       else if(stage==='retry')display('正在確認上傳進度並重試…');
       else{bar.value=1;display('正在確認唯讀分享權限…');}
      }});
     }finally{bar.hidden=true;}
    }
    book={...selection.book,lang:lang.value};
    display('雲端檔案已就緒，正在儲存桌遊…',book.url);
   }
  }
  if(!hide&&touched&&mode!=='write'&&(isWritten(saved)||article?.applied)){
   const note=article?.applied?'尚未儲存的圖文變更會放棄。':'既有圖文會保留，日後可再選「撰寫規則」取回。';
   if(!confirm('要改用另一個規則來源嗎？'+note))throw Error('目前的圖文規則未變更。');
  }
  if(!hide&&touched&&!canPublish&&mode==='link'){
   intro=addIntroLink(intro,book);
   if(intro.length>how.maxLength)throw Error('簡介與連結合計超出 '+(intro.length-how.maxLength)+' 字。請縮短網址或簡介，原文字已保留。');
  }else if(!hide&&touched&&line){
   intro=line.text;
  }
  const link=book&&book.kind!=='auto';
  const mirror=!!(saved||link||changes.ruleSource||matched?.built&&!canonical)&&!(line&&!touched&&!saved);
  if(mirror&&canPublish&&!Object.hasOwn(changes,'bggId'))changes.bggId=hide?(current.bgg||0):entry.parseBGG(bgg.value);
  return {
   intro,
   writeManual:mirror&&canPublish?await store.stage(name,hide,changes,book,
    !hide&&mode==='write'&&article?.applied?article.html:undefined):null,
   notice:hide?'':isWritten(book)?'圖文規則已上架。':link||changes.ruleSource||matched?.built?'已連結規則書。':'尚未連結規則，可稍後從編輯頁補上。'
  };
 }
 return {prepare,close(){life.abort();controller?.abort();reset();}};
}
