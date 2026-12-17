import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {seatTesters} from '../meetings/config.mjs';
import {ADMIN_UID} from '../admin/member-space-next/config.mjs';
import {gameSlot, isGamePilot, watchGameAccess} from '../pwa-test/games/access.mjs';
import {redirectForNotification} from '../pwa-test/notification-route.mjs';

const testers = Object.keys(seatTesters);
const path = '/pwa-test/games/';
const read = file => readFileSync(new URL('../pwa-test/' + file, import.meta.url));
globalThis.document = {addEventListener(){}};
const {directoryGroups} = await import('../assets/js/club-navigation.mjs');

test('game pilot stays distinct from meetings and admin capabilities', () => {
  assert.equal(testers.length, 3);
  for (const user of [null, {uid:'regular'}, {uid:testers[0], isAnonymous:true}]) {
    const games = isGamePilot(user, false);
    assert.equal(games, false);
    assert.ok(!directoryGroups({tester:true, games}).sidebar.some(([,url]) => url === path));
  }
  for (const uid of [...testers, ADMIN_UID, 'officer']) {
    const staff = !testers.includes(uid);
    const games = isGamePilot({uid}, staff);
    const groups = directoryGroups({games, staff, tester:true});
    assert.ok(groups.sidebar.some(([title,url]) => title === '線上桌遊' && url === path));
    if (!staff) assert.deepEqual(groups['club-admin'], []);
    else assert.equal(groups.sidebar.at(-1)[0], '後端管理');
  }
});

function session() {
  const refs = new Map(), events = [];
  const auth = {onAuthStateChanged(cb){ this.login = cb; return () => { this.login = null; }; }};
  const db = {collection: name => ({doc(key){return {
    onSnapshot(settings, next, error) {
      assert.equal(settings.includeMetadataChanges, true);
      const listener = {key, next, error};
      refs.set(name, listener);
      return () => refs.delete(name);
    }
  };}})};
  const stop = watchGameAccess(auth, db, ADMIN_UID, (state, uid) => events.push([state,uid]));
  function data(name, value, metadata = {}) {
    refs.get(name).next({metadata, exists:value !== undefined, data:() => value});
  }
  return {login(user){auth.currentUser = user; auth.login(user);}, stop, data, refs, events, last:() => events.at(-1)[0]};
}
test('profile, server proof and account changes all gate startup', () => {
  for(const uid of [ADMIN_UID,...testers,'staff']) {
    const s = session();
    s.login({uid});
    if (uid === 'staff') {
      s.data('clubRoles',{active:true},{hasPendingWrites:true});
      assert.equal(s.refs.has('nightItems'), false);
      s.data('clubRoles',{active:true});
    }
    assert.equal(s.refs.get('nightItems').key, 'game-pilot-access');
    s.data('clubAccess',undefined);
    s.data('users',{mustChangePassword:true});
    s.data('nightItems',undefined);
    assert.equal(s.last(),'password');
    s.data('nightItems',undefined,{fromCache:true});
    s.data('users',{});
    assert.equal(s.last(),'checking');
    s.data('nightItems',undefined,{hasPendingWrites:true});
    assert.equal(s.last(),'checking');
    s.data('nightItems',undefined);
    assert.deepEqual(s.events.at(-1),['ready',uid]);
    s.data('clubAccess',{enabled:false});
    assert.equal(s.last(),uid === ADMIN_UID ? 'ready' : 'denied');
    s.data('clubAccess',{enabled:true});
    assert.equal(s.last(),'ready');
    s.data('users',undefined);
    assert.equal(s.last(),'denied');
    s.data('users',{});
    const stale = s.refs.get('nightItems');
    if (uid === 'staff') s.data('clubRoles',{active:false});
    else stale.error({code:'permission-denied'});
    assert.equal(s.last(),'denied');
    s.login({uid:'regular'});
    s.data('clubRoles',undefined);
    stale.next({metadata:{},exists:false});
    assert.equal(s.last(),'denied');
    assert.equal(s.refs.has('nightItems'), false);
    s.login(null);
    assert.equal(s.last(),'signed-out');
    assert.equal(s.refs.size,0);
    s.stop();
  }
});
test('anonymous and unverified sessions never launch or fall back to local permissions', () => {
  const s = session();
  s.login({uid:ADMIN_UID,isAnonymous:true});
  assert.equal(s.last(),'signed-out');
  assert.equal(s.refs.size,0);
  s.login({uid:testers[0]});
  s.data('users',{});
  s.refs.get('nightItems').error({code:'unavailable'});
  assert.equal(s.last(),'unavailable');
  assert.ok(!s.events.some(([state])=>state==='ready'));
  s.stop();
  assert.equal(s.refs.size,0);
});
test('local progress slots are stable and distinct per account',async()=>{
  const slots = new Set();
  for(const uid of [ADMIN_UID, ...testers]) {
    const first = await gameSlot(uid);
    assert.deepEqual(first,await gameSlot(uid));
    assert.equal(first.byteLength,16);
    slots.add(Buffer.from(first).toString('hex'));
  }
  assert.equal(slots.size,4);
});
test('only the exact in-app lobby route can return from login',()=>{
  const manifest=JSON.parse(read('manifest.webmanifest'));
  assert.equal(path,manifest.scope+'games/');
  const route=s=>redirectForNotification('/',{search:'?noticeTarget='+encodeURIComponent(s)});
  assert.equal(route(path),path);
  for (const bad of [path+'?next=https://example.org',path+'../', '//example.org'+path]) assert.equal(route(bad),'/');
});
test('Unity is lazy and the compressed WebGL build is ready for static hosting',()=>{
  for (const file of ['index.html','games/index.html','install.js','sw.js']) {
    assert.doesNotMatch(read(file).toString(),/Web\.loader|\.unityweb/);
  }
  const script=read('games/hall.mjs').toString();
  const loader=read('games/v1/Web.loader.js').toString();
  assert.match(loader,/createUnityInstance/);
  for(const kind of ['wasm','framework.js','data']) {
    const filename='v1/Web.'+kind+'.unityweb';
    assert.ok(script.includes(filename));
    const compressed=read('games/'+filename);
    assert.ok(compressed.subarray(0,128).includes('UnityWeb Compressed Content (gzip)'));
    const file=gunzipSync(compressed);
    assert.ok(!file.includes(':/Users/') && !file.includes('PRIVATE KEY'));
    if(kind==='wasm') assert.ok(WebAssembly.validate(file));
    if(kind==='framework.js') assert.ok(file.includes('nightTableSlot'));
  }
});
