import http from 'node:http';
import {readFile} from 'node:fs/promises';
import {project,seedMember,call,commit,pair} from './emulator.mjs';
const members={a:'demo-chat-a',b:'demo-chat-b'};
for(const uid of Object.values(members))await seedMember(uid,uid);
const seed=await call('owner','/officialChats/'+members.a);
if(seed.status===404){
 for(let i=1;i<=30;i++){
  const r=await commit('owner',pair(members.a,('sample'+i).padStart(20,'0'),'驗收用歷史訊息 '+i,i===30?'official':'member'));
  if(!r.ok)throw Error(await r.text());
 }
}else if(!seed.ok)throw Error(await seed.text());
const dir=new URL('../../official-chat/',import.meta.url),page=await readFile(new URL('../_includes/official-chat-thread.html',dir),'utf8');
http.createServer(async(req,res)=>{
 const url=new URL(req.url,'http://127.0.0.1');
 if(['/official-chat/app.mjs','/official-chat/chat.css','/official-chat/conversation.mjs'].includes(url.pathname)){
  res.setHeader('Content-Type',url.pathname.endsWith('.css')?'text/css':'text/javascript');
  return res.end(await readFile(new URL(url.pathname.split('/').at(-1),dir)));
 }
 if(url.pathname!=='/'){res.writeHead(404);return res.end();}
 const who=url.searchParams.get('as')||'a',uid=members[who]||'visitor';
 res.setHeader('Content-Type','text/html;charset=utf-8');res.setHeader('Cache-Control','no-store');
 res.end(`<!doctype html><html lang="zh-Hant"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>個人官方聊天室 · 本機驗收</title>
 <main><nav>本機測試 · <a href="/">社員甲</a> · <a href="/?as=b">社員乙</a> · <a href="/?as=visitor">訪客</a></nav><h1>個人官方聊天室</h1>
 <script src="https://www.gstatic.com/firebasejs/10.12.2/firebase-app-compat.js"></script><script src="https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore-compat.js"></script>
 <script>firebase.initializeApp({projectId:'${project}',apiKey:'demo-key',appId:'demo-app'});const db=firebase.firestore();
 db.useEmulator('127.0.0.1',8197,{mockUserToken:{sub:'${uid}'}});window.chatPreview={db,legacy:true,user:${uid==='visitor'?'null':JSON.stringify({uid})}};</script>${page}</main></html>`);
}).listen(8198,'127.0.0.1',()=>console.log('聊天室預覽 http://127.0.0.1:8198/'));
