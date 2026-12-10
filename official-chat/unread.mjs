/* Each Firestore message query is limited to 25 by the chat rules. */
export function watchPersonalUnread(messages, update) {
  const query = messages.where('senderMode', '==', 'official').where('read', '==', false);
  const pages = [];

  function stopFrom(index) {
    for (const page of pages.splice(index)) page.stop();
  }

  function listen(index, cursor) {
    const page = {size: 0, boundary: null};
    pages.push(page);
    const batch = (cursor ? query.startAfter(cursor) : query).limit(25);
    page.stop = batch.onSnapshot({includeMetadataChanges: true}, snapshot => {
      if (pages[index] !== page || snapshot.metadata.fromCache || snapshot.metadata.hasPendingWrites) return;
      page.size = snapshot.size;
      const next = snapshot.size === 25 ? snapshot.docs[24] : null;
      if (page.boundary !== (next?.id ?? null)) {
        stopFrom(index + 1);
        page.boundary = next?.id ?? null;
        if (next) listen(index + 1, next);
      }
      page.ready = true;
      if (pages.every(p => p.ready)) update(pages.reduce((sum, p) => sum + p.size, 0));
    }, () => {
      if (pages[index] === page) {
        stopFrom(0);
        update(0);
      }
    });
  }
  listen(0, null);
  return () => stopFrom(0);
}
