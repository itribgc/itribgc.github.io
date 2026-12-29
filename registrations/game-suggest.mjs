import {attachDefaults,gameInfo} from './plan-defaults.mjs?v=ab1';
import {gameSegments,gameNames,titleLimit} from './survey.mjs?v=tw2';
import {listedNames as builtins,identify} from '../meetings/library.mjs?v=tw2';
import {catalogueMatches,editionBase,editionKey,matchedTitle} from '../meetings/catalog-search.mjs?v=ops1';
import {indexedTitles} from '../meetings/title-index.mjs?v=ops1';
import {coverId,isCover} from '../meetings/cover-store.mjs?v=ops1';
import {readStock,stockMatches,stockKey} from '../meetings/club-stock.mjs?v=ops1';
export {matchedTitle};

const node=(kind,text='')=>Object.assign(document.createElement(kind),{textContent:text});
// Animate only a thumbnail the search already loaded. The form's own preview
// remains the source of truth, including alternate spellings and editions.
function collectGame(area,name,cover,from){
 const preview=document.getElementById(area.getAttribute('aria-describedby'));
 if(!preview||!preview.animate||matchMedia('(prefers-reduced-motion: reduce)').matches)return;
 const chip=[...preview.querySelectorAll('span')].find(span=>span.textContent===name);
 if(!chip)return;
 const to=chip.getBoundingClientRect();
 if(!to.width||to.bottom<0||to.top>innerHeight)return;
 const flight=from?.width&&cover.naturalWidth&&!cover.hidden;
 if(flight){
  // The results have already been detached, so reuse the original img.
  const x=to.left+(to.width-from.width)/2-from.left,y=to.top+(to.height-from.height)/2-from.top;
  cover.className='survey-collected-art';
  Object.assign(cover.style,{left:from.left+'px',top:from.top+'px',width:from.width+'px',height:from.height+'px'});
  cover.setAttribute('aria-hidden','true');
  document.body.append(cover);
  const move=cover.animate([
   {transform:'none',opacity:1},
   {transform:'translate('+x*.54+'px,'+(y*.54-14)+'px) rotate(-8deg) scale(1.1)',opacity:1,offset:.5},
   {transform:'translate('+x+'px,'+y+'px) rotate(4deg) scale(.46)',opacity:0}
  ],{duration:330,easing:'cubic-bezier(.2,.68,.36,1)'});
  const remove=()=>cover.remove();
  move.finished.then(remove,remove);
 }
 chip.animate([{transform:'scale(1)'},{transform:'scale(1.06)',boxShadow:'0 0 0 2px #d5a545'},{transform:'scale(1)'}],
  {duration:290,delay:flight?220:0,easing:'ease-out'});
}
export function currentGame(value,cursor){
 return gameSegments(value).find(segment=>cursor<=segment.end);
}
export function replaceGame(value,{start,end},name){
 // Keep separators inside one title intact in both the member form and the
 // server-side frozen offer list (e.g. an English subtitle with a comma).
 const safe=/[;；、,，\r\n/／+＋|｜]/.test(name)||gameNames(name).length!==1?'《'+name+'》':name;
 const before=value.slice(0,start),after=value.slice(end);
 return {text:before+safe+after,cursor:before.length+safe.length};
}
export function attachSuggestions(host,{db,staff,active,reference}){
 const live=()=>host.isConnected&&active();
 const images=new Map(),titlesById=new Map();
 let visible,records;
 const resolve=value=>{
  const title=matchedTitle(value)||titlesById.get(identify(value).id);
  return title&&(!visible||visible.has(identify(title).id))?title:undefined;
 };
 const read=name=>gameInfo(name,records?.get(identify(name).id));
 const refresh=Array.from(host.querySelectorAll('.survey-plan'),group=>attachDefaults(group,resolve,read));
 let pending;
 async function library(){
  if(!pending)pending=(async()=>{
   if(reference)return reference.titles();
   if(!staff)return indexedTitles(db,live);
   const {gameCatalog}=await import('../meetings/plan-store.mjs?v=hosts3');
   if(!live())return;
   const catalog=gameCatalog(db),overrides=await catalog.records();
   return {titles:await catalog.search(),overrides};
  })().then(data=>{
   if(!live()||!data)return;
   records=data.overrides instanceof Map?data.overrides:null;
   visible=new Set();
   for(const name of data.titles){
    const key=identify(name).id;
    visible.add(key);
    if(records?.has(key))titlesById.set(key,name);
   }
   for(const update of refresh)update();
   return data;
  }).catch(()=>{pending=null;return {titles:builtins,overrides:new Set(),offline:true};});
  return pending;
 }
 // Static box art needs no Firestore read. Ask only for visible overrides
 // and coalesce requests across the six fields of this form.
 function thumbnail(name){
  if(reference)return Promise.resolve(null);
  const key=identify(name).id;
  if(!images.has(key))images.set(key,(async()=>{
   const id=await coverId(name);
   if(!live())return;
   const snap=await db.collection('meetingGameCovers').doc(id).get({source:'server'});
   const image=snap.data()?.image;
   return isCover(image)?image:null;
  })().catch(()=>null));
  return images.get(key);
 }
 for(const area of host.querySelectorAll('.survey-plan textarea')){
  const club=area.name.endsWith('-club');
  let inventory=null,artWatcher=null;
  area.dispatchEvent(new Event('catalog-ready'));
  const box=node('div'),list=node('div'),note=node('small');
  box.hidden=true;box.className='survey-lookup';
  list.id=area.name+'-matches';list.setAttribute('role','listbox');
  list.setAttribute('aria-label',club?'社產桌遊':'符合的桌遊');
  note.setAttribute('role','status');
  box.append(list,note);
  area.closest('label').after(box);
  area.autocomplete='off';
  area.setAttribute('aria-autocomplete','list');
  area.setAttribute('aria-controls',list.id);
  area.setAttribute('aria-expanded','false');
  let version=0,timer,artTimer,highlight=-1,composing=false,choosing=false;
  function close(){
   ++version;clearTimeout(timer);clearTimeout(artTimer);
   artWatcher?.disconnect();artWatcher=null;
   area.removeAttribute('aria-activedescendant');
   area.setAttribute('aria-expanded','false');
   box.hidden=true;highlight=-1;list.replaceChildren();
  }
  function suggest(){
   close();
   if(!live()||area!==document.activeElement||composing||area.matches(':disabled'))return;
   const segment=currentGame(area.value,area.selectionStart);
   if(!segment||(!club&&!segment.value)||area.selectionEnd>segment.end)return;
   const query=segment.value,seq=version;
   const valid=()=>version===seq&&live()&&!area.matches(':disabled');
   function pick(name,cover){
    if(!valid())return;
    const {text,cursor}=replaceGame(area.value,segment,name);
    if(text.length>titleLimit){note.textContent='超過 '+titleLimit+' 字，請先縮短其他內容。';return;}
    const from=staff?cover.getBoundingClientRect():null;
    area.focus({preventScroll:true});
    area.value=text;area.setSelectionRange(cursor,cursor);
    area.dispatchEvent(new Event('input',{bubbles:true}));
    close();inventory=null;
    if(staff&&live())collectGame(area,name,cover,from);
   }
   function render({titles,overrides,offline,items}){
    if(!valid())return;
    const results=club?stockMatches(items,query):catalogueMatches(titles,query).slice(0,5);
    const base=editionBase(query),sameEdition=results.some(n=>editionKey(n)===editionKey(query));
    if(!results.length)note.textContent='找不到相符的桌遊，會保留你填寫的名稱。';
    else if(base&&!sameEdition)note.textContent='未找到這個版本。保留原輸入即可註明版本，選下方遊戲會改用該名稱。';
    else note.textContent='點選桌遊或保留原輸入，多款請用分號隔開。';
    if(offline)note.textContent='目前只顯示內建桌遊，仍可直接輸入。';
    if(club){
     note.textContent=!items.size?'目前沒有可借用的社產。':!results.length?'沒有相符的社產，請換個名稱搜尋。':
      '社產 '+results.length+' 款，點選加入。多款請用分號分開。';
    }
    const covers=[];
    list.replaceChildren(...results.map((name,i)=>{
     const game=identify(name),item=node('div'),pic=node('img'),copy=node('span');
     item.id=list.id+'-'+i;item.setAttribute('role','option');item.setAttribute('aria-selected','false');
     pic.alt='';pic.width=44;pic.height=44;pic.hidden=true;if(club)pic.loading='lazy';
     const display=src=>{if(src){pic.src=src;pic.hidden=false;}};
     pic.onerror=()=>{pic.hidden=true;};
     display(game.cover);
     if(club||overrides.has(game.id))covers.push({name,display,item});
     const frame=node('span');frame.className='survey-box-art';frame.append(pic);
     const label=club?items.get(stockKey(name)).label:name;
     const sub=label!==name?'登記名稱　'+name:game.english&&game.english!==name?game.english:club?'社產':!game.cover?'社團新增':'';
     copy.append(node('strong',label));
     if(sub)copy.append(node('small',sub));
     const info=read(name);
     if(info)copy.append(node('small',info.players+' · '+info.time));
     item.append(frame,copy);
     if(base&&matchedTitle(base)===name)item.append(node('small','基本版'));
     item.addEventListener('pointerdown',e=>{choosing=true;if(e.pointerType==='mouse')e.preventDefault();});
     item.onclick=()=>{choosing=false;pick(name,pic);};
     return item;
    }));
    box.hidden=false;
    area.setAttribute('aria-expanded',String(!!results.length));
    if(club){
     list.scrollTop=0;
     // Only load shared cover overrides as their rows come into view.
     // A full shelf must not cost one document read per club game.
     if('IntersectionObserver' in window){
      const byItem=new Map(covers.map(c=>[c.item,c]));
      const observer=artWatcher=new IntersectionObserver(entries=>{
       for(const e of entries)if(e.isIntersecting&&valid()){
        observer.unobserve(e.target);
        const c=byItem.get(e.target);
        thumbnail(c.name).then(src=>{if(valid())c.display(src);});
       }
      },{root:list,rootMargin:'32px'});
      artTimer=setTimeout(()=>{if(valid())for(const c of covers)observer.observe(c.item);},250);
     }
     return;
    }
    artTimer=setTimeout(()=>{
     if(valid())for(const {name,display} of covers)thumbnail(name).then(src=>{if(valid())display(src);});
    },175);
   }
   if(club){
    // A single server read per focus, shared by keystrokes. Never fall back
    // to the full catalogue on an error or while waiting for a slow connection.
    if(!inventory)inventory=(reference?reference.stock():readStock(db)).catch(()=>null);
    note.textContent='正在載入社產清單…';box.hidden=false;
    inventory.then(data=>{
     if(!valid())return;
     if(data)render(data);
     else{
      inventory=null;
      note.textContent='暫時無法取得社產，請再點一下輸入框重試。';
     }
    });
    return;
   }
   timer=setTimeout(async()=>{
    const source=library();
    // Do not wait indefinitely for Firebase when the connection is weak.
    let quick=false;
    const fallback=setTimeout(()=>{quick=true;render({titles:builtins,overrides:new Set(),offline:true});},600);
    const data=await source;clearTimeout(fallback);
    if(valid()&&data&&(!quick||highlight===-1&&!choosing))render(data);
   },120);
  }
  area.addEventListener('keydown',e=>{
   if(box.hidden||composing||e.isComposing||e.keyCode===229)return;
   if(e.key==='Escape'){e.preventDefault();close();return;}
   const options=[...list.children];
   if(!options.length)return;
   if(e.key==='Enter'&&highlight>=0){e.preventDefault();options[highlight].click();return;}
   if(!['ArrowDown','ArrowUp'].includes(e.key))return;
   e.preventDefault();
   highlight=highlight<0?(e.key==='ArrowDown'?0:options.length-1):
     (highlight+(e.key==='ArrowDown'?1:-1)+options.length)%options.length;
   options.forEach((el,i)=>el.setAttribute('aria-selected',String(i===highlight)));
   const selected=options[highlight];
   area.setAttribute('aria-activedescendant',selected.id);
   selected.scrollIntoView({block:'nearest'});
  });
  area.addEventListener('compositionstart',()=>{composing=true;close();});
  area.addEventListener('compositionend',()=>{composing=false;suggest();});
  for(const type of ['focus','input','click'])area.addEventListener(type,suggest);
  area.addEventListener('keyup',e=>{if(['ArrowLeft','ArrowRight','Home','End'].includes(e.key))suggest();});
  area.addEventListener('blur',()=>{if(!choosing){inventory=null;close();}});
  const finish=()=>{choosing=false;if(document.activeElement!==area)close();};
  box.addEventListener('pointerup',()=>setTimeout(finish,250));
  box.addEventListener('pointercancel',()=>{choosing=false;});
  if(area===document.activeElement)suggest();
 }
}
