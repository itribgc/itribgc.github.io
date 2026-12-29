import {duration} from '../registrations/survey.mjs?v=tw2';
import {esc,levelTag} from './game-view.mjs?v=d1';
import {titles} from './table-info.mjs?v=games1';
import {gameKey,planRows,planTitle,playerRange,playTime,selectRow,manualRow,totals,unchangedTables,prepareChanges} from './planning.mjs?v=hosts3';
import {gameNotes,gamePicker} from './plan-games.mjs?v=lab1';
import {gameCatalog,isCustom,prepareSteps} from './plan-store.mjs?v=hosts3';

const marker=(name,n)=>name+'・'+planTitle(n);
function infoRow(row,m){
 const manual=row.source==='manual';
 const player=manual?'手動指定':marker(row.name,row.planNumber);
 const tag=manual?'手動指定':planTitle(row.planNumber);
 const old=m.tables.find(t=>t.id===row.id);
 const locked=old?.locked?.length;
 const names=Object.entries(m.roster).sort((a,b)=>a[1].localeCompare(b[1],'zh-Hant'));
 const hostSelect=`<select data-field="host" aria-label="指定桌長"><option value="">選擇桌長</option>${names.map(([uid,n])=>
  `<option value="${esc(uid)}" ${row.host===uid?'selected':''}>${esc(n)}</option>`).join('')}</select>`;
 const input=(name,title,value,placeholder,number=false)=>`<input data-field="${name}" aria-label="${esc(player+' '+title)}" type="${number?'number':'text'}"
  value="${esc(value)}" placeholder="${placeholder}" ${number?'inputmode="numeric" step="1" min="1" max="'+(name==='order'?999:40)+'"':'maxlength="26"'}>`;
 const tr=document.createElement('tr');
 tr.className='plan-item';tr.dataset.source=row.source;
 tr.innerHTML=`<td class="plan-check"><label><input type="checkbox" aria-label="選用${esc(player)}" data-choose></label></td>
  <td class="plan-name">${manual?hostSelect:`<strong>${esc(row.name)}</strong><small>${esc(row.choice)} · ${row.count} 套</small>`}</td>
  <td class="plan-games"><strong>${tag}</strong><span data-games></span>
   ${old?.closed?'<small>這桌已關閉，暫不計入人數</small>':locked?`<small>已扣除 ${locked} 個鎖定席</small>`:''}
   ${manual?'':'<button type="button" data-adjust aria-expanded="false">調整桌遊</button>'}</td>
  <td class="plan-time" data-label="時間（分）">${manual?input('hours','遊玩時間',row.hours,'60～120'):esc(playTime(row)||'未填')}</td>
  <td class="plan-players" data-label="適合人數">${manual?input('players','適合人數（選填）',row.players,'選填'):esc(playerRange(row)||'未填')}</td>
  <td class="plan-cap" data-label="安排人數">${input('capacity','安排人數',row.capacity,'人',true)}<small data-range-note hidden>與建議人數不同，將採用安排人數。</small></td>
  <td class="plan-order" data-label="桌號">${input('order','桌號',row.order,'桌',true)}</td>`;
 return tr;
}

