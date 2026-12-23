import {directory,memberPicker,label,server} from '../points/members.mjs?v=ops1';
import {eventKey,eventData,eventRows,eventColumns,eventState,rulesText} from './event-data.mjs?v=hosts3';
import {saveCSV,taipeiTime} from '../assets/js/club-csv.mjs?v=ops1';

const db=firebase.firestore(),events=db.collection('clubSpecialActivities');
const root=document.querySelector('#event-admin'),original=root.innerHTML;
const el=(tag,text)=>{const e=document.createElement(tag);e.textContent=text;return e;};
const q=s=>root.querySelector(s);
const button=text=>{const b=el('button',text);b.type='button';return b;};
let generation=0,dirty=false,stops=[];
window.addEventListener('beforeunload',e=>{if(dirty){e.preventDefault();e.returnValue='';}});
window.BGCEnrollment.watch(async user=>{
 const rev=++generation;
 dirty=false;for(const stop of stops.splice(0))stop();
 root.innerHTML=original;
 const active=()=>rev===generation&&!!user&&window.BGCEnrollment.staff(user.uid);
 if(!active())return;
 const status=q('[role=status]'),error=q('[role=alert]');
 status.textContent='正在載入社員名單…';
 try{
  const people=await directory(db);
  if(!active())return;
  status.textContent='';
  const ctx={people,user,status,error,active};
  if(root.dataset.mode==='event')editor(ctx);
  else historyView(ctx);
 }catch(e){if(active())status.textContent='無法讀取社員名單，請確認連線後重試。';}
});

function editor({people,user,active,error,status}){
 const form=q('form'),roles=q('[data-roles]'),roster=q('[data-roster]'),count=q('[data-count]'),save=q('[data-save]');
 const types=[{name:'一般參加者',points:'1'}],selected=new Map();
 const field=k=>form.elements.namedItem(k);
 field('day').value=taipeiTime(Date.now()).slice(0,10).replaceAll('/','-');
 form.oninput=e=>{if(e.target.type!=='search')dirty=true;};
 const renderPicker=memberPicker(form,people.people.filter(p=>p.enabled),{
  selected:uid=>selected.has(uid),select:p=>{selected.set(p.uid,0);dirty=true;drawMembers();}
 });
 const sum=()=>[...selected.values()].reduce((n,index)=>n+Number(types[index].points||0),0);
 function total(){
  count.textContent='參加 '+selected.size+' 人 · 預計發放 '+sum()+' 點';
  save.disabled=!selected.size;
 }
 function drawMembers(){
  roster.replaceChildren();
  for(const [uid,type] of selected){
   const row=el('div',''),p=people.byId.get(uid),role=document.createElement('select');
   row.className='row';role.setAttribute('aria-label',label(p)+' 的身分');
   types.forEach((t,i)=>role.add(new Option((t.name||'待命名')+' · '+(t.points||0)+' 點',i)));
   role.value=String(type);
   role.onchange=()=>{dirty=true;selected.set(uid,Number(role.value));total();};
   const remove=button('移除');remove.setAttribute('aria-label','移除 '+p.name);
   remove.onclick=()=>{dirty=true;selected.delete(uid);drawMembers();renderPicker();};
   row.append(el('strong',label(p)),role,remove);roster.append(row);
  }
  if(!selected.size)roster.textContent='尚未加入社員。';
  total();
 }
 function drawRoles(){
  roles.replaceChildren();
  types.forEach((type,index)=>{
   const row=el('div',''),name=el('input',''),points=el('input','');
   row.className='row';
   name.value=type.name;name.readOnly=!index;name.required=true;name.maxLength=24;name.placeholder='例如工作人員';
   const who=el('label',index?'特殊身分':'參加身分'),how=el('label','點數');
   points.type='number';points.min='0';points.max='999999';points.required=true;points.inputMode='numeric';points.value=type.points;
   name.oninput=points.oninput=()=>{type.name=name.value;type.points=points.value;drawMembers();};
   who.append(name);how.append(points);row.append(who,how);
   if(index){
    const remove=button('移除');
    remove.onclick=()=>{
     if([...selected.values()].includes(index)&&!confirm('移除此身分後，使用者將改為一般參加者。確定移除嗎？'))return;
     dirty=true;types.splice(index,1);
     for(const [uid,i] of selected)selected.set(uid,i===index?0:i>index?i-1:i);
     drawRoles();drawMembers();
    };
    row.append(remove);
   }
   roles.append(row);
  });
 }
 q('[data-add]').onclick=()=>{
  dirty=true;types.push({name:'',points:''});drawRoles();drawMembers();
  roles.lastChild.querySelector('input').focus();
 };
 drawRoles();drawMembers();form.hidden=false;
 form.onsubmit=async e=>{
  e.preventDefault();error.textContent='';
  if(!active()||form.inert)return;
  let saved=false;
  try{
   const data=eventData(field('title').value,field('day').value,types,selected);
   if(!confirm('確認儲存「'+data.title+'」（'+data.day+'）並發點？\n'+rulesText(data)+'\n共 '+selected.size+' 人，'+sum()+' 點。每人只計一種身分。'))return;
   form.inert=true;
   const id=await eventKey(data.day,data.title),ref=events.doc(id);
   const job=db.collection('clubMeetingJobs').doc('event-'+id);
   const at=firebase.firestore.FieldValue.serverTimestamp();
   await db.runTransaction(async tx=>{
    const current=await tx.get(ref);
    if(current.exists)throw Error('同日同名的活動已登錄，請查看特殊活動履歷。');
    if(!active())throw Error('身分已變更。');
    tx.set(ref,{...data,by:user.uid,at,state:'pending'});
    tx.set(job,{kind:'activity',sid:id,by:user.uid,due:at});
   });
   if(!active())return;
   dirty=false;saved=true;form.hidden=true;
   status.textContent='已儲存，等待系統發點。';
   const links=el('div','');links.className='bar';
   for(const [text,path] of [['查看特殊活動履歷','history'],['登錄另一場活動','event']]){
    const a=el('a',text);a.href='/activities/admin/'+path+'/';links.append(a);
   }
   status.after(links);
   stops.push(ref.onSnapshot(s=>{
    if(!active()||s.metadata.hasPendingWrites)return;
    const d=s.data();
    if(d&&d.state!=='pending')status.textContent=d.state==='done'?
     '已結算 '+d.count+' 人，共發放 '+d.total+' 點。'+(d.skipped?'另有 '+d.skipped+' 人未發點，詳見履歷。':''):'未發放點數，請查看履歷。';
   },()=>{if(active())status.textContent='已儲存，請至特殊活動履歷確認結果。';}));
  }catch(err){
   if(active())error.textContent=err.code?'儲存未完成或連線中斷，請先至履歷確認。':err.message;
  }finally{if(!saved)form.inert=false;}
 };
}

