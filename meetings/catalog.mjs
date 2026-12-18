import {watchStaff} from '../officer-center/role.mjs';
import {gameNames,identify,filterTitles,card} from './library.mjs?v=rank2';
import {visual,esc} from './game-view.mjs?v=rank2';
import {gameKey,customTitle} from './planning.mjs?v=planner1';
import {gameCatalog,isCustom} from './plan-store.mjs?v=planner1';
import {createCoverStore,withCover} from './cover-store.mjs?v=rank2';
import {thumbnail} from './table-info.mjs?v=games1';
import {createCoverPanel} from './cover-panel.mjs?v=planner1';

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
 let query='',group='all',page=1,route=location.hash;
 const active=()=>live&&root.isConnected&&firebase.auth().currentUser?.uid===uid;
 const covers=createCoverStore(db,active,key=>paint(key));
 root.innerHTML=`<nav class="round-tabs" aria-label="桌遊資料庫">
  <a href="#list">桌遊列表</a><a href="#covers">桌遊封面管理</a></nav>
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
  paint=noop;covers.watch([]);area.replaceChildren();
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
  if(supplied&&!get(supplied)?.hidden){
   try{panel.open(customTitle(supplied));}catch{say('請搜尋桌遊後再選擇封面。',true);}
  }
 }
 function list(){
  const version=++seq;
  dirty=false;paint=noop;
  area.innerHTML=`<div class="catalog-filter">
    <label>搜尋桌遊<input type="search" maxlength="200" placeholder="中英文名稱、別名或 BGG 編號" autocomplete="off"></label>
    <label>範圍<select><option value="all">全部桌遊</option><option value="custom">社團新增</option><option value="changed">已調整圖文</option><option value="removed">已移除</option></select></label>
    <button type="button" class="primary" data-add>＋ 新增桌遊</button></div>
    <div class="catalog-section"><p data-count role="status"></p>
    <div class="catalog-actions"><button type="button" data-prev>上一頁</button>
    <span data-pages></span><button type="button" data-next>下一頁</button></div></div>
    <div data-rows></div>`;
  const search=q('input'),filter=q('select'),prev=q('[data-prev]'),next=q('[data-next]'),rows=q('[data-rows]');
  search.value=query;filter.value=group;
  function draw(){
   if(!active()||version!==seq)return;
   const pool=group==='removed'?[...overrides.values()].filter(d=>d.hidden).map(d=>d.name):
    activeNames.filter(n=>group==='all'||(group==='custom'?!builtin.has(gameKey(n)):!!get(n)));
   const matches=filterTitles(pool,query),pages=Math.max(1,Math.ceil(matches.length/size));
   page=Math.max(1,Math.min(page,pages));
   prev.disabled=page<=1;next.disabled=page>=pages;
   q('[data-pages]').textContent=page+' / '+pages;
   q('[data-count]').textContent='共 '+activeNames.length+' 款 · 符合 '+matches.length+' 款';
   const visible=matches.slice((page-1)*size,page*size);
   rows.replaceChildren();
   paint=key=>{
    for(const [i,name] of visible.entries())if(!key||key===gameKey(name))
     rows.children[i].firstElementChild.innerHTML=visual(withCover(card(name),covers),false);
   };
   for(const name of visible){
    const row=document.createElement('div'),game=info(name),custom=!builtin.has(gameKey(name));
    const type=get(name)?.hidden?'已移除':custom?'社團新增':get(name)?'社團編輯':'內建';
    const label=type+(game.bgg?' · BGG #'+game.bgg:'');
    row.className='catalog-row';
    row.innerHTML=`<div></div><div><strong>${esc(name)}</strong><small>${esc(label)}</small>
     <p>${esc(game.how||'尚無簡介')}</p></div><button type="button" aria-label="${esc(name)} · 編輯">${get(name)?.hidden?'查看':'編輯'}</button>`;
    row.querySelector('button').onclick=()=>{say();edit(name);};
    rows.append(row);
   }
   if(!visible.length)rows.textContent=group==='removed'?'沒有符合的已移除桌遊。':'找不到符合的桌遊。可調整關鍵字或新增一款。';
   covers.watch(visible);paint();
  }
  search.oninput=()=>{say();query=search.value;page=1;draw();};
  filter.onchange=()=>{say();group=filter.value;page=1;draw();};
  prev.onclick=()=>{page--;draw();};next.onclick=()=>{page++;draw();};
  q('[data-add]').onclick=()=>{say();edit('');};
  draw();
 }
 function edit(name){
  const version=++seq,original=name&&get(name),current=name?info(name):{how:'',tip:''};
  const removed=!!original?.hidden;
  const here=()=>active()&&seq===version;
  area.innerHTML=`<form class="catalog-edit">
   <h2>${removed?'已移除的桌遊':name?'編輯桌遊':'新增桌遊'}</h2>
   <label>桌遊名稱<input name="title" maxlength="200" required autocomplete="off" ${name?'readonly':''} placeholder="一款桌遊一筆資料"></label>
   <div class="cover-field"><label>外盒正面照（選填）<input type="file" accept="image/jpeg,image/png,image/webp">
    <small>JPG、PNG 或 WebP，最大 10 MB。儲存前會自動壓縮。若未選擇圖片，會保留原封面。</small></label>
    <div data-art></div></div>
   <label>桌遊簡介／玩法<textarea name="how" maxlength="650" placeholder="這款遊戲要做什麼、怎麼玩？"></textarea></label>
   <label>入門攻略<textarea name="tip" maxlength="400" placeholder="給第一次玩的社員幾個建議"></textarea></label>
   <small>共用封面會同步到各場例會。簡介與攻略會套用到新排的桌次，保留原場次已編寫的說明。</small>
   <div class="catalog-actions">
    ${name&&!removed?'<button type="button" data-hide>移除桌遊</button>':''}
    <button type="button" data-cancel>返回列表</button>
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
  q('[data-cancel]').onclick=()=>{if(canLeave()){say();list();}};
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
 return ()=>{live=false;seq++;covers.close();window.removeEventListener('hashchange',changed);window.removeEventListener('beforeunload',beforeUnload);};
}
