console.log("guide-edit.js 已載入");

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

  const ADMIN_EMAIL = "itribgc@gmail.com";
  const allowedCategories = ["桌遊攻略", "活動心得", "規則討論", "開箱分享", "揪團交流"];

  let currentUser = null;
  let currentGuideId = "";
  let currentGuideData = null;

  let categoryInput = document.getElementById("guideCategory");
  const titleInput = document.getElementById("guideTitle");
  const gameInput = document.getElementById("guideGameName");
  const coverInput = document.getElementById("guideCoverImage");
  const coverPreviewWrap = document.getElementById("guideCoverPreviewWrap");
  const coverPreview = document.getElementById("guideCoverPreview");
  const summaryInput = document.getElementById("guideSummary");
  const contentInput = document.getElementById("guideContent");
  const fontSizeInput = document.getElementById("mdFontSizeInput");
  const previewBtn = document.getElementById("guidePreviewBtn");
  const saveBtn = document.getElementById("guideSaveBtn") || document.getElementById("guidePublishBtn");
  const msg = document.getElementById("guideEditorMsg");
  const previewBox = document.getElementById("guidePreview");
  const previewContent = document.getElementById("guidePreviewContent");

  const imageModal = document.getElementById("mdImageModal");
  const imageAltInput = document.getElementById("mdImageAlt");
  const imageUrlInput = document.getElementById("mdImageUrl");
  const imageMsg = document.getElementById("mdImageMsg");
  const imageCancelBtn = document.getElementById("mdImageCancelBtn");
  const imageInsertBtn = document.getElementById("mdImageInsertBtn");

  const linkModal = document.getElementById("mdLinkModal");
  const linkTextInput = document.getElementById("mdLinkText");
  const linkUrlInput = document.getElementById("mdLinkUrl");
  const linkMsg = document.getElementById("mdLinkMsg");
  const linkCancelBtn = document.getElementById("mdLinkCancelBtn");
  const linkInsertBtn = document.getElementById("mdLinkInsertBtn");

  function getGuideId() {
    const params = new URLSearchParams(window.location.search);
    return params.get("id");
  }

  function isAdmin() {
    return currentUser && currentUser.email === ADMIN_EMAIL;
  }

  function canEditArticle() {
    return (
      currentUser &&
      currentGuideData &&
      (
        currentGuideData.authorUid === currentUser.uid ||
        isAdmin()
      )
    );
  }

  function setMsg(text, type) {
    if (!msg) return;
    msg.innerText = text || "";
    msg.className = type === "success" ? "guide-editor-msg success" : "guide-editor-msg";
  }

  function escapeHtml(text) {
    return String(text || "")
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;")
      .replaceAll("'", "&#039;");
  }

  function normalizeImageUrl(url) {
    const value = String(url || "").trim();
    if (!value) return "";
    if (value.startsWith("/")) return value;
    return value;
  }

  function isValidUrl(url) {
    const value = String(url || "").trim();
    if (!value) return false;
    if (value.startsWith("/")) return true;

    try {
      const parsed = new URL(value);
      return parsed.protocol === "https:" || parsed.protocol === "http:";
    } catch (error) {
      return false;
    }
  }

  function isValidImageUrl(url) {
    const value = String(url || "").trim();
    if (!value) return true;
    if (value.startsWith("/")) return true;

    try {
      const parsed = new URL(value);
      return parsed.protocol === "https:" || parsed.protocol === "http:";
    } catch (error) {
      return false;
    }
  }

  function createCategoryInputIfMissing() {
    categoryInput = document.getElementById("guideCategory");

    if (categoryInput) return categoryInput;

    const anchor =
      titleInput ||
      gameInput ||
      coverInput ||
      summaryInput ||
      contentInput;

    if (!anchor || !anchor.parentNode) {
      console.warn("找不到可以插入文章分類欄位的位置");
      return null;
    }

    const wrapper = document.createElement("div");
    wrapper.className = "guide-field guide-category-auto-field";
    wrapper.innerHTML = `
      <label for="guideCategory">文章分類</label>
      <select id="guideCategory">
        <option value="桌遊攻略">桌遊攻略</option>
        <option value="活動心得">活動心得</option>
        <option value="規則討論">規則討論</option>
        <option value="開箱分享">開箱分享</option>
        <option value="揪團交流">揪團交流</option>
      </select>
    `;

    anchor.parentNode.insertBefore(wrapper, anchor);

    const styleId = "guideAutoCategoryStyle";
    if (!document.getElementById(styleId)) {
      const style = document.createElement("style");
      style.id = styleId;
      style.innerHTML = `
        .guide-category-auto-field {
          margin-bottom: 1rem;
        }

        .guide-category-auto-field label {
          display: block;
          margin-bottom: 0.45rem;
          font-weight: 700;
        }

        .guide-category-auto-field select {
          width: 100%;
          box-sizing: border-box;
          padding: 10px 12px;
          border-radius: 10px;
          border: 1px solid rgba(255,255,255,0.18);
          background: rgba(255,255,255,0.06);
          color: inherit;
          font: inherit;
        }

        .guide-category-auto-field select option {
          color: #222;
        }
      `;
      document.head.appendChild(style);
    }

    categoryInput = document.getElementById("guideCategory");
    return categoryInput;
  }

  function getCategoryValue() {
    const input = createCategoryInputIfMissing();
    if (!input) return "桌遊攻略";

    const value = input.value.trim();
    return allowedCategories.includes(value) ? value : "桌遊攻略";
  }

  function validateRequiredElements() {
    const missing = [];

    if (!titleInput) missing.push("guideTitle");
    if (!gameInput) missing.push("guideGameName");
    if (!coverInput) missing.push("guideCoverImage");
    if (!summaryInput) missing.push("guideSummary");
    if (!contentInput) missing.push("guideContent");
    if (!previewBtn) missing.push("guidePreviewBtn");
    if (!saveBtn) missing.push("guideSaveBtn 或 guidePublishBtn");

    if (missing.length > 0) {
      setMsg("編輯頁缺少必要欄位：" + missing.join("、"));
      console.error("編輯頁缺少必要欄位：", missing);
      return false;
    }

    return true;
  }

  function validateGuide() {
    function missing(field, message) {
      if (composer) composer.missing(field);
      else if (window.BGCEnrollment?.staff?.(currentUser.uid)) {
        import("/news/missing.mjs?v=ab1").then(m => m.markMissing(field)).catch(() => {});
      }
      return message;
    }
    const category = getCategoryValue();
    const title = titleInput.value.trim();
    const gameName = gameInput.value.trim();
    const coverImage = coverInput.value.trim();
    const summary = summaryInput.value.trim();
    const content = contentInput.value.trim();

    if (!currentUser) return "請先登入。";
    if (!canEditArticle()) return "你沒有編輯這篇文章的權限。";
    if (!allowedCategories.includes(category)) return missing(categoryInput, "請選擇正確的文章分類。");
    if (!title) return missing(titleInput, "請輸入文章標題。");
    if (title.length > 60) return "文章標題請控制在 60 字以內。";
    if (!gameName) return missing(gameInput, "請輸入主題名稱。");
    if (gameName.length > 40) return "主題名稱請控制在 40 字以內。";
    if (!summary) return missing(summaryInput, "請輸入文章摘要。");
    if (summary.length > 180) return "文章摘要請控制在 180 字以內。";
    if (!content) return missing(contentInput, "請輸入文章內容。");
    if (content.length > 10000) return "文章內容請控制在 10000 字以內。";
    if (coverImage && !isValidImageUrl(coverImage)) return "封面圖片網址格式不正確。";

    return "";
  }

  let composer = null, editingSession = 0;
  async function loadGuide(session) {
    if (!validateRequiredElements()) {
      disableForm();
      return;
    }

    currentGuideId = getGuideId();

    if (!currentGuideId) {
      setMsg("找不到文章 ID。");
      disableForm();
      return;
    }

    try {
      setMsg("文章載入中...");

      const doc = await db.collection("guides").doc(currentGuideId).get();

      if (session !== editingSession) return;
      if (!doc.exists) {
        setMsg("找不到這篇文章。");
        disableForm();
        return;
      }

      currentGuideData = doc.data();

      if (!currentUser) {
        setMsg("請先登入。");
        disableForm();
        return;
      }

      if (!canEditArticle()) {
        setMsg("你沒有編輯這篇文章的權限。");
        disableForm();
        return;
      }

      const categoryEl = createCategoryInputIfMissing();

      if (categoryEl) {
        categoryEl.value = currentGuideData.category || "桌遊攻略";
      }

      titleInput.value = currentGuideData.title || "";
      gameInput.value = currentGuideData.gameName || "";
      coverInput.value = currentGuideData.coverImage || "";
      summaryInput.value = currentGuideData.summary || "";
      contentInput.value = currentGuideData.contentMarkdown || "";
      if (currentGuideData.richVersion) {
        if (!window.BGCDiscussion.enabled(currentUser.uid)) {
          contentInput.value = "";
          setMsg("這篇文章使用幹部測試中的圖文編輯器，請聯絡管理員協助修改。");
          return;
        }
        const {compose} = await import("/guides/compose.mjs?v=d1");
        if (session !== editingSession) return;
        const binding = await compose({db,user:currentUser,input:contentInput,id:currentGuideId,old:currentGuideData});
        if (session !== editingSession) { binding.cleanup(); return; }
        composer = binding;
      } else {
        window.BGCDiscussion.picker(contentInput,db,currentUser,currentGuideData.mentions);
      }

      if (
        coverInput.value.trim() &&
        isValidImageUrl(coverInput.value.trim()) &&
        coverPreview &&
        coverPreviewWrap
      ) {
        coverPreview.src = coverInput.value.trim();
        coverPreviewWrap.style.display = "block";
      }

      enableForm();

      if (isAdmin() && currentGuideData.authorUid !== currentUser.uid) {
        setMsg("管理員模式：你正在編輯其他社員的文章。", "success");
      } else if (!isAdmin()) {
        setMsg("文章已載入。儲存後會重新送交管理員審核。", "success");
      } else {
        setMsg("文章已載入，可以開始編輯。", "success");
      }
    } catch (error) {
      console.error("讀取文章失敗：", error);
      setMsg("讀取文章失敗，請稍後再試。");
      disableForm();
    }
  }

  function disableForm() {
    [
      categoryInput,
      titleInput,
      gameInput,
      coverInput,
      summaryInput,
      contentInput,
      previewBtn,
      saveBtn
    ].forEach(function (el) {
      if (el) el.disabled = true;
    });
  }

  function enableForm() {
    [
      createCategoryInputIfMissing(),
      titleInput,
      gameInput,
      coverInput,
      summaryInput,
      contentInput,
      previewBtn,
      saveBtn
    ].forEach(function (el) {
      if (el) el.disabled = false;
    });

    if (saveBtn) {
      saveBtn.innerText = isAdmin() ? "儲存修改" : "儲存並送審";
    }
  }

  async function saveGuide() {
    if (saveBtn.disabled || composer?.busy()) return;
    composer?.sync();
    const error = validateGuide();

    if (error) {
      setMsg(error);
      return;
    }

    try {
      saveBtn.disabled = true;
      previewBtn.disabled = true;
      saveBtn.innerText = "儲存中...";
      setMsg(isAdmin() ? "正在儲存文章..." : "正在儲存並送出審核...");

      const updateData = {
        title: titleInput.value.trim(),
        gameName: gameInput.value.trim(),
        category: getCategoryValue(),
        coverImage: normalizeImageUrl(coverInput.value),
        summary: summaryInput.value.trim(),
        contentMarkdown: contentInput.value.trim(),
        ...window.BGCDiscussion.guideTags(composer?.paper || contentInput,currentGuideData,isAdmin() && currentGuideData.status==="published"),
        updatedAt: firebase.firestore.FieldValue.serverTimestamp()
      };

      if (!isAdmin()) {
        updateData.status = "pending";
        updateData.reviewStatus = "pending";
        updateData.submittedAt = firebase.firestore.FieldValue.serverTimestamp();
        updateData.reviewedAt = null;
        updateData.reviewedBy = "";
        updateData.reviewedByEmail = "";
      }

      const ref = db.collection("guides").doc(currentGuideId);
      if (composer) await composer.save(ref,updateData);
      else await (await import('/guides/publication.mjs?v=ops1')).savePlain(db, ref, updateData, currentGuideData);

      setMsg(
        isAdmin()
          ? "文章已成功更新。"
          : "文章已儲存並重新送出審核，審核通過後才會再次公開。",
        "success"
      );
      if (updateData.status === "pending") saveBtn.dispatchEvent(new CustomEvent("bgc-review-submitted", {bubbles:true}));

      setTimeout(function () {
        window.location.href = "/guides/post/?id=" + encodeURIComponent(currentGuideId);
      }, 900);
    } catch (error) {
      console.error("儲存文章失敗：", error);
      setMsg("儲存失敗，請稍後再試。");
      saveBtn.disabled = false;
      previewBtn.disabled = false;
      saveBtn.innerText = isAdmin() ? "儲存修改" : "儲存並送審";
    }
  }

  function renderPreview() {
    if (composer) return composer.preview(previewBox, previewContent);
    const content = contentInput.value.trim();

    if (!content) {
      setMsg("請先輸入文章內容再預覽。");
      return;
    }

    let rawHtml = "";

    if (window.marked) {
      rawHtml = window.marked.parse(content);
    } else {
      rawHtml = "<p>" + escapeHtml(content).replaceAll("\n", "<br>") + "</p>";
    }

    const safeHtml = window.DOMPurify
      ? window.DOMPurify.sanitize(rawHtml, { ADD_ATTR: ["style"] })
      : rawHtml;

    if (previewContent) previewContent.innerHTML = safeHtml;
    if (previewBox) previewBox.style.display = "block";
    setMsg("");
  }

  function bindCoverPreview() {
    if (!coverInput) return;

    coverInput.addEventListener("input", function () {
      const url = coverInput.value.trim();

      if (!coverPreview || !coverPreviewWrap) return;

      if (!url || !isValidImageUrl(url)) {
        coverPreviewWrap.style.display = "none";
        coverPreview.src = "";
        return;
      }

      coverPreview.src = url;
      coverPreviewWrap.style.display = "block";
    });
  }

  function getSelection() {
    return {
      start: contentInput.selectionStart,
      end: contentInput.selectionEnd,
      text: contentInput.value.substring(contentInput.selectionStart, contentInput.selectionEnd)
    };
  }

  function replaceSelection(insertText, selectStartOffset, selectEndOffset) {
    const start = contentInput.selectionStart;
    const end = contentInput.selectionEnd;
    const before = contentInput.value.substring(0, start);
    const after = contentInput.value.substring(end);

    contentInput.value = before + insertText + after;
    contentInput.focus();

    const newStart = start + (selectStartOffset ?? insertText.length);
    const newEnd = start + (selectEndOffset ?? insertText.length);

    contentInput.setSelectionRange(newStart, newEnd);
  }

  function ensureLinePrefix(prefix, placeholder) {
    const selection = getSelection();
    const selectedText = selection.text || placeholder;
    const start = selection.start;
    const value = contentInput.value;

    const lineStart = value.lastIndexOf("\n", start - 1) + 1;
    const beforeLine = value.substring(0, lineStart);
    const afterLineStart = value.substring(lineStart);
    const newLineText = prefix + selectedText;

    contentInput.value = beforeLine + newLineText + afterLineStart.substring(selection.text.length);

    const cursorStart = lineStart + prefix.length;
    const cursorEnd = cursorStart + selectedText.length;

    contentInput.focus();
    contentInput.setSelectionRange(cursorStart, cursorEnd);
  }

  function wrapSelection(beforeText, afterText, placeholder) {
    const selection = getSelection();
    const selectedText = selection.text || placeholder;
    const insertText = beforeText + selectedText + afterText;

    replaceSelection(insertText, beforeText.length, beforeText.length + selectedText.length);
  }

  function insertAtCursor(text) {
    replaceSelection(text, text.length, text.length);
  }

  function addUnorderedList() {
    const selection = getSelection();
    const text = selection.text || "項目一\n項目二\n項目三";
    const lines = text.split("\n").map(function (line) {
      const trimmed = line.trim();
      return trimmed ? "- " + trimmed : "- ";
    });

    replaceSelection(lines.join("\n"));
  }

  function sanitizeFontSize(value) {
    const size = Number(String(value || "").trim());
    if (Number.isNaN(size)) return 16;
    if (size < 8) return 8;
    if (size > 40) return 40;
    return Math.round(size);
  }

  function applyFontSize() {
    if (!fontSizeInput) return;

    const size = sanitizeFontSize(fontSizeInput.value);
    fontSizeInput.value = size;

    const selection = getSelection();
    const openTag = `<span style="font-size: ${size}px;">`;
    const closeTag = `</span>`;

    if (selection.text) {
      wrapSelection(openTag, closeTag, selection.text);
    } else {
      const insertText = openTag + closeTag;
      replaceSelection(insertText, openTag.length, openTag.length);
    }
  }

  function openImageModal() {
    if (!imageModal) return;

    const selection = getSelection();

    if (imageAltInput) imageAltInput.value = selection.text || "";
    if (imageUrlInput) imageUrlInput.value = "";
    if (imageMsg) imageMsg.innerText = "";

    imageModal.classList.add("show");

    setTimeout(function () {
      if (imageAltInput && imageAltInput.value && imageUrlInput) imageUrlInput.focus();
      else if (imageAltInput) imageAltInput.focus();
    }, 100);
  }

  function closeImageModal() {
    if (imageModal) imageModal.classList.remove("show");
  }

  function insertImageFromModal() {
    const alt = imageAltInput.value.trim() || "圖片說明";
    const url = imageUrlInput.value.trim();

    imageMsg.innerText = "";

    if (!url) {
      imageMsg.innerText = "請輸入圖片網址。";
      imageUrlInput.focus();
      return;
    }

    if (!isValidUrl(url)) {
      imageMsg.innerText = "圖片網址格式不正確。";
      imageUrlInput.focus();
      return;
    }

    insertAtCursor(`\n![${alt}](${url})\n`);
    closeImageModal();
  }

  function openLinkModal() {
    if (!linkModal) return;

    const selection = getSelection();

    if (linkTextInput) linkTextInput.value = selection.text || "";
    if (linkUrlInput) linkUrlInput.value = "";
    if (linkMsg) linkMsg.innerText = "";

    linkModal.classList.add("show");

    setTimeout(function () {
      if (linkTextInput && linkTextInput.value && linkUrlInput) linkUrlInput.focus();
      else if (linkTextInput) linkTextInput.focus();
    }, 100);
  }

  function closeLinkModal() {
    if (linkModal) linkModal.classList.remove("show");
  }

  function insertLinkFromModal() {
    const text = linkTextInput.value.trim() || "連結文字";
    const url = linkUrlInput.value.trim();

    linkMsg.innerText = "";

    if (!url) {
      linkMsg.innerText = "請輸入連結網址。";
      linkUrlInput.focus();
      return;
    }

    if (!isValidUrl(url)) {
      linkMsg.innerText = "連結網址格式不正確。";
      linkUrlInput.focus();
      return;
    }

    insertAtCursor(`[${text}](${url})`);
    closeLinkModal();
  }

  function bindToolbar() {
    document.querySelectorAll(".md-toolbar button").forEach(function (btn) {
      btn.addEventListener("click", function () {
        const action = btn.dataset.mdAction;

        if (action === "h2") ensureLinePrefix("## ", "副標題1");
        else if (action === "h3") ensureLinePrefix("### ", "副標題2");
        else if (action === "bold") wrapSelection("**", "**", "加粗文字");
        else if (action === "mark") wrapSelection("<mark>", "</mark>", "螢光重點");
        else if (action === "ul") addUnorderedList();
        else if (action === "image") openImageModal();
        else if (action === "link") openLinkModal();
      });
    });
  }

  function bindFontSizeControl() {
    if (!fontSizeInput) return;

    fontSizeInput.addEventListener("change", applyFontSize);

    fontSizeInput.addEventListener("keydown", function (event) {
      if (event.key === "Enter") {
        event.preventDefault();
        applyFontSize();
      }
    });

    fontSizeInput.addEventListener("dblclick", function () {
      fontSizeInput.select();
    });

    fontSizeInput.addEventListener("focus", function () {
      fontSizeInput.select();
    });
  }

  function bindModals() {
    if (imageCancelBtn) imageCancelBtn.addEventListener("click", closeImageModal);
    if (imageInsertBtn) imageInsertBtn.addEventListener("click", insertImageFromModal);
    if (linkCancelBtn) linkCancelBtn.addEventListener("click", closeLinkModal);
    if (linkInsertBtn) linkInsertBtn.addEventListener("click", insertLinkFromModal);

    if (imageModal) {
      imageModal.addEventListener("click", function (event) {
        if (event.target === imageModal) closeImageModal();
      });
    }

    if (linkModal) {
      linkModal.addEventListener("click", function (event) {
        if (event.target === linkModal) closeLinkModal();
      });
    }
  }

  disableForm();

  window.BGCDiscussion.watch(function (user) {
    const session = ++editingSession;
    disableForm();
    composer?.cleanup();
    composer = null;
    if (currentUser && currentUser.uid !== user?.uid) {
      for (const field of [titleInput,gameInput,coverInput,summaryInput,contentInput]) field.value = '';
      previewContent.replaceChildren();
      previewBox.style.display = 'none';
      coverPreviewWrap.style.display = 'none';
      currentGuideData = null;
    }
    currentUser = user;

    if (!user) {
      setMsg("請先登入。");
      disableForm();
      return;
    }

    loadGuide(session);
  });

  bindCoverPreview();
  bindToolbar();
  bindFontSizeControl();
  bindModals();

  if (previewBtn) previewBtn.addEventListener("click", renderPreview);
  if (saveBtn) saveBtn.addEventListener("click", saveGuide);
})();
