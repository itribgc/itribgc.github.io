// Manual browser smoke tests. Firebase SDK and REST use the same local emulator.
import http from 'node:http';
import {gamesPreview} from '../meetings/games-preview.mjs';
import {readFile} from 'node:fs/promises';
import {id,port,project,call,seedMember,token,str} from '../chat/emulator.mjs';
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
  await write('/clubMeetingState/current',{sid:str(surveyId),publishedAt:ts(-1000)});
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
const files=['/registrations/guest.mjs','/registrations/app.mjs','/registrations/current.mjs','/registrations/reports.mjs','/registrations/survey.mjs','/registrations/survey-form.mjs','/officer-center/role.mjs','/attendance/access.mjs','/attendance/session.css','/meetings/config.mjs',
 '/registrations/round-ui.mjs','/registrations/manage.mjs','/registrations/results.mjs','/attendance/board.mjs','/attendance/checkin.mjs','/attendance/record.mjs'];
const fixture=async()=>{
  const current=id(),old=id();
  const players=[member,admin,...Object.keys(seatTesters).slice(1),...Array.from({length:8},(_,i)=>'preview'+i)];
  for(const [i,uid] of players.entries()){
    if(i>=2)await seedMember(uid,['小木偶','瑪莉','阿布','林米寶','緋紅隊長','阿樂','小安','企鵝','小曜','莉莉'][i-2]);
    if(i>3)await write('/clubRoles/'+uid,{active:{booleanValue:true}});
    const path='/clubMeetingRounds/'+current;
    await write(path+'/participants/'+uid,{choice:str('不開桌'),guest:{booleanValue:false},plans:{arrayValue:{values:[]}},notes:str(''),at:ts(-260000)});
    if([1,3,4,7,8,9,11].includes(i))await write(path+'/arrivals/'+uid,{actor:str(uid),reason:str('本人簽到'),at:ts(-1000)});
  }
  for(const [key,title,state] of [[current,'週三例會・冬夜遊戲桌','closed'],[old,'上次例會・冬日序章','archived']]){
    await write('/clubMeetingRounds/'+key,{title:str(title),state:str(state),opens:ts(-720000),deadline:ts(-180000),starts:ts(-90000),reward:{integerValue:'8'}});
  }
  await write('/clubMeetingRounds/'+old+'/participants/'+member,{choice:str('不開桌'),at:ts(-260000)});
  await write('/clubMeetingState/current',{sid:str(current),publishedAt:ts(-700000)});
  return {current,old};
};
await fixture();
http.createServer(async(req,res)=>{
  const url=new URL(req.url,'http://127.0.0.1');
  res.setHeader('Cache-Control','no-store');
  if(await gamesPreview(url,req,res,{admin,member,write,ts}))return;
  if(url.pathname==='/board-test'){
    const data=await fixture();
    res.setHeader('Content-Type','text/html;charset=utf-8');
    return res.end('<!doctype html><html lang="zh-Hant"><meta charset="utf-8"><title>例會簽到流程測試</title><body><pre>準備測試…</pre><script type="module" src="/board-browser.mjs?'+new URLSearchParams(data)+'"></script></body></html>');
  }
  if(url.pathname==='/new-round'&&req.method==='POST'&&req.headers.origin==='http://127.0.0.1:8271'){
    const next=await createSurvey();
    await write('/clubMeetingState/current',{sid:str(next),publishedAt:ts(-1000)});
    return res.end(next);
  }
  if(url.pathname==='/survey-test'){
    const surveyId=await createSurvey();
    res.setHeader('Content-Type','text/html;charset=utf-8');
    return res.end('<!doctype html><html lang="zh-Hant"><meta charset="utf-8"><title>開桌問卷流程測試</title><body><pre>準備測試…</pre><script type="module" src="/survey-browser.mjs?id='+surveyId+'"></script></body></html>');
  }
  if(url.pathname==='/theme.css'){
    res.setHeader('Content-Type','text/css');
    return res.end(theme);
  }
  if(['/survey-browser.mjs','/board-browser.mjs'].includes(url.pathname)){
    res.setHeader('Content-Type','text/javascript');
    return res.end(await readFile(new URL(url.pathname.slice(1),import.meta.url)));
  }
  if(files.includes(url.pathname)){
    res.setHeader('Content-Type',url.pathname.endsWith('css')?'text/css':'text/javascript');
    return res.end(await readFile(new URL(url.pathname.slice(1),root)));
  }
  const view=url.pathname.slice(1);
  if(!['admin','publish','overview','member','checkin','history','manager','seat','library'].includes(view)){res.writeHead(404);return res.end();}
  const uid=url.searchParams.has('officer')?'planOfficer':(url.searchParams.has('asAdmin')||['admin','publish','overview','history','manager','library'].includes(view))&&!url.searchParams.has('tester')?admin:member;
  res.setHeader('Content-Type','text/html;charset=utf-8');
  const desk=['seat','manager','library'].includes(view);
  const panel=desk?(await readFile(new URL(view==='seat'?'meetings/index.html':view==='library'?'meetings/library/index.html':'meetings/admin/index.html',root),'utf8')).split('---').at(-1):
    (await readFile(new URL('_includes/rounds.html',root),'utf8')).replace('{{ include.view }}',view)
    .replace(/{% if include.view == "publish" %}([\s\S]+?){% else %}([\s\S]+?){% endif %}/,(_,first,other)=>view==='publish'?first:other)
    .replace(/{% unless include.view == "checkin" or include.view == "member" %}([\s\S]+?){% endunless %}/,(_,picker)=>['checkin','member'].includes(view)?'':picker);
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
    user.getIdTokenResult=async()=>({});
    window.BGCMemberLabPolicy={ADMIN_UID:'${admin}',isAllowed:u=>u.uid==='${admin}'};
    if(location.search.includes('slow')){
      const observe=new MutationObserver(()=>{
        for(const img of document.querySelectorAll('.game-art img:not([data-delayed])')){
          img.dataset.delayed='1';
          const u=new URL(img.src);
          if(u.pathname.startsWith('/meetings/covers/')){u.searchParams.set('slow','1');img.src=u.href;}
        }
      });
      observe.observe(document.documentElement,{subtree:true,childList:true});
    }
    </script>`+(view==='publish'?panel.replaceAll('</p>','').replaceAll('</option>',''):panel)+'</main></body></html>');
}).listen(8271,'127.0.0.1',()=>console.log('http://127.0.0.1:8271/survey-test','http://127.0.0.1:8271/member?id='+sampleId));
