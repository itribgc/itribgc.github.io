import {readLibrary} from './library-reader.mjs?v=ops1';
import {expandFields,savedCue} from '../assets/js/club-feedback.mjs?v=d1';
import {catalogueMatches} from './catalog-search.mjs?v=ops1';
import {listedNames as gameNames,card} from './library.mjs?v=tw2';
import {visual,esc,hasBook,openBooks} from './game-view.mjs?v=film167';
import {lessonFor,hasLessonKey} from './rulebooks/lessons.mjs?v=film167';
import {openLessonIndex} from './rulebooks/lesson-index.mjs?v=1';
import {gameKey,customTitle} from './planning.mjs?v=hosts3';
import {gameCatalog} from './plan-store.mjs?v=hosts3';
import {readStock,saveStock,stockMatches} from './club-stock.mjs?v=ops1';
import {discover,validSource} from './rulebooks/discover.mjs?v=cn12';
import {createCoverStore,withCover} from './cover-store.mjs?v=ops1';
import {thumbnail} from './table-info.mjs?v=games1';
import {weightId,defaultWeight,ratingSource,weightValue,parseWeight,difficulty} from './difficulty.mjs?v=ops1';

const glyphs={
 games:'<path d="M12 3 2 8v9l10 5 10-5V8L12 3ZM2 8l10 5 10-5M12 13v9"/>',
 search:'<circle cx="10.5" cy="10.5" r="7.2"/><path d="m16 16 5 5"/>',
 clear:'<path d="m6 6 12 12M18 6 6 18"/>',
 list:'<path d="M9 5h12M9 12h12M9 19h12M3 5h1M3 12h1M3 19h1"/>',
 grid:'<rect x="3" y="3" width="7" height="7" rx="1.2"/><rect x="14" y="3" width="7" height="7" rx="1.2"/><rect x="3" y="14" width="7" height="7" rx="1.2"/><rect x="14" y="14" width="7" height="7" rx="1.2"/>',
 plus:'<path d="M12 5v14M5 12h14"/>',
 pen:'<path d="m14 6 4 4M4 16l12-12c2.5-2.5 6.5 1.5 4 4L8 20l-5 1Z"/>',
 left:'<path d="m15 6-6 6 6 6"/>',
 right:'<path d="m9 6 6 6-6 6"/>',
 upload:'<path d="M12 16V3m-5 5 5-5 5 5M4 15v4q0 2 2 2h12q2 0 2-2v-4"/>',
};
function icon(key){
 return `<svg aria-hidden="true" focusable="false" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round">${glyphs[key]}</svg>`;
}

// The dial is decorative. Keep the real clear button (and keyboard focus)
// in the search field, even while a query is being composed.
function lostCompass(){
 const ticks=Array.from({length:36},(_,i)=>'<path d="M50 9v'+(i%3?3:6)+'" transform="rotate('+i*10+' 50 50)"/>').join('');
 return `<svg class="lost-compass" aria-hidden="true" viewBox="0 0 100 100" focusable="false">
  <circle cx="50" cy="50" r="47" fill="#794527" stroke="#59351f" stroke-width="1.5"/>
  <circle cx="50" cy="49" r="44" stroke="#eeb668" stroke-width="4" fill="#143d3d"/>
  <path d="M14 26A43 43 0 0 1 82 20" fill="none" stroke="#fff0b3" stroke-width="3" stroke-linecap="round"/>
  <g stroke="#e7c887" stroke-width="1.2">${ticks}</g>
  <path d="M50 14 56 38 75 25 62 44 86 50 62 56 75 75 56 62 50 86 44 62 25 75 38 56 14 50 38 44 25 25 44 38Z" fill="#46756b"/>
  <path d="M50 14 50 50 38 44 50 50 86 50 62 56 50 50 50 86 44 62 50 50 14 50 38 44Z" fill="#91b89c"/>
  <g class="compass-hand"><path d="M50 10 58 50 50 90 42 50Z" fill="#e5c589" stroke="#392b22" stroke-width="1.5"/>
    <path d="M50 10 58 50H42Z" fill="#fb7642"/><path d="M50 10V90L42 50Z" fill="#743922" opacity=".48"/>
    <circle r="6" cx="50" cy="50" fill="#efc580" stroke="#71401c" stroke-width="2"/><circle r="2.3" cx="49" cy="49" fill="#fff0c1"/>
  </g></svg>`;
}
function pointToClear(dial,clear,typing){
 let timer,resize,spin,pulse,played=false;
 const hand=dial.querySelector('.compass-hand');
 const aim=()=>{
  if(!dial.isConnected||!clear.isConnected||clear.hidden)return;
  const a=dial.getBoundingClientRect(),b=clear.getBoundingClientRect();
  if(!a.width||!b.width)return;
  const angle=90+Math.atan2(b.top+b.height/2-a.top-a.height/2,b.left+b.width/2-a.left-a.width/2)*180/Math.PI;
  const tilt=n=>'rotate('+n+'deg)';
  hand.style.transform=tilt(angle);
  if(played||!hand.animate||matchMedia('(prefers-reduced-motion: reduce)').matches)return;
  played=true;
  spin=hand.animate([-26,-66,angle+381,angle+352,angle+363,angle+360].map((n,i)=>({
    transform:tilt(n),offset:[0,.13,.64,.79,.91,1][i]
  })),{id:'night-compass',duration:1210,easing:'ease-in-out'});
  pulse=clear.animate([{boxShadow:'0 0 0 0 transparent'},{boxShadow:'0 0 0 3px var(--gold)'},{boxShadow:'0 0 0 6px transparent'}],
    {id:'night-clear',duration:650,delay:960});
 };
 timer=setTimeout(()=>{
  aim();
  if(dial.isConnected&&window.ResizeObserver){
   resize=new ResizeObserver(aim);
   resize.observe(dial.closest('[data-shelf]'));
  }
 },typing?280:0);
 return ()=>{clearTimeout(timer);resize?.disconnect();spin?.cancel();pulse?.cancel();};
}
const root=document.querySelector('#meeting-app[data-page=library]');
const db=firebase.firestore(),size=12;
const builtin=new Map(gameNames.map(name=>[gameKey(name),name]));
const noop=()=>{};
const enrollment=window.BGCEnrollment;
let stop=noop;
function enter(user){
 stop();stop=noop;
 root.classList.remove('catalog-reader');
 root.classList.add('meeting-office');
 root.textContent='請使用社員帳號登入守夜人典籍。';
 if(!user||user.isAnonymous||user.uid!==firebase.auth().currentUser?.uid||!enrollment.ready(user.uid))return;
 stop=catalogue(user.uid,enrollment.staff(user.uid));
}
if(enrollment?.watch)enrollment.watch(enter);
else root.textContent='無法確認社員身分，請重新整理後再試。';

