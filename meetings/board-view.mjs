// Shared seat markup. No Firebase, subscriptions or write actions here.
import {seats,occupant,position,availability} from './model.mjs?v=glow1';
import {guestKey} from '../registrations/guest.mjs?v=g1';
import {description} from './table-info.mjs?v=games1';
import {renderGames,esc,tableLevels} from './game-view.mjs?v=d1';

export const picture=t=>t.image?.startsWith('data:image/jpeg;base64,')?`<img class="table-image" loading="lazy" alt="${esc(t.name)}桌遊圖片" src="${esc(t.image)}">`:'';

export function seatBoard(m,{admin,actor,guests,cards,covers,phase,effects,chooseActor}){
function chair(m,t,n){
 const uid=occupant(m,t.id,n);
 const friend=uid&&uid===guestKey(admin)&&guests.has(admin);
 const mine=uid&&(uid===(m.registrationId?admin:actor)||friend);
 const state=mine?(friend?'朋友':'我的'):availability(m,t,n,actor);
 const name=guests.publicLabel(m,uid,admin);
 const release=mine&&uid!==t.host&&m.cancel&&phase==='開放選位';
 const style=uid?(mine?'mine':'occupied'):'';
 const icon=`<svg class="seat-icon" aria-hidden="true" viewBox="0 0 1254 1254">
  <path fill="var(--seat-fill)" d="M496 66 H755 Q848 66 869 174 L887 422 Q890 549 769 551 H484 Q360 550 364 422 L382 180 Q390 66 496 66 Z M422 620 Q337 618 334 693 Q334 760 427 760 H823 Q922 760 918 697 Q918 624 834 625 Z"/>
  <image href="/meetings/chair-small.webp" width="1254" height="1254" filter="url(#chair-ink)"/>
  <text x="627" y="321" text-anchor="middle" dominant-baseline="central">${n}</text>
 </svg>`;
 return `<button class="chair ${style}" data-seat="${n}" data-table="${esc(t.id)}" ${friend?'data-friend':''} ${release?'data-release title="點一下取消選位"':state||phase!=='開放選位'?'disabled':''} aria-label="${esc(t.name)} 第 ${n} 席 ${state||'空位'} ${esc(name)}${release?'，點一下取消選位':''}">${icon}<span class="seat-caption">${state||'空位'}${name?'<strong>'+esc(name)+'</strong>':''}</span></button>`;
}
 if(m.registrationId){
  if(!Object.hasOwn(m.roster,admin))return '<p>你沒有報名本場例會，無法選位。</p>';
  if(!m.pilotSeats)return '<p>本場尚未開放社員選位，或例會已結束。</p>';
 }
 const preview=phase==='桌次預覽中';
 const p=position(m,actor),myTable=m.tables.find(t=>t.id===p?.table);
 const cancellable=p&&myTable?.host!==actor&&m.cancel&&phase==='開放選位';
 // The first confirmed seat used to insert a button and a paragraph above
 // the table. Keep that space stable so the selected chair stays under the tap.
 const steady=effects&&m.cancel&&phase==='開放選位'&&myTable?.host!==actor;
 const withGuest=guests.has(admin);
 const cancelText=withGuest?(actor===admin?'取消本人座位':'取消朋友座位'):'取消選位';
 const cancelControl=cancellable?'<button type="button" data-action="cancel">'+cancelText+'</button>':steady?
  '<button type="button" disabled aria-hidden="true" class="seat-placeholder">'+cancelText+'</button>':'';
 const who=withGuest?(actor===admin?'正在替本人選位':'正在替朋友選位'):'我的座位';
 const where=myTable?esc(myTable.name)+' · 第 '+p.seat+' 席':'尚未選位';
 const controls=preview?'':`${!chooseActor?(guests.has(admin)?'':'<p>選位身分：'+esc(m.roster[admin])+'</p>'):chooseActor}
  ${guests.switcher(m,admin,actor)}
  <p class="my-seat${steady?' seat-steady':''}"><span>${who}：${steady?'<span>'+where+'</span>':where}</span>${cancelControl}</p>${(steady||cancellable)&&!withGuest?'<p class="seat-help">點一下自己的藍色座位即可取消選位，例會報名仍會保留。</p>':''}`;
 return `<svg aria-hidden="true" width="0" height="0" style="position:absolute"><defs>
 <filter id="chair-ink" color-interpolation-filters="sRGB">
 <feColorMatrix type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  -.2126 -.7152 -.0722 0 1"/>
 <feComposite in2="SourceGraphic" operator="in"/>
 </filter></defs></svg><details class="panel" id="table-guide"><summary>查看各桌桌遊簡介</summary>${m.tables.map((t,i)=>`<section><h3>${esc(t.name)}</h3>${(!t.image||t.games.every(g=>typeof g==="string"))?`<div data-rack="${i}" data-guide>${renderGames(t,cards,true,covers)}</div>`:`<div data-rack="${i}" data-guide data-legacy-level>${tableLevels(t,covers,true)}</div>${picture(t)}<p class="intro">${esc(description(t)||'尚未填寫簡介')}</p>`}</section>`).join('')||'尚未新增桌次'}</details><p data-load-warning role="status"></p>
 ${controls}`+m.tables.map((t,i)=>{
 const ids=seats(t),half=Math.ceil(ids.length/2),used=ids.filter(n=>occupant(m,t.id,n)).length;
 const free=ids.filter(n=>!availability(m,t,n,actor)).length;
 const selectable=free>0 && phase==='開放選位' && (!p || (m.swap && p.table!==t.id)) && !m.tables.some(v=>v.host===actor);
 return `<article class="seat-table"${used===t.capacity?' data-full':''}><div class="chairs upper">${ids.slice(0,half).map(n=>chair(m,t,n)).join('')}</div>
 <div class="tabletop"><strong>${esc(t.name)}</strong>${(!t.image||t.games.every(g=>typeof g==="string"))?`<div data-rack="${i}">${renderGames(t,cards,false,covers)}</div>`:picture(t)+`<div data-rack="${i}" data-legacy-level>${tableLevels(t,covers)}</div>`}<button type="button" class="table-pick" data-auto="${esc(t.id)}" aria-label="${preview?'預覽中，尚未開放選位':'選擇'+esc(t.name)+'的第一個可選空位'}" ${selectable?'':'disabled'}>${preview?'預覽中，尚未開放選位':'點桌框自動選位'}</button></div>
 <div class="chairs">${ids.slice(half).map(n=>chair(m,t,n)).join('')}</div>
 <p>桌長：${esc(m.roster[t.host]||'待定')}　已選 ${used}／${t.capacity}　${used===t.capacity?'已額滿':(preview?'剩餘 ':'可選 ')+free+' 席'}</p>
 </article>`;
 }).join('')+(!preview&&p&&!m.tables.some(t=>seats(t).some(n=>!availability(m,t,n,actor)))?'<p>目前沒有可換座位</p>':'');
}
