const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { seatTesters } = require('../meetings/config.mjs');
const policy = require('../admin/member-lab/access-policy.js');
function harness() {
  const mount = { hidden: true, children: [], replaceChildren() { this.children = []; }, append(...elements) { this.children.push(...elements); } };
  let callback;
  const auth = { currentUser: null, onAuthStateChanged(handler) { callback = handler; } };
  const firebase = { apps: [{}], auth: () => auth };
  const document = { getElementById: () => mount, createElement: tag => ({ tag }) };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../assets/js/member-lab-nav.js'), 'utf8').replace(/^import .*?;$/m, ''), { seatTesters, window: { firebase, BGCMemberLabPolicy: policy }, firebase, document });
  return { mount, auth, change: user => callback(user) };
}
function admin(overrides = {}) {
  return { uid: policy.ADMIN_UID, isAnonymous: false, getIdTokenResult: async () => ({ claims: { sub: policy.ADMIN_UID, aud: policy.PROJECT_ID, iss: 'https://securetoken.google.com/' + policy.PROJECT_ID, exp: Date.now() / 1000 + 3600 } }), ...overrides };
}
test('anonymous and ordinary members never see the homepage test entry', async () => {
  const h = harness(); await h.change(null);
  h.auth.currentUser = { uid: 'ordinary-member', email: 'itribgc@gmail.com' }; await h.change(h.auth.currentUser);
  assert.equal(h.mount.hidden, true); assert.equal(h.mount.children.length, 0);
});
test('verified administrator sees the protected administration entries', async () => {
  const h = harness(), user = admin(); h.auth.currentUser = { uid: user.uid };
  await h.change(user);
  assert.equal(h.mount.hidden, false);
  assert.deepEqual(h.mount.children.filter(child => child.tag === 'a').map(child=>child.href), ['/admin/member-lab/', '/meetings/admin/', '/admin/officers/','/pwa-test/#notification-test']);
  assert.equal(h.mount.children.find(child => child.tag === 'a').href, '/admin/member-lab/');
  await h.change(user); assert.equal(h.mount.children.length, 6);
});
test('logout removes an already-visible test entry', async () => {
  const h = harness(), user = admin(); h.auth.currentUser = user;
  await h.change(user); h.auth.currentUser = null; await h.change(null);
  assert.equal(h.mount.hidden, true); assert.equal(h.mount.children.length, 0);
});
test('late token result cannot restore the entry after logout', async () => {
  const h = harness(); let finish;
  const user = admin({ getIdTokenResult: () => new Promise(resolve => { finish = resolve; }) });
  h.auth.currentUser = user; const pending = h.change(user);
  h.auth.currentUser = null; await h.change(null);
  finish(await admin().getIdTokenResult()); await pending;
  assert.equal(h.mount.hidden, true); assert.equal(h.mount.children.length, 0);
});
test('token failure or wrong project leaves the entry hidden', async () => {
  const h = harness();
  for (const getIdTokenResult of [async () => { throw Error('network'); }, async () => ({ claims: { sub: policy.ADMIN_UID, aud: 'wrong-project' } })]) {
    const user = admin({ getIdTokenResult }); h.auth.currentUser = user; await h.change(user);
    assert.equal(h.mount.hidden, true); assert.equal(h.mount.children.length, 0);
  }
});

test('each seat tester sees only the seat link, and switching accounts clears it', async () => {
  const h = harness();
  for (const uid of Object.keys(seatTesters)) {
    h.auth.currentUser = { uid };
    await h.change(h.auth.currentUser);
    assert.equal(h.mount.hidden, false);
    assert.deepEqual(h.mount.children.map(el => [el.textContent, el.href]), [['例會選位', '/meetings/']]);
  }
  h.auth.currentUser = { uid: 'ordinary-member' };
  await h.change(h.auth.currentUser);
  assert.equal(h.mount.hidden, true);
});
