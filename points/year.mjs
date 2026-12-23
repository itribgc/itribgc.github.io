import {server} from './members.mjs?v=ops1';
import {taipeiTime} from '../assets/js/club-csv.mjs?v=ops1';
export function yearReset({db,user,root,active,hasEdits,reload,name,dispose}){
 const preview=root.querySelector('[data-action=preview-year]'),content=root.querySelector('[data-list=year]');
 let stop=()=>{};
 dispose(()=>stop());
 const child=(tag,text)=>{const n=document.createElement(tag);n.textContent=text;return n;};
 const label=msg=>{content.replaceChildren(child('p',msg));};
 preview.onclick=async()=>{
  if(!active())return;
  if(hasEdits()){label('請先儲存或取消尚未完成的修改。');return;}
  stop();preview.disabled=true;
  const year=Number(taipeiTime(Date.now()).slice(0,4));
  const gate=db.collection('clubPointYears').doc(String(year));
  try{
   const prior=(await gate.get(server)).data();
   if(!active())return;
   if(prior){label(year+' 年度已'+(prior.state==='done'?'完成重置。':'排入重置，請稍後查詢履歷。'));return;}
   const books=await db.collection('pilotMemberPoints').get(server);
   if(!active())return;
   if(books.empty){label('尚無社員帳本。');return;}
   const revisions=Object.fromEntries(books.docs.map(d=>[d.id,d.data().revision]));
   const nonzero=books.docs.filter(d=>d.data().balance!==0);
   if(!nonzero.length){label('所有帳本已是零點，無須重置。');return;}
   const list=child('details','');
   list.append(child('summary','逐筆查看餘額'));
   for(const d of books.docs)list.append(child('div',name(d.id)+'　'+d.data().balance+' → 0 點'));
   label('即將啟用 '+year+' 年度。共 '+books.size+' 份帳本，'+nonzero.length+' 份餘額會改變。每份帳本都會留下紀錄，這項操作無法復原。');
   const fields=child('div','');fields.className='bar';
   const yearLabel=child('label','請輸入 '+year+' 確認'),reasonLabel=child('label','年度重置事由');
   const confirmYear=child('input',''),reason=child('input',''),save=child('button','確認歸零');
   confirmYear.inputMode='numeric';confirmYear.maxLength=4;confirmYear.autocomplete='off';
   reason.maxLength=140;reason.placeholder='必填';
   yearLabel.append(confirmYear);reasonLabel.append(reason);
   save.disabled=true;save.className='danger';
   fields.oninput=()=>{save.disabled=confirmYear.value!==String(year)||!reason.value.trim();};
   fields.append(yearLabel,reasonLabel,save);
   content.append(list,fields);
   save.onclick=async()=>{
    if(!active()||save.disabled||hasEdits()||confirmYear.value!==String(year)||!reason.value.trim())return;
    if(!confirm('確定重置 '+year+' 年度的 '+books.size+' 份帳本？此操作只會清空社團點數。'))return;
    save.disabled=preview.disabled=true;
    try{
     const job=db.collection('clubMeetingJobs').doc(),at=firebase.firestore.FieldValue.serverTimestamp();
     await db.runTransaction(async tx=>{
      if((await tx.get(gate)).exists||!active())throw Error('changed');
      tx.set(gate,{year,state:'pending',by:user.uid,at,job:job.id,reason:reason.value.trim(),revisions});
      tx.set(job,{kind:'yearReset',sid:String(year),by:user.uid,due:at});
     });
     if(!active())return;
     label('已排入年度重置。請等候結算結果。');
     stop=job.onSnapshot(s=>{
      if(!active()||s.metadata.hasPendingWrites||!s.data()?.finishedAt)return;
      stop();preview.disabled=false;
      if(s.data().state==='done'){
       label(year+' 年度已重置，已保留每位社員的異動履歷。');
       if(!hasEdits())reload().catch(()=>label('已重置，請重新整理帳本。'));
      }else label('帳本或權限已變動，此次未重置。請重新預覽。');
     },()=>{preview.disabled=false;label('暫時無法確認結果，請重新查詢。');});
    }catch{if(active()){label('無法送出，可能已有其他幹部操作。請重新預覽。');preview.disabled=false;}}
   };
  }catch{if(active())label('無法預覽，請確認權限與網路。');}
  finally{preview.disabled=false;}
 };
}
