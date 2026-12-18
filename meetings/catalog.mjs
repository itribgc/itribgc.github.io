import {watchStaff} from '../officer-center/role.mjs';
import {catalogueMatches} from './catalog-search.mjs?v=shelf1';
import {gameNames,card} from './library.mjs?v=rank2';
import {visual,esc} from './game-view.mjs?v=rank2';
import {gameKey,customTitle} from './planning.mjs?v=planner1';
import {gameCatalog,isCustom} from './plan-store.mjs?v=planner1';
import {createCoverStore,withCover} from './cover-store.mjs?v=rank2';
import {thumbnail} from './table-info.mjs?v=games1';
import {createCoverPanel} from './cover-panel.mjs?v=shelf1';

const glyphs={
 games:'<path d="m4 7 2-4 9 2m-9 4L3 8l-2 9 3 1"/><rect x="7" y="6" width="14" height="15" rx="3"/><path d="m14 10-3 4 3 3.5 3-3.5Z"/>',
 image:'<rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="9" cy="9" r="1.6"/><path d="m4 17 4-4 3 3 5-6 5 6"/>',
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

const root=document.querySelector('#meeting-app[data-page=library]');
const db=firebase.firestore(),size=12;
const builtin=new Map(gameNames.map(name=>[gameKey(name),name]));
const denied='桌遊資料庫僅開放幹部與管理員使用。';
const noop=()=>{};
let off=noop,stop=noop;
firebase.auth().onAuthStateChanged(user=>{
 off();stop();root.textContent=denied;
 off=watchStaff(db,user,staff=>{
  stop();stop=noop;root.textContent=denied;
  if(staff&&user?.uid===firebase.auth().currentUser?.uid)stop=catalogue(user.uid);
 });
});

function catalogue(uid){
 const store=gameCatalog(db);
 let live=true,seq=0,overrides,activeNames=[],paint=noop,dirty=false,saving=false;
 let query='',group='all',page=1,route=location.hash,view='grid',watchTimer;
 try{if(localStorage.getItem('bgc.catalog.view')==='list')view='list';}catch{ /* This tab will still remember the choice. */ }
 const active=()=>live&&root.isConnected&&firebase.auth().currentUser?.uid===uid;
 const covers=createCoverStore(db,active,key=>paint(key));
 root.innerHTML=`<nav class="round-tabs" aria-label="桌遊資料庫">
  <a href="#list">${icon('games')}桌遊列表</a><a href="#covers">${icon('image')}桌遊封面管理</a></nav>
  <p class="catalog-msg" role="status" aria-live="polite"></p><div data-shelf></div>`;
 const area=root.querySelector('[data-shelf]'),msg=root.querySelector('.catalog-msg');
 const q=s=>area.querySelector(s);
 function say(text='',error=false){
  msg.classList.toggle('form-error',error);msg.textContent=text;
  if(error)msg.scrollIntoView({block:'nearest'});
 }
 const problem=e=>say(e.code?'無法讀寫桌遊庫，請確認幹部身分與網路後重試。':e.message,true);
 function get(name){return overrides.get(gameKey(name));}
 function info(name){
  const record=get(name),base=card(name);
  return {...base,how:record?.how??base.how??'',tip:record?.tip??base.tip??''};
 }
 const canLeave=()=>!saving&&(!dirty||confirm('放棄尚未儲存的桌遊變更？'));
 function changed(){
  if(!active())return;
  if(!canLeave()){history.replaceState(null,'',location.pathname+location.search+route);return;}
  dirty=false;route=location.hash;render();
 }
 function beforeUnload(e){if(dirty||saving){e.preventDefault();e.returnValue='';}}
 window.addEventListener('hashchange',changed);
 window.addEventListener('beforeunload',beforeUnload);
 async function render(notice=''){
  const version=++seq,coverMode=route==='#covers';
  clearTimeout(watchTimer);paint=noop;covers.watch([]);area.replaceChildren();
  for(const a of root.querySelectorAll('.round-tabs a')){
   if(a.hash===(coverMode?'#covers':'#list'))a.setAttribute('aria-current','page');
   else a.removeAttribute('aria-current');
  }
  say('正在整理桌遊列表…');
  try{
   overrides=await store.records();
   activeNames=await store.search();
   if(!active()||seq!==version)return;
   say(notice);
   if(coverMode)showCovers();else list();
   if(notice)msg.scrollIntoView({block:'nearest'});
  }catch(e){
   if(!active()||seq!==version)return;
   problem(e);area.innerHTML='<button type="button">重新載入</button>';q('button').onclick=()=>render();
  }
 }
 function showCovers(){
  const supplied=new URLSearchParams(location.search).get('game');
  const source={...covers,async save(name,data,rev){
   const original=get(name);
   if(original?.hidden)throw Error('這款遊戲已移除，請先在桌遊列表復原。');
   if(!original&&isCustom(name)){
    await store.save({name:customTitle(name),how:'',tip:'',saveDefault:true,image:{data,rev}},active);
    overrides=await store.records();
   }else await covers.save(name,data,rev);
   dirty=false;
  }};
  const panel=createCoverPanel(source,()=>{dirty=false;covers.watch([panel.name]);},activeNames);
  area.replaceChildren(panel.el);panel.el.open=true;
  paint=panel.draw;
  const file=q('[type=file]');
  file.addEventListener('change',()=>{dirty=!!file.files.length;});
  if(!supplied&&query){
   const box=q('[data-cover-search]');box.value=query;box.dispatchEvent(new Event('input'));
  }
  if(supplied&&!get(supplied)?.hidden){
   try{panel.open(customTitle(supplied));}catch{say('請搜尋桌遊後再選擇封面。',true);}
  }
 }
 function list(restore){
  const version=++seq;
  dirty=false;paint=noop;
  area.innerHTML=`<div class="catalog-filter" role="search" aria-label="桌遊查詢">
    <div class="catalog-find">${icon('search')}<input type="search" maxlength="200" aria-label="搜尋桌遊" placeholder="搜尋桌遊名稱、別名或 BGG 編號" autocomplete="off">
    <button type="button" data-clear aria-label="清除搜尋" hidden>${icon('clear')}</button></div>
    <select aria-label="篩選桌遊"><option value="all">全部桌遊</option><option value="custom">社團新增</option><option value="changed">已調整圖文</option><option value="removed">已移除</option></select>
    <button type="button" class="primary" data-add>${icon('plus')}新增桌遊</button></div>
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
    </nav>`;
  const search=q('input'),filter=q('select'),prev=q('[data-prev]'),next=q('[data-next]'),rows=q('[data-rows]');
  const pages=q('[data-pages]'),pager=q('.catalog-pages'),clear=q('[data-clear]'),count=q('[data-count]');
  search.value=query;filter.value=group;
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
   const pool=group==='removed'?[...overrides.values()].filter(d=>d.hidden).map(d=>d.name):
    activeNames.filter(n=>group==='all'||(group==='custom'?!builtin.has(gameKey(n)):!!get(n)));
   const matches=catalogueMatches(pool,query),last=Math.max(1,Math.ceil(matches.length/size));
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
   rows.replaceChildren();
   function paintOne(node,name){
    const game=withCover(card(name),covers);
    if(node.childElementCount&&node.dataset.cover===(game.cover||''))return;
    node.innerHTML=visual(game,false);
    // Remember only the source type, never duplicate an uploaded base64 image in the DOM.
    node.dataset.cover=game.cover?.startsWith('data:')?'custom':game.cover||'';
   }
   paint=key=>{
    for(const [i,name] of visible.entries())if(!key||key===gameKey(name))
     paintOne(rows.children[i].querySelector('[data-art]'),name);
   };
   for(const name of visible){
    const row=document.createElement('div'),game=info(name),custom=!builtin.has(gameKey(name));
    const removed=!!get(name)?.hidden;
    const type=removed?'已移除':custom?'社團新增':get(name)?'已編輯':'';
    const subtitle=game.genre||game.english||'';
    row.className='catalog-row';
    row.innerHTML=`<div data-art aria-hidden="true"></div>
     <div class="game-summary"><strong>${esc(name)}</strong>
      <div class="game-meta">${subtitle?'<span>'+esc(subtitle)+'</span>':''}${type?'<span>'+type+'</span>':''}</div>
      <p>${esc(game.how||'尚未填寫遊戲簡介')}</p>
     </div>
     <button type="button" aria-label="${esc(name)} · ${removed?'查看':'編輯'}">${icon(removed?'right':'pen')}${removed?'查看':'編輯'}</button>`;
    row.querySelector('button').onclick=()=>{say();edit(name,{index:visible.indexOf(name),top:window.scrollY});};
    rows.append(row);
   }
   if(!visible.length){
    const matching=query.trim()&&get(query.trim());
    const recover=group!=='removed'&&matching?.hidden;
    const text=recover?'這款桌遊已移除':query.trim()?'找不到「'+query.trim()+'」':group==='removed'?'目前沒有已移除的桌遊':'此範圍尚無桌遊';
    rows.innerHTML=`<div class="catalog-empty">${icon('games')}<strong>${esc(text)}</strong>
     <div>${recover?'<button type="button" data-restore>查看並復原</button>':''}
     <button type="button" data-reset>查看全部桌遊</button></div></div>`;
    q('[data-reset]').onclick=()=>{group=filter.value='all';clear.click();};
    if(recover)q('[data-restore]').onclick=()=>edit(matching.name);
   }
   // Draw built-in art immediately. Only observe the final results when typing.
   clearTimeout(watchTimer);
   paint();
   const watch=()=>{if(active()&&version===seq)covers.watch(visible);};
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
  q('[data-add]').onclick=()=>{say();edit('',{top:window.scrollY});};
  layout();draw();
  if(restore){
   (rows.children[restore.index]?.querySelector('button')||q('[data-add]')).focus({preventScroll:true});
   window.scrollTo({top:restore.top,behavior:'instant'});
  }
 }
 function edit(name,restore){
  clearTimeout(watchTimer);
  const version=++seq,original=name&&get(name),current=name?info(name):{how:'',tip:''};
  const removed=!!original?.hidden;
  const here=()=>active()&&seq===version;
  area.innerHTML=`<form class="catalog-edit">
   <div class="edit-head"><button type="button" data-cancel>${icon('left')}返回列表</button>
    <h2>${removed?'已移除的桌遊':name?'編輯桌遊':'新增桌遊'}</h2></div>
   <div class="edit-content">
    <div class="cover-field">
     <div data-art></div>
     <label class="upload-action">${icon('upload')}${name?'更換封面':'選擇封面'}<input type="file" accept="image/jpeg,image/png,image/webp" aria-label="外盒正面照（選填）"></label>
     <small>外盒正面照，選填<br>JPG、PNG 或 WebP<br>10 MB 以內，會自動壓縮</small>
    </div>
    <div class="catalog-fields">
     <label>桌遊名稱<input name="title" maxlength="200" required autocomplete="off" ${name?'readonly':''} placeholder="輸入一款桌遊的名稱"></label>
     ${current.english||current.bgg?'<small class="edit-meta">'+esc([current.english,current.bgg&&'BGG #'+current.bgg].filter(Boolean).join(' · '))+'</small>':''}
     <label>桌遊簡介／玩法<textarea name="how" maxlength="650" placeholder="這款遊戲的目標是什麼？輪到玩家時可以做什麼？"></textarea></label>
     <label>入門攻略<textarea name="tip" maxlength="400" placeholder="給初次遊玩的社員幾個建議"></textarea></label>
     <small>更換封面會同步到各場例會。簡介與攻略只套用到新安排的桌次。</small>
    </div>
   </div>
   <div class="catalog-actions">
    ${name&&!removed?'<button type="button" data-hide>移除桌遊</button>':''}
    <button class="primary" type="submit">${removed?'復原桌遊':'儲存桌遊'}</button>
   </div>
  </form>`;
  const form=q('form'),title=q('[name=title]'),how=q('[name=how]'),tip=q('[name=tip]'),file=q('[type=file]'),save=q('[type=submit]');
  title.value=name||query.trim();how.value=current.how;tip.value=current.tip;
  let image=null,working=false,turn=0;
  paint=()=>{
   if(!here())return;
   const view=withCover(card(name||title.value),covers);
   if(image)Object.assign(view,{cover:image.data,kind:'封面預覽'});
   q('[data-art]').innerHTML=visual(view,false);
  };
  covers.watch([name]);paint();
  form.oninput=()=>{dirty=true;};
  q('[data-cancel]').onclick=()=>{if(canLeave()){say();list(restore);}};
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
   if(saving||working||!here())return;
   try{
    const titleText=name||customTitle(title.value),old=get(titleText);
    if(!name&&(old||builtin.has(gameKey(titleText)))){
     say(old?.hidden?'這款遊戲已移除。請從「已移除」清單復原。':'桌遊庫中已有這款遊戲，請搜尋後編輯。',true);
     title.focus();return;
    }
    if(hide&&!confirm('確定從桌遊列表移除「'+name+'」？已排定的桌次會保留，之後可以復原。'))return;
    if(hide&&dirty&&!confirm('移除將放棄這次未儲存的圖文修改。確定繼續？'))return;
    saving=true;form.inert=true;save.disabled=true;say('正在儲存…');
    await store.save({name:titleText,original,hidden:hide,saveDefault:true,image:hide?null:image,
      how:hide?current.how:how.value.trim(),tip:hide?current.tip:tip.value.trim()},here);
    if(!here())return;
    dirty=false;
    if(!name||removed){group='all';query=titleText;page=1;}
    await render((hide?'已移除':removed?'已復原':'已儲存')+'「'+titleText+'」。');
   }catch(e){if(here())problem(e);}
   finally{saving=false;form.inert=false;save.disabled=false;}
  }
  if(q('[data-hide]'))q('[data-hide]').onclick=()=>submit(true);
  form.onsubmit=e=>{e.preventDefault();submit(false);};
  form.scrollIntoView({block:'start'});
  if(!name){title.focus({preventScroll:true});title.select();}
 }
 render();
 return ()=>{live=false;seq++;clearTimeout(watchTimer);covers.close();window.removeEventListener('hashchange',changed);window.removeEventListener('beforeunload',beforeUnload);};
}
