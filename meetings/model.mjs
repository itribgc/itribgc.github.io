import {guestKey} from '../registrations/guest.mjs?v=g1';
export const states=['草稿','開放選位','已結束'];
export const seats=t=>Array.from({length:t.chairs},(_,i)=>String(i+1));
export function position(m,uid){return uid && m.places[uid];}
export function occupant(m,id,n){return Object.keys(m.places).find(u=>m.places[u].table===id && m.places[u].seat===n);}
const unavailable=message=>Object.assign(Error(message),{code:'seat-unavailable'});
export function availability(m,t,n,uid){
 if(!seats(t).includes(n)||Number(n)>t.capacity)return '停用';
 const who=occupant(m,t.id,n);
 if(who)return who===uid?'我的':who===t.host?'桌長':'已選';
 if(t.closed)return '關桌';
 if(t.locked.includes(n))return '鎖定';
 if(t.holds[n] && t.holds[n]!==uid)return '保留';
 return '';
}
export function transfer(m,uid,target,{admin=false,now=Date.now(),guestOf}={}){
 const proxy=guestOf&&m.registrationId&&uid===guestKey(guestOf)&&Object.hasOwn(m.roster,guestOf);
 if(!Object.hasOwn(m.roster,uid)&&!proxy)throw Error('請先加入本屆名單');
 if(m.status==='已結束')throw Error('例會已結束');
 if(!admin && (m.status!=='開放選位'||now<m.opens||(!m.untilEnded&&now>=m.closes)))throw Error('目前不在選位時間內');
 const old=position(m,uid);
 if(m.tables.some(t=>t.host===uid))throw Error('桌長席固定，請先調整桌長');
 if(target){
  if(old&&!admin&&!m.swap)throw Error('本屆未開放換位');
  const t=m.tables.find(t=>t.id===target.table);
  if(!t || availability(m,t,target.seat,uid))throw unavailable('該座位已不可選，原座位已保留');
  m.places[uid]={table:t.id,seat:target.seat};
 }else{
  if(!old)throw Error('尚未選位');
  if(!admin&&!m.cancel)throw Error('本屆未開放取消');
  delete m.places[uid];
 }
}
export function saveTable(m,t,offers){
 if(m.status==='已結束')throw Error('例會已結束');
 if(!Number.isInteger(t.capacity)||!Number.isInteger(t.chairs)||t.capacity<1||t.chairs<t.capacity||t.chairs>40)throw Error('請設定 1 至 40 席，容量不可大於椅數');
 if(m.registrationId){
  if(t.source==='manual'){
   if(!t.host||!t.games.length||!t.games.every(g=>typeof g==='string'&&g.trim()&&g.length<=200))
    throw Error('手動指定須選擇桌長並加入桌遊。');
   if(!Number.isInteger(t.minutes)||!Number.isInteger(t.minutesMax)||t.minutes<1||t.minutes>t.minutesMax||t.minutesMax>1440)
    throw Error('手動桌次請填入有效的遊玩時間。');
  }else if(!offers?.length || !t.games.length || !t.games.every(g=>typeof g==='string'&&offers.includes(g)))
   throw Error('請從本場報名的桌遊清單選擇至少一款遊戲。');
  if(new Set(t.games).size!==t.games.length)throw Error('同一桌請勿重複選擇同一款桌遊。');
 }else if(!t.games.length||!t.games.every(g=>g.name))throw Error('請填寫遊戲名稱');
 const old=m.tables.find(v=>v.id===t.id);
 if(t.host&&!Object.hasOwn(m.roster,t.host))throw Error('桌長須在本屆名單');
 const valid=n=>seats(t).includes(n)&&Number(n)<=t.capacity;
 for(const n of [...t.locked,...Object.keys(t.holds)])if(!valid(n))throw Error('鎖定或保留的席號超出容量。請填入 1 到本桌人數上限之間的席號。');
 for(const [n,u] of Object.entries(t.holds))if(!Object.hasOwn(m.roster,u)||t.locked.includes(n))throw Error('請使用本屆名單中的代號，並從鎖定席號移除要指定保留的席號。');
 if(t.host&&(t.locked.includes('1')||t.holds['1']))throw Error('第 1 席已配給桌長，請移除第 1 席的鎖定或指定保留。');
 for(const [u,p] of Object.entries(m.places)){
  if(p.table!==t.id || (u===old?.host && u!==t.host))continue;
  if(!valid(p.seat)||t.locked.includes(p.seat)||(t.holds[p.seat]&&t.holds[p.seat]!==u))throw Error('座位 '+p.seat+' 已有人，請先調位');
 }
 if(t.host && t.host!==old?.host){
  if(position(m,t.host)|| (occupant(m,t.id,'1') && occupant(m,t.id,'1')!==old?.host))throw Error('桌長或第 1 席已有安排，請先調位');
 }
 if(old?.host && old.host!==t.host)delete m.places[old.host];
 if(t.host)m.places[t.host]={table:t.id,seat:'1'};
 if(old)m.tables[m.tables.indexOf(old)]=t;else m.tables.push(t);
 m.tables.sort((a,b)=>a.order-b.order);
}
export function removeTable(m,id){
 const t=m.tables.find(t=>t.id===id);
 if(!t||m.status==='已結束')throw Error('本桌已移除或例會已結束。');
 if(Object.entries(m.places).some(([uid,p])=>p.table===id&&(uid!==t.host||String(p.seat)!=='1'))||
  Object.keys(t.holds).length||t.locked.length)throw Error('請先處理其他社員、攜伴、鎖定與保留席。');
 if(m.places[t.host]?.table===id)delete m.places[t.host];
 m.tables=m.tables.filter(t=>t.id!==id);
}
export function firstOpenSeat(meeting,uid,tableId){
 const table=meeting.tables.find(t=>t.id===tableId);
 if(position(meeting,uid)?.table===tableId)throw Error('你已經坐在這一桌。');
 const seat=table && seats(table).find(n=>!availability(meeting,table,n,uid));
 if(!seat)throw unavailable('此桌目前沒有可選空位。');
 return {table:tableId,seat};
}
