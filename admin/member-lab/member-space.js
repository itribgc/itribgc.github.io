(function () {
  "use strict";
  let started = false;
  function start() {
  if (started) return;
  const access = window.BGCMemberLabAccess;
  if (!access || !access.isAuthorized()) return;
  started = true;
  const catalog = window.BGCMemberCatalog, storeApi = window.BGCMemberDemoStore;
  let storage;
  try { storage = window.localStorage; } catch (_) { storage = { getItem() { throw new Error("Unavailable"); }, setItem() { throw new Error("Unavailable"); } }; }
  const store = storeApi.createStore(storage);
  let state = store.read(), filter = "all", sort = "recommended", homeTab = "activity", visitor = false, pending = null, toastTimer;
  const content = document.getElementById("app-content");
  const $ = id => document.getElementById(id);
  const escape = text => String(text == null ? "" : text).replace(/[&<>"']/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);
  const money = amount => Number(amount).toLocaleString("zh-TW");
  const item = id => catalog.get(id);
  const currentView = () => ["home", "shop", "wardrobe"].includes(location.hash.slice(1)) ? location.hash.slice(1) : "home";
  function artwork(id) {
    const drawing = {
      owl: '<path d="M30 39 25 14 48 31Q60 25 72 31L95 14 90 41Q108 70 87 99Q60 116 33 99Q12 74 30 39Z" fill="#95b8a0"/><path d="M34 52Q60 34 86 52L83 84Q60 106 37 84Z" fill="#e5dec0"/><path d="M25 64 18 84 35 80M95 64 102 84 85 80" fill="#577b71"/><circle cx="44" cy="61" r="14" fill="#f8e9bb"/><circle cx="76" cy="61" r="14" fill="#f8e9bb"/><circle cx="46" cy="62" r="6" fill="#203c42"/><circle cx="74" cy="62" r="6" fill="#203c42"/><circle cx="48" cy="59" r="2" fill="white"/><circle cx="76" cy="59" r="2" fill="white"/><path d="m54 76 6 9 6-9" fill="#c98b46"/><path d="m46 103-5 8m12-6-1 7m16-7 1 7m7-9 5 8" stroke="#d5ad67" stroke-width="4" stroke-linecap="round"/>',
      fox: '<path d="M29 48 18 14 49 33M91 48 102 14 71 33" fill="#d78956"/><path d="m28 39-4-15 15 12m52 3 4-15-15 12" fill="#efc69e"/><path d="M23 53Q60 20 97 53L88 86 60 108 32 86Z" fill="#e59a61"/><path d="m24 66 36 15 36-15-8 20-28 22-28-22Z" fill="#f5e4c7"/><path d="m40 58 10 5m20 0 10-5" stroke="#343b42" stroke-width="5" stroke-linecap="round"/><path d="m53 78 7 8 7-8" fill="#393f44"/><path d="M60 87v6l-7 4m7-4 7 4" fill="none" stroke="#7b594e" stroke-width="2"/>',
      cat: '<path d="m29 45-2-29 25 20q8-3 16 0l25-20-2 29q15 18 9 42-40 39-80 0-6-24 9-42" fill="#4b4c68"/><path d="m33 34-1-9 11 12m44-3 1-9-11 12" fill="#ba93ab"/><path d="M30 64q10-9 20 0m20 0q10-9 20 0" stroke="#e3d591" stroke-width="5" fill="none" stroke-linecap="round"/><path d="m55 78 5 5 5-5" fill="#dbada6"/><path d="M41 80 17 76m24 11-24 4m62-11 24-4m-24 11 24 4" stroke="#9e9bb2" stroke-width="2"/><path d="M61 39a8 8 0 1 1 0 15 7 7 0 0 0 0-15" fill="#e3d591"/>',
      ranger: '<path d="M22 105q3-32 38-35 35 3 38 35" fill="#678d69"/><circle cx="60" cy="61" r="28" fill="#e2c6a0"/><path d="M32 57q4-34 28-30 24-4 28 30L73 44 45 50Z" fill="#554c42"/><path d="m18 49 30-29 31 2 23 27Z" fill="#83a779"/><path d="m49 21 8-12 11 13" fill="#83a779"/><path d="M26 49h68" stroke="#c3cd96" stroke-width="5"/><circle cx="49" cy="64" r="3" fill="#374a41"/><circle cx="71" cy="64" r="3" fill="#374a41"/><path d="m54 76 6 3 6-3" stroke="#9b7862" stroke-width="2" fill="none"/><path d="m45 86 15 14 15-14" fill="#bfd09d"/>',
      mage: '<path d="M25 109q0-30 35-35 35 5 35 35" fill="#7778b4"/><circle cx="60" cy="68" r="25" fill="#e3c9bc"/><path d="M22 59 53 6 73 20 88 60Z" fill="#787ab5"/><path d="m17 60 87 2-4 8-79-2Z" fill="#a4a4d4"/><path d="m58 27 3 7 8 1-6 5 2 8-7-4-7 4 2-8-6-5 8-1Z" fill="#f3d599"/><circle cx="50" cy="76" r="3" fill="#494563"/><circle cx="70" cy="76" r="3" fill="#494563"/><path d="M50 88q10 5 20 0" stroke="#b28e86" stroke-width="2" fill="none"/><path d="m90 25 3 7 7 3-7 3-3 7-3-7-7-3 7-3Z" fill="#d7c9ed"/>',
      slime: '<ellipse cx="60" cy="103" rx="43" ry="7" fill="#122f3540"/><path d="M17 83q0-27 19-32 7-30 24-23 17-7 24 23 19 5 19 32-1 25-43 24-42 1-43-24" fill="#90d2ad"/><path d="M29 76q-4-16 13-22" stroke="#d4f5d7" stroke-width="6" fill="none" stroke-linecap="round"/><circle cx="45" cy="78" r="4" fill="#294d45"/><circle cx="75" cy="78" r="4" fill="#294d45"/><path d="M54 88q6 6 12 0" stroke="#294d45" stroke-width="3" fill="none" stroke-linecap="round"/><ellipse cx="33" cy="87" rx="7" ry="4" fill="#d7bb9b"/><ellipse cx="87" cy="87" rx="7" ry="4" fill="#d7bb9b"/>'
    };
    return '<svg viewBox="0 0 120 120" aria-hidden="true" focusable="false">' + (drawing[id] || drawing.owl) + '</svg>';
  }
  function scene(kind) {
    const themes = { forest: ["#1b3541", "#46666c", "#2c5358", "#193e43", "#a4beaa"], aurora: ["#292f4f", "#5e6583", "#3d526a", "#263d51", "#d2d0ef"], dawn: ["#6a6469", "#9c8980", "#756f72", "#455b61", "#efce9d"] };
    const c = themes[kind] || themes.forest;
    let trees = "";
    for (let i = 0; i < 14; i++) { const x = i * 69 - 20, y = 150 + i % 3 * 14, h = 35 + i % 4 * 12; trees += `<path d="M${x} 250v-${h + 38}m-24 ${h + 5} 24-${h} 24 ${h}m-42-18 18-${h - 12} 18 ${h - 12}" fill="${c[3]}" stroke="${c[3]}" stroke-width="5" transform="translate(0,${y - 187})"/>`; }
    return `<svg viewBox="0 0 800 240" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false"><path fill="${c[0]}" d="M0 0h800v240H0z"/><circle cx="620" cy="65" r="30" fill="${c[4]}"/><circle cx="632" cy="55" r="27" fill="${c[0]}"/><g fill="${c[4]}" opacity=".6"><circle cx="115" cy="45" r="1.5"/><circle cx="220" cy="72" r="2"/><circle cx="380" cy="32" r="1.5"/><circle cx="540" cy="36" r="1"/><circle cx="709" cy="103" r="2"/><circle cx="460" cy="93" r="1.5"/><path d="m316 62 2-6 2 6 6 2-6 2-2 6-2-6-6-2Z"/></g>${kind === "aurora" ? '<path d="M80 5q220 140 430-15M240-10q200 170 470 20" stroke="#96d8bd" stroke-width="25" opacity=".18" fill="none"/>' : ""}<path d="m0 172 90-66 70 43 105-67 100 73 110-48 84 45 85-40 156 62v66H0Z" fill="${c[1]}"/><path d="m0 198 140-38 113 36 109-38 147 39 97-31 194 28v46H0Z" fill="${c[2]}"/>${trees}<path d="M0 227q170-35 340 1t460-8v20H0Z" fill="${c[3]}"/><g transform="translate(454 130)"><path d="m0 25 42-27 43 27v62H0Z" fill="#213b3f"/><path d="m-8 27 50-34 51 34-8 8L42 6 0 35Z" fill="#607269"/><path d="M31 45h22v38H31Z" fill="#d7b57a"/><path d="M8 45h13v15H8m55-15h13v15H63" fill="#e8c989"/><path d="M34 48v33m8-33v33" stroke="#9d8257" stroke-width="2"/><path d="M68 0v-16h9V9" fill="#64756d"/></g></svg>`;
  }
  function portrait(equipped = state.equipped) { return `<div class="portrait ${escape(equipped.frame)}">${artwork(equipped.avatar)}</div>`; }
  function notify(text) { clearTimeout(toastTimer); $("toast").textContent = text; $("toast").classList.add("show"); toastTimer = setTimeout(() => $("toast").classList.remove("show"), 4500); }
  function apply(action, success) {
    if (!access.isAuthorized()) return;
    try { state = action(); render(); if (success) notify(success); } catch (error) { state = store.read(); render(); notify(error.message); }
  }
  function filters() { return `<div class="filters" aria-label="造型分類">${Object.entries(catalog.types).map(([key, label]) => `<button type="button" class="filter ${filter === key ? "active" : ""}" data-filter="${key}" aria-pressed="${filter === key}">${label}</button>`).join("")}</div>`; }
  function artPanel(product, showTag = true) {
    let visual = artwork(product.art);
    if (product.type === "frame") visual = portrait({ ...state.equipped, frame: product.id });
    if (product.type === "cover") visual = `<div class="cover-thumb">${scene(product.art)}</div>`;
    if (product.type === "title") visual = `<span class="title-demo">✦ ${escape(product.name)}</span>`;
    return `<div class="item-art ${product.tone}">${showTag ? `<span class="tag">${escape(product.tag)}</span>` : ""}${visual}</div>`;
  }
  function productCard(product, wardrobe) {
    const owned = state.owned.includes(product.id), equipped = state.equipped[product.type] === product.id;
    return `<article class="item-card">${artPanel(product)}<div class="item-body"><div class="item-category">${catalog.types[product.type]}</div><h3>${escape(product.name)}</h3><p>${escape(product.description)}</p><div class="item-bottom"><span class="price ${owned ? "free" : ""}">${owned ? equipped ? "已穿戴" : "已收藏" : "◈ " + money(product.price)}</span>${wardrobe || owned ? `<button type="button" class="button ${equipped ? "secondary" : "primary"} small" data-equip="${product.id}" ${equipped ? "disabled" : ""}>${equipped ? "使用中" : "穿戴"}</button>` : `<button type="button" class="button secondary small" data-buy="${product.id}">試穿與兌換</button>`}</div></div></article>`;
  }
  function profileCard() {
    const level = storeApi.levelFromXp(state.profile.xp), title = item(state.equipped.title), cover = item(state.equipped.cover);
    return `<section class="panel"><div class="scene">${scene(cover.art)}<span class="scene-label">A PLACE TO CALL YOUR OWN</span></div><div class="profile-body"><div class="profile-top">${portrait()}<div class="profile-names"><h2>${escape(state.profile.name)}<span class="level-badge">Lv.${level.level} · 示範</span></h2><span class="title-label">✦ ${escape(title.name)}</span></div>${!visitor ? '<button type="button" class="button secondary small" data-action="edit">編輯小屋</button>' : ""}</div><p class="bio">${escape(state.profile.bio)}</p><div class="profile-meta"><span>最愛桌遊 <strong>${escape(state.profile.game || "還在尋找下一款")}</strong></span><span>身分 <strong>示範社員</strong></span></div><div class="xp-row"><span><b>Lv.${level.level}</b> 下一段冒險</span><span>${level.remaining} / ${level.required} XP</span></div><div class="progress-track" role="progressbar" aria-label="示範等級經驗進度" aria-valuenow="${level.remaining}" aria-valuemin="0" aria-valuemax="${level.required}"><i style="width:${level.percent}%"></i></div><div class="profile-stats"><div class="stat"><b>${money(state.profile.xp)}</b><span>累積示範 XP</span></div><div class="stat"><b>${state.owned.length}</b><span>已收藏造型</span></div><div class="stat"><b>${new Set(state.owned.map(id => item(id).type)).size}</b><span>外觀類別</span></div></div></div><div class="collection-line"><p><b>我的小小收藏</b><br>每一款，都有自己的個性。</p><div class="collection-dots">${state.owned.filter(id => item(id).type === "avatar").map(id => `<span>${artwork(id)}</span>`).join("")}</div>${visitor ? "" : '<a href="#wardrobe" class="text-link">打開衣櫃</a>'}</div></section>`;
  }
  function activity() {
    if (homeTab === "transactions") return state.transactions.length ? state.transactions.map(tx => `<div class="list-row"><span class="row-icon" aria-hidden="true">◈</span><div><h3>兌換 ${escape(item(tx.itemId).name)}</h3><small>${escape(new Date(tx.createdAt).toLocaleString("zh-TW"))} · 餘額 ${money(tx.balanceAfter)}</small></div><span class="amount">${tx.amount} 幣</span></div>`).join("") : '<div class="empty-state">◈<b>還沒有兌換紀錄</b>到商店挑選一款喜歡的造型吧。</div>';
    if (homeTab === "rewards") return `<p class="section-note">模擬行為發生後自動登記事件；正式金額尚未設定，這裡不發幣。</p><div class="reward-actions">${[["post", "模擬文章通過審核"], ["like", "模擬有效按讚"], ["received", "模擬留言獲讚"]].map(([key, label]) => `<button class="button secondary" type="button" data-reward="${key}">${label}</button>`).join("")}</div>${state.rewards.length ? state.rewards.map(reward => `<div class="list-row"><span class="row-icon" aria-hidden="true">✧</span><div><h3>${escape(reward.label)}</h3><small>同一事件只登記一次 · 未入帳</small></div><span class="pill pending">金額待訂</span></div>`).join("") : '<div class="empty-state">✧<b>來試試自動獎勵流程</b>點選上方模擬按鈕；重複觸發相同事件不會重複登記。</div>'}`;
    return `<p class="section-note">以下為版面示意；未讀取社員文章或留言。</p><div class="list-row"><span class="row-icon" aria-hidden="true">▧</span><div><h3>從第一場遊戲，認識新的桌邊夥伴</h3><small>桌遊攻略 · 示範內容</small></div><span class="pill">文章示意</span></div><div class="list-row"><span class="row-icon" aria-hidden="true">✦</span><div><h3>今晚的好運，留給下一位守夜人</h3><small>活動心得 · 示範內容</small></div><span class="pill">文章示意</span></div>`;
  }
  function home() {
    return `${visitor ? '<div class="visitor-notice">正在預覽「其他社員看到的小屋」：隱藏餘額、交易紀錄與編輯操作。這只是管理員的版面模擬。</div>' : ""}<div class="home-grid"><div class="main-column">${profileCard()}<section class="panel panel-body">${visitor ? '<h2>最近的社團足跡</h2>' : `<div class="tabs" aria-label="小屋紀錄">${[["activity", "社團足跡"], ["transactions", "兌換紀錄"], ["rewards", "自動獎勵測試"]].map(([key, label]) => `<button type="button" data-home-tab="${key}" class="${homeTab === key ? "active" : ""}" aria-pressed="${homeTab === key}">${label}</button>`).join("")}</div>`}${activity()}</section></div><aside class="side-column">${!visitor ? `<section class="panel panel-body"><span class="aside-icon" aria-hidden="true">◈</span><h2>我的守夜幣</h2><div class="wallet-number">${money(state.balance)}<small>示範餘額</small></div><p class="small-note">讓每一次參與，變成一點喜歡的模樣。購買不會扣除 XP。</p><div class="wallet-actions"><a href="#shop" class="button primary">逛逛商店</a><button type="button" class="button secondary" data-action="ledger">查看紀錄</button></div></section>` : ""}<section class="panel panel-body"><h2>今天的裝扮</h2><div class="mini-equipped">${portrait()}<div><strong>${escape(item(state.equipped.avatar).name)}</strong><small>${escape(item(state.equipped.frame).name)}</small></div></div><p class="small-note">背景 · ${escape(item(state.equipped.cover).name)}<br>稱號 · ${escape(item(state.equipped.title).name)}</p>${visitor ? "" : '<a href="#wardrobe" class="text-link">換個心情，換個造型</a>'}</section><section class="panel panel-body note-panel"><p class="eyebrow">GROW TOGETHER</p><h2>一起玩，就是最好的開始。</h2><p>未來將透過發文與有效互動自動取得守夜幣。每個獎勵事件會留下紀錄，實際數字由社團另行決定。</p><span class="pill pending">獎勵規則規劃中</span></section></aside></div>`;
  }
  function shop(wardrobe) {
    let products = catalog.items.filter(product => (filter === "all" || product.type === filter) && (!wardrobe || state.owned.includes(product.id)));
    if (sort === "price") products = products.slice().sort((a, b) => a.price - b.price);
    if (sort === "unowned" && !wardrobe) products = products.filter(product => !state.owned.includes(product.id));
    const grid = `<div class="shop-toolbar">${filters()}${!wardrobe ? `<label class="visually-hidden" for="shop-sort">商品排序</label><select id="shop-sort"><option value="recommended" ${sort === "recommended" ? "selected" : ""}>預設排序</option><option value="price" ${sort === "price" ? "selected" : ""}>價格由低到高</option><option value="unowned" ${sort === "unowned" ? "selected" : ""}>只看未收藏</option></select>` : ""}</div><div class="shop-grid">${products.map(product => productCard(product, wardrobe)).join("")}</div>${!products.length ? '<div class="panel empty-state"><b>這一區還有新的收藏等著你</b><a href="#shop" class="text-link">到造型商店看看</a></div>' : ""}`;
    if (wardrobe) return `<div class="wardrobe-grid"><section class="panel fitting-preview"><div class="scene">${scene(item(state.equipped.cover).art)}</div><div class="panel-body">${portrait()}<h2>${escape(state.profile.name)}</h2><span class="title-label">✦ ${escape(item(state.equipped.title).name)}</span><p>點選已收藏造型的「穿戴」，小屋就會立刻換裝。</p><a href="#home" class="button secondary">回我的小屋</a></div></section><section>${grid}</section></div><p class="catalog-note">造型設定僅儲存在這個瀏覽器的管理員測試資料中。</p>`;
    return `<section class="shop-intro"><div><p class="eyebrow">LITTLE THINGS, YOUR OWN STYLE</p><h2>每一個守夜人，都有自己的模樣。</h2><p>角色、頭像框、小屋背景與稱號，慢慢收藏，隨心搭配。</p></div><div class="coin-balance"><span aria-hidden="true">◈</span>${money(state.balance)}</div></section>${grid}<p class="catalog-note">所有價格均為介面示例，尚未定案。造型不影響遊戲能力；免費造型已放入衣櫃。</p>`;
  }
  function render() {
    if (!access.isAuthorized()) return;
    state = store.read();
    const view = currentView();
    document.querySelectorAll("[data-nav]").forEach(link => { const active = link.dataset.nav === view; link.classList.toggle("active", active); if (active) link.setAttribute("aria-current", "page"); else link.removeAttribute("aria-current"); });
    const titles = { home: ["THE NIGHT IS YOURS", visitor ? "社員小屋 · 訪客視角" : "我的個人小屋", "把每一次相聚，收進屬於你的角落。"], shop: ["THE NIGHT MARKET", "造型商店", "帶一點喜歡的模樣，回到你的桌邊。"], wardrobe: ["YOUR LITTLE COLLECTION", "我的衣櫃", "把喜歡的造型穿上，準備下一場冒險。"] };
    ["page-eyebrow", "page-title", "page-subtitle"].forEach((id, index) => { $(id).textContent = titles[view][index]; });
    $("heading-actions").innerHTML = view === "home" ? `<button type="button" class="button secondary" data-action="visitor">${visitor ? "返回我的視角" : "預覽訪客視角"}</button>` : '<a href="#home" class="button secondary">回我的小屋</a>';
    $("header-balance").textContent = money(state.balance);
    document.querySelector(".header-account .coin-balance").hidden = visitor && view === "home";
    $("account-avatar").innerHTML = artwork(state.equipped.avatar);
    document.title = titles[view][1] + "｜管理員測試・守夜人桌遊社";
    content.innerHTML = (!store.persistent() ? '<div class="storage-note">瀏覽器儲存空間不可用或資料格式異常。仍可體驗，但重新整理後可能不保留；可使用「重設體驗」恢復。</div>' : "") + (view === "home" ? home() : shop(view === "wardrobe"));
  }
  function showPurchase(id) {
    const product = item(id);
    if (!product || state.owned.includes(id)) return;
    pending = { id, revision: state.revision };
    const look = { ...state.equipped, [product.type]: id };
    $("purchase-title").textContent = product.name;
    $("purchase-detail").innerHTML = `<div class="scene" style="height:130px;border-radius:12px">${scene(item(look.cover).art)}</div><div class="fitting-preview" style="margin-top:-45px">${portrait(look)}<span class="title-label">✦ ${escape(item(look.title).name)}</span></div><p class="small-note">${escape(product.description)}</p><div class="purchase-summary"><span>示範價格</span><b>◈ ${money(product.price)}</b></div><div class="purchase-summary"><span>兌換後示範餘額</span><b>${state.balance >= product.price ? money(state.balance - product.price) : "餘額不足"}</b></div>`;
    $("confirm-purchase").disabled = state.balance < product.price;
    $("confirm-purchase").textContent = state.balance < product.price ? "示範餘額不足" : "確認兌換";
    $("purchase-dialog").returnValue = "";
    $("purchase-dialog").showModal();
  }
  document.addEventListener("click", event => {
    if (!access.isAuthorized()) return;
    const target = event.target.closest("button");
    if (!target) return;
    if (target.dataset.filter) { filter = target.dataset.filter; render(); }
    if (target.dataset.buy) showPurchase(target.dataset.buy);
    if (target.dataset.equip) apply(() => store.equip(target.dataset.equip), "已換上新造型，小屋也一起更新了。");
    if (target.dataset.homeTab) { homeTab = target.dataset.homeTab; render(); }
    if (target.dataset.reward) apply(() => store.simulateReward(target.dataset.reward), "已登記示範事件；獎勵金額待訂，尚未發幣。");
    if (target.dataset.closeDialog) $(target.dataset.closeDialog).close();
    if (target.dataset.action === "visitor") { visitor = !visitor; homeTab = "activity"; render(); }
    if (target.dataset.action === "ledger") { homeTab = "transactions"; render(); }
    if (target.dataset.action === "edit") { $("profile-name").value = state.profile.name; $("profile-bio").value = state.profile.bio; $("profile-game").value = state.profile.game; $("edit-error").textContent = ""; $("edit-dialog").showModal(); }
  });
  document.addEventListener("change", event => { if (access.isAuthorized() && event.target.id === "shop-sort") { sort = event.target.value; render(); } });
  $("purchase-dialog").addEventListener("close", () => {
    if ($("purchase-dialog").returnValue === "confirm" && pending && access.isAuthorized()) { const request = pending; pending = null; apply(() => store.purchase(request.id, request.revision), "兌換成功！到衣櫃點選「穿戴」就能使用。"); } else pending = null;
  });
  $("edit-form").addEventListener("submit", event => {
    event.preventDefault(); if (!access.isAuthorized()) return;
    try { state = store.updateProfile({ name: $("profile-name").value, bio: $("profile-bio").value, game: $("profile-game").value }); $("edit-dialog").close(); render(); notify("你的示範小屋已更新。"); } catch (error) { $("edit-error").textContent = error.message; }
  });
  $("reset-demo").addEventListener("click", () => { if (access.isAuthorized()) { $("reset-dialog").returnValue = ""; $("reset-dialog").showModal(); } });
  $("reset-dialog").addEventListener("close", () => { if ($("reset-dialog").returnValue === "confirm") apply(() => store.reset(), "已恢復初始示範資料。"); });
  window.addEventListener("hashchange", () => { filter = "all"; visitor = false; homeTab = "activity"; render(); if (access.isAuthorized()) $("page-title").focus({ preventScroll: true }); });
  window.addEventListener("storage", event => { if (event.key === storeApi.KEY || event.key === null) render(); });
  window.addEventListener("bgc-lab-unlocked", render);
  window.addEventListener("bgc-lab-locked", () => { pending = null; clearTimeout(toastTimer); $("toast").classList.remove("show"); });
  render();
  }
  window.addEventListener("bgc-lab-unlocked", start);
  start();
})();
