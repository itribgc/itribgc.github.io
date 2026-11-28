/* This static-page gate is UI access control, not server-side authorization.
   No production economy or private Firestore data is loaded by this preview. */
(function () {
  "use strict";
  const policy = window.BGCMemberLabPolicy;
  const gate = document.getElementById("access-gate"), lab = document.getElementById("member-lab");
  const form = document.getElementById("lab-login"), message = document.getElementById("gate-message");
  let authorized = false, epoch = 0, booted = false, bootPromise = null;
  let auth;
  const config = { apiKey: "AIzaSyARLnYPUUSVIXiK3UJnlSw93AeAm3_sSz8", authDomain: "itribgc-0.firebaseapp.com", projectId: "itribgc-0", appId: "1:535892877472:web:2270ac423ffd6f38b1e9c5" };
  function lock(text, showLogin) {
    authorized = false;
    lab.hidden = true;
    lab.inert = true;
    gate.hidden = false;
    form.hidden = !showLogin;
    message.textContent = text;
    document.querySelectorAll("dialog[open]").forEach(dialog => dialog.close());
    window.dispatchEvent(new Event("bgc-lab-locked"));
  }
  window.BGCMemberLabAccess = Object.freeze({ isAuthorized: () => authorized && Boolean(auth && auth.currentUser && auth.currentUser.uid === policy.ADMIN_UID) });
  function withTimeout(promise, text) {
    let timer;
    return Promise.race([promise, new Promise((_, reject) => { timer = setTimeout(() => reject(new Error(text)), 15000); })]).finally(() => clearTimeout(timer));
  }
  function isCurrentCheck(check, user) {
    // Compat may wrap the same signed-in user in distinct JS objects.
    // UID plus the verification epoch detects actual account/session changes.
    return check === epoch && Boolean(auth.currentUser && !auth.currentUser.isAnonymous && auth.currentUser.uid === user.uid);
  }
  function loadScript(src) {
    return withTimeout(new Promise((resolve, reject) => { const script = document.createElement("script"); script.src = src; script.onload = resolve; script.onerror = () => { script.remove(); reject(new Error("測試資源載入失敗，請重新整理。")); }; document.head.appendChild(script); }), "測試資源載入逾時，請檢查網路後重新整理。");
  }
  async function boot() {
    if (booted) return;
    if (!bootPromise) bootPromise = (async () => { await loadScript("./catalog.js"); await loadScript("./store.js"); await loadScript("./member-space.js"); booted = true; })().catch(error => { bootPromise = null; throw error; });
    await bootPromise;
  }
  try {
    if (!window.firebase || !policy) throw new Error("Firebase 驗證程式載入失敗，測試功能維持關閉。");
    if (!firebase.apps.length) firebase.initializeApp(config);
    auth = firebase.auth();
    auth.languageCode = "zh-TW";
    // reload() can itself notify token listeners. Observe account changes so
    // refreshing the user/token cannot recursively restart this verification.
    auth.onAuthStateChanged(async user => {
      const check = ++epoch;
      lock(user ? "正在驗證管理員權限…" : "請使用社團管理員帳號登入。一般社員尚未開放測試。", !user);
      if (!user) return;
      try {
        if (user.uid !== policy.ADMIN_UID || user.isAnonymous) { lock("目前帳號沒有測試權限。請登出後改用社團管理員帳號登入。", false); addSwitchAccount(); return; }
        // Refresh through Firebase, rather than accepting profile fields or a browser flag.
        const token = await withTimeout((async () => { await user.reload(); return user.getIdTokenResult(true); })(), "管理員驗證逾時，請檢查網路後重新登入。");
        if (!isCurrentCheck(check, user)) return;
        if (!policy.isAllowed(user, token)) throw new Error("無法驗證管理員身分，測試功能維持關閉。");
        authorized = true;
        message.textContent = "管理員驗證完成，正在載入測試功能…";
        await boot();
        if (!isCurrentCheck(check, user) || !authorized) return;
        gate.hidden = true;
        lab.inert = false;
        lab.hidden = false;
        window.dispatchEvent(new Event("bgc-lab-unlocked"));
      } catch (error) { if (check === epoch) { lock(error.message && error.message.includes("逾時") ? error.message : "身分驗證或載入失敗，請重新登入後再試。", false); addSwitchAccount(); console.error("Member lab unavailable:", error.code || error.message); } }
    });
    form.addEventListener("submit", async event => {
      event.preventDefault();
      const button = document.getElementById("lab-login-button"), password = document.getElementById("lab-password");
      button.disabled = true;
      message.textContent = "正在登入…";
      try { await auth.signInWithEmailAndPassword(document.getElementById("lab-email").value.trim(), password.value); }
      catch (_) { lock("登入失敗，請檢查帳號密碼與網路後再試。", true); }
      finally { password.value = ""; button.disabled = false; }
    });
    document.getElementById("lab-signout").addEventListener("click", async () => { ++epoch; lock("正在登出…", false); try { await auth.signOut(); } catch (_) { lock("登出未完成，請關閉此頁並稍後再試。", false); } });
  } catch (error) { lock(error.message, false); }
  function addSwitchAccount() {
    if (document.getElementById("switch-lab-account")) return;
    const button = document.createElement("button"); button.id = "switch-lab-account"; button.type = "button"; button.className = "button secondary"; button.textContent = "登出並切換帳號";
    button.addEventListener("click", async () => { try { await auth.signOut(); button.remove(); } catch (_) { message.textContent = "登出未完成，請重新整理後再試。"; } });
    form.after(button);
  }
})();
