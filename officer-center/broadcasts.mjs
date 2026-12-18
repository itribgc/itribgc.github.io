import {articlePicker,articleAnchor} from './promotions.mjs?v=20261218r';
import {articleInfo} from '../site-notices/articles.mjs?v=20261218r';
async function activeRecipients(db){
  const [roles,disabled]=await Promise.all([
    db.collection('clubRoles').where('active','==',true).get({source:'server'}),
    db.collection('clubAccess').where('enabled','==',false).get({source:'server'})
  ]);
  const blocked=new Set(disabled.docs.map(doc=>doc.id));
  return {docs:roles.docs.filter(doc=>!blocked.has(doc.id))};
}
import {scheduleCenter, readSchedule} from './schedules.mjs?v=20261218r';
export function broadcastText({title, body}) {
  return title + '\n' + body;
}

export async function deliverBroadcast(db, job, uid, actorUid) {
  const chat = db.collection('pilotOfficialChats').doc(uid);
  const message = chat.collection('messages').doc(job.id);
  const receipt = job.ref.collection('deliveries').doc(uid);
  const text = broadcastText(job.data());
  return db.runTransaction(async tx => {
    if ((await tx.get(receipt)).exists) return;
    const now = firebase.firestore.FieldValue.serverTimestamp();
    const {group,title,body,target=''}=job.data();
    if(group==='all'){
      // A notice, its delivery receipt and a durable push job are one transaction.
      // Do not edit the conversation or its unread counter.
      tx.set(chat.collection('notices').doc(job.id),{title,body,target,at:now});
      tx.set(receipt,{by:actorUid,at:now});
      tx.set(db.collection('clubMeetingJobs').doc('notice-'+job.id+'-'+uid),
        {kind:'announcement',bid:job.id,uid,due:now});
      return;
    }
    const previous = (await tx.get(chat)).data();
    tx.set(chat, {
      lastId: job.id, lastMode: 'official', lastText: text, lastAt: now,
      lastMemberId: previous?.lastMode === 'member' ? previous.lastId : previous?.lastMemberId ?? null
    }, {merge: true});
    tx.set(message, {senderMode:'official', text, sentAt:now, read:false,...(target?{target}:{})});
    tx.set(chat.collection('replyAudit').doc(job.id), {senderUid:actorUid, sentAt:now});
    tx.set(receipt, {by:actorUid, at:now});
  }).catch(async error=>{
    // Two operators can retry the same row. The winning write can cause the
    // other transaction to be rejected by create-only rules before a retry.
    const committed=await receipt.get({source:'server'}).catch(()=>null);
    if(!committed?.exists||committed.metadata.hasPendingWrites||!committed.data()?.at)throw error;
  });
}

