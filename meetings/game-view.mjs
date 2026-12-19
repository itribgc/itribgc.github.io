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
 'bgg-102680','bgg-102794','bgg-110327','bgg-115746','bgg-118','bgg-118048',
 'bgg-12','bgg-120677','bgg-121921','bgg-122515','bgg-12333','bgg-124361',
 'bgg-124742','bgg-125153','bgg-126163','bgg-127023','bgg-132531','bgg-144733',
 'bgg-146021','bgg-146652','bgg-147020','bgg-148949','bgg-14996','bgg-155821',
 'bgg-157354','bgg-158600','bgg-159675','bgg-161533','bgg-161936','bgg-161970',
 'bgg-162886','bgg-163068','bgg-164153','bgg-164928','bgg-167355','bgg-169786',
 'bgg-170042','bgg-170216','bgg-171623','bgg-172287','bgg-172386','bgg-174430',
 'bgg-175155','bgg-175914','bgg-177736','bgg-180263','bgg-182874','bgg-183394',
 'bgg-184267','bgg-185343','bgg-18602','bgg-187645','bgg-189932','bgg-191189',
 'bgg-192135','bgg-192153','bgg-193738','bgg-196340','bgg-198928','bgg-201808',
 'bgg-203993','bgg-205637','bgg-205896','bgg-209010','bgg-216132','bgg-217372',
 'bgg-218417','bgg-220308','bgg-220877','bgg-221107','bgg-225694','bgg-229853',
 'bgg-231733','bgg-233078','bgg-233371','bgg-233398','bgg-233867','bgg-240980',
 'bgg-244522','bgg-246900','bgg-247763','bgg-249259','bgg-25021','bgg-251247',
 'bgg-251661','bgg-253344','bgg-255984','bgg-256916','bgg-256960','bgg-258779',
 'bgg-262712','bgg-263918','bgg-2651','bgg-266507','bgg-266524','bgg-266810',
 'bgg-268864','bgg-271055','bgg-271324','bgg-274364','bgg-276025','bgg-277659',
 'bgg-279537','bgg-281259','bgg-28143','bgg-283948','bgg-284378','bgg-285774',
 'bgg-285967','bgg-28720','bgg-291453','bgg-291457','bgg-295770','bgg-296151',
 'bgg-304783','bgg-306735','bgg-308765','bgg-310100','bgg-310873','bgg-314040',
 'bgg-314491','bgg-317985','bgg-321608','bgg-322289','bgg-324856','bgg-328871',
 'bgg-332686','bgg-332772','bgg-337627','bgg-338960','bgg-339789','bgg-342070',
 'bgg-350184','bgg-35677','bgg-358661','bgg-359871','bgg-364011','bgg-364073',
 'bgg-365717','bgg-366161','bgg-367966','bgg-37111','bgg-371942','bgg-373106',
 'bgg-375459','bgg-380607','bgg-381248','bgg-383179','bgg-390092','bgg-391137',
 'bgg-391163','bgg-396790','bgg-397598','bgg-400366','bgg-400602','bgg-40692',
 'bgg-4098','bgg-410201','bgg-413246','bgg-414317','bgg-416851','bgg-42',
 'bgg-420033','bgg-421006','bgg-43015','bgg-43111','bgg-434654','bgg-436217',
 'bgg-440540','bgg-463','bgg-521','bgg-54043','bgg-62219','bgg-6249',
 'bgg-66188','bgg-72125','bgg-73439','bgg-77130','bgg-77423','bgg-82222',
 'bgg-92828','bgg-96848','bohnanza','brass','burgundy','camel',
 'carcassonne','cascade','catan','chalice','chalice-dawn','citadels',
 'codenames','codenames-duet','codenames-pictures','crew','dixit','dominion',
 'duel','dune','everdell','galaxy-trucker','hanabi','heat',
 'justone','lost-ruins-of-arnak','loveletter','mansions','mars','mascarade',
 'mind','mysterium','nimmt','pandemic','patchwork','puerto-rico',
 'quacks','root','rummikub','saboteur','seti-search-for-extraterrestrial-intelligence','splendor',
 'spy','stone','through-the-ages-a-new-story-of-civilization','ticket','tokyo','unlock',
 'uno','werewolf','wingspan','wonders'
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
 import('./rulebooks/shelf.mjs?v=cn6')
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
