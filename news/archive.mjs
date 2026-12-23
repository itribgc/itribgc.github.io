import {newsMeta} from '../site-notices/articles.mjs?v=20261218r';
import {originals, importedPath} from './originals.mjs?v=layout1';
import {newsStore} from './store.mjs';
import {readStats} from './archive-stats.mjs?v=rows1';

// A revised import keeps its original discussion. Standalone newsroom
// articles have no discussion of their own and must never share /news/ totals.
function story(template, meta, date, source) {
  const row = template.content.firstElementChild.cloneNode(true);
  const link = row.querySelector('a');
  link.href = meta.href;
  link.querySelector('strong').textContent = meta.title;
  link.querySelector('.article-summary').textContent = meta.summary;
  const time = link.querySelector('time');
  time.dateTime = date.toISOString();
  time.textContent = date.toLocaleDateString('en-GB', {timeZone: 'Asia/Taipei', day: '2-digit', month: '2-digit'})
    .split('/').reverse().join(' / ');
  if (meta.cover) {
    const image = new Image();
    image.alt = '';
    image.loading = 'lazy';
    image.decoding = 'async';
    image.referrerPolicy = 'no-referrer';
    link.querySelector('.article-thumb').append(image);
    image.src = meta.cover;
  }
  if (source) link.dataset.discussion = source;
  else {
    for (const field of link.querySelectorAll('.article-metric b')) {
      field.textContent = '0';
      field.parentElement.title = '這篇貼文尚未開放互動';
    }
  }
  return row;
}

function staffList(list, template, rows, next) {
  const active = new Set(rows.filter(row => row.rev === 1).map(row => originals.get(row.id)));
  const items = [];
  for (const row of list.querySelectorAll('li')) {
    const path = row.querySelector('a').dataset.discussion;
    if (importedPath(path) && !active.has(path)) continue;
    items.push({row, date: new Date(row.querySelector('time').dateTime)});
  }
  for (const entry of rows) {
    const meta = newsMeta(entry.id, entry);
    const date = entry.publishedAt?.toDate?.();
    const source = originals.get(entry.id);
    if (!meta || !date || source && entry.rev === 1) continue;
    items.push({row: story(template, meta, date, source), date});
  }

  const fragment = document.createDocumentFragment();
  let year, group;
  for (const {row, date} of items.sort((a, b) => b.date - a.date)) {
    const y = date.toLocaleDateString('en-US', {timeZone: 'Asia/Taipei', year: 'numeric'});
    if (year !== y) {
      year = y;
      const heading = document.createElement('h2');
      heading.id = 'y-' + year;
      heading.textContent = year;
      group = document.createElement('ul');
      fragment.append(heading, group);
    }
    group.append(row);
  }
  if (next) {
    const more = document.createElement('a');
    more.href = '/news/';
    more.textContent = '查看全部首頁貼文';
    fragment.append(more);
  }
  list.replaceChildren(fragment);
}

function mount(archive) {
  const list = archive.querySelector('[data-archive-list]');
  const template = archive.querySelector('[data-archive-row]');
  const original = list.cloneNode(true);
  const enrollment = window.BGCEnrollment;
  let controller;
  // Keep the book icon if an image is absent or fails to load.
  archive.addEventListener('error', e => {
    if (e.target.matches?.('.article-thumb img')) e.target.remove();
  }, true);
  for (const img of list.querySelectorAll('img')) if (img.complete && !img.naturalWidth) img.remove();

  async function session(user) {
    if (controller) {
      controller.abort();
      controller = null;
      list.replaceChildren(...original.cloneNode(true).children);
    }
    if (!user) return;
    controller = new AbortController();
    const {signal} = controller;
    const current = () => !signal.aborted && enrollment.ready(user.uid);
    const project = firebase.app().options.projectId;
    const stats = new Map();
    function show(link) {
      if (!current() || !link.isConnected) return;
      const path = link.dataset.discussion;
      if (!stats.has(path)) stats.set(path, readStats(project, user, path, signal));
      for (const [name, request] of Object.entries(stats.get(path))) {
        request.then(value => {
          if (!current() || !link.isConnected) return;
          const field = link.querySelector('[data-' + name + ']');
          field.textContent = value == null ? '—' : String(value);
          if (value == null) field.title = '暫時無法取得，請稍後重新整理';
        });
      }
    }
    let observer;
    if ('IntersectionObserver' in window) {
      observer = new IntersectionObserver(entries => {
        for (const entry of entries) if (entry.isIntersecting && current()) {
          observer.unobserve(entry.target);
          show(entry.target);
        }
      }, {rootMargin: '180px 0px'});
      signal.addEventListener('abort', () => observer.disconnect(), {once: true});
    }
    function watchRows() {
      for (const link of list.querySelectorAll('[data-discussion]')) {
        if (observer) observer.observe(link);
        else show(link);
      }
    }
    if (!enrollment.staff(user.uid)) return watchRows();
    try {
      const store = newsStore(firebase.firestore(), user);
      const {rows, next} = await store.page(true, null, 12);
      if (!current() || !enrollment.staff(user.uid)) return;
      if (rows.length) staffList(list, template, rows, next);
    } catch { /* Keep the original list available offline. */ }
    if (current()) watchRows();
  }

  enrollment?.watch(session);
  window.addEventListener('pageshow', e => {
    if (e.persisted && enrollment) {
      const user = firebase.auth().currentUser;
      session(user && enrollment.ready(user.uid) ? user : null);
    }
  });
}

const archive = document.querySelector('.article-archive');
if (archive) mount(archive);