export function broadcastCenter(root, db, user) {
  root.innerHTML = `<details><summary>訊息與通知中心</summary><h3>官方廣播</h3>
    <p>測試期間僅寄給幹部與管理員。全體廣播會出現在通知鈴鐺，指定社員則收到私人訊息。已開啟手機通知的收件人會一併收到推播。</p>
    <form><label>接收對象 <select name="group"><option value="all">全體社員</option><option value="selected">指定社員</option></select></label>
    <label>標題 <input name="title" required maxlength="100"></label>
    <label>訊息內容 <textarea name="body" rows="4" required maxlength="1899"></textarea></label>
    <label>發送時間 <select name="period"><option value="now">立即發送</option><option value="once">指定日期時間</option><option value="weekly">每週重複</option></select></label>
    <label class="when" hidden>首次發送（臺灣時間）<input name="when" type="datetime-local"></label>
    <button type="submit">預覽廣播</button></form>
    <section class="broadcast-preview" hidden><h4>發送前確認</h4><p class="delivery-channels"></p><fieldset class="recipient-picker" hidden><legend>勾選本次收件人</legend><div></div></fieldset><p class="audience" aria-live="polite"></p><p class="timing"></p><p class="copy"></p><p class="promotion-preview"></p>
    <button type="button" class="confirm">確認發送</button> <button type="button" class="back">返回編輯</button></section>
    <p role="status"></p><section class="schedule-list"></section><h3>發送紀錄</h3><div class="history"></div><button type="button" class="more" hidden>載入更早紀錄</button></details>`;
  const find = s => root.querySelector(s);
  const form = find('form'), preview = find('.broadcast-preview'), status = find('[role=status]');
  const history = find('.history'), more = find('.more'), jobs = db.collection('pilotOfficialBroadcasts');
  let live = true, busy = false, draft = null, cursor = null, started = false;
  const say = text => { if (live) status.textContent = text; };
  const confirmButton = find('.confirm');
  const picker = find('.recipient-picker');
  const setBusy = value => {
    busy = value;
    for (const button of root.querySelectorAll('button')) button.disabled = value;
    picker.disabled = value;
    confirmButton.disabled = value || !draft?.data.recipients.length;
  };
  const promotion=articlePicker(form,db),lookup=articleInfo(db);
  const schedules = scheduleCenter(find('.schedule-list'),db,user,say);
  form.elements.period.onchange = () => { find('.when').hidden = form.elements.period.value === 'now'; };
  function addRecord(job, prepend = false) {
    const data = job.data(), row = document.createElement('article');
    row.dataset.job = job.id;
    const title = document.createElement('strong'), detail = document.createElement('p'), retry = document.createElement('button');
    title.textContent = data.title;
    detail.textContent = (data.createdAt?.toDate().toLocaleString('zh-TW',{timeZone:'Asia/Taipei'}) || '') +
      (data.group==='all'?' · 全體社員 ':data.group==='selected'?' · 指定社員 ':' · 社員 ') + data.recipients.length + ' 人';
    retry.textContent = '查看進度／補送';
    retry.onclick = () => process(job, true);
    const audit = document.createElement('details'), summary = document.createElement('summary');
    summary.textContent = '查看發送內容';
    const copy = document.createElement('p'), author = document.createElement('small');
    copy.className = 'copy'; copy.textContent = data.body;
    if(data.target)audit.addEventListener('toggle',async()=>{
      if(!audit.open||copy.querySelector('a'))return;
      const meta=await lookup(data.target);
      if(live&&meta&&!copy.querySelector('a'))copy.append(document.createElement('br'),articleAnchor(meta));
    });
    author.textContent = '建立廣播的幹部 UID：' + data.senderUid;
    const addresses = document.createElement('details'), recipientsTitle = document.createElement('summary');
    recipientsTitle.textContent = '查看原始收件名單（'+data.recipients.length+' 人）';
    const names = document.createElement('ul');
    addresses.append(recipientsTitle, names);
    let loadingNames = false;
    addresses.ontoggle = async () => {
      if (!addresses.open || loadingNames || names.childElementCount) return;
      loadingNames = true;
      try {
        const profiles = await Promise.all(data.recipients.map(uid => db.collection('users').doc(uid).get()));
        if (!live) return;
        for (const profile of profiles) {
          const item = document.createElement('li');
          item.textContent = profile.data()?.displayName || profile.id;
          names.append(item);
        }
      } catch { say('收件名單讀取失敗，請收合後再展開。'); }
      finally { loadingNames = false; }
    };
    audit.append(summary, copy, author, addresses);
    row.append(title, detail, audit, retry);
    if (!history.querySelector('[data-job="'+job.id+'"]')) prepend ? history.prepend(row) : history.append(row);
  }
  async function loadPage() {
    if (busy || !live) return;
    setBusy(true);
    try {
      const query = jobs.orderBy('createdAt','desc');
      const page = await (cursor ? query.startAfter(cursor) : query).limit(10).get({source:'server'});
      if (!live) return;
      for (const job of page.docs) addRecord(job);
      cursor = page.docs.at(-1) || cursor;
      more.hidden = page.size < 10;
      started = true;
    } catch { say('無法取得發送紀錄，請重新開啟通知中心。'); }
    finally { if (live) setBusy(false); }
  }
  find('details').ontoggle = e => { if (e.target.open && !started) loadPage(); };
  more.onclick = loadPage;

  async function sendMissing(job, ask) {
    const recipients = job.data().recipients;
    const receipts = await job.ref.collection('deliveries').get({source:'server'});
    if (!live) return;
    const sent = new Set(receipts.docs.map(doc => doc.id));
    const roles = await activeRecipients(db);
    if (!live) return;
    const eligible = new Set([window.BGCMemberLabPolicy.ADMIN_UID,...roles.docs.map(d=>d.id)]);
    const missing = recipients.filter(uid => !sent.has(uid) && eligible.has(uid));
    const skipped = recipients.length - sent.size - missing.length;
    const note = skipped ? ' 已略過 '+skipped+' 位卸任帳號。' : '';
    say('「'+job.data().title+'」已送達 '+sent.size+'／'+recipients.length+' 人（站內送達，不代表手機已收到）。'+note);
    if (!missing.length || (ask && !window.confirm('補送「'+job.data().title+'」給尚未送達的 '+missing.length+' 位社員？'))) return;
    let delivered = sent.size;
    for (const uid of missing) {
      if (!live) return;
      try { await deliverBroadcast(db, job, uid, user.uid); delivered++; }
      catch (error) { if (error.code === 'unavailable') break; }
      say('已送達 '+delivered+'／'+recipients.length+' 人（站內送達，不代表手機已收到）。'+note);
    }
    say('「'+job.data().title+'」已送達 '+delivered+'／'+recipients.length+' 人（站內送達，不代表手機已收到）。'+
      note + (delivered + skipped < recipients.length ? '可從發送紀錄重試。' : ''));
  }
  async function process(job, ask) {
    if (busy || !live) return;
    setBusy(true);
    try { await sendMissing(job, ask); }
    catch { say('無法確認進度，請稍後從發送紀錄重試。'); }
    finally { if (live) setBusy(false); }
  }
  form.onsubmit = async e => {
    e.preventDefault();
    if (busy || !live) return;
    const title = form.elements.title.value.trim(), body = form.elements.body.value.trim();
    if (!title || !body) { say('請填寫標題及內容。'); return; }
    let timing,link;
    try { timing = readSchedule(form.elements.period.value,form.elements.when.value);
      setBusy(true);link=await promotion.read();
      if(!live)return;
    }
    catch (error) { say(error.message); if(live)setBusy(false);return; }
    try {
      const roles = await activeRecipients(db);
      const recipients = [...new Set([window.BGCMemberLabPolicy.ADMIN_UID, ...roles.docs.map(doc => doc.id)])];
      const profiles = await Promise.all(recipients.map(uid => db.collection('users').doc(uid).get({source:'server'})));
      if (!live) return;
      const selectedMode = form.elements.group.value === 'selected';
      draft = {timing,ref:timing ? schedules.jobs.doc() : jobs.doc(), data:{title,body,target:link.target,group:selectedMode?'selected':'all',audience:'staffPilot',recipients:[],senderUid:user.uid}};
      const choices = picker.querySelector('div');
      choices.replaceChildren();
      picker.hidden = !selectedMode;
      if (selectedMode) {
        for (const profile of profiles) {
          const label = document.createElement('label'), check = document.createElement('input');
          check.type = 'checkbox';
          check.value = profile.id;
          label.append(check, profile.data()?.displayName || profile.id);
          choices.append(label);
        }
      }
      function updateRecipients() {
        const checked = new Set(Array.from(choices.querySelectorAll('input:checked'), input => input.value));
        const targets = profiles.filter(profile => !selectedMode || checked.has(profile.id));
        draft.data.recipients = targets.map(profile => profile.id);
        find('.audience').textContent = targets.length
          ? '本次收件人（'+targets.length+' 人）：'+targets.map(profile => profile.data()?.displayName || profile.id).join('、')
          : '請至少勾選一位收件人。';
        confirmButton.disabled = busy || !targets.length;
      }
      picker.onchange = updateRecipients;
      updateRecipients();
      find('.timing').textContent = timing ? (timing.repeat ? '每週，首次 ' : '單次，') + form.elements.when.value.replace('T',' ')+'（臺灣時間）' : '立即發送';
      confirmButton.textContent = timing ? '確認建立排程' : '確認發送';
      const page=find('.promotion-preview');
      page.replaceChildren();
      if(link.meta){
        const a=articleAnchor(link.meta);a.target='_blank';a.rel='noopener';page.append(a);
      }else page.textContent='純文字提醒';
      find('.copy').textContent = broadcastText(draft.data);
      find('.delivery-channels').textContent = selectedMode ? '指定社員只收到聊天室訊息與已啟用的手機通知。' :
        '全體廣播會送到通知鈴鐺及已啟用的手機，不會新增聊天室訊息。目前僅發送給幹部與管理員。';
      form.hidden = true; preview.hidden = false; say('');
    } catch { say('讀取社員名單失敗，請重新預覽。'); }
    finally { if (live) setBusy(false); }
  };
  find('.back').onclick = () => { draft=null; form.hidden=false; preview.hidden=true; };
  find('.confirm').onclick = async () => {
    if (!draft?.data.recipients.length || busy || !live) return;
    setBusy(true);
    try {
      const {ref,data,timing} = draft;
      if(data.target && !await articleInfo(db)(data.target)){
        say('文章已下架或無法讀取，請返回編輯重新選擇。');return;
      }
      if(!live)return;
      if (timing) {
        await schedules.create(ref,data,timing);
        if (!live) return;
        draft=null; preview.hidden=true; form.reset(); promotion.reset(); form.hidden=false; form.elements.period.onchange();
        say('排程已建立，可展開「管理廣播排程」查看。'); return;
      }
      await db.runTransaction(async tx => {
        const previous = await tx.get(ref);
        if (previous.exists) {
          const saved = previous.data();
          if (saved.group !== data.group || saved.title !== data.title || saved.body !== data.body || (saved.target||'')!==data.target ||
              saved.recipients.length !== data.recipients.length ||
              !data.recipients.every(uid => saved.recipients.includes(uid))) {
            throw new Error('broadcast-preview-changed');
          }
        } else {
          tx.set(ref,{...data,createdAt:firebase.firestore.FieldValue.serverTimestamp()});
        }
      });
      const job = await ref.get({source:'server'});
      if (!live) return;
      addRecord(job,true); draft=null; preview.hidden=true; form.reset(); promotion.reset(); form.hidden=false;
      await sendMissing(job,false);
    } catch (error) {
      if (error.message === 'broadcast-preview-changed') {
        say('這筆廣播已按原名單建立。請重新整理，在發送紀錄查看原名單及補送進度。');
      } else {
        say('發送尚未確認，可重新確認或從發送紀錄查看進度。');
      }
    }
    finally { if (live) setBusy(false); }
  };
  return () => { live=false; schedules.stop(); draft=null; root.replaceChildren(); };
}
