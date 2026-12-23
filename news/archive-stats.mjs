// Use the exact key written by post-interactions.js. Only fetch totals, never
// the list of member IDs in likedBy or the contents of the comment thread.
export function postKey(path) {
  return encodeURIComponent(path).replaceAll('.', '%2E').replaceAll('%', '_');
}

function total(value) {
  const n = Number(value?.integerValue ?? value?.doubleValue);
  return Number.isSafeInteger(n) && n >= 0 ? n : null;
}

async function likes(base, path, options) {
  const url = base + '/postStats/' + encodeURIComponent(postKey(path)) + '?mask.fieldPaths=likeCount';
  const response = await fetch(url, options);
  if (response.status === 404) {
    const data = await response.json();
    return data.error?.status === 'NOT_FOUND' ? 0 : null;
  }
  if (!response.ok) return null;
  const doc = await response.json();
  if (!doc.name) return null;
  return doc.fields?.likeCount ? total(doc.fields.likeCount) : 0;
}

async function comments(base, path, options) {
  // Same filter as the detail page, including replies and retained placeholders.
  const response = await fetch(base + ':runAggregationQuery', {
    ...options, method: 'POST',
    headers: {...options.headers, 'Content-Type': 'application/json'},
    body: JSON.stringify({structuredAggregationQuery: {
      structuredQuery: {
        from: [{collectionId: 'comments'}],
        where: {fieldFilter: {field: {fieldPath: 'postPath'}, op: 'EQUAL', value: {stringValue: path}}}
      },
      aggregations: [{alias: 'total', count: {}}]
    }})
  });
  if (!response.ok) return null;
  const rows = await response.json();
  return total(rows.find(row => row.result?.aggregateFields)?.result.aggregateFields.total);
}

// One independent request per metric. A failed query must not turn into a zero.
export function readStats(project, user, path, signal) {
  const base = 'https://firestore.googleapis.com/v1/projects/' + encodeURIComponent(project) + '/databases/(default)/documents';
  const token = user.getIdToken();
  const read = query => token.then(value => {
    if (!signal.aborted) return query(base, path, {signal, cache: 'no-store', headers: {Authorization: 'Bearer ' + value}});
  }).catch(() => null);
  return {likes: read(likes), comments: read(comments)};
}
