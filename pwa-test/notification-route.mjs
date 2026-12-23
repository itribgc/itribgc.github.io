// Targets are existing site pages. Each destination still checks its own permissions.
const destinations = new Set(['/pwa-test/official-chat/', '/pwa-test/games/', '/official-chat/', '/guides/', '/meetings/', '/officer-center/', '/']);

export function notificationTarget(path) {
  if(typeof path==='string' && /^\/pwa-test\/guides\/post\/\?id=[a-zA-Z0-9]{20}$/.test(path))return path;
  if(path==='/pwa-test/' || path==='/pwa-test/#install')return path;
  if(typeof path==='string' && /^\/pwa-test\/(?:\?alerts=[a-zA-Z0-9]{20}|meetings\/\?id=[a-zA-Z0-9_-]{1,128})$/.test(path))return path;
  return (typeof path==='string' && /^\/pwa-test\/registrations\/\?id=[a-zA-Z0-9]{20}$/.test(path)) || destinations.has(path) || (typeof path==='string' && /^\/pwa-test\/officer-center\/\?member=[a-zA-Z0-9_-]{1,128}$/.test(path)) ? path : null;
}

export function redirectForNotification(fallback, current) {
  const query = new URLSearchParams(current.search);
  // Keep the installation guide across login and a mandatory password change.
  // Never carry arbitrary URL fragments or query parameters across login.
  const home=['/pwa-test/','/pwa-test/index.html'].includes(current.pathname)
    ? (current.hash==='#install'?'/pwa-test/#install':'/pwa-test/') : null;
  const target = notificationTarget(query.get('noticeTarget') ||
    (query.get('from') === 'notification' ? current.pathname+
      (current.pathname==='/pwa-test/'?'?alerts='+encodeURIComponent(query.get('alerts')||''):
       current.pathname==='/pwa-test/registrations/'||current.pathname==='/pwa-test/meetings/'||current.pathname==='/pwa-test/guides/post/'?'?id='+encodeURIComponent(query.get('id')||''):current.pathname==='/pwa-test/officer-center/'?'?member='+encodeURIComponent(query.get('member')||''):'') : home));
  if (!target) return fallback;
  if (fallback === '/') return target;
  const separator = fallback.includes('?') ? '&' : '?';
  return fallback + separator + 'noticeTarget=' + encodeURIComponent(target);
}
