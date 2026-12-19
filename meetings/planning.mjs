// Only the chosen game names and playing time go on the public board.
// The alternatives, willingness and any borrowed-game details stay private.
import {gameNames,range,duration,planNames,choiceLabel} from '../registrations/survey.mjs?v=names1';
import {matchedTitle} from './catalog-search.mjs?v=stock2';
import {identify,submittedTitle} from './library.mjs?v=stock2';
import {saveTable,removeTable} from './model.mjs?v=g1';
import {checkMeetingSize} from './table-info.mjs?v=games1';

export const gameKey=name=>identify(name).id;
export const isPlanned=t=>t.source==='survey'||t.source==='manual';
export const planTitle=n=>planNames[n-1]||'手動指定';
export const playTime=t=>range(t.minutes,t.minutesMax);
export const playerRange=t=>range(t.minimum,t.maximum);
const empty=/^(?:無|沒[有帶]|不借|不用|無需|n\/?a|none|[-—]+)$/i;
const orderByName=(a,b)=>a.name.localeCompare(b.name,'zh-Hant');
const whole=(s,max)=>/^[1-9]\d*$/.test(String(s))&&Number(s)<=max;

// Keep responses and the frozen offer list unchanged. A confirmed table
// correction uses the same validated host assignment as a manual table.
export function suggestedTitle(name){
 return identify(name).id.startsWith('?')?matchedTitle(name)||name:name;
}
const distinct=names=>[...new Map(names.map(n=>[gameKey(n),n])).values()];
export function hostRows(m,people,offers){
 const allowed=new Map(offers.map(s=>[gameKey(s),s]));
 const exact=new Set(offers);
 const hosts=people.filter(p=>Object.hasOwn(m.roster,p.uid)&&['主動開桌','需要時可協助'].includes(p.choice))
  .map(p=>({...p,name:m.roster[p.uid]}))
  .sort((a,b)=>Number(a.choice!=='主動開桌')-Number(b.choice!=='主動開桌')||orderByName(a,b));
 const rows=[];
 for(const p of hosts){
  const plans=p.plans??(p.game?[{...p,legacyGame:p.game}]:[]);
  const assigned=m.tables.find(t=>(t.source==='survey'||t.source==='manual'&&t.surveyOverride)&&t.host===p.uid);
  for(const [i,plan] of plans.slice(0,2).entries()){
   const names=[plan.own,plan.club,plan.borrowed,plan.legacyGame].flatMap(s=>{
    if(!s||empty.test(s.trim()))return [];
    return exact.has(s)?[s]:gameNames(s,matchedTitle);
   }).filter(s=>!empty.test(s));
   const original=distinct(names.map(name=>exact.has(name)?name:allowed.get(gameKey(name))||name));
   const suggested=distinct(original.map(suggestedTitle));
   const selected=assigned?.planNumber===i+1;
   // Previously saved tables must not change just because a different row
   // is being edited. Offer the corrected interpretation as a one-click choice.
   const games=selected?[...assigned.games]:[...suggested];
   rows.push({source:'survey',host:p.uid,name:p.name,choice:choiceLabel(p.choice),count:plans.length,
     planNumber:i+1,games,original,suggested,newGames:new Set(),minimum:plan.minimum,maximum:plan.maximum,
     minutes:plan.minutes,minutesMax:plan.minutesMax||plan.minutes,
     id:assigned?.id||'',selected,capacity:selected?String(assigned.capacity):'',order:selected?String(assigned.order):''});
  }
 }
 return rows;
}

export function manualRow(table){
 return {source:'manual',id:table?.id||'',host:table?.host||'',games:[...(table?.games||[])],
  hours:table?playTime(table):'',players:table?playerRange(table):'',
  selected:true,capacity:table?String(table.capacity):'',order:table?String(table.order):''};
}
export function planRows(m,people,offers){
 const rows=hostRows(m,people,offers);
 for(const t of m.tables)if(t.source==='manual'&&!rows.some(row=>row.id===t.id))rows.push(manualRow(t));
 return rows;
}

// Other, pre-planner tables count once, even when a volunteer has two options.
export function unchangedTables(m,rows){
 const managed=new Set(rows.map(r=>r.id).filter(Boolean));
 return m.tables.filter(t=>!managed.has(t.id));
}
function seats(t,capacity){
 if(!whole(capacity,40)||t?.closed)return 0;
 return Number(capacity)-new Set((t?.locked||[]).filter(n=>Number(n)<=Number(capacity))).size;
}
export function totals(m,rows,approvedGuests=0){
 const fixed=unchangedTables(m,rows);
 const selected=rows.filter(r=>r.selected);
 const count=fixed.reduce((n,t)=>n+seats(t,t.capacity),0)+
  selected.reduce((n,r)=>n+seats(m.tables.find(t=>t.id===r.id),r.capacity),0);
 const registered=Object.keys(m.roster).length+approvedGuests;
 return {registered,count,remaining:Math.max(0,registered-count),extra:Math.max(0,count-registered),
  tables:fixed.length+selected.length};
}
export function selectRow(rows,row,checked){
 row.selected=checked;
 if(checked&&row.source==='survey'){
  for(const other of rows)if(other!==row&&other.source==='survey'&&other.host===row.host)other.selected=false;
 }
}

