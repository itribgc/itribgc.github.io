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
const createSurvey=async()=>{
  const surveyId='previewSurvey'+Date.now();
  await write('/clubMeetingRounds/'+surveyId,{title:str('開桌意願驗收例會'),state:str('open'),opens:ts(-60000),deadline:ts(86400000),starts:ts(90000000),reward:{integerValue:'0'}});
  return surveyId;
};
const base='/clubMeetingRounds/'+sid;
const write=async(path,fields)=>{
  const result=await call('owner',path,'PATCH',{fields});
  if(!result.ok)throw Error(await result.text());
};
await write(base,{title:str('瀏覽器驗收例會'),state:str('closed'),opens:ts(-360000),deadline:ts(-90000),starts:ts(-6000),reward:{integerValue:'7'}});
await write(base+'/participants/'+member,{choice:str('主動開桌'),game:str('測試桌遊'),minutes:{integerValue:'60'},minimum:{integerValue:'3'},maximum:{integerValue:'5'},notes:str('測試備註'),at:ts(-120000)});
const sampleId=await createSurvey();
const theme=process.env.ROUNDS_TEST_CSS?await readFile(process.env.ROUNDS_TEST_CSS,'utf8'):'';
const root=new URL('../../',import.meta.url);
const files=['/registrations/app.mjs','/registrations/reports.mjs','/registrations/survey.mjs','/registrations/survey-form.mjs','/officer-center/role.mjs','/attendance/access.mjs','/attendance/session.css','/meetings/config.mjs'];
http.createServer(async(req,res)=>{
  const url=new URL(req.url,'http://127.0.0.1');
  res.setHeader('Cache-Control','no-store');
  if(url.pathname==='/survey-test'){
    const surveyId=await createSurvey();
    res.setHeader('Content-Type','text/html;charset=utf-8');
    return res.end('<!doctype html><html lang="zh-Hant"><meta charset="utf-8"><title>開桌問卷流程測試</title><body><pre>準備測試…</pre><script type="module" src="/survey-browser.mjs?id='+surveyId+'"></script></body></html>');
  }
  if(url.pathname==='/theme.css'){
    res.setHeader('Content-Type','text/css');
    return res.end(theme);
  }
  if(url.pathname==='/survey-browser.mjs'){
    res.setHeader('Content-Type','text/javascript');
    return res.end(await readFile(new URL('survey-browser.mjs',import.meta.url)));
  }
  if(files.includes(url.pathname)){
    res.setHeader('Content-Type',url.pathname.endsWith('css')?'text/css':'text/javascript');
    return res.end(await readFile(new URL(url.pathname.slice(1),root)));
  }
  const view=url.pathname.slice(1);
  if(!['admin','overview','member','checkin'].includes(view)){res.writeHead(404);return res.end();}
  const uid=['admin','overview'].includes(view)?admin:member;
  res.setHeader('Content-Type','text/html;charset=utf-8');
  const panel=(await readFile(new URL('_includes/rounds.html',root),'utf8')).replace('{{ include.view }}',view);
  res.end('<!doctype html><html lang="zh-Hant" data-service-role="staff"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>本機驗收</title>'+
    '<link rel="stylesheet" href="/theme.css"><link rel="stylesheet" href="https://itribgc.github.io/assets/css/hydejack-9.2.1.css"><link rel="stylesheet" href="https://itribgc.github.io/assets/css/custom.css">'+
    '<body class="'+(url.searchParams.has('dark')?'dark-mode':'light-mode')+'"><main style="padding:12px;max-width:56rem;margin:auto">'+
    ['app','firestore'].map(lib=>'<script src="https://www.gstatic.com/firebasejs/10.12.2/firebase-'+lib+'-compat.js"></script>').join('')+
    `<script>
    const api=window.fetch;
    window.fetch=(url,options)=>api(typeof url==='string'?url.replace('https://firestore.googleapis.com','http://127.0.0.1:8265'):url,options);
    firebase.initializeApp({projectId:'${project}',apiKey:"demo-key",appId:"demo-app"});
    const user={uid:'${uid}',getIdToken:async()=>'${token(uid)}'};
    firebase.firestore().useEmulator("127.0.0.1",8265,{mockUserToken:'${token(uid)}'});
    firebase.auth=()=>({currentUser:user,onAuthStateChanged:fn=>fn(user)});
    window.BGCMemberLabPolicy={ADMIN_UID:'${admin}'};
    </script>`+panel+'</main></body></html>');
}).listen(8271,'127.0.0.1',()=>console.log('http://127.0.0.1:8271/survey-test','http://127.0.0.1:8271/member?id='+sampleId));
