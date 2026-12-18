// Targets are existing site pages. Each destination still checks its own permissions.
const destinations = new Set(['/pwa-test/official-chat/', '/pwa-test/games/', '/official-chat/', '/guides/', '/meetings/', '/officer-center/', '/']);

export function notificationTarget(path) {
  if(typeof path==='string' && /^\/pwa-test\/(?:\?alerts=[a-zA-Z0-9]{20}|meetings\/\?id=[a-zA-Z0-9_-]{1,128}|attendance\/check-in\/)$/.test(path))return path;
  return (typeof path==='string' && /^\/pwa-test\/registrations\/\?id=[a-zA-Z0-9]{20}$/.test(path)) || destinations.has(path) || (typeof path==='string' && /^\/pwa-test\/officer-center\/\?member=[a-zA-Z0-9_-]{1,128}$/.test(path)) ? path : null;
}

export function redirectForNotification(fallback, current) {
  const query = new URLSearchParams(current.search);
  const target = notificationTarget(query.get('noticeTarget') ||
    (query.get('from') === 'notification' ? current.pathname+
      (current.pathname==='/pwa-test/'?'?alerts='+encodeURIComponent(query.get('alerts')||''):
       current.pathname==='/pwa-test/registrations/'||current.pathname==='/pwa-test/meetings/'?'?id='+encodeURIComponent(query.get('id')||''):current.pathname==='/pwa-test/officer-center/'?'?member='+encodeURIComponent(query.get('member')||''):'') : null));
  if (!target) return fallback;
  if (fallback === '/') return target;
  const separator = fallback.includes('?') ? '&' : '?';
  return fallback + separator + 'noticeTarget=' + encodeURIComponent(target);
}
