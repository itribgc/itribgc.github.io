import {choices,filterTitles,card} from './library.mjs?v=rank2';
import {visual,esc,levelTag} from './game-view.mjs?v=club19';
import {withCover} from './cover-store.mjs?v=club19';
import {thumbnail} from './table-info.mjs?v=games1';
import {customTitle,gameKey} from './planning.mjs?v=planner1';
import {isCustom} from './plan-store.mjs?v=club19';

// Keep each row's selected titles in order. Typing never posts a new game.
export function gamePicker(el,row,offers,catalog,changed){
 let local=[],ready=false;
 el.innerHTML=`<div class="plan-chips"></div><div class="plan-search">
  <label>搜尋桌遊<input data-field="game" type="search" maxlength="200" placeholder="中英文、別名或 BGG 編號" autocomplete="off"></label>
  <label>選取後加入本桌<select data-match></select></label>
  <button type="button" data-create hidden>新增桌遊</button></div>
  <small data-search-note role="status"></small>`;
 const q=s=>el.querySelector(s);
 const input=q('input'),list=q('select'),create=q('[data-create]'),chips=q('.plan-chips'),note=q('[data-search-note]');
 function picked(){
  const buttons=row.games.map((name,i)=>{
   const b=document.createElement('button');
   b.type='button';b.textContent=name+'  ×';b.setAttribute('aria-label','移除 '+name);
   b.onclick=()=>{row.games.splice(i,1);picked();filter();changed();input.focus();};
   return b;
  });
  chips.replaceChildren(...buttons);
 }
 function filter(){
  const raw=input.value.trim();
  if(!ready)return;
  const seen=new Set(row.games.map(gameKey));
  const matches=filterTitles(local,raw);
  function show(extra=[],failed=false){
   const found=extra.length?choices([...extra,...matches]):matches;
   const suggestions=found.filter(t=>!seen.has(gameKey(t)));
   list.replaceChildren(new Option(suggestions.length?'請選擇桌遊（'+suggestions.length+'）':'沒有其他符合的桌遊',''),
    ...suggestions.map(t=>new Option(t,t)));
   list.disabled=!suggestions.length;
   const key=raw&&gameKey(raw);
   const included=seen.has(key),exact=found.some(t=>gameKey(t)===key);
   create.hidden=!raw||included||exact;
   create.textContent='新增「'+raw+'」';
   note.textContent=included?'本桌已加入這款桌遊。':failed?'暫時無法查詢自建桌遊，請確認連線。':
     !create.hidden?'可直接新增，儲存排桌後才會寫入桌遊庫。':'可多選，點已加入的名稱即可移除。';
  }
  show();

 }
 function add(value){
  let title;
  try{title=customTitle(value);}
  catch(e){note.textContent=e.message;input.focus();return;}
  const id=gameKey(title);
  if(row.games.some(n=>gameKey(n)===id)){note.textContent='這一桌已有同款桌遊。';return;}
  row.games.push(local.find(t=>gameKey(t)===id)||title);
  input.value='';picked();filter();changed();
 }
 list.onchange=()=>{if(list.value)add(list.value);};
 create.onclick=()=>add(input.value);
 input.oninput=filter;
 input.onkeydown=e=>{
  if(e.isComposing||e.key!=='Enter')return;
  e.preventDefault();
  const options=Array.from(list.options).slice(1);
  const exact=options.find(o=>gameKey(o.value)===gameKey(input.value));
  if(exact)add(exact.value);
  else if(options.length===1)add(options[0].value);
  else if(!options.length&&input.value.trim())add(input.value);
  else list.focus();
 };
 picked();list.disabled=input.disabled=true;note.textContent='正在讀取桌遊列表…';
 catalog.search('',offers).then(names=>{
  local=names;ready=true;input.disabled=false;filter();
 }).catch(()=>{note.textContent='桌遊庫暫時無法使用，請重新整理後再試。';});
 return input;
}

