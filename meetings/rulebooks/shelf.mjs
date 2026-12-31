import {guides} from './guides.mjs?v=tw2';
import {canMove,completed} from '../../assets/js/club-feedback.mjs?v=d1';
import {filterTitles,identify} from '../library.mjs?v=tw2';
import {bggLink} from './entry.mjs?v=ops1';
import {lessonPlayers} from './lessons.mjs?v=film167';
import {isMatched} from './discover.mjs?v=cn12';
import {validManual,languages,publishers,pdfData,drivePreview} from './manual-source.mjs?v=2';
import {isWritten} from './written-store.mjs?v=w1';
import {alternateIllustrations,hasIllustrations,readIllustrated} from './illustrated.mjs?v=cn13';

const labels=new Map([['zh-Hant-TW','臺灣繁中'],['zh-Hant','繁體中文'],['zh-Hans','簡體中文']]);

// Keep the static source allowlists separate from staff-published links.
// Arbitrary publisher pages open externally. Never embed raw third-party HTML.
const verified=new Set(guides.flatMap(g=>[...g.books,...g.aids].map(f=>f.url)));
const texts=new Map(guides.filter(g=>g.text).map(g=>[g.id,g.text]));
export function allowedText(game){
 if(isMatched(game))return true;
 const source=texts.get(game.id),candidate=game.text;
 if(!source||source.url!==candidate?.url||source.language!==candidate.language||source.section!==candidate.section||
  !labels.has(source.language)||!source.url.startsWith('https://'))return false;
 try{
  const u=new URL(source.url);
  return !u.username&&!u.password&&!u.port&&!u.hash&&u.href===source.url;
 }catch{return false;}
}
const pdfLink=file=>file.url+(file.startPage?'#page='+file.startPage:'');
export function allowed(list){
 return [...labels.keys()].flatMap(code=>list.filter(f=>f.language===code &&
  verified.has(f.url) && /^https:\/\/[a-z0-9.-]+\/[\w%./~-]+\.pdf$/i.test(f.url) &&
  !/(?:\.\.|%2e|%2f|%5c)/i.test(f.url) && f.pages>0 && f.bytes>0 &&
  (f.startPage===undefined||Number.isSafeInteger(f.startPage)&&f.startPage>=1&&f.startPage<=f.pages)));
}

// Hydejack sets a body class only for an explicit choice. Keep following
// the system while the user hasn't picked one, including in another tab.
function followTheme(host,signal){
 const system=window.matchMedia('(prefers-color-scheme: dark)');
 const sync=()=>{
  const classes=document.body.classList;
  host.dataset.theme=classes.contains('light-mode')?'light':
   classes.contains('dark-mode')||system.matches?'dark':'light';
 };
 const watch=new MutationObserver(sync);
 watch.observe(document.body,{attributes:true,attributeFilter:['class']});
 system.addEventListener('change',sync,{signal});
 signal.addEventListener('abort',()=>watch.disconnect(),{once:true});
 sync();
}

// Drive's compact touch UI dims the whole picture on small screens. Scale
// its viewport without cropping the master or offsetting its original captions.
const driveMinHeight=512;
const driveMinWidth=912; // 16:9 at just over 512 px high, including rounding.
export function driveLayout(width,screenWidth,screenHeight){
 return {
  zoom:Math.min(1,width/driveMinWidth),
  fullZoom:Math.min(1,Math.min(screenWidth,screenHeight)/driveMinHeight)
 };
}

// Keep the real Drive playback button and pop-out link exposed. A preview is
// decoration only. Once focus enters the cross-origin player, never show it
// over playback again, even when focus returns or the screen rotates.
function addLessonPreview(viewer,frame,game,signal){
 const cover=game.art().cover;
 if(!cover)return;
 const preview=document.createElement('aside');
 preview.className='lesson-preview';
 preview.setAttribute('aria-hidden','true');
 const heading=document.createElement('section');
 const category=document.createElement('small');
 category.textContent='守夜人典籍';
 const title=document.createElement('b');
 title.textContent=game.name;
 const chars=[...game.name].reduce((n,ch)=>n+(/^[\x00-\x7f]$/.test(ch)?0.58:1),0);
 title.style.setProperty('--title-size',(chars>24?3.6:chars>14?4.7:chars>6?5.8:7.3)+'cqw');
 const facts=document.createElement('small');
 facts.textContent=game.genre||'規則教學';
 heading.append(category,title,facts);
 const art=document.createElement('img');
 art.alt='';
 art.decoding='async';
 preview.append(heading,art);
 viewer.append(preview);
 const clear=()=>{
  preview.remove();
  window.removeEventListener('blur',onBlur);
  frame.removeEventListener('focus',clear);
  signal.removeEventListener('abort',clear);
 };
 // The active element of a shadow tree is the iframe, not its host.
 const onBlur=()=>{
  const check=()=>{if(viewer.getRootNode().activeElement===frame)clear()};
  check();
  if(preview.isConnected)requestAnimationFrame(check);
 };
 art.onerror=clear;
 art.src=cover;
 frame.addEventListener('focus',clear);
 window.addEventListener('blur',onBlur);
 signal.addEventListener('abort',clear,{once:true});
 return clear;
}

