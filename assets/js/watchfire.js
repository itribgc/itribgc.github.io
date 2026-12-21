// Shared only by the login form and a fresh browser / PWA entry.
// This view never authenticates a user or grants access to the site.
(function () {
  'use strict';
  const login = document.getElementById('bgc-watchfire');
  const path = location.pathname;
  const handoff = 'bgc.watchfire.arrival';
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
  const text = {
    idle: '請點燃螢火，守夜人',
    error: '點火失敗了守夜人..再試一次吧！',
    lit: '營火點燃成功了！歡迎，守夜人',
    checking: '正在確認守夜人身份',
    ready: '拿好你的骰子與卡牌，一起守夜吧！'
  };

  function entering() {
    if (/^\/(?:login|change-password)(?:\/|$)/.test(path) || window.top !== window) return false;
    const navigation = performance.getEntriesByType?.('navigation')[0]?.type;
    if (navigation === 'back_forward') return false;
    // Only presentation is skipped. The auth guards still run on every page.
    try {
      const until = Number(sessionStorage.getItem(handoff));
      sessionStorage.removeItem(handoff);
      if (until > Date.now() && navigation !== 'reload') return false;
    } catch { /* Storage can be disabled. */ }
    if (navigation === 'reload') return true;
    return !document.referrer.startsWith(location.origin + '/');
  }
  if (!login && !entering()) return;
  if (window.BGCWatchfire) return;

  const screen = login || document.createElement('main');
  screen.id = 'bgc-watchfire';
  screen.dataset.state = login ? 'idle' : 'pending';
  let modal, host, animation, deadline, revision = 0;
  let styled = Promise.resolve(), opening, finishDelay;
  const openingMs = 3000;
  // Count time on screen, not time spent downloading the stylesheet or checking access.
  const firstPaint = () => new Promise(resolve => requestAnimationFrame(() =>
    requestAnimationFrame(() => resolve(performance.now()))));
  async function stayUntil(when) {
    while (performance.now() < when) await sleep(when - performance.now());
  }
  let active = true;
  let pendingHit = false;

  // Static artwork and the form are usable independently of Canvas.
  const story = document.createElement('div');
  story.className = 'wf-story';
  story.innerHTML = [
    '<div class="wf-scene" aria-hidden="true">',
      '<picture><source media="(max-aspect-ratio: 4/5)" srcset="/assets/img/watchfire/camp-small.webp?v=blade2">',
        '<img src="/assets/img/watchfire/camp.webp?v=blade2" alt="" width="1536" height="1024" fetchpriority="high" draggable="false"></picture>',
      '<div class="wf-shade"></div><div class="wf-light"></div>',
      '<canvas aria-hidden="true"></canvas>',
    '</div>',
    '<div class="wf-brand">',
      '<span>守夜人桌遊社</span>',
    '</div>',
    '<div class="wf-caption" role="status" aria-live="polite" aria-atomic="true">',
      '<div class="wf-ornament" aria-hidden="true">',
        '<svg viewBox="0 0 180 26" width="180" height="26" fill="none" stroke="currentColor">',
          '<path d="M1 15Q41 14 57 14C66 14 68 6 60 7C54 8 59 16 68 15Q77 15 82 10C78 20 71 21 68 19M179 15Q139 14 123 14C114 14 112 6 120 7C126 8 121 16 112 15Q103 15 98 10C102 20 109 21 112 19" />',
          '<path d="M90 2Q91 10 96 13Q91 15 90 23Q89 15 84 13Q89 10 90 2Z" fill="currentColor"/>',
          '<path d="M45 14l3-2 3 2-3 2ZM135 14l-3-2-3 2 3 2Z" fill="currentColor"/>',
        '</svg>',
      '</div>',
      '<div class="wf-call"></div>',
      '<div class="wf-check" hidden></div>',
    '</div>',
    '<div class="wf-meter" role="progressbar" aria-label="身分驗證進度" aria-valuemin="0" aria-valuemax="100" hidden><span></span></div>',
    '<button class="wf-retry" type="button" hidden>重新連線</button>'
  ].join('');
  screen.prepend(story);
  const call = story.querySelector('.wf-call');
  const check = story.querySelector('.wf-check');
  const meter = story.querySelector('.wf-meter');
  const retry = story.querySelector('.wf-retry');
  const scene = story.querySelector('.wf-scene');
  const picture = scene.querySelector('img');
  picture.addEventListener('error', () => scene.classList.add('wf-no-art'));
  picture.addEventListener('load', () => scene.classList.remove('wf-no-art'));
  retry.onclick = () => location.reload();
  call.textContent = text.idle;
  function progress(value) {
    meter.hidden = false;
    meter.setAttribute('aria-valuenow', String(value));
    meter.style.setProperty('--progress', value + '%');
  }
  function strike() {
    if (!active) return;
    if (animation) animation.strike();
    else pendingHit = true;
  }
  function state(mode, caption, status = '') {
    screen.dataset.state = mode;
    call.textContent = caption;
    check.textContent = status;
    check.hidden = !status;
    retry.hidden = mode !== 'offline';
    meter.hidden = true;
  }
  function reset(failed = false) {
    revision++;
    pendingHit = false;
    animation?.putOut();
    state(failed ? 'error' : 'idle', failed ? text.error : text.idle);
  }
  function light(restored = !login) {
    if (!active) return;
    revision++;
    pendingHit = false;
    state('checking', text.lit, text.checking);
    opening = restored ? styled.then(firstPaint) : null;
    finishDelay = opening
      ? opening.then(start => start + openingMs - 1050)
      : performance.now() + (reduced.matches ? 220 : 1000);
    progress(24);
    animation?.light();
  }
  async function complete(mustChange = false) {
    const token = revision;
    progress(88);
    await stayUntil(await finishDelay);
    if (!active || token !== revision) return false;
    clearTimeout(deadline);
    state('ready', text.lit, mustChange ? '第一次登入，請先修改初始密碼。' : text.ready);
    progress(100);
    await sleep(opening ? 1050 : reduced.matches ? 490 : 1020);
    return active && token === revision;
  }
  function leave() {
    if (!active) return;
    active = false;
    revision++;
    clearTimeout(deadline);
    animation?.destroy();
    if (modal?.open) modal.close();
    host?.remove();
    document.getElementById('watchfire-veil')?.remove();
    document.documentElement.removeAttribute('data-watchfire');
  }

  if (login) {
    window.BGCWatchfire = Object.freeze({strike, reset, light, progress, complete,
      departing() {
        try { sessionStorage.setItem(handoff, String(Date.now() + 25000)); } catch { /* No storage. */ }
      }
    });
  } else {
    // Wait for fresh access plus the existing enrollment/role check. No duplicate
    // reads, and no timeout or cached response can finish the welcome screen.
    const html = document.documentElement;
    const guardStyle = document.createElement('style');
    guardStyle.id = 'watchfire-veil';
    guardStyle.textContent = 'html[data-watchfire]{overflow:hidden!important;background:#040918!important}html[data-watchfire] body>*:not(#watchfire-shell){visibility:hidden!important}';
    document.head.append(guardStyle);
    html.setAttribute('data-watchfire', '');
    host = document.createElement('div');
    host.id = 'watchfire-shell';
    const shadow = host.attachShadow({mode:'open'});
    const css = document.createElement('link');
    css.rel = 'stylesheet';
    css.href = '/assets/css/watchfire.css?v=blade2';
    styled = new Promise(resolve => {
      css.onload = resolve;
      css.onerror = () => { leave(); if (showSetup) showSetup(); resolve(); };
    });
    modal = document.createElement('dialog');
    modal.setAttribute('aria-label', '守夜人登入驗證');
    modal.addEventListener('cancel', e => e.preventDefault());
    modal.append(screen);
    shadow.append(css, modal);
    const mount = () => {
      if (!active || host.isConnected || !document.body) return;
      document.body.append(host);
      if (modal.showModal) modal.showModal();
      else modal.open = true;
    };
    if (document.body) mount();
    else {
      const observer = new MutationObserver(() => {
        if (!document.body) return;
        observer.disconnect();
        mount();
      });
      observer.observe(html, {childList:true});
    }
    let account, access, setup, showSetup, finishing = false;
    const current = uid => uid && firebase.auth().currentUser?.uid === uid;
    const ready = () => current(account) && access === account &&
      (setup === account || window.BGCEnrollment?.ready(account));
    function advance() {
      if (!active || !account || finishing) return;
      progress(access === account ? 65 : 38);
      if (!ready()) return;
      if (setup === account) {
        finishing = true;
        const token = revision;
        opening.then(start => stayUntil(start + openingMs)).then(() => {
          if (!active || token !== revision || !ready()) return;
          leave();
          showSetup();
        });
        return;
      }
      finishing = true;
      const token = revision;
      complete().then(ok => {
        if (token !== revision) return;
        if (ok && ready()) leave();
        else if (active) {
          finishing = false;
          light();
          timeout();
          advance();
        }
      });
    }
    function timeout() {
      clearTimeout(deadline);
      deadline = setTimeout(() => {
        if (!active || finishing) return;
        animation?.putOut();
        state('offline', '暫時無法確認身分', '請檢查網路連線後再試。');
      }, 15000);
    }
    timeout();
    check.textContent = text.checking;
    check.hidden = false;
    progress(8);
    function onCommunityChange() {
      if (screen.dataset.state === 'offline' && account) { light(); timeout(); }
      advance();
    }
    window.addEventListener('bgc-community-change', onCommunityChange);
    const release = () => {
      window.removeEventListener('bgc-community-change', onCommunityChange);
    };
    modal.addEventListener('close', release, {once:true});
    window.BGCWatchfire = Object.freeze({
      begin(uid) {
        if (!active || !current(uid) || account === uid) return;
        account = uid;
        light(); timeout(); advance();
      },
      allowed(uid) {
        if (!active || !current(uid)) return;
        access = uid;
        if (screen.dataset.state === 'offline') light();
        advance();
      },
      needsSetup(uid, open) {
        if (!active || !current(uid)) return false;
        setup = uid;
        showSetup = open;
        advance();
        return true;
      },
      cancel() {
        if (!active) return;
        clearTimeout(deadline);
        revision++;
        account = access = setup = null;
        showSetup = null;
        finishing = false;
        reset();
        timeout();
      }
    });
    window.addEventListener('pageshow', e => { if (e.persisted && active) location.reload(); });
  }

  import('/assets/js/watchfire-scene.mjs?v=blade2').then(({startScene}) => {
    if (!active) return;
    animation = startScene(scene, reduced);
    if (!animation) return;
    if (['checking', 'ready'].includes(screen.dataset.state)) animation.light();
    else if (pendingHit) animation.strike();
  }).catch(() => { /* The painted scene and all login controls remain usable. */ });
})();
