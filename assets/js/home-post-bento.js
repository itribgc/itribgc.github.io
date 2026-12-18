console.log("home-post-bento.js 已載入");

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
  let generation = 0, parent = null, frame = 0;
  const views = new Map();
  const children = new MutationObserver(renderBentoLayout);
  const size = new ResizeObserver(scheduleLayout);
  let cards = [];

  function isHomePage() {
    const path = window.location.pathname;
    return ["/", "/index.html", "/pwa-test/", "/pwa-test/index.html"].includes(path);
  }

  function makePostId(path) {
    return encodeURIComponent(path)
      .replaceAll(".", "%2E")
      .replaceAll("/", "%2F")
      .replaceAll("%", "_");
  }

  // Only the actual anchors are cards. Never promote a short, hidden or
  // coverless story to its ancestor (which could be the entire <main>).
  function cardsIn(list) {
    return [...list.querySelectorAll(':scope > a.home-post-card[href]')]
      .filter(card => !card.hidden)
      .map(card => {
        const url = new URL(card.href);
        const postId = url.origin === location.origin && url.pathname.startsWith('/example/')
          ? makePostId(url.pathname) : null;
        return {card,postId,viewCount:0};
      });
  }

  async function getViewCount(postId) {
    try {
      const doc = await db.collection("postStats").doc(postId).get();

      if (!doc.exists) {
        return 0;
      }

      const data = doc.data();
      return Number(data.viewCount || 0);
    } catch (error) {
      console.error("讀取文章瀏覽數失敗：", error);
      return 0;
    }
  }

  function clearLayout() {
    if (!parent) return;
    parent.classList.remove('home-post-js-masonry', 'home-post-js-single');
    parent.style.height = '';
    for (const {card} of cards) {
      card.classList.remove('home-post-js-card','home-post-js-xl','home-post-js-lg','home-post-js-md','home-post-js-sm');
      for (const property of ['left','top','width']) card.style.removeProperty(property);
      delete card.dataset.viewCount;
    }
  }
  function injectStyles() {
    if (document.getElementById("homePostBentoStyle")) return;

    const style = document.createElement("style");
    style.id = "homePostBentoStyle";
    style.innerHTML = `
      /*
        最新文章 JS Masonry 版
        - 整個區塊吃滿寬度，盡量跟上方輪播橫幅對齊
        - 桌機以 2 欄大卡為主
        - 熱門文章只增加視覺份量，不把其他文章壓小
        - 用 JS 計算欄位高度，避免中間大空洞
      */

      .home-post-js-masonry {
        position: relative !important;
        display: block !important;
        width: 100% !important;
        max-width: none !important;
        box-sizing: border-box !important;
      }

      .home-post-js-card {
        position: absolute !important;
        box-sizing: border-box !important;
        margin: 0 !important;
        transition:
          top 0.24s ease,
          left 0.24s ease,
          transform 0.2s ease,
          box-shadow 0.2s ease,
          border-color 0.2s ease;
      }

      .home-post-js-card:hover {
        transform: translateY(-4px);
      }

      .home-post-js-card img {
        width: 100% !important;
        display: block !important;
        object-fit: cover !important;
        height: auto !important;
      }

      .home-post-js-xl img {
        aspect-ratio: 16 / 10 !important;
      }

      .home-post-js-lg img {
        aspect-ratio: 16 / 9.5 !important;
      }

      .home-post-js-md img,
      .home-post-js-sm img {
        aspect-ratio: 16 / 9 !important;
      }

      .home-post-js-xl h1,
      .home-post-js-xl h2,
      .home-post-js-xl h3,
      .home-post-js-xl .card-title,
      .home-post-js-xl .post-title,
      .home-post-js-xl .project-title {
        font-size: 1.48rem !important;
        line-height: 1.3 !important;
      }

      .home-post-js-lg h1,
      .home-post-js-lg h2,
      .home-post-js-lg h3,
      .home-post-js-lg .card-title,
      .home-post-js-lg .post-title,
      .home-post-js-lg .project-title {
        font-size: 1.38rem !important;
        line-height: 1.3 !important;
      }

      .home-post-js-md h1,
      .home-post-js-md h2,
      .home-post-js-md h3,
      .home-post-js-md .card-title,
      .home-post-js-md .post-title,
      .home-post-js-md .project-title,
      .home-post-js-sm h1,
      .home-post-js-sm h2,
      .home-post-js-sm h3,
      .home-post-js-sm .card-title,
      .home-post-js-sm .post-title,
      .home-post-js-sm .project-title {
        font-size: 1.26rem !important;
        line-height: 1.32 !important;
      }

      .home-post-js-xl p,
      .home-post-js-xl .description,
      .home-post-js-xl .excerpt,
      .home-post-js-xl .card-text {
        font-size: 1.02rem !important;
        line-height: 1.75 !important;
      }

      .home-post-js-lg p,
      .home-post-js-lg .description,
      .home-post-js-lg .excerpt,
      .home-post-js-lg .card-text {
        font-size: 0.98rem !important;
        line-height: 1.72 !important;
      }
      .home-post-js-single .home-post-js-card {
        position: static !important;
        width: 100% !important;
        margin-bottom: 1.25rem !important;
      }
      @media (max-width: 640px) {
        .home-post-js-masonry {
          height: auto !important;
        }

        .home-post-js-card {
          position: static !important;
          width: 100% !important;
          margin-bottom: 1.25rem !important;
        }

        .home-post-js-card img {
          aspect-ratio: 16 / 9 !important;
        }
      }
    `;

    document.head.appendChild(style);
  }

  function getColumnCount(containerWidth) {
    /*
      這裡刻意不要切太多欄：
      你的首頁輪播約是寬版橫幅，所以最新文章也盡量維持大卡片感。
    */
    if (containerWidth < 641) return 1;
    if (containerWidth < 1320) return 2;
    return 3;
  }

  function getCardClass(index, viewCount) {
    if (index === 0 && viewCount > 0) return "home-post-js-xl";
    if (index === 1 && viewCount > 0) return "home-post-js-lg";
    if (index <= 3 && viewCount > 0) return "home-post-js-md";
    return "home-post-js-sm";
  }

  function scheduleLayout() {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(layout);
  }

  function layout() {
    if (!parent?.isConnected || !cards.length || !currentUser || !isHomePage()) return;
    const width = parent.clientWidth;
    if (!width || cards.some(({card}) => card.parentElement !== parent)) return;
    const columns = getColumnCount(width), gap = 28;
    const columnWidth = (width - gap * (columns - 1)) / columns;
    const heights = Array(columns).fill(0);
    const sorted = columns === 1 ? cards : [...cards].sort((a,b) => b.viewCount - a.viewCount);

    parent.classList.add('home-post-js-masonry');
    parent.classList.toggle('home-post-js-single', columns === 1);
    sorted.forEach(({card,viewCount},index) => {
      card.classList.remove('home-post-js-xl','home-post-js-lg','home-post-js-md','home-post-js-sm');
      card.classList.add('home-post-js-card',getCardClass(index,columns === 1 ? 0 : viewCount));
      card.dataset.viewCount = String(viewCount);
      card.style.width = columns === 1 ? '100%' : columnWidth + 'px';
    });
    if (columns === 1) {
      parent.style.height = '';
      return;
    }
    const sizes = sorted.map(({card})=>card.offsetHeight);
    sorted.forEach(({card},index)=>{
      const column = heights.indexOf(Math.min(...heights));
      card.style.left = column * (columnWidth + gap) + 'px';
      card.style.top = heights[column] + 'px';
      heights[column] += sizes[index] + gap;
    });
    parent.style.height = Math.max(0, Math.max(...heights) - gap) + 'px';
  }

  async function renderBentoLayout() {
    const version = ++generation;
    children.disconnect();
    size.disconnect();
    cancelAnimationFrame(frame);
    clearLayout();
    cards = [];
    parent = currentUser && isHomePage()
      ? document.querySelector('main .home-post-section > .home-post-list') : null;
    if (!parent) return;
    injectStyles();
    children.observe(parent,{childList:true});
    size.observe(parent);
    cards = cardsIn(parent);
    for (const item of cards) size.observe(item.card);
    scheduleLayout();
    // Auth, navigation, the imported feed and images may arrive in any order.
    // Share in-flight counts and never wait for a lazy image below the viewport.
    await Promise.all(cards.map(async item => {
      if (!item.postId) return;
      if (!views.has(item.postId)) views.set(item.postId,getViewCount(item.postId));
      item.viewCount = await views.get(item.postId);
    }));
    if (version === generation) scheduleLayout();
  }

  auth.onAuthStateChanged(user=>{
    if (user?.uid !== currentUser?.uid) views.clear();
    currentUser = user;
    renderBentoLayout();
  });
  document.addEventListener('DOMContentLoaded',renderBentoLayout);
  document.addEventListener('hy-push-state-load',renderBentoLayout);
})();
