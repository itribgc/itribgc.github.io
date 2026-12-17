import {choices,identify,card} from './library.mjs';
import {titles,thumbnail} from './table-info.mjs?v=games1';
import {esc,visual,reference} from './game-view.mjs';
import {discover} from './lookup.mjs';

const pending=new Map();
function search(name){
  if(!pending.has(name))pending.set(name,discover(name).catch(()=>({})).finally(()=>pending.delete(name)));
  return pending.get(name);
}
const rowValue=el=>el.querySelector('select').value;
const guideRows=area=>Array.from(area.querySelectorAll('.game-option'));
const noList='這場沒有社員提供桌遊。請先確認本場報名結果，不能自行加入未報名的遊戲。';

export function mountGameEditors(root,m,submitted,cards){
 const offers=choices(submitted);
 const info=root.querySelector('[data-offers]');
 if(!info)return;
 info.innerHTML=offers.length?`<summary>本場可開桌遊 · ${offers.length} 款</summary><p>${offers.map(esc).join('、')}</p>`:
   '<summary>本場可開桌遊 · 0 款</summary><p>'+noList+'</p>';
 info.open=!offers.length;
 for(const form of root.querySelectorAll('[data-kind="table"]')){
  const area=form.querySelector('[data-game-editor]');
  const table=m.tables.find(t=>t.id===form.dataset.id);
  const list=table?titles(table):[''];
  area.innerHTML='<p class="game-hint">依遊玩順序選擇，一桌可排多款。選到未收錄的遊戲圖文時，會以桌遊名稱查詢 Wikimedia。</p><div data-options></div><button type="button" class="add-game">＋ 同桌再加一款</button>';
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
    row.invalidImage=false;
    if(!selected){
      slot.textContent=name?'原設定「'+name+'」不符合本場清單，請重新選擇。':'';
      return;
    }
    const details=card(selected,cards);
    slot.innerHTML=`<div class="game-preview"><div data-thumb></div><div>
     <p data-lookup role="status"></p><div data-credit></div>
     <details><summary>查看或調整本場圖文</summary>
     <label>玩法<textarea maxlength="650" data-how></textarea></label>
     <label>入門攻略<textarea maxlength="400" data-tip></textarea></label>
     <label>補上可使用的封面（10 MB 以內，會自動壓縮）<input type="file" data-upload accept="image/jpeg,image/png,image/webp"></label>
     <button type="button" data-reset>還原預設圖文</button>
     <button type="button" data-lookup-again>再查一次</button></details>
     </div></div>`;
    const thumb=slot.querySelector('[data-thumb]'),status=slot.querySelector('[data-lookup]'),credit=slot.querySelector('[data-credit]');
    const how=slot.querySelector('[data-how]'),tip=slot.querySelector('[data-tip]'),upload=slot.querySelector('[data-upload]');
    const retry=slot.querySelector('[data-lookup-again]'),reset=slot.querySelector('[data-reset]');
    const update=(c,first=false)=>{
      if(first||!how.value)how.value=c.how||'';
      if(first||!tip.value)tip.value=c.tip||'';
      thumb.innerHTML=visual(c,false);
      credit.innerHTML=reference(c);
      status.textContent=[c.baseOnly?'主遊戲資料':c.kind||'缺圖，先顯示桌遊名牌',how.value?'已有玩法':'待補玩法',tip.value?'已有攻略':'待補攻略'].join(' · ');
    };
    update(details,true);
    how.required=!!base.how;tip.required=!!base.tip;
    retry.hidden=!!(base.cover&&base.how);
    const valid=()=>row.isConnected&&revision===key&&select.value===selected;
    upload.onchange=async()=>{
      const file=upload.files?.[0];if(!file)return;
      row.pending=true;row.invalidImage=true;upload.disabled=reset.disabled=retry.disabled=true;
      try{
        const cover=await thumbnail(file,true);
        if(!valid())return;
        row.saved={...row.saved,name:selected,cover,kind:'幹部提供封面'};
        delete row.saved.credit;
        row.invalidImage=false;
        update({...details,...row.saved,credit:null});
      }catch(e){
        if(valid()){status.textContent=e.message+' 請改選圖片或還原預設圖文。';upload.value='';}
      }finally{
        if(valid()){row.pending=false;upload.disabled=reset.disabled=retry.disabled=false;}
      }
    };
    reset.onclick=()=>{
      row.invalidImage=false;row.saved=undefined;upload.value='';
      update({...base,name:selected},true);
    };
    const find=async()=>{
      if(row.pending)return;
      row.pending=true;
      status.textContent='正在比對遊戲名稱與公開圖文…';
      upload.disabled=retry.disabled=reset.disabled=true;
      try{
        const result=await search(selected);
        if(!valid())return;
        if(!row.saved?.cover&&result.cover)row.saved={...row.saved,cover:result.cover,kind:result.kind,credit:result.credit};
        if(!how.value&&result.how)row.saved={...row.saved,how:result.how,article:result.article};
        if(!tip.value&&result.tip)row.saved={...row.saved,tip:result.tip};
        update({...details,...row.saved});
        if(!result.how&&!result.cover)status.textContent+=' · 未找到其他可確認的資料';
      }finally{
        if(valid()){row.pending=false;upload.disabled=retry.disabled=reset.disabled=false;}
      }
    };
    retry.onclick=find;
    if(lookup&&(!details.cover||!details.how))await find();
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
}
export function readGameEditor(form,offers,previous,m){
 if(!offers)throw Error('請等候本場桌遊清單載入。');
 if(!offers.length)throw Error(noList);
 const rows=guideRows(form);
 if(rows.some(row=>row.pending))throw Error('正在整理桌遊圖文，完成後請再儲存。');
 if(rows.some(row=>row.invalidImage))throw Error('封面處理失敗，請改選圖片或還原預設圖文。');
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
 if(new TextEncoder().encode(JSON.stringify(next)).length>720000)throw Error('本場補充圖文超過容量，請移除部分自訂圖片。');
 return {games,cards:JSON.stringify(next)===JSON.stringify(previous)?undefined:next};
}
