import {defaultRates,rate,ratesRef,leaveRef,closeRef,seatedRoles} from './rewards.mjs?v=hosts3';
import {directory,server,memberPicker,label} from '../points/members.mjs?v=ops1';
import {taipeiTime} from '../assets/js/club-csv.mjs?v=ops1';
import {savedCue} from '../assets/js/club-feedback.mjs?v=d1';
const db=firebase.firestore(),root=document.querySelector('#meeting-rewards'),message=document.querySelector('#meeting-rewards-state');
const original=root.innerHTML;
const stamp=()=>firebase.firestore.FieldValue.serverTimestamp();
let clean=()=>{},generation=0;
window.BGCEnrollment.watch(user=>{
 clean();const rev=++generation;
 root.hidden=true;root.innerHTML=original;message.textContent='';
 if(!user||!window.BGCEnrollment.staff(user.uid))return;
 const active=()=>generation===rev&&window.BGCEnrollment.staff(user.uid);
 const stops=[];clean=()=>{for(const stop of stops)stop();};
 setup(user,active,stops).catch(()=>{if(active())message.textContent='無法載入例會點數，請確認權限與網路後重試。';});
});

async function setup(user,active,stops){
 const q=s=>root.querySelector(s),by=user.uid;
 const form=q('[data-rates]'),select=q('[data-meeting]'),leave=q('[data-leave]'),absent=q('[data-absent]');
 const summary=q('[data-summary]'),result=q('[data-result]'),status=leave.parentElement.querySelector('[role=status]');
 const boards=db.collection('meetingAdminPilot'),requested=new URLSearchParams(location.search).get('id');
 const [setting,records,people]=await Promise.all([ratesRef(db).get(server),boards.orderBy('opens','desc').limit(30).get(server),directory(db)]);
 if(!active())return;
 const meetings=records.docs.map(d=>d.data());
 if(requested&&/^[a-zA-Z0-9_-]{1,128}$/.test(requested)&&!meetings.some(m=>m.id===requested)){
  const target=(await boards.doc(requested).get(server)).data();
  if(target)meetings.unshift(target);
 }
 if(!active())return;
 meetings.sort((a,b)=>Number(a.status==='已結束')-Number(b.status==='已結束'));
 let rates=setting.data()||defaultRates,board,order,excluded=new Set(),marker=0,unsub=[];
 const detach=()=>{for(const stop of unsub.splice(0))stop();};stops.push(detach);
 const renderPicker=memberPicker(leave,people.people,{selected:uid=>excluded.has(uid),select:p=>modify(p.uid,true)});
 const refreshValues=()=>{for(const key of ['host','attendee'])form.elements[key].value=rates[key];};
 refreshValues();
 form.onsubmit=async e=>{
  e.preventDefault();if(!active()||form.inert)return;
  const feedback=form.querySelector('[role=status]');
  form.inert=true;
  try{
   const data={host:rate(form.elements.host.value),attendee:rate(form.elements.attendee.value)};
   await db.runTransaction(async tx=>{
    const ref=ratesRef(db),now=(await tx.get(ref)).data()||defaultRates;
    if(!active())throw Error('denied');
    if(now.host!==rates.host||now.attendee!==rates.attendee){rates=now;throw Error('stale');}
    tx.set(ref,{...data,at:stamp(),by});
   });
   if(active()){rates=data;feedback.textContent='已儲存。往後結束例會都會依此設定計點。';render();savedCue(form.querySelector('button.primary'));}
  }catch(err){
   if(err.message==='stale'){refreshValues();render();feedback.textContent='其他幹部已修改設定。已顯示最新值，請確認後再儲存。';}
   else feedback.textContent='無法儲存，請確認點數與權限。';
  }finally{form.inert=false;}
 };
 async function modify(uid,add){
  if(!active()||!board||order||leave.inert||['已結束','已取消'].includes(board.status))return;
  const id=select.value,ref=leaveRef(db,id);
  leave.inert=true;status.textContent='儲存中…';
  try{
   await db.runTransaction(async tx=>{
    const existing=new Set((await tx.get(ref)).data()?.members||[]);
    if(!active()||id!==select.value)throw Error('changed');
    if(add)existing.add(uid);else existing.delete(uid);
    tx.set(ref,{members:Array.from(existing),by,at:stamp()});
   });
   if(active()&&id===select.value)status.textContent=(people.byId.get(uid)?.name||'社員')+(add?' 已列入本場請假。':' 已取消請假。');
  }catch{if(active()&&id===select.value)status.textContent='未能儲存，請確認本場是否已結束並重新整理。';}
  finally{if(id===select.value)leave.inert=false;}
 }
 function render(){
  if(!active()||!board)return;
  if(board.status==='已取消'){
   leave.hidden=true;summary.textContent='這場例會已取消，不結算點數。';result.textContent='';
   q('[data-open]').href='/meetings/admin/?id='+encodeURIComponent(board.id);return;
  }
  const finished=board.status==='已結束'||!!order;
  leave.hidden=finished;
  q('[data-open]').href='/meetings/'+(finished?'history':'admin')+'/?id='+encodeURIComponent(board.id);
  const seats=seatedRoles(board,excluded),hosts=[...seats.values()].filter(r=>r==='host').length,players=seats.size-hosts;
  const current=order||rates;
  summary.textContent=finished?(order?.finishedAt?
   order.state==='done'?'已結算 '+order.count+' 人，共 '+order.total+' 點。':'結算未完成，請查看處理狀態。':
   order?'已停止選位，等待系統結算。':'歷史例會，無新版結算紀錄。'):
   '目前座位預估 · 桌長 '+hosts+' 人 × '+current.host+' 點，參加者 '+players+' 人 × '+current.attendee+' 點。實際以結束時的有效社員帳本為準。';
  const names=[...excluded].map(uid=>people.byId.get(uid)?.name||board.roster[uid]||'姓名待補');
  result.textContent=finished?(order?'本場設定 · 桌長 '+current.host+' 點，參加者 '+current.attendee+' 點。\n':'')+
    '請假 '+names.length+' 人'+(names.length?' · '+names.join('、'):'')+(order?.skipped?'\n另有 '+order.skipped+' 筆非有效社員或停用帳本未計點。':''):'';
  absent.replaceChildren();
  for(const uid of excluded){
   const row=document.createElement('div'),name=document.createElement('span'),remove=document.createElement('button');
   row.className='row';name.textContent=people.byId.has(uid)?label(people.byId.get(uid)):'姓名待補';
   remove.textContent='取消請假';remove.onclick=()=>modify(uid,false);row.append(name,remove);absent.append(row);
  }
  if(!excluded.size)absent.textContent='本場尚無人請假。';
  renderPicker();
 }
 function choose(){
  detach();const id=select.value,key=++marker;
  board=null;order=null;excluded.clear();leave.hidden=true;leave.inert=false;
  result.textContent=status.textContent='';leave.querySelector('input').value='';
  if(!id){summary.textContent='目前沒有例會。';q('[data-open]').hidden=true;return;}
  summary.textContent='正在讀取本場名單…';
  const ready=new Set();
  const watch=(ref,apply)=>unsub.push(ref.onSnapshot({includeMetadataChanges:true},s=>{
   if(!active()||marker!==key||s.metadata.fromCache||s.metadata.hasPendingWrites)return;
   apply(s.data());ready.add(ref.path);
   if(ready.size===3){
    q('[data-open]').hidden=!board;
    if(board)render();else{result.textContent='';leave.hidden=true;summary.textContent='本場例會已移除。';}
   }
  },()=>{if(active()&&marker===key){leave.hidden=true;summary.textContent='無法讀取本場資料，請重新整理。';}}));
  watch(boards.doc(id),v=>board=v);
  watch(leaveRef(db,id),v=>excluded=new Set(v?.members||[]));
  watch(closeRef(db,id),v=>order=v);
 }
 for(const m of meetings)select.add(new Option(m.name+' · '+(taipeiTime(m.when)||'日期待定')+' · '+m.status,m.id));
 if(meetings.some(m=>m.id===requested))select.value=requested;
 select.onchange=choose;root.hidden=false;choose();
}
