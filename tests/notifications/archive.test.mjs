import assert from 'node:assert/strict';
import test from 'node:test';
import {postKey, readStats} from '../../news/archive-stats.mjs';

const path = '/example/2026-04-08-Orientation/';
const user = {getIdToken: async () => 'fixture'};
const stats = (signal = new AbortController().signal) => {
  const {likes, comments} = readStats('demo-club-chat', user, path, signal);
  return Promise.all([likes, comments]);
};

test('archive keeps case, dots, non-ASCII titles and trailing slash in the original postStats key', () => {
  assert.equal(postKey(path), '_2Fexample_2F2026-04-08-Orientation_2F');
  assert.equal(postKey('/example/桌.v2/'), '_2Fexample_2F_E6_A1_8C_2Ev2_2F');
});

test('one projected like count and one scoped aggregate per article, no comment bodies', async t => {
  const calls = [];
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    calls.push({url, options});
    return url.endsWith(':runAggregationQuery')
      ? Response.json([{readTime: '2026-06-08'}, {result: {aggregateFields: {total: {integerValue: '23'}}}}])
      : Response.json({name: 'test', fields: {likeCount: {integerValue: '12'}}});
  });
  assert.deepEqual(await stats(), [12, 23]);
  assert.equal(calls.length, 2);
  for (const {options} of calls) {
    assert.equal(options.headers.Authorization, 'Bearer fixture');
    assert.equal(options.cache, 'no-store');
  }
  assert.ok(calls[0].url.endsWith('/postStats/' + postKey(path) + '?mask.fieldPaths=likeCount'));
  const {structuredAggregationQuery: {structuredQuery, aggregations}} = JSON.parse(calls[1].options.body);
  assert.deepEqual(structuredQuery, {
    from: [{collectionId: 'comments'}],
    where: {fieldFilter: {field: {fieldPath: 'postPath'}, op: 'EQUAL', value: {stringValue: path}}}
  });
  assert.deepEqual(aggregations, [{alias: 'total', count: {}}]);
});

test('missing stats and an empty thread are zero, denied and incomplete results stay unknown', async t => {
  const replies = [
    Response.json({error: {status: 'NOT_FOUND'}}, {status: 404}),
    Response.json([{result: {aggregateFields: {total: {integerValue: '0'}}}}]),
    new Response('', {status: 403}),
    Response.json([{result: {aggregateFields: {total: {integerValue: '7'}}}}]),
    Response.json({name: 'test', fields: {likeCount: {integerValue: '3'}}}),
    Response.json([{readTime: '2026-06-08'}])
  ];
  t.mock.method(globalThis, 'fetch', async () => replies.shift());
  assert.deepEqual(await stats(), [0, 0]);
  assert.deepEqual(await stats(), [null, 7]);
  assert.deepEqual(await stats(), [3, null]);
});

test('leaving the account before auth resolves cancels both reads', async t => {
  const fetch = t.mock.method(globalThis, 'fetch', async () => { throw Error('unexpected request'); });
  const controller = new AbortController();
  const pending = stats(controller.signal);
  controller.abort();
  await pending;
  assert.equal(fetch.mock.callCount(), 0);
});
