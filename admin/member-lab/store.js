/* Isolated administrator browser demo. No Firestore access or network requests.
   Transactions here are for preview only; production must use a trusted backend. */
(function (root) {
  "use strict";
  const KEY = "bgc.member-space.preview.v1";
  const catalog = root.BGCMemberCatalog || (typeof require === "function" ? require("./catalog.js") : null);
  function initial() {
    return { version: 1, revision: 0, balance: 120, profile: { name: "夜行旅人", bio: "喜歡合作遊戲，也喜歡一局結束後還捨不得散場的時刻。\n下次開團，記得算我一個！", game: "璀璨寶石", xp: 430 }, owned: catalog.items.filter(i => i.price === 0).map(i => i.id), equipped: { avatar: "owl", frame: "frame-basic", cover: "cover-forest", title: "title-new" }, transactions: [], rewards: [], eventIds: [] };
  }
  const copy = value => JSON.parse(JSON.stringify(value));
  function validate(value) {
    if (!value || value.version !== 1 || !Number.isSafeInteger(value.balance) || value.balance < 0 || !Number.isSafeInteger(value.revision) || value.revision < 0) return false;
    if (!value.profile || typeof value.profile.name !== "string" || value.profile.name.trim().length < 2 || value.profile.name.length > 20 || typeof value.profile.bio !== "string" || value.profile.bio.length > 160 || typeof value.profile.game !== "string" || value.profile.game.length > 30 || !Number.isSafeInteger(value.profile.xp) || value.profile.xp < 0) return false;
    if (!Array.isArray(value.owned) || new Set(value.owned).size !== value.owned.length || value.owned.some(id => !catalog.get(id))) return false;
    if (!value.equipped || ["avatar", "frame", "cover", "title"].some(type => { const item = catalog.get(value.equipped[type]); return !item || item.type !== type || !value.owned.includes(item.id); })) return false;
    return Array.isArray(value.transactions) && value.transactions.every(tx => tx && typeof tx.id === "string" && typeof tx.itemId === "string" && catalog.get(tx.itemId) && Number.isSafeInteger(tx.amount) && tx.amount <= 0 && Number.isSafeInteger(tx.balanceAfter) && tx.balanceAfter >= 0 && typeof tx.createdAt === "string") && Array.isArray(value.eventIds) && value.eventIds.every(id => typeof id === "string") && Array.isArray(value.rewards) && value.rewards.every(r => r && typeof r.id === "string" && typeof r.label === "string");
  }
  function createStore(storage) {
    let memory = initial();
    let persistent = true;
    function read() {
      try {
        const raw = storage.getItem(KEY);
        if (raw === null) return copy(memory);
        const value = JSON.parse(raw);
        if (!validate(value)) throw new Error("Invalid preview data");
        memory = value;
      } catch (_) { persistent = false; }
      return copy(memory);
    }
    function write(state) {
      if (!validate(state)) throw new Error("預覽資料無效，請重設體驗。");
      try { storage.setItem(KEY, JSON.stringify(state)); } catch (_) { persistent = false; }
      memory = copy(state);
      return copy(state);
    }
    function mutate(action, expectedRevision) {
      const state = read();
      if (expectedRevision !== undefined && expectedRevision !== state.revision) throw new Error("另一個分頁已更新預覽資料，請重新確認。");
      action(state);
      state.revision++;
      return write(state);
    }
    return {
      read, persistent: () => persistent,
      reset() { const state = initial(); state.revision = read().revision + 1; return write(state); },
      purchase(itemId, expectedRevision) {
        return mutate(state => {
          const item = catalog.get(itemId);
          if (!item) throw new Error("找不到這個造型。");
          if (state.owned.includes(item.id)) throw new Error("你已經擁有這個造型，不會重複扣款。");
          if (state.balance < item.price) throw new Error("示範守夜幣不足，這次沒有扣款。");
          state.balance -= item.price;
          state.owned.push(item.id);
          state.transactions.unshift({ id: "demo-" + state.revision + "-" + item.id, itemId: item.id, amount: -item.price, balanceAfter: state.balance, createdAt: new Date().toISOString() });
        }, expectedRevision);
      },
      equip(itemId) {
        return mutate(state => {
          const item = catalog.get(itemId);
          if (!item || !state.owned.includes(item.id)) throw new Error("請先取得這個造型，再進行裝備。");
          state.equipped[item.type] = item.id;
        });
      },
      updateProfile(profile) {
        return mutate(state => {
          const name = String(profile.name || "").trim().replace(/\s+/g, " ");
          if (name.length < 2 || name.length > 20 || /[<>]/.test(name)) throw new Error("社員名稱請使用 2～20 個字，且不含 < 或 >。");
          const bio = String(profile.bio || "").trim(), game = String(profile.game || "").trim();
          if (bio.length > 160 || game.length > 30) throw new Error("自介或桌遊名稱超過字數限制。");
          state.profile = { ...state.profile, name, bio, game };
        });
      },
      simulateReward(kind) {
        const events = { post: { id: "demo:guide:approved:1", label: "桌遊攻略審核通過" }, like: { id: "demo:guide:like:member:1", label: "首次有效按讚他人的文章" }, received: { id: "demo:comment:received:member:1", label: "留言首次獲得一位社員的讚" } };
        return mutate(state => {
          const event = events[kind];
          if (!event) throw new Error("未知的示範事件。");
          if (state.eventIds.includes(event.id)) throw new Error("這個事件已登記，重複觸發不會再建立獎勵。");
          state.eventIds.push(event.id);
          state.rewards.unshift({ ...event, status: "awaiting-policy" });
          // No amount is guessed or credited before the owner defines the reward policy.
        });
      }
    };
  }
  function levelFromXp(total) {
    let remaining = Math.max(0, Number(total) || 0), level = 1;
    while (level < 9999 && remaining >= 30 + (level - 1) * 15) { remaining -= 30 + (level - 1) * 15; level++; }
    const required = level === 9999 ? 0 : 30 + (level - 1) * 15;
    return { level, remaining, required, percent: required ? Math.min(100, remaining / required * 100) : 100 };
  }
  const api = { KEY, createStore, initial, validate, levelFromXp };
  root.BGCMemberDemoStore = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
