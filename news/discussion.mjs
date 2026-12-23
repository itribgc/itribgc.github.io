import {originals} from './originals.mjs?v=layout1';

// Imported copies share the public article's historic discussion. A new story
// keeps its identity across edits and stays inside the newsroom's staff scope.
export const discussionPath = id => originals.get(id) || 'news:' + id;
export const newsScope = db => db.doc('clubNewsActivity/staff');

export function discussionFor(db, id) {
  const path = discussionPath(id);
  if (originals.has(id)) return {path, scope: db};
  const scope = newsScope(db);
  return {path, scope, totals: scope.collection('totals').doc(id)};
}

// Never use a cached private tally as evidence of current access.
export function watchTotals(ref, current, render) {
  return ref.onSnapshot({includeMetadataChanges: true}, snap => {
    if (!current() || snap.metadata.fromCache || snap.metadata.hasPendingWrites) return;
    const data = snap.data();
    render(data?.likes ?? 0, data?.comments ?? 0);
  }, () => { if (current()) render(null, null); });
}
