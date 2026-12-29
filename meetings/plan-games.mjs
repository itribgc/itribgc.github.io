import {choices,card} from './library.mjs?v=tw2';
import {catalogueMatches,editionBase,editionKey,matchedTitle} from './catalog-search.mjs?v=ops1';
import {visual,esc,levelTag} from './game-view.mjs?v=d1';
import {withCover} from './cover-store.mjs?v=ops1';
import {thumbnail} from './table-info.mjs?v=games1';
import {customTitle,gameKey} from './planning.mjs?v=hosts3';
import {isCustom} from './plan-store.mjs?v=hosts3';

// Both staff workflows edit a draft. Never change the submitted responses,
// and never add an unrecognised survey spelling to the library implicitly.
export function gamePicker(el,row,offers,catalog,changed){
 const survey=row.source==='survey';
 let local=[],known=new Map(),editions=new Map(),ready=false,replacing=-1;
 el.innerHTML=`<div class="plan-chips"></div>
  <div class="plan-search">
   <label><span data-target>搜尋桌遊</span><input data-field="game" type="search" maxlength="200" placeholder="中英文、別名或 BGG 編號" autocomplete="off"></label>
   <label><span data-match-label>選取後加入本桌</span><select data-match></select></label>
   <button type="button" data-create hidden></button>
   <button type="button" data-cancel-match hidden>取消改配對</button>
  </div><small data-search-note role="status"></small>`;
 const q=s=>el.querySelector(s);
 const input=q('input'),list=q('select'),create=q('[data-create]'),chips=q('.plan-chips'),note=q('[data-search-note]');
 const cancel=q('[data-cancel-match]');
 const button=(label,aria,fn)=>{
  const b=document.createElement('button');b.type='button';b.textContent=label;b.ariaLabel=aria;b.onclick=fn;return b;
 };
 function picked(){
  chips.replaceChildren(...row.games.map((name,i)=>{
   const key=gameKey(name);
   const remove=()=>{
    row.games.splice(i,1);row.newGames?.delete(key);reset();changed();
   };
   if(!survey)return button(name+'  ×','移除 '+name,remove);
   const line=document.createElement('div'),title=document.createElement('span');
   line.className='plan-title';line.classList.toggle('is-target',i===replacing);
   title.textContent=name;
   line.append(title);
   const equivalent=ready&&!known.has(key)&&match(name);
   if(ready&&!known.has(key)){
    const extra=document.createElement('small');
    extra.textContent=catalog.local?'本場測試用':row.newGames.has(key)?'將新增至桌遊庫':equivalent?'找到同款':editionBase(name)?'請確認版本':'未收錄';
    title.append(extra);
   }
   const replace=()=>{
    replacing=i;input.value=name;paint();input.focus();input.select();
   };
   line.append(button('改配對','改配對 '+name,replace));
   if(equivalent){
    if(!row.games.some(n=>gameKey(n)===gameKey(equivalent)))line.append(button('改用「'+equivalent+'」','改用 '+equivalent,()=>{
     replacing=i;add(equivalent);
    }));
   }else if(!catalog.local&&ready&&!known.has(key)){
    const add=row.newGames.has(key);
    line.append(button(add?'取消新增':'新增至桌遊庫',(add?'取消新增 ':'新增至桌遊庫 ')+name,()=>{
     if(add)row.newGames.delete(key);
     else{
      try{customTitle(name);}catch(e){note.textContent=e.message;return;}
      row.newGames.add(key);
     }
     reset();changed();
    }));
   }
   line.append(button('移除','移除 '+name,remove));
   return line;
  }));
 }
 function match(raw){
  if(!raw)return;
  const exact=known.get(gameKey(raw))||matchedTitle(raw);
  return exact&&known.has(gameKey(exact))?exact:editions.get(editionKey(raw));
 }
 function filter(){
  if(!ready)return;
  const raw=input.value.trim();
  const seen=new Set(row.games.map(gameKey));
  const exact=match(raw);
  const suggestions=catalogueMatches(local,raw).filter(t=>!seen.has(gameKey(t)));
  const prefix=replacing>=0?'改為':'加入';
  list.replaceChildren(new Option(suggestions.length?prefix+'…（'+suggestions.length+' 款）':'沒有其他符合的桌遊',''),
    ...suggestions.map(t=>new Option(t,t)));
  list.disabled=!suggestions.length;
  const included=raw&&seen.has(gameKey(exact||raw));
  create.hidden=!raw||!!included||!!exact;
  create.textContent='新增「'+raw+'」';
  note.textContent=replacing>=0?'從清單選擇「'+row.games[replacing]+'」實際對應的桌遊，或輸入新名稱。':
    included?'本桌已加入這款桌遊。':catalog.local?'可選取或新增多款桌遊，只留在這場測試，不會修改典籍。':!create.hidden?'找不到可新增，按「儲存排桌」才會寫入桌遊庫。':
    survey?'只調整本桌。新增的遊戲可稍後到「守夜人典籍」補封面、簡介和攻略。':'可多選，點已加入的名稱即可移除。';
 }
 function paint(){
  const edit=replacing>=0;
  cancel.hidden=!edit;
  q('[data-target]').textContent=edit?'搜尋要改配對的桌遊':'搜尋桌遊';
  q('[data-match-label]').textContent=edit?'選取後替換原桌遊':'選取後加入本桌';
  picked();filter();
 }
 function reset(){replacing=-1;input.value='';paint();}
 function add(value,createNew=false){
  let title;
  try{title=customTitle(value);}
  catch(e){note.textContent=e.message;input.focus();return;}
  const id=gameKey(title);
  if(row.games.some(n=>gameKey(n)===id)){note.textContent='這一桌已有同款桌遊。';return;}
  if(replacing>=0){
   row.newGames?.delete(gameKey(row.games[replacing]));
   row.games[replacing]=title;
  }else row.games.push(title);
  if(createNew)row.newGames?.add(id);
  reset();changed();
 }
 cancel.onclick=reset;
 list.onchange=()=>{if(list.value)add(list.value);};
 create.onclick=()=>add(input.value,true);
 input.oninput=filter;
 input.onkeydown=e=>{
  if(e.isComposing||e.keyCode===229)return;
  if(e.key==='Escape'){e.preventDefault();reset();return;}
  if(e.key!=='Enter')return;
  e.preventDefault();
  const exact=match(input.value.trim());
  if(exact)add(exact);
  else if(!list.disabled)list.focus();
  else if(!create.hidden)create.focus();
 };
 if(survey){
  const actions=document.createElement('div');actions.className='plan-recover';
  const restore=games=>{row.games=[...games];row.newGames.clear();reset();changed();};
  const original=document.createElement('small');
  original.textContent='原報名　'+(row.original.join('、')||'未填');
  actions.append(original,button('還原原填','還原原填桌遊',()=>restore(row.original)));
  if(JSON.stringify(row.suggested)!==JSON.stringify(row.original)||JSON.stringify(row.suggested)!==JSON.stringify(row.games)){
   actions.append(button('套用辨識結果','套用辨識結果 '+row.suggested.join('、'),()=>restore(row.suggested)));
  }
  el.prepend(actions);
 }
 picked();list.disabled=input.disabled=true;note.textContent='正在讀取桌遊列表…';
 catalog.search('',survey?[]:offers).then(names=>{
  local=names;known=new Map(local.map(t=>[gameKey(t),t]));
  editions=new Map(local.map(t=>[editionKey(t),t]));
  ready=true;input.disabled=false;paint();
 }).catch(()=>{note.textContent='目前無法載入桌遊庫，請重新整理後再試。';});
 return {input,reset};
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
