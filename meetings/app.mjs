import {states,seats,firstOpenSeat,position,occupant,availability,transfer,saveTable,removeTable} from './model.mjs?v=games1';
import {localStore,firestoreStore,deleteArchivedMeeting} from './store.mjs?v=20261218r';
import {CLOUD_PILOT,seatTesters,MEETINGS_PUBLIC_ENABLED} from './config.mjs';
import {createCoverStore} from './cover-store.mjs?v=rank2';
import {titles,gameText,description,thumbnail,checkMeetingSize,clearArchivedImages} from './table-info.mjs?v=games1';
import {renderGames,paintGames,esc} from './game-view.mjs?v=rank2';
const root=document.querySelector('#meeting-app'),page=root.dataset.page;
let covers,coverPanel,coverPanelReady;
function syncCovers(){
 if(!covers||!authorized())return;
 const m=meeting();
 const names=[];
 if(page==='seat'&&m){
  for(const region of root.querySelectorAll('[data-rack]:not([data-guide])')){
   names.push(...titles(m.tables[Number(region.dataset.rack)]));
  }
 }else if(page==='admin'){
  if(coverPanel?.name)names.push(coverPanel.name);
  for(const choice of root.querySelectorAll('.game-option select'))names.push(choice.value);
 }
 covers.watch(names);
}
function coverChanged(key,changed=true){
 if(!authorized())return;
 const m=meeting();
 if(page==='seat'&&m&&covers&&changed){
  paintGames(root,m,materialFor(m).cards,covers,key);
 }else if(page==='admin'){
  coverPanel?.draw(key);
  for(const row of root.querySelectorAll('.game-option'))row.paintCover?.(key);
 }
}
function attachCoverPanel(m){
 const slot=root.querySelector('[data-cover-panel]');
 if(!slot||!coverPanel)return;
 slot.replaceWith(coverPanel.el);
 const list=m?.registrationId&&m.status!=='已結束'?materialFor(m).offers:m?.tables.flatMap(titles);
 coverPanel.refreshChoices(list||[]);
}
let material,openingTimer,loading=false,rebuiltAt=0;
const inFlight=new Map();
function materialFor(m){
 if(!material||material.id!==m.id||material.rev!==m.guideRev){
  material={id:m.id,rev:m.guideRev,offers:null,cards:[],ok:!m.guideRev};
 }
 return material;
}
function requestFile(m,key){
 const path=[generation,m.id,key,key==='weekly'?m.guideRev:0].join('/');
 if(!inFlight.has(path))inFlight.set(path,store.material(m.id,key).finally(()=>inFlight.delete(path)));
 return inFlight.get(path);
}
async function bindMaterial(m){
 if(!m?.registrationId || !store.material || page==='history'||m.status==='已結束')return;
 const staff=page==='admin',data=materialFor(m),rev=rebuiltAt;
 if(!staff&&(!m.pilotSeats||!Object.hasOwn(m.roster,admin)||!m.guideRev||data.ok))return;
 const valid=()=>authorized()&&current===m.id&&data===material&&rev===rebuiltAt;
 try{
  const [pool,weekly,editor]=await Promise.all([
   staff&&!data.offers?requestFile(m,'offers'):null,
   !data.ok?requestFile(m,'weekly'):null,
   staff?import('./game-editor.mjs?v=rank2'):null,coverPanelReady
  ]);
  if(!valid())return;
  if(pool?.titles)data.offers=pool.titles;
  if(!data.ok&&weekly?.rev===m.guideRev){data.cards=weekly.cards;data.ok=true;}
  if(!data.ok)throw Error('本場圖文正在更新。');
  if(!staff){paintGames(root,m,data.cards,covers);const hint=root.querySelector('[data-load-warning]');if(hint)hint.textContent='';return;}
  if(!data.offers)throw Error('報名清單正在整理中，請稍後重新載入。');
  editor.mountGameEditors(root,m,data.offers,data.cards,covers,coverPanel,syncCovers);
 }catch(e){
   if(!valid())return;
   const hint=root.querySelector('[data-offers]')||root.querySelector('[data-load-warning]');
   if(hint)hint.innerHTML=(staff?'<summary>暫時無法取得本場桌遊</summary>':'')+
     (staff?'報名截止後系統會整理桌遊清單，請稍後重試。':'補充圖文尚未載入，仍可選位。')+btn('retry-cards','重新載入圖文');
   if(staff&&hint)hint.open=true;
 }
}
function scheduleBoundary(m){
 clearTimeout(openingTimer);
 if(page!=='seat'||m?.status!=='開放選位')return;
 const now=Date.now(),at=now<m.opens?m.opens:m.closes;
 if(at>now)openingTimer=setTimeout(()=>{if(authorized()&&meeting()?.id===m.id)render();},Math.min(2147000000,at-now+20));
}
document.addEventListener('visibilitychange',()=>{
 if(!document.hidden&&page==='seat'&&authorized()&&meeting())render();
});
root.addEventListener('error',event=>{
 if(event.target.matches?.('.game-art img'))event.target.remove();
},true);
const stamp=v=>new Date(v).toLocaleString('zh-TW',{timeZone:'Asia/Taipei',hour12:false});
const datetime=v=>new Date(v+8*3600000).toISOString().slice(0,16);
const parsed=v=>Date.parse(v+'+08:00');
const options=(pairs,selected)=>pairs.map(([v,label])=>`<option value="${esc(v)}" ${v===selected?'selected':''}>${esc(label)}</option>`).join('');
const field=(label,name,value,type='text')=>`<label>${label}<input required type="${type}" name="${name}" value="${esc(value)}"></label>`;
const btn=(key,label)=>`<button type="button" data-action="${key}">${label}</button>`;
let seatOnly=false,officer=false;
let requested=page==='seat'?null:new URLSearchParams(location.search).get('id');
let store,admin,actor,current,items=[],generation=0,msg='',readVersion=0;
const meeting=()=>items.find(m=>m.id===current);
const authorized=()=>admin && firebase.auth().currentUser?.uid===admin;
const memberOptions=m=>Object.entries(m.roster);
function blank(name){
 const now=Date.now();return {id:crypto.randomUUID(),name,when:now+86400000,opens:now-60000,closes:now+86400000,location:'待定',status:'草稿',cancel:true,swap:true,tables:[],roster:{[admin]:officer?'幹部':'管理員'},places:{},rev:0};
}
function status(m){
 if(m.status==='開放選位' && Date.now()<m.opens)return '尚未開放';
 if(m.status==='開放選位' && Date.now()>=m.closes)return '已截止';
 return m.status;
}
function chair(m,t,n){
 const state=availability(m,t,n,actor);
 const uid=occupant(m,t.id,n);
 const name=m.roster[uid]||'';
 const style=uid?(uid===actor?'mine':'occupied'):'';
 const icon=`<svg class="seat-icon" aria-hidden="true" viewBox="0 0 1254 1254">
  <path fill="var(--seat-fill)" d="M496 66 H755 Q848 66 869 174 L887 422 Q890 549 769 551 H484 Q360 550 364 422 L382 180 Q390 66 496 66 Z M422 620 Q337 618 334 693 Q334 760 427 760 H823 Q922 760 918 697 Q918 624 834 625 Z"/>
  <image href="/meetings/chair-small.webp" width="1254" height="1254" filter="url(#chair-ink)"/>
  <text x="627" y="321" text-anchor="middle" dominant-baseline="central">${n}</text>
 </svg>`;
 return `<button class="chair ${style}" data-seat="${n}" data-table="${esc(t.id)}" ${state||status(m)!=='開放選位'?'disabled':''} aria-label="${esc(t.name)} 第 ${n} 席 ${state||'空位'} ${esc(name)}">${icon}<span class="seat-caption">${state||'空位'}${name?'<strong>'+esc(name)+'</strong>':''}</span></button>`;
}
const picture=t=>t.image?.startsWith('data:image/jpeg;base64,')?`<img class="table-image" loading="lazy" alt="${esc(t.name)}桌遊圖片" src="${esc(t.image)}">`:'';
function board(m){
 if(m.registrationId){
  if(!Object.hasOwn(m.roster,admin))return '<p>你沒有報名本場例會，無法選位。幹部可至例會管理調整已報名社員的座位。</p>';
  if(!m.pilotSeats)return '<p>本場尚未開放社員選位，或例會已結束。</p>';
 }
 const p=position(m,actor),myTable=m.tables.find(t=>t.id===p?.table);
 return `<svg aria-hidden="true" width="0" height="0" style="position:absolute"><defs>
 <filter id="chair-ink" color-interpolation-filters="sRGB">
 <feColorMatrix type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  -.2126 -.7152 -.0722 0 1"/>
 <feComposite in2="SourceGraphic" operator="in"/>
 </filter></defs></svg><details class="panel" id="table-guide"><summary>查看各桌桌遊簡介</summary>${m.tables.map((t,i)=>`<section><h3>${esc(t.name)}</h3>${(!t.image||t.games.every(g=>typeof g==="string"))?`<div data-rack="${i}" data-guide>${renderGames(t,materialFor(m).cards,true,covers)}</div>`:`<strong>${esc(gameText(t))}</strong>${picture(t)}<p class="intro">${esc(description(t)||'尚未填寫簡介')}</p>`}</section>`).join('')||'尚未新增桌次'}</details><p data-load-warning role="status"></p>
 ${(seatOnly||m.registrationId)?'<p>選位身分：'+esc(m.roster[actor])+'</p>':'<label>測試選位身分<select id="actor">'+options(Object.hasOwn(m.roster,actor)?memberOptions(m):[['','請選擇測試身分'],...memberOptions(m)],actor)+'</select></label>'}
 <p class="my-seat"><span>我的座位：${myTable?esc(myTable.name)+' · 第 '+p.seat+' 席':'尚未選位'}</span>${p&&m.cancel?btn('cancel','取消選位'):''}</p>`+m.tables.map((t,i)=>{
 const ids=seats(t),half=Math.ceil(ids.length/2),used=ids.filter(n=>occupant(m,t.id,n)).length;
 const free=ids.filter(n=>!availability(m,t,n,actor)).length;
 const selectable=free>0 && status(m)==='開放選位' && (!p || (m.swap && p.table!==t.id)) && !m.tables.some(v=>v.host===actor);
 return `<article class="seat-table"><div class="chairs upper">${ids.slice(0,half).map(n=>chair(m,t,n)).join('')}</div>
 <div class="tabletop"><strong>${esc(t.name)}</strong>${(!t.image||t.games.every(g=>typeof g==="string"))?`<div data-rack="${i}">${renderGames(t,materialFor(m).cards,false,covers)}</div>`:picture(t)+esc(gameText(t))}<button type="button" class="table-pick" data-auto="${esc(t.id)}" aria-label="選擇${esc(t.name)}的第一個可選空位" ${selectable?'':'disabled'}>點桌框自動選位</button></div>
 <div class="chairs">${ids.slice(half).map(n=>chair(m,t,n)).join('')}</div>
 <p>桌長：${esc(m.roster[t.host]||'待定')}　已選 ${used}／${t.capacity}　${used===t.capacity?'已額滿':'可選 '+free+' 席'}</p>
 </article>`;
 }).join('')+(p&&!m.tables.some(t=>seats(t).some(n=>!availability(m,t,n,actor)))?'<p>目前沒有可換座位</p>':'');
}
function tableForm(m,t){
 return `<details><summary>${esc(t.name||'新增桌次')}</summary><form data-kind="table" data-id="${esc(t.id)}"><fieldset>
 ${field('桌名','name',t.name||'第 '+(m.tables.length+1)+' 桌')}${field('排序','order',t.order,'number')}
 ${field('人數上限','capacity',t.capacity,'number')}${field('椅子數','chairs',t.chairs,'number')}
 <label>桌長（固定第 1 席）<select name="host">${options([['','待定'],...memberOptions(m)],t.host)}</select></label>
 ${m.registrationId?`<div class="wide" data-game-editor>整理本場可開桌遊中…</div>
 <label class="wide">本桌補充說明（選填）<textarea name="description" maxlength="600">${esc(description(t))}</textarea></label>`:`<label class="wide">遊戲名稱與難度<input required name="games" placeholder="例如：卡卡頌 BGG:3.1" value="${esc(gameText(t))}"></label>
 <label class="wide">桌遊簡介（選填）<textarea name="description">${esc(description(t))}</textarea></label>
 <label class="wide">本桌專用圖片（選填，僅限本場，會優先於共用封面）<input type="file" name="picture" accept="image/jpeg,image/png,image/webp"></label>
 ${t.image?picture(t)+'<label class="check"><input type="checkbox" name="removeImage">移除目前圖片</label>':''}`}
 <label>鎖定席號，以逗號分隔<input name="locked" value="${esc(t.locked.join(','))}"></label>
 <label>指定保留，每行填「席號｜名單代號」<textarea name="holds">${esc(Object.entries(t.holds).map(row=>row.join('｜')).join('\n'))}</textarea></label>
 <label class="check"><input type="checkbox" name="closed" ${t.closed?'checked':''}>關閉本桌</label>
 <button ${m.registrationId?'disabled':''}>儲存桌次</button> ${t.id?btn('remove','刪除桌次'):''}</fieldset></form></details>`;
}
function manage(m){
 const needsIndex=m.status==='開放選位' && m.pilotSeats && !m.seatReaders;
 return `${needsIndex?'<p role="status">這場沿用舊版名單，請按一次「儲存例會」，讓符合資格的社員看見選位入口。</p>':''}<form data-kind="settings"><fieldset><legend>例會設定（臺灣時間）</legend>
 ${field('例會名稱','name',m.name)}${field('地點','location',m.location)}${field('例會開始','when',datetime(m.when),'datetime-local')}
 ${field('開放選位','opens',datetime(m.opens),'datetime-local')}${field('截止選位','closes',datetime(m.closes),'datetime-local')}
 <label>狀態<select name="status">${options(states.map(s=>[s,s]),m.status)}</select></label>
 <label class="check wide"><input type="checkbox" name="pilotSeats" ${m.pilotSeats?'checked':''}>${m.registrationId?'開放本場已報名社員選位':'開放三個真實測試帳號參加本屆例會'}</label>
 <div class="checks wide"><label class="check"><input type="checkbox" name="cancel" ${m.cancel?'checked':''}>允許取消</label>
 <label class="check"><input type="checkbox" name="swap" ${m.swap?'checked':''}>允許換位</label></div><button>儲存例會</button></fieldset></form>
 <section class="panel"><h2>${m.registrationId?'報名名單':'測試社員名單'}</h2>${m.registrationId?'<p>僅限本場報名名單，不能另加測試身分。</p><a href="/registrations/admin/?id='+encodeURIComponent(m.registrationId)+'">查看報名結果與開桌意願</a>':`<form data-kind="member">${field('新增虛構社員名稱','name','')}<button>加入測試名單</button></form>`}
 <details><summary>本屆名單與代號</summary>${memberOptions(m).map(([u,n])=>esc(n)+' · '+esc(u)).join('<br>')}</details></section>
 <section class="panel tables-panel"><h2>桌次設定</h2>${m.registrationId?'<details data-offers><summary>載入本場桌遊中…</summary></details>':''}${m.tables.map(t=>tableForm(m,t)).join('')}${tableForm(m,{id:'',order:m.tables.length+1,capacity:4,chairs:4,games:[],locked:[],holds:{}})}</section>
 <section class="panel"><h2>協助社員調位</h2><form data-kind="adjust"><label>社員<select name="uid">${options(memberOptions(m))}</select></label>
 <label>目標座位<select name="target"><option value="">取消選位</option>${m.tables.map(t=>seats(t).map(n=>`<option value="${t.id}/${n}">${esc(t.name)} · ${n}</option>`).join('')).join('')}</select></label><button>套用調整</button></form></section>`;
}
function results(m){
 return '<section class="panel" data-seat-results><h2>選位名單</h2>'+m.tables.map(t=>`<p><strong>${esc(t.name)}</strong>　${seats(t).filter(n=>occupant(m,t.id,n)).map(n=>n+' 席 '+esc(m.roster[occupant(m,t.id,n)])).join('、')||'尚無社員入座'}</p>`).join('')+
 '<p>尚未選位：'+memberOptions(m).filter(([u])=>!position(m,u)).map(([,n])=>esc(n)).join('、')+'</p>'+btn('csv','匯出 CSV')+'</section>';
}
function render(){
 ++rebuiltAt;
 const guideOpen=root.querySelector('#table-guide')?.open;
 const list=page==='seat'?items.filter(m=>m.status==='開放選位'&&m.closes>Date.now()&&m.pilotSeats&&m.tables?.length).slice(0,1):items.filter(m=>page!=='history'||m.status==='已結束');
 if(!list.some(m=>m.id===current))current=list[0]?.id;
 if(requested && list.some(m=>m.id===requested)){current=requested;requested=null;}
 if(requested)current=null;
 const m=meeting();if(m?.registrationId)actor=admin;else if(m&&!Object.hasOwn(m.roster,actor))actor=seatOnly?admin:'';
 root.innerHTML=`
 <p>${seatOnly?'真實帳號選位測試':CLOUD_PILOT?'管理員測試 · 例會資料同步至測試集合。':'管理員測試 · 資料儲存在這台裝置的瀏覽器。可在同一瀏覽器開兩個分頁，各選不同測試身分搶位。'}</p>
 <div class="toolbar">${page==='seat'?`<button type="button" class="seat-refresh" data-action="refresh" ${loading?'disabled':''}>↻　${loading?'更新中…':'重整座位'}</button>`:''}${page==='admin'?btn('new','建立例會')+' '+(m?btn('copy','複製本屆為草稿'):''):''}
 ${page==='seat'?(m?'':'<p role="status">目前沒有例會可以選位</p>'):list.length?`<label>選擇例會<select id="pick">${options(list.map(v=>[v.id,v.name]),current)}</select></label>`:'<p>目前沒有可顯示的例會。請確認已完成<a href="/registrations/">例會報名</a>，並等候幹部開放選位。</p>'}</div>
 ${page==='admin'&&CLOUD_PILOT?'<div data-cover-panel></div>':''}
 ${m?`<h2>${esc(m.name)}</h2><p>${esc(status(m))} · ${stamp(m.when)} · ${esc(m.location)} · 共 ${m.tables.length} 桌<br>開放選位　${stamp(m.opens)}<br>選位截止　${stamp(m.closes)}</p>`+
 (page==='seat'?board(m):(page==='admin'&&m.status!=='已結束'?manage(m):'')+results(m)):requested?'<p>尚未取得指定例會，請確認已完成報名且本場已開放選位。</p>':''}
 ${page==='admin'&&m?.status==='已結束'&&m.tables.some(t=>t.image)?'<section class="panel"><h2>桌圖清理</h2>'+btn('clear-images','刪除本屆所有桌圖')+'</section>':''}
 ${page==='history'&&!officer&&m?.status==='已結束'?'<section class="panel"><h2>例會管理</h2>'+btn('delete-meeting','刪除例會')+'</section>':''}
 <p id="meeting-msg" role="status">${esc(msg)}</p>`;
 if(guideOpen && root.querySelector('#table-guide'))root.querySelector('#table-guide').open=true;
 attachCoverPanel(m);
 scheduleBoundary(m);
 // Reuse the current snapshots while the dropdowns for a saved table remount.
 if(page==='admin'&&covers&&m?.registrationId&&m.status!=='已結束'){
  covers.watch([coverPanel?.name,...m.tables.flatMap(titles)]);
 }else syncCovers();
 bindMaterial(m);
}
// The settings, dropdowns, uploads and in-progress guide edits must survive
// live seat changes. Only a change to the actual setup rebuilds those forms.
function setup(m){
 const {places,rev,assignedUid,sourceIndex,targetIndex,...config}=m;
 return JSON.stringify(config);
}
function receive(rows){
 const before=meeting();
 ++readVersion;
 items=rows.sort((a,b)=>b.when-a.when);
 const next=meeting();
 const resultsPanel=root.querySelector('[data-seat-results]');
 if(page==='admin'&&before&&next&&!requested&&resultsPanel&&setup(before)===setup(next)){
  if(before.rev!==next.rev)resultsPanel.outerHTML=results(next);
  root.querySelector('#pick').innerHTML=options(items.map(v=>[v.id,v.name]),current);
  return;
 }
 render();
}
async function refresh(draw=true){
 const seq=++readVersion,rows=await store.all();
 if(authorized()&&seq===readVersion){items=rows.sort((a,b)=>b.when-a.when);if(draw)render();}
}
async function update(id,change,text,player,cards){
 const version=generation;
 const saved=await store.update(id,old=>{if(version!==generation||!authorized())throw Error('請重新登入');const next=change(old);next.rev=(old?.rev||0)+1;return next;},player,cards);
 if(version!==generation||!authorized()||(page==='seat'&&current!==id))return;
 requested=null;current=id;msg=text;
 if(!saved)return refresh();
 ++readVersion;
 if(!meeting()||meeting().rev<saved.rev){
  items=[...items.filter(m=>m.id!==id),saved].sort((a,b)=>b.when-a.when);
 }
 render();
}
root.onchange=e=>{
 if(e.target.id==='pick'){requested=null;current=e.target.value;msg='';render();}
 if(!seatOnly&&!meeting()?.registrationId&&e.target.id==='actor'){actor=e.target.value;msg='';render();}
};
function csv(m){
 const rows=[['例會','桌次','座號','社員'],...m.tables.flatMap(t=>seats(t).map(n=>[m.name,t.name,n,m.roster[occupant(m,t.id,n)]||'']))];
 const quoted=v=>'"'+String(v).replace(/^([\s]*[=+@-])/,"'$1").replaceAll('"','""')+'"';
 const url=URL.createObjectURL(new Blob(['\uFEFF'+rows.map(r=>r.map(quoted).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'}));
 const a=document.createElement('a');a.href=url;a.download='例會座位名單.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function fail(e,form){
 if(!authorized())return;
 msg=e.message;
 if(e.code==='permission-denied')msg='操作未完成。請確認本場報名、帳號是否啟用、選位時間與權限，再重新整理。';
 if(form?.isConnected){
  let line=form.querySelector('.form-error');
  if(!line){line=document.createElement('p');line.className='form-error';line.setAttribute('role','alert');form.append(line);}
  line.textContent=msg;
 }else{
  const line=root.querySelector('#meeting-msg');if(line){line.classList.add('form-error');line.textContent=msg;}
 }
}
root.addEventListener('invalid',e=>{
 const input=e.target;
 if(input.form?.querySelector('input:invalid,textarea:invalid,select:invalid')!==input)return;
 const label=input.labels?.[0]?.firstChild?.textContent||'欄位';
 fail(Error(`請檢查「${label}」：${input.validity.valueMissing?'此欄必填，請填寫後再儲存。':input.validationMessage}`),input.form);
},true);
root.onclick=async e=>{
 const b=e.target.closest('button');if(!b||!authorized())return;
 const m=meeting(),action=b.dataset.action;
 try{
  if(action==='refresh'&&page==='seat'){
   if(loading)return;
   loading=true;
   const version=generation;
   msg='正在向伺服器更新座位…';
   render(); // Recheck the opening time immediately, without waiting on the network.
   try{
    await refresh(false);
    if(version===generation)msg='座位已更新 · '+stamp(Date.now());
   }catch(err){
    if(version===generation)msg='目前無法更新座位，請確認網路連線後重試。';
   }finally{if(version===generation){loading=false;render();}}
   return;
  }
  if(action==='retry-cards'){bindMaterial(m);return;}
  if(seatOnly&&!b.dataset.seat&&!b.dataset.auto&&action!=='cancel')return;
  if(action==='csv'){csv(m);return;}
  if(action==='delete-meeting'&&page==='history'&&m?.status==='已結束'){
   if(!confirm(`確定從資料庫永久刪除「${m.name}」（${stamp(m.when)}）？本屆桌次、圖片、測試名單與選位紀錄都會一併刪除，無法復原。`))return;
   await deleteArchivedMeeting(store,m);
   if(authorized()){msg='已刪除例會「'+m.name+'」';await refresh();}
   return;
  }
  if(action==='clear-images'){
   const count=m.tables.filter(t=>t.image).length;
   if(!confirm(`確定永久刪除「${m.name}」的 ${count} 張桌圖？清理後無法復原，桌遊簡介與選位名單會保留。`))return;
   await update(m.id,old=>{
    if(old.rev!==m.rev)throw Error('例會資料已變更，請重新確認後再清理。');
    clearArchivedImages(old);
    return old;
   },'已刪除本屆桌圖');
   return;
  }
  if(action==='new'||action==='copy'){
   const name=prompt('例會名稱',action==='copy'?m.name+'（新草稿）':'');if(!name?.trim())return;
   const next=blank(name.trim());
   if(action==='copy')next.tables=m.tables.map(t=>({...structuredClone(t),id:crypto.randomUUID(),host:'',holds:{},closed:false,games:t.games.map(g=>typeof g==='string'?{name:g}:g)}));
   await update(next.id,()=>next,'草稿已建立');return;
  }
  if(b.dataset.seat||b.dataset.auto||action==='cancel'){
   const uid=m.registrationId?admin:actor,automatic=b.dataset.auto,selected=b.dataset.seat?{table:b.dataset.table,seat:b.dataset.seat}:null;
   await update(m.id,old=>{
    const target=automatic?firstOpenSeat(old,uid,automatic):selected;
    if(seatOnly||old.registrationId){
     old.sourceIndex=old.tables.findIndex(t=>t.id===old.places[uid]?.table);
     old.targetIndex=old.tables.findIndex(t=>t.id===target?.table);
    }
    transfer(old,uid,target);return old;
   },(automatic||selected)?'選位成功':'已取消選位',uid);
  }
  if(action==='remove'&&confirm('確定刪除此桌？')){
   const id=b.closest('form').dataset.id;
   await update(m.id,old=>{removeTable(old,id);return old;},'已刪除桌次');
  }
 }catch(err){fail(err,b.closest('form'));}
};
root.onsubmit=async e=>{
 e.preventDefault();if(!authorized()||seatOnly)return;
 const f=e.target,d=Object.fromEntries(new FormData(f)),m=meeting();
 try{
 const file=f.elements.namedItem('picture')?.files[0];
 const newImage=file?await thumbnail(file):null;
 let edit;
 if(m.registrationId&&f.dataset.kind==='table'){
  const data=materialFor(m);
  if(!data.ok||!data.offers)throw Error('請先載入本場桌遊。');
  const {readGameEditor}=await import('./game-editor.mjs?v=rank2');
  edit=readGameEditor(f,data.offers,data.cards,m);
 }
 if(!authorized()||!f.isConnected||m.id!==current)return;
 for(const input of f.querySelectorAll('input[required],textarea[required]')){
  if(!input.value.trim())throw Error('請填寫「'+input.labels[0].firstChild.textContent+'」，內容不能只有空白。');
 }
 await update(m.id,old=>{
  if(old.rev!==m.rev)throw Error('例會資料已變更，請重新確認');
  if(old.status==='已結束')throw Error('例會已結束');
  if(f.dataset.kind==='settings'){
   if(old.registrationId&&d.status==='開放選位'&&d.pilotSeats){
    const pool=materialFor(m).offers;
    if(!pool)throw Error('本場可開桌遊清單尚未載入。');
    if(!old.tables.length)throw Error('請先從本場桌遊清單新增桌次，再開放選位。');
    if(old.tables.some(t=>!t.games.length||!t.games.every(g=>typeof g==='string'&&pool.includes(g))))
     throw Error('本場還有舊版桌次，請先逐桌改選報名清單內的桌遊並儲存，再開放選位。');
   }
   const opens=parsed(d.opens),closes=parsed(d.closes),when=parsed(d.when);
   if(!(opens<closes)||!Number.isFinite(when))throw Error('請填寫有效的例會時間，並將截止選位設在開放選位之後。');
   if(d.pilotSeats&&!old.registrationId)Object.assign(old.roster,seatTesters);
   Object.assign(old,{pilotSeats:!!d.pilotSeats,name:d.name,location:d.location,opens,closes,when,status:d.status,cancel:!!d.cancel,swap:!!d.swap});
   const readers=old.registrationId?Object.keys(old.roster):Object.keys(seatTesters);
   old.seatReaders=old.pilotSeats&&old.status==='開放選位'?readers:[];
  }else if(f.dataset.kind==='member'){
   if(old.registrationId)throw Error('本場以實際報名名單為準。');
   old.roster[crypto.randomUUID()]=d.name.trim();}
  else if(f.dataset.kind==='adjust'){
   if(old.registrationId)old.assignedUid=d.uid;
   const [table,seat]=d.target.split('/');transfer(old,d.uid,table?{table,seat}:null,{admin:true});
  }else{
   const lines=v=>v.trim()?v.trim().split(/\r?\n/).map(l=>l.split(/[｜|]/).map(v=>v.trim())):[];
   const previous=old.tables.find(t=>t.id===f.dataset.id);
   const games=edit?.games??(previous && gameText(previous)===d.games.trim()?previous.games:[{name:d.games.trim()}]);
   const holds=lines(d.holds);
   if(holds.some(row=>row.length!==2||!row[1]||!old.roster[row[1]])||new Set(holds.map(row=>row[0])).size!==holds.length)
    throw Error('指定保留請每行填「席號｜名單代號」，代號請從本屆名單複製，每席只能填一次。');
   if(old.registrationId)old.assignedUid=d.host;
   saveTable(old,{id:f.dataset.id||crypto.randomUUID(),name:d.name,order:Number(d.order),capacity:Number(d.capacity),chairs:Number(d.chairs),closed:!!d.closed,host:d.host,games,description:d.description.trim(),...(edit?{}:{image:newImage??(d.removeImage?'':previous?.image||'')}),locked:d.locked.split(/[,，]/).map(v=>v.trim()).filter(Boolean),holds:Object.fromEntries(holds)},edit?materialFor(m).offers:undefined);
  }
  checkMeetingSize(old);
  return old;
 },'已儲存',null,edit?.cards);
 }catch(err){fail(err,f);}
};
firebase.auth().onAuthStateChanged(async user=>{
 const epoch=++generation;
 covers?.close();covers=null;coverPanel=null;coverPanelReady=null;
 clearTimeout(openingTimer);material=null;current=null;loading=false;msg='';admin=null;seatOnly=false;officer=false;items=[];store?.close();store=null;root.textContent='目前僅開放管理員測試。';
 if(!user||user.isAnonymous)return;
 try{
  const token=await user.getIdTokenResult();
  if(epoch!==generation||firebase.auth().currentUser?.uid!==user.uid)return;
  if(!window.BGCMemberLabPolicy?.isAllowed(user,token)){
   if(!CLOUD_PILOT)return;
   const role=await firebase.firestore().collection('clubRoles').doc(user.uid).get({source:'server'}).catch(()=>null);
   if(epoch!==generation||firebase.auth().currentUser?.uid!==user.uid)return;
   officer=role?.data()?.active===true;
   if(!officer){
    if((!MEETINGS_PUBLIC_ENABLED&&!Object.hasOwn(seatTesters,user.uid))||page!=='seat')return;
    seatOnly=true;
   }
  }
  admin=user.uid;actor=admin;store=CLOUD_PILOT?firestoreStore(firebase.firestore(),seatOnly,admin,page==='seat'):localStore(admin);
  if(CLOUD_PILOT){
   if(page!=='history')covers=createCoverStore(firebase.firestore(),()=>epoch===generation&&authorized(),coverChanged);
   if(page==='admin'&&!seatOnly){
    coverPanelReady=import('./cover-panel.mjs?v=rank2').then(({createCoverPanel})=>{
     if(epoch!==generation||!authorized())return;
     coverPanel=createCoverPanel(covers,syncCovers);
     attachCoverPanel(meeting());
    }).catch(()=>{
     const slot=root.querySelector('[data-cover-panel]');
     if(epoch===generation&&slot)slot.textContent='桌遊封面管理暫時無法載入，請重新整理頁面。';
    });
   }
   store.listen(rows=>{
    if(epoch!==generation||!authorized())return;
    receive(rows);
   },()=>{
    if(epoch!==generation)return;
    admin=null;covers?.close();coverPanel=null;
    root.textContent='例會資料讀取失敗，請確認登入狀態並重新整理。';
   });
  }else{store.listen(()=>refresh().catch(fail));await refresh();}
 }catch{if(epoch===generation)root.textContent='無法開啟例會測試，請確認登入狀態及瀏覽器儲存權限。';}
});