// One optional editor for each chosen title, shared when a game is played on
// two tables. Detach unused editors without losing drafts when toggling rows.
export function gameNotes(slot,catalog,cards,covers,dirty){
 const entries=new Map();
 const visible=()=>Array.from(entries.values()).filter(e=>e.section.isConnected);
 function entryFor(name){
  const key=gameKey(name);
  if(entries.has(key))return entries.get(key);
  const section=document.createElement('details');
  section.className='plan-note';
  section.innerHTML=`<summary><span data-thumb></span><span>${esc(name)} <span data-rating></span></span><small>封面、簡介與攻略</small></summary>
   <div class="plan-note-fields">
   <label>上傳共用外盒封面<input type="file" accept="image/jpeg,image/png,image/webp"></label>
   <small>選填 JPG、PNG 或 WebP，最大 10 MB。儲存前會壓縮，套用到使用這款桌遊的所有例會。</small>
   <button type="button" data-undo hidden>取消換圖</button>
   <label>桌遊簡介／玩法<textarea maxlength="650" data-intro placeholder="簡短介紹遊戲目標和玩法"></textarea></label>
   <label>入門攻略<textarea maxlength="400" data-strategy placeholder="適合第一次玩的社員"></textarea></label>
   <label class="check" hidden><input type="checkbox" data-default>同步更新桌遊庫的預設簡介與攻略</label>
   </div><small data-note-status role="status"></small><button type="button" data-retry hidden>重試</button>`;
  const q=s=>section.querySelector(s);
  const how=q('[data-intro]'),tip=q('[data-strategy]'),status=q('[data-note-status]'),file=q('[type=file]');
  const share=q('[data-default]'),undo=q('[data-undo]'),retry=q('[data-retry]');
  const current=card(name,cards);
  const entry={name,section,key};
  entries.set(key,entry);
  let image=null,uploading=false,seq=0;
  function preview(){
   const view=withCover(current,covers);
   if(image)Object.assign(view,{cover:image.data,kind:'新封面'});
   q('[data-thumb]').innerHTML=visual(view,false);
   q('[data-rating]').innerHTML=levelTag(name,covers);
   if(image&&covers.get(name)?.ready&&image.rev!==covers.get(name).rev){
    status.textContent='共用封面已更新，請取消換圖後再選一次。';
   }
  }
  entry.paint=preview;
  preview();
  async function load(){
   entry.ready=false;retry.hidden=true;
   status.textContent='載入桌遊資料中…';
   how.disabled=tip.disabled=true;
   try{
    const saved=await catalog.load(name);
    entry.original=saved;
    share.parentElement.hidden=!saved;
    const local=cards.find(c=>c.name===name);
    const source={how:local?.how||saved?.how||current.how||'',tip:local?.tip||saved?.tip||current.tip||''};
    how.value=source.how;tip.value=source.tip;
    entry.initial=source;entry.ready=true;
    how.disabled=tip.disabled=false;
    status.textContent=isCustom(name)&&!saved?'儲存後會將名稱與填寫的介紹加入桌遊庫。':'簡介與攻略會顯示在本場的「查看各桌桌遊簡介」。';
   }catch{
    status.textContent='無法載入自建桌遊，請重新連線後重試。';retry.hidden=false;
   }
  }
  retry.onclick=load;
  load();
  how.oninput=tip.oninput=share.onchange=dirty;
  undo.onclick=()=>{
   seq++;image=null;uploading=false;file.value='';undo.hidden=true;
   status.textContent='保留原封面。';preview();dirty();
  };
  file.onchange=async()=>{
   const choice=file.files[0];
   if(!choice)return;
   const token=++seq,remote=covers.get(name);
   image=null;uploading=true;undo.hidden=false;
   dirty();
   try{
    if(!remote?.ready)throw Error('共用封面尚未載入，請稍後再選一次。');
    const rev=remote.rev;
    status.textContent='正在壓縮…';
    const data=await thumbnail(choice,true);
    if(seq!==token)return;
    image={data,rev};status.textContent='已壓縮，儲存排桌後會更新共用封面。';
   }catch(e){
    if(seq===token){file.value='';status.textContent=e.message;undo.hidden=true;}
   }finally{
    if(seq===token){uploading=false;preview();}
   }
  };
  entry.read=()=>{
   if(!entry.ready||uploading){
    section.open=true;
    throw Error('「'+name+'」的桌遊資料尚未就緒，請確認圖文後再儲存。');
   }
   const values={how:how.value.trim(),tip:tip.value.trim()};
   if(entry.original?.hidden)throw Error('「'+name+'」已從桌遊庫移除，請先從桌遊列表復原。');
   const saveDefault=(isCustom(name)&&!entry.original)||share.checked;
   return {...values,name,image,original:entry.original,saveDefault,
    changed:!!image||saveDefault||values.how!==entry.initial.how||values.tip!==entry.initial.tip,
    committed(){
     if(saveDefault)entry.original={name:entry.original?.name||name,...values,rev:(entry.original?.rev||0)+1};
     entry.initial=values;image=null;undo.hidden=true;file.value='';share.checked=false;
     share.parentElement.hidden=!entry.original;
     preview();status.textContent='已儲存。';
    }};
  };
  return entry;
 }
 return {
  show(names){
   const unique=choices(names);
   slot.hidden=!unique.length;
   const list=slot.querySelector('[data-notes]');
   const nodes=unique.map(n=>entryFor(n).section);
   if(nodes.length!==list.children.length||nodes.some((el,i)=>el!==list.children[i]))list.replaceChildren(...nodes);
  },
  paint(key){entries.get(key)?.paint();},
  read(){return new Map(visible().map(e=>[e.key,e.read()]));}
 };
}
