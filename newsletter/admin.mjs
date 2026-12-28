import {original,periodKey,periodFromFile,defaultTitle,monthLabel,sizeText,details,pad,issueError} from './catalog.mjs?v=ed2';
import {issues,publication} from './store.mjs?v=ed2';
import {screen,node,link,button,jacket} from './ui.mjs?v=ed1';

function editor(host,before,state,save,back){
  const {active}=state;
  const today=new Date(Date.now()+28800000);
  const initial=before?.period||periodKey(today.getUTCFullYear(),today.getUTCMonth()+1);
  let file=null,preview='',loading=false,editedPeriod=false,editedTitle=!!before,failed=false;
  host.innerHTML=`
    <div class="ed-row"><h2></h2><button type="button" data-exit>返回列表</button></div>
    <form class="ed-editor">
      <div class="ed-file-area">
        <label class="ed-drop">
          <input type="file" accept=".pdf,application/pdf" class="ed-sr" aria-label="選擇電子報 PDF">
          <span data-thumbnail></span>
          <strong data-choose></strong><span data-filename></span>
          <small>可拖放 PDF，自動擷取封面並壓縮照片。<br>原檔上限 64 MiB，壓縮後 45 MiB 以內，最多 500 頁。</small>
        </label>
        <div data-size aria-live="polite"></div>
        <a class="ed-link no-push-state" hidden data-preview target="_blank" rel="noopener">預覽 PDF ↗</a>
      </div>
      <div class="ed-meta">
        <div class="ed-calendar">
          <label>年份<input name="year" inputmode="numeric" maxlength="4" required></label>
          <label>開始月份<select name="first"></select></label>
          <label>結束月份<select name="last"></select></label>
        </div>
        <label>刊名<input name="title" maxlength="80" required></label>
        <label>本期簡介（選填）<textarea name="summary" rows="4" maxlength="150" placeholder="這一期有哪些活動、賽事或桌遊故事？"></textarea></label>
        <small>想在首頁加上桌遊簡介，請在摘要後另起一行，寫下《桌遊名稱》和玩法。例如「《卡坦島》擲骰收集資源，和對手交易，修路蓋村莊。」</small>
        <small data-impact></small>
        <p data-notice role="status" tabindex="-1"></p>
        <div class="ed-actions">
          <button type="submit" class="ed-primary"></button>
          <button type="button" data-exit>取消</button>
        </div>
      </div>
    </form>`;
  const q=s=>host.querySelector(s),form=q('form'),controls=form.elements;
  const input=q('input[type=file]'),drop=q('.ed-drop'),submit=q('[type=submit]'),status=q('[data-notice]');
  const title=controls.namedItem('title'),first=controls.namedItem('first'),last=controls.namedItem('last');
  const cover=q('[data-thumbnail]'),size=q('[data-size]'),view=q('[data-preview]');
  const current=()=>active()&&form.isConnected;
  const say=(text,error=false)=>{if(current()){status.textContent=text;status.classList.toggle('ed-error',error);}};
  const invalidate=()=>{if(preview)URL.revokeObjectURL(preview);preview='';};
  state.endEdit=invalidate;
  function refresh(){
    submit.disabled=loading||failed||(!file&&!before);
    input.disabled=loading;
    q('[data-choose]').textContent=loading?'正在處理…':file||before?'更換 PDF':'＋ 選擇 PDF';
  }
  function showFile(pdf){
    invalidate();view.hidden=!pdf;cover.replaceChildren();size.replaceChildren();
    if(!pdf){
      cover.append(node('span','ed-empty-file','PDF'));
      return;
    }
    cover.append(jacket(pdf,false));
    if(pdf.bytes){
      preview=URL.createObjectURL(new Blob([pdf.bytes],{type:'application/pdf'}));
      view.href=preview;
      const saved=Math.round((1-pdf.bytes.length/pdf.originalSize)*100);
      size.append(node('strong','',pdf.pages+' 頁　'+sizeText(pdf.originalSize)+' → '+sizeText(pdf.bytes.length)),
        node('small','',saved?'節省 '+saved+'% 空間':'原檔已精簡，保留較小的版本。'));
    }else{
      view.href=before.path;view.textContent='查看目前版本 ↗';
      size.append(node('strong','',pdf.pages+' 頁　'+sizeText(pdf.size)));
    }
  }
  function fill(key){
    controls.year.value=key.slice(0,4);first.value=key.slice(4,6);last.value=key.slice(6);
    if(!editedTitle)title.value=defaultTitle(key);
  }
  for(let i=1;i<=12;i++)for(const sel of [first,last])sel.add(new Option(i+' 月',pad(i)));
  fill(initial);
  q('h2').textContent=before?'編輯電子報':'新增電子報';
  submit.textContent=before?'儲存變更':'上架電子報';
  if(before){title.value=before.title;controls.summary.value=before.summary;}
  q('[data-impact]').textContent=before?'只修改文字時可保留目前的 PDF。更換 PDF 會同步更新封面，原本的閱讀連結不變。':
    '單月刊請將開始與結束月份設為同一個月。上架後，社員就能從「電子報報」翻閱。';
  form.oninput=e=>{
    state.dirty=true;
    if(!failed&&status.classList.contains('ed-error'))say('');
    if(e.target===title)editedTitle=!!title.value.trim();
    if(['first','last','year'].includes(e.target.name)){
      editedPeriod=true;
      if(first===e.target&&last.value<first.value)last.value=first.value;
      if(last===e.target&&last.value<first.value)first.value=last.value;
      if(!editedTitle)try{title.value=defaultTitle(periodKey(controls.year.value,first.value,last.value));}catch{}
    }
  };
  async function choose(picked){
    if(loading||state.busy||!picked||!current())return;
    loading=true;state.dirty=true;file=null;failed=false;refresh();showFile(null);
    say('準備處理檔案…');q('[data-filename]').textContent=picked.name;
    try{
      const {preparePDF}=await import('./prepare.mjs?v=ed1');
      if(!current())return;
      const pdf=await preparePDF(picked,say,current);
      if(!current())return;
      file=pdf;
      const key=periodFromFile(picked.name);
      if(!before&&!editedPeriod&&key)fill(key);
      view.textContent='預覽 PDF ↗';showFile(pdf);
      say('封面已擷取。請確認刊名、月份與 PDF 內容。');
    }catch(e){
      if(!current())return;
      failed=true;
      say(issueError(e)+' 請重新選擇檔案。',true);
      if(before){
        size.append(button('保留目前的 PDF',()=>{
          failed=false;showFile(before);say('');q('[data-filename]').textContent='';refresh();
        }));
      }
    }finally{if(current()){loading=false;refresh();}}
  }
  input.onchange=()=>{const picked=input.files[0];input.value='';choose(picked);};
  drop.ondragover=e=>{e.preventDefault();if(!loading)drop.classList.add('ed-hover');};
  drop.ondragleave=()=>drop.classList.remove('ed-hover');
  drop.ondrop=e=>{e.preventDefault();drop.classList.remove('ed-hover');choose(e.dataTransfer.files[0]);};
  for(const b of host.querySelectorAll('[data-exit]'))b.onclick=()=>{
    if(!state.busy&&(!state.dirty||confirm('放棄這次尚未儲存的修改，返回電子報列表？')))back();
  };
  form.onsubmit=async e=>{
    e.preventDefault();
    if(loading||state.busy||submit.disabled||!current())return;
    try{
      const values=details(Object.fromEntries(new FormData(form)));
      if(file&&before&&!confirm('確定替換「'+before.title+'」的 PDF？\n原本的閱讀連結不變，請先確認新版內容正確。'))return;
      await save(values,file,say);
    }catch(e){say(issueError(e),true);status.focus();}
  };
  showFile(before);refresh();
}

