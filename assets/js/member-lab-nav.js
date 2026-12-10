import { seatTesters } from "../../meetings/config.mjs";

/* Homepage entry only. No Firestore access or changes to existing admin navigation. */
(function () {
  "use strict";
  const mount = document.getElementById("memberLabHomeEntry");
  const policy = window.BGCMemberLabPolicy;
  if (!mount || !policy || !window.firebase || !firebase.apps.length) return;
  const auth = firebase.auth();
  let epoch = 0;
  function hide() { mount.hidden = true; mount.replaceChildren(); }
  auth.onAuthStateChanged(async function (user) {
    const check = ++epoch;
    hide();
    if (!user || user.isAnonymous || auth.currentUser?.uid !== user.uid) return;
    if (Object.hasOwn(seatTesters, user.uid)) {
      const link = document.createElement("a");
      link.href = "/meetings/";
      link.textContent = "例會選位";
      mount.append(link);
      mount.hidden = false;
      return;
    }
    if (user.uid !== policy.ADMIN_UID) return;
    try {
      const token = await user.getIdTokenResult();
      if (check !== epoch || !auth.currentUser || auth.currentUser.uid !== user.uid || !policy.isAllowed(user, token)) return;
      const title = document.createElement("strong");
      title.textContent = "管理員限定測試：個人小屋與造型商店";
      const description = document.createElement("p");
      description.textContent = "進入後可切換「原版體驗」與「新版紙娃娃」。原版保留示範購買；新版可試穿，正式錢包尚未連接。";
      const link = document.createElement("a");
      link.href = "/admin/member-lab/";
      link.textContent = "進入小屋測試專區";
      const meetings = document.createElement("a");
      meetings.href = "/meetings/admin/";
      meetings.textContent = "例會管理";
      title.textContent = "管理員限定測試";
      const officers = document.createElement("a");
      officers.href = "/admin/officers/";
      officers.textContent = "幹部權限管理";
      const notifications = document.createElement("a");
      notifications.href = "/pwa-test/#notification-test";
      notifications.textContent = "裝置通知測試";
      mount.append(title, description, link, meetings, officers, notifications);
      mount.hidden = false;
    } catch (_) { hide(); }
  });
})();