function watchDriveSize(lesson,signal){
 const fit=()=>{
  const width=lesson.clientWidth;
  if(!width)return;
  const {zoom,fullZoom}=driveLayout(width,window.innerWidth,window.innerHeight);
  lesson.style.setProperty('--drive-zoom',zoom);
  lesson.style.setProperty('--drive-full-zoom',fullZoom);
 };
 const resize=new ResizeObserver(fit);
 resize.observe(lesson);
 window.addEventListener('resize',fit,{signal});
 document.addEventListener('fullscreenchange',fit,{signal});
 signal.addEventListener('abort',()=>resize.disconnect(),{once:true});
 fit();
}

// A shadow root keeps the reading view independent of Hydejack and the seat grid.
const markup=`<svg xmlns="http://www.w3.org/2000/svg" style="display:none" aria-hidden="true">
 <symbol id="chev" viewBox="0 0 24 24"><path d="m9 5 7 7-7 7"/></symbol>
 <symbol id="back" viewBox="0 0 24 24"><path d="m15 5-7 7 7 7"/></symbol>
 <symbol id="down" viewBox="0 0 24 24"><path d="m5 9 7 7 7-7"/></symbol>
 <symbol id="team" viewBox="0 0 24 24"><circle cx="9" cy="8" r="3.5"/><path d="M2 20v-1a6.5 5 0 0 1 13 0v1M16 5a3.5 3.5 0 0 1 0 6.5M18 14a5 5 0 0 1 4 5v1"/></symbol>
 <symbol id="clock" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/></symbol>
 <symbol id="scale" viewBox="0 0 24 24"><path d="M4 19v-4m5 4v-8m5 8V8m5 11V4" stroke-width="3"/></symbol>
 <symbol id="book" viewBox="0 0 24 24"><path d="M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1Zm0 0v14"/></symbol>
 <symbol id="notes" viewBox="0 0 24 24"><rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 8h8M8 12h8M8 16h5"/></symbol>
 <symbol id="bulb" viewBox="0 0 24 24"><path d="M9.5 18v-1a7 7 0 1 1 5 0v1h-5ZM10 21h4M12 18v-6m-2-2 2 2 2-2"/></symbol>
 <symbol id="open" viewBox="0 0 24 24"><path d="M13 4h7v7M20 4 10 14M9 5H4v15h15v-5"/></symbol>
 <symbol id="close" viewBox="0 0 24 24"><path d="m5 5 14 14M5 19 19 5"/></symbol>
 <symbol id="plus" viewBox="0 0 24 24"><path d="M5 12h14M12 5v14"/></symbol>
 <symbol id="minus" viewBox="0 0 24 24"><path d="M5 12h14"/></symbol>
</svg>
<dialog id="booklist" aria-label="桌遊詳情">
<header><div class="shell">
 <div class="brand">守夜人典籍</div>
 <div class="crumb">桌遊詳情</div>
 <button type="button" id="edit-game" hidden>編輯</button>
 <button id="exit" aria-label="關閉桌遊詳情" autofocus><svg aria-hidden="true"><use href="#close"/></svg></button>
</div></header>
<main class="shell layout">
<nav aria-label="桌遊清單">
 <div class="heading"><h2>桌遊清單</h2><small id="amount" aria-live="polite"></small></div>
 <div class="filters">
  <input id="lookup" type="search" autocomplete="off" placeholder="中文、英文或別名" aria-label="搜尋桌遊">
  <select id="lang" aria-label="規則語言"><option value="">全部語言</option><option value="zh-Hant">繁體中文</option><option value="zh-Hans">簡體中文</option><option value="other">其他語言</option></select>
  <select id="format" aria-label="規則格式"><option value="">全部格式</option><option value="written">社團圖文規則</option><option value="pdf">PDF</option><option value="cloud">雲端 PDF</option><option value="document">雲端文件</option><option value="tutorial">圖文教學</option><option value="text">文字版</option><option value="web">網頁原文</option></select>
 </div>
 <div id="shelf"></div>
 <label class="select-wrap"><span>切換桌遊</span><strong id="selection" aria-hidden="true"></strong><select id="selector" aria-label="切換桌遊"></select><svg aria-hidden="true"><use href="#down"/></svg></label>
</nav>
<p id="empty" role="status" hidden>找不到符合的桌遊，請換個關鍵字或調整篩選條件。</p>
<article class="guide" aria-labelledby="title">
 <section id="lesson" aria-label="規則教學影片" hidden></section>
 <section class="hero">
  <div class="poster"><img id="cover" alt=""></div>
  <div class="name">
   <div class="eyebrow" id="edition"></div>
   <h1 id="title" aria-live="polite"></h1>
   <div class="statbar" id="stats"></div>
  </div>
  <section class="introduction"><h2>桌遊簡介／玩法</h2><p id="intro"></p></section>
  <div class="links">
   <div class="docs" id="documents"></div>
   <div class="meta" id="detail"></div>
  </div>
 </section>
 <slot name="editor"></slot>
 <hr>
 <section class="tips">
  <h2><svg aria-hidden="true"><use href="#bulb"/></svg>實戰小技巧</h2>
  <ol id="tips"></ol><p id="no-tips" hidden>尚未填寫實戰小技巧。</p>
 </section>
 <footer class="foot"><span id="source"></span><span id="connection">PDF 需連線閱讀</span></footer>
</article>
</main>
</dialog>
<dialog id="reader" aria-labelledby="readTitle">
 <div class="read-head">
  <h2 id="readTitle"></h2>
  <a id="original" href="#" target="_blank" rel="noopener noreferrer" aria-label="另開 PDF 原檔"><svg aria-hidden="true"><use href="#open"/></svg>原檔<span>另開</span></a>
  <button class="icon" id="dismiss" aria-label="關閉規則書" autofocus><svg aria-hidden="true"><use href="#close"/></svg></button>
 </div>
 <div id="viewport" tabindex="0" aria-label="PDF 內容">
  <div id="notice" role="status"><span id="status"></span><progress id="load" max="1" aria-label="載入進度"></progress><a id="alternative" target="_blank" rel="noopener noreferrer" hidden>直接開啟 PDF 原檔 ↗</a></div>
  <canvas id="sheet" hidden></canvas>
 </div>
 <div class="tools">
  <button id="prev" aria-label="上一頁"><svg aria-hidden="true"><use href="#back"/></svg><span>上一頁</span></button>
  <input type="number" id="page" min="1" inputmode="numeric" aria-label="前往頁數"><span id="counter" aria-live="polite"></span>
  <button id="next" aria-label="下一頁"><span>下一頁</span><svg aria-hidden="true"><use href="#chev"/></svg></button>
  <div class="sep"></div>
  <button id="reduce" aria-label="縮小"><svg aria-hidden="true"><use href="#minus"/></svg></button>
  <button id="fit" aria-label="恢復整頁顯示">整頁</button>
  <button id="enlarge" aria-label="放大"><svg aria-hidden="true"><use href="#plus"/></svg></button>
 </div>
</dialog>`;

