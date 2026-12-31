import {difficulty,weightId,ratingSource,validWeight,level} from './difficulty.mjs?v=ops1';
import {card,identify,licenseUrl} from './library.mjs?v=tw2';
import {isCover,withCover} from './cover-store.mjs?v=ops1';
import {description} from './table-info.mjs?v=games1';

export const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const internet=(href,text)=>`<a rel="noopener noreferrer" target="_blank" href="${esc(href)}">${esc(text)}</a>`;

export function reference(c){
 const links=[],official=identify(c.name);
 if(official.credit&&c.cover===official.cover){
   links.push('圖／'+internet(official.credit.url,official.credit.author)+'（外盒縮圖）');
 }
 if(official.bgg){
   links.push(internet('https://boardgamegeek.com/boardgame/'+official.bgg,official.english+' · BGG 編號 '+official.bgg)+
    (official.rank?'（'+official.rankingDate+' 綜合排名第 '+official.rank+' 名）':''));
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
 'bgg-1','bgg-100901','bgg-102680','bgg-102794','bgg-103343','bgg-103885',
 'bgg-104006','bgg-10630','bgg-108745','bgg-110327','bgg-111341','bgg-115746',
 'bgg-117959','bgg-118','bgg-118048','bgg-119890','bgg-12','bgg-120677',
 'bgg-121921','bgg-122515','bgg-123260','bgg-12333','bgg-124361','bgg-124708',
 'bgg-124742','bgg-125153','bgg-126042','bgg-126163','bgg-127023','bgg-127060',
 'bgg-128271','bgg-12942','bgg-129437','bgg-13122','bgg-132531','bgg-133473',
 'bgg-136063','bgg-136888','bgg-137408','bgg-140620','bgg-140934','bgg-142379',
 'bgg-143693','bgg-144344','bgg-144592','bgg-144733','bgg-146021','bgg-146508',
 'bgg-146652','bgg-146886','bgg-147020','bgg-148949','bgg-14996','bgg-150',
 'bgg-150145','bgg-150376','bgg-15062','bgg-150658','bgg-151347','bgg-154203',
 'bgg-154809','bgg-155068','bgg-155426','bgg-155821','bgg-155987','bgg-156009',
 'bgg-156129','bgg-156546','bgg-157354','bgg-157969','bgg-158600','bgg-158899',
 'bgg-159675','bgg-160477','bgg-161533','bgg-161614','bgg-161936','bgg-161970',
 'bgg-162082','bgg-162886','bgg-163068','bgg-163967','bgg-164153','bgg-164928',
 'bgg-165722','bgg-167355','bgg-169426','bgg-169786','bgg-170042','bgg-170216',
 'bgg-170561','bgg-170624','bgg-170771','bgg-171','bgg-171131','bgg-171623',
 'bgg-172','bgg-172081','bgg-172287','bgg-172308','bgg-172386','bgg-172818',
 'bgg-174430','bgg-175155','bgg-175914','bgg-176189','bgg-176396','bgg-176494',
 'bgg-176734','bgg-176920','bgg-177478','bgg-177639','bgg-177736','bgg-18',
 'bgg-180263','bgg-180974','bgg-181530','bgg-182134','bgg-182631','bgg-182874',
 'bgg-183251','bgg-183394','bgg-184267','bgg-184921','bgg-185343','bgg-18602',
 'bgg-187617','bgg-187645','bgg-188','bgg-18833','bgg-188834','bgg-188866',
 'bgg-189932','bgg-191189','bgg-191862','bgg-192135','bgg-192153','bgg-192291',
 'bgg-192458','bgg-193042','bgg-193738','bgg-194594','bgg-194655','bgg-195421',
 'bgg-195539','bgg-196340','bgg-197376','bgg-19777','bgg-198928','bgg-199478',
 'bgg-199561','bgg-201808','bgg-203993','bgg-204583','bgg-20551','bgg-205637',
 'bgg-205896','bgg-206480','bgg-206718','bgg-209010','bgg-209685','bgg-21241',
 'bgg-215','bgg-215311','bgg-216132','bgg-216600','bgg-217372','bgg-21790',
 'bgg-218417','bgg-219513','bgg-219650','bgg-220','bgg-220308','bgg-220877',
 'bgg-221107','bgg-221194','bgg-223040','bgg-224783','bgg-22545','bgg-225694',
 'bgg-227224','bgg-227789','bgg-228341','bgg-229220','bgg-229853','bgg-231733',
 'bgg-232405','bgg-232414','bgg-232832','bgg-233078','bgg-233371','bgg-233398',
 'bgg-233867','bgg-234277','bgg-234487','bgg-236191','bgg-239942','bgg-240980',
 'bgg-242302','bgg-242705','bgg-244522','bgg-244711','bgg-24480','bgg-245638',
 'bgg-245654','bgg-245655','bgg-245934','bgg-245961','bgg-246192','bgg-246684',
 'bgg-246784','bgg-246900','bgg-247763','bgg-249259','bgg-25021','bgg-251247',
 'bgg-251658','bgg-251661','bgg-25292','bgg-253344','bgg-25554','bgg-255984',
 'bgg-256226','bgg-256730','bgg-256916','bgg-256952','bgg-256960','bgg-257499',
 'bgg-258779','bgg-260180','bgg-262215','bgg-262543','bgg-262712','bgg-263918',
 'bgg-2651','bgg-265188','bgg-2653','bgg-2655','bgg-265736','bgg-266507',
 'bgg-266524','bgg-266810','bgg-266830','bgg-268864','bgg-269144','bgg-269207',
 'bgg-269210','bgg-270844','bgg-271055','bgg-271324','bgg-271601','bgg-27162',
 'bgg-274364','bgg-274637','bgg-274960','bgg-276025','bgg-27708','bgg-277659',
 'bgg-27833','bgg-279537','bgg-28023','bgg-281259','bgg-28143','bgg-282524',
 'bgg-283155','bgg-283393','bgg-283948','bgg-284189','bgg-284378','bgg-284435',
 'bgg-284653','bgg-284742','bgg-285192','bgg-285774','bgg-285967','bgg-286096',
 'bgg-28720','bgg-287954','bgg-290236','bgg-291453','bgg-291457','bgg-291572',
 'bgg-292375','bgg-293014','bgg-293296','bgg-295374','bgg-295486','bgg-295770',
 'bgg-295895','bgg-296151','bgg-298047','bgg-298069','bgg-3','bgg-300531',
 'bgg-301880','bgg-303057','bgg-304420','bgg-304783','bgg-305096','bgg-306735',
 'bgg-307002','bgg-307305','bgg-308765','bgg-310100','bgg-310873','bgg-311193',
 'bgg-314040','bgg-314491','bgg-315767','bgg-31594','bgg-31627','bgg-31730',
 'bgg-317985','bgg-318009','bgg-318084','bgg-318184','bgg-318243','bgg-318977',
 'bgg-319910','bgg-31999','bgg-321608','bgg-322289','bgg-322708','bgg-323612',
 'bgg-324856','bgg-328565','bgg-328871','bgg-329082','bgg-329500','bgg-329839',
 'bgg-332686','bgg-332772','bgg-333255','bgg-334986','bgg-336382','bgg-336986',
 'bgg-337627','bgg-338960','bgg-339789','bgg-342070','bgg-34219','bgg-342810',
 'bgg-343905','bgg-345584','bgg-345972','bgg-348450','bgg-350184','bgg-350316',
 'bgg-350933','bgg-351040','bgg-352515','bgg-353288','bgg-353545','bgg-355093',
 'bgg-356033','bgg-356123','bgg-35677','bgg-357563','bgg-357873','bgg-358661',
 'bgg-359438','bgg-359871','bgg-364011','bgg-364073','bgg-365258','bgg-365717',
 'bgg-366161','bgg-367041','bgg-367150','bgg-367220','bgg-367966','bgg-368173',
 'bgg-37046','bgg-370591','bgg-37111','bgg-371330','bgg-371942','bgg-373106',
 'bgg-375459','bgg-379078','bgg-379629','bgg-380607','bgg-381248','bgg-383179',
 'bgg-383607','bgg-384213','bgg-38453','bgg-385529','bgg-385761','bgg-386368',
 'bgg-387866','bgg-390092','bgg-391137','bgg-391163','bgg-39463','bgg-396790',
 'bgg-39683','bgg-397598','bgg-400314','bgg-400366','bgg-400602','bgg-404431',
 'bgg-40692','bgg-4098','bgg-410201','bgg-41114','bgg-411567','bgg-413246',
 'bgg-414317','bgg-416851','bgg-417197','bgg-42','bgg-420033','bgg-420087',
 'bgg-421','bgg-421006','bgg-422541','bgg-422732','bgg-424219','bgg-424981',
 'bgg-425549','bgg-43015','bgg-43111','bgg-434367','bgg-434654','bgg-434906',
 'bgg-43570','bgg-436217','bgg-440540','bgg-444481','bgg-446497','bgg-45315',
 'bgg-454103','bgg-456440','bgg-46213','bgg-463','bgg-47','bgg-48726',
 'bgg-5','bgg-50','bgg-503','bgg-521','bgg-54','bgg-5404',
 'bgg-54043','bgg-54998','bgg-555','bgg-55670','bgg-59959','bgg-62219',
 'bgg-6249','bgg-63628','bgg-63888','bgg-66188','bgg-66589','bgg-70149',
 'bgg-70919','bgg-72125','bgg-73439','bgg-760','bgg-77130','bgg-77423',
 'bgg-7854','bgg-8217','bgg-82222','bgg-90137','bgg-91','bgg-9216',
 'bgg-9217','bgg-92415','bgg-92828','bgg-93','bgg-9674','bgg-96848',
 'bgg-96913','bgg-97207','bohnanza','brass','burgundy','camel',
 'carcassonne','cascade','catan','chalice','chalice-dawn','citadels',
 'codenames','codenames-duet','codenames-pictures','crew','dixit','dominion',
 'duel','dune','everdell','galaxy-trucker','hanabi','heat',
 'justone','lost-ruins-of-arnak','loveletter','mansions','mars','mascarade',
 'mind','mysterium','nimmt','pandemic','patchwork','puerto-rico',
 'quacks','root','rummikub','saboteur','seti-search-for-extraterrestrial-intelligence','splendor',
 'spy','stone','through-the-ages-a-new-story-of-civilization','ticket','tokyo','unlock',
 'uno','werewolf','wingspan','wonders','?說夢人','?估估劃劃',
 '?炸彈競技場2:基地爭霸戰','?殭屍塔3d ks版','?暗影奇襲','?乾杯','?猜心俱樂部','?糊塗動畫室',
 '?黏黏變色龍','?黑死城','?香料之路-東方奇觀','?魔城馬車','?太空之門-奧德賽','?實話實說',
 '?如何不患心肌梗塞','?犯人在哪裡','?艋舺花巷','?bang!','?空中之城'
]);
export const hasBook=c=>!c.baseOnly&&(c.taiwanGuide===true||books.has(c.id));
function bookButton(c){
 return hasBook(c)?`<button type="button" data-rulebook="${esc(c.id)}" aria-haspopup="dialog" aria-label="${esc(c.name)} · 規則與攻略">規則與攻略</button>`:'';
}
export function openBooks(button,names,library,onError,catalog){
 const controller=new AbortController();
 const cards=new Map();
 for(const name of names){
  const c=identify(name);
  if((!catalog&&!hasBook(c))||(button.dataset.rulebook&&c.id!==button.dataset.rulebook))continue;
  const art=()=>{
   const custom=library?.get(name)?.image;
   const rating=validWeight(library?.get(name)?.weight100)?undefined:ratingSource(name);
   return {cover:isCover(custom)?custom:c.cover,level:difficulty(name,library),weight100:level(name,library),rating};
  };
  cards.set(c.id,{canonical:name,bgg:weightId(name),genre:c.genre,art,...art()});
 }
 if(!cards.size)return ()=>{};
 button.setAttribute('aria-busy','true');
 const close=()=>controller.abort();
 controller.signal.addEventListener('abort',()=>{
  queueMicrotask(()=>{if(button.isConnected)button.focus({preventScroll:true});});
 },{once:true});
 import('./rulebooks/shelf.mjs?v=written1')
  .then(({showShelf})=>showShelf(cards,button.dataset.rulebook,controller,catalog))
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