export function mountPlanner({slot,meeting,people,offers,cards,covers,db,syncCovers,save,done,reload,guests=0,localPlan}){
 let m=meeting,weekly=cards;
 const rows=planRows(m,people,offers),fixed=unchangedTables(m,rows);
 const catalog=localPlan?localPlan.catalog:gameCatalog(db),controls=new Map();
 const n=new Set(rows.filter(r=>r.source==='survey').map(r=>r.host)).size;
 slot.innerHTML=`<div class="plan-intro"><p><strong>報名開桌 · ${n} 人</strong>　
  ${n?'勾選劇本後填寫人數和桌號。點「調整桌遊」可改配對、移除或新增，不影響原報名。':'本場沒有人提出開桌劇本，可從報名名單手動指定。'}</p>
  <button type="button" data-new-manual>＋ 手動指定開桌</button></div>
  <table class="plan-grid" aria-label="本次開桌安排"><colgroup><col><col><col><col><col><col><col></colgroup>
  <thead><tr><th scope="col">選</th><th scope="col">開桌社員</th><th scope="col">劇本與桌遊</th><th scope="col">時間（分）</th><th scope="col">適合人數</th><th scope="col">安排人數</th><th scope="col">桌號</th></tr></thead>
  <tbody></tbody></table>
  ${fixed.length?`<div class="plan-fixed"><strong>既有桌次</strong> <small>已列入統計，可在下方進階設定調整。</small>
    ${fixed.map(t=>`<p>${esc(t.name)} · ${esc(m.roster[t.host]||'桌長待定')} · ${esc(titles(t).join('、'))} · ${t.closed?'關桌':t.capacity+' 人'}</p>`).join('')}</div>`:''}
  <div class="plan-totals" aria-live="polite" aria-atomic="true">
   <span>所需座位 <b data-total="registered"></b> 席</span>
   <span data-guests></span>
   <span>已選人數 <b data-total="count"></b> 人</span>
   <span>未選人數 <b data-total="remaining"></b> 人</span>
   <span data-extra hidden>多開 <b data-total="extra"></b> 席</span>
  </div>
  <small class="plan-help">按預計席數統計，含桌長，不計關閉的桌次與鎖定席。實際入座請看「選位名單」。</small>
  <div class="plan-notes" hidden><h3>補充桌遊圖文（選填）</h3><div data-notes></div></div>
  <p data-plan-message role="status"></p>
  <div class="plan-actions">
   <button type="button" data-reset-plan>還原排桌表</button>
   <button type="button" data-save-plan>儲存排桌</button>
  </div>`;
 const q=s=>slot.querySelector(s);
 const grid=q('table'),body=q('tbody'),msg=q('[data-plan-message]'),submit=q('[data-save-plan]'),add=q('[data-new-manual]');
 const state={dirty:false,busy:false,stale:false};
 let library;
 const notes=localPlan?null:gameNotes(q('.plan-notes'),catalog,cards,covers,dirty);
 function say(text,problem=false){
  msg.classList.toggle('form-error',problem);msg.textContent=text;
 }
 function dirty(){
  state.dirty=true;
  if(!state.stale)say('尚未儲存');
  submit.disabled=state.busy||state.stale;
 }
 function count(){
  const values=totals(m,rows,guests??0);
  q('[data-guests]').textContent=guests===null?'攜伴人數確認中':('社員 '+Object.keys(m.roster).length+' 人、核准攜伴 '+guests+' 人');
  for(const b of slot.querySelectorAll('[data-total]'))b.textContent=values[b.dataset.total];
  q('[data-extra]').hidden=!values.extra;
  for(const [row,{tr}] of controls){
   const proposed=row.source==='manual'?duration(row.players.trim().replace(/人$/,'')):{minutes:row.minimum,minutesMax:row.maximum};
   const n=Number(row.capacity);
   tr.querySelector('[data-range-note]').hidden=!(row.selected&&n>0&&n<=40&&proposed?.minutes&&
    (n<proposed.minutes||n>(proposed.minutesMax||proposed.minutes)));
  }
 }
 const listedGames=()=>rows.flatMap(r=>r.source==='survey'||r.selected?r.games:[]);
 function paintRow(row){
  const {tr,picker}=controls.get(row),cell=tr.querySelector('[data-games]');
  cell.setAttribute('data-plan-levels','');
  cell.innerHTML=row.games.map(n=>{
   const key=gameKey(n);
   const label=library?.get(key)?.hidden?'已從桌遊庫移除':
    row.newGames?.has(key)?(localPlan?'本場測試用':'將新增至桌遊庫'):
    library&&row.source==='survey'&&isCustom(n)&&!library.has(key)?'未收錄，可調整':'';
   return `<span>${esc(n)} ${levelTag(n,covers)}${label?'<small class="plan-flag">'+label+'</small>':''}</span>`;
  }).join('')||(picker?'請加入桌遊':'尚未提供');
  if(row.original&&JSON.stringify(row.games)!==JSON.stringify(row.original)){
   const hint=document.createElement('small');hint.className='plan-mapped';
   hint.textContent='原填　'+row.original.join('、');cell.append(hint);
  }
 }
 const editableGames=()=>rows.filter(r=>r.selected).flatMap(r=>
  r.source==='manual'?r.games:r.games.filter(name=>r.newGames.has(gameKey(name))));
 function update(){
  grid.hidden=!rows.length;
  for(const [row,{tr,picker,adjust}] of controls){
   tr.querySelector('[data-choose]').checked=row.selected;
   tr.classList.toggle('is-selected',row.selected);
   for(const field of tr.querySelectorAll('[data-field]'))field.disabled=!row.selected;
   if(adjust)adjust.hidden=!row.selected;
   if(picker)picker.hidden=!row.selected||!!adjust&&adjust.getAttribute('aria-expanded')!=='true';
   paintRow(row);
  }
  count();
  notes?.show(editableGames());syncCovers();
 }
 function append(row){
  const tr=infoRow(row,m);
  const checkbox=tr.querySelector('[data-choose]');
  const refs={tr};controls.set(row,refs);
  checkbox.onchange=()=>{selectRow(rows,row,checkbox.checked);dirty();update();};
  for(const field of tr.querySelectorAll('[data-field]')){
   const input=()=>{row[field.dataset.field]=field.value;field.removeAttribute('aria-invalid');dirty();count();};
   field.oninput=input;field.onchange=input;
  }
  body.append(tr);
  const picker=document.createElement('tr');
  picker.className='plan-manual-tools';
  const bind=()=>{
   const edit=gamePicker(picker.querySelector('[data-picker]'),row,offers,catalog,()=>{dirty();update();});
   refs.search=edit.input;refs.reset=edit.reset;
  };
  refs.picker=picker;
  if(row.source==='survey'){
   const adjust=tr.querySelector('[data-adjust]');
   refs.adjust=adjust;
   picker.id='plan-games-'+controls.size;
   picker.innerHTML='<td colspan="7"><div data-picker></div></td>';
   adjust.setAttribute('aria-controls',picker.id);
   adjust.onclick=()=>{
    const opening=adjust.getAttribute('aria-expanded')!=='true';
    if(opening&&!refs.search)bind();
    if(!opening)refs.reset();
    adjust.setAttribute('aria-expanded',String(opening));
    adjust.textContent=opening?'收合調整':'調整桌遊';
    picker.hidden=!opening;
   };
   body.append(picker);
   return;
  }
  picker.innerHTML=`<td colspan="7"><div data-picker></div>
   <button type="button" data-drop-manual>${row.id?'取消這桌安排':'移除此列'}</button></td>`;
  bind();
  picker.querySelector('[data-drop-manual]').onclick=()=>{
   if(row.id)row.selected=false;
   else{tr.remove();picker.remove();rows.splice(rows.indexOf(row),1);controls.delete(row);}
   dirty();update();add.focus({preventScroll:true});
  };
  body.append(picker);
 }
 for(const row of rows)append(row);
 if(n)catalog.records().then(records=>{
  if(!slot.isConnected||!grid.isConnected)return;
  library=records;
  for(const row of rows)paintRow(row);
 }).catch(()=>{if(grid.isConnected&&!state.dirty)say('暫時無法確認自建桌遊，仍可檢視原報名。',true);});
 add.disabled=!Object.keys(m.roster).length;
 add.onclick=()=>{
  const row=manualRow();
  rows.push(row);append(row);dirty();update();
  const field=controls.get(row).tr.querySelector('select');
  field.scrollIntoView({block:'center'});field.focus({preventScroll:true});
 };
 q('[data-reset-plan]').onclick=()=>{
  if(!state.dirty||confirm('放棄尚未儲存的排桌變更，重新載入這場例會？'))reload();
 };
 function locate(e){
  const ref=controls.get(e.row);
  if(e.field==='game'&&ref?.adjust&&ref.picker.hidden)ref.adjust.click();
  const field=e.field==='game'?ref?.search:ref?.tr.querySelector('[data-field="'+e.field+'"]');
  if(field){
   field.setAttribute('aria-invalid','true');
   const error=document.createElement('span');
   error.className='plan-row-error form-error';error.setAttribute('role','alert');error.textContent=e.message;
   (e.field==='game'?ref.picker.querySelector('td'):ref.tr.querySelector('.plan-games')).append(error);
   field.focus({preventScroll:true});field.scrollIntoView({block:'center'});
  }else msg.scrollIntoView({block:'center'});
 }
 function stale(){
  state.stale=true;submit.disabled=true;
  say('這場例會的設定已由其他人更新。請記下未儲存的內容，按「還原排桌表」載入新版後再調整。',true);
 }
 submit.onclick=async()=>{
  if(state.busy||state.stale||!state.dirty)return;
  const countDone=[];
  let problem;
  try{
   for(const el of slot.querySelectorAll('.plan-row-error'))el.remove();
   for(const field of slot.querySelectorAll('[aria-invalid]'))field.removeAttribute('aria-invalid');
   for(const [row,ref] of controls)if(row.selected&&ref.search?.value.trim())
    throw Object.assign(Error('搜尋欄還有文字，請先選取桌遊、按新增或清除搜尋。'),{row,field:'game'});
   const details=notes?.read()??new Map();
   const changed=new Set([...details].filter(([,info])=>info.changed).map(([key])=>key));
   const ops=prepareChanges(m,rows,offers,changed);
   const removed=ops.filter(op=>op.remove).map(op=>op.remove.name);
   if(removed.length&&!confirm('儲存將取消「'+removed.join('、')+'」並釋放桌長席。'+(localPlan?'僅影響測試室。':'按「儲存例會」後才會通知原桌長。')+'確定繼續？'))return;
   state.busy=true;slot.inert=true;slot.setAttribute('aria-busy','true');
   say('正在檢查排桌資料…');
   // A rehearsal receives no database, upload or production save callback.
   // Validate the very same rows and commit the whole local plan atomically.
   if(localPlan){
    const result=await localPlan.commit(ops);
    state.dirty=false;
    done(result,weekly,'排桌已儲存在測試室，未通知桌長。');
    return;
   }
   const steps=await prepareSteps(m,ops,offers,weekly,details,catalog);
   for(const step of steps){
    say('儲存排桌中 '+(countDone.length+1)+'／'+steps.length);
    m=await save(m,step);
    if(step.cards)weekly=step.cards;
    for(const info of step.writes)info.committed();
    const {table,remove,row}=step.op;
    if(table){
     row.id=table.id;
     if(row.source==='survey')for(const r of rows)if(r.source==='survey'&&r.host===row.host)r.id=table.id;
    }else for(const r of rows)if(r.id===remove.id)r.id='';
    countDone.push((table||remove).name);
   }
   state.dirty=false;
   done(m,weekly,steps.length?'已儲存排桌，共 '+m.tables.length+' 桌。請再按「儲存例會」，通知新任、安排變更及不再開桌的桌長。':'已還原，沒有需要儲存的排桌變更。');
  }catch(e){
   problem=e;
   const reason=e.code==='permission-denied'?'請確認幹部權限、桌長的報名資格及帳號是否啟用。':
    e.code?'網路或資料庫暫時無法使用，請確認連線後重試。':e.message;
   say((countDone.length?'已完成 '+countDone.join('、')+'，其餘尚未儲存。':'')+reason,true);
  }finally{
   state.busy=false;slot.inert=false;slot.removeAttribute('aria-busy');
   if(problem&&slot.isConnected)locate(problem);
  }
 };
 submit.disabled=true;
 if(add.disabled)say('本次沒有報名社員，無法指定桌長。');
 update();
 return {state,listedGames,setGuests(n){guests=n;count();},paint(key){
   notes?.paint(key);
   for(const row of rows)if(row.games.some(n=>gameKey(n)===key))paintRow(row);
  },stale,
  notice(text,problem=false){say(text,problem);msg.scrollIntoView({block:'nearest'});}};
}
