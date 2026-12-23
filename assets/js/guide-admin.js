console.log("guide-admin.js 已載入");

(function () {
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

  let currentUser = null;
  let unsubscribePendingGuides = null;
  let unsubscribePublishedGuides = null;
  let unsubscribeReports = null;

  const msgEl = document.getElementById("guideAdminMsg");

  function setMsg(text, type) {
    if (!msgEl) return;
    msgEl.innerText = text || "";
    msgEl.className = type === "success" ? "guide-admin-msg success" : "guide-admin-msg";
  }


  function escapeHtml(text) {
    return String(text || "")
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;")
      .replaceAll("'", "&#039;");
  }

  function formatTime(timestamp) {
    if (!timestamp || !timestamp.toDate) return "";

    const date = timestamp.toDate();

    return date.toLocaleString("zh-TW", {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit"
    });
  }

  function ensureAdminLayout() {
    const page =
      document.querySelector(".guide-admin-page") ||
      document.querySelector("main") ||
      document.querySelector(".content") ||
      document.body;

    if (!document.getElementById("pendingGuideList")) {
      const pendingSection = document.createElement("section");
      pendingSection.className = "guide-admin-section";
      pendingSection.innerHTML = `
        <h2>貼文發布審核</h2>
        <p class="guide-admin-section-desc">社員送出的文章會先出現在這裡，幹部或管理員審核通過後才會公開。</p>
        <div id="pendingGuideList" class="reported-guide-list">
          <div class="reported-guide-empty">待審核貼文載入中...</div>
        </div>
      `;

      page.appendChild(pendingSection);
    }

    if (!document.getElementById("publishedGuideList")) {
      const publishedSection = document.createElement("section");
      publishedSection.className = "guide-admin-section";
      publishedSection.innerHTML = `
        <h2>已公開文章</h2>
        <p class="guide-admin-section-desc">首次公開的文章會自動通知社員。</p>
        <div id="publishedGuideList" class="reported-guide-list">
          <div class="reported-guide-empty">已公開文章載入中...</div>
        </div>
      `;

      page.appendChild(publishedSection);
    }

    if (!document.getElementById("reportedGuideList")) {
      const reportSection = document.createElement("section");
      reportSection.className = "guide-admin-section";
      reportSection.innerHTML = `
        <h2>疑慮審核</h2>
        <p class="guide-admin-section-desc">社員回報「文章有疑慮」的內容會出現在這裡。</p>
        <div id="reportedGuideList" class="reported-guide-list">
          <div class="reported-guide-empty">疑慮回報載入中...</div>
        </div>
      `;

      page.appendChild(reportSection);
    }
  }

  function getPendingListEl() {
    return document.getElementById("pendingGuideList");
  }

  function getPublishedListEl() {
    return document.getElementById("publishedGuideList");
  }

  function getReportListEl() {
    return document.getElementById("reportedGuideList");
  }

  const canReview = () => !!currentUser && window.BGCEnrollment.staff(currentUser.uid);
  const pendingDocs = new Map();
  async function submitReview(guideId, patch) {
    const original = pendingDocs.get(guideId);
    if (!original || !canReview()) throw Error("請重新載入投稿。");
    const user = currentUser;
    const ref = db.collection("guides").doc(guideId);
    const {publishNotice}=await import('/guides/publication.mjs?v=ops1');
    await db.runTransaction(async tx => {
      const latest = (await tx.get(ref)).data();
      if (user.uid !== currentUser?.uid || !canReview() || latest?.status !== "pending" ||
        (latest.updatedAt?.toMillis?.() ?? 0) !== (original.updatedAt?.toMillis?.() ?? 0)) {
        throw Error("文章已更新，請重新確認。");
      }
      if(patch.status==="published"){
        const at=publishNotice(db,tx,guideId,latest,user.uid);
        tx.update(ref,{...patch,forumNotifiedAt:at});
      }else tx.update(ref,patch);
    });
  }

  async function approveGuide(guideId) {
    if (!canReview()) {
      setMsg("請使用幹部或管理員帳號。");
      return;
    }

    const ok = confirm("確定審核通過並公開這篇文章嗎？首次公開會自動通知全體社員。");
    if (!ok) return;

    try {
      await submitReview(guideId, {
        status: "published",
        reviewStatus: "approved",
        rejectionReason: firebase.firestore.FieldValue.delete(),
        noticeAt: firebase.firestore.FieldValue.serverTimestamp(),
        reviewedBy: currentUser.uid,
        reviewedByEmail: firebase.firestore.FieldValue.delete(),
        reviewedAt: firebase.firestore.FieldValue.serverTimestamp(),
        updatedAt: firebase.firestore.FieldValue.serverTimestamp()
      });

      setMsg("文章已審核通過並公開。", "success");
    } catch (error) {
      console.error("審核通過失敗：", error);
      setMsg("審核通過失敗，請稍後再試。");
    }
  }

  async function rejectGuide(guideId) {
    if (!canReview()) {
      setMsg("請使用幹部或管理員帳號。");
      return;
    }

    const reason = prompt("請輸入審核失敗原因，社員會在「我的貼文」看到這段說明：");

    if (reason === null) return;

    const reasonText = reason.trim() || "這篇文章未通過審核，可修改後重新送審。";

    try {
      await submitReview(guideId, {
        status: "rejected",
        reviewStatus: "rejected",
        rejectionReason: reasonText,
        reviewedBy: currentUser.uid,
        reviewedByEmail: firebase.firestore.FieldValue.delete(),
        reviewedAt: firebase.firestore.FieldValue.serverTimestamp(),
        updatedAt: firebase.firestore.FieldValue.serverTimestamp()
      });

      setMsg("文章已標記為審核失敗。", "success");
    } catch (error) {
      console.error("標記審核失敗失敗：", error);
      setMsg("未能退回文章，請確認文章是否已由其他幹部處理。");
    }
  }

  async function deleteGuideByAdmin(guideId, title) {
    if (!canReview()) {
      setMsg("請使用幹部或管理員帳號。");
      return;
    }

    const ok = confirm(`確定刪除文章「${title || "未命名文章"}」嗎？刪除後無法復原。`);
    if (!ok) return;

    try {
      await (await import("/guides/rich.mjs?v=ops1")).deleteGuide(db,guideId);
      setMsg("文章已刪除。", "success");
    } catch (error) {
      console.error("刪除文章失敗：", error);
      setMsg("刪除文章失敗，請稍後再試。");
    }
  }

  async function loadGuideData(guideId) {
    try {
      const doc = await db.collection("guides").doc(guideId).get();

      if (!doc.exists) return null;

      return {
        id: doc.id,
        data: doc.data()
      };
    } catch (error) {
      console.error("讀取文章失敗：", error);
      return null;
    }
  }

  const revisions={pending:0,published:0,reports:0};
  async function renderPendingGuides(snapshot) {
    const version=++revisions.pending;
    const listEl = getPendingListEl();
    if (!listEl) return;

    if (!canReview()) {
      listEl.innerHTML = `<div class="reported-guide-empty">你沒有審核文章權限。</div>`;
      return;
    }

    pendingDocs.clear();
    for (const doc of snapshot.docs) pendingDocs.set(doc.id, doc.data());
    if (snapshot.empty) {
      listEl.innerHTML = `<div class="reported-guide-empty">目前沒有待審核貼文。</div>`;
      return;
    }

    const docs = snapshot.docs.slice().sort(function (a, b) {
      const aTime = a.data().submittedAt && a.data().submittedAt.toMillis ? a.data().submittedAt.toMillis() : 0;
      const bTime = b.data().submittedAt && b.data().submittedAt.toMillis ? b.data().submittedAt.toMillis() : 0;
      return bTime - aTime;
    });

    let html = "";

    const ids=await window.BGCDiscussion.forumIds(db,docs.map(doc=>doc.data().authorUid));
    if(!canReview()||version!==revisions.pending)return;
    docs.forEach(function (doc) {
      const data = doc.data();
      const title = data.title || "未命名文章";
      const category = data.category || "未分類";
      const gameName = data.gameName || "";
      const summary = data.summary || "";
      const coverImage = data.coverImage || "";
      const authorName = ids.get(data.authorUid) || "社員";

      html += `
        <article class="reported-guide-card">
          ${
            coverImage
              ? `
                <a class="reported-guide-cover-link" href="/guides/post/?id=${encodeURIComponent(doc.id)}">
                  <img class="reported-guide-cover" src="${escapeHtml(coverImage)}" alt="${escapeHtml(title)}">
                </a>
              `
              : `<div class="reported-guide-cover reported-guide-cover-empty">無封面</div>`
          }

          <div class="reported-guide-body">
            <a class="reported-guide-title-link" href="/guides/post/?id=${encodeURIComponent(doc.id)}">
              <h2>${escapeHtml(title)}</h2>
            </a>

            <div class="reported-guide-meta">
              <span>主題：${escapeHtml(gameName || "未分類主題")}</span>
              <span>・${escapeHtml(authorName)}</span>
              <span class="reported-guide-pill">${escapeHtml(category)}</span>
              <span class="reported-guide-pill pending">待審核</span>
            </div>

            <p class="reported-guide-summary">${escapeHtml(summary || "這篇文章沒有摘要。")}</p>

            <div class="reported-reason-box pending-box">
              <strong>送審時間：</strong>
              <div>${escapeHtml(formatTime(data.submittedAt) || "未記錄")}</div>
            </div>

            <div class="reported-guide-actions">
              <a class="reported-guide-read-btn" href="/guides/post/?id=${encodeURIComponent(doc.id)}">查看文章</a>
              <button class="reported-guide-approve-btn" type="button" data-guide-id="${escapeHtml(doc.id)}">審核通過</button>
              <button class="reported-guide-reject-btn" type="button" data-guide-id="${escapeHtml(doc.id)}">審核失敗</button>
              ${canReview() ? `<button class="reported-guide-delete-btn" type="button" data-guide-id="${escapeHtml(doc.id)}" data-title="${escapeHtml(title)}">刪除文章</button>` : ""}
            </div>
          </div>
        </article>
      `;
    });

    listEl.innerHTML = html;

    listEl.querySelectorAll(".reported-guide-approve-btn").forEach(function (btn) {
      btn.addEventListener("click", function () {
        approveGuide(btn.dataset.guideId);
      });
    });

    listEl.querySelectorAll(".reported-guide-reject-btn").forEach(function (btn) {
      btn.addEventListener("click", function () {
        rejectGuide(btn.dataset.guideId);
      });
    });

    listEl.querySelectorAll(".reported-guide-delete-btn").forEach(function (btn) {
      btn.addEventListener("click", function () {
        deleteGuideByAdmin(btn.dataset.guideId, btn.dataset.title);
      });
    });
  }

  async function renderPublishedGuides(snapshot) {
    const version=++revisions.published;
    const listEl = getPublishedListEl();
    if (!listEl) return;

    if (!canReview()) {
      listEl.innerHTML = `<div class="reported-guide-empty">你沒有管理文章權限。</div>`;
      return;
    }

    if (snapshot.empty) {
      listEl.innerHTML = `<div class="reported-guide-empty">目前沒有已公開文章。</div>`;
      return;
    }

    const docs = snapshot.docs.slice().sort(function (a, b) {
      const aTime = a.data().reviewedAt && a.data().reviewedAt.toMillis ? a.data().reviewedAt.toMillis() : 0;
      const bTime = b.data().reviewedAt && b.data().reviewedAt.toMillis ? b.data().reviewedAt.toMillis() : 0;
      return bTime - aTime;
    });

    let html = "";

    const ids=await window.BGCDiscussion.forumIds(db,docs.map(doc=>doc.data().authorUid));
    if(!canReview()||version!==revisions.published)return;
    docs.forEach(function (doc) {
      const data = doc.data();
      const title = data.title || "未命名文章";
      const category = data.category || "未分類";
      const gameName = data.gameName || "";
      const summary = data.summary || "";
      const coverImage = data.coverImage || "";
      const authorName = ids.get(data.authorUid) || "社員";

      html += `
        <article class="reported-guide-card">
          ${
            coverImage
              ? `
                <a class="reported-guide-cover-link" href="/guides/post/?id=${encodeURIComponent(doc.id)}">
                  <img class="reported-guide-cover" src="${escapeHtml(coverImage)}" alt="${escapeHtml(title)}">
                </a>
              `
              : `<div class="reported-guide-cover reported-guide-cover-empty">無封面</div>`
          }

          <div class="reported-guide-body">
            <a class="reported-guide-title-link" href="/guides/post/?id=${encodeURIComponent(doc.id)}">
              <h2>${escapeHtml(title)}</h2>
            </a>

            <div class="reported-guide-meta">
              <span>主題：${escapeHtml(gameName || "未分類主題")}</span>
              <span>・${escapeHtml(authorName)}</span>
              <span class="reported-guide-pill">${escapeHtml(category)}</span>
              <span class="reported-guide-pill published">已公開</span>
            </div>

            <p class="reported-guide-summary">${escapeHtml(summary || "這篇文章沒有摘要。")}</p>

            <div class="reported-reason-box pending-box">
              <strong>公開時間：</strong>
              <div>${escapeHtml(formatTime(data.reviewedAt) || "未記錄")}</div>
            </div>

            <div class="reported-guide-actions">
              <a class="reported-guide-read-btn" href="/guides/post/?id=${encodeURIComponent(doc.id)}">查看文章</a>
              <button class="reported-guide-delete-btn" type="button" data-guide-id="${escapeHtml(doc.id)}" data-title="${escapeHtml(title)}">刪除文章</button>
            </div>
          </div>
        </article>
      `;
    });

    listEl.innerHTML = html;


    listEl.querySelectorAll(".reported-guide-delete-btn").forEach(function (btn) {
      btn.addEventListener("click", function () {
        deleteGuideByAdmin(btn.dataset.guideId, btn.dataset.title);
      });
    });
  }

  async function markReportResolved(reportId) {
    if (!canReview()) {
      setMsg("請使用幹部或管理員帳號。");
      return;
    }

    const ok = confirm("確定將這筆疑慮回報標記為已處理嗎？");
    if (!ok) return;

    try {
      await db.collection("reports").doc(reportId).update({
        status: "resolved",
        handledBy: currentUser.uid,
        handledByEmail: firebase.firestore.FieldValue.delete(),
        handledAt: firebase.firestore.FieldValue.serverTimestamp(),
        updatedAt: firebase.firestore.FieldValue.serverTimestamp()
      });

      setMsg("已標記為已處理。", "success");
    } catch (error) {
      console.error("標記已處理失敗：", error);
      setMsg("標記失敗，請稍後再試。");
    }
  }

  async function deleteReportedGuide(guideId, reportId, title) {
    if (!canReview()) {
      setMsg("請使用幹部或管理員帳號。");
      return;
    }

    const ok = confirm(`確定刪除被回報文章「${title || "未命名文章"}」嗎？刪除後無法復原。`);
    if (!ok) return;

    try {
      await (await import("/guides/rich.mjs?v=ops1")).deleteGuide(db,guideId,db.collection("reports").doc(reportId),{
        status: "deleted",
        handledBy: currentUser.uid,
        handledByEmail: firebase.firestore.FieldValue.delete(),
        handledAt: firebase.firestore.FieldValue.serverTimestamp(),
        updatedAt: firebase.firestore.FieldValue.serverTimestamp()
      });

      setMsg("文章已刪除，檢舉已結案。", "success");
    } catch (error) {
      console.error("刪除被回報文章失敗：", error);
      setMsg("刪除失敗，請稍後再試。");
    }
  }

  async function renderReports(snapshot) {
    const version=++revisions.reports;
    const listEl = getReportListEl();
    if (!listEl) return;

    if (!canReview()) {
      listEl.innerHTML = `<div class="reported-guide-empty">你沒有審核文章權限。</div>`;
      return;
    }

    if (snapshot.empty) {
      listEl.innerHTML = `<div class="reported-guide-empty">目前沒有被回報有疑慮的文章。</div>`;
      return;
    }

    const reportDocs = snapshot.docs.slice().sort(function (a, b) {
      const aTime = a.data().createdAt && a.data().createdAt.toMillis ? a.data().createdAt.toMillis() : 0;
      const bTime = b.data().createdAt && b.data().createdAt.toMillis ? b.data().createdAt.toMillis() : 0;
      return bTime - aTime;
    });

    const rows = [];

    for (const reportDoc of reportDocs) {
      const report = reportDoc.data();
      const guide = await loadGuideData(report.guideId);

      rows.push({
        reportId: reportDoc.id,
        report: report,
        guide: guide
      });
    }

    let html = "";

    const ids=await window.BGCDiscussion.forumIds(db,rows.map(r=>r.guide?.data.authorUid||r.report.guideAuthorUid));
    if(!canReview()||version!==revisions.reports)return;
    rows.forEach(function (row) {
      const report = row.report;
      const guide = row.guide;
      const guideData = guide ? guide.data : null;

      const title = guideData ? guideData.title : report.guideTitle;
      const category = guideData ? guideData.category : report.guideCategory;
      const gameName = guideData ? guideData.gameName : report.guideGameName;
      const summary = guideData ? guideData.summary : report.guideSummary;
      const coverImage = guideData && guideData.coverImage ? guideData.coverImage : report.guideCoverImage;
      const authorName = ids.get(guideData?.authorUid||report.guideAuthorUid) || "社員";

      html += `
        <article class="reported-guide-card">
          ${
            coverImage
              ? `
                <a class="reported-guide-cover-link" href="/guides/post/?id=${encodeURIComponent(report.guideId)}">
                  <img class="reported-guide-cover" src="${escapeHtml(coverImage)}" alt="${escapeHtml(title || "文章封面")}">
                </a>
              `
              : `<div class="reported-guide-cover reported-guide-cover-empty">無封面</div>`
          }

          <div class="reported-guide-body">
            <a class="reported-guide-title-link" href="/guides/post/?id=${encodeURIComponent(report.guideId)}">
              <h2>${escapeHtml(title || "未命名文章")}</h2>
            </a>

            <div class="reported-guide-meta">
              <span>主題：${escapeHtml(gameName || "未分類主題")}</span>
              <span>・${escapeHtml(authorName || "未命名社員")}</span>
              <span class="reported-guide-pill">${escapeHtml(category || "未分類")}</span>
              <span class="reported-guide-pill danger">疑慮回報</span>
            </div>

            <p class="reported-guide-summary">${escapeHtml(summary || "這篇文章沒有摘要。")}</p>

            <div class="reported-reason-box">
              <strong>疑慮內容：</strong>
              <div>${escapeHtml(report.reason || "未填寫")}</div>
              <small>
                回報者：${escapeHtml(report.reporterName || "未命名社員")}
                ・${escapeHtml(formatTime(report.createdAt))}
              </small>
            </div>

            ${
              guide
                ? `
                  <div class="reported-guide-actions">
                    <a class="reported-guide-read-btn" href="/guides/post/?id=${encodeURIComponent(report.guideId)}">查看文章</a>
                    <button class="reported-guide-delete-btn" type="button" data-guide-id="${escapeHtml(report.guideId)}" data-report-id="${escapeHtml(row.reportId)}" data-title="${escapeHtml(title || "未命名文章")}">刪除文章</button>
                    <button class="reported-guide-resolve-btn" type="button" data-report-id="${escapeHtml(row.reportId)}">標記已處理</button>
                  </div>
                `
                : `
                  <div class="reported-guide-actions">
                    <button class="reported-guide-resolve-btn" type="button" data-report-id="${escapeHtml(row.reportId)}">文章已不存在，標記已處理</button>
                  </div>
                `
            }
          </div>
        </article>
      `;
    });

    listEl.innerHTML = html;

    listEl.querySelectorAll(".reported-guide-delete-btn").forEach(function (btn) {
      btn.addEventListener("click", function () {
        deleteReportedGuide(btn.dataset.guideId, btn.dataset.reportId, btn.dataset.title);
      });
    });

    listEl.querySelectorAll(".reported-guide-resolve-btn").forEach(function (btn) {
      btn.addEventListener("click", function () {
        markReportResolved(btn.dataset.reportId);
      });
    });
  }

  function injectStyles() {
    if (document.getElementById("guideAdminExtraStyle")) return;

    const style = document.createElement("style");
    style.id = "guideAdminExtraStyle";
    style.innerHTML = `
      .guide-admin-section {
        margin-top: 2.2rem;
      }

      .guide-admin-section h2 {
        margin-bottom: 0.35rem;
      }

      .guide-admin-section-desc {
        opacity: 0.78;
        line-height: 1.7;
        margin-bottom: 1rem;
      }

      .reported-guide-card {
        display: grid;
        grid-template-columns: 240px minmax(0, 1fr);
        gap: 1.35rem;
        align-items: center;
        padding: 1rem;
        border-radius: 16px;
        background: rgba(255,255,255,0.055);
        border: 1px solid rgba(255,255,255,0.08);
        color: inherit;
        margin-bottom: 1rem;
      }

      .reported-guide-cover-link {
        display: block;
        line-height: 0;
      }

      .reported-guide-cover {
        width: 100%;
        height: 150px;
        object-fit: cover;
        border-radius: 12px;
        background: #303437;
        display: block;
      }

      .reported-guide-cover-empty {
        display: flex;
        align-items: center;
        justify-content: center;
        opacity: 0.65;
        line-height: 1.2;
      }

      .reported-guide-body {
        min-width: 0;
        display: block;
      }

      .reported-guide-title-link {
        display: block !important;
        color: inherit;
        text-decoration: none;
        margin: 0 !important;
        padding: 0 !important;
      }

      .reported-guide-title-link:hover {
        text-decoration: none;
      }

      .reported-guide-title-link h2 {
        margin: 0 0 0.45rem 0 !important;
        padding: 0 !important;
        line-height: 1.25 !important;
        font-size: 1.45rem;
      }

      .reported-guide-meta {
        display: flex;
        align-items: center;
        flex-wrap: wrap;
        gap: 0.35rem;
        opacity: 0.78;
        font-size: 0.92rem;
        line-height: 1.55;
        margin: 0 !important;
        padding: 0 !important;
      }

      .reported-guide-pill {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        padding: 3px 10px;
        border-radius: 999px;
        border: 1px solid rgba(79,177,186,0.45);
        background: rgba(79,177,186,0.12);
        color: inherit;
        font-size: 0.82rem;
        font-weight: 700;
        line-height: 1.25;
        white-space: nowrap;
        opacity: 1;
      }

      .reported-guide-pill.pending {
        border-color: rgba(255, 214, 102, 0.6);
        background: rgba(255, 214, 102, 0.16);
      }

      .reported-guide-pill.danger {
        border-color: rgba(255, 138, 128, 0.6);
        background: rgba(255, 138, 128, 0.13);
      }

      .reported-guide-pill.published {
        border-color: rgba(143, 209, 158, 0.6);
        background: rgba(143, 209, 158, 0.14);
      }


      .reported-guide-summary {
        margin: 0.45rem 0 0 0 !important;
        padding: 0 !important;
        line-height: 1.65;
      }

      .reported-reason-box {
        margin-top: 0.8rem;
        padding: 0.85rem;
        border-radius: 12px;
        background: rgba(255,180,169,0.10);
        border: 1px solid rgba(255,180,169,0.28);
        line-height: 1.65;
      }

      .reported-reason-box.pending-box {
        background: rgba(255, 214, 102, 0.10);
        border-color: rgba(255, 214, 102, 0.28);
      }

      .reported-reason-box small {
        display: block;
        margin-top: 0.55rem;
        opacity: 0.72;
        line-height: 1.5;
      }

      .reported-guide-actions {
        display: flex;
        gap: 0.5rem;
        flex-wrap: wrap;
        align-items: center;
        margin-top: 0.95rem;
      }

      .reported-guide-read-btn,
      .reported-guide-delete-btn,
      .reported-guide-resolve-btn,
      .reported-guide-approve-btn,
      .reported-guide-reject-btn {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        padding: 7px 12px;
        border-radius: 999px;
        font-size: 0.88rem;
        font-weight: 700;
        text-decoration: none;
        border: 1px solid rgba(255,255,255,0.18);
        background: transparent;
        color: inherit;
        cursor: pointer;
        line-height: 1.2;
      }

      .reported-guide-read-btn:hover,
      .reported-guide-resolve-btn:hover,
      .reported-guide-approve-btn:hover {
        border-color: rgb(79,177,186);
        text-decoration: none;
      }

      .reported-guide-approve-btn {
        border-color: rgba(79,177,186,0.45);
        background: rgba(79,177,186,0.12);
      }

      .reported-guide-reject-btn {
        border-color: rgba(255, 214, 102, 0.45);
        background: rgba(255, 214, 102, 0.10);
      }

      .reported-guide-reject-btn:hover {
        border-color: rgba(255, 214, 102, 0.8);
      }

      .reported-guide-delete-btn:hover {
        border-color: #ff8a80;
        color: #ffb4a9;
      }

      @media (max-width: 720px) {
        .reported-guide-card {
          grid-template-columns: 1fr;
          align-items: start;
        }

        .reported-guide-cover {
          height: 190px;
        }
      }
    `;

    document.head.appendChild(style);
  }

  function clearSubscriptions() {
    if (unsubscribePendingGuides) {
      unsubscribePendingGuides();
      unsubscribePendingGuides = null;
    }

    if (unsubscribePublishedGuides) {
      unsubscribePublishedGuides();
      unsubscribePublishedGuides = null;
    }

    if (unsubscribeReports) {
      unsubscribeReports();
      unsubscribeReports = null;
    }
  }

  function startAdminListeners() {
    clearSubscriptions();
    ensureAdminLayout();

    unsubscribePendingGuides = db.collection("guides")
      .where("status", "==", "pending")
      .onSnapshot(renderPendingGuides, function (error) {
        console.error("監聽待審核貼文失敗：", error);
        const listEl = getPendingListEl();
        if (listEl) {
          listEl.innerHTML = `<div class="reported-guide-empty">待審核貼文載入失敗。</div>`;
        }
      });

    unsubscribePublishedGuides = db.collection("guides")
      .where("status", "==", "published")
      .onSnapshot(renderPublishedGuides, function (error) {
        console.error("監聽已公開文章失敗：", error);
        const listEl = getPublishedListEl();
        if (listEl) {
          listEl.innerHTML = `<div class="reported-guide-empty">已公開文章載入失敗。</div>`;
        }
      });

    unsubscribeReports = db.collection("reports")
      .where("status", "==", "open")
      .onSnapshot(renderReports, function (error) {
        console.error("監聽疑慮回報失敗：", error);
        const listEl = getReportListEl();
        if (listEl) {
          listEl.innerHTML = `<div class="reported-guide-empty">疑慮回報載入失敗。</div>`;
        }
      });
  }

  injectStyles();

  const stopRole = window.BGCEnrollment.watch(user => {
    clearSubscriptions();
    ++revisions.pending; ++revisions.published; ++revisions.reports;
    currentUser = user;
    pendingDocs.clear();
    const controls = document.querySelector("[data-admin-controls]");
    if (controls) controls.hidden = !canReview();
    for (const el of [getPendingListEl(), getPublishedListEl(), getReportListEl()]) el?.replaceChildren();
    if (!canReview()) {
      setMsg(user ? "請使用幹部或管理員帳號。" : "請先登入。");
      return;
    }
    setMsg("");
    startAdminListeners();
  });
  window.addEventListener("beforeunload", () => {stopRole(); clearSubscriptions();});
})();
