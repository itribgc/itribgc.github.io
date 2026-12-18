import {gameSegments,gameNames,titleLimit} from './survey.mjs?v=names1';
import {gameNames as builtins,identify} from '../meetings/library.mjs?v=rank2';
import {catalogueMatches,editionBase,editionKey,matchedTitle} from '../meetings/catalog-search.mjs?v=names1';
import {indexedTitles} from '../meetings/title-index.mjs?v=names1';
import {coverId,isCover} from '../meetings/cover-store.mjs?v=club19';
export {matchedTitle};

const node=(kind,text='')=>Object.assign(document.createElement(kind),{textContent:text});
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
export function attachSuggestions(host,{db,staff,active}){
 const live=()=>host.isConnected&&active();
 const images=new Map();
 let pending;
 async function library(){
  if(!pending)pending=(async()=>{
   if(!staff)return indexedTitles(db,live);
   const {gameCatalog}=await import('../meetings/plan-store.mjs?v=names1');
   if(!live())return;
   const catalog=gameCatalog(db),overrides=await catalog.records();
   return {titles:await catalog.search(),overrides};
  })().catch(()=>{pending=null;return {titles:builtins,overrides:new Set(),offline:true};});
  return pending;
 }
 // Static box art needs no Firestore read. Ask only for visible overrides
 // and coalesce requests across the six fields of this form.
 function thumbnail(name){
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
  area.dispatchEvent(new Event('catalog-ready'));
  const box=node('div'),list=node('div'),note=node('small');
  box.hidden=true;box.className='survey-lookup';
  list.id=area.name+'-matches';list.setAttribute('role','listbox');
  list.setAttribute('aria-label','符合的桌遊');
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
   area.removeAttribute('aria-activedescendant');
   area.setAttribute('aria-expanded','false');
   box.hidden=true;highlight=-1;list.replaceChildren();
  }
  function suggest(){
   close();
   if(!live()||area!==document.activeElement||composing||area.matches(':disabled'))return;
   const segment=currentGame(area.value,area.selectionStart);
   if(!segment?.value||area.selectionEnd>segment.end)return;
   const query=segment.value,seq=version;
   const valid=()=>version===seq&&live()&&!area.matches(':disabled');
   function pick(name){
    if(!valid())return;
    const {text,cursor}=replaceGame(area.value,segment,name);
    if(text.length>titleLimit){note.textContent='超過 '+titleLimit+' 字，請先縮短其他內容。';return;}
    area.focus({preventScroll:true});
    area.value=text;area.setSelectionRange(cursor,cursor);
    area.dispatchEvent(new Event('input',{bubbles:true}));
    close();
   }
   function render({titles,overrides,offline}){
    if(!valid())return;
    const results=catalogueMatches(titles,query).slice(0,5);
    const base=editionBase(query),sameEdition=results.some(n=>editionKey(n)===editionKey(query));
    if(!results.length)note.textContent='找不到相符的桌遊，會保留你填寫的名稱。';
    else if(base&&!sameEdition)note.textContent='未找到這個版本。保留原輸入即可註明版本，選下方遊戲會改用該名稱。';
    else note.textContent='點選桌遊或保留原輸入，多款請用分號隔開。';
    if(offline)note.textContent='目前只顯示內建桌遊，仍可直接輸入。';
    const covers=[];
    list.replaceChildren(...results.map((name,i)=>{
     const game=identify(name),item=node('div'),pic=node('img'),copy=node('span');
     item.id=list.id+'-'+i;item.setAttribute('role','option');item.setAttribute('aria-selected','false');
     pic.alt='';pic.width=44;pic.height=44;pic.hidden=true;
     const display=src=>{if(src){pic.src=src;pic.hidden=false;}};
     pic.onerror=()=>{pic.hidden=true;};
     display(game.cover);
     if(overrides.has(game.id))covers.push({name,display});
     const frame=node('span');frame.className='survey-box-art';frame.append(pic);
     const sub=game.english&&game.english!==name?game.english:!game.cover?'社團新增':'';
     copy.append(node('strong',name));
     if(sub)copy.append(node('small',sub));
     item.append(frame,copy);
     if(base&&matchedTitle(base)===name)item.append(node('small','基本版'));
     item.addEventListener('pointerdown',e=>{choosing=true;if(e.pointerType==='mouse')e.preventDefault();});
     item.onclick=()=>{choosing=false;pick(name);};
     return item;
    }));
    box.hidden=false;
    area.setAttribute('aria-expanded',String(!!results.length));
    artTimer=setTimeout(()=>{
     if(valid())for(const {name,display} of covers)thumbnail(name).then(src=>{if(valid())display(src);});
    },175);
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
  area.addEventListener('blur',()=>{if(!choosing)close();});
  const finish=()=>{choosing=false;if(document.activeElement!==area)close();};
  box.addEventListener('pointerup',()=>setTimeout(finish,250));
  box.addEventListener('pointercancel',()=>{choosing=false;});
  if(area===document.activeElement)suggest();
 }
}
