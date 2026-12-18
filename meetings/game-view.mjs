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
export function tableLevels(table,library){
 return table.games.map(game=>{
  const name=typeof game==='string'?game:game.name;
  return '<span>'+esc(name)+' '+levelTag(name,library)+'</span>';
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
 ${c.tip?`<p><b>入門攻略</b> ${esc(c.tip)}</p>`:''}${reference(c)}</div></div>`).join('')+
 (notes?`<p class="intro">桌長補充　${esc(notes)}</p>`:'');
}
export function paintGames(root,m,updates,library,key){
 for(const region of root.querySelectorAll('[data-rack]')){
  const table=m.tables[Number(region.dataset.rack)];
  if(!table||(key&&!table.games.some(g=>identify(typeof g==='string'?g:g.name).id===key)))continue;
  region.innerHTML=region.hasAttribute('data-legacy-level')?tableLevels(table,library):
    renderGames(table,updates,region.hasAttribute('data-guide'),library);
 }
}
