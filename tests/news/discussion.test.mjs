import test from 'node:test';
import assert from 'node:assert/strict';
import {originals} from '../../news/originals.mjs';
import {discussionFor, discussionPath, watchTotals} from '../../news/discussion.mjs';
import {threadLink, toNotice} from '../../site-notices/bell.mjs';
import {newsMeta} from '../../site-notices/articles.mjs';
import {postKey} from '../../news/archive-stats.mjs';

const id = 'StoryOnlyForOfficers';
const path = 'news:' + id;

test('the four imported posts share the original URLs and do not allocate private counters', () => {
  const db = {doc() { assert.fail('public article must not access a private collection'); }};
  assert.equal(originals.size, 4);
  for (const [key, url] of originals) {
    assert.deepEqual(discussionFor(db, key), {path: url, scope: db});
    assert.equal(threadLink(discussionPath(key), 'c1'), url + '#comment-c1');
  }
});

test('a new post has a stable, isolated discussion even if its title and summary are edited', () => {
  const scope = {collection: name => ({doc: key => name + '/' + key})};
  const db = {doc(ref) { assert.equal(ref,'clubNewsActivity/staff'); return scope; }};
  const story = {status:'published', title:'活動紀錄', summary:'社團迎新'};
  const edited = newsMeta(id, {...story, title:'迎新花絮', summary:'歡迎新社員'});
  assert.equal(edited.href, newsMeta(id, story).href);
  assert.equal(edited.summary,'歡迎新社員');
  assert.equal(newsMeta(id,{...story,status:'draft'}),null);
  assert.deepEqual(discussionFor(db,id),{path,scope,totals:'totals/' + id});
  assert.equal(postKey(path),'news_3A' + id);
  assert.notEqual(discussionPath('SecondPublishedStory'), path);
});

test('a private comment can only produce a newsroom notification pointing at that reply', () => {
  const d = {uid:'writer', postPath:path, content:'@【小光】 我有照片！', mentions:{reader:'小光'}, notifyUids:['reader']};
  const notice = toNotice('n','abc',d,'reader');
  assert.equal(notice.href,'/news/?id=' + id + '#comment-abc');
  assert.equal(notice.key,'n:abc');
  assert.equal(notice.mark,'@');
  assert.equal(notice.title,'小光 我有照片！');
  assert.equal(toNotice('n','abc',d,'writer'),null);
  assert.equal(toNotice('n','abc',{...d,deletedAt:1},'reader'),null);
  assert.equal(toNotice('n','abc',{...d,notifyUids:[]},'reader'),null);
  assert.equal(toNotice('c','abc',d,'reader'),null);
  assert.equal(toNotice('n','abc',{...d,postPath:'/example/post/'},'reader'),null);
  assert.equal(threadLink(path, '../x'),null);
  for (const invalid of ['news:',path+'#trial',path+'?x',path+'/..',path+'1']) {
    assert.equal(threadLink(invalid,'abc'),null);
  }
});

test('archive counts use committed snapshots only and can go back to zero', () => {
  const calls = [];
  let update, fail, stopped=false, active=true;
  const ref = {onSnapshot(options,next,error) {
    assert.deepEqual(options,{includeMetadataChanges:true});
    update=next; fail=error; return ()=>{ stopped=true; };
  }};
  const stop=watchTotals(ref,()=>active,(...values)=>calls.push(values));
  const send=(v,metadata={})=>update({metadata,data:()=>v});
  send({likes:99},{fromCache:true});
  send({comments:88},{hasPendingWrites:true});
  send(undefined);
  send({likes:1});
  send({likes:2,comments:3});
  send({likes:0,comments:3});
  fail();
  active=false;
  send({likes:14,comments:1});
  fail();
  stop();
  assert.ok(stopped);
  assert.deepEqual(calls,[[0,0],[1,0],[2,3],[0,3],[null,null]]);
});
