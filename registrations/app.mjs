import {watchAttendance} from '../attendance/access.mjs';
const root=document.querySelector('#club-rounds'),view=root.dataset.view;
const el=key=>root.querySelector('[data-'+key+']'),db=firebase.firestore();
const rounds=db.collection('clubMeetingRounds'),jobs=db.collection('clubMeetingJobs');
const stamp=()=>firebase.firestore.FieldValue.serverTimestamp(),ts=d=>firebase.firestore.Timestamp.fromDate(d);
const local=s=>ts(new Date(s+':00+08:00'));
const time=t=>t?.toDate().toLocaleString('zh-TW',{timeZone:'Asia/Taipei'})||'';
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
    let items=[],names=new Map(),current=0,listVersion=0,busy=false;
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
      const [p,a]=await Promise.all([parts,arrivals].map(c=>(board?c:c.doc(user.uid)).get({source:'server'})));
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
        let signed=new Map(a.docs.map(d=>[d.id,d.data()])), people=p.docs.map(d=>({uid:d.id,...d.data()}));
        const counts=text('p','');
        const roster=panel('參與社員簽到狀況');
        roster.append(counts);
        const filter=document.createElement('select');filter.setAttribute('aria-label','篩選簽到狀況');
        filter.append(...['全部','未簽到','已簽到'].map(x=>new Option(x,x)));
        const search=document.createElement('input');search.type='search';search.placeholder='搜尋社員姓名';search.setAttribute('aria-label','搜尋社員姓名');
        const ul=document.createElement('ul');function draw(){
          counts.textContent='已報名 '+people.length+' 人 · 已簽到 '+signed.size+' 人 · 未簽到 '+people.filter(d=>!signed.has(d.uid)).length+' 人';
          ul.replaceChildren();for(const member of people){
            const uid=member.uid,n=names.get(uid)||'姓名待匯入',arr=signed.get(uid),state=arr?'已簽到':'未簽到';
            if(!n.includes(search.value.trim())||(filter.value!=='全部'&&filter.value!==state))continue;
            const li=document.createElement('li');li.className='attendance-person';
            li.append(text('span',n+' · '+state+(arr?' · '+time(arr.at):'')+' · '+member.choice+(member.game?' · '+member.game+'（'+member.minimum+'–'+member.maximum+' 人，'+member.minutes+' 分）':'')+(member.notes?' · '+member.notes:'')));
            if(!arr && ['open','closed'].includes(r.state)&&Date.now()>=r.starts.toMillis())li.append(button('補簽',async()=>{
              const reason=prompt('請填寫補簽原因')?.trim();if(!reason)return;
              await arrivals.doc(uid).set({actor:user.uid,at:stamp(),reason});await show();say('已補簽，封存時結算。');}));
            ul.append(li);
          }
          if(!ul.children.length)ul.append(text('li','沒有符合條件的社員。'));
        }filter.onchange=search.oninput=draw;draw();const filters=document.createElement('div');filters.className='round-controls';
        filters.append(filter,search);roster.append(filters,ul);
        if(view==='overview' && r.state!=='archived'){
          const listeners=[parts,arrivals].map((collection,i)=>collection.onSnapshot(snap=>{
            if(!alive()||seq!==current)return;
            if(i===0)people=snap.docs.map(d=>({uid:d.id,...d.data()}));
            else signed=new Map(snap.docs.map(d=>[d.id,d.data()]));
            draw();
          },e=>{if(alive()&&seq===current)say(error(e));}));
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
      const personal=panel('我的報名與簽到');
      personal.append(text('p',p.exists?'已報名 · '+p.data().choice:'尚未報名'));
      if(a.exists)personal.append(text('strong','已簽到 · '+time(a.data().at)));
      if(p.exists&&!a.exists&&['open','closed'].includes(r.state)&&Date.now()>=r.starts.toMillis()){
        personal.append(button('本人簽到',async()=>{
          await db.runTransaction(async tx=>{const receipt=arrivals.doc(user.uid);if(!(await tx.get(receipt)).exists)tx.set(receipt,{at:stamp(),actor:user.uid,reason:'本人簽到'});});
          await show();say('簽到成功，出席與點數會在封存後結算。');}));}
      if(r.state!=='open'||Date.now()>=r.deadline.toMillis()||view==='checkin')return;
      const form=document.createElement('form');form.innerHTML='<label>參與意願<select name="choice"><option>不開桌</option><option>主動開桌</option><option>需要時可協助</option></select></label><fieldset data-game><legend>開桌資訊</legend><label>遊戲名稱<input name="game" maxlength="100"></label><label>遊玩分鐘<input name="minutes" type="number" min="1"></label><label>最少人數<input name="minimum" type="number" min="1"></label><label>最多人數<input name="maximum" type="number" min="1"></label></fieldset><label>備註<input name="notes" maxlength="500"></label><button>儲存報名</button>';
      if(p.exists)for(const [k,v] of Object.entries(p.data())){if(form.elements[k])form.elements[k].value=v;}
      const toggle=()=>{form.querySelector('fieldset').hidden=form.querySelector('fieldset').disabled=form.elements.choice.value!=='主動開桌';};form.elements.choice.onchange=toggle;toggle();
      form.onsubmit=async e=>{e.preventDefault();if(busy)return;busy=true;try{const d=Object.fromEntries(new FormData(form));const data={choice:d.choice,notes:d.notes.trim(),game:(d.game||'').trim(),at:stamp()};
        for(const k of ['minutes','minimum','maximum'])data[k]=Number(d[k]||0);
        if(data.choice==='主動開桌'&&(!data.game||data.minutes<1||data.minimum<1||data.maximum<data.minimum))throw Error('請填寫遊戲名稱、時間及有效人數範圍。');
        await parts.doc(user.uid).set(data);await show();say('已儲存報名，已列入本場參與名單。');}catch(err){say(error(err));}finally{busy=false;}};
      const registration=panel('填寫報名資料');registration.append(form);
      if(p.exists)registration.append(button('取消本場報名',async()=>{if(confirm('確定取消本場報名？')){await parts.doc(user.uid).delete();await show();}}));
    }
    el('publish').onsubmit=async e=>{
      e.preventDefault();if(busy||!admin)return;busy=true;
      try{const f=el('publish'),d=Object.fromEntries(new FormData(f)),opens=d.mode==='now'?ts(new Date()):local(d.opens),deadline=local(d.deadline),starts=local(d.starts);
        if(!(opens.toMillis()<deadline.toMillis()&&deadline.toMillis()<=starts.toMillis())||deadline.toMillis()<=Date.now()||(d.mode!=='now'&&opens.toMillis()<Date.now()))throw Error('請確認發布早於截止，截止不晚於例會開始，排程時間尚未經過。');
        const ref=rounds.doc(),batch=db.batch();batch.set(ref,{title:d.title.trim(),opens,deadline,starts,reward:Number(d.reward),by:user.uid,state:'scheduled',at:stamp()});
        batch.set(jobs.doc(ref.id),{sid:ref.id,by:user.uid,kind:'publish',weekly:d.mode==='weekly',due:opens});await batch.commit();f.reset();await list(ref.id);say('已排入發布，排程服務會在指定時間處理。');
      }catch(err){say(error(err));}finally{busy=false;}};
    el('round').onchange=()=>show().catch(e=>say(error(e)));
    el('refresh').onclick=()=>list().catch(e=>say(error(e)));
    (async()=>{if(board){const [u,b]=await Promise.all(['users','pilotMemberPoints'].map(c=>db.collection(c).get({source:'server'})));
      const real=new Map(b.docs.map(d=>[d.id,d.data().realName]));names=new Map(u.docs.map(d=>[d.id,real.get(d.id)||d.data().displayName||'姓名待匯入']));}
      if(!alive())return;
      await list(new URLSearchParams(location.search).get('id')||'');if(!alive())return;
      el('editor').hidden=!admin;el('body').hidden=false;say('');
    })().catch(e=>say(error(e)));
  });
});