screen('admin',async state=>{
  const {root,user,active,db}=state;
  const store=publication(db,user,active);
  let rows=[],filter='',stamp=0;
  function guard(e){if(state.dirty||state.busy){e.preventDefault();e.returnValue='';}}
  window.addEventListener('beforeunload',guard);
  state.stop=()=>{state.endEdit?.();window.removeEventListener('beforeunload',guard);};
  function lock(value){
    state.busy=value;root.inert=value;
    root.setAttribute('aria-busy',String(value));
  }
  function finish(){
    state.dirty=false;state.endEdit?.();state.endEdit=null;
  }
  async function apply(old,data,pdf,say){
    if(!active()||state.busy)return;
    const changed=data?{...(old||{}),...data}:null;
    if(changed&&rows.some(item=>item.id!==old?.id&&item.title===changed.title&&item.period===changed.period))
      throw Error('已有同月份、同刊名的電子報。請編輯原有期數，或使用不同刊名。');
    lock(true);
    try{
      const result=await store.change(old,data,pdf,say);
      if(!active())return;
      finish();filter='';
      const feedback='「'+(data?.title||old.title)+'」'+(data?old?'已更新。':'已上架。':'已刪除。')+
        (result.pending?'舊檔尚未完全清除，可在下方重試。':'');
      await load(feedback);
    }finally{if(active())lock(false);}
  }
  function edit(item){
    if(state.busy)return;
    ++stamp;
    editor(root,item,state,(values,file,say)=>apply(item,values,file,say),()=>{finish();list();});
    root.scrollIntoView({block:'start'});
  }
  function list(feedback=''){
    const turn=++stamp;
    const top=node('div','ed-row'),bar=node('div','ed-row ed-index-tools'),entries=node('div','ed-records');
    const notice=node('p','ed-message',feedback),count=node('strong'),search=node('input');
    notice.setAttribute('role','status');notice.tabIndex=-1;
    top.append(link('/newsletter/','ed-link','查看選刊頁 ↗'),button('＋ 新增電子報',()=>edit(null),'ed-primary'));
    search.type='search';search.setAttribute('aria-label','搜尋電子報');search.value=filter;search.placeholder='搜尋刊名、年份或簡介';
    bar.append(count,search);
    function show(msg,bad=false){notice.textContent=msg;notice.classList.toggle('ed-error',bad);}
    function results(){
      entries.replaceChildren();
      const set=rows.filter(item=>(item.title+' '+item.period+' '+item.summary).toLowerCase().includes(filter.toLowerCase().trim()));
      count.textContent=(filter?'找到 ':'已上架 ')+set.length+' 期';
      if(!set.length)entries.append(node('p','ed-muted',filter?'找不到符合的電子報。':'目前沒有電子報，選「新增電子報」上傳第一期。'));
      for(const item of set){
        const row=node('article','ed-record'),a=link(item.path,'ed-index-link'),info=node('span','ed-details');
        info.append(node('strong','ed-name',item.title),node('small','',
          (item.title!==defaultTitle(item.period)?monthLabel(item.period)+'　·　':'')+item.pages+' 頁　·　'+sizeText(item.size)));
        if(item.summary)info.append(node('span','ed-desc',item.summary));
        a.append(jacket(item),info);
        const actions=node('div','ed-actions');
        const del=button('刪除',async()=>{
          const impact=original(item.id)?'將從選刊頁及原翻閱網址移除，GitHub 留存的原 PDF 不受影響。':
            '將一併移除 PDF 和封面，已貼出的閱讀連結也會失效。';
          if(state.busy||!confirm('確定刪除「'+item.title+'」？\n'+impact+'刪除後無法在此復原。'))return;
          try{await apply(item,null,null,show);}catch(e){show(issueError(e),true);notice.focus();}
        },'ed-danger');
        actions.append(button('編輯',()=>edit(item)),del);
        row.append(a,actions);entries.append(row);
      }
    }
    search.oninput=()=>{filter=search.value;results();};
    root.replaceChildren(top,notice,bar,entries);results();
    if(feedback){notice.focus();root.scrollIntoView({block:'start'});}
    store.leftovers().then(docs=>{
      if(!docs.length||!active()||turn!==stamp)return;
      const retry=button('清理未使用的檔案（'+docs.length+'）',async()=>{
        if(state.busy||!confirm('清除已替換、已刪除及超過一天未完成的上傳檔？不影響已上架的電子報。'))return;
        lock(true);
        try{for(const doc of docs)await store.clean(doc.ref);if(active())list('已清理未使用的檔案。');}
        catch(e){show(issueError(e),true);}finally{if(active())lock(false);}
      });
      root.append(retry);
    }).catch(()=>{ /* Listing and publishing remain available during a cleanup check failure. */ });
  }
  async function load(feedback=''){
    root.replaceChildren(node('p','ed-muted',feedback+'正在讀取電子報…'));
    try{rows=await issues(db);if(active())list(feedback);}
    catch(e){if(active())root.replaceChildren(node('p','ed-error',feedback+issueError(e)),button('重新讀取',()=>load(feedback)));}
  }
  await load();
});
