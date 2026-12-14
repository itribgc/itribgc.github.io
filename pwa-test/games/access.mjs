import {seatTesters} from '../../meetings/config.mjs';

// Independent of the public meeting, installation and shop switches.
export function isGamePilot(user, staff) {
  return Boolean(user?.uid && !user.isAnonymous && (staff === true || Object.hasOwn(seatTesters, user.uid)));
}

function verified(ref, result, failed) {
  let live = true;
  const stop = ref.onSnapshot({includeMetadataChanges:true}, snapshot => {
    if (!live) return;
    if (snapshot.metadata.fromCache || snapshot.metadata.hasPendingWrites) result(null);
    else result(snapshot);
  }, error => {
    if (live) failed(error.code === 'permission-denied' ? 'denied' : 'unavailable');
  });
  return () => { live = false; stop(); };
}

// The existing cabinMember() rule checks live access, staff / the three testers
// and users/{uid}. This key cannot be a product (customStyle requires a slot
// prefix and a 20-character id). A server-confirmed missing document is OK.
// Never create a document, load a wallet, or use an offline result as proof.
function watchPilotPass(db, change) {
  return verified(db.collection('nightItems').doc('game-pilot-access'),
    snapshot => change(snapshot ? 'ready' : 'checking'), change);
}

export function watchGameAccess(auth, db, adminUid, change) {
  let close = () => {};
  const stopAuth = auth.onAuthStateChanged(user => {
    close();
    if (!user?.uid || user.isAnonymous) {
      change('signed-out');
      return;
    }
    const uid = user.uid;
    const stops = [];
    let live = true;
    close = () => {
      live = false;
      for (const stop of stops) stop();
    };
    const current = () => live && auth.currentUser?.uid === uid;
    const states = {role:'checking', membership:'checking', profile:'checking', pass:'checking'};
    let last, started = false;
    function update(key, value) {
      if (!current()) return;
      states[key] = value;
      if (!started && states.role === 'ready') {
        started = true;
        // Listen to the changed document itself. A rule that references it
        // does not guarantee a fresh snapshot of an unchanged catalog key.
        stops.push(verified(db.collection('clubAccess').doc(uid), snapshot => {
          update('membership', !snapshot ? 'checking' :
            uid === adminUid || !snapshot.exists || snapshot.data().enabled === true ? 'ready' : 'denied');
        }, reason => update('membership', reason)));
        stops.push(verified(db.collection('users').doc(uid), snapshot => {
          update('profile', !snapshot ? 'checking' : !snapshot.exists ? 'denied' :
            snapshot.data().mustChangePassword === true ? 'password' : 'ready');
        }, reason => update('profile', reason)));
        stops.push(watchPilotPass(db, state => update('pass', state)));
      }
      const all = Object.values(states);
      const state = ['denied','password','unavailable','checking'].find(s => all.includes(s)) || 'ready';
      if (state === last) return;
      last = state;
      change(state, state === 'ready' ? uid : null);
    }
    if (isGamePilot(user, uid === adminUid)) update('role', 'ready');
    else {
      update('role', 'checking');
      stops.push(verified(db.collection('clubRoles').doc(uid), snapshot => {
        update('role', !snapshot ? 'checking' : snapshot.data()?.active === true ? 'ready' : 'denied');
      }, reason => update('role', reason)));
    }
  }, () => { close(); change('unavailable'); });
  return () => { stopAuth(); close(); };
}

// A stable local namespace only. No Firebase ID, credentials or profile
// are handed to Unity, embedded in URLs, or used as an authorization token.
export async function gameSlot(uid) {
  const input = new TextEncoder().encode('night-table:v1:' + uid);
  return new Uint8Array(await crypto.subtle.digest('SHA-256', input), 0, 16);
}
