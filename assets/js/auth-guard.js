(function () {
  if (window.BGCAuthGuardInstalled) return;
  window.BGCAuthGuardInstalled = true;
  const firebaseConfig = {
    apiKey: "AIzaSyARLnYPUUSVIXiK3UJnlSw93AeAm3_sSz8",
    authDomain: "itribgc-0.firebaseapp.com",
    projectId: "itribgc-0",
    storageBucket: "itribgc-0.firebasestorage.app",
    messagingSenderId: "535892877472",
    appId: "1:535892877472:web:2270ac423ffd6f38b1e9c5"
  };

  if (!firebase.apps.length) {
    firebase.initializeApp(firebaseConfig);
  }

  const auth = firebase.auth();
  const db = firebase.firestore();

  function notificationRedirect(fallback) {
    const query = new URLSearchParams(location.search);
    if (!query.has('noticeTarget') && query.get('from') !== 'notification' &&
        !['/pwa-test/', '/pwa-test/index.html'].includes(location.pathname)) {
      window.location.replace(fallback);
      return;
    }
    import('/pwa-test/notification-route.mjs?v=20261218i')
      .then(({redirectForNotification}) => window.location.replace(redirectForNotification(fallback, location)))
      .catch(() => window.location.replace(fallback));
  }

  function getPath() {
    return window.location.pathname;
  }

  function isLoginPage() {
    return getPath().startsWith("/login/");
  }

  function isChangePasswordPage() {
    return getPath().startsWith("/change-password/");
  }

  function isStandaloneAuthPage() {
    return isLoginPage() || isChangePasswordPage();
  }

  async function getMustChangePassword(user) {
    try {
      const userDoc = await db.collection("users").doc(user.uid).get({source:'server'});

      const profile=userDoc.data() || {};
      if (auth.currentUser?.uid === user.uid && !isStandaloneAuthPage()) {
        // Reuse this read for the enrollment form. Never place the real name in page globals.
        window.BGCAccountCheck = {uid:user.uid, displayName:profile.displayName || "",
          confirmed:profile.displayNameConfirmed === true, locked:profile.mustChangePassword === true};
        window.dispatchEvent(new Event("bgc-account-checked"));
      }
      return profile.mustChangePassword === true;
    } catch (error) {

      /*
        如果檢查失敗，為了避免誤放行第一次登入者，
        這裡保守處理：不讓進一般頁面，導回 login。
      */
      if (auth.currentUser?.uid === user.uid && !isStandaloneAuthPage()) {
        window.BGCWatchfire?.cancel?.();
        notificationRedirect("/login/?access=unavailable");
      }

      return null;
    }
  }

  function redirectToLogin() {
    if (!isLoginPage()) {
      notificationRedirect("/login/");
    }
  }

  function redirectToChangePassword() {
    if (!isChangePasswordPage()) {
      notificationRedirect("/change-password/");
    }
  }

  function redirectToHome() {
    if (isLoginPage() || isChangePasswordPage()) {
      notificationRedirect("/");
    }
  }

  auth.onAuthStateChanged(async function (user) {
    window.BGCAccountCheck = null;
    if (!user || user.isAnonymous) {
      /*
        未登入者：
        login 頁、change-password 頁可以停留。
        其他所有桌遊社頁面都導回 login。
      */
      if (!isStandaloneAuthPage() && !window.BGCAccessRevoked) {
        window.BGCWatchfire?.cancel?.();
        redirectToLogin();
      }

      return;
    }

    window.BGCWatchfire?.begin?.(user.uid);
    const mustChangePassword = await getMustChangePassword(user);
    if (auth.currentUser?.uid !== user.uid || mustChangePassword === null || window.BGCAccessRevoked) return;

    if (mustChangePassword) {
      /*
        已登入但尚未修改初始密碼：
        只能待在 /change-password/
        任何其他頁面都強制踢回 /change-password/
      */
      window.BGCWatchfire?.cancel?.();
      redirectToChangePassword();
      return;
    }

    /*
      已登入且已完成密碼修改：
      如果還停在 login 或 change-password，才導回首頁。
      其他一般頁面可以正常瀏覽。
    */
    redirectToHome();
  });
})();