export function customTitle(text){
 const name=text.trim().replace(/\s+/gu,' ');
 if(!submittedTitle(name)||name.length>200||!/[\p{L}\p{N}]/u.test(name)||empty.test(name)||/[；;<>]/u.test(name))
  throw Error('請一次輸入一款桌遊名稱，最多 200 字。多款請分次加入。');
 return name;
}

function planTable(m,row,existing,offers){
 const manual=row.source==='manual';
 const fail=(field,message)=>{throw Object.assign(Error(message),{row,field});};
 if(!row.host||!Object.hasOwn(m.roster,row.host))fail('host','請從本次報名名單選擇桌長。');
 if(!row.games.length)fail('game','每桌至少要有一款桌遊，請搜尋或新增。');
 if(row.games.some(g=>!g.trim()||g.length>200))fail('game','請移除或修改超過 200 字的桌遊名稱。');
 if(new Set(row.games.map(gameKey)).size!==row.games.length)fail('game','同桌不能重複加入同一款桌遊。');
 const time=manual?duration(row.hours):row;
 if(!time?.minutes)fail('hours','請輸入遊玩時間，如 90 或 60～120 分鐘。');
 const interval=manual?row.players.trim()?duration(row.players.trim().replace(/人$/,'')):null:row;
 if(manual&&row.players.trim()&&(!interval||interval.minutesMax>40))fail('players','適合人數請填 1 至 40 的整數或範圍，如 5～8。');
 const minimum=manual?interval?.minutes:row.minimum,maximum=manual?interval?.minutesMax:row.maximum;
 if(!whole(row.capacity,40)||Number(row.capacity)<minimum||Number(row.capacity)>maximum)
  fail('capacity','安排人數須符合 '+(range(minimum,maximum)||'1～40')+' 人，包含桌長。');
 if(!whole(row.order,999))fail('order','請輸入 1 至 999 的整數桌號。');
 const capacity=Number(row.capacity),order=Number(row.order);
 const table={...(existing||{locked:[],holds:{},closed:false,description:''}),
  id:existing?.id||crypto.randomUUID(),order,name:'第 '+order+' 桌',source:row.source,host:row.host,
  capacity,chairs:capacity,games:[...row.games],minutes:time.minutes,minutesMax:time.minutesMax||time.minutes};
 if(manual){
  if(interval)Object.assign(table,{minimum,maximum});
  else{delete table.minimum;delete table.maximum;}
 }else{
  table.planNumber=row.planNumber;
  const same=existing?.planNumber===row.planNumber&&JSON.stringify(existing.games)===JSON.stringify(row.games);
  const adjusted=JSON.stringify(row.original)!==JSON.stringify(row.games)||row.games.some(g=>!offers.includes(g));
  if(same?existing.surveyOverride:adjusted){
   table.source='manual';
   table.surveyOverride=true;
  }else delete table.surveyOverride;
 }
 return table;
}
export function applyChange(m,op,offers){
 if(!m.registrationId||m.status==='已結束')throw Error('本場例會已結束或不再連結報名單，請重新整理。');
 if(op.remove){
  const t=m.tables.find(t=>t.id===op.remove.id);
  if(!t||!isPlanned(t))throw Error('原桌次有異動，請重新載入排桌表。');
  if(t.locked.length||Object.keys(t.holds).length||Object.entries(m.places).some(([u,p])=>p.table===t.id&&u!==t.host))
   throw Error(t.name+' 有人入座、鎖定或保留席，請先調位或解除設定。');
  if(m.places[t.host]?.table===t.id)delete m.places[t.host];
  removeTable(m,t.id);
  m.assignedUid='';
 }else{
  m.assignedUid=op.table.host;
  saveTable(m,op.table,offers);
 }
 checkMeetingSize(m);
 return m;
}

// Validate the whole draft on a copy before starting any Firestore writes.
export function prepareChanges(m,rows,offers,changedGames=new Set()){
 const keep=unchangedTables(m,rows);
 const numbers=new Set(keep.map(t=>t.order)),hosts=new Set(keep.map(t=>t.host));
 const old=new Map(m.tables.filter(t=>!keep.includes(t)).map(t=>[t.id,t]));
 const edits=[];
 for(const row of rows.filter(r=>r.selected)){
  const previous=old.get(row.id);
  const table=planTable(m,row,previous,offers);
  if(hosts.has(table.host))throw Object.assign(Error(m.roster[table.host]+' 已有桌次，每人只能帶一桌。'),{row,field:'host'});
  if(numbers.has(table.order))throw Object.assign(Error('第 '+table.order+' 桌已使用，請改填其他桌號。'),{row,field:'order'});
  hosts.add(table.host);numbers.add(table.order);old.delete(row.id);
  if(JSON.stringify(previous)!==JSON.stringify(table)||table.games.some(g=>changedGames.has(gameKey(g))))
   edits.push({row,table});
 }
 const changes=[...[...old.values()].map(remove=>({remove})),...edits];
 const draft=structuredClone(m);
 for(const op of changes){
  try{applyChange(draft,op,offers);}
  catch(e){throw Object.assign(e,{row:op.row,field:'capacity'});}
 }
 return changes;
}
