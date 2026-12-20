(function () {
  'use strict';
  const form = document.getElementById('loginForm');
  const email = document.getElementById('email');
  const password = document.getElementById('password');
  const login = document.getElementById('loginBtn');
  const forgot = document.getElementById('forgotBtn');
  const toggle = document.getElementById('showPassword');
  const message = document.getElementById('msg');
  const fire = window.BGCWatchfire;
  const params = new URLSearchParams(location.search);
  const disabled = '網站訪問權已停用，請聯絡社團幹部辦理復社。';
  const unavailable = '無法確認網站訪問權，請檢查網路連線後再試。';
  let auth, db, busy = false, interacted = false;

  function tell(text, success = false) {
    message.textContent = text;
    message.classList.toggle('success', success);
  }
  function lock(mode) {
    busy = !!mode;
    form.setAttribute('aria-busy', String(busy));
    forgot.disabled = login.disabled = toggle.disabled = busy;
    email.readOnly = password.readOnly = busy;
    login.querySelector('span').textContent = mode === 'login' ? '登入中…' : '登入';
    forgot.textContent = mode === 'reset' ? '寄送中…' : '忘記密碼？';
  }
  function errorText(error) {
    switch (error?.code) {
      case 'auth/invalid-email': return '請確認電子信箱格式。';
      case 'auth/user-disabled': return '帳號已停用，請聯絡社團幹部。';
      case 'auth/invalid-credential':
      case 'auth/wrong-password':
      case 'auth/user-not-found': return '帳號或密碼錯誤，請重新確認。';
      case 'auth/too-many-requests': return '操作次數過多，請稍後再試。';
      case 'auth/network-request-failed': return '網路連線異常，請確認網路後再試。';
      default: return '暫時無法完成操作，請稍後再試。';
    }
  }

  function validEmail() {
    if (email.value.trim() && email.validity.valid) return true;
    tell(email.value.trim() ? '請確認電子信箱格式。' : '請輸入電子信箱。');
    email.focus();
    return false;
  }

  // Existing profile creation, mandatory initial-password change and vetted
  // notification destinations use the same account contract as the site.
  async function ensureUserDocForLogin(user, password) {
    const userRef = db.collection("users").doc(user.uid);
    const userDoc = await userRef.get({source:"server"});
    if (auth.currentUser?.uid !== user.uid) throw Error("changed");

    if (!userDoc.exists) {
      await userRef.set({
        email: user.email || "",
        displayName: "",
        displayNameConfirmed: false,
        mustChangePassword: password === "00000000",
        createdAt: firebase.firestore.FieldValue.serverTimestamp(),
        updatedAt: firebase.firestore.FieldValue.serverTimestamp()
      });

      return {
        mustChangePassword: password === "00000000"
      };
    }

    const data = userDoc.data();

    const updateData = {
      email: user.email || data.email || "",
      updatedAt: firebase.firestore.FieldValue.serverTimestamp()
    };

    if (typeof data.mustChangePassword === "undefined") {
      updateData.mustChangePassword = password === "00000000";
    }

    if (typeof data.displayNameConfirmed === "undefined") {
      updateData.displayNameConfirmed = false;
    }

    await userRef.update(updateData);

    return {
      mustChangePassword:
        data.mustChangePassword === true ||
        (typeof data.mustChangePassword === "undefined" && password === "00000000")
    };
  }

  function notificationRedirect(fallback) {
    const query = new URLSearchParams(location.search);
    if (!query.has('noticeTarget') && query.get('from') !== 'notification') {
      window.location.replace(fallback);
      return;
    }
    import('/pwa-test/notification-route.mjs?v=20261218i')
      .then(({redirectForNotification}) => window.location.replace(redirectForNotification(fallback, location)))
      .catch(() => window.location.replace(fallback));
  }

  async function verify(user, secret) {
    const current = () => user.uid === auth.currentUser?.uid;
    if (!current()) throw Error('changed');
    password.blur();
    email.blur();
    window.scrollTo(0, 0);
    fire?.light(secret === undefined);
    const access = await db.collection('clubAccess').doc(user.uid).get({source:'server'});
    if (!current()) throw Error('changed');
    if (access.data()?.enabled === false) {
      const error = Error('disabled');
      error.code = 'club/disabled';
      throw error;
    }
    fire?.progress(61);
    // A restored session is read-only. It must never reset password flags or
    // update timestamps as though the member had submitted new credentials.
    const state = secret === undefined
      ? (await db.collection('users').doc(user.uid).get({source:'server'})).data()
      : await ensureUserDocForLogin(user, secret);
    if (!state || !current()) throw Error('unavailable');
    password.value = '';
    const change = state.mustChangePassword === true;
    if (fire && !await fire.complete(change)) return;
    if (!current()) throw Error('changed');
    fire?.departing();
    notificationRedirect(change ? '/change-password/' : '/');
  }

  async function authenticate(restored) {
    if (busy || !auth || !db) return;
    interacted = true;
    tell('');
    if (!restored) {
      if (!validEmail()) { fire?.reset(true); return; }
      if (!password.value) {
        tell('請輸入密碼。');
        fire?.reset(true);
        password.focus();
        return;
      }
      fire?.strike();
    }
    lock('login');
    let user = restored;
    try {
      if (!user) {
        const credential = await auth.signInWithEmailAndPassword(email.value.trim(), password.value);
        user = credential.user;
      }
      await verify(user, restored ? undefined : password.value);
    } catch (error) {
      fire?.reset(true);
      if (user && auth.currentUser?.uid === user.uid) {
        try { await auth.signOut(); } catch { /* The failed check still prevents navigation. */ }
      }
      lock('');
      tell(error?.code === 'club/disabled' ? disabled : user ? unavailable : errorText(error));
      if (!user) {
        password.focus({preventScroll:true});
        password.select();
      }
    }
  }

  async function resetPassword() {
    if (busy || !auth) return;
    interacted = true;
    fire?.reset();
    if (!validEmail()) return;
    lock('reset');
    tell('');
    try {
      await auth.sendPasswordResetEmail(email.value.trim());
      tell('請到信箱查看密碼重設信。若沒收到，也請檢查垃圾郵件。', true);
    } catch (error) {
      tell(errorText(error));
    } finally {
      lock('');
    }
  }

  form.addEventListener('submit', event => {
    event.preventDefault();
    authenticate();
  });
  forgot.addEventListener('click', resetPassword);
  toggle.addEventListener('click', () => {
    const reveal = password.type === 'password';
    password.type = reveal ? 'text' : 'password';
    toggle.setAttribute('aria-pressed', String(reveal));
    toggle.setAttribute('aria-label', reveal ? '隱藏密碼' : '顯示密碼');
  });
  email.addEventListener('keydown', event => {
    if (event.key === 'Enter' && !event.isComposing) {
      event.preventDefault();
      password.focus();
    }
  });
  for (const input of [email, password]) input.addEventListener('input', () => {
    if (busy) return;
    interacted = true;
    if (message.textContent) { tell(''); fire?.reset(); }
    fire?.strike();
  });

  try {
    if (!firebase.apps.length) firebase.initializeApp(firebaseConfig);
    auth = firebase.auth();
    db = firebase.firestore();
    auth.languageCode = 'zh-TW';
    lock('');
    if (params.get('access') === 'disabled') tell(disabled);
    else if (params.get('access') === 'unavailable') tell(unavailable);
    else if (params.get('passwordChanged') === '1') tell('密碼已修改完成，請使用新密碼重新登入。', true);
    else if (params.get('reauth') === '1') tell('請重新登入後再修改密碼。');
    else {
      let stop;
      stop = auth.onAuthStateChanged(user => {
        stop?.();
        if (!interacted && user && !user.isAnonymous) authenticate(user);
      });
    }
  } catch {
    tell('登入服務尚未載入，請檢查網路後重新整理。');
  }
})();
