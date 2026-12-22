import {node,block,link,roundUrl} from './round-ui.mjs?v=edit1';
import {time} from './reports.mjs?v=plan1';

function toDate(value,label){
  const date=new Date(value+'+08:00');
  if(!value||!Number.isFinite(date.getTime()))throw Error('請重新選擇「'+label+'」的日期和時間。');
  return firebase.firestore.Timestamp.fromDate(date);
}
const stamp=()=>firebase.firestore.FieldValue.serverTimestamp();
const now=()=>firebase.firestore.Timestamp.now();

export function publication({form,rounds,jobs,user,db,active,detail,say,error}){
  const {mode,opens}=form.elements;
  const submit=form.querySelector('button[type="submit"]');
  const help=form.querySelector('[data-mode-help]');
  // Older compressed pages omitted </p>, so the fields became children of the hint.
  if(help.querySelector('label'))help.after(...help.querySelectorAll('label'));
  function sync(){
    opens.closest('label').hidden=opens.disabled=mode.value==='now';
    opens.required=!opens.disabled;
    help.textContent={
      now:'送出後由排程服務發布，通常約需一分鐘。',
      once:'到指定時間才會發布並通知本場測試對象。',
      weekly:'首次發布後，每週同一時間提醒尚未報名的社員，截止即停止，不另建場次。'
    }[mode.value];
  }
  mode.onchange=sync;sync();
  submit.disabled=false;
  form.onsubmit=async event=>{
    event.preventDefault();
    if(submit.disabled||!active())return;
    detail.replaceChildren();say('');
    const d=Object.fromEntries(new FormData(form));
    try{
      const title=d.title.trim();
      if(!title)throw Error('請輸入例會名稱。');
      if(!d.deadline||!d.reward)throw Error('請填寫報名截止及簽到點數。若欄位未顯示，請重新整理頁面。');
      const first=d.mode==='now'?now():toDate(d.opens,'首次發布時間');
      const deadline=toDate(d.deadline,'報名截止');
      if(d.mode!=='now'&&first.toMillis()<=Date.now())throw Error('請將首次發布時間設在現在之後。');
      if(first.toMillis()>=deadline.toMillis())throw Error('報名截止時間須晚於發布時間。');
      submit.disabled=true;
      const ref=rounds.doc(),batch=db.batch();
      batch.set(ref,{title,opens:first,deadline,starts:null,reward:Number(d.reward),by:user.uid,state:'scheduled',at:stamp()});
      batch.set(jobs.doc(ref.id),{sid:ref.id,by:user.uid,kind:'publish',weekly:d.mode==='weekly',due:first});
      await batch.commit();
      if(!active())return;
      form.reset();sync();
      say('「'+title+'」已排入發布，排程服務會在指定時間處理。');
      const destination=roundUrl('admin',ref.id);
      detail.append(link('查看這場例會的報名結果',destination));
      form.parentElement.querySelector('.round-tabs a:not([aria-current])').href=destination;
    }catch(err){if(active())say(error(err),true);}
    finally{if(active())submit.disabled=false;}
  };
}

function fold(parent,title){
  const box=node('details','','round-tools');
  box.append(node('summary',title));
  parent.append(box);
  return box;
}

const localMinute=value=>time(value).slice(0,16).replace(' ','T');
const editable=r=>r&&!r.deletedAt&&!r.seatingId&&['open','scheduled'].includes(r.state)&&r.deadline.toMillis()>Date.now();
const sameForm=(a,b)=>a.state===b.state&&a.title===b.title&&a.deadline.isEqual(b.deadline)&&
  a.opens.isEqual(b.opens)&&a.starts?.toMillis()===b.starts?.toMillis();
const conflict='這張報名單已變更。請取消編輯，確認最新資料後再修改。';

export async function editRegistration(db,ref,shown,title,value,active){
  title=title.trim();
  value=value.trim().replace(' ','T');
  if(!title||title.length>100||/[\r\n]/.test(title))throw Error('請輸入 1 至 100 字的例會名稱。');
  if(!editable(shown))throw Error('報名已截止或關閉，無法再修改。');
  const changes={};
  if(title!==shown.title)changes.title=title;
  // Keep the exact server timestamp (including seconds) on a name-only edit.
  if(value!==localMinute(shown.deadline)){
    const deadline=toDate(value,'報名截止');
    if(localMinute(deadline)!==value)throw Error('請重新選擇報名截止時間。');
    if(deadline.toMillis()<=Date.now())throw Error('請選擇尚未經過的截止時間。');
    if(deadline.toMillis()<=shown.opens.toMillis())throw Error('報名截止時間須晚於發布時間。');
    if(shown.starts&&deadline.toMillis()>shown.starts.toMillis())throw Error('報名截止時間不可晚於例會開始時間。');
    changes.deadline=deadline;
  }
  if(!Object.keys(changes).length)return false;
  await db.runTransaction(async tx=>{
    const live=(await tx.get(ref)).data();
    if(!active()||!editable(live))throw Error('場次已切換、截止或關閉，變更未儲存。');
    if(!sameForm(live,shown))throw Error(conflict);
    tx.update(ref,changes);
  });
  return true;
}

