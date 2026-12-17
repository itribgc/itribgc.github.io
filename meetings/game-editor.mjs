import {choices,identify,card} from './library.mjs?v=covers1';
import {withCover} from './cover-store.mjs';
import {titles} from './table-info.mjs?v=games1';
import {esc,visual,reference} from './game-view.mjs?v=covers1';
import {discover} from './lookup.mjs?v=covers1';

const pending=new Map();
function search(name){
  if(!pending.has(name))pending.set(name,discover(name,{textOnly:true}).catch(()=>({})).finally(()=>pending.delete(name)));
  return pending.get(name);
}
const rowValue=el=>el.querySelector('select').value;
const guideRows=area=>Array.from(area.querySelectorAll('.game-option'));
const noList='這場沒有社員提供桌遊。請先確認本場報名結果，不能自行加入未報名的遊戲。';

export function mountGameEditors(root,m,submitted,cards,library,coverPanel,syncCovers){
 const offers=choices(submitted);
 coverPanel?.refreshChoices(offers);
 const info=root.querySelector('[data-offers]');
 if(!info)return;
 info.innerHTML=offers.length?`<summary>本場可開桌遊 · ${offers.length} 款</summary><p>${offers.map(esc).join('、')}</p>`:
   '<summary>本場可開桌遊 · 0 款</summary><p>'+noList+'</p>';
 info.open=!offers.length;
 let mounting=true;
 for(const form of root.querySelectorAll('[data-kind="table"]')){
  const area=form.querySelector('[data-game-editor]');
  const table=m.tables.find(t=>t.id===form.dataset.id);
  const list=table?titles(table):[''];
  area.innerHTML='<p class="game-hint">依遊玩順序選擇，一桌可排多款。未收錄的遊戲會以名稱查詢 Wikimedia 的文字介紹。封面可另外上傳。</p><div data-options></div><button type="button" class="add-game">＋ 同桌再加一款</button>';
  const add=area.querySelector('.add-game');
  const save=form.querySelector('button:not([type])');
  save.disabled=!offers.length;
  function sync(){
   const rows=guideRows(area),values=rows.map(rowValue);
   rows.forEach((row,i)=>{
    const select=row.querySelector('select');
    row.querySelector('.option-index').textContent='第 '+(i+1)+' 款';
    row.querySelector('.drop-game').disabled=rows.length===1;
    for(const option of select.options)option.disabled=!!option.value && option.value!==select.value && values.includes(option.value);
   });
   add.disabled=rows.length>=offers.length;
   if(!mounting)syncCovers?.();
  }
  function append(name){
   const row=document.createElement('div');
   row.className='game-option';
   const value=offers.find(title=>identify(title).id===identify(name).id)||'';
   row.innerHTML=`<div class="option-line"><label><span class="option-index">桌遊</span><select required aria-label="選擇本場桌遊">
   <option value="">${offers.length?'請選擇本場桌遊':'本場沒有可選桌遊'}</option>
   ${offers.map(s=>`<option value="${esc(s)}">${esc(s)}</option>`).join('')}</select></label>
   <button type="button" class="drop-game">移除</button></div><div data-card-info></div>`;
   const select=row.querySelector('select'),slot=row.querySelector('[data-card-info]');
   select.disabled=!offers.length;
   select.value=value;
   let revision=0;
   async function show(lookup=false){
    const key=++revision,selected=select.value,base=identify(selected);
    row.saved=cards.find(c=>c.name===selected);
    row.pending=false;
    row.paintCover=null;
    if(!selected){
      slot.textContent=name?'原設定「'+name+'」不符合本場清單，請重新選擇。':'';
      return;
    }
    const details=card(selected,cards);
    slot.innerHTML=`<div class="game-preview"><div data-thumb></div><div>
     <p data-lookup role="status"></p><div data-credit></div>
     <button type="button" data-manage-cover>管理這款桌遊的封面</button>
     <details><summary>查看或調整本場介紹</summary>
     <label>玩法<textarea maxlength="650" data-how></textarea></label>
     <label>入門攻略<textarea maxlength="400" data-tip></textarea></label>
     <button type="button" data-reset>還原預設介紹</button>
     <button type="button" data-lookup-again>重新查詢介紹</button></details>
     </div></div>`;
    const thumb=slot.querySelector('[data-thumb]'),status=slot.querySelector('[data-lookup]'),credit=slot.querySelector('[data-credit]');
    const how=slot.querySelector('[data-how]'),tip=slot.querySelector('[data-tip]');
    const retry=slot.querySelector('[data-lookup-again]'),reset=slot.querySelector('[data-reset]');
    const manage=slot.querySelector('[data-manage-cover]');
    manage.hidden=!coverPanel;
    manage.onclick=()=>coverPanel.open(selected);
    const update=(c,first=false)=>{
      if(first||!how.value)how.value=c.how||'';
      if(first||!tip.value)tip.value=c.tip||'';
      row.paintCover=changed=>{
       if(changed&&changed!==base.id)return;
       const view=withCover(c,library);
       thumb.innerHTML=visual(view,false);
       credit.innerHTML=reference(view);
       status.textContent=[view.kind||'尚無封面',how.value?'已有玩法':'待補玩法',tip.value?'已有攻略':'待補攻略'].join(' · ');
      };
      row.paintCover();
    };
    update(details,true);
    how.required=!!base.how;tip.required=!!base.tip;
    retry.hidden=!!base.how;
    const valid=()=>row.isConnected&&revision===key&&select.value===selected;
    reset.onclick=()=>{
      row.saved=row.saved?.cover?{name:selected,cover:row.saved.cover,kind:row.saved.kind||'本場圖片',...(row.saved.credit?{credit:row.saved.credit}:{})}:undefined;
      update(card(selected,row.saved?[row.saved]:[]),true);
    };
    const find=async()=>{
      if(row.pending)return;
      row.pending=true;
      status.textContent='正在比對遊戲名稱與公開介紹…';
      retry.disabled=reset.disabled=true;
      try{
        const result=await search(selected);
        if(!valid())return;
        if(!how.value&&result.how)row.saved={...row.saved,how:result.how,article:result.article};
        if(!tip.value&&result.tip)row.saved={...row.saved,tip:result.tip};
        update({...details,...row.saved});
        if(!result.how)status.textContent+=' · 未找到其他可確認的資料';
      }finally{
        if(valid()){row.pending=false;retry.disabled=reset.disabled=false;}
      }
    };
    retry.onclick=find;
    if(lookup&&!details.how)await find();
   }
   select.onchange=()=>{sync();show(true);};
   row.querySelector('.drop-game').onclick=()=>{row.remove();sync();};
   area.querySelector('[data-options]').append(row);
   show();sync();
   return select;
  }
  for(const name of list)append(name);
  add.onclick=()=>append('').focus();
 }
 mounting=false;
 syncCovers?.();
}
export function readGameEditor(form,offers,previous,m){
 if(!offers)throw Error('請等候本場桌遊清單載入。');
 if(!offers.length)throw Error(noList);
 const rows=guideRows(form);
 if(rows.some(row=>row.pending))throw Error('正在整理桌遊圖文，完成後請再儲存。');
 const games=rows.map(rowValue),cards=new Map(previous.map(c=>[c.name,c]));
 if(!games.length||games.some(name=>!offers.includes(name)))throw Error('請從本場清單選擇桌遊。');
 if(new Set(games.map(name=>identify(name).id)).size!==games.length)throw Error('同一桌請勿重複選擇同一款遊戲。');
 for(const [i,row] of rows.entries()){
  const name=games[i],record={name,...row.saved},base=identify(name);
  for(const k of ['how','tip']){
   const value=row.querySelector('[data-'+k+']').value.trim();
   if(value&&value!==base[k])record[k]=value;else delete record[k];
  }
  if(!record.how)delete record.article;
  if(record.cover||record.how||record.tip)cards.set(name,record);else cards.delete(name);
 }
 const used=new Set([...games,...m.tables.filter(t=>t.id!==form.dataset.id).flatMap(titles)]);
 const next=Array.from(cards.values()).filter(row=>used.has(row.name));
 if(new TextEncoder().encode(JSON.stringify(next)).length>720000)throw Error('本場補充圖文超過容量，請縮短本場補充介紹。');
 return {games,cards:JSON.stringify(next)===JSON.stringify(previous)?undefined:next};
}
