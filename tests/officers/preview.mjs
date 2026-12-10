import http from 'node:http';
import {readFile} from 'node:fs/promises';
import {admin,project,seed} from './emulator.mjs';
for(const [uid,name] of [[admin,'網站管理員'],['demo-lin','林小安'],['demo-chen','陳小米'],['demo-other','林小安']])await seed(uid,name);
const folder=new URL('../../admin/officers/',import.meta.url);
const page=(await readFile(new URL('index.html',folder),'utf8')).split('---')[2];
const paths=new Map(['app.mjs','store.mjs','roles.css'].map(n=>['/admin/officers/'+n,new URL(n,folder)]));
paths.set('/access-policy.js',new URL('../member-lab/access-policy.js',folder));
http.createServer(async(req,res)=>{
 try{
  const u=new URL(req.url,'http://127.0.0.1');
  if(paths.has(u.pathname)){
   res.setHeader('Content-Type',u.pathname.endsWith('.css')?'text/css':'text/javascript');
   return res.end(await readFile(paths.get(u.pathname)));
  }
  if(u.pathname!=='/'){res.writeHead(404);return res.end();}
  const uid=u.searchParams.get('as')==='member'?'demo-lin':admin;
  res.setHeader('Content-Type','text/html;charset=utf-8');
  res.end(`<!doctype html><html lang="zh-Hant"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>幹部權限管理 · 本機測試</title><body><main><p>本機測試 · <a href="/">管理員</a> · <a href="/?as=member">社員</a></p><h1>幹部權限管理</h1>
   <script src="https://www.gstatic.com/firebasejs/10.12.2/firebase-app-compat.js"></script>
   <script src="https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore-compat.js"></script>
   <script src="/access-policy.js"></script><script>
   firebase.initializeApp({projectId:'${project}',apiKey:'demo-key',appId:'demo-app'});
   const db=firebase.firestore();db.useEmulator('127.0.0.1',8193,{mockUserToken:{sub:'${uid}'}});
   window.officerEmulatorPreview={db,uid:'${uid}'};
   </script>${page}</main></body></html>`);
 }catch{res.writeHead(500);res.end();}
}).listen(8194,'127.0.0.1',()=>console.log('本機驗收 http://127.0.0.1:8194/'));
