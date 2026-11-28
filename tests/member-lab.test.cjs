const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const base = path.join(__dirname, '../admin/member-lab');
const catalog = require(path.join(base, 'catalog.js'));
const { createStore, initial, validate, levelFromXp } = require(path.join(base, 'store.js'));
const policy = require(path.join(base, 'access-policy.js'));
function storage() { const values = new Map(); return { getItem: k => values.get(k) ?? null, setItem: (k, v) => values.set(k, v) }; }
test('initial demonstration data is valid and all free cosmetics are owned', () => {
  const data = initial(); assert.equal(validate(data), true);
  assert.equal(data.balance, 120); assert.equal(data.owned.length, 6);
  for (const product of catalog.items.filter(i => i.price === 0)) assert.ok(data.owned.includes(product.id));
});
test('purchase debits once, assigns ownership, and records the resulting balance', () => {
  const store = createStore(storage()); const state = store.purchase('fox', 0);
  assert.equal(state.balance, 75); assert.ok(state.owned.includes('fox'));
  assert.equal(state.transactions[0].amount, -45); assert.equal(state.transactions[0].balanceAfter, 75);
  assert.throws(() => store.purchase('fox'), /已經擁有/);
  assert.equal(store.read().balance, 75); assert.equal(store.read().transactions.length, 1);
});
test('insufficient funds, unknown items, and stale confirmations leave the state unchanged', () => {
  const store = createStore(storage()); store.purchase('cover-aurora');
  const before = store.read();
  assert.throws(() => store.purchase('mage'), /不足/);
  assert.throws(() => store.purchase('missing'), /找不到/);
  assert.throws(() => store.purchase('fox', 0), /另一個分頁/);
  assert.deepEqual(store.read(), before);
});
test('a second tab re-reads the latest data before a purchase', () => {
  const shared = storage(), first = createStore(shared), second = createStore(shared);
  first.purchase('cover-aurora', 0);
  assert.throws(() => second.purchase('mage', 0), /另一個分頁/);
  assert.equal(second.read().balance, 50);
});
test('only owned items can be equipped, and equipping preserves money and other slots', () => {
  const store = createStore(storage()); assert.throws(() => store.equip('mage'), /先取得/);
  const state = store.equip('cat'); assert.equal(state.equipped.avatar, 'cat');
  assert.equal(state.equipped.frame, 'frame-basic'); assert.equal(state.balance, 120);
});
test('unpriced automatic reward events are idempotent and never issue money or XP', () => {
  const store = createStore(storage()); store.simulateReward('post');
  assert.throws(() => store.simulateReward('post'), /已登記/);
  store.simulateReward('like'); store.simulateReward('received');
  const state = store.read(); assert.equal(state.rewards.length, 3);
  assert.equal(state.balance, 120); assert.equal(state.profile.xp, 430);
});
test('profile validation, persistence, and resetting remain isolated to demo data', () => {
  const shared = storage(), store = createStore(shared);
  assert.throws(() => store.updateProfile({ name: '<script>', bio: '', game: '' }), /名稱/);
  store.updateProfile({ name: ' 小屋主人 ', bio: '測試簡介', game: '卡卡頌' });
  assert.equal(createStore(shared).read().profile.name, '小屋主人');
  store.purchase('fox'); assert.equal(store.reset().balance, 120);
  assert.equal(store.read().transactions.length, 0);
});
test('blocked storage and malformed stored data fail to safe demonstration state', () => {
  const blocked = { getItem() { throw Error('denied'); }, setItem() { throw Error('denied'); } };
  const store = createStore(blocked); assert.equal(store.read().balance, 120); assert.equal(store.persistent(), false);
  store.purchase('fox'); assert.equal(store.read().balance, 75);
  const corrupt = createStore({ getItem: () => '{broken', setItem() {} });
  assert.equal(corrupt.read().balance, 120); assert.equal(corrupt.persistent(), false);
  const invalid = initial(); invalid.balance = -10; assert.equal(validate(invalid), false);
});
test('new XP thresholds are preserved in the demonstration', () => {
  assert.deepEqual([0, 29, 30, 74, 75, 134, 135].map(x => levelFromXp(x).level), [1, 1, 2, 2, 3, 3, 4]);
  assert.equal(levelFromXp(430).level, 7);
});
test('access policy accepts only the confirmed administrator UID and correct project token', () => {
  const admin = { uid: policy.ADMIN_UID, isAnonymous: false };
  const token = { claims: { sub: policy.ADMIN_UID, aud: policy.PROJECT_ID, iss: 'https://securetoken.google.com/' + policy.PROJECT_ID, exp: Date.now() / 1000 + 3600 } };
  assert.equal(policy.isAllowed(admin, token), true);
  assert.equal(policy.isAllowed(null, token), false);
  assert.equal(policy.isAllowed({ uid: 'ordinary-member', email: 'itribgc@gmail.com' }, token), false);
  assert.equal(policy.isAllowed({ ...admin, isAnonymous: true }, token), false);
  for (const patch of [{ sub: 'other-user' }, { aud: 'another-project' }, { iss: 'https://attacker.invalid' }, { exp: 1 }]) assert.equal(policy.isAllowed(admin, { claims: { ...token.claims, ...patch } }), false);
});
test('unauthenticated and ordinary accounts never load feature scripts', async () => {
  const listeners = {}, elements = new Map(), loaded = [];
  function element(id) { if (!elements.has(id)) elements.set(id, { hidden: false, addEventListener() {}, after() {}, close() {}, value: '' }); return elements.get(id); }
  const auth = { currentUser: null, onAuthStateChanged(callback) { listeners.token = callback; } };
  const document = { getElementById: element, querySelectorAll: () => [], createElement: () => ({ addEventListener() {} }), head: { appendChild(script) { loaded.push(script.src); } } };
  const window = { BGCMemberLabPolicy: policy, firebase: { apps: [{}], auth: () => auth }, dispatchEvent() {} };
  const context = { window, document, firebase: window.firebase, Event: class {}, console };
  vm.runInNewContext(fs.readFileSync(path.join(base, 'admin-gate.js'), 'utf8'), context);
  await listeners.token(null); assert.equal(element('member-lab').hidden, true);
  await listeners.token({ uid: 'ordinary-member' }); assert.equal(element('member-lab').hidden, true);
  assert.equal(window.BGCMemberLabAccess.isAuthorized(), false); assert.deepEqual(loaded, []);
});
test('all preview scripts parse and no production data API is used by the feature', () => {
  for (const filename of fs.readdirSync(base).filter(name => name.endsWith('.js'))) new vm.Script(fs.readFileSync(path.join(base, filename), 'utf8'), { filename });
  for (const filename of ['catalog.js', 'store.js', 'member-space.js']) assert.doesNotMatch(fs.readFileSync(path.join(base, filename), 'utf8'), /firebase\.firestore|\.collection\(|\bfetch\s*\(/);
  const html = fs.readFileSync(path.join(base, 'index.html'), 'utf8');
  assert.match(html, /id="member-lab" hidden/);
  assert.doesNotMatch(html, /src="\.\/(?:catalog|store|member-space)\.js"/);
});

function gateHarness({ token, reload, append, timers } = {}) {
  const listeners = {}, elements = new Map(), loaded = [];
  function element(id) { if (!elements.has(id)) elements.set(id, { hidden: false, addEventListener() {}, after() {}, close() {}, remove() {}, value: '' }); return elements.get(id); }
  const user = { uid: policy.ADMIN_UID, isAnonymous: false, reload: reload || (async () => {}), getIdTokenResult: async () => token || ({ claims: { sub: policy.ADMIN_UID, aud: policy.PROJECT_ID, iss: 'https://securetoken.google.com/' + policy.PROJECT_ID, exp: Date.now() / 1000 + 3600 } }) };
  let current = { uid: user.uid, isAnonymous: false }; // SDK compat wrapper is a different object.
  const auth = { get currentUser() { return current; }, onAuthStateChanged(callback) { listeners.token = callback; } };
  const document = { getElementById: element, querySelectorAll: () => [], createElement: () => ({ addEventListener() {}, remove() {} }), head: { appendChild(script) { loaded.push(script.src); if (append) append(script); else queueMicrotask(() => script.onload()); } } };
  const window = { BGCMemberLabPolicy: policy, firebase: { apps: [{}], auth: () => auth }, dispatchEvent() {} };
  vm.runInNewContext(fs.readFileSync(path.join(base, 'admin-gate.js'), 'utf8'), { window, document, firebase: window.firebase, Event: class {}, console: { error() {} }, setTimeout: timers?.setTimeout || setTimeout, clearTimeout: timers?.clearTimeout || clearTimeout });
  return { listeners, element, user, window, loaded, setCurrent(value) { current = value; } };
}
test('administrator verification succeeds when SDK wrappers differ but UID is unchanged', async () => {
  const gate = gateHarness(); await gate.listeners.token(gate.user);
  assert.equal(gate.element('member-lab').hidden, false);
  assert.equal(gate.element('access-gate').hidden, true);
  assert.equal(gate.window.BGCMemberLabAccess.isAuthorized(), true);
  assert.equal(gate.loaded.length, 3);
});
test('sign-out during verification cannot unlock the old administrator session', async () => {
  let finishReload;
  const gate = gateHarness({ reload: () => new Promise(resolve => { finishReload = resolve; }) });
  const check = gate.listeners.token(gate.user);
  gate.setCurrent(null); await gate.listeners.token(null);
  finishReload(); await check;
  assert.equal(gate.element('member-lab').hidden, true);
  assert.equal(gate.window.BGCMemberLabAccess.isAuthorized(), false);
  assert.equal(gate.loaded.length, 0);
});
test('verification timeout keeps the lab locked and shows a recoverable message', async () => {
  const gate = gateHarness({ reload: () => new Promise(() => {}), timers: { setTimeout(callback) { queueMicrotask(callback); return 1; }, clearTimeout() {} } });
  await gate.listeners.token(gate.user);
  assert.equal(gate.element('member-lab').hidden, true);
  assert.match(gate.element('gate-message').textContent, /驗證逾時/);
  assert.equal(gate.loaded.length, 0);
});
test('invalid administrator token never loads the lab', async () => {
  const gate = gateHarness({ token: { claims: { sub: 'wrong-user' } } });
  await gate.listeners.token(gate.user);
  assert.equal(gate.element('member-lab').hidden, true);
  assert.equal(gate.loaded.length, 0);
});
test('feature script failure relocks the lab instead of leaving verification pending', async () => {
  const gate = gateHarness({ append(script) { queueMicrotask(() => script.onerror()); } });
  await gate.listeners.token(gate.user);
  assert.equal(gate.element('member-lab').hidden, true);
  assert.match(gate.element('gate-message').textContent, /載入失敗/);
  assert.equal(gate.window.BGCMemberLabAccess.isAuthorized(), false);
});
