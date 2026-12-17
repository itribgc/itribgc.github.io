import {time,registrations,directory,report,download} from './reports.mjs?v=survey1';
import {choiceLabel,choices,sources} from './survey.mjs';
import {showResponse,surveyForm} from './survey-form.mjs';
import {watchAttendance} from '../attendance/access.mjs';
const root=document.querySelector('#club-rounds'),view=root.dataset.view;
const el=key=>root.querySelector('[data-'+key+']'),db=firebase.firestore();
const rounds=db.collection('clubMeetingRounds'),jobs=db.collection('clubMeetingJobs');
const stamp=()=>firebase.firestore.FieldValue.serverTimestamp(),ts=d=>firebase.firestore.Timestamp.fromDate(d);
const local=s=>ts(new Date(s+':00+08:00'));

const text=(tag,value)=>{const e=document.createElement(tag);e.textContent=value;return e;};
const weekStart=()=>{const d=new Date(Date.now()+28800000);return Date.UTC(d.getUTCFullYear(),d.getUTCMonth(),d.getUTCDate()-((d.getUTCDay()+6)%7))-28800000;};
const labels={scheduled:'待發布',open:'報名中',closed:'報名已關閉',settling:'結算中',archived:'已封存'};
let generation=0,stop=()=>{},stopRoster=()=>{};
firebase.auth().onAuthStateChanged(user=>{
  ++generation;stop();stopRoster();stopRoster=()=>{};
  el('body').hidden=true;el('detail').replaceChildren();el('round').replaceChildren();
  el('publish').reset();el('status').textContent='正在確認例會權限…';
  stop=watchAttendance(db,user,(allowed,staff)=>{
    stopRoster();
    const version=++generation,alive=()=>version===generation;
    el('body').hidden=true;el('editor').hidden=true;el('detail').replaceChildren();el('round').replaceChildren();
    if(!allowed||(['admin','history','overview'].includes(view)&&!staff)){el('status').textContent=user?'此功能目前僅供具資格的測試帳號。':'請先登入社員帳號。';return;}
    const admin=view==='admin',board=admin||view==='overview'||view==='history',detail=el('detail');
    const readMembers=()=>directory(db,window.BGCMemberLabPolicy.ADMIN_UID);
    let items=[],members=new Map(),current=0,listVersion=0,busy=false;
    const say=s=>{if(alive())el('status').textContent=s;};
    const error=e=>e.code==='permission-denied'?'操作未完成，請確認名單、時段與權限後更新場次。':e.message;
    function button(title,work){
      const b=text('button',title);b.type='button';b.onclick=async()=>{if(busy)return;busy=true;b.disabled=true;
        try{await work();}catch(e){say(error(e));}finally{busy=false;b.disabled=false;}};return b;
    }
    async function list(wanted=el('round').value){
      const seq=++listVersion;
      const monday=weekStart();
      const query=view==='overview'?rounds.where('starts','>=',ts(new Date(monday))).where('starts','<',ts(new Date(monday+7*86400000))):view==='history'?rounds.where('state','==','archived'):admin?rounds:rounds.where('state','in',['open','closed','settling']);
      const snap=await query.get({source:'server'});if(!alive()||seq!==listVersion)return;
      items=snap.docs.map(d=>({id:d.id,...d.data()})).sort((a,b)=>b.starts.toMillis()-a.starts.toMillis());
      if(view==='overview')items=items.filter(r=>r.state!=='scheduled');
      el('round').replaceChildren(...items.map(r=>new Option(r.title+' · '+time(r.starts),r.id)));
      if(items.some(r=>r.id===wanted))el('round').value=wanted;
      if(wanted && !items.some(r=>r.id===wanted) && wanted===new URLSearchParams(location.search).get('id')){
        el('round').selectedIndex=-1;detail.textContent='通知中的例會目前無法報名，請從場次選單查看其他例會。';return;
      }
      await show();
    }
    function actionNote(r){return r.state==='open'&&Date.now()>=r.deadline.toMillis()?'報名已截止':labels[r.state];}
    async function show(){
      stopRoster();stopRoster=()=>{};
      const seq=++current,r=items.find(r=>r.id===el('round').value);detail.replaceChildren();
      if(!r){detail.textContent=view==='overview'?'本週沒有已發布的例會。':'目前沒有可顯示的例會。';return;}
      const ref=rounds.doc(r.id),parts=ref.collection('participants'),arrivals=ref.collection('arrivals');
      const active=()=>alive()&&seq===current&&firebase.auth().currentUser?.uid===user.uid;
      const readPeople=()=>registrations(firebase.app().options.projectId,user,r.id,board);
      const readArrivals=()=> (board?arrivals:arrivals.doc(user.uid)).get({source:'server'});
      const [entries,a]=await Promise.all([readPeople(),readArrivals()]);
      if(!alive()||seq!==current)return;
      function panel(title){
        const box=document.createElement('fieldset');
        box.append(text('legend',title));
        detail.append(box);
        return box;
      }
      const info=panel(r.title);
      info.append(text('p',actionNote(r)+' · 報名截止 '+time(r.deadline)+' · 例會開始 '+time(r.starts)+' · 簽到獎勵 '+r.reward+' 點'));
      if(board){
        const receipts=snap=>new Map(snap.docs.map(d=>[d.id,d.data()]));
        let signed=receipts(a),people=entries;
        const roster=panel('報名結果與簽到狀況'),counts=text('p','');
        const controls=text('div','');controls.className='round-controls';
        const select=(label,choices)=>{
          const field=document.createElement('select');field.setAttribute('aria-label',label);
          field.append(...choices.map(x=>new Option(x,x)));return field;
        };
        function searchBox(label){
          const field=document.createElement('input');field.type='search';field.placeholder=label;
          field.setAttribute('aria-label',label);return field;
        }
        const filter=select('篩選簽到狀況',['全部狀態','未簽到','已簽到','幹部補簽']);
        const choice=select('篩選開桌意願',['全部意願',...Object.values(choices)]);
        const search=searchBox('搜尋姓名或桌遊'),ul=document.createElement('ul');
        controls.append(search,choice,filter);
        const totals=text('div','');totals.className='survey-totals';
        const exports=text('div','');exports.className='round-controls';
        roster.append(counts,totals,controls,exports,ul);
        const unregistered=panel('未報名社員');
        const missingCount=text('p',''),missingList=document.createElement('ul');
        const scope=select('未報名範圍',['本場範圍','尚未開放','全部有效社員']);
        const findMissing=searchBox('搜尋未報名社員姓名');
        const missingTools=text('div','');missingTools.className='round-controls';
        missingTools.append(scope,findMissing);
        unregistered.append(missingCount,text('small','依目前啟用的社員名單比對，已停用帳號不列入。歷屆場次也使用目前名單。'),missingTools,missingList);
        function exportButton(kind){
          return button('匯出'+kind+' CSV',async()=>{
            const [profiles,participants,receiptsSnap,latest]=await Promise.all([readMembers(),readPeople(),readArrivals(),ref.get({source:'server'})]);
            if(!active())return;
            const data=report(profiles,participants,receipts(receiptsSnap));
            if(kind==='未報名社員')data.missing=byScope(data.missing);
            download(latest.data(),data,kind);
            say('已匯出'+kind+'，共 '+(kind==='未報名社員'?data.missing:data.registered).length+' 人。');
          });
        }
        exports.append(exportButton('報名結果'),exportButton('簽到名單'));
        exports.append(text('small','匯出本場全部報名者，不受搜尋與篩選影響。時間採臺灣時間。'));
        missingTools.append(exportButton('未報名社員'));
        unregistered.append(text('small','依上方範圍匯出，不受姓名搜尋影響。'));
        const byScope=rows=>rows.filter(m=>scope.value==='全部有效社員'||m.eligible===(scope.value==='本場範圍'));
        function draw(){
          const {registered,missing}=report(members,people,signed);
          const checked=registered.filter(m=>m.arrival).length,pending=missing.filter(m=>m.eligible).length;
          counts.textContent='已報名 '+registered.length+' 人 · 已簽到 '+checked+' 人 · 未簽到 '+(registered.length-checked)+' 人';
          totals.replaceChildren(...Object.entries(choices).map(([value,title])=>
            text('span',title+' '+registered.filter(m=>m.choice===value).length+' 人')));
          const guests=registered.filter(m=>m.guest).length;
          if(guests)totals.append(text('span','希望帶朋友 '+guests+' 人（待確認）'));
          missingCount.textContent='本場範圍未報名 '+pending+' 人 · 尚未開放 '+(missing.length-pending)+' 人';
          missingList.replaceChildren();
          for(const m of byScope(missing)){
            if(m.name.includes(findMissing.value.trim()))missingList.append(text('li',m.name+(m.eligible?'':' · 尚未開放')));
          }
          if(!missingList.children.length)missingList.append(text('li','沒有符合條件的未報名社員。'));
          ul.replaceChildren();
          const term=search.value.trim().toLowerCase();
          for(const m of registered){
            const state=m.arrival?'已簽到':'未簽到';
            const matched=m.name.toLowerCase().includes(term)||m.plans.some(plan=>
              [...Object.keys(sources),'legacyGame'].some(k=>plan[k]?.toLowerCase().includes(term)));
            if(!matched||!['全部狀態',state,m.method].includes(filter.value)||
              !['全部意願',choiceLabel(m.choice)].includes(choice.value))continue;
            const li=text('li','');li.className='attendance-person';
            const body=text('div','');body.className='round-record';
            body.append(text('strong',m.name+' · '+(m.arrival?'已簽到（'+m.method+'）':state)+(m.access==='本場範圍'?'':' · '+m.access)));
            showResponse(body,m);
            body.append(text('small','報名時間 '+time(m.created)),text('small','最後修改時間 '+time(m.modified)));
            if(m.arrival)body.append(text('small','簽到時間 '+time(m.arrival.at)+(m.method==='幹部補簽'?' · '+m.actor+' · '+m.arrival.reason:'')));
            li.append(body);
            if(!m.arrival&&m.access==='本場範圍'&&['open','closed'].includes(r.state)&&Date.now()>=r.starts.toMillis()){
              li.append(button('補簽',async()=>{
                const reason=prompt('請填寫「'+m.name+'」補簽原因')?.trim();if(!reason)return;
                if(reason.length>200)throw Error('補簽原因請控制在 200 字以內。');
                await arrivals.doc(m.uid).set({actor:user.uid,at:stamp(),reason});
                if(active()){await show();say('已補簽，封存時結算。');}
              }));
            }
            ul.append(li);
          }
          if(!ul.children.length)ul.append(text('li','沒有符合條件的報名社員。'));
        }
        scope.onchange=filter.onchange=choice.onchange=search.oninput=findMissing.oninput=draw;
        draw();
        if(view==='overview' && r.state!=='archived'){
          const onError=e=>{if(active())say(error(e));};
          const listeners=[arrivals.onSnapshot(snap=>{
            if(active()&&!snap.metadata.fromCache){signed=receipts(snap);draw();}
          },onError)];
          if(r.state==='open'){
            let revision=0;
            listeners.push(parts.onSnapshot(async snap=>{
              if(!active()||snap.metadata.fromCache)return;
              const token=++revision;
              const stored=new Map(people.map(p=>[p.uid,Date.parse(p.modified)]));
              if(stored.size===snap.size&&snap.docs.every(d=>stored.get(d.id)===d.data().at?.toMillis()))return;
              try{const rows=await readPeople();if(active()&&token===revision){people=rows;draw();}}catch(e){onError(e);}
            },onError));
          }
          stopRoster=()=>listeners.forEach(unsubscribe=>unsubscribe());
        }
        if(!admin)return;
        if(r.seatingId){
          const link=text('a','前往例會管理，編輯本場桌次');link.href='/meetings/admin/?id='+encodeURIComponent(r.seatingId);info.append(link);
        }else if(['closed','settling'].includes(r.state)||(r.state==='open'&&Date.now()>=r.deadline.toMillis())){
          info.append(text('p','報名已關閉，排程正在準備開桌草稿。稍後按「更新場次」即可查看。'));
        }
        if(['scheduled','open'].includes(r.state)){
          info.append(button('手動關閉報名',async()=>{if(confirm('關閉後停止接受報名與發送提醒，已報名者仍可簽到。')){await ref.update({state:'closed'});await list(r.id);}}));
          const mode=document.createElement('select');mode.setAttribute('aria-label','提醒時間');mode.append(...[['now','立即提醒'],['once','指定時間提醒'],['weekly','每週固定提醒']].map(([k,v])=>new Option(v,k)));
          const at=document.createElement('input');at.type='datetime-local';at.setAttribute('aria-label','首次提醒時間（臺灣）');
          const reminders=panel('提醒尚未報名的社員');
          const controls=document.createElement('div');controls.className='round-controls';reminders.append(controls);
          controls.append(mode,at,button('新增報名提醒',async()=>{
            const due=mode.value==='now'?ts(new Date()):local(at.value);
            if(due.toMillis()<r.opens.toMillis()||due.toMillis()>=r.deadline.toMillis()||r.deadline.toMillis()<=Date.now())throw Error('提醒須安排在報名期間內。');
            await jobs.add({sid:r.id,kind:'remind',weekly:mode.value==='weekly',due,by:user.uid});await show();say('提醒已排入發送。');}));
          const schedules=await jobs.where('sid','==',r.id).get({source:'server'});
          if(seq!==current||!alive())return;
          for(const doc of schedules.docs){const j=doc.data();if(!j.due)continue;
            const line=text('div',(j.kind==='publish'?'發布通知':'報名提醒')+' · '+time(j.due)+(j.weekly?' · 每週':''));
            if(j.kind==='remind')line.append(button('取消提醒',async()=>{await doc.ref.delete();await show();}));reminders.append(line);}
        }
        if(['open','closed'].includes(r.state)){
          const amount=document.createElement('input');amount.type='number';amount.min='0';amount.max='1000000';amount.value=r.reward;
          const label=text('label','封存時每位簽到社員獲得點數');label.append(amount);
          panel('例會封存與點數').append(label,button('結束例會並封存',async()=>{
            const reward=Number(amount.value);if(!amount.value||!Number.isSafeInteger(reward)||reward<0||reward>1000000)throw Error('請填寫有效獎勵點數。');
            if(!confirm('確定結束「'+r.title+'」？將立即停止簽到，依最終簽到紀錄逐人增加出席及 '+reward+' 點。'))return;
            await ref.update({state:'settling',reward,closedBy:user.uid,closedAt:stamp()});await list(r.id);say('已關閉簽到。結算成功後可在歷屆例會查看。');}));
        }
        return;
      }
      const p=entries[0];
      const personal=p||a.exists||view==='checkin'?panel('我的報名與簽到'):info;
      personal.append(text('p',p?'已報名':'尚未報名'));
      if(p){
        if(view!=='checkin')showResponse(personal,p);
        personal.append(text('div','報名時間 '+time(p.created)),text('div','最後修改時間 '+time(p.modified)+'（臺灣時間）'));
        if(r.state==='closed'&&r.seatingId){
          const link=text('a','前往本場例會選位');link.href='/meetings/?id='+encodeURIComponent(r.seatingId);personal.append(link);
        }
      }
      if(a.exists)personal.append(text('strong','已簽到 · '+time(a.data().at)));
      if(p&&!a.exists&&['open','closed'].includes(r.state)&&Date.now()>=r.starts.toMillis()){
        personal.append(button('本人簽到',async()=>{
          await db.runTransaction(async tx=>{const receipt=arrivals.doc(user.uid);if(!(await tx.get(receipt)).exists)tx.set(receipt,{at:stamp(),actor:user.uid,reason:'本人簽到'});});
          await show();say('簽到成功，出席與點數會在封存後結算。');}));}
      if(r.state!=='open'||Date.now()>=r.deadline.toMillis()||view==='checkin')return;
      const form=surveyForm(p,async data=>{
        if(busy||!active())throw Error('場次正在更新，請稍後再試。');
        if(Date.now()>=r.deadline.toMillis())throw Error('本場報名已截止，無法再修改。');
        busy=true;
        try{
          try{await parts.doc(user.uid).set({...data,at:stamp()});}
          catch(err){throw Error(error(err));}
          if(!active())return;
          const result=p?'已更新報名資料。':'報名成功，已列入本場參與名單。';
          say(result);
          try{await show();}
          catch(err){say(result+' 目前無法重新讀取，請按「更新場次」。');return;}
          if(alive()&&el('round').value===r.id)el('status').scrollIntoView({block:'nearest'});
        }finally{busy=false;}
      });
      const registration=panel(p?'管理本場報名':'填寫報名資料');
      if(p){
        const details=document.createElement('details');
        details.append(text('summary','修改報名與開桌意願'),form);
        registration.append(details);
        registration.append(button('取消本場報名',async()=>{if(confirm('確定取消本場報名？')){await parts.doc(user.uid).delete();if(active()){await show();say('已取消本場報名。');}}}));
      }else registration.append(form);
    }
    el('publish').onsubmit=async e=>{
      e.preventDefault();if(busy||!admin)return;busy=true;
      try{const f=el('publish'),d=Object.fromEntries(new FormData(f)),opens=d.mode==='now'?ts(new Date()):local(d.opens),deadline=local(d.deadline),starts=local(d.starts);
        if(!(opens.toMillis()<deadline.toMillis()&&deadline.toMillis()<=starts.toMillis())||deadline.toMillis()<=Date.now()||(d.mode!=='now'&&opens.toMillis()<Date.now()))throw Error('請確認發布早於截止，截止不晚於例會開始，排程時間尚未經過。');
        const ref=rounds.doc(),batch=db.batch();batch.set(ref,{title:d.title.trim(),opens,deadline,starts,reward:Number(d.reward),by:user.uid,state:'scheduled',at:stamp()});
        batch.set(jobs.doc(ref.id),{sid:ref.id,by:user.uid,kind:'publish',weekly:d.mode==='weekly',due:opens});await batch.commit();f.reset();await list(ref.id);say('已排入發布，排程服務會在指定時間處理。');
      }catch(err){say(error(err));}finally{busy=false;}};
    el('round').onchange=()=>show().catch(e=>say(error(e)));
    async function refresh(wanted){
      if(board)members=await readMembers();
      if(alive())await list(wanted);
    }
    el('refresh').onclick=()=>refresh().catch(e=>say(error(e)));
    (async()=>{
      await refresh(new URLSearchParams(location.search).get('id')||'');if(!alive())return;
      el('editor').hidden=!admin;el('body').hidden=false;say('');
    })().catch(e=>say(error(e)));
  });
});
