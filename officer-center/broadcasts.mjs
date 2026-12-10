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
    const previous = (await tx.get(chat)).data();
    const now = firebase.firestore.FieldValue.serverTimestamp();
    tx.set(chat, {
      lastId: job.id, lastMode: 'official', lastText: text, lastAt: now,
      lastMemberId: previous?.lastMode === 'member' ? previous.lastId : previous?.lastMemberId ?? null
    }, {merge: true});
    tx.set(message, {senderMode:'official', text, sentAt:now, read:false});
    tx.set(chat.collection('replyAudit').doc(job.id), {senderUid:actorUid, sentAt:now});
    tx.set(receipt, {by:actorUid, at:now});
  });
}

export function broadcastCenter(root, db, user) {
  root.innerHTML = `<details><summary>訊息與通知中心</summary><h3>官方廣播</h3>
    <form><label>接收對象 <select><option value="staffPilot">現任幹部與管理員</option></select></label>
    <label>標題 <input name="title" required maxlength="100"></label>
    <label>訊息內容 <textarea name="body" rows="4" required maxlength="1899"></textarea></label>
    <button type="submit">預覽廣播</button></form>
    <section class="broadcast-preview" hidden><h4>發送前確認</h4><p class="audience"></p><p class="copy"></p>
    <button type="button" class="confirm">確認發送至幹部與管理員聊天室</button> <button type="button" class="back">返回編輯</button></section>
    <p role="status"></p><h3>發送紀錄</h3><div class="history"></div><button type="button" class="more" hidden>載入更早紀錄</button></details>`;
  const find = s => root.querySelector(s);
  const form = find('form'), preview = find('.broadcast-preview'), status = find('[role=status]');
  const history = find('.history'), more = find('.more'), jobs = db.collection('pilotOfficialBroadcasts');
  let live = true, busy = false, draft = null, cursor = null, started = false;
  const say = text => { if (live) status.textContent = text; };
  const setBusy = value => {
    busy = value;
    for (const button of root.querySelectorAll('button')) button.disabled = value;
  };
  function addRecord(job, prepend = false) {
    const data = job.data(), row = document.createElement('article');
    row.dataset.job = job.id;
    const title = document.createElement('strong'), detail = document.createElement('p'), retry = document.createElement('button');
    title.textContent = data.title;
    detail.textContent = (data.createdAt?.toDate().toLocaleString('zh-TW',{timeZone:'Asia/Taipei'}) || '') +
      ' · 幹部與管理員 ' + data.recipients.length + ' 人';
    retry.textContent = '查看進度／補送';
    retry.onclick = () => process(job, true);
    const audit = document.createElement('details'), summary = document.createElement('summary');
    summary.textContent = '查看發送內容';
    const copy = document.createElement('p'), author = document.createElement('small');
    copy.className = 'copy'; copy.textContent = data.body;
    author.textContent = '建立廣播的幹部 UID：' + data.senderUid;
    audit.append(summary, copy, author);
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
    const roles = await db.collection('clubRoles').where('active','==',true).get({source:'server'});
    if (!live) return;
    const eligible = new Set([window.BGCMemberLabPolicy.ADMIN_UID,...roles.docs.map(d=>d.id)]);
    const missing = recipients.filter(uid => !sent.has(uid) && eligible.has(uid));
    const skipped = recipients.length - sent.size - missing.length;
    const note = skipped ? ' 已略過 '+skipped+' 位卸任帳號。' : '';
    say('「'+job.data().title+'」已送達 '+sent.size+'／'+recipients.length+' 人。'+note);
    if (!missing.length || (ask && !window.confirm('補送「'+job.data().title+'」給尚未送達的 '+missing.length+' 位社員？'))) return;
    let delivered = sent.size;
    for (const uid of missing) {
      if (!live) return;
      try { await deliverBroadcast(db, job, uid, user.uid); delivered++; }
      catch (error) { if (error.code === 'unavailable') break; }
      say('已送達 '+delivered+'／'+recipients.length+' 人。'+note);
    }
    say('「'+job.data().title+'」已送達 '+delivered+'／'+recipients.length+' 人。'+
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
    setBusy(true);
    try {
      const roles = await db.collection('clubRoles').where('active','==',true).get({source:'server'});
      const recipients = [...new Set([window.BGCMemberLabPolicy.ADMIN_UID, ...roles.docs.map(doc => doc.id)])];
      const profiles = await Promise.all(recipients.map(uid => db.collection('users').doc(uid).get({source:'server'})));
      if (!live) return;
      draft = {ref:jobs.doc(), data:{title,body,audience:'staffPilot',recipients,senderUid:user.uid}};
      find('.audience').textContent = '現任幹部與管理員，共 '+recipients.length+' 人：'+profiles.map(d=>d.data()?.displayName || d.id).join('、');
      find('.copy').textContent = broadcastText(draft.data);
      form.hidden = true; preview.hidden = false; say('');
    } catch { say('讀取社員名單失敗，請重新預覽。'); }
    finally { if (live) setBusy(false); }
  };
  find('.back').onclick = () => { draft=null; form.hidden=false; preview.hidden=true; };
  find('.confirm').onclick = async () => {
    if (!draft || busy || !live) return;
    setBusy(true);
    try {
      const {ref,data} = draft;
      await db.runTransaction(async tx => {
        if (!(await tx.get(ref)).exists) tx.set(ref,{...data,createdAt:firebase.firestore.FieldValue.serverTimestamp()});
      });
      const job = await ref.get({source:'server'});
      if (!live) return;
      addRecord(job,true); draft=null; preview.hidden=true; form.reset(); form.hidden=false;
      await sendMissing(job,false);
    } catch { say('發送尚未確認，可重新確認或從發送紀錄查看進度。'); }
    finally { if (live) setBusy(false); }
  };
  return () => { live=false; draft=null; root.replaceChildren(); };
}
