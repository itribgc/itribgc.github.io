import {cancelMeeting} from './cancellation.mjs?v=hosts4';
import {savedCue} from '../assets/js/club-feedback.mjs?v=d1';
import {activeHosts,notifyHosts} from './rewards.mjs?v=hosts3';
import {saveCSV,taipeiTime} from '../assets/js/club-csv.mjs?v=ops1';
import {assertSameSeat,tapToRelease} from './seat-hold.mjs?v=g1';
import {states,seats,firstOpenSeat,position,occupant,availability,transfer,saveTable,removeTable} from './model.mjs?v=glow1';
import {seatFeedback} from './seat-motion.mjs?v=glow1';
import {localStore,firestoreStore,deleteArchivedMeeting,previewReady} from './store.mjs?v=hosts3';
import {guestKey} from '../registrations/guest.mjs?v=g1';
import {guestList} from './guest-seats.mjs?v=d1';
const guests=guestList();
import {CLOUD_PILOT,seatTesters,MEETINGS_PUBLIC_ENABLED} from './config.mjs';
import {createCoverStore} from './cover-store.mjs?v=ops1';
import {titles,gameText,description,thumbnail,checkMeetingSize,clearArchivedImages} from './table-info.mjs?v=games1';
import {renderGames,paintGames,esc,levelTag,tableLevels,openBooks} from './game-view.mjs?v=d1';
const root=document.querySelector('#meeting-app'),page=root.dataset.page;
const feedback=seatFeedback(root);
let covers,planner;
let openGuide;
function clearGuide(){
 openGuide?.close();
 openGuide=null;
}
function syncCovers(){
 if(!covers||!authorized())return;
 const m=meeting();
 const names=[];
 if(page==='seat'&&m){
  for(const region of root.querySelectorAll('[data-rack]:not([data-guide])')){
   names.push(...m.tables[Number(region.dataset.rack)].games.map(g=>typeof g==='string'?g:g.name));
  }
 }else if(page==='admin'){
  if(planner)names.push(...planner.listedGames());
  for(const box of root.querySelectorAll('[data-table-levels]'))names.push(...(box.titles?.()||[]));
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
  planner?.paint(key);
  for(const box of root.querySelectorAll('[data-table-levels]'))box.refresh?.();
  for(const row of root.querySelectorAll('.game-option'))row.paintCover?.(key);
 }
}
let material,openingTimer,loading=false,rebuiltAt=0;
const inFlight=new Map();
function materialFor(m){
 if(!material||material.id!==m.id||material.rev!==m.guideRev){
  const same=material?.id===m.id;
  material={id:m.id,rev:m.guideRev,offers:same?material.offers:null,people:same?material.people:null,cards:[],ok:!m.guideRev};
 }
 return material;
}
function requestFile(m,key){
 const path=[generation,m.id,key,key==='weekly'?m.guideRev:0].join('/');
 if(!inFlight.has(path)){
  const result=key==='hosts'?import('./plan-store.mjs?v=hosts3').then(({registrationsForTables})=>
   registrationsForTables(firebase.firestore(),m.registrationId)):store.material(m.id,key);
  inFlight.set(path,result.finally(()=>inFlight.delete(path)));
 }
 return inFlight.get(path);
}
async function bindMaterial(m){
 if(!m?.registrationId || !store.material || page==='history'||!editable(m))return;
 const staff=page==='admin',data=materialFor(m),rev=rebuiltAt;
 if(!staff&&(!m.pilotSeats||!Object.hasOwn(m.roster,admin)||!m.guideRev||data.ok))return;
 const valid=()=>authorized()&&current===m.id&&data===material&&rev===rebuiltAt;
 try{
  const [pool,weekly,editor,tableUI,people]=await Promise.all([
   staff&&!data.offers?requestFile(m,'offers'):null,
   !data.ok?requestFile(m,'weekly'):null,
   staff?import('./game-editor.mjs?v=d1'):null,
   staff?import('./table-planner.mjs?v=d1'):null,
   staff&&!data.people?requestFile(m,'hosts'):null
  ]);
  if(!valid())return;
  if(pool?.titles)data.offers=pool.titles;
  if(people)data.people=people;
  if(!data.ok&&weekly?.rev===m.guideRev){data.cards=weekly.cards;data.ok=true;}
  if(!data.ok)throw Error('本場圖文正在更新。');
  if(!staff){paintGames(root,m,data.cards,covers);const hint=root.querySelector('[data-load-warning]');if(hint)hint.textContent='';return;}
  if(!data.offers)throw Error('報名清單正在整理中，請稍後重新載入。');
  editor.mountGameEditors(root,m,data.offers,data.cards,covers,syncCovers);
  const slot=root.querySelector('[data-planner]');
  const {applyChange}=await import('./planning.mjs?v=hosts3');
  if(!valid()||!slot?.isConnected)return;
  planner=tableUI.mountPlanner({slot,meeting:m,people:data.people,offers:data.offers,cards:data.cards,
   covers,db:firebase.firestore(),syncCovers,guests:guests.count(),
   async save(expected,{op,cards,stage}){
    if(!valid())throw Error('例會已切換，請重新確認。');
    const saved=await store.update(m.id,old=>{
     if(!valid()||!old||old.rev!==expected.rev&&setup(old)!==setup(expected))
      throw Error('其他幹部已更新例會設定，請先還原排桌表再調整。');
     applyChange(old,op,data.offers);
     old.rev++;
     return old;
    },null,cards,stage);
    if(!valid())throw Error('例會已切換，請重新確認。');
    return saved;
   },
   done(saved,cards,message){
    if(!valid())return;
    const latest=meeting();
    if(latest.rev<=saved.rev)items[items.indexOf(latest)]=saved;
    data.rev=saved.guideRev;data.cards=cards;
    msg=message;render();
    syncHomeGames(saved);
   },
   reload(){if(valid()){material=null;msg='';render();}}
  });
  syncCovers();
 }catch(e){
   if(!valid())return;
   const hint=root.querySelector('[data-planner]')||root.querySelector('[data-load-warning]');
   if(hint)hint.innerHTML=(staff?'尚未取得本場報名劇本，請確認報名已截止，再重新載入。':'補充圖文尚未載入，仍可選位。')+btn('retry-cards','重新載入');
 }
}
function scheduleBoundary(m){
 clearTimeout(openingTimer);
 if(page!=='seat'||m?.status!=='開放選位')return;
 const now=Date.now(),at=now<m.opens?m.opens:m.untilEnded?null:m.closes;
 if(at>now)openingTimer=setTimeout(()=>{if(authorized()&&meeting()?.id===m.id)render();},Math.min(2147000000,at-now+20));
}
document.addEventListener('visibilitychange',()=>{
 if(!document.hidden&&page==='seat'&&authorized()&&meeting())render();
});
root.addEventListener('error',event=>{
 if(event.target.matches?.('.game-art img'))event.target.remove();
},true);
const stamp=v=>!Number.isFinite(v)?'待設定':new Date(v).toLocaleString('zh-TW',{timeZone:'Asia/Taipei',hour12:false});
const datetime=v=>!Number.isFinite(v)?'':new Date(v+8*3600000).toISOString().slice(0,16);
const parsed=v=>v?Date.parse(v+'+08:00'):NaN;
const editable=m=>m&&!['已結束','已取消'].includes(m.status);
const newest=(a,b)=>Number(a.status==='已取消')-Number(b.status==='已取消')||(b.when??b.opens)-(a.when??a.opens);
const choice=v=>[v.id,(v.status==='已取消'?'已取消 · ':'')+v.name];
const options=(pairs,selected)=>pairs.map(([v,label])=>`<option value="${esc(v)}" ${v===selected?'selected':''}>${esc(label)}</option>`).join('');
const field=(label,name,value,type='text')=>`<label>${label}<input required type="${type}" name="${name}" value="${esc(value)}"></label>`;
const btn=(key,label)=>`<button type="button" data-action="${key}">${label}</button>`;
let seatOnly=false,officer=false;
let requested=page==='seat'?null:new URLSearchParams(location.search).get('id');
let store,admin,actor,current,items=[],generation=0,msg='',readVersion=0;
const meeting=()=>items.find(m=>m.id===current);
const authorized=()=>admin && firebase.auth().currentUser?.uid===admin;
const memberOptions=m=>Object.entries(m.roster);
const guestPrompt='已切換為朋友，請再點一個空位替朋友選位。';
let promptTimer;
// Only the local, acknowledged move gets feedback. Live board updates can
// rebuild the chairs mid-animation, so keep its original clock and seat.
let settling;
const sitDuration=480;
const staffSeatEffects=()=>!seatOnly&&authorized()&&window.BGCEnrollment?.staff?.(admin);
function settleChair(m){
 if(!settling)return;
 const {player,table,seat,since}=settling;
 const elapsed=performance.now()-since;
 const position=m?.places?.[player];
 if(elapsed>=sitDuration||settling.id!==m?.id||position?.table!==table||position?.seat!==seat||
    !staffSeatEffects()||matchMedia('(prefers-reduced-motion: reduce)').matches){
  settling=null;return;
 }
 const chair=[...root.querySelectorAll('button.chair.mine')].find(b=>b.dataset.table===table&&b.dataset.seat===String(seat));
 const icon=chair?.querySelector('.seat-icon');
 if(!icon?.animate)return;
 icon.style.transformOrigin='50% 88%';
 icon.animate([
  {transform:'none'},
  {transform:'translateY(2px) rotate(-7deg) scaleY(.9)',offset:.2},
  {transform:'rotate(5deg) scaleY(1.03)',offset:.43},
  {transform:'rotate(-3deg)',offset:.65},
  {transform:'rotate(1deg)',offset:.84},
  {transform:'none'}
 ],{duration:sitDuration,delay:-elapsed,easing:'ease-out',id:'chair-settle'});
}
function hideGuestPrompt(){
 if(msg!==guestPrompt)return;
 msg='';
 const line=root.querySelector('#meeting-msg');
 if(line){line.classList.remove('guest-prompt');line.textContent='';}
}
function needsGuestSeat(m){
 return page==='seat'&&m?.registrationId&&m.pilotSeats&&status(m)==='開放選位'&&
  guests.has(admin)&&m.places[admin]&&!m.places[guestKey(admin)];
}
function selectGuest(m){
 if(actor===admin&&needsGuestSeat(m)){
  actor=guestKey(admin);
  msg=guestPrompt;
  clearTimeout(promptTimer);
  promptTimer=setTimeout(hideGuestPrompt,5500);
 }
}
function blank(name){
 const now=Date.now(),when=now+86400000;return {id:crypto.randomUUID(),name,when,opens:when-15*60000,untilEnded:true,location:'待定',status:'草稿',cancel:true,swap:true,tables:[],roster:{[admin]:officer?'幹部':'管理員'},places:{},rev:0};
}
function status(m){
 if(m.status==='開放選位' && !previewReady(m))return '預覽尚未開放';
 if(m.status==='開放選位' && Date.now()<m.opens)return '桌次預覽中';
 if(m.status==='開放選位' && !m.untilEnded&&Date.now()>=m.closes)return '已截止';
 return m.status;
}
function chair(m,t,n){
 const uid=occupant(m,t.id,n);
 const friend=uid&&uid===guestKey(admin)&&guests.has(admin);
 const mine=uid&&(uid===(m.registrationId?admin:actor)||friend);
 const state=mine?(friend?'朋友':'我的'):availability(m,t,n,actor);
 const name=guests.publicLabel(m,uid,admin);
 const release=mine&&uid!==t.host&&m.cancel&&status(m)==='開放選位';
 const style=uid?(mine?'mine':'occupied'):'';
 const icon=`<svg class="seat-icon" aria-hidden="true" viewBox="0 0 1254 1254">
  <path fill="var(--seat-fill)" d="M496 66 H755 Q848 66 869 174 L887 422 Q890 549 769 551 H484 Q360 550 364 422 L382 180 Q390 66 496 66 Z M422 620 Q337 618 334 693 Q334 760 427 760 H823 Q922 760 918 697 Q918 624 834 625 Z"/>
  <image href="/meetings/chair-small.webp" width="1254" height="1254" filter="url(#chair-ink)"/>
  <text x="627" y="321" text-anchor="middle" dominant-baseline="central">${n}</text>
 </svg>`;
 return `<button class="chair ${style}" data-seat="${n}" data-table="${esc(t.id)}" ${friend?'data-friend':''} ${release?'data-release title="點一下取消選位"':state||status(m)!=='開放選位'?'disabled':''} aria-label="${esc(t.name)} 第 ${n} 席 ${state||'空位'} ${esc(name)}${release?'，點一下取消選位':''}">${icon}<span class="seat-caption">${state||'空位'}${name?'<strong>'+esc(name)+'</strong>':''}</span></button>`;
}
const picture=t=>t.image?.startsWith('data:image/jpeg;base64,')?`<img class="table-image" loading="lazy" alt="${esc(t.name)}桌遊圖片" src="${esc(t.image)}">`:'';
function board(m){
 if(m.registrationId){
  if(!Object.hasOwn(m.roster,admin))return '<p>你沒有報名本場例會，無法選位。</p>';
  if(!m.pilotSeats)return '<p>本場尚未開放社員選位，或例會已結束。</p>';
 }
 const preview=status(m)==='桌次預覽中';
 const p=position(m,actor),myTable=m.tables.find(t=>t.id===p?.table);
 const cancellable=p&&myTable?.host!==actor&&m.cancel&&status(m)==='開放選位';
 // The first confirmed seat used to insert a button and a paragraph above
 // the table. Keep that space stable so the selected chair stays under the tap.
 const steady=staffSeatEffects()&&m.cancel&&status(m)==='開放選位'&&myTable?.host!==actor;
 const withGuest=guests.has(admin);
 const cancelText=withGuest?(actor===admin?'取消本人座位':'取消朋友座位'):'取消選位';
 const cancelControl=cancellable?btn('cancel',cancelText):steady?
  '<button type="button" disabled aria-hidden="true" class="seat-placeholder">'+cancelText+'</button>':'';
 const who=withGuest?(actor===admin?'正在替本人選位':'正在替朋友選位'):'我的座位';
 const where=myTable?esc(myTable.name)+' · 第 '+p.seat+' 席':'尚未選位';
 const controls=preview?'':`${(seatOnly||m.registrationId)?(guests.has(admin)?'':'<p>選位身分：'+esc(m.roster[admin])+'</p>'):'<label>測試選位身分<select id="actor">'+options(Object.hasOwn(m.roster,actor)?memberOptions(m):[['','請選擇測試身分'],...memberOptions(m)],actor)+'</select></label>'}
  ${guests.switcher(m,admin,actor)}
  <p class="my-seat${steady?' seat-steady':''}"><span>${who}：${steady?'<span>'+where+'</span>':where}</span>${cancelControl}</p>${(steady||cancellable)&&!withGuest?'<p class="seat-help">點一下自己的藍色座位即可取消選位，例會報名仍會保留。</p>':''}`;
 return `<svg aria-hidden="true" width="0" height="0" style="position:absolute"><defs>
 <filter id="chair-ink" color-interpolation-filters="sRGB">
 <feColorMatrix type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  -.2126 -.7152 -.0722 0 1"/>
 <feComposite in2="SourceGraphic" operator="in"/>
 </filter></defs></svg><details class="panel" id="table-guide"><summary>查看各桌桌遊簡介</summary>${m.tables.map((t,i)=>`<section><h3>${esc(t.name)}</h3>${(!t.image||t.games.every(g=>typeof g==="string"))?`<div data-rack="${i}" data-guide>${renderGames(t,materialFor(m).cards,true,covers)}</div>`:`<div data-rack="${i}" data-guide data-legacy-level>${tableLevels(t,covers,true)}</div>${picture(t)}<p class="intro">${esc(description(t)||'尚未填寫簡介')}</p>`}</section>`).join('')||'尚未新增桌次'}</details><p data-load-warning role="status"></p>
 ${controls}`+m.tables.map((t,i)=>{
 const ids=seats(t),half=Math.ceil(ids.length/2),used=ids.filter(n=>occupant(m,t.id,n)).length;
 const free=ids.filter(n=>!availability(m,t,n,actor)).length;
 const selectable=free>0 && status(m)==='開放選位' && (!p || (m.swap && p.table!==t.id)) && !m.tables.some(v=>v.host===actor);
 return `<article class="seat-table"${used===t.capacity?' data-full':''}><div class="chairs upper">${ids.slice(0,half).map(n=>chair(m,t,n)).join('')}</div>
 <div class="tabletop"><strong>${esc(t.name)}</strong>${(!t.image||t.games.every(g=>typeof g==="string"))?`<div data-rack="${i}">${renderGames(t,materialFor(m).cards,false,covers)}</div>`:picture(t)+`<div data-rack="${i}" data-legacy-level>${tableLevels(t,covers)}</div>`}<button type="button" class="table-pick" data-auto="${esc(t.id)}" aria-label="${preview?'預覽中，尚未開放選位':'選擇'+esc(t.name)+'的第一個可選空位'}" ${selectable?'':'disabled'}>${preview?'預覽中，尚未開放選位':'點桌框自動選位'}</button></div>
 <div class="chairs">${ids.slice(half).map(n=>chair(m,t,n)).join('')}</div>
 <p>桌長：${esc(m.roster[t.host]||'待定')}　已選 ${used}／${t.capacity}　${used===t.capacity?'已額滿':(preview?'剩餘 ':'可選 ')+free+' 席'}</p>
 </article>`;
 }).join('')+(!preview&&p&&!m.tables.some(t=>seats(t).some(n=>!availability(m,t,n,actor)))?'<p>目前沒有可換座位</p>':'');
}
const manualTitles=value=>value.split(/[;；＋\n]/u).map(n=>n.trim()).filter(Boolean);
function tableForm(m,t){
 const planned=m.registrationId&&['survey','manual'].includes(t.source);
 return `<details><summary>${esc(t.name||'新增桌次')}</summary><form data-kind="table" data-id="${esc(t.id)}" ${planned?'data-planned':''}><fieldset>
 ${planned?`<p class="wide">桌長 ${esc(m.roster[t.host])} · ${t.capacity} 人 · ${esc(gameText(t))}<br>更換安排請在排桌表操作，取消勾選並儲存即可撤下整桌。</p>`:`
 ${field('桌名','name',t.name||'第 '+(m.tables.length+1)+' 桌')}${field('排序','order',t.order,'number')}
 ${field('人數上限','capacity',t.capacity,'number')}${field('椅子數','chairs',t.chairs,'number')}
 <label>桌長（固定第 1 席）<select name="host">${options([['','待定'],...memberOptions(m)],t.host)}</select></label>`}
 ${m.registrationId?`${planned?'':'<div class="wide" data-game-editor>整理本場可開桌遊中…</div>'}
 <label class="wide">本桌補充說明（選填）<textarea name="description" maxlength="600">${esc(description(t))}</textarea></label>`:`<label class="wide">遊戲名稱<input required name="games" placeholder="多款桌遊請用分號分隔" value="${esc(gameText(t))}"></label><div class="wide manual-levels" data-table-levels></div>
 <label class="wide">桌遊簡介（選填）<textarea name="description">${esc(description(t))}</textarea></label>
 <label class="wide">本桌專用圖片（選填，僅限本場，會優先於共用封面）<input type="file" name="picture" accept="image/jpeg,image/png,image/webp"></label>
 ${t.image?picture(t)+'<label class="check"><input type="checkbox" name="removeImage">移除目前圖片</label>':''}`}
 <label>鎖定席號，以逗號分隔<input name="locked" value="${esc(t.locked.join(','))}"></label>
 <label>指定保留，每行填「席號｜名單代號」<textarea name="holds">${esc(Object.entries(t.holds).map(row=>row.join('｜')).join('\n'))}</textarea></label>
 <label class="check"><input type="checkbox" name="closed" ${t.closed?'checked':''}>關閉本桌</label>
 <button ${m.registrationId&&!planned?'disabled':''}>儲存桌次</button> ${t.id&&!planned?btn('remove','刪除桌次'):''}</fieldset></form></details>`;
}
// Keep the two independent forms intact when a planner save remounts
// the board. Never carry a draft to a different meeting or account.
const schedule=()=>root.querySelector('form[data-kind=settings]');
const readSettings=form=>JSON.stringify(Object.fromEntries(new FormData(form)));
function pendingSettings(){
 const form=schedule();
 if(!form||form.dataset.saving||!form.dataset.initial)return;
 const values=readSettings(form);
 if(form.dataset.initial===values)return;
 return {id:form.dataset.id,initial:form.dataset.initial,values:JSON.parse(values)};
}
function bindSchedule(m,draft){
 const form=schedule();
 if(!form)return;
 form.dataset.id=m.id;form.dataset.initial=readSettings(form);
 const hint=form.querySelector('[data-pending-settings]');
 if(draft?.id===m.id){
  const changed=draft.initial!==form.dataset.initial;
  const prior=JSON.parse(draft.initial);
  for(const control of form.elements){
   const key=control.name;
   if(!key||prior[key]===draft.values[key])continue;
   if(control.type==='checkbox')control.checked=!!draft.values[key];
   else control.value=draft.values[key]??'';
  }
  if(changed)form.dataset.review='1';
 }
 const {when,opens,previewAt,status:mode}=form.elements;
 const summary=form.querySelector('[data-preview-summary]');
 const describe=()=>{
  const at=v=>v.replace('T',' ');
  summary.textContent=mode.value==='草稿'?'草稿只供後端編輯，時間到了也不會自動發布。':
   mode.value==='已結束'?'儲存後將停止預覽與選位。':
   previewAt.value&&opens.value&&previewAt.value>opens.value?'開放預覽時間不可晚於開放選位。':
   (previewAt.value?'開放預覽　'+at(previewAt.value):'儲存後即可預覽桌次')+
   (opens.value?'　／　開放選位　'+at(opens.value):'　／　請設定開放選位時間');
 };
 const hintState=()=>{
  hint.hidden=readSettings(form)===form.dataset.initial;
  if(!hint.hidden&&msg==='已儲存'){
   msg='';const line=root.querySelector('#meeting-msg');if(line)line.textContent='';
  }
  hint.textContent=form.dataset.review?'伺服器設定已有變動，請核對修改後再儲存。':'例會設定尚未儲存，請按「儲存例會」。';
  describe();
 };
 form.addEventListener('input',hintState);form.addEventListener('change',hintState);hintState();
 let automatic=!opens.value||datetime(parsed(when.value)-15*60000)===opens.value;
 const suggest=()=>when.value?datetime(parsed(when.value)-15*60000):'';
 const fill=()=>{if(automatic)opens.value=suggest();};
 for(const event of ['input','change']){
  when.addEventListener(event,fill);
  opens.addEventListener(event,()=>{automatic=!opens.value||opens.value===suggest();});
 }
}
function manage(m){
 const needsIndex=m.status==='開放選位' && m.pilotSeats && !m.seatReaders;
 return `${needsIndex?'<p role="status">這場沿用舊版名單，請按一次「儲存例會」，讓符合資格的社員看見選位入口。</p>':''}<form data-kind="settings"><fieldset><legend>例會設定（臺灣時間）</legend>
 ${field('例會名稱','name',m.name)}${field('地點','location',m.location)}
 <label>狀態<select name="status">${options(states.map(s=>[s,s]),m.tables.length&&states.includes(m.status)?m.status:'草稿')}</select></label>
 <div class="wide seat-schedule">
 <label>開放預覽（選填）<input type="datetime-local" name="previewAt" aria-describedby="preview-help" value="${datetime(m.previewAt)}"></label>
 <label>開放選位<input type="datetime-local" name="opens" value="${m.when==null?'':datetime(m.opens)}"></label>
 <label>例會開始<input type="datetime-local" name="when" value="${datetime(m.when)}"></label>
 </div>
 <div class="wide schedule-help"><strong data-preview-summary role="status"></strong>
 <p id="preview-help">選「開放選位」並儲存後，社員可依排程查看桌次。預覽時間留白就立即公開，填寫與選位相同的時間就不提前預覽。</p>
 <p>開放選位預設為例會開始前 15 分鐘，須早於例會開始。選位持續到手動結束例會。</p></div>
  <div class="checks wide"><label class="check"><input type="checkbox" name="cancel" ${m.cancel?'checked':''}>允許取消座位</label>
 <label class="check"><input type="checkbox" name="swap" ${m.swap?'checked':''}>允許換位</label></div><small class="wide">儲存例會後，系統會私訊新增或安排有變動的桌長。換桌長或刪桌時，也會通知已收到開桌通知、這次不再帶桌的原桌長。<br><a href="/meetings/points/?id=${encodeURIComponent(m.id)}">檢查本場請假與點數設定</a></small><button>儲存例會</button><small class="wide" data-pending-settings role="status" hidden></small></fieldset></form>
 ${CLOUD_PILOT?`<div class="row meeting-cancellation"><small>停辦這場例會時使用。停止選位，不結算點數。</small>${btn('cancel-meeting','取消整場例會')}</div>`:''}
 <section class="panel"><h2>${m.registrationId?'報名名單':'測試社員名單'}</h2>${m.registrationId?'<p>核准攜伴後，所需座位會增加 1 席，由報名社員代為選位。</p><a href="/registrations/admin/?id='+encodeURIComponent(m.registrationId)+'">查看報名結果與審核攜伴</a>':`<form data-kind="member">${field('新增虛構社員名稱','name','')}<button>加入測試名單</button></form>`}
 <details><summary>本屆名單與代號</summary>${memberOptions(m).map(([u,n])=>esc(n)+' · '+esc(u)).join('<br>')}</details></section>
 <section class="panel tables-panel"><h2>桌次設定</h2>${m.registrationId?`<div data-planner>載入本場開桌意願與劇本…</div>
 <details class="plan-advanced"><summary>進階桌次設定</summary><details data-offers><summary>本場報名桌遊</summary></details>`:''}
 ${m.tables.map(t=>tableForm(m,t)).join('')}${tableForm(m,{id:'',order:m.tables.length+1,capacity:4,chairs:4,games:[],locked:[],holds:{}})}
 ${m.registrationId?'</details>':''}</section>`;
}
function results(m){
 const ids=[...Object.keys(m.roster),...guests.all()];
 const line=guests.warning()|| (guests.count()?'社員 '+Object.keys(m.roster).length+' 人、核准攜伴 '+guests.count()+' 人，共 '+ids.length+' 人。':'');
 return '<section class="panel" data-seat-results><h2>選位名單</h2>'+(line?'<p>'+esc(line)+'</p>':'')+m.tables.map(t=>`<p><strong>${esc(t.name)}</strong>　${seats(t).filter(n=>occupant(m,t.id,n)).map(n=>n+' 席 '+esc(guests.label(m,occupant(m,t.id,n)))).join('、')||'尚無社員入座'}</p>`).join('')+
  '<p>尚未選位：'+(ids.filter(u=>!position(m,u)).map(u=>esc(guests.label(m,u))).join('、')||'無')+'</p>'+btn('csv','匯出 CSV')+'<small role="status" data-csv-feedback>可選擇儲存位置。手機可選「儲存到檔案」，不支援時使用瀏覽器下載。</small></section>';
}
function render(){
 const draft=page==='admin'?pendingSettings():null;
 planner=null;
 ++rebuiltAt;
 const guideOpen=root.querySelector('#table-guide')?.open;
 const noMeeting=page==='history'?'目前沒有已結束的選位紀錄。':
  '目前沒有可編輯的例會。報名截止後，系統會建立排桌草稿。也可以直接按「建立例會」手動開桌。';
 const list=page==='seat'?items.filter(m=>m.status==='開放選位'&&previewReady(m)&&(m.untilEnded||m.closes>Date.now())&&m.pilotSeats&&m.tables?.length).slice(0,1):items.filter(m=>page!=='history'||m.status==='已結束');
 if(!list.some(m=>m.id===current))current=list[0]?.id;
 if(requested && list.some(m=>m.id===requested)){current=requested;requested=null;}
 if(requested)current=null;
 const m=meeting();
 if(openGuide&&(m?.id!==openGuide.id||m?.guideRev!==openGuide.rev||
   (m?.registrationId&&(!m.pilotSeats||!Object.hasOwn(m.roster,admin)))))clearGuide();
 guests.watch(CLOUD_PILOT?firebase.firestore():null,page,m,admin,newApproval=>{
  if(!authorized()||current!==m.id)return;
  if(page==='seat'){
   if(!guests.has(admin))actor=admin;
   else if(newApproval){
    const latest=meeting();
    selectGuest(latest);
    if(status(latest)==='桌次預覽中'&&latest.tables.some(t=>t.host===admin)&&!latest.places[guestKey(admin)])actor=guestKey(admin);
   }
   render();
  }else{
   planner?.setGuests(guests.count());
   const panel=root.querySelector('[data-seat-results]');
   if(panel)panel.outerHTML=results(meeting());
  }
 });
 if(msg===guestPrompt&&(!needsGuestSeat(m)||actor!==guestKey(admin)))msg='';
 if(m?.registrationId){
  if(actor!==guestKey(admin)||!guests.has(admin))actor=admin;
 }else if(m&&!Object.hasOwn(m.roster,actor))actor=seatOnly?admin:'';
 root.innerHTML=`
 <p>${seatOnly?'真實帳號選位測試':CLOUD_PILOT?'管理員測試 · 例會資料同步至測試集合。':'管理員測試 · 資料儲存在這台裝置的瀏覽器。可在同一瀏覽器開兩個分頁，各選不同測試身分搶位。'}</p>
 <div class="toolbar">${page==='seat'?`<button type="button" class="seat-refresh" data-action="refresh" ${loading?'disabled':''}>↻　${loading?'更新中…':'重整座位'}</button>`:''}${page==='admin'?btn('new','建立例會')+' '+(m?btn('copy','複製本屆為草稿'):''):''}
 ${page==='seat'?(m?'':'<p role="status">目前沒有例會可以選位</p>'):list.length?`<label>選擇例會<select id="pick">${options(list.map(choice),current)}</select></label>`:'<p role="status" class="no-meeting">'+noMeeting+'</p>'}</div>
 ${m?`<h2>${esc(m.name)}</h2><p>${esc(status(m))} · 例會開始　${stamp(m.when)} · ${esc(m.location)} · 共 ${m.tables.length} 桌${m.previewAt&&page!=='seat'?'<br>開放預覽　'+stamp(m.previewAt):''}${page==='seat'&&status(m)==='桌次預覽中'?'':'<br>開放選位　'+stamp(m.when==null?null:m.opens)}${m.status==='開放選位'&&!m.untilEnded&&m.closes?'<br>舊場次選位截止　'+stamp(m.closes):''}</p>
 ${page==='seat'&&status(m)==='桌次預覽中'?`<div class="preview-note" role="status"><strong>開放選位（臺灣時間）<time datetime="${new Date(m.opens).toISOString()}">${stamp(m.opens)}</time></strong><span>先看看各桌遊戲，時間到就能直接選位，無須重整。</span></div>`:''}`+
 (page==='seat'?board(m):(page==='admin'&&editable(m)?manage(m):
    m.status==='已取消'?'<p role="status">這場例會已取消。選位已停止，不會結算點數。'+
     (m.registrationId?' <a href="/registrations/admin/?id='+encodeURIComponent(m.registrationId)+'">查看保留的報名結果</a>':'')+'</p>':'')+results(m)):requested&&list.length?'<p role="status">找不到指定的例會，請改從上方清單選擇場次。</p>':''}
 ${page==='admin'&&m?.status==='已結束'&&m.tables.some(t=>t.image)?'<section class="panel"><h2>桌圖清理</h2>'+btn('clear-images','刪除本屆所有桌圖')+'</section>':''}
 ${page==='history'&&!officer&&m?.status==='已結束'?'<section class="panel"><h2>例會管理</h2>'+btn('delete-meeting','刪除例會')+'</section>':''}
 <p id="meeting-msg" role="status" aria-atomic="true"${msg===guestPrompt?' class="guest-prompt"':''}>${esc(msg)}${msg===guestPrompt?'<button type="button" data-action="dismiss-guest" aria-label="關閉選位提示">×</button>':''}</p>`;
 if(guideOpen && root.querySelector('#table-guide'))root.querySelector('#table-guide').open=true;
 if(page==='admin'&&m){
  bindSchedule(m,draft);
  for(const box of root.querySelectorAll('[data-table-levels]')){
   const input=box.closest('form').elements.games;
   box.titles=()=>manualTitles(input.value);
   box.refresh=()=>{box.innerHTML=box.titles().map(name=>esc(name)+' '+levelTag(name,covers)).join(' ');};
   let pending;
   input.oninput=()=>{
    box.refresh?.();clearTimeout(pending);
    pending=setTimeout(()=>{if(box.isConnected)syncCovers();},300);
   };
   box.refresh?.();
  }
 }
 scheduleBoundary(m);
 if(page==='seat'){
  settleChair(m);
  const open=staffSeatEffects()&&m&&status(m)==='開放選位';
  const canChoose=open&&actor&&!m.tables.some(t=>t.host===actor)&&(!position(m,actor)||m.swap);
  feedback.draw(open?m:null,!!canChoose);
 }
 // Reuse the current snapshots while the dropdowns for a saved table remount.
 if(page==='admin'&&covers&&m?.registrationId&&editable(m)){
  covers.watch(m.tables.flatMap(titles));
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
 items=rows.sort(newest);
 const next=meeting();
 if(page==='seat'&&before?.id!==next?.id&&msg.startsWith('座位已更新'))msg='';
 const resultsPanel=root.querySelector('[data-seat-results]');
 if(page==='admin'&&before&&editable(next)&&!requested&&resultsPanel&&(planner?.state.dirty||setup(before)===setup(next))){
  if(planner?.state.dirty&&!planner.state.busy&&setup(before)!==setup(next))planner.stale();
  if(before.rev!==next.rev)resultsPanel.outerHTML=results(next);
  root.querySelector('#pick').innerHTML=options(items.map(choice),current);
  return;
 }
 render();
}
async function refresh(draw=true){
 const seq=++readVersion,rows=await store.all();
 if(authorized()&&seq===readVersion){items=rows.sort(newest);if(draw)render();}
}
// Publish only after the meeting transaction succeeds. A recommendation
// failure must not retry a seat move, host notification or points settlement.
async function syncHomeGames(saved){
 if(page!=='admin'||!CLOUD_PILOT||!['開放選位','已結束'].includes(saved?.status))return;
 const version=generation;
 const active=()=>version===generation&&authorized();
 try{
  const {publishTableGames}=await import('../news/home-game.mjs?v=games1');
  if(active())await publishTableGames(firebase.firestore(),saved,active);
 }catch{
  if(!active()||current!==saved.id)return;
  const line=root.querySelector('[data-home-games-warning]')||document.createElement('p');
  line.dataset.homeGamesWarning='';line.setAttribute('role','status');
  line.textContent='例會已儲存，首頁桌遊推薦尚未同步。';
  const retry=document.createElement('button');retry.type='button';retry.textContent='重試同步';
  retry.onclick=()=>{
   if(!active()||current!==saved.id)return;
   line.remove();syncHomeGames(meeting());
  };
  line.append(' ',retry);root.prepend(line);
 }
}
async function update(id,change,text,player,cards,settings=false){
 const version=generation;
 const saved=await store.update(id,old=>{if(version!==generation||!authorized())throw Error('請重新登入');const next=change(old);next.rev=(old?.rev||0)+1;return next;},player,cards,null,settings);
 if(version!==generation||!authorized()||(page==='seat'&&current!==id))return;
 requested=null;current=id;msg=text;
 if(!saved)return refresh();
 if(settings&&CLOUD_PILOT&&saved.status!=='已結束'&&saved.when&&(activeHosts(saved).length||Object.values(saved.hostMail||{}).some(r=>r.removed&&r.rev===saved.rev))){
  const result=await notifyHosts(firebase.firestore(),saved,admin).catch(()=>null);
  if(version!==generation||!authorized())return;
  if(!result)msg='例會已儲存，桌長通知將由排程確認。';
  else if(!result.sent&&!result.released&&!result.pending)msg='例會已儲存，各桌安排未變，未重複通知。';
  else msg=['例會已儲存',result.sent&&'已通知桌長 '+result.sent+' 位',
   result.released&&'已通知 '+result.released+' 位原桌長不用開桌',
   result.pending&&'待排程確認 '+result.pending+' 位',result.unchanged&&'安排未變 '+result.unchanged+' 位'].filter(Boolean).join('，')+'。';
 }
 ++readVersion;
 if(!meeting()||meeting().rev<saved.rev){
  items=[...items.filter(m=>m.id!==id),saved].sort(newest);
 }
 // Wait for the committed move, not an optimistic board snapshot or a retry.
 if(page==='seat'&&player){
  feedback.chosen();
  const place=saved.places?.[player];
  settling=place&&staffSeatEffects()?{id,player,table:place.table,seat:place.seat,since:performance.now()}:null;
 }
 if(player===admin&&saved.places?.[player])selectGuest(meeting());
 render();
 if(settings&&page==='admin')savedCue(schedule()?.querySelector('button[type=submit],button:not([type])'));
 if(!player)syncHomeGames(saved);
}
root.onchange=e=>{
 if(e.target.id==='pick'){
  if(planner?.state.busy||(planner?.state.dirty||pendingSettings())&&!confirm('切換例會將放棄尚未儲存的排桌與例會設定。確定切換？')){e.target.value=current;return;}
  requested=null;current=e.target.value;msg='';render();}
 if(!seatOnly&&!meeting()?.registrationId&&e.target.id==='actor'){actor=e.target.value;msg='';render();}
};
async function csv(m){
 const rows=[['例會名稱','例會時間（臺灣）','開放選位時間（臺灣）','桌次','桌長','桌遊','安排人數','座號','姓名','座位狀態']];
 for(const t of m.tables){
  const fields=[m.name,taipeiTime(m.when),taipeiTime(m.opens),t.name,m.roster[t.host]||'',titles(t).join('、'),t.capacity];
  for(const n of seats(t)){
   const u=occupant(m,t.id,n);
   const status=t.closed?'關桌':u?(u===t.host?'桌長':Object.hasOwn(m.roster,u)?'社員':'攜伴'):
    Number(n)>t.capacity||t.locked.includes(n)?'停用':t.holds[n]?'保留':'空位';
   rows.push([...fields,n,u?guests.label(m,u):'',status]);
  }
 }
 const feedback=await saveCSV(m.name+'-例會座位名單',rows);
 const output=root.querySelector('[data-csv-feedback]');if(output)output.textContent=feedback;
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
if(page==='seat')tapToRelease(root,async (expected,friend)=>{
 const m=meeting(),uid=m?.registrationId?(friend?guestKey(admin):admin):actor;
 if(!authorized()||!uid||!m||status(m)!=='開放選位')return;
 try{
  await update(m.id,old=>{
    if(current!==m.id||(!m.registrationId&&actor!==uid))throw Error('場次或身分已切換，請重新確認。');
   assertSameSeat(old,uid,expected);
   if(seatOnly||old.registrationId){
    old.sourceIndex=old.tables.findIndex(t=>t.id===expected.table);
    old.targetIndex=-1;
   }
    transfer(old,uid,null,{guestOf:admin});return old;
   },friend?'已取消朋友座位':'已取消選位',uid);
 }catch(error){fail(error);}
});
root.onclick=async e=>{
 const b=e.target.closest('button');if(!b||!authorized())return;
 const m=meeting(),action=b.dataset.action;
 const originalActor=actor;
 try{
  if(action==='dismiss-guest'){hideGuestPrompt();return;}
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
  if(b.dataset.rulebook&&page==='seat'&&m&&b.closest('#table-guide')){
   const table=m.tables[Number(b.closest('[data-guide]')?.dataset.rack)];
   if(!table||!previewReady(m)||!m.pilotSeats||(m.registrationId&&!Object.hasOwn(m.roster,admin)))return;
   clearGuide();
   const names=table.games.map(g=>typeof g==='string'?g:g.name);
   openGuide={id:m.id,rev:m.guideRev,close:openBooks(b,names,covers,text=>{
    const hint=root.querySelector('[data-load-warning]');
    if(hint)hint.textContent=text;
   })};
   return;
  }
  if(page==='seat'&&(!m||status(m)!=='開放選位'))return;
  if(b.dataset.rider&&page==='seat'&&m?.registrationId&&guests.has(admin)){
   actor=b.dataset.rider==='guest'?guestKey(admin):admin;
   msg='';render();return;
  }
  if(seatOnly&&!b.dataset.seat&&!b.dataset.auto&&action!=='cancel')return;
  if(action==='csv'){await csv(m);return;}
  if(action==='cancel-meeting'&&page==='admin'&&CLOUD_PILOT&&editable(m)){
   if(b.disabled||planner?.state.busy||schedule()?.dataset.saving)return;
   const impact=m.registrationId?'報名結果會保留，可在例會報名管理查看。':'';
   if(!confirm('確定取消整場例會「'+m.name+'」（'+stamp(m.when)+'）？\n將立即停止選位，不結算點數，並由守夜人-官方私訊仍需開桌的桌長。'+impact+'\n取消後無法重新開放。'))return;
   const version=generation;
   b.disabled=true;
   try{
    await cancelMeeting(firebase.firestore(),m,admin);
    if(version!==generation||!authorized())return;
    msg='已取消「'+m.name+'」，不結算點數。系統將核對開桌紀錄並私訊桌長。';
    if(current===m.id)render();
   }finally{b.disabled=false;}
   return;
  }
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
  if(planner?.state.dirty&&['new','copy','remove'].includes(action))return planner.notice('請先儲存或還原排桌表。',true);
  if(action==='new'||action==='copy'){
   if(pendingSettings()&&!confirm('建立新場次會放棄尚未儲存的例會設定。確定繼續？'))return;
   const name=prompt('例會名稱',action==='copy'?m.name+'（新草稿）':'');if(!name?.trim())return;
   const next=blank(name.trim());
   if(action==='copy')next.tables=m.tables.map(t=>({...structuredClone(t),id:crypto.randomUUID(),host:'',holds:{},closed:false,games:t.games.map(g=>typeof g==='string'?{name:g}:g)}));
   await update(next.id,()=>next,'草稿已建立');return;
  }
  if(b.hasAttribute('data-release'))return;
  if(b.dataset.seat||b.dataset.auto||action==='cancel'){
   const uid=actor,automatic=b.dataset.auto,selected=b.dataset.seat?{table:b.dataset.table,seat:b.dataset.seat}:null;
   await update(m.id,old=>{
    if(current!==m.id||uid!==actor)throw Error('選位身分已切換，請重新確認。');
    if(action==='cancel')assertSameSeat(old,uid,m.places[uid]);
    const target=automatic?firstOpenSeat(old,uid,automatic):selected;
    if(seatOnly||old.registrationId){
     old.sourceIndex=old.tables.findIndex(t=>t.id===old.places[uid]?.table);
     old.targetIndex=old.tables.findIndex(t=>t.id===target?.table);
    }
    transfer(old,uid,target,{guestOf:admin});return old;
   },(uid===guestKey(admin)?'朋友':'')+((automatic||selected)?'選位成功':'已取消選位'),uid);
  }
  if(action==='remove'&&confirm('確定刪除此桌並釋放桌長席？按「儲存例會」後才會通知原桌長。')){
   const id=b.closest('form').dataset.id;
   await update(m.id,old=>{removeTable(old,id);return old;},'已刪除桌次。請按「儲存例會」確認桌長通知。');
  }
 }catch(err){
  fail(err,b.closest('form'));
  if(err.code==='seat-unavailable'&&page==='seat'&&staffSeatEffects()&&originalActor===actor&&current===m?.id){
   feedback.conflict(b.dataset.table||b.dataset.auto,b.dataset.seat);
  }
 }
};
root.onsubmit=async e=>{
 e.preventDefault();if(!authorized()||seatOnly)return;
 const f=e.target,d=Object.fromEntries(new FormData(f)),m=meeting();
 if(planner?.state.dirty)return fail(Error('請先儲存或還原排桌表，再繼續操作。'),f);
 try{
 const ending=f.dataset.kind==='settings'&&d.status==='已結束';
 if(f.dataset.saving)return;
 if(f.dataset.review&&!confirm('其他幹部已修改這場例會。要以畫面上的設定儲存嗎？'))return;
 if(ending&&!confirm('確定結束「'+m.name+'」？將依最後座位結算點數，請假者及攜伴不計。結束後無法再編輯，請先確認請假名單。'))return;
 const file=f.elements.namedItem('picture')?.files[0];
 const newImage=file?await thumbnail(file):null;
 let edit;
 if(m.registrationId&&f.dataset.kind==='table'&&!f.hasAttribute('data-planned')){
  const data=materialFor(m);
  if(!data.ok||!data.offers)throw Error('請先載入本場桌遊。');
  const {readGameEditor}=await import('./game-editor.mjs?v=d1');
  edit=readGameEditor(f,data.offers,data.cards,m);
 }
 if(!authorized()||!f.isConnected||m.id!==current)return;
 for(const input of f.querySelectorAll('input[required],textarea[required]')){
  if(!input.value.trim())throw Error('請填寫「'+input.labels[0].firstChild.textContent+'」，內容不能只有空白。');
 }
 if(f.dataset.kind==='settings'){f.dataset.saving='1';f.inert=true;}
 await update(m.id,old=>{
  if(old.rev!==m.rev)throw Error('例會資料已變更，請重新確認');
  if(!editable(old))throw Error('例會已結束或已取消。');
  if(f.dataset.kind==='settings'){
   if(!states.includes(d.status))throw Error('請重新選擇例會狀態。');
   if(ending){
    Object.assign(old,{status:'已結束',pilotSeats:false,seatReaders:[]});
    clearArchivedImages(old);return old;
   }
   if(old.registrationId&&d.status==='開放選位'){
    const pool=materialFor(m).offers;
    if(!pool)throw Error('本場可開桌遊清單尚未載入。');
    if(!old.tables.length)throw Error('目前沒有桌次，請改選「草稿」再儲存例會，或先排桌再開放選位。');
    if(old.tables.some(t=>!t.games.length||!t.games.every(g=>typeof g==='string'&&(t.source==='manual'||pool.includes(g)))))
     throw Error('本場還有舊版桌次，請先逐桌改選報名清單內的桌遊並儲存，再開放選位。');
   }
   const when=d.when?d.when===datetime(old.when)?old.when:parsed(d.when):null;
   const suggested=when==null?old.opens:when-15*60000;
   const opens=!d.opens||d.opens===datetime(suggested)?suggested:
    old.when!=null&&d.opens===datetime(old.opens)?old.opens:parsed(d.opens);
   if(!Number.isSafeInteger(opens))throw Error('請填寫開放選位時間。');
   if(!when&&d.opens)throw Error('請一起設定例會開始時間。');
   if(when===null&&(d.status==='開放選位'||old.when!=null))throw Error('請填寫例會開始時間。');
   if(when!==null&&(!Number.isSafeInteger(when)||when<=opens))throw Error('例會開始時間必須晚於開放選位，請調整日期或時間。');
   if(d.previewAt){
    const previewAt=d.previewAt===datetime(opens)?opens:
     d.previewAt===datetime(old.previewAt)?old.previewAt:parsed(d.previewAt);
    if(!Number.isSafeInteger(previewAt)||previewAt<=0||when===null)throw Error('請一起設定開放預覽、開放選位及例會開始時間。');
    if(previewAt>opens)throw Error('開放預覽時間不可晚於開放選位。');
    old.previewAt=previewAt;
   }else delete old.previewAt;
   const pilotSeats=d.status==='開放選位';
   if(pilotSeats&&!old.registrationId)Object.assign(old.roster,seatTesters);
   delete old.closes;
   Object.assign(old,{pilotSeats,name:d.name.trim(),location:d.location.trim(),opens,when,untilEnded:true,status:d.status,cancel:!!d.cancel,swap:!!d.swap});
   const readers=old.registrationId?Object.keys(old.roster):Object.keys(seatTesters);
   old.seatReaders=old.pilotSeats&&old.status==='開放選位'?readers:[];
  }else if(f.dataset.kind==='member'){
   if(old.registrationId)throw Error('本場以實際報名名單為準。');
   old.roster[crypto.randomUUID()]=d.name.trim();}
  else{
   const lines=v=>v.trim()?v.trim().split(/\r?\n/).map(l=>l.split(/[｜|]/).map(v=>v.trim())):[];
   const previous=old.tables.find(t=>t.id===f.dataset.id);
   const planned=old.registrationId&&f.hasAttribute('data-planned');
   const games=planned?previous.games:edit?.games??(previous && gameText(previous)===d.games.trim()?previous.games:manualTitles(d.games).map(name=>({name})));
   const holds=lines(d.holds);
   if(holds.some(row=>row.length!==2||!row[1]||!old.roster[row[1]])||new Set(holds.map(row=>row[0])).size!==holds.length)
    throw Error('指定保留請每行填「席號｜名單代號」，代號請從本屆名單複製，每席只能填一次。');
   const table=planned?{...previous}:{id:f.dataset.id||crypto.randomUUID(),name:d.name,order:Number(d.order),capacity:Number(d.capacity),chairs:Number(d.chairs),host:d.host,games,...(edit?{}:{image:newImage??(d.removeImage?'':previous?.image||'')})};
   if(old.registrationId)old.assignedUid=table.host;
   saveTable(old,{...table,closed:!!d.closed,description:d.description.trim(),locked:d.locked.split(/[,，]/).map(v=>v.trim()).filter(Boolean),holds:Object.fromEntries(holds)},old.registrationId?materialFor(m).offers:undefined);
  }
  checkMeetingSize(old);
  return old;
 },ending?'已停止選位，已送出點數結算。請至例會點數設定查看結果。':
  f.dataset.kind==='table'?'桌次已儲存。請按「儲存例會」確認桌長通知。':'已儲存',null,edit?.cards,f.dataset.kind==='settings');
 }catch(err){fail(err,f);}
 finally{if(f.dataset.saving){delete f.dataset.saving;f.inert=false;}}
};
if(page==='admin')window.addEventListener('beforeunload',e=>{
 if(authorized()&&(planner?.state.dirty||pendingSettings())){e.preventDefault();e.returnValue='';}
});
firebase.auth().onAuthStateChanged(async user=>{
 const epoch=++generation;
 feedback.clear();
 settling=null;
 clearGuide();
 clearTimeout(promptTimer);
 guests.clear();
 covers?.close();covers=null;
 clearTimeout(openingTimer);planner=null;material=null;current=null;loading=false;msg='';admin=null;seatOnly=false;officer=false;items=[];store?.close();store=null;root.textContent='目前僅開放管理員測試。';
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
   store.listen(rows=>{
    if(epoch!==generation||!authorized())return;
    receive(rows);
   },()=>{
    if(epoch!==generation)return;
    clearGuide();admin=null;covers?.close();guests.clear();
    root.textContent='例會資料讀取失敗，請確認登入狀態並重新整理。';
   });
  }else{store.listen(()=>refresh().catch(fail));await refresh();}
 }catch{if(epoch===generation)root.textContent='無法開啟例會測試，請確認登入狀態及瀏覽器儲存權限。';}
});