// Move the actual cover between its two positions, without copying the image,
// snapshotting the player, or scrolling either the catalogue or the dialog.
function coverTransition(findOrigin,cover,list,controller){
 const poster=cover.parentElement;
 function frames(returning=false){
  const origin=findOrigin();
  if(!canMove()||window.visualViewport?.scale>1||!origin?.isConnected||!list.open||
     !origin.naturalWidth||cover.hidden||origin.src!==cover.src)return;
  const a=origin.getBoundingClientRect(),b=cover.getBoundingClientRect();
  if(!a.width||!b.width||a.bottom<=0||a.top>=innerHeight)return;
  const edge=list.querySelector('header').getBoundingClientRect().bottom;
  if(!returning&&(b.bottom<=edge||b.top>=innerHeight))return;
  // When the reader has scrolled down to the tips, let the cover return from the
  // top edge instead of jumping the scroll position inside the dialog.
  const top=returning?Math.max(edge-b.height*.65,Math.min(b.top,innerHeight-b.height*.35)):b.top;
  const x=a.left-b.left+(a.width-b.width)/2,y=a.top-top+(a.height-b.height)/2;
  const scale=Math.min(a.width/b.width,a.height/b.height);
  return {top,left:b.left,width:b.width,height:b.height,
    path:[{transform:'translate('+x+'px,'+y+'px) scale('+scale+')'},{transform:'none'}]};
 }
 const start=frames();
 const stop=()=>controller.abort();
 let enter,exit;
 if(start){
  poster.style.overflow='visible';
  enter=cover.animate(start.path,{duration:320,easing:'cubic-bezier(.2,.78,.23,1)',id:'catalog-cover-in'});
  const clip=()=>poster.style.removeProperty('overflow');
  enter.finished.then(clip,clip);
  list.querySelector('.name').animate([{opacity:0,transform:'translateY(10px)'},{opacity:1,transform:'none'}],
   {duration:250,delay:70,fill:'backwards',easing:'ease-out'});
 }
 return ()=>{
  if(exit)return;
  const back=frames(true);
  if(!back)return stop();
  enter?.cancel();
  list.inert=true;
  // Move the real image to the top layer, clear of the poster's clipping and the sticky header.
  const background=getComputedStyle(list).backgroundColor;
  poster.style.height=poster.offsetHeight+'px';
  list.append(cover);
  Object.assign(cover.style,{position:'fixed',top:back.top+'px',left:back.left+'px',
   width:back.width+'px',height:back.height+'px',objectFit:'contain',zIndex:5,background:'white',borderRadius:'4px'});
  list.classList.add('returning');
  list.animate([{backgroundColor:background},{backgroundColor:'transparent'}],{duration:220,fill:'forwards'});
  exit=cover.animate(back.path,{direction:'reverse',duration:295,easing:'ease-in-out',fill:'forwards',id:'catalog-cover-out'});
  completed(exit,410).then(stop);
 };
}

