import {difficulty} from './difficulty.mjs?v=weights1';
import {card,identify,licenseUrl} from './library.mjs?v=rank2';
import {isCover,withCover} from './cover-store.mjs?v=club19';
import {description} from './table-info.mjs?v=games1';

export const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const internet=(href,text)=>`<a rel="noopener noreferrer" target="_blank" href="${esc(href)}">${esc(text)}</a>`;

export function reference(c){
 const links=[],official=identify(c.name);
 if(official.credit&&c.cover===official.cover){
   links.push('圖／'+internet(official.credit.url,official.credit.author)+'（外盒縮圖）');
 }
 if(official.bgg){
   links.push(internet('https://boardgamegeek.com/boardgame/'+official.bgg,official.english+' · BGG 編號 '+official.bgg)+'（'+official.rankingDate+' 綜合排名第 '+official.rank+' 名）');
 }
 if(/^https:\/\/zh\.wikipedia\.org\/\?curid=\d+$/.test(c.article)){
   links.push('文／'+internet(c.article,'中文維基百科貢獻者')+' · '+internet(licenseUrl('CC BY-SA 4.0'),'CC BY-SA 4.0')+'（摘錄或改寫）');
 }
 return links.length?`<small class="game-credit">${links.join('　')}</small>`:'';
}
export function levelTag(name,library){
 return '<span class="game-level">'+difficulty(name,library)+'</span>';
}
// Only the lookup keys ship with the seat board. Load text and PDF.js on demand.
const books=new Set([
 'agricola','architects','ark','avalon','azul','betrayal',
 'bgg-126163','bgg-146021','bgg-14996','bgg-158600','bgg-167355','bgg-177736',
 'bgg-192153','bgg-196340','bgg-205896','bgg-216132','bgg-225694','bgg-262712',
 'bgg-285967','bgg-306735','bgg-339789','bgg-373106','bgg-390092','bgg-40692',
 'bgg-421006','bgg-434654','bgg-440540','bgg-6249','bgg-66188','bgg-77130',
 'bgg-92828','bohnanza','brass','burgundy','camel','carcassonne',
 'cascade','catan','chalice','chalice-dawn','citadels','codenames',
 'codenames-duet','codenames-pictures','crew','dixit','dominion','duel',
 'dune','everdell','galaxy-trucker','hanabi','heat','justone',
 'lost-ruins-of-arnak','loveletter','mansions','mars','mascarade','mind',
 'mysterium','nimmt','pandemic','patchwork','puerto-rico','quacks',
 'root','rummikub','saboteur','seti-search-for-extraterrestrial-intelligence','splendor','spy',
 'stone','through-the-ages-a-new-story-of-civilization','ticket','tokyo','unlock','uno',
 'werewolf','wingspan','wonders'
]);
export const hasBook=c=>!c.baseOnly&&books.has(c.id);
function bookButton(c){
 return hasBook(c)?`<button type="button" data-rulebook="${esc(c.id)}" aria-haspopup="dialog" aria-label="${esc(c.name)} · 規則與攻略">規則與攻略</button>`:'';
}
export function openBooks(button,names,library,onError){
 const controller=new AbortController();
 const cards=new Map();
 for(const name of names){
  const c=identify(name);
  if(!hasBook(c)||(button.dataset.rulebook&&c.id!==button.dataset.rulebook))continue;
  const custom=library?.get(name)?.image;
  cards.set(c.id,{cover:isCover(custom)?custom:c.cover,genre:c.genre,level:difficulty(name,library)});
 }
 if(!cards.size)return ()=>{};
 button.setAttribute('aria-busy','true');
 const close=()=>controller.abort();
 controller.signal.addEventListener('abort',()=>{
  queueMicrotask(()=>{if(button.isConnected)button.focus({preventScroll:true});});
 },{once:true});
 import('./rulebooks/shelf.mjs?v=cn5')
  .then(({showShelf})=>showShelf(cards,button.dataset.rulebook,controller))
  .catch(()=>{if(!controller.signal.aborted){close();onError('無法載入規則與攻略，請稍後再試。');}})
  .finally(()=>button.removeAttribute('aria-busy'));
 return close;
}
export function tableLevels(table,library,guide=false){
 return table.games.map(game=>{
  const name=typeof game==='string'?game:game.name;
  return '<span>'+esc(name)+' '+levelTag(name,library)+(guide?bookButton(identify(name)):'')+'</span>';
 }).join(' ');
}
export function visual(c,showName=true,library){
 const valid=!!c.cover&&(c.cover===identify(c.name).cover||isCover(c.cover));
 return `<figure class="game-tile"><span class="game-art">${valid?`<img src="${esc(c.cover)}" loading="lazy" decoding="async" fetchpriority="low" alt="${esc(c.name)} · ${esc(c.kind||'封面')}">`:''}</span>
 ${showName?`<figcaption>${esc(c.name)}</figcaption>${levelTag(c.name,library)}`:''}</figure>`;
}
export function renderGames(t,updates,guide=false,library){
 const list=t.games.map(game=>withCover(card(typeof game==='string'?game:game.name,updates),library));
 if(!guide)return '<div class="game-rack">'+list.map(c=>visual(c,true,library)).join('')+'</div>';
 const notes=description(t);
 return list.map(c=>`<div class="game-guide">${visual(c,false)}<div>
 <h4>${esc(c.name)}</h4>${levelTag(c.name,library)} <small>${esc([c.genre,c.kind].filter(Boolean).join(' · '))}</small>
 ${c.baseOnly?'<p>以下為主遊戲介紹，擴充內容以桌長說明為準。</p>':''}
 <p><b>玩法</b> ${esc(c.how||'這款遊戲尚無可確認的玩法，請參考桌長說明。')}</p>
 ${c.tip?`<p><b>入門攻略</b> ${esc(c.tip)}</p>`:''}${bookButton(c)}${reference(c)}</div></div>`).join('')+
 (notes?`<p class="intro">桌長補充　${esc(notes)}</p>`:'');
}
export function paintGames(root,m,updates,library,key){
 for(const region of root.querySelectorAll('[data-rack]')){
  const table=m.tables[Number(region.dataset.rack)];
  if(!table||(key&&!table.games.some(g=>identify(typeof g==='string'?g:g.name).id===key)))continue;
  region.innerHTML=region.hasAttribute('data-legacy-level')?tableLevels(table,library,region.hasAttribute('data-guide')):
    renderGames(table,updates,region.hasAttribute('data-guide'),library);
 }
}
