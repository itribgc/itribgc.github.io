const taipei = new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Taipei',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});

export function readSchedule(period, value, now=Date.now()) {
  if (period==='now') return null;
  const due = Date.parse(value+':00+08:00');
  if (!['once','weekly'].includes(period) || !Number.isFinite(due) || taipei.format(due).replace(' ','T')!==value || due<=now)
    throw Error('請選擇未來的有效日期與時間（臺灣時間）。');
  return {due,repeat:period==='weekly'};
}

import {articlePicker} from './promotions.mjs?v=20261218r';
export function scheduleCenter(root,db,user,say) {
  const jobs=db.collection('pilotBroadcastSchedules');
  root.innerHTML='<details><summary>管理廣播排程</summary><p role="status"></p><div></div><button type="button" hidden>載入更多排程</button></details>';
  const details=root.querySelector('details'), list=root.querySelector('div'), more=root.querySelector('button'), status=root.querySelector('p');
  let active=true, cursor=null, version=0;
  async function create(ref,data,timing) {
    await db.runTransaction(async tx=>{
      const old=await tx.get(ref);
      if(old.exists){
        const saved=old.data();
        if(saved.group!==data.group || saved.senderUid!==user.uid || saved.title!==data.title || saved.body!==data.body || (saved.target||'')!==data.target ||
          saved.recipients.join()!==data.recipients.join() || saved.firstAt.toMillis()!==timing.due || saved.repeat!==timing.repeat)throw Error('排程已存在，請檢查紀錄。');
        return;
      }
      const due=firebase.firestore.Timestamp.fromMillis(timing.due);
      tx.set(ref,{...data,firstAt:due,dueAt:due,repeat:timing.repeat,state:'pending',revision:1,createdAt:firebase.firestore.FieldValue.serverTimestamp()});
    });
    if(active && details.open)await load(false);
  }
  function row(doc) {
    const data=doc.data(), el=document.createElement('article'), text=document.createElement('p');
    const labels={pending:'等待發送',running:'發送中',cancelled:'已取消',finished:'已完成',blocked:'已停止',partial:'部分未送達'};
    text.textContent=[data.title,labels[data.state]||data.state,data.repeat?'每週':'單次',(data.group==='all'?'全體社員 ':data.group==='selected'?'指定社員 ':'社員 ')+data.recipients.length+' 人',
      taipei.format((data.dueAt||data.firstAt).toDate())+'（臺灣時間）'].join(' · ');
    el.append(text);
    if(data.lastRun){
      const result=document.createElement('p');
      result.textContent='上次聊天室投遞：略過 '+data.lastSkipped+' 人，失敗 '+data.lastFailed+' 人。';
      el.append(result);
    }
    if(data.state!=='pending')return el;
    const edit=document.createElement('details');
    edit.innerHTML='<summary>編輯或取消</summary><form><label>標題<input name="title" required maxlength="100"></label><label>內容<textarea name="body" required maxlength="1899"></textarea></label><label>下次發送（臺灣時間）<input name="when" type="datetime-local" required></label><label>重複方式<select name="period"><option value="once">單次</option><option value="weekly">每週</option></select></label><button>儲存修改</button><button type="button" class="cancel">取消排程</button></form>';
    const f=edit.querySelector('form');
    let promotion;
    edit.addEventListener('toggle',()=>{if(edit.open&&!promotion)promotion=articlePicker(f,db,data.target);});
    f.elements.title.value=data.title;f.elements.body.value=data.body;
    f.elements.when.value=taipei.format(data.dueAt.toDate()).replace(' ','T');
    f.elements.period.value=data.repeat?'weekly':'once';
    async function save(cancel) {
      if(cancel && !confirm('取消「'+data.title+'」的後續發送？'))return;
      try{
        const changes=cancel?{state:'cancelled',dueAt:firebase.firestore.FieldValue.delete()}:{title:f.elements.title.value.trim(),body:f.elements.body.value.trim()};
        if(!cancel){
          if(!changes.title||!changes.body)throw Error('請填寫標題及內容。');
          changes.target=(await (promotion??=articlePicker(f,db,data.target)).read()).target;
          const t=readSchedule(f.elements.period.value,f.elements.when.value);
          changes.dueAt=firebase.firestore.Timestamp.fromMillis(t.due);changes.repeat=t.repeat;
        }
        await db.runTransaction(async tx=>{
          const current=(await tx.get(doc.ref)).data();
          if(current?.state!=='pending'||current.revision!==data.revision)throw Error('排程已更新，請收合後重新展開。');
          tx.update(doc.ref,{...changes,revision:current.revision+1,editedBy:user.uid});
        });
        if(active){say(cancel?'排程已取消。':'排程已更新。');await load(false);}
      }catch(e){say(e.code?'無法修改，請確認權限或重新載入排程。':e.message);}
    }
    f.onsubmit=e=>{e.preventDefault();save(false);};
    f.querySelector('.cancel').onclick=()=>save(true);
    el.append(edit);return el;
  }
  async function load(append) {
    const generation=++version; more.disabled=true;
    try {
      let query=jobs.orderBy('createdAt','desc').limit(15);
      if(append&&cursor)query=query.startAfter(cursor);
      const page=await query.get({source:'server'});
      if(!active||generation!==version)return;
      if(!append)list.replaceChildren();
      for(const doc of page.docs)list.append(row(doc));
      cursor=page.docs.at(-1);more.hidden=page.size<15;
      status.textContent=list.childElementCount?'':'目前沒有排程。';
    }catch{if(active)say('排程清單載入失敗，請收合後重新展開。');}
    finally{if(active&&generation===version)more.disabled=false;}
  }
  more.onclick=()=>load(true);details.ontoggle=()=>{if(details.open)load(false);};
  return {jobs,create,stop(){active=false;}};
}
