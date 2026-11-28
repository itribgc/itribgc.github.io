(function (root) {
  "use strict";
  // Confirmed read-only in this project's Firebase Authentication console on 2026-11-28.
  // A UID is an identifier, not a secret. Do not infer privileges from users/{uid}.email.
  const ADMIN_UID = "oZ47YsZDQSdXPgu5igBFk7L3Rrf2";
  const PROJECT_ID = "itribgc-0";
  function isAllowed(user, token) {
    const claims = token && token.claims;
    return Boolean(user && claims && !user.isAnonymous && user.uid === ADMIN_UID && claims.sub === ADMIN_UID && claims.aud === PROJECT_ID && claims.iss === "https://securetoken.google.com/" + PROJECT_ID && typeof claims.exp === "number" && claims.exp * 1000 > Date.now());
  }
  const api = Object.freeze({ ADMIN_UID, PROJECT_ID, isAllowed });
  root.BGCMemberLabPolicy = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