export function registrationEditor({db,ref,r,active,say,error,button},info){
  if(!editable(r))return ()=>{};
  const form=node('form','','round-edit');
  form.hidden=true;
  form.setAttribute('aria-label','編輯報名單');
  const fields=node('div','','round-edit-fields');
  function field(label,name,type){
    const wrapper=node('label',label),input=node('input');
    input.name=name;input.type=type;input.required=true;
    wrapper.append(input);fields.append(wrapper);
    return input;
  }
  const title=field('例會名稱','title','text');
  title.maxLength=100;
  const deadline=field('報名截止（臺灣時間）','deadline','datetime-local');
  if(deadline.type==='text')deadline.placeholder='YYYY-MM-DD HH:mm';
  if(r.starts)deadline.max=localMinute(r.starts);
  const message=node('p','','form-error');
  message.setAttribute('role','alert');
  let shown;
  const edit=button('編輯報名單',()=>{
    if(!editable(r))throw Error('報名已截止，請更新場次。');
    shown={...r};
    title.value=shown.title;
    const minute=localMinute(shown.deadline);
    deadline.value=deadline.type==='text'?minute.replace('T',' '):minute;
    // A legacy cutoff may have seconds remaining within this same minute.
    const firstMinute=Math.max(Date.now(),shown.opens.toMillis())+60000;
    deadline.min=localMinute(firebase.firestore.Timestamp.fromMillis(Math.min(firstMinute,shown.deadline.toMillis())));
    message.textContent='';say('');
    edit.hidden=true;form.hidden=false;title.focus();
  });
  function close(){
    form.hidden=true;edit.hidden=!editable(r);shown=null;edit.focus();
  }
  const cancel=button('取消',close);
  const save=button('儲存變更',async()=>{
    if(!shown||!active())return;
    title.disabled=deadline.disabled=cancel.disabled=true;
    message.textContent='';
    try{
      const saved=await editRegistration(db,ref,shown,title.value,deadline.value,active);
      if(!active())return;
      close();
      say(saved?'已更新報名單，原有報名資料已保留。':'名稱和截止時間沒有變更。');
    }catch(err){
      if(active())message.textContent=error(err);
    }finally{title.disabled=deadline.disabled=cancel.disabled=false;}
  },form);
  save.className='primary-action';
  const controls=node('div','','round-controls');
  controls.append(save,cancel);
  form.append(fields,node('small','保留原有報名和攜伴審核，不會重新發送通知。'),message,controls);
  info.append(edit,form);
  return ()=>{
    if(!shown)edit.hidden=!editable(r);
    else if(!save.disabled&&!sameForm(shown,r))message.textContent=conflict;
  };
}

// Cancel live operations immediately. Only the trusted worker cleans up
// form responses and old reminders. It never reopens settlement or pays out.
export async function removeRegistration(db,ref,shown,user){
  return db.runTransaction(async tx=>{
    const live=(await tx.get(ref)).data();
    if(!live||live.deletedAt)return;
    if(live.title!==shown.title||!live.deadline.isEqual(shown.deadline)||live.state!==shown.state||live.seatingId!==shown.seatingId)
      throw Error('場次狀態已變動，請更新場次後再確認刪除。');
    const cancel=['scheduled','open','closed'].includes(live.state);
    const head=db.collection('clubMeetingState').doc('current');
    const isCurrent=cancel&&(await tx.get(head)).data()?.sid===ref.id;
    const seat=cancel&&live.seatingId?db.collection('meetingAdminPilot').doc('round-'+ref.id):null;
    const board=seat&&(await tx.get(seat)).data();
    if(board&&(live.seatingId!==seat.id||board.registrationId!==ref.id||board.status==='已結束'))
      throw Error('例會已結束或關聯資料不一致，請更新場次後再確認。');
    const actor=user.uid,at=stamp();
    tx.update(ref,{deletedAt:at,deletedBy:actor,...(cancel?{state:'cancelled'}:{})});
    if(isCurrent)tx.delete(head);
    if(board)tx.delete(seat);
    tx.set(db.collection('clubMeetingJobs').doc('remove-'+ref.id),{kind:'remove',sid:ref.id,due:at,by:actor});
  });
}

