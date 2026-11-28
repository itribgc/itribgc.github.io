// Local preview server. Binds loopback only; exposes the administrator lab, not the repository.
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const lab = path.join(root, 'admin/member-lab');
// Engineering-only synthetic UI fixture. This script is excluded from Jekyll output.
// The real page contains no bypass switch; the default server always serves the real gate.
const visualCheck = process.argv.includes('--visual-check');
const allowed = new Set(fs.readdirSync(lab).filter(name => /\.(?:html|css|js)$/.test(name)));
const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.png': 'image/png' };
const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://127.0.0.1');
  if (url.pathname === '/') { res.writeHead(302, { Location: '/admin/member-lab/' }); res.end(); return; }
  let filename;
  if (url.pathname === '/assets/img/favicon.png') filename = path.join(root, 'assets/img/favicon.png');
  else if (url.pathname.startsWith('/admin/member-lab/')) { const name = url.pathname.slice('/admin/member-lab/'.length) || 'index.html'; if (allowed.has(name)) filename = path.join(lab, name); }
  if (!filename) { res.writeHead(404); res.end('Not found'); return; }
  fs.readFile(filename, (error, data) => {
    if (error) { res.writeHead(404); res.end('Not found'); return; }
    if (visualCheck && path.basename(filename) === 'index.html') {
      data = data.toString().replace(/<script[^>]+src="[^\"]+"[^>]*><\/script>/g, '')
        .replace('<section id="access-gate"', '<section hidden id="access-gate"')
        .replace('<div id="member-lab" hidden>', '<div id="member-lab">')
        .replace('管理員測試</span>', '離線視覺測試</span>')
        .replace('</head>', '<script>window.BGCMemberLabAccess=Object.freeze({isAuthorized:()=>true});</script><script src="./catalog.js" defer></script><script src="./store.js" defer></script><script src="./member-space.js" defer></script></head>');
    }
    res.writeHead(200, { 'Content-Type': types[path.extname(filename)], 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'same-origin' }); res.end(data);
  });
});
const port = visualCheck ? 8766 : 8765;
server.listen(port, '127.0.0.1', () => console.log((visualCheck ? 'Synthetic visual fixture: ' : 'Administrator lab: ') + `http://127.0.0.1:${port}/admin/member-lab/`));
server.on('error', error => { console.error(error.message); process.exitCode = 1; });