function catalogue(uid,canEdit){
 // The global staff-only .meeting-office rule must not hide a signed-in
 // member's read-only catalogue. The staff editor still needs that class.
 root.classList.toggle('meeting-office',canEdit);
 root.classList.toggle('catalog-reader',!canEdit);
 const store=canEdit?gameCatalog(db):null;
 let live=true,seq=0,overrides,activeNames=[],paint=noop,paintDetail=noop,entry,dirty=false,saving=false;
 let query='',group='all',page=1,view='grid',watchTimer,stopLookup=noop,stopDial=noop;
 let linked=new URLSearchParams(location.search).get('game')?.trim().slice(0,200);
 let showRules=!linked&&new URLSearchParams(location.search).get('rules')==='1',closeBooks=noop;
 if(!linked&&!showRules&&new URLSearchParams(location.search).get('view')==='videos')group='videos';
 try{if(localStorage.getItem('bgc.catalog.view')==='list')view='list';}catch{ /* This tab will still remember the choice. */ }
 const newView=()=>({filter:'all',search:'',changes:new Map()});
 let stock=null,stockView=canEdit&&new URLSearchParams(location.search).get('view')==='stock'?newView():null;
 const active=()=>live&&root.isConnected&&firebase.auth().currentUser?.uid===uid&&
  enrollment.ready(uid)&&enrollment.staff(uid)===canEdit;
 const covers=createCoverStore(db,active,key=>{paint(key);paintDetail(key);});
 const lessons=openLessonIndex(db,active);
 let stopStudio=noop,videoBusy=false,videoSelected=false;
 function detachStudio(){
  stopStudio();stopStudio=noop;videoSelected=videoBusy=false;
 }
 root.innerHTML=`<p class="catalog-msg" role="status" aria-live="polite"></p><div data-shelf></div>`;
 const area=root.querySelector('[data-shelf]'),msg=root.querySelector('.catalog-msg');
 const q=s=>area.querySelector(s);
 function say(text='',error=false){
  const target=q('[data-inline-status]')||msg;
  target.classList.toggle('form-error',error);target.textContent=text;
  if(error)target.scrollIntoView({block:'nearest'});
 }
 const problem=e=>say(e.code?'無法載入守夜人典籍，請確認連線後重試。':e.message,true);
 function get(name){return overrides.get(gameKey(name));}
 const profile=name=>({...entry.catalogueEntry(name,get(name)),catalogKey:gameKey(name),clubLabel:stock?.items.get(gameKey(name))?.label});
 function searchNames(pool,term){
  const matches=catalogueMatches(pool,term);
  if(stock&&term.trim()){
   const keys=new Set(stockMatches(stock.items,term).map(gameKey));
   for(const name of pool)if(keys.has(gameKey(name))&&!matches.includes(name))matches.push(name);
  }
  if(!term.trim())return matches;
  const queryKey=term.normalize('NFKC').trim().toLowerCase().replace(/\s+/g,'');
  const number=Number(queryKey.match(/^(?:bgg)?#?(\d+)$/)?.[1]);
  const exact=[],partial=[];
  for(const name of pool){
   const change=get(name);
   if(!change)continue;
   const label=change.displayName?.normalize('NFKC').toLowerCase().replace(/\s+/g,'');
   if(label===queryKey||number&&number===change.bggId)exact.push(name);
   else if(label?.includes(queryKey))partial.push(name);
  }
  return [...new Set([...exact,...partial,...matches])];
 }
 const canLeave=()=>!saving&&!videoBusy&&(!(dirty||videoSelected)||confirm('離開編輯？未儲存的變更與選檔會清除，已上架的影片不受影響。'));
 function beforeUnload(e){if(dirty||saving||videoBusy||videoSelected||stockView?.changes.size){e.preventDefault();e.returnValue='';}}
 window.addEventListener('beforeunload',beforeUnload);
 async function render(notice=''){
  const version=++seq;
  detachStudio();
  stopDial();clearTimeout(watchTimer);paint=noop;covers.watch([]);area.replaceChildren();
  say('正在整理桌遊列表…');
  try{
   const guide=import('./rulebooks/entry.mjs?v=ops1'),videoReady=lessons.load();
   let local=false;
   if(canEdit){
    [overrides,stock,entry]=await Promise.all([store.records(),readStock(db).catch(()=>null),guide]);
    activeNames=await store.search();
   }else{
    const [shelf,module]=await Promise.all([readLibrary(db,active),guide]);
    if(!active()||seq!==version||!shelf)return;
    entry=module;
    ({overrides,stock,names:activeNames,local}=shelf);
   }
   await videoReady;
   if(!active()||seq!==version)return;
   if(local)say(stock?'目前顯示例會可用的桌遊。':'目前顯示內建館藏。');
   else if(stock)say(notice);
   else say('社產清單暫時無法載入，重新整理後即可管理社產。',true);
   if(stockView&&stock){
    for(const key of stockView.changes.keys()){
     if(stockView.changes.get(key)===stock.items.has(key)||overrides.get(key)?.hidden)stockView.changes.delete(key);
    }
    manage();
   }else if(linked){
    // The same deep link opens an editor for staff, a read-only detail for members.
    query=linked;linked=null;
    const selected=activeNames.find(n=>gameKey(n)===gameKey(query));
    history.replaceState(history.state,'',location.pathname);
    if(!canEdit){
     list();
     if(selected)[...q('[data-rows]').children].find(row=>row.dataset.key===gameKey(selected))
      ?.querySelector('[data-detail]')?.click();
     return;
    }
    if(get(query)?.hidden)group='removed';
    if(selected)edit(selected);
    else if(group==='removed')list();
    else edit('');
   }else{
    list();
   }
   if(notice)msg.scrollIntoView({block:'nearest'});
  }catch(e){
   if(!active()||seq!==version)return;
   problem(e);area.innerHTML='<button type="button">重新載入</button>';q('button').onclick=()=>render();
  }
 }
 function list(restore){
  stopLookup();detachStudio();
  function read(button,names){
   if(!active()||version!==seq||button.hasAttribute('aria-busy'))return;
   closeBooks();
   const top=window.scrollY;
   closeBooks=openBooks(button,names,covers,text=>say(text,true),{
    profile,
    origin:canEdit&&button.closest('.catalog-row')?()=>button.closest('.catalog-row')?.querySelector('[data-art] img'):null,
    editorParent:canEdit?area:null,
    watch(fn,signal){
     paintDetail=fn;
     signal.addEventListener('abort',()=>{
      if(paintDetail===fn)paintDetail=noop;
      if(canEdit&&active()&&version===seq&&button.isConnected&&window.scrollY!==top)
       window.scrollTo({top,behavior:'instant'});
     },{once:true});
    },
    edit:canEdit?(name,inline)=>{
     if(!active()||version!==seq)return;
     const index=[...rows.children].findIndex(r=>r.dataset.key===gameKey(name));
     say();edit(name,{index,top,fromDetail:true,inline});
    }:undefined
   });
  }
  const version=++seq;
  dirty=false;paint=noop;
  area.innerHTML=`<div class="stock-tools">
    <button type="button" data-stock-only aria-pressed="false">${icon('games')}只看社產 <span>${stock?.items.size??'—'}</span></button>
    ${canEdit?`<button type="button" data-stock-manage>${icon('list')}社產管理</button>`:''}
   </div>
   <div class="catalog-filter" role="search" aria-label="桌遊查詢">
    <div class="catalog-find">${icon('search')}<input type="search" maxlength="200" aria-label="搜尋桌遊" placeholder="搜尋桌遊名稱、別名或 BGG 編號" autocomplete="off">
    <button type="button" data-clear aria-label="清除搜尋" hidden>${icon('clear')}</button></div>
    <select aria-label="篩選桌遊"><option value="all">全部桌遊</option><option value="videos">有教學影片</option><option value="stock">社產桌遊</option><option value="custom">社團新增</option>${canEdit?'<option value="changed">已調整圖文</option><option value="removed">已移除</option>':''}</select>
    ${canEdit?`<button type="button" class="primary" data-add>${icon('plus')}新增桌遊</button>`:''}</div>
    <div class="catalog-section">
     <p data-count role="status" aria-live="polite"></p>
     <div class="view-switch" role="group" aria-label="顯示方式">
      <button type="button" data-layout="grid" aria-label="封面檢視" title="封面檢視">${icon('grid')}</button>
      <button type="button" data-layout="list" aria-label="精簡列表" title="精簡列表">${icon('list')}</button>
     </div>
    </div>
    <div data-rows></div>
    <nav class="catalog-pages" aria-label="桌遊列表分頁" hidden>
      <button type="button" data-prev aria-label="上一頁">${icon('left')}</button>
      <label><select aria-label="前往第幾頁" data-pages></select><span data-total></span></label>
      <button type="button" data-next aria-label="下一頁">${icon('right')}</button>
    </nav>
    <small class="catalog-source">複雜度由 1 到 5，數字愈高愈複雜。<br>
    <a href="https://boardgamegeek.com/wiki/page/Weight" target="_blank" rel="noopener noreferrer">BGG 社群評分</a> ·
    <a href="https://www.kaggle.com/datasets/sylvainballerini/bgg-data-full/versions/3" target="_blank" rel="noopener noreferrer">Sylvain Ballerini，2026-09-22 資料節錄與四捨五入</a> ·
    <a href="https://creativecommons.org/licenses/by-nc-sa/4.0/" target="_blank" rel="noopener noreferrer">CC BY-NC-SA 4.0</a></small>`;
  const search=q('input'),filter=q('select'),prev=q('[data-prev]'),next=q('[data-next]'),rows=q('[data-rows]');
  const pages=q('[data-pages]'),pager=q('.catalog-pages'),clear=q('[data-clear]'),count=q('[data-count]');
  const only=q('[data-stock-only]'),manager=q('[data-stock-manage]');
  if(manager)manager.disabled=!stock;
  only.disabled=filter.querySelector('[value=stock]').disabled=!stock;
  if(!canEdit&&!stock){
   only.parentElement.hidden=true;
   filter.querySelector('[value=custom]').hidden=true;
  }
  // Use the authorised set already in memory, without fetching any covers or players.
  let withLessons;
  const videoNames=()=>withLessons??=activeNames.filter(n=>hasLessonKey(gameKey(n))&&lessonFor(profile(n)));
  if(!stock&&group==='stock')group='all';
  search.value=query;filter.value=group;
  only.onclick=()=>{
   say();group=filter.value=group==='stock'?'all':'stock';page=1;
   draw();
  };
  if(canEdit)manager.onclick=()=>{
   if(!active()||!stock)return;
   say();stockView=newView();
   history.replaceState(history.state,'',location.pathname+'?view=stock');
   manage();
  };
  function layout(){
   rows.dataset.layout=view;
   for(const btn of area.querySelectorAll('.view-switch button')){
    btn.setAttribute('aria-pressed',String(btn.dataset.layout===view));
    btn.onclick=()=>{
     view=btn.dataset.layout;
     try{localStorage.setItem('bgc.catalog.view',view);}catch{ /* No persistent storage. */ }
     layout();
    };
   }
  }
  function draw(typing=false){
   if(!active()||version!==seq)return;
   only.setAttribute('aria-pressed',String(group==='stock'));
   const pool=group==='videos'?videoNames():group==='stock'?activeNames.filter(n=>stock?.items.has(gameKey(n))):canEdit&&group==='removed'?[...overrides.values()].filter(d=>d.hidden).map(d=>d.name):
    activeNames.filter(n=>group==='all'||(group==='custom'?!builtin.has(gameKey(n)):!!get(n)));
   const matches=searchNames(pool,query),last=Math.max(1,Math.ceil(matches.length/size));
   page=Math.max(1,Math.min(page,last));
   clear.hidden=!query;pager.hidden=last===1;
   if(!pager.hidden){
    prev.disabled=page<=1;next.disabled=page>=last;
    if(pages.options.length!==last){
     pages.replaceChildren();
     for(let n=1;n<=last;n++)pages.add(new Option('第 '+n+' 頁',String(n)));
    }
    pages.value=String(page);
    q('[data-total]').textContent='共 '+last+' 頁';
   }
   const first=(page-1)*size,visible=matches.slice(first,first+size);
   const label=query.trim()?'找到':group==='all'?'館藏共':filter.selectedOptions[0].textContent;
   count.innerHTML=`${esc(label)} <b>${matches.length}</b> 款${last>1?' <span>顯示 '+(first+1)+'–'+(first+visible.length)+'</span>':''}`;
   stopDial();stopDial=noop;rows.replaceChildren();
   function paintOne(node,name){
    const game=withCover(card(name),covers);
    if(node.childElementCount&&node.dataset.cover===(game.cover||''))return;
    node.innerHTML=visual(game,false);
    // Remember only the source type, never duplicate an uploaded base64 image in the DOM.
    node.dataset.cover=game.cover?.startsWith('data:')?'custom':game.cover||'';
   }
   paint=key=>{
    for(const [i,name] of visible.entries())if(!key||key===gameKey(name))
    {
     const row=rows.children[i];
     row.querySelector('[data-weight]').textContent=difficulty(name,covers);
     paintOne(row.querySelector('[data-art]'),name);
    }
   };
   for(const name of visible){
    const row=document.createElement('article'),game=profile(name),custom=!builtin.has(gameKey(name));
    const removed=!!get(name)?.hidden;
    const lesson=!removed&&lessonFor(game);
    const type=removed?'已移除':custom?'社團新增':canEdit&&get(name)?'已編輯':'';
    const subtitle=game.genre||game.english||'';
    row.className='catalog-row';
    row.dataset.key=gameKey(name);
    if(canEdit&&group==='stock'&&game.clubLabel){
     row.dataset.ribbon='';
     row.style.setProperty('--ribbon-delay',Math.min(rows.childElementCount,6)*35+'ms');
    }
    row.innerHTML=`<div data-art aria-hidden="true"></div>
     <div class="game-summary">
      ${removed?'<strong>'+esc(game.name)+'</strong>':'<button type="button" data-detail aria-haspopup="dialog" aria-label="查看「'+esc(game.name)+'」詳情"><strong>'+esc(game.name)+'</strong></button>'}
      <div class="game-meta">${game.clubLabel?'<span class="stock-tag">社產</span>':''}<span data-weight></span>${lesson?'<span data-lesson>▶ 教學 '+lesson.length+'</span>':''}${subtitle?'<span>'+esc(subtitle)+'</span>':''}${type?'<span>'+type+'</span>':''}</div>
      <p>${esc(game.intro||'尚未填寫遊戲簡介')}</p>
     </div>
     ${canEdit?`<button type="button" data-edit aria-label="${esc(game.name)} · ${removed?'復原':'編輯'}">${icon(removed?'right':'pen')}${removed?'查看並復原':'編輯'}</button>`:''}`;
    const detail=row.querySelector('[data-detail]');
    if(detail)row.onclick=e=>{
     if(e.target.closest('[data-edit]'))return;
     say();read(detail,[name]);
    };
    if(canEdit)row.querySelector('[data-edit]').onclick=()=>{
     if(active()&&version===seq){say();edit(name,{index:visible.indexOf(name),top:window.scrollY});}
    };
    rows.append(row);
   }
   if(!visible.length){
    const matching=query.trim()&&get(query.trim());
    const recover=canEdit&&group!=='removed'&&matching?.hidden;
    const text=recover?'這款桌遊已移除':query.trim()?'找不到「'+query.trim()+'」':group==='removed'?'目前沒有已移除的桌遊':'此範圍尚無桌遊';
    const compass=canEdit&&query.trim()&&!recover;
    rows.innerHTML=`<div class="catalog-empty">${compass?lostCompass():icon('games')}<strong>${esc(text)}</strong>
     ${compass?'<small>清除搜尋，或換個名稱試試。</small>':''}
     <div>${recover?'<button type="button" data-restore>查看並復原</button>':''}
     <button type="button" data-reset>查看全部桌遊</button></div></div>`;
    if(compass)stopDial=pointToClear(q('.lost-compass'),clear,typing);
    q('[data-reset]').onclick=()=>{group=filter.value='all';clear.click();};
    if(recover)q('[data-restore]').onclick=()=>edit(matching.name);
   }
   // Draw built-in art immediately. Only observe the final results when typing.
   clearTimeout(watchTimer);
   paint();
   const watch=()=>{if((canEdit||stock)&&active()&&version===seq)covers.watch(visible);};
   if(typing)watchTimer=setTimeout(watch,220);
   else watch();
  }
  search.oninput=()=>{say();query=search.value;page=1;draw(true);};
  filter.onchange=()=>{say();group=filter.value;page=1;draw();};
  clear.onclick=()=>{say();search.value=query='';page=1;draw();search.focus();};
  function turn(n){
   page=n;draw();
   rows.querySelector('button')?.focus({preventScroll:true});
   q('.catalog-section').scrollIntoView({block:'start'});
  }
  prev.onclick=()=>turn(page-1);next.onclick=()=>turn(page+1);pages.onchange=()=>turn(Number(pages.value));
  if(canEdit)q('[data-add]').onclick=()=>{say();edit('',{top:window.scrollY});};
  const requested=showRules&&new URLSearchParams(location.search).get('book');
  const selected=requested&&activeNames.find(n=>gameKey(n)===requested);
  if(selected)query=search.value=selected;
  layout();draw();
  if(showRules){
   showRules=false;
   const names=selected?[selected]:activeNames.filter(n=>hasBook(card(n)));
   if(names.length)read(search,names);
  }
  if(restore){
   (rows.children[restore.index]?.querySelector(restore.fromDetail?'[data-detail]':'[data-edit]')||q('[data-add]')).focus({preventScroll:true});
   window.scrollTo({top:restore.top,behavior:'instant'});
  }
 }
 function manage(){
  detachStudio();
  if(!canEdit||!active()||!stock)return;
  stopDial();stopLookup();clearTimeout(watchTimer);covers.watch([]);paint=noop;
  const version=++seq;
  const here=()=>active()&&seq===version;
  const state=stockView;
  const changed=state.changes;
  const selected=name=>changed.get(gameKey(name))??stock.items.has(gameKey(name));
  const delta=()=>[...changed].reduce((n,[,v])=>n+(v?1:-1),0);
  dirty=changed.size>0;
  area.innerHTML=`<section class="stock-editor" aria-labelledby="stock-h">
   <div class="edit-head"><button type="button" data-stock-back>${icon('left')}桌遊列表</button><h2 id="stock-h">社產管理</h2></div>
   <p class="stock-explain">勾選社團有的桌遊，儲存後就能在例會報名時借用。取消勾選會保留桌遊資料。</p>
   <div class="catalog-filter">
    <div class="catalog-find">${icon('search')}<input type="search" maxlength="200" aria-label="搜尋社產與其他桌遊" placeholder="輸入遊戲名稱、別名或 BGG 編號" autocomplete="off">
     <button type="button" data-clear aria-label="清除搜尋" hidden>${icon('clear')}</button></div>
    <select aria-label="社產篩選"><option value="all">全部桌遊</option><option value="owned">已勾選</option><option value="others">未勾選</option></select>
    <button type="button" data-stock-add>${icon('plus')}新增社產</button>
   </div>
   <div class="stock-actions">
    <div role="status" aria-live="polite" data-stock-count></div>
    <button type="button" class="primary" data-stock-save>儲存變更</button>
   </div>
   <div data-stock-games></div>
   <button type="button" data-stock-more>顯示更多</button>
  </section>`;
  const search=q('input'),filter=q('select'),stockList=q('[data-stock-games]'),clear=q('[data-clear]'),more=q('[data-stock-more]');
  const save=q('[data-stock-save]'),count=q('[data-stock-count]');
  search.value=state.search;filter.value=state.filter;
  let available=[],limit=36;
  function status(){
   dirty=changed.size>0;
   count.innerHTML='<b>社產 '+(stock.items.size+delta())+' 款</b><small>'+
    (dirty?changed.size+' 筆尚未儲存':'符合 '+available.length+' 款')+'</small>';
   save.disabled=!dirty;
  }
  function draw(append=false){
   if(!here())return;
   if(!append){
    stockList.replaceChildren();limit=36;
    clear.hidden=!state.search;
    const pool=activeNames.filter(n=>state.filter==='all'||(state.filter==='owned')===selected(n));
    if(!state.search)pool.sort((a,b)=>Number(selected(b))-Number(selected(a)));
    available=searchNames(pool,state.search);
   }else limit+=36;
   const first=stockList.children.length;
   for(const n of available.slice(first,limit)){
    const row=document.createElement('label'),key=gameKey(n),g=profile(n);
    const note=[g.clubLabel&&g.clubLabel!==g.name?g.clubLabel:'',g.bgg?'BGG #'+g.bgg:'',g.genre].filter(Boolean).join('　·　');
    const art=card(n);
    row.className='stock-game';
    row.innerHTML=`<input type="checkbox" ${selected(n)?'checked':''} aria-label="${esc(g.name)}">
     <span class="stock-thumb">${art.cover?'<img loading="lazy" src="'+esc(art.cover)+'" alt="">':icon('games')}</span>
     <span><strong>${esc(g.name)}</strong><small>${esc(note)}</small></span>`;
    const box=row.querySelector('input');
    box.onchange=()=>{
     if(!here()||saving)return;
     if(box.checked===stock.items.has(key))changed.delete(key);
     else changed.set(key,box.checked);
     status();
    };
    stockList.append(row);
   }
   if(!available.length){
    const empty=document.createElement('p');
    empty.className='stock-explain';
    empty.textContent=state.search?'找不到相符的桌遊。請先確認名稱，或用「新增社產」建立。':'沒有符合條件的桌遊。';
    stockList.append(empty);
   }
   more.hidden=limit>=available.length;
   status();
  }
  search.oninput=()=>{state.search=search.value;draw();};
  clear.onclick=()=>{state.search=search.value='';draw();search.focus();};
  filter.onchange=()=>{state.filter=filter.value;draw();};
  more.onclick=()=>draw(true);
  q('[data-stock-back]').onclick=()=>{
   if(!canLeave())return;
   state.changes.clear();dirty=false;say();stockView=null;
   history.replaceState(history.state,'',location.pathname);
   list();
  };
  q('[data-stock-add]').onclick=()=>{
   if(!here()||saving)return;
   say();edit('',{stock:true,top:window.scrollY});
  };
  save.onclick=async()=>{
   if(!here()||saving||!dirty)return;
   const next=new Map(stock.items);
   for(const name of activeNames){
    const key=gameKey(name);
    if(changed.get(key))next.set(key,{name,label:profile(name).name});
    else if(changed.has(key))next.delete(key);
   }
   saving=true;area.inert=true;status();say('正在儲存社產清單…');
   try{
    await saveStock(db,stock,next,here);
    if(!here())return;
    dirty=false;changed.clear();
    await savedCue(save);
    if(!here())return;
    await render('社產清單已儲存，共 '+next.size+' 款。');
   }catch(e){
    if(!here())return;
    if(e.message?.includes('其他幹部已更新社產')){
     store.clear();
     await render('其他幹部已更新社產。已載入最新清單，請確認尚未儲存的勾選後再儲存。');
    }else problem(e);
   }
   finally{area.inert=false;saving=false;if(here())status();}
  };
  draw();
 }
 function edit(name,restore){
  if(!canEdit||!active())return;
  detachStudio();
  const inline=restore?.inline,target=inline?.host||area;
  const q=selector=>target.querySelector(selector);
  dirty=false;
  clearTimeout(watchTimer);
  const version=++seq,original=name&&get(name),current=name?profile(name):{name:'',intro:'',tips:[]};
  const removed=!!original?.hidden;
  const here=()=>active()&&seq===version;
  const baseScore=defaultWeight(name),baseText=weightValue(baseScore),sourceNote=ratingSource(name);
  const defaultLabel=sourceNote?'評測':' BGG ';
  target.innerHTML=`<form class="catalog-edit">
   <div class="edit-head"><button type="button" data-cancel>${icon('left')}返回列表</button>
    <h2>${removed?'已移除的桌遊':name?'編輯桌遊':restore?.stock?'新增社產':'新增桌遊'}</h2></div>
   ${name&&!removed?'<section data-studio aria-label="規則教學影片管理"></section>':''}
   <div class="edit-content">
    <div class="cover-field">
     <div data-art></div>
     <label class="upload-action">${icon('upload')}${name?'更換封面':'選擇封面'}<input type="file" accept="image/jpeg,image/png,image/webp" aria-label="外盒正面照（選填）"></label>
     <button type="button" data-discard-cover hidden>取消選圖</button>
     <small>外盒正面照，選填<br>JPG、PNG 或 WebP<br>10 MB 以內，會自動壓縮</small>
    </div>
    <div class="catalog-fields">
     ${restore?.stock?'<p class="stock-explain"><span class="stock-tag">社產</span> 儲存後就會出現在借用清單。</p>':''}
     <label>桌遊名稱<input name="title" maxlength="200" required autocomplete="off" placeholder="輸入一款桌遊的名稱"></label>
     <div class="bgg-field">
      <label>BGG 連結或編號<input name="bgg" autocomplete="off" inputmode="url" maxlength="500" placeholder="貼上桌遊網址，或輸入 BGG 編號"></label>
      <small class="edit-meta"><a data-bgg target="_blank" rel="noopener noreferrer" hidden></a><span data-bgg-error role="status"></span></small>
      <small class="edit-meta"><span data-match role="status" aria-live="polite"></span>
       <button type="button" data-retry-match hidden>再找一次</button></small>
     </div>
     <div class="weight-form">
      <label for="weight-score">複雜度</label>
      <div><input id="weight-score" name="difficulty" inputmode="decimal" maxlength="5" autocomplete="off" placeholder="未設定" aria-describedby="weight-help">
       <span>/ 5</span><button type="button" data-reset-score>${baseText?'還原'+defaultLabel+'複雜度':'清除複雜度'}</button></div>
      <small id="weight-help">${baseText?(sourceNote?sourceNote.label+'評測 ':'BGG 複雜度 ')+baseText+'。':'尚無可確認的 BGG 複雜度。'}可填 1～5，最多兩位小數。${baseText?'清空後使用'+defaultLabel+'複雜度。':''}</small>
      <small data-score-status role="status"></small>
     </div>
     <label>桌遊簡介／玩法<textarea name="how" maxlength="650" placeholder="這款遊戲的目標是什麼？輪到玩家時可以做什麼？"></textarea></label>
     <label>實戰小技巧<textarea name="tip" maxlength="400" rows="8" placeholder="每行一則，儲存後會自動編號。" aria-describedby="tip-help"></textarea></label>
     <small id="tip-help">每行一則，最多 400 字。<span data-tip-count></span></small>
     <small>封面和複雜度會同步到例會。簡介及技巧套用到新安排的桌次。改名會保留原本的報名和選位紀錄。</small>
    </div>
   </div>
   <div class="catalog-actions">
    ${name&&!removed?'<button type="button" data-hide>移除桌遊</button>':''}
    <button class="primary" type="submit">${removed?'復原桌遊':'儲存桌遊'}</button>
   </div>
  </form>`;
  const form=q('form'),title=q('[name=title]'),how=q('[name=how]'),tip=q('[name=tip]'),file=q('.cover-field [type=file]'),save=q('[type=submit]');
  if(inline){
   form.slot='editor';
   const status=document.createElement('p');
   status.dataset.inlineStatus='';status.className='catalog-msg';status.setAttribute('role','status');
   form.prepend(status);
   // Use the same form, validation and upload controls in both entry points.
   const fields=q('.catalog-fields'),head=q('.edit-head'),cancel=q('[data-cancel]');
   fields.prepend(title.parentElement,how.parentElement,tip.parentElement,q('#tip-help'));
   fields.after(q('.cover-field'));
   cancel.textContent='取消';save.before(cancel);head.remove();
   inline.onDismiss(()=>cancel.click());
  }
  const prefill=(restore?.stock?stockView.search:query).trim();
  title.value=current.name||(!builtin.has(gameKey(prefill))&&!get(prefill)?prefill:'');
  how.value=current.intro;tip.value=current.tips.join('\n');
  const tipCount=()=>{q('[data-tip-count]').textContent=tip.value.length+' / 400';};
  tip.oninput=tipCount;tipCount();
  const bgg=q('[name=bgg]'),link=q('[data-bgg]'),error=q('[data-bgg-error]');
  bgg.value=entry.bggLink(current.bgg);
  if(name&&!removed){
   const studio=q('[data-studio]'),bggText=bgg.value;
   const mount=()=>import('./lesson-studio.mjs?v=1').then(({mountStudio})=>{
    if(!here()||!studio.isConnected)return;
    stopStudio=mountStudio(form,{
     game:current,uid,key:gameKey(name),index:lessons,live:here,
     freeze(value){
      videoBusy=value;
      for(const el of form.querySelectorAll('.edit-head,.edit-content,.catalog-actions'))el.inert=value;
     },
     selecting(value){videoSelected=value;},
     unchanged:()=>title.value.trim()===current.name&&bgg.value.trim()===bggText
    });
    if(restore?.openVideo){
     const toggle=studio.querySelector('.ls-fold');
     toggle.click();toggle.focus({preventScroll:true});
     studio.scrollIntoView({block:'nearest'});
    }
   }).catch(()=>{
    if(!here())return;
    studio.innerHTML='<button type="button">重新載入影片管理</button>';
    studio.querySelector('button').onclick=mount;
   });
   mount();
  }
  const checkBGG=()=>{
   let id=0;
   error.textContent='';bgg.setCustomValidity('');
   try{id=entry.parseBGG(bgg.value);}
   catch(e){error.textContent=e.message;bgg.setCustomValidity(e.message);}
   link.hidden=!id;
   if(id){link.href=entry.bggLink(id);link.textContent='前往 BGG #'+id+' ↗';}
   else link.removeAttribute('href');
  };
  bgg.oninput=checkBGG;checkBGG();
  const message=q('[data-match]'),again=q('[data-retry-match]');
  const waiting='輸入名稱或 BGG 編號後會自動尋找中文規則。';
  let lookup,debounce;
  stopLookup=()=>{
   clearTimeout(debounce);
   lookup?.controller.abort();
   lookup=null;
  };
  const preview=(retry=false)=>{
   if(!here()||!bgg.validity.valid||!title.value.trim())return;
   clearTimeout(debounce);
   const number=entry.parseBGG(bgg.value),label=title.value.trim();
   const key=JSON.stringify([number,label]);
   if(!retry&&key===lookup?.key)return lookup.result;
   stopLookup();
   const controller=new AbortController(),{signal}=controller;
   again.hidden=true;
   const builtinGuide=entry.verifiedGuide(name||label,number);
   if(builtinGuide){
    const source=builtinGuide.books?.[0]||builtinGuide.text;
    message.textContent='已比對「'+builtinGuide.name+'」的'+
     (source?.language==='zh-Hans'?'簡中':'繁中')+(builtinGuide.text?'網頁規則。':' PDF 規則書。');
    return;
   }
   if(validSource(number,original?.ruleSource)&&number===current.bgg){
    message.textContent='已收錄中文網頁規則。';
    return;
   }
   message.textContent='正在比對中文規則…';
   const result=(async()=>{
    const timeout=setTimeout(()=>controller.abort(),8500);
    try{
     const hit=await discover(number,label,signal);
     if(!here()||lookup?.controller!==controller)return;
     if(hit.source){
      message.textContent='已找到'+(hit.source.language==='zh-Hant'?'繁中':'簡中')+
       '網頁規則，儲存時一併連結 BGG #'+hit.number+'。';
      return hit;
     }
     message.textContent=hit.ambiguous?'有多個可能版本，請確認 BGG 編號。仍可先儲存。':
      '暫時找不到可確認的中文規則，仍可儲存桌遊。';
     again.hidden=false;
    }catch{
     if(here()&&lookup?.controller===controller){
      message.textContent='規則目錄暫時無法連線，仍可儲存桌遊。';
      again.hidden=false;
     }
    }finally{clearTimeout(timeout);}
   })();
   lookup={controller,key,result};
   return result;
  };
  function changed(){
   stopLookup();again.hidden=true;message.textContent=waiting;
   debounce=setTimeout(()=>preview(),700);
  }
  for(const field of [title,bgg]){
   field.addEventListener('input',changed);
   field.addEventListener('change',()=>preview());
  }
  again.onclick=()=>preview(true);
  if(title.value)preview();else message.textContent=waiting;
  let image=null,working=false,turn=0;
  const discard=q('[data-discard-cover]');
  const score=q('[name=difficulty]'),resetScore=q('[data-reset-score]'),scoreState=q('[data-score-status]');
  let scoreTouched=false,scoreRev=0;
  score.oninput=()=>{
   scoreTouched=true;score.setCustomValidity('');
   scoreState.textContent='';
  };
  resetScore.onclick=()=>{
   score.value=baseText;score.dispatchEvent(new Event('input',{bubbles:true}));score.focus();
  };
  paint=()=>{
   if(!here())return;
   const source=name?covers.get(name):null;
   const ready=!name||!!source?.ready;
   score.disabled=resetScore.disabled=!ready;
   if(!scoreTouched){
    score.value=weightValue(source?.weight100??baseScore);scoreRev=source?.rev||0;
    scoreState.textContent=ready?'':source?.failed?'無法讀取共用複雜度，請返回列表後重試。':'正在讀取複雜度…';
   }else if(name&&source?.rev!==scoreRev)scoreState.textContent='共用資料已更新，請重新開啟桌遊。';
   const view=name?withCover(card(name),covers):{name:title.value};
   if(image)Object.assign(view,{cover:image.data,kind:'封面預覽'});
   q('[data-art]').innerHTML=visual(view,false);
   discard.hidden=!image;
  };
  covers.watch([name]);paint();
  form.oninput=e=>{if(!e.target.closest('[data-studio]'))dirty=true;};
  if(!name)title.oninput=()=>paint();
  q('[data-cancel]').onclick=()=>{
   if(!canLeave())return;
   stopDial();stopLookup();say();
   if(inline)closeBooks();
   if(restore?.stock){manage();window.scrollTo({top:restore.top,behavior:'instant'});}
   else list(restore);
  };
  discard.onclick=()=>{file.value='';image=null;paint();say();};
  file.onchange=async()=>{
   const f=file.files[0],token=++turn;
   image=null;paint();
   if(!f){working=save.disabled=false;say();return;}
   const old=name&&covers.get(name);
   if(name&&!old?.ready){say('請等共用封面載入後再選圖。',true);file.value='';return;}
   const rev=old?.rev||0;
   working=save.disabled=true;say('正在壓縮圖片…');
   try{
    const data=await thumbnail(f,true);
    if(here()&&token===turn){image={data,rev};paint();say('已壓縮封面，儲存後套用。');}
   }catch(e){if(here()&&token===turn){file.value='';problem(e);}}
   finally{if(here()&&token===turn)working=save.disabled=false;}
  };
  async function submit(hide){
   if(saving||working||videoBusy||!here())return;
   if(videoSelected&&!confirm('目前選取的影片尚未上架。確定要清除選檔，只儲存桌遊資料？'))return;
   try{
    const label=hide?current.name:customTitle(title.value);
    const titleText=name||label,old=get(titleText);
    const number=hide?current.bgg:entry.parseBGG(bgg.value);
    const changes={};
    if(label!==titleText)changes.displayName=label;
    if(number!==(weightId(titleText)||0)||original?.ruleSource&&number===current.bgg)changes.bggId=number;
    if(original?.ruleSource&&number===current.bgg)changes.ruleSource=original.ruleSource;
    if(!hide&&(!name||label!==current.name)){
     const taken=gameKey(label);
     if((taken!==gameKey(titleText)&&(builtin.has(taken)||overrides.has(taken)))||
       [...overrides.values()].some(r=>r.displayName&&gameKey(r.name)!==gameKey(titleText)&&gameKey(r.displayName)===taken)){
      title.focus();throw Error('這個名稱已對應其他桌遊，請改用另一個名稱。');
     }
    }
    if(!name&&(old||builtin.has(gameKey(titleText)))){
     say(old?.hidden?'這款遊戲已移除。請從「已移除」清單復原。':'桌遊庫中已有這款遊戲，請搜尋後編輯。',true);
     title.focus();return;
    }
    if(!stock&&(hide||restore?.stock||name&&label!==current.name))
     throw Error('請先重新載入社產清單，避免清單與桌遊資料不同步。');
    const owned=stock?.items.has(gameKey(titleText));
    if(hide&&!confirm('確定從桌遊列表移除「'+name+'」？'+(owned?'也會從社產清單移除。':'')+'已排定的桌次會保留，之後可以復原。'))return;
    if(hide&&dirty&&!confirm('移除將放棄這次未儲存的圖文修改。確定繼續？'))return;
    let rating=null;
    if(!hide&&scoreTouched){
     let value;
     try{value=parseWeight(score.value);}
     catch(e){score.focus();score.setCustomValidity(e.message);score.reportValidity();throw e;}
     if(value===baseScore)value=null;
     const remote=name?covers.get(name):null;
     if(name&&(!remote?.ready||remote.rev!==scoreRev))throw Error('共用資料已更新，請重新開啟桌遊。');
     if(value!==(remote?.weight100??null))rating={value,rev:scoreRev};
    }
    saving=true;form.inert=true;save.disabled=true;
    if(!hide&&!changes.ruleSource){
     const matched=await preview();
     if(!here())return;
     if(matched){changes.bggId=matched.number;changes.ruleSource=matched.source;}
    }
    say('正在儲存…');
    let stockChange=name&&(hide||label!==current.name)?{before:stock,items:null}:null;
    if(restore?.stock||owned&&(hide||label!==current.name)){
     const items=new Map(stock.items),key=gameKey(titleText);
     if(hide)items.delete(key);
     else items.set(key,{name:titleText,label});
     stockChange={before:stock,items};
    }
    await store.save({name:titleText,original,hidden:hide,saveDefault:true,rating,stockChange,image:hide?null:image,
      profile:changes,how:hide?original?.how??current.intro:how.value.trim(),
      tip:hide?original?.tip??current.tips.join('\n'):entry.tipLines(tip.value).join('\n')},here);
    if(!here())return;
    dirty=false;
    if(!hide)await savedCue(save);
    if(!here())return;
    if(inline)closeBooks();
    if(restore?.stock){stockView.filter='owned';stockView.search=label;}
    else if(!name||removed||label!==current.name){group='all';query=label;page=1;}
    stopLookup();
    await render((restore?.stock?'已新增社產':hide?'已移除':removed?'已復原':'已儲存')+'「'+label+'」。'+
     (!hide&&changes.ruleSource?'已連結中文規則。':!hide&&!again.hidden?'尚未連結規則，可稍後從編輯頁再查。':''));
    if(!name&&active()&&activeNames.some(n=>gameKey(n)===gameKey(titleText))){
     const addVideo=document.createElement('button'),resultSeq=seq;
     addVideo.type='button';addVideo.textContent='上傳規則影片';
     addVideo.onclick=()=>{
      if(!active()||resultSeq!==seq)return;
      say();edit(titleText,{openVideo:true,stock:!!restore?.stock,top:window.scrollY});
     };
     msg.append(' ',addVideo);
    }
   }catch(e){if(here())problem(e);}
   finally{saving=false;form.inert=false;save.disabled=false;}
  }
  if(q('[data-hide]'))q('[data-hide]').onclick=()=>submit(true);
  form.onsubmit=e=>{e.preventDefault();submit(false);};
  if(inline){
   title.focus({preventScroll:true});
   if(title.getBoundingClientRect().bottom>innerHeight-30)title.scrollIntoView({block:'center'});
   expandFields([[title,inline.title],[how,inline.intro],[tip,inline.tips]]);
  }else{
   form.scrollIntoView({block:'start'});
   if(!name){title.focus({preventScroll:true});title.select();}
  }
 }
 render();
 return ()=>{live=false;seq++;detachStudio();lessons.close();stopDial();stopLookup();closeBooks();clearTimeout(watchTimer);covers.close();window.removeEventListener('beforeunload',beforeUnload);};
}
