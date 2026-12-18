import {catalogueMatches as filterTitles} from './catalog-search.mjs?v=shelf1';
import {identify,card,choices,gameNames} from './library.mjs?v=rank2';
import {thumbnail} from './table-info.mjs?v=games1';
import {esc,visual,reference} from './game-view.mjs?v=rank2';
import {withCover} from './cover-store.mjs?v=rank2';

export function createCoverPanel(library,sync,catalogue=choices(gameNames)){
 const el=document.createElement('details');
 el.id='game-covers';
 el.innerHTML=`<summary>桌遊封面管理</summary>
 <p>選擇一款桌遊，更換各場例會共用的封面。沒有封面時，選位畫面會留白。</p>
 <div class="cover-picker">
  <label>搜尋桌遊<input type="search" data-cover-search maxlength="200" placeholder="中英文名稱、別名或 BGG 編號" autocomplete="off"></label>
  <label>選擇桌遊<select data-cover-choice></select></label>
 </div>
 <small data-cover-count role="status"></small>
 <div data-matches role="group" aria-label="快速選擇桌遊" hidden></div>
 <div data-custom-name hidden><label>桌遊名稱<input type="text" maxlength="200" autocomplete="off" placeholder="請與報名時的名稱一致"></label>
 <button type="button" data-find-cover>查看封面</button></div>
 <div data-cover-tools hidden>
  <h3 data-cover-title></h3>
  <div class="cover-work">
   <div><div data-preview></div><small data-preview-caption></small><div data-credit></div></div>
   <div><label>上傳外盒正面圖<input type="file" accept="image/jpeg,image/png,image/webp"></label>
   <small>請選擇可分享、以外盒正面為主的官方商品圖，避免擺拍或配件照。支援 10 MB 以內的 JPG、PNG、WebP，會等比例壓縮。</small>
   <div class="cover-actions"><button type="button" data-save-cover>儲存共用封面</button>
    <button type="button" data-discard-cover>取消換圖</button></div>
   </div>
  </div>
 </div>
 <p data-cover-msg role="status" aria-live="polite"></p>
 <button type="button" data-retry-cover hidden>重新讀取</button>`;
 const q=s=>el.querySelector(s);
 const search=q('[data-cover-search]'),count=q('[data-cover-count]');
 const select=q('select'),custom=q('[data-custom-name]'),input=q('input[type=text]'),find=q('[data-find-cover]');
 const tools=q('[data-cover-tools]'),file=q('input[type=file]'),save=q('[data-save-cover]'),cancel=q('[data-discard-cover]');
 const status=q('[data-cover-msg]'),retry=q('[data-retry-cover]');
 let name='',offers=[],draft,seq=0,saving=false,working=false;
 const other='other',suggestions=q('[data-matches]');
 function quickPick(title){
  if(saving||working)return;
  select.value='game:'+title;select.dispatchEvent(new Event('change'));
 }
 search.addEventListener('keydown',e=>{
  if(e.key==='Enter'&&!e.isComposing&&!suggestions.hidden&&suggestions.firstElementChild){
   e.preventDefault();suggestions.firstElementChild.click();
  }
 });
 function message(s,error=false){
  status.classList.toggle('form-error',error);
  status.textContent=s;
 }
 function refreshChoices(list){
  offers=choices(list);
  const used=new Set(offers.map(t=>identify(t).id));
  const group=(title,rows)=>rows.length?`<optgroup label="${title}">${rows.map(t=>`<option value="game:${esc(t)}">${esc(t)}</option>`).join('')}</optgroup>`:'';
  const matching=filterTitles(offers,search.value);
  const others=filterTitles(catalogue.filter(t=>!used.has(identify(t).id)),search.value);
  const free=select.value===other;
  const extra=!free&&name&&![...matching,...others].includes(name)?[name]:[];
  const total=matching.length+others.length;
  count.textContent=!search.value.trim()?'桌遊庫共 '+catalogue.length+' 款。可依中文、英文、別名或 BGG 編號搜尋。':
    total?'找到 '+total+' 款。'+(total>4?'下方列出前 4 款，也可從選單查看全部。':'選擇遊戲就能查看封面。'):'沒有符合的桌遊。可選「其他桌遊」並輸入報名時的名稱。';
  select.innerHTML='<option value="">請選擇桌遊</option><option value="other">其他桌遊，輸入名稱…</option>'+
    group('目前選取',matching)+group('桌遊庫',others)+group('目前選擇',extra);
  select.value=free?other:name?'game:'+name:'';
  suggestions.replaceChildren();
  suggestions.hidden=!search.value.trim()||!total;
  if(!suggestions.hidden){
   for(const title of matching.concat(others).slice(0,4)){
    const button=document.createElement('button');
    button.type='button';button.textContent=title;button.disabled=saving||working;
    button.setAttribute('aria-pressed',String(title===name));
    button.onclick=()=>quickPick(title);suggestions.append(button);
   }
  }
 }
 function draw(key){
  if(key&&(!name||identify(name).id!==key))return;
  const entry=name&&library.get(name);
  search.disabled=select.disabled=input.disabled=find.disabled=saving||working;
  for(const btn of suggestions.children)btn.disabled=saving||working;
  tools.hidden=!name;
  retry.hidden=!entry?.failed;
  if(!name)return;
  q('[data-cover-title]').textContent=name;
  if(draft&&!saving&&entry?.ready&&draft.rev!==entry.rev){
   draft=null;file.value='';
   message('另一位幹部已更換封面。請先確認新圖，再重新選擇檔案。',true);
  }
  const preview=draft?{name,cover:draft.image,kind:'新封面預覽'}:withCover(card(name),library);
  q('[data-preview]').innerHTML=visual(preview,false);
  q('[data-preview-caption]').textContent=draft?'新封面預覽 · 尚未儲存':entry?.failed?'目前無法讀取':!entry?.ready?'正在連線讀取…':preview.kind||'尚無封面';
  q('[data-credit]').innerHTML=reference(preview);
  file.disabled=!!(saving||working||!entry?.ready);
  save.disabled=file.disabled||!draft;
  cancel.hidden=!draft;
  cancel.disabled=saving;
  if(entry?.failed)message('無法讀取封面，請確認網路和管理權限後重試。',true);
 }
 function choose(title){
  if(saving)return;
  seq++;working=false;draft=null;file.value='';name=title;message('');
  sync();draw();
 }
 function open(title){
  el.open=true;
  if(saving)return;
  search.value='';custom.hidden=true;select.value='';input.value='';
  if(name!==title)choose(title);
  refreshChoices(offers);
  el.scrollIntoView({block:'start'});
  select.focus({preventScroll:true});
 }
 search.oninput=()=>refreshChoices(offers);
 select.onchange=()=>{
  if(draft&&!confirm('確定放棄目前的封面預覽並切換桌遊？')){
   select.value=custom.hidden?'game:'+name:other;
   return;
  }
  custom.hidden=select.value!==other;
  input.value='';
  choose(select.value.startsWith('game:')?select.value.slice(5):'');
  refreshChoices(offers);
  if(!custom.hidden)input.focus();
 };
 input.oninput=()=>choose('');
 input.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault();find.click();}};
 find.onclick=()=>{
  const value=input.value.trim();
  if(!value||identify(value).id==='?'){message('請先輸入桌遊名稱。',true);input.focus();return;}
  choose(value);
 };
 retry.onclick=()=>{message('');sync();draw();};
 cancel.onclick=()=>choose(name);
 file.onchange=async()=>{
  const source=file.files?.[0],entry=library.get(name);
  if(!source||!entry?.ready||saving)return;
  const turn=++seq,rev=entry.rev;
  draft=null;working=true;
  message('正在壓縮圖片…');draw();
  try{
   const image=await thumbnail(source,true);
   if(turn!==seq)return;
   draft={image,rev};
   message('請確認「'+name+'」的預覽圖，按下儲存後才會套用到所有例會。');
  }catch(e){
   if(turn===seq){file.value='';message(e.message,true);}
  }finally{if(turn===seq){working=false;draw();}}
 };
 save.onclick=async()=>{
  if(!draft||saving||working)return;
  saving=true;message('正在儲存…');draw();
  try{
   await library.save(name,draft.image,draft.rev);
   file.value='';draft=null;
   message('已儲存「'+name+'」的共用封面，所有使用這款桌遊的例會都會套用。');
  }catch(e){
   message(e.code?'儲存失敗，請確認網路和管理權限後重試。':e.message,true);
  }finally{saving=false;draw();}
 };
 refreshChoices([]);
 return {el,open,draw,refreshChoices,get name(){return name;}};
}
