// Manual browser smoke tests. Firebase SDK and REST use the same local emulator.
import http from 'node:http';
import {readFile} from 'node:fs/promises';
import {port,project,call,seedMember,token,str} from '../chat/emulator.mjs';
import {seatTesters} from '../../meetings/config.mjs';
if(port!==8265)throw Error('請先指定 CHAT_EMULATOR_PORT=8265');
const admin='oZ47YsZDQSdXPgu5igBFk7L3Rrf2',member=Object.keys(seatTesters)[0];
await seedMember(admin,'模擬管理員');
await seedMember(member,'模擬社員一');
const ts=offset=>({timestampValue:new Date(Date.now()+offset).toISOString()});
const sid='previewRound';
const base='/clubMeetingRounds/'+sid;
const write=async(path,fields)=>{
  const result=await call('owner',path,'PATCH',{fields});
  if(!result.ok)throw Error(await result.text());
};
await write(base,{title:str('瀏覽器驗收例會'),state:str('closed'),opens:ts(-360000),deadline:ts(-90000),starts:ts(-6000),reward:{integerValue:'7'}});
await write(base+'/participants/'+member,{choice:str('主動開桌'),game:str('測試桌遊'),minutes:{integerValue:'60'},minimum:{integerValue:'3'},maximum:{integerValue:'5'},notes:str('測試備註'),at:ts(-120000)});
const root=new URL('../../',import.meta.url);
const files=['/registrations/app.mjs','/registrations/reports.mjs','/officer-center/role.mjs','/attendance/access.mjs','/attendance/session.css','/meetings/config.mjs'];
http.createServer(async(req,res)=>{
  const url=new URL(req.url,'http://127.0.0.1');
  res.setHeader('Cache-Control','no-store');
  if(files.includes(url.pathname)){
    res.setHeader('Content-Type',url.pathname.endsWith('css')?'text/css':'text/javascript');
    return res.end(await readFile(new URL(url.pathname.slice(1),root)));
  }
  const view=url.pathname.slice(1);
  if(!['admin','overview','member','checkin'].includes(view)){res.writeHead(404);return res.end();}
  const uid=['admin','overview'].includes(view)?admin:member;
  res.setHeader('Content-Type','text/html;charset=utf-8');
  const panel=(await readFile(new URL('_includes/rounds.html',root),'utf8')).replace('{{ include.view }}',view);
  res.end('<!doctype html><html lang="zh-Hant"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>本機驗收</title>'+
    ['app','firestore'].map(lib=>'<script src="https://www.gstatic.com/firebasejs/10.12.2/firebase-'+lib+'-compat.js"></script>').join('')+
    `<script>
    const api=window.fetch;
    window.fetch=(url,options)=>api(typeof url==='string'?url.replace('https://firestore.googleapis.com','http://127.0.0.1:8265'):url,options);
    firebase.initializeApp({projectId:'${project}',apiKey:"demo-key",appId:"demo-app"});
    const user={uid:'${uid}',getIdToken:async()=>'${token(uid)}'};
    firebase.firestore().useEmulator("127.0.0.1",8265,{mockUserToken:'${token(uid)}'});
    firebase.auth=()=>({currentUser:user,onAuthStateChanged:fn=>fn(user)});
    window.BGCMemberLabPolicy={ADMIN_UID:'${admin}'};
    </script>`+panel+'</html>');
}).listen(8271,'127.0.0.1',()=>console.log('http://127.0.0.1:8271/admin?id='+sid));
