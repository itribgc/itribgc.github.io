import http from 'node:http';
import {readFile} from 'node:fs/promises';
import {port,project,call,seedMember} from '../chat/emulator.mjs';
if(port!==8260)throw Error('請先指定 CHAT_EMULATOR_PORT=8260');
const people={admin:'oZ47YsZDQSdXPgu5igBFk7L3Rrf2',officer:'points-officer',member:'points-member'};
for(const [role,uid] of Object.entries(people))await seedMember(uid,{admin:'管理員',member:'社員甲',officer:'幹部乙'}[role]);
await seedMember('points-member-2','社員甲');
await call('owner','/clubRoles/'+people.officer,'PATCH',{fields:{active:{booleanValue:true}}});
const base=new URL('../../',import.meta.url);
const assets=['/points/app.mjs','/points/import.mjs','/points/directory.mjs','/points/ledger.mjs','/points/style.css','/points/vendor/read-excel-file-5.8.8.min.js','/officer-center/role.mjs','/admin/member-lab/access-policy.js'];
http.createServer(async(req,res)=>{
  try{
    const url=new URL(req.url,'http://127.0.0.1');
    res.setHeader('Cache-Control','no-store');
    if(assets.includes(url.pathname)){
      res.setHeader('Content-Type',url.pathname.endsWith('.css')?'text/css':'text/javascript');
      return res.end(await readFile(new URL(url.pathname.slice(1),base)));
    }
    if(url.pathname!=='/'){res.writeHead(404);return res.end();}
    const uid=people[url.searchParams.get('as')||'admin'];
    if(typeof uid!=='string'){res.writeHead(404);return res.end();}
    res.setHeader('Content-Type','text/html;charset=utf-8');
    res.end('<!doctype html><html lang="zh-Hant"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>行政點數本機測試</title><nav><a href="/?as=admin">管理員</a> · <a href="/?as=officer">幹部</a> · <a href="/?as=member">一般社員</a></nav><h1>行政點數與出席</h1>'+
      '<script src="/admin/member-lab/access-policy.js"></script>'+
      ['app','firestore'].map(lib=>'<script src="https://www.gstatic.com/firebasejs/10.12.2/firebase-'+lib+'-compat.js"></script>').join('')+
      '<script>firebase.initializeApp({projectId:'+JSON.stringify(project)+',apiKey:"demo-key",appId:"demo-app"});const db=firebase.firestore();db.useEmulator("127.0.0.1",8260,{mockUserToken:{sub:'+JSON.stringify(uid)+'}});window.pointPreview={db,user:{uid:'+JSON.stringify(uid)+'}}</script>'+
      await readFile(new URL('_includes/points-panel.html',base),'utf8')+'</html>');
  }catch(e){res.writeHead(500);res.end('預覽載入失敗');console.error(e.message);}
}).listen(8261,'127.0.0.1',()=>console.log('行政點數預覽 http://127.0.0.1:8261/'));