export function adminTools({db,detail,ref,r,jobs,user,button,active,say,refresh,error}){
  const tools=block(detail,'場次管理','round-admin');
  const controls=node('div','','round-controls');
  if(r.seatingId)controls.append(link('編輯本場桌次','/meetings/admin/?id='+encodeURIComponent(r.seatingId)));
  else if(['closed','settling'].includes(r.state)||(r.state==='open'&&Date.now()>=r.deadline.toMillis())){
    controls.append(node('small','報名已關閉，排程正在準備開桌草稿。稍後按「更新場次」即可查看。'));
  }
  controls.append(link('例會管理與手動開桌','/meetings/admin/'));
  if(['scheduled','open'].includes(r.state)){
    controls.append(button('手動關閉報名',async()=>{
      if(!confirm('關閉後停止接受報名與發送提醒。已報名者仍可於本場開放時簽到。'))return;
      await ref.update({state:'closed'});
      if(active())await refresh(r.id);
    }));
  }
  const remove=button('刪除報名單',async()=>{
    const impact=['settling','archived'].includes(r.state)?
      '已結束的例會、簽到、出席與點數紀錄會保留，進行中的結算會繼續。':
      '會一併取消本場例會、選位與後續提醒。已簽到紀錄會保留，取消不會發放點數或增加出席。';
    if(!confirm('確定刪除「'+r.title+'」的報名單？\n'+impact+'\n報名內容刪除後無法復原。'))return;
    await removeRegistration(db,ref,{...r},user);
    if(active())await refresh('');
    say('已刪除「'+r.title+'」的報名單。');
  });
  remove.className='remove-registration';
  controls.append(remove);
  tools.append(controls);
  if(['scheduled','open'].includes(r.state)&&Date.now()<r.deadline.toMillis()){
    const schedule=fold(tools,'發布排程與報名提醒');
    const mode=node('select');mode.setAttribute('aria-label','提醒時間');
    mode.append(new Option('立即提醒','now'),new Option('指定時間提醒','once'),new Option('每週固定提醒','weekly'));
    const at=node('input');at.type='datetime-local';at.setAttribute('aria-label','首次提醒時間（臺灣）');
    at.hidden=true;
    mode.onchange=()=>{at.hidden=mode.value==='now';};
    const row=node('div','','round-controls');
    schedule.append(node('p','只提醒尚未報名的社員，時間採臺灣時間。'),row);
    row.append(mode,at,button('新增報名提醒',async()=>{
      if(mode.value!=='now'&&!at.value)throw Error('請選擇首次提醒時間。');
      const due=mode.value==='now'?now():toDate(at.value,'首次提醒時間');
      if(due.toMillis()<r.opens.toMillis()||due.toMillis()>=r.deadline.toMillis()||
         r.deadline.toMillis()<=Date.now()||(mode.value!=='now'&&due.toMillis()<Date.now())){
        throw Error('請在報名期間內選擇尚未經過的提醒時間。');
      }
      await jobs.add({sid:r.id,kind:'remind',weekly:mode.value==='weekly',due,by:user.uid});
      if(active()){say('提醒已排入發送。');await refresh(r.id);}
    }));
    let loaded=false;
    schedule.ontoggle=async()=>{
      if(!schedule.open||loaded||!active())return;
      loaded=true;
      try{
        const snap=await jobs.where('sid','==',r.id).get({source:'server'});
        if(!active())return;
        for(const doc of snap.docs){
          const j=doc.data();
          if(!j.due||!['publish','remind'].includes(j.kind))continue;
          const line=node('div','','round-controls');
          line.append(node('span',(j.kind==='publish'?'發布通知':'報名提醒')+' · '+time(j.due)+(j.weekly?' · 每週':'')));
          if(j.kind==='remind')line.append(button('取消提醒',async()=>{await doc.ref.delete();if(active())line.remove();}));
          schedule.append(line);
        }
      }catch(err){loaded=false;if(active())say(error(err),true);}
    };
  }
  if(['open','closed'].includes(r.state)){
    const box=fold(tools,'結束例會與結算點數');
    const amount=node('input');
    amount.type='number';amount.min='0';amount.max='1000000';amount.value=r.reward;
    const label=node('label','每位簽到社員獲得點數');
    label.append(amount);
    const end=button('結束例會並封存',async()=>{
      const reward=Number(amount.value);
      if(!amount.value||!Number.isSafeInteger(reward)||reward<0||reward>1000000)throw Error('請填寫 0 到 1000000 的整數。');
      if(!confirm('確定結束「'+r.title+'」？將停止本人簽到，依簽到紀錄逐人增加出席及 '+reward+' 點。'))return;
      await ref.update({state:'settling',reward,closedBy:user.uid,closedAt:stamp()});
      if(active()){say('已關閉簽到，結算完成後可從歷屆例會查看。');await refresh(r.id);}
    });
    const row=node('div','','round-controls');
    row.append(label,end);box.append(row);
  }
}
