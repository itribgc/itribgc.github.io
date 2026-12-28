// Only the forum uses this action. Author removal still goes through
// BGCDiscussion.removeComment, including when the author is the administrator.
function sameTarget(current, original, postPath) {
  const sameTime = (a, b) => a === b || a?.isEqual?.(b) === true;
  return current.postPath === postPath && current.uid === original.uid &&
    current.content === original.content && sameTime(current.createdAt, original.createdAt) &&
    sameTime(current.deletedAt, original.deletedAt) && sameTime(current.editedAt, original.editedAt);
}

export async function eraseForumComment({db, postPath, getLikeCount, allowed}, row) {
  if (!allowed() || !/^guide:[^/]+$/.test(postPath) || row.data.postPath !== postPath) throw Error('forbidden');
  const comment = db.collection('comments').doc(row.id);
  const erase = () => db.runTransaction(async tx => {
    if (!allowed()) throw Error('forbidden');
    const snap = await tx.get(comment);
    if (!snap.exists) return false;
    const data = snap.data();
    // Never delete an edit made while a moderator was reading the confirmation.
    // Likes can change safely: use the count at commit time, including retries.
    if (!sameTarget(data, row.data, postPath)) throw Error('changed');
    const likes = getLikeCount(data);
    if (likes) {
      const counter = db.collection('forumCommentXp').doc(data.uid);
      const field = firebase.firestore.FieldValue;
      tx.set(counter, {total: field.increment(likes), last: row.id, at: field.serverTimestamp()}, {merge: true});
    }
    if (!allowed()) throw Error('forbidden');
    tx.delete(comment);
    return true;
  });
  try {
    return await erase();
  } catch (error) {
    // Rules can see a competing delete or like before the SDK sees the
    // transaction precondition failure. A missing source is already done.
    if (!allowed() || error.code !== 'permission-denied') throw error;
    const live = await comment.get({source: 'server'});
    if (!live.exists) return false;
    if (!sameTarget(live.data(), row.data, postPath)) throw Error('changed');
    if (getLikeCount(live.data()) !== getLikeCount(row.data)) return erase();
    throw error;
  }
}

export function forumModeration(options) {
  const dialog = document.createElement('dialog');
  dialog.className = 'forum-purge-dialog';
  dialog.setAttribute('aria-labelledby', 'forum-purge-title');
  dialog.setAttribute('aria-describedby', 'forum-purge-note');
  dialog.innerHTML = `<h3 id="forum-purge-title">完全刪除這則留言？</h3>
    <p class="excerpt"></p>
    <p id="forum-purge-note">留言和留言框都會永久移除，無法復原。其他人的回覆與已獲得的 XP 會保留。</p>
    <p role="alert"></p>
    <div class="actions"><button type="button" autofocus>取消</button>
      <button type="button" class="confirm">完全刪除</button></div>`;
  const [cancel, confirm] = dialog.querySelectorAll('button');
  const excerpt = dialog.querySelector('.excerpt'), error = dialog.querySelector('[role=alert]');
  let target, pending = false;
  document.body.append(dialog);
  dialog.oncancel = e => { if (pending) e.preventDefault(); };
  cancel.onclick = () => { if (!pending) dialog.close(); };
  dialog.onclose = () => { if (!dialog.open) { target = null; excerpt.textContent = ''; } };
  confirm.onclick = async () => {
    if (pending || !dialog.open || !target || !options.allowed()) return;
    const row = target;
    pending = confirm.disabled = cancel.disabled = true;
    confirm.textContent = '刪除中…';
    try {
      await eraseForumComment(options, row);
      if (!dialog.isConnected) return;
      dialog.close();
      // The live count and surviving replies come from the existing listener.
      window.dispatchEvent(new CustomEvent('bgc-xp-refresh'));
    } catch (e) {
      const changed = e.message === 'changed';
      error.textContent = changed ? '這則留言剛有變動，請取消後重新確認。' :
        (e.code === 'permission-denied' || e.message === 'forbidden') ?
          '目前沒有完全刪除的權限。' : '尚未確認刪除結果，請檢查網路後重試。';
      if (changed) target = null;
    } finally {
      pending = cancel.disabled = false;
      confirm.disabled = !target;
      confirm.textContent = '完全刪除';
    }
  };
  function open(row) {
    if (pending || dialog.open || !options.allowed()) return;
    target = row;
    confirm.disabled = false;
    error.textContent = '';
    const data = row.data;
    const text = Array.from(data.content || '');
    excerpt.textContent = options.formatTime(data.createdAt) + '　' + (Object.hasOwn(data, 'deletedAt') ?
      '該留言已被作者刪除' : data.displayName + '「' + text.slice(0, 70).join('') + (text.length > 70 ? '…' : '') + '」');
    dialog.showModal();
  }
  return {
    attach(list, rows) {
      if (!options.allowed()) return;
      for (const row of rows) {
        const card = document.getElementById('comment-' + row.id);
        if (!card || !list.contains(card)) continue;
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'firebase-purge-btn';
        button.textContent = '完全刪除';
        button.setAttribute('aria-haspopup', 'dialog');
        button.onclick = () => open(row);
        const actions = card.querySelector('.firebase-comment-owner-actions') || card.querySelector('.firebase-comment-footer');
        (actions || card).append(button);
      }
    },
    dispose() {
      if (dialog.open) dialog.close();
      dialog.remove();
    }
  };
}
