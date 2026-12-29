// Pure rehearsal rules. No authenticated identity, database, jobs or messaging.
import {registrationWrite,guestApproved,guestKey} from '../../registrations/guest.mjs?v=g1';
import {surveyData} from '../../registrations/survey.mjs?v=tw2';
import {hostRows,applyChange} from '../../meetings/planning.mjs?v=hosts3';
import {firstOpenSeat,transfer} from '../../meetings/model.mjs?v=glow1';
import {assertSameSeat} from '../../meetings/seat-hold.mjs?v=lab1';
import {defaultRates,rate,seatedRoles} from '../../meetings/rewards.mjs?v=hosts3';

export const maximum=100;
const minute=60000,unique=()=>crypto.randomUUID();
const need=(ok,text)=>{if(!ok)throw Error(text);};
const valid=t=>Number.isSafeInteger(t)&&t>0&&Number.isFinite(new Date(t).getTime());
const clean=value=>String(value??'').trim().replace(/\s+/gu,' ');
export const members=s=>Object.entries(s.entries).map(([uid,data])=>({uid,...data}));
export const approved=s=>Object.values(s.entries).filter(guestApproved).length;
export const isFinal=s=>['ended','cancelled'].includes(s.state);
export const offers=s=>[...new Set(hostRows(s.meeting,members(s),[]).flatMap(r=>r.original))];
export function phase(s,now=Date.now()){
 if(s.state==='pending')return '等待發布';
 if(s.state==='open')return '報名中';
 if(s.state==='cancelled')return '已取消';
 if(s.state==='ended')return '已結束';
 const m=s.meeting;
 if(m.status==='草稿')return '排桌中';
 if(m.previewAt>now)return '等待預覽';
 return now<m.opens?'桌次預覽中':'開放選位';
}
export function boundary(s,now=Date.now()){
 if(s.state==='pending')return s.opens;
 if(s.state==='open')return s.deadline;
 const m=s.meeting;
 if(!isFinal(s)&&m?.status==='開放選位')return [m.previewAt,m.opens].find(t=>t>now);
}
function title(name){
 const value=clean(name);
 need(value&&value.length<=100,'請填寫 1 到 100 字的測試場次名稱。');
 return value;
}
function addPlayers(s,number,name){
 need(Number.isInteger(number)&&number>0&&s.people.length+number<=maximum,'測試室最多可建立 '+maximum+' 位虛擬社員。');
 const value=clean(name);
 need(!value||number===1,'指定名字時請一次新增一位。');
 for(let i=0;i<number;i++){
  let n=s.people.length+1;
  const inUse=v=>s.people.some(p=>p.name===v);
  while(inUse('試玩員 '+String(n).padStart(2,'0')))n++;
  const alias=value||'試玩員 '+String(n).padStart(2,'0');
  need(alias.length<=24&&!inUse(alias),'名字請在 24 字以內，且不可與其他虛擬社員重複。');
  s.people.push({uid:'v-'+unique(),name:alias});
 }
}
const attend=()=>({choice:'不開桌',plans:[],guest:false,notes:''});
function sample(order){
 const fields=new Map([['choice',order===0?'主動開桌':order===1?'需要時可協助':'不開桌']]);
 if(order<2){
  fields.set('plan0-own',order===0?'阿瓦隆':'花磚物語');
  fields.set('plan0-minimum',order===0?'5':'2');
  fields.set('plan0-maximum',order===0?'10':'4');
  fields.set('plan0-minutes','30');
 }
 if(order===2){fields.set('guest','on');fields.set('guestName','星星的朋友');}
 return surveyData(fields);
}
export function startRound({name,opens,deadline,count,example=false},now=Date.now()){
 need(valid(opens)&&valid(deadline)&&deadline>Math.max(opens,now),'報名截止時間須晚於現在與發布時間。');
 const s={id:'lab-'+unique(),rev:1,name:title(name),state:opens<=now?'open':'pending',opens,deadline,
  people:[],entries:{},meeting:null,leave:[],rates:{...defaultRates}};
 addPlayers(s,example?6:count);
 if(example){
  need(s.state==='open','範例場次須立即開放。');
  s.people.slice(1).forEach(({uid},i)=>{s.entries[uid]=registrationWrite(sample(i),null,now);});
 }
 return s;
}
function close(s,now){
 const when=Math.floor(now/minute)*minute+30*minute;
 const roster=Object.fromEntries(s.people.filter(p=>s.entries[p.uid]).map(p=>[p.uid,p.name]));
 s.deadline=Math.min(s.deadline,now);s.state='closed';
 s.meeting={id:s.id,registrationId:s.id,roster,tables:[],places:{},status:'草稿',pilotSeats:false,name:s.name,
  location:'測試場地',when,opens:when-15*minute,cancel:true,swap:true,untilEnded:true,rev:0};
}
export function advance(s,now){
 if(!s)return false;
 const before=s.state;
 if(s.state==='pending'&&now>=s.opens)s.state='open';
 if(s.state==='open'&&now>=s.deadline)close(s,s.deadline);
 if(before===s.state)return false;
 s.rev++;
 return true;
}
function changeSeat(s,a,now){
 const m=s.meeting,uid=a.uid;
 need(phase(s,now)==='開放選位'&&s.entries[uid],'目前無法選位，請確認報名身分與開放時間。');
 need(!a.guest||guestApproved(s.entries[uid]),'攜伴未核准，不能代選。');
 const actor=a.guest?guestKey(uid):uid;
 if(a.expected)assertSameSeat(m,actor,a.expected);
 else need(!m.places[actor],'這個身分已在其他分頁選位，請重新確認座位。');
 const target=a.auto?firstOpenSeat(m,actor,a.auto):a.target;
 transfer(m,actor,target,{now,guestOf:uid});
}
function schedule(s,a,now){
 const m=s.meeting;
 need(m&&m.tables.length,'請先安排並儲存至少一桌。');
 const {when,opens,previewAt}=a;
 need(valid(when)&&valid(opens)&&when>opens,'例會開始時間必須晚於開放選位。');
 need(!previewAt||valid(previewAt)&&previewAt<=opens,'開放預覽時間不可晚於開放選位。');
 const location=clean(a.location);
 need(location&&location.length<=100,'請填寫測試地點。');
 Object.assign(m,{location,when,opens,previewAt:previewAt||null,swap:!!a.swap,cancel:!!a.cancel,
  status:a.draft?'草稿':'開放選位',pilotSeats:!a.draft});
}
// Changes run against the fresh copy returned inside one IndexedDB transaction.
// Dropping the draft on any failure prevents partial tables or lost seats.
export function apply(s,a,now=Date.now()){
 need(s&&!isFinal(s),'本次測試已結束，請另開一場。');
 const uid=a.uid,m=s.meeting;
 if(uid)need(s.people.some(p=>p.uid===uid),'這位虛擬社員已不在本場。');
 const editable=s.state==='pending'||s.state==='open';
 switch(a.type){
  case 'publish':
   need(s.state==='pending','已開放報名。');
   s.opens=now;s.state='open';break;
  case 'edit':
   need(editable&&valid(a.deadline)&&a.deadline>Math.max(s.opens,now),'請選擇比現在及發布時間晚的報名截止時間。');
   s.name=title(a.name);s.deadline=a.deadline;break;
  case 'add':
   need(editable,'報名已截止。');
   addPlayers(s,a.count,a.name);break;
  case 'remove':
   need(editable&&!s.entries[uid],'請先取消這位虛擬社員的報名。');
   s.people=s.people.filter(p=>p.uid!==uid);break;
  case 'register':
   need(uid&&s.state==='open'&&now<s.deadline,'尚未開放報名或已截止。');
   s.entries[uid]=registrationWrite(a.data,s.entries[uid],now);break;
  case 'fill':
   need(s.state==='open'&&now<s.deadline,'尚未開放報名或已截止。');
   for(const p of s.people)s.entries[p.uid]??=registrationWrite(attend(),null,now);
   break;
  case 'withdraw':
   need(s.state==='open'&&now<s.deadline&&s.entries[uid],'目前無法取消報名。');
   delete s.entries[uid];break;
  case 'review':{
   const person=s.entries[uid];
   need(person?.guest&&person.guestName,'沒有待處理的攜伴。');
   person.guestDecision={status:a.approve?'approved':'rejected',at:now};
   if(!a.approve&&m)delete m.places[guestKey(uid)];
   break;
  }
  case 'close':
   need(s.state==='open','請先開放報名。');
   close(s,now);break;
  case 'reopen':
   need(m&&!m.tables.length&&m.status==='草稿','已有排桌紀錄，請先移除桌次或另開測試。');
   s.state='open';s.deadline=now+60*minute;s.meeting=null;s.leave=[];break;
  case 'plan':{
   need(m,'請先截止報名。');
   const pool=offers(s);
   for(const op of a.ops)applyChange(m,op,pool);
   if(!m.tables.length){m.pilotSeats=false;m.status='草稿';}
   break;
  }
  case 'schedule':schedule(s,a,now);break;
  case 'seat':changeSeat(s,a,now);break;
  case 'leave':
   need(s.entries[uid]&&m,'查無本場報名。');
   s.leave=s.leave.filter(id=>id!==uid);if(a.on)s.leave.push(uid);break;
  case 'end':
   need(m&&m.tables.length,'請先儲存排桌。');
   s.rates={host:rate(a.host),attendee:rate(a.attendee)};
   m.status='已結束';m.pilotSeats=false;s.state='ended';break;
  case 'cancel':
   if(m){m.status='已取消';m.pilotSeats=false;}
   s.state='cancelled';break;
  default:throw Error('無法辨識的測試操作。');
 }
 if(s.meeting&&a.type!=='seat')s.meeting.rev++;
 s.rev++;
 return s;
}
export function estimate(s){
 const rows=s.meeting&&s.state!=='cancelled'?seatedRoles(s.meeting,s.leave):new Map();
 return members(s).map(({uid})=>{
  const role=rows.get(uid);
  return {uid,role,points:role?s.rates[role]:0};
 });
}
