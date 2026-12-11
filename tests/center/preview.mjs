import http from 'node:http';
import {readFile} from 'node:fs/promises';
import {project,port,seedMember,call,commit,pair,str} from '../chat/emulator.mjs';
if(![8202,8218,8222].includes(port))throw Error('請指定服務中心的本機模擬器連接埠');
const previewPort=port===8222?8225:port===8218?8219:8203;
const people={a:'preview-officer',b:'preview-member',admin:'oZ47YsZDQSdXPgu5igBFk7L3Rrf2'};
for(const [key,uid] of Object.entries(people)){
 const name={a:'社員甲',b:'社員乙',admin:'網站管理員'}[key];
 await seedMember(uid,name);
 if(port!==8222 && (await call('owner','/officialChats/'+uid)).status===404){
  const r=await commit(uid,pair(uid,'preview'.padStart(20,'0'),name+'的測試留言'));
  if(!r.ok)throw Error(await r.text());
 }
}
const role=await call('owner','/clubRoles/'+people.a,'PATCH',{fields:{active:{booleanValue:true}}});
if(!role.ok)throw Error(await role.text());
const files=new Set(['/official-chat/app.mjs','/official-chat/chat.css','/official-chat/conversation.mjs','/officer-center/inbox.mjs','/officer-center/broadcasts.mjs','/officer-center/schedules.mjs','/officer-center/inbox.css','/officer-center/role.mjs','/admin/member-lab/access-policy.js']);
const base=new URL('../../',import.meta.url);
http.createServer(async(req,res)=>{
 try{
  const u=new URL(req.url,'http://127.0.0.1'),path=u.pathname;
  res.setHeader('Cache-Control','no-store');
  if(files.has(path)){
   res.setHeader('Content-Type',path.endsWith('.css')?'text/css':'text/javascript');
   return res.end(await readFile(new URL(path.slice(1),base)));
  }
  if(!['/','/officer-center/','/official-chat/'].includes(path)){res.writeHead(404);return res.end();}
  const uid=people[u.searchParams.get('as')||'a'],center=path!=='/official-chat/';
  const body=center ? (await readFile(new URL('officer-center/index.html',base),'utf8')).split('---')[2] : await readFile(new URL('_includes/official-chat-thread.html',base),'utf8');
  res.setHeader('Content-Type','text/html;charset=utf-8');
  res.end(`<!doctype html><html lang="zh-Hant"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>服務中心本機驗收</title>
   <nav><a href="/officer-center/?as=a">幹部甲服務中心</a> · <a href="/official-chat/?as=a">社員甲個人對話</a> · <a href="/official-chat/?as=b">社員乙個人對話</a> · <a href="/officer-center/?as=b">社員乙測試權限</a> · <a href="/officer-center/?as=admin">管理員服務中心</a></nav>
   <script src="/admin/member-lab/access-policy.js"></script>
   <script src="https://www.gstatic.com/firebasejs/10.12.2/firebase-app-compat.js"></script><script src="https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore-compat.js"></script>
   <script>firebase.initializeApp({projectId:'${project}',apiKey:'demo-key',appId:'demo-app'});const db=firebase.firestore();
   db.useEmulator('127.0.0.1',${port},{mockUserToken:{sub:${JSON.stringify(uid||'visitor')}}});window.chatPreview={db,user:${JSON.stringify(uid?{uid}:null)}};</script><h1>${center?'幹部服務中心':'個人官方聊天室'}</h1>${body}</html>`);
 }catch(err){res.writeHead(500);res.end('預覽失敗');console.error(err);}
}).listen(previewPort,'127.0.0.1',()=>console.log('http://127.0.0.1:'+previewPort+'/'));