export async function showShelf(cards,selected,controller,catalog){
 const {signal}=controller;
 const games=cards.size===1&&catalog?[...cards.values()].map(c=>({...c,...catalog.profile(c.canonical)})):
  guides.filter(g=>cards.has(g.id)).map(g=>{
   const c=cards.get(g.id);
   return {...g,...c,...(catalog?catalog.profile(c.canonical):{})};
  });
 if(cards.size>1&&catalog?.hasManual){
  const existing=new Set(games.map(g=>g.canonical));
  for(const c of cards.values())if(!existing.has(c.canonical)&&catalog.hasManual(c.canonical))games.push({...c,...catalog.profile(c.canonical)});
 }
 if(signal.aborted||!games.length)return;
 const host=document.createElement('div');
 host.dataset.rulebooks='';
 followTheme(host,signal);
 const shadow=host.attachShadow({mode:'open'});
 const $=key=>shadow.getElementById(key);
 const icon=name=>'<svg aria-hidden="true"><use href="#'+name+'"/></svg>';
 shadow.innerHTML=markup;
 const list=$('booklist'),css=document.createElement('link');
 css.rel='stylesheet';css.href='/meetings/rulebooks/shelf.css?v=manual1';
 const ready=new Promise((resolve,reject)=>{
  css.onload=resolve;
  css.onerror=()=>reject(Error('style unavailable'));
  signal.addEventListener('abort',resolve,{once:true});
 });
 shadow.append(css);
 signal.addEventListener('abort',()=>host.remove(),{once:true});
 (catalog?.editorParent||document.body).append(host);
 await ready;
 if(signal.aborted)return;
 const previous=document.documentElement.style.overflow;
 document.documentElement.style.overflow='hidden';
 signal.addEventListener('abort',()=>{
  document.documentElement.style.overflow=previous;
  if(list.open)list.close();
 },{once:true});
 let dismiss=()=>controller.abort();
 $('exit').onclick=()=>dismiss();
 list.oncancel=e=>{e.preventDefault();dismiss()};
 $('amount').textContent=games.length+' 款';
 if(games.length===1){
  shadow.querySelector('nav').hidden=true;
  shadow.querySelector('main').classList.add('single');
 }

 function elem(type,txt,cls){
  const e=document.createElement(type);if(cls)e.className=cls;if(txt)e.textContent=txt;return e;
 }
 let sizingDrive=false,clearPreview;
 // Only mount a reviewed single-video embed in the library, never on the seating board.
 function showLesson(game){
  const lesson=$('lesson');
  const players=catalog?lessonPlayers(game):[];
  if(!players.length){
   clearPreview?.();
   lesson.hidden=true;
   lesson.replaceChildren();
   delete lesson.dataset.video;
   return;
  }
  if(lesson.dataset.video===game.id)return; // Preserve player and playhead on resize.
  clearPreview?.();
  lesson.dataset.video=game.id;
  const caption=elem('div'),link=elem('a','在 Drive 觀看 ↗'),length=elem('span');
  const note=elem('div');
  link.target='_blank';
  link.rel='noopener noreferrer';
  const [clip]=players;
  caption.append(elem('strong',clip.edition?'規則教學 · '+clip.edition:'規則教學'));
  // Drive selects its own initial stream. Its quality menu stays inside the frame.
  const hint=elem('small','播放後點齒輪，可在「品質」調整畫質。','quality-tip');
  caption.append(length,hint,link);
  lesson.replaceChildren(caption,note);
  const frame=elem('iframe','','drive');
  frame.title=[game.name,clip.edition,'規則教學'].filter(Boolean).join(' · ');
  frame.referrerPolicy='strict-origin-when-cross-origin';
  frame.allow='autoplay; encrypted-media; picture-in-picture; fullscreen';
  frame.allowFullscreen=true;
  frame.src=clip.embed;
  const viewer=elem('article','','lesson-viewer');
  viewer.append(frame);
  lesson.prepend(viewer);
  if(clip.faded)clearPreview=addLessonPreview(viewer,frame,game,signal);
  link.href=clip.url;
  length.textContent=clip.length;
  note.hidden=!clip.note;
  note.textContent=clip.note||'';
  if(!sizingDrive){watchDriveSize(lesson,signal);sizingDrive=true;}
  lesson.hidden=false;
 }
 // Only select a guide already included by the current page and permissions.
 const requested=selected||new URLSearchParams(location.search).get('book');
 let current=games.findIndex(g=>g.id===requested);
 const titles=games.map(g=>g.name),buttons=new Map();
 const compact=window.matchMedia('(max-width:805px)');
 const shelf=$('shelf'),selector=$('selector');
 const rows=games.map((g,i)=>{
  if(g.manualFormat||validManual(g.manual)){
   const [kind,code]=g.manualFormat?.split('/')||[g.manual.kind,g.manual.lang];
   const type=kind==='drive'?'cloud':kind;
   const caption=({cloud:'雲端 PDF',pdf:'PDF',web:'網頁原文',written:'社團圖文規則'})[type]+' · '+languages.get(code);
   return {i,g,code,type,caption,option:new Option(g.name+' ｜ '+caption,i)};
  }
  const code=(g.books[0]||g.text)?.language||'',type=g.format||(g.text?'text':g.books.length?'pdf':'');
  const caption=(type==='cloud'?'雲端 PDF':type==='document'?'雲端文件':type==='tutorial'?'圖文教學':hasIllustrations(g)?'圖文版':g.text?'文字版':'PDF')+' · '+(code==='zh-Hans'?'簡中':'繁中');
  return {i,g,code,type,caption,option:new Option(g.name+' ｜ '+caption,i)};
 });
 // The mobile picker has no thumbnails. Only request covers near the visible rows.
 const covers='IntersectionObserver' in window?new IntersectionObserver(changes=>{
  for(const {target,isIntersecting} of changes){
   if(!isIntersecting||!target.isConnected)continue;
   target.src=target.dataset.cover;
   covers.unobserve(target);
  }
 },{root:$('shelf'),rootMargin:'180px 0px'}):null;
 signal.addEventListener('abort',()=>covers?.disconnect(),{once:true});
 function desktopRow({g,i,caption}){
  if(!buttons.has(i)){
   const b=elem('button','','gbtn'),desc=elem('div'),img=elem('img');
   img.alt='';img.loading='lazy';img.decoding='async';img.fetchPriority='low';
   if(covers)img.dataset.cover=g.cover;else img.src=g.cover;
   desc.append(elem('strong',g.name),elem('small',caption));
   b.append(img,desc);b.insertAdjacentHTML('beforeend',icon('chev'));
   b.onclick=()=>{choose(i);list.scrollTop=0};
   buttons.set(i,b);
  }
  const button=buttons.get(i),img=button.firstElementChild;
  if(!img.hasAttribute('src'))covers?.observe(img);
  return button;
 }
 function refresh(event){
  if(list.classList.contains('editing')||list.inert)return;
  const query=$('lookup').value.trim(),names=new Set(filterTitles(titles,query));
  const lang=$('lang').value,format=$('format').value;
  const visible=rows.filter(({g,code,type})=>names.has(g.name)&&code.startsWith(lang)&&(!format||type===format));
  covers?.disconnect();
  shelf.replaceChildren(...(compact.matches||games.length===1?[]:visible.map(desktopRow)));
  selector.replaceChildren(...visible.map(row=>row.option));
  shelf.scrollTop=0;
  const empty=visible.length===0;
  $('amount').textContent=(visible.length===games.length?'':visible.length+' / ')+games.length+' 款';
  $('empty').hidden=!empty;
  shadow.querySelector('.select-wrap').hidden=shadow.querySelector('.guide').hidden=empty;
  if(empty){showLesson(null);return;}
  const exact=query&&event?.type==='input'?identify(query).id:null;
  const next=visible.find(row=>row.g.id===exact)||visible.find(row=>row.i===current)||visible[0];
  choose(next.i);
 }
 compact.addEventListener('change',refresh,{signal});
 $('lookup').oninput=refresh;
 $('lang').onchange=refresh;
 $('format').onchange=refresh;
 $('selector').onchange=()=>choose(+$('selector').value);
 let gemKey;
 function renderArt(g){
  const {cover,level,rating,weight100}=g.art(),img=$('cover');
  img.hidden=!cover;
  img.onerror=()=>{img.hidden=true;};
  if(cover){if(img.getAttribute('src')!==cover)img.src=cover;img.alt=g.name+' 外盒';}
  else img.removeAttribute('src');
  $('stats').replaceChildren(...[['team',g.players],['clock',g.time],['scale',level]].filter(([,info])=>info).map(([glyph,info])=>{
   const span=elem('span');span.innerHTML=icon(glyph);span.append(info);return span;
  }));
  // Share the exact hundredths with the text label, including officer overrides.
  if(catalog?.edit&&Number.isInteger(weight100)&&weight100>=100&&weight100<=500){
   const gems=elem('span',null,'book-gems'),key=g.canonical+'|'+weight100;
   gems.setAttribute('aria-hidden','true');
   if(gemKey!==key)gems.classList.add('book-gems-enter');
   gemKey=key;
   for(let i=0;i<5;i++){
    const stone=elem('i'),fill=elem('i');
    fill.style.width=Math.max(0,Math.min(100,weight100-i*100))+'%';
    fill.style.animationDelay=(110+92*i)+'ms';
    stone.append(fill);gems.append(stone);
   }
   $('stats').lastElementChild?.append(gems);
  }
  if(rating){
   const ref=elem('a',rating.label+'評測 ↗');
   ref.href=rating.url;ref.rel='noopener noreferrer';ref.target='_blank';
   $('stats').append(ref);
  }
  const url=bggLink(g.bgg);
  if(url){
   const link=elem('a','BGG #'+g.bgg+' ↗');
   link.rel='noopener noreferrer';link.target='_blank';link.href=url;
   $('stats').append(link);
  }else{
   const link=elem('a','在 BGG 搜尋 ↗');
   link.rel='noopener noreferrer';link.target='_blank';
   link.href='https://boardgamegeek.com/geeksearch.php?action=search&objecttype=boardgame&q='+encodeURIComponent(g.name);
   $('stats').append(link);
  }
 }
 catalog?.watch?.(key=>{
  const g=games[current];
  if(g&&!signal.aborted&&(!key||key===identify(g.canonical).id))renderArt(g);
 },signal);
 function choose(i){
  const g=games[i],books=allowed(g.books),aids=allowed(g.aids),doc=books[0];
  const pending=catalog?.detail&&!g.manualChecked&&(games.length===1||catalog.hasManual(g.canonical));
  if(pending&&!g.manualTask){
   g.manualTask=catalog.detail(g.canonical).then(data=>{
    if(signal.aborted)return;
    Object.assign(g,data,{manualChecked:true});
    if(current===i&&!list.classList.contains('editing'))choose(i);
   });
  }
  buttons.get(current)?.removeAttribute('aria-current');
  current=i;
  buttons.get(i)?.setAttribute('aria-current','true');
  $('selector').value=i;
  $('selection').textContent=g.name;
  $('title').textContent=g.name;
  showLesson(g);
  $('edition').textContent=[g.genre,g.edition&&!/文字版|圖文版/.test(g.edition)?g.edition:''].filter(Boolean).join('　·　');
  if(g.clubLabel){
   const badge=elem('span','社產');
   badge.className='stock-label';
   $('edition').prepend(badge);
   if(g.clubLabel!==g.name)$('edition').append('　'+g.clubLabel);
  }
  $('intro').textContent=g.intro||'尚未填寫遊戲簡介。';
  $('no-tips').hidden=!!g.tips.length;
  const edit=$('edit-game');
  edit.hidden=!catalog?.edit;
  edit.onclick=()=>{
   if(!catalog?.edit||signal.aborted||list.inert)return;
   if(!catalog.editorParent){controller.abort();catalog.edit(g.canonical);return;}
   const bounds=id=>$(id).getBoundingClientRect();
   const inline={host,title:bounds('title'),intro:bounds('intro'),tips:bounds('tips'),
    onDismiss:cancel=>{dismiss=cancel;}};
   // Keep the live cover and heading. A slotted form retains the catalogue's own styles and handlers.
   edit.hidden=true;
   list.querySelector('.crumb').textContent='編輯桌遊';
   list.classList.add('editing');
   shadow.querySelector('nav').hidden=true;
   shadow.querySelector('main').classList.add('single');
   list.setAttribute('aria-label','編輯桌遊');
   clearPreview?.();
   $('lesson').replaceChildren();
   $('lesson').hidden=true;
   list.scrollTop=0;
   catalog.edit(g.canonical,inline);
  };
  renderArt(g);
  $('tips').replaceChildren(...g.tips.map(t=>elem('li',t)));
  const docs=$('documents'),detail=$('detail');
  docs.replaceChildren();detail.replaceChildren();
  $('source').textContent=(g.format==='tutorial'?'教學來源　':'規則書來源　')+(g.source||'Czech Games Edition');
  $('source').parentElement.hidden=!doc&&!g.text;
  $('connection').textContent=hasIllustrations(g)?'圖文需連線閱讀':g.text?'另開原站閱讀':'PDF 需連線閱讀';
  function link(url,text,cls){
   const a=elem('a',text,cls);a.href=url;a.target='_blank';a.rel='noopener noreferrer';return a;
  }
  function action(sources,kind,primary){
   const file=sources[0],cls='action'+(primary?' main':'');
   const btn=file.external?link(pdfLink(file),'',cls):elem('button','',cls);
   btn.innerHTML=icon(file.external?'open':primary?'book':'notes');
   btn.append(primary?'查看規則':kind);
   if(!primary&&sources[0].language!==doc?.language)btn.append(elem('small',labels.get(sources[0].language)));
   if(!file.external)btn.onclick=()=>openPDF(g,sources,kind);
   docs.append(btn);
  }
  const manual=validManual(g.manual)?g.manual:null;
  if(pending||g.manualUnavailable){
    const waiting=elem('button','查看規則','action main');
    waiting.disabled=true;docs.append(waiting);
    detail.textContent=pending?'正在確認規則書…':'暫時無法確認規則書，請重新開啟桌遊。';
    $('source').parentElement.hidden=true;
  }else if(isWritten(g.manual)&&catalog?.readText){
    const btn=elem('button','','action main');
    btn.type='button';btn.innerHTML=icon('book');btn.append('查看規則');btn.setAttribute('aria-haspopup','dialog');
    btn.onclick=async()=>{
     if(btn.disabled)return;
     btn.disabled=true;
     try{
      const {readWritten}=await import('./written-view.mjs?v=w1');
      if(!signal.aborted&&btn.isConnected)await readWritten(g,()=>catalog.readText(g.canonical,g.manual.textRev),signal);
     }catch{detail.textContent='暫時無法開啟閱讀器，請再試一次。';}
     finally{btn.disabled=false;}
    };
    docs.append(btn);
    detail.textContent='社團圖文規則 · 點選圖片可放大';
    $('source').textContent='守夜人典籍　社團編寫';
    $('source').parentElement.hidden=false;
    $('connection').textContent='圖文需連線閱讀';
  }else if(manual){
    const web=manual.kind==='web',cloud=manual.kind==='drive';
    const external=web||manual.provider==='gege';
    const btn=external?link(manual.url,'','action main'):elem('button','','action main');
    btn.innerHTML=icon(external?'open':'book');btn.append('查看規則');
    if(!external){
     btn.setAttribute('aria-haspopup','dialog');
     btn.onclick=()=>openPDF(g,[{url:manual.url,language:manual.lang,manual:true,cloud}],'規則書');
    }
    docs.append(btn);
    const source=publishers.get(manual.provider)||(manual.provider==='upload'?'社團上傳':new URL(manual.url).hostname);
    detail.append(languages.get(manual.lang)+(web?'網頁版':' PDF')+' · '+source);
    if(!external)detail.append(' · ',link(manual.url,'開啟原檔 ↗'));
    else if(!web)detail.append(' · 另開原檔');
    $('source').textContent='規則書來源　'+source;
    $('source').parentElement.hidden=false;
    $('connection').textContent=external?'另開原站閱讀':cloud?'Google Drive 預覽':'PDF 需連線閱讀';
  }else if(doc){
    action(books,'規則書',true);
    detail.append(labels.get(doc.language)+' PDF · '+doc.pages+' 頁 · '+(doc.bytes/1e6).toFixed(1)+' MB');
    if(!doc.external)detail.append(' · ',link(pdfLink(doc),'開啟原檔 ↗'));
    if(g.note)detail.append(' · '+g.note);
  }else if(allowedText(g)&&g.format==='cloud'&&drivePreview(g.text.url)){
    const btn=elem('button','','action main');
    btn.innerHTML=icon('book');btn.append('查看規則');
    btn.onclick=()=>openPDF(g,[{...g.text,cloud:true}],'規則書');
    docs.append(btn);
    detail.append(labels.get(g.text.language)+' PDF · ',link(g.text.url,'開啟原檔 ↗'));
    $('connection').textContent='Google Drive 預覽';
  }else if(allowedText(g)&&hasIllustrations(g)){
    const btn=elem('button','','action main');
    btn.innerHTML=icon('book');
    btn.append('查看規則');
    btn.setAttribute('aria-haspopup','dialog');
    btn.onclick=()=>readIllustrated(shadow,g,signal);
    docs.append(btn);
    detail.append(labels.get(g.text.language)+'圖文版 · 點圖可放大 · ',link(g.text.url,'另開原站 ↗'));
  }else if(allowedText(g)){
    const btn=link(g.text.url,'','action main');
    btn.innerHTML=icon('open');
    btn.append('查看規則');
    docs.append(btn);
    const language=labels.get(g.text.language);
    if(g.format==='tutorial')detail.textContent=language+'圖文教學 · 另開「'+g.source+'」閱讀完整圖文。';
    else if(g.format==='document')detail.textContent=language+'規則書 · 另開 Google 文件閱讀。';
    else if(g.format==='cloud'){
     const host=new URL(g.text.url).hostname==='www.dropbox.com'?'Dropbox':'Google 雲端硬碟';
     detail.textContent=language+' PDF · 另開 '+host+' 預覽。';
    }
    else detail.textContent=language+'文字版 · '+(g.text.section?
     '到「村了嗎」後，展開第 '+g.text.section+' 份文件閱讀中文規則。':
     '另開「'+g.source+'」閱讀中文規則。');
    if(g.note)detail.append(' '+g.note);
    if(g.previewPhotos)detail.append('若原文圖片無法顯示，可',link(g.previewPhotos,'另看集資試玩版圖解 ↗'),'。規則以正式版為準。');
    const other=alternateIllustrations(g);
    if(other){
     const alt=elem('button','另看簡中圖解','action');
     alt.type='button';alt.setAttribute('aria-haspopup','dialog');
     alt.onclick=()=>readIllustrated(shadow,other,signal);
     docs.append(alt);
    }
  }else{
   const btn=elem('button','查看規則','action main');
   btn.disabled=true;docs.append(btn);
   detail.textContent='尚無可用的中文規則。';
  }
  const quick=aids.filter(f=>!f.label);
  if(quick.length)action(quick,'速查表',false);
  for(const file of aids)if(file.label)action([file],file.label,false);
 }
 refresh();

 const assets='/assets/pdfjs-5.6.205/';
 async function library(){
  const lib=await import('/assets/pdfjs-5.6.205/pdf.min.mjs');
  lib.GlobalWorkerOptions.workerSrc=assets+'pdf.worker.min.mjs';
  return lib;
 }
 const dialog=$('reader'),pane=$('viewport'),canvas=$('sheet');
 let serial=0,paint=0,task,doc,job,number=1,zoom=1,lastFocus,timer,download;
 const valid=s=>dialog.open&&s===serial;
 function dispose(){
  ++paint;clearTimeout(timer);
  download?.abort();download=null;
  pane.querySelector('iframe')?.remove();
  dialog.classList.remove('cloud-reader');
  job?.cancel();job=null;doc=null;
  if(task)task.destroy().catch(()=>{});
  task=null;
  canvas.hidden=true;canvas.width=canvas.height=1;
 }
 function sync(){
  const enabled=!!doc;
  $('prev').disabled=!enabled||number<=1;
  $('next').disabled=!enabled||number>=doc.numPages;
  $('page').disabled=!enabled;
  $('page').value=enabled?number:'';
  $('page').max=enabled?doc.numPages:1;
  $('counter').textContent=enabled?'/ '+doc.numPages:'/ —';
  $('enlarge').disabled=!enabled||zoom>=4;
  $('reduce').disabled=!enabled||zoom<=1;
  $('fit').disabled=!enabled;
  $('fit').textContent=zoom===1?'整頁':Math.round(100*zoom)+'%';
 }
 function notify(message,error=false){
  $('notice').hidden=false;canvas.hidden=true;
  $('status').textContent=message;$('load').hidden=error;
  $('alternative').hidden=!error; pane.scrollTop=pane.scrollLeft=0;
 }
 async function draw(reset=true){
  if(!doc||!dialog.open)return;
  const current=++paint;
  job?.cancel();job=null;
  sync();
  try{
   const page=await doc.getPage(number);
   if(current!==paint)return;
   const box=page.getViewport({scale:1}),w=pane.clientWidth,h=pane.clientHeight;
   const scale=Math.min(w/box.width,h/box.height)*zoom;
   const density=Math.min(2.5,Math.max(1.5,window.devicePixelRatio||1),Math.sqrt(9400000/(scale*scale*box.width*box.height)),4096/(scale*Math.max(box.width,box.height)));
   const vp=page.getViewport({scale:scale*density}),stage=elem('canvas');
   stage.width=Math.max(1,Math.floor(vp.width));stage.height=Math.max(1,Math.floor(vp.height));
   job=page.render({canvasContext:stage.getContext('2d',{alpha:false}),viewport:vp});
   await job.promise;
   if(current!==paint)return;
   const cx=(pane.scrollLeft+w/2)/Math.max(w,pane.scrollWidth);
   const cy=(pane.scrollTop+h/2)/Math.max(h,pane.scrollHeight);
   const pw=Math.max(1,Math.floor(box.width*scale)),ph=Math.max(1,Math.floor(box.height*scale));
   canvas.width=stage.width;canvas.height=stage.height;
   canvas.style.width=pw+'px';canvas.style.height=ph+'px';
   canvas.style.marginTop=Math.max(0,Math.floor((h-ph)/2))+'px';
   canvas.getContext('2d',{alpha:false}).drawImage(stage,0,0);
   stage.width=stage.height=1;job=null;
   canvas.setAttribute('aria-label',$('readTitle').textContent+'，第 '+number+' 頁');
   canvas.hidden=false;$('notice').hidden=true;
   pane.scrollTop=reset?0:cy*pane.scrollHeight-h/2;
   pane.scrollLeft=(reset ? .5 : cx)*pane.scrollWidth-w/2;
   page.cleanup();
  }catch(e){if(current===paint&&e.name!=='RenderingCancelledException')notify('這一頁無法預覽，請直接開啟 PDF 原檔。',true)}
 }
 async function openPDF(game,files,kind){
  const s=++serial;
  dispose();number=1;zoom=1;sync();
  lastFocus=shadow.activeElement;
  if(!dialog.open)dialog.showModal();
  for(let index=0;index<files.length;index++){
   const file=files[index];
   $('original').href=$('alternative').href=pdfLink(file);
   const language=labels.get(file.language)||languages.get(file.language)||'';
   $('readTitle').replaceChildren(game.name+' · '+kind+' ',elem('small',language));
   $('load').removeAttribute('value');
   notify('正在載入'+language+kind+(file.pages?'，共 '+file.pages+' 頁':'')+'…');
   try{
    if(file.cloud){
     const src=drivePreview(file.url);
     if(!src)throw Error('link');
     const frame=elem('iframe','','rule-drive');
     frame.title=game.name+' · 規則書 PDF';frame.referrerPolicy='no-referrer';
     frame.src=src;dialog.classList.add('cloud-reader');
     $('notice').hidden=true;pane.append(frame);return;
    }
    const lib=await library();
    if(!valid(s))return;
    let source={url:file.url};
    if(file.manual){
     const controller=download=new AbortController(),limit=setTimeout(()=>controller.abort(),30000);
     try{source={data:await pdfData(file.url,controller.signal,p=>{if(valid(s))$('load').value=p})};}
     finally{clearTimeout(limit);}
     if(!valid(s))return;
    }
    const request=task=lib.getDocument({...source,withCredentials:false,isEvalSupported:false,
     disableAutoFetch:true,disableStream:true,rangeChunkSize:524288,useSystemFonts:true,
     wasmUrl:new URL(assets+"wasm/",location.origin).href,
     iccUrl:new URL(assets+"iccs/",location.origin).href,useWorkerFetch:true,stopAtErrors:false});
    request.onProgress=({loaded,total})=>{if(valid(s)&&task===request&&total)$('load').value=Math.min(1,loaded/total)};
    let limit;
    let loaded;
    try{loaded=await Promise.race([request.promise,new Promise((_,reject)=>{limit=setTimeout(()=>reject(Error('timeout')),45000)})])}
    finally{clearTimeout(limit)}
    if(!valid(s))return;
    if(!file.manual&&loaded.numPages!==file.pages)throw Error('edition changed');
    number=file.startPage||1;doc=loaded;await draw();return;
   }catch(e){
    if(!valid(s))return;
    dispose();sync();
    if(index+1===files.length||e.message==='edition changed'){
     notify(e.message==='edition changed'?'官方檔案頁數已變更，請先確認版本。':'來源限制預覽或檔案暫時無法載入。請直接開啟原檔。',true);return;
    }
   }
  }
 }
 function go(n){
  if(!doc)return;
  const target=Math.max(1,Math.min(doc.numPages,Math.round(Number(n))||number));
  if(target===number){sync();return}
  number=target;draw();
 }
 function setZoom(z){
  if(!doc)return;
  zoom=Math.min(4,Math.max(1,z));draw(false);
 }
 function closeReader(){
  serial++;dispose();dialog.close();sync();
  if(lastFocus?.isConnected)lastFocus.focus({preventScroll:true});
 }
 $('prev').onclick=()=>go(number-1);
 $('next').onclick=()=>go(number+1);
 $('page').onchange=()=>go($('page').value);
 $('page').onkeydown=e=>{if(e.key==='Enter')e.target.blur()};
 $('reduce').onclick=()=>setZoom(zoom-.5);
 $('enlarge').onclick=()=>setZoom(zoom+.5);
 $('fit').onclick=()=>setZoom(1);
 $('dismiss').onclick=closeReader;
 dialog.oncancel=e=>{e.preventDefault();closeReader()};
 dialog.addEventListener('keydown',e=>{
  if(e.target===$('page')||e.altKey||e.ctrlKey||e.metaKey)return;
  if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();go(number+(e.key==='ArrowRight'?1:-1))}
 });
 let start=null;
 pane.addEventListener('touchstart',e=>{start=(e.touches.length===1&&zoom===1)?e.touches[0]:null},{passive:true});
 pane.addEventListener('touchend',e=>{
  if(!start||!doc)return;
  const dx=e.changedTouches[0].clientX-start.clientX,dy=e.changedTouches[0].clientY-start.clientY;
  if(Math.abs(dx)>55&&Math.abs(dx)>Math.abs(dy)*1.6)go(number+(dx<0?1:-1));
  start=null;
 },{passive:true});
 window.addEventListener('resize',()=>{if(dialog.open&&doc){clearTimeout(timer);timer=setTimeout(()=>draw(false),120)}},{signal});

 signal.addEventListener('abort',()=>{
  serial++;dispose();
  if(dialog.open)dialog.close();
 },{once:true});
 list.showModal();
 if(catalog?.origin&&games.length===1){
  dismiss=coverTransition(catalog.origin,$('cover'),list,controller)||dismiss;
 }
 if(requested&&current>0)buttons.get(current)?.scrollIntoView({block:'nearest'});
}
