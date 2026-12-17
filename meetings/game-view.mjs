import {card,licenseUrl} from './library.mjs';
import {titles,description} from './table-info.mjs?v=games1';

export const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const internet=(href,text)=>`<a rel="noopener noreferrer" target="_blank" href="${esc(href)}">${esc(text)}</a>`;

export function reference(c){
 const links=[],credit=c.credit;
 if(credit&&/^https:\/\/(?:commons\.wikimedia\.org\/wiki\/File:|www\.czechgames\.com\/for-press-games\/)/.test(credit.url)){
   const lic=licenseUrl(credit.license);
   links.push('圖／'+internet(credit.url,credit.author)+(lic?' · '+internet(lic,credit.license):'')+'（縮圖）');
 }
 if(/^https:\/\/zh\.wikipedia\.org\/\?curid=\d+$/.test(c.article)){
   links.push('文／'+internet(c.article,'中文維基百科貢獻者')+' · '+internet(licenseUrl('CC BY-SA 4.0'),'CC BY-SA 4.0')+'（摘錄或改寫）');
 }
 return links.length?`<small class="game-credit">${links.join('　')}</small>`:'';
}
export function visual(c,showName=true){
 const valid=/^\/meetings\/covers\/[a-z0-9-]+\.webp$/.test(c.cover)||/^data:image\/(?:jpeg|webp);base64,[a-zA-Z0-9+/=]+$/.test(c.cover);
 const color=Array.from(c.name).reduce((sum,ch)=>(sum*31+ch.codePointAt(0))%360,0);
 return `<figure class="game-tile"><span class="game-art" style="--hue:${color}">
 <span class="game-back" aria-label="尚無封面"><i aria-hidden="true">◆</i>${esc([...c.name].slice(0,2).join(''))}<small>桌遊名牌</small></span>
 ${valid?`<img src="${esc(c.cover)}" loading="lazy" decoding="async" fetchpriority="low" alt="${esc(c.name)} · ${esc(c.kind||'封面')}">`:''}</span>
 ${showName?`<figcaption>${esc(c.name)}</figcaption>`:''}</figure>`;
}
export function renderGames(t,updates,guide=false){
 const list=titles(t).map(name=>card(name,updates));
 if(!guide)return '<div class="game-rack">'+list.map(c=>visual(c)).join('')+'</div>';
 const notes=description(t);
 return list.map(c=>`<div class="game-guide">${visual(c,false)}<div>
 <h4>${esc(c.name)}</h4><small>${esc([c.genre,c.kind].filter(Boolean).join(' · ')||'桌遊名牌')}</small>
 ${c.baseOnly?'<p>以下為主遊戲介紹，擴充內容以桌長說明為準。</p>':''}
 <p><b>玩法</b> ${esc(c.how||'這款遊戲尚無可確認的玩法，請參考桌長說明。')}</p>
 ${c.tip?`<p><b>入門攻略</b> ${esc(c.tip)}</p>`:''}${reference(c)}</div></div>`).join('')+
 (notes?`<p class="intro">桌長補充　${esc(notes)}</p>`:'');
}
export function paintGames(root,m,updates){
 for(const region of root.querySelectorAll('[data-rack]')){
  const table=m.tables[Number(region.dataset.rack)];
  if(table)region.innerHTML=renderGames(table,updates,region.hasAttribute('data-guide'));
 }
}