function historyView({people,active,error,status}){
 const name=uid=>people.byId.get(uid)?.name||'姓名待補',list=q('[data-list]'),next=q('[data-next]'),all=q('[data-all]');
 const base=events.orderBy('at','desc');
 let cursor;
 q('section').hidden=false;
 function exportFile(file,rows){
  if(!active())return;
  saveCSV(file,[eventColumns,...rows]).then(text=>{if(active())status.textContent=text;})
   .catch(()=>{if(active())error.textContent='無法儲存檔案，請重試。';});
 }
 function show(card,d){
  const expand=el('details',''),rows=eventRows(d,name),csv=button('匯出本場 CSV');
  const wasOpen=card.querySelector('details')?.open;
  expand.open=!!wasOpen;expand.append(el('summary','查看 '+rows.length+' 人的名單'));
  for(const row of rows)expand.append(el('p',row[4]+' · '+row[5]+' · '+(row[7]!==''?row[7]+' 點 · ':'')+row[8]));
  const title=el('h3',d.title),tag=el('span',eventState(d));tag.className='tag';
  const line=el('div','');line.className='bar';line.append(title,tag);
  csv.onclick=()=>exportFile(d.day+'-'+d.title,rows);
  card.replaceChildren(line,el('small',d.day+' · '+rows.length+' 人 · '+name(d.by)+' 登錄'),
   el('p',rulesText(d)),el('p',d.state==='done'?'共發放 '+d.total+' 點 · '+taipeiTime(d.finishedAt):d.state==='pending'?'排程處理中':'未完成，請核對權限和角色設定。'),expand,csv);
 }
 async function page(){
  next.disabled=true;
  try{
   const batch=await (cursor?base.startAfter(cursor):base).limit(15).get(server);
   if(!active())return;
   for(const entry of batch.docs){
    const card=el('article','');list.append(card);show(card,entry.data());
    if(entry.data().state==='pending'){
     const off=entry.ref.onSnapshot(snapshot=>{
      if(active()&&snapshot.exists&&snapshot.data().state!=='pending'){show(card,snapshot.data());off();}
     },()=>{error.textContent='即時更新中斷，請重新整理。'});
     stops.push(off);
    }
   }
   cursor=batch.docs.at(-1);
   next.hidden=batch.size<15;
   all.disabled=!list.childElementCount;
   if(!list.childElementCount)status.textContent='還沒有特殊活動紀錄。';
  }catch{if(active()){error.textContent='無法載入履歷，請重試。';next.hidden=false;}}
  finally{next.disabled=false;}
 }
 next.onclick=page;
 all.onclick=async()=>{
  if(!active())return;
  all.disabled=true;let last;
  const rows=[];
  try{
   for(;;){
    const data=await (last?base.startAfter(last):base).limit(50).get(server);
    if(!active())return;
    for(const doc of data.docs)rows.push(...eventRows(doc.data(),name));
    if(data.size<50)break;
    last=data.docs.at(-1);
   }
   const save=button('選擇儲存位置');
   save.onclick=()=>exportFile('特殊活動履歷',rows);
   status.textContent='已準備 '+rows.length+' 筆參與紀錄。';status.append(save);
  }catch{if(active())error.textContent='未能讀取完整資料，請重新匯出。';}
  finally{all.disabled=false;}
 };
 all.disabled=true;page();
}
