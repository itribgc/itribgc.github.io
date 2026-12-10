// Targets are existing site pages. Each destination still checks its own permissions.
const destinations = new Set(['/pwa-test/official-chat/', '/official-chat/', '/guides/', '/meetings/', '/officer-center/', '/']);

export function notificationTarget(path) {
  return destinations.has(path) ? path : null;
}

export function redirectForNotification(fallback, current) {
  const query = new URLSearchParams(current.search);
  const target = notificationTarget(query.get('noticeTarget') ||
    (query.get('from') === 'notification' ? current.pathname : null));
  if (!target) return fallback;
  if (fallback === '/') return target;
  const separator = fallback.includes('?') ? '&' : '?';
  return fallback + separator + 'noticeTarget=' + encodeURIComponent(target);
}
