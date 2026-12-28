// Run only against the rules emulator. No real accounts, notification senders or online writes.
import http from 'node:http';
import policy from '../../admin/member-lab/access-policy.js';
import {seatTesters} from '../../meetings/config.mjs';
import {readFile} from 'node:fs/promises';
import {project,port,call} from '../chat/emulator.mjs';
if(project!=='demo-club-chat'||port!==8277)throw Error('Use CHAT_EMULATOR_PORT=8277');
const base=new URL('../../',import.meta.url);
const file=(path,enc='utf8')=>readFile(new URL(path,base),enc);
const partial=async path=>(await file(path)).replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n/,'')
  .replace(/<script[^>]+emailjs[^>]*><\/script>/gi,'');
const uid='localReed',other='localFawn',gm='localOwl',third='localMoss',fresh='localNew';
const admin=policy.ADMIN_UID,tester=Object.keys(seatTesters)[0],blank='localBlank';
const email=id=>id===admin?'itribgc@gmail.com':id+'@example.invalid';
const people={[blank]:'新朋友',[admin]:'管理員',[tester]:'測試玩家',[uid]:'蘆葦',[other]:'小鹿',[gm]:'貓頭鷹',[third]:'苔球',[fresh]:'新社員'};
const date=mins=>new Date(Date.now()-mins*60000);
function encoded(value){
  if(typeof value==='string')return {stringValue:value};
  if(typeof value==='boolean')return {booleanValue:value};
  if(typeof value==='number')return {integerValue:String(value)};
  if(value instanceof Date)return {timestampValue:value.toISOString()};
  if(Array.isArray(value))return {arrayValue:{values:value.map(encoded)}};
  return {mapValue:{fields:Object.fromEntries(Object.entries(value).map(([k,v])=>[k,encoded(v)]))}};
}
const set=async(path,data)=>{
  const r=await call('owner','/'+path,'PATCH',encoded(data).mapValue);
  if(!r.ok)throw Error('emulator '+r.status);
};
for(const [id,displayName] of Object.entries(people)){
 if(id===fresh&&(await call('owner','/memberNames/'+fresh)).ok)continue;
 await set('users/'+id,{displayName,displayNameConfirmed:![fresh,blank].includes(id),mustChangePassword:false,email:email(id)});
 if([fresh,blank,tester,admin].includes(id))continue;
 await set('memberNames/'+id,{realName:'測試'+displayName,at:date(300)});
 await set('memberFaces/'+id,{avatar:'starter-'+({[uid]:'cat',[gm]:'owl',[other]:'fox',[third]:'elf'}[id]),at:date(250)});
}
await set('pilotMemberPoints/'+third,{realName:'匯入苔球'});
for(const officer of [gm,fresh])await set('clubRoles/'+officer,{active:true,year:new Date(Date.now()+8*3600000).getUTCFullYear()});
const guide='localGuide',postPath='guide:'+guide;
const data={title:'河畔集市的三種開局',category:'桌遊攻略',reviewStatus:'approved',gameName:'河畔集市',authorUid:gm,authorName:'不應顯示的舊署名',contentMarkdown:'先收木材，還是保留行動點？ @【蘆葦】',summary:'開局心得',coverImage:'/cabin/avatars/dragon.webp',status:'published',likeCount:2,likedBy:{[third]:true,[other]:true},viewCount:1,createdAt:date(50),noticeAt:date(38),mentions:{[uid]:people[uid]},notifyUids:[uid]};
await set('guides/'+guide,data);
const c=(who,content,mins,extra={})=>({postPath,uid:who,content,displayName:people[who],createdAt:date(mins),updatedAt:date(mins),likedBy:{},likeCount:0,...extra});
await set('comments/rootA',c(uid,'開局大家都會怎麼選？',32,{likeCount:2,likedBy:{[other]:true,[gm]:true}}));
await set('comments/rootB',c(gm,'這是另外一串討論。',17,{displayName:'不應顯示的舊署名'}));
await set('comments/replyA',c(other,'我會先拿木頭，下一輪再造船。',16,{threadId:'rootA',replyTo:'rootA',replyToUid:uid,threadUids:[uid],notifyUids:[uid]}));
await set('webThreads/rootA',{postPath,at:date(16),last:'replyA',members:[uid,other]});
await set('comments/mention',c(gm,'@【蘆葦】 一起試試看！',1,{notifyUids:[uid],mentions:{[uid]:people[uid]}}));
const chat='pilotOfficialChats/'+gm;
await set(chat,{lastAt:date(1),lastId:'fromGM',lastMode:'official',unreadMembers:0,lastText:'歡迎參加本週例會！'});
await set(chat+'/messages/fromGM',{sentAt:date(1),senderMode:'official',read:true,text:'歡迎參加本週例會！'});
await set(chat+'/messages/fromMember',{sentAt:date(11),senderMode:'member',senderUid:gm,read:true,text:'想請問這次在幾樓？'});
await set(chat+'/notices/fromGM',{title:'例會公告',at:date(1)});
const docs=['2025_03_04/2025-03+04','2025_05_08/2025-05~08','2026_02_06/2026-02~06'];
const ids={me:uid,other,gm,third,fresh,admin,blank,tester};
const tabs=async view=>(await file('_includes/meeting-tabs.html')).replace(/{% if include.view == "(.*?)" %}(.*?){% endif %}/g,(_,v,b)=>v===view?b:'');
async function body(path,u) {
 if(path.startsWith('/reader')){
  const issue=docs[Number(u.searchParams.get('issue'))]||docs[0];
  return (await file('_includes/newsletter-reader.html')).replaceAll('{{ page.pdf_url | escape }}','/assets/newsletter/'+issue+'.pdf').replaceAll('{{ page.title | escape }}','社團電子報');
 }
 if(path==='/guides/')return partial('guides/index.html');
 if(path==='/guides/post/')return partial('_includes/forum-post.html');
 if(path==='/news/'||path==='/news/admin/'||path==='/club-admin/'||/^\/guides\/(?:post|new|edit|admin|my-posts)\/$/.test(path)||path==='/cabin/'||path==='/cabin/admin/')return partial(path.slice(1)+'index.html');
 if(path==='/official-chat/'||path==='/officer-center/')return file('_includes/'+(path==='/official-chat/'?'official-chat-thread':'officer-inbox')+'.html');
 if(path.startsWith('/meetings/'))return '<link href="/attendance/session.css" rel="stylesheet"><link href="/meetings/meeting.css" rel="stylesheet"><div class="meeting-office">'+await tabs(path.includes('admin')?'admin':'history')+'<p>例會場次</p><hr><p>測試例會</p></div>';
 if(path==='/post/')return '<article><h1>本機桌遊記事</h1><p>社團遊戲</p></article><script>window.BGC_POST_PAGE=true;window.BGC_POST_URL="/post/"</script><script src="/assets/js/post-interactions.js"></script>';
 const homeStyles=(await file('_includes/club-home.html')).split('<div id="pwa-entry">')[0];
 return homeStyles+'<div id="pwa-entry"></div><h1>本機檢查</h1><section class="home-carousel" id="homeCarousel">舊版輪播</section><div class="home-post-section"><h2>最新文章</h2><div class="home-post-list"></div></div><div class="sidebar-nav"><ul><li><a href="/newsletter/">電子報報</a></li><li><a href="/guides/">社員論壇</a></li><li><a href="/example/">文章列表</a></li></ul></div>';
}
const local='http://127.0.0.1:8278';
http.createServer(async(req,res)=>{
 try{
  const u=new URL(req.url,local),path=u.pathname,as=u.searchParams.get('as')||'me';
  if(req.headers.host!=='127.0.0.1:8278')throw Error('invalid host');
  res.setHeader('Cache-Control','no-store');
  if(path==='/theme.css'){
    res.setHeader('Content-Type','text/css');return res.end(await file('../meeting-survey-theme-20261217.css').catch(()=>''));
  }
  if(path==='/site-notices/posts.json'){res.setHeader('Content-Type','application/json');return res.end(JSON.stringify([{path:'/post/2026-12-18-promo/',title:'本機桌遊記事',cover:'/cabin/avatars/owl.webp'}]));}
  if(/^\/(?:guides|news|newsletter|official-chat|officer-center|assets|site-notices|cabin|meetings|attendance|points|rankings|membership|admin\/member-(?:lab|space-next)|pwa-test)\/[\w./+~-]+\.(?:js|mjs|css|pdf|png|webp|jpg|jpeg)$/.test(path)){
    if(path.includes('..'))throw Error('path');
    res.setHeader('Content-Type',({jpg:'image/jpeg',jpeg:'image/jpeg',png:'image/png',pdf:'application/pdf',webp:'image/webp',css:'text/css'})[path.split('.').at(-1)]||'text/javascript');
    const bytes=await file(path.slice(1),null);
    res.setHeader('Accept-Ranges','bytes');
    const part=req.headers.range?.match(/^bytes=(\d+)-(\d*)$/);
    if(part){
      const begin=Number(part[1]),end=part[2]?Math.min(+part[2],bytes.length-1):bytes.length-1;
      res.writeHead(206,{'Content-Range':'bytes '+begin+'-'+end+'/'+bytes.length,'Content-Length':end+1-begin});
      return res.end(bytes.subarray(begin,end+1));
    }
    return res.end(bytes);
  }
  if(!/^\/(pwa-test\/|news\/(admin\/)?|club-admin\/|guides\/|guides\/(post|new|edit|admin|my-posts)\/|meetings\/(admin|history)\/|cabin\/(admin\/)?|reader\/|post\/|official-chat\/|officer-center\/)?$/.test(path)){res.writeHead(404);return res.end();}
  res.setHeader('Content-Type','text/html;charset=utf-8');
  if(u.searchParams.has('phone')){
    u.searchParams.delete('phone');
    const w=Math.max(300,Math.min(550,Number(u.searchParams.get('w'))||365));
    return res.end(`<!doctype html><title>手機版測試</title><style>body{margin:0}iframe{border:0}</style><iframe width="${w}" height="744" src="${u.pathname+u.search}"></iframe>`);
  }
  const id=Object.hasOwn(ids,as)?ids[as]:uid;
  const signIn=`<script src="/admin/member-lab/access-policy.js"></script>
  <script src="https://www.gstatic.com/firebasejs/10.12.2/firebase-app-compat.js"></script>
  <script src="https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore-compat.js"></script>
  <script>
   firebase.initializeApp({projectId:'demo-club-chat',apiKey:'demo-key',appId:'demo-app'});
   const user={uid:${JSON.stringify(id)},email:${JSON.stringify(email(id))}},db=firebase.firestore();
   user.getIdTokenResult=async()=>({claims:{sub:user.uid,aud:BGCMemberLabPolicy.PROJECT_ID,iss:'https://securetoken.google.com/'+BGCMemberLabPolicy.PROJECT_ID,exp:Math.floor(Date.now()/1000)+600}});
   db.useEmulator('127.0.0.1',8277,{mockUserToken:{sub:user.uid,email:user.email,firebase:{sign_in_provider:'password'}}});
   const auth={currentUser:user,onAuthStateChanged(fn){Promise.resolve().then(()=>fn(user));return ()=>{}}};
   firebase.auth=()=>auth;
   db.collection('users').doc(user.uid).get({source:'server'}).then(async s=>{
     if(location.search.includes('slow=1'))await new Promise(resolve=>setTimeout(resolve,1300));
     window.BGCAccountCheck={uid:user.uid,confirmed:s.data()?.displayNameConfirmed,displayName:s.data()?.displayName};
     dispatchEvent(new Event('bgc-account-checked'));
   }).catch(()=>document.querySelector('#errors').textContent='emulator unavailable');
  </script>
  <script src="/assets/js/home-post-bento.js"></script><script src="/assets/js/first-login-id.js"></script><script src="/site-notices/discussion.js"></script>
  <script type="module" src="/official-chat/entry.mjs"></script>`;
  res.end(`<!doctype html><html lang="zh-Hant"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
  <title>守夜人本機驗收</title><link href="/theme.css" rel="stylesheet">
  <link href="/assets/css/club-navigation.css" rel="stylesheet"><link href="/site-notices/site.css" rel="stylesheet"><link href="/cabin/community.css" rel="stylesheet">
  <style>body{margin:0;display:block;visibility:visible;opacity:1;background:#fff9ed;color:#232930}body.dark-mode{background:#292e30;color:#fff}
  #_navbar{position:static;display:block;transform:none;max-width:100vw}#_navbar .nav-btn-bar{display:flex;height:64px;align-items:center;max-width:100%;padding:0 4px}
  .nav-span{flex:1}main{padding:10px;max-width:960px;margin:auto;box-sizing:border-box}#errors{background:#d13232;color:white}
  </style><script>window.addEventListener('error',e=>{const p=document.createElement('p');p.textContent=e.message;document.body?.prepend(p)})</script>
  ${signIn}${u.searchParams.has('profile')?'<script src="/assets/js/profile-exp-bar.js"></script>':''}</head>
  <body class="${u.searchParams.has('light')?'light-mode':'dark-mode'}"><div id="errors"></div>
  ${path.startsWith('/reader')?'':(await file('_includes/staff-service-navbar.html'))+'<div id="_navbar"><div class="nav-btn-bar"><button class="nav-btn">☰</button><button class="nav-btn">☼</button><div class="nav-span"></div></div></div>'}
  <main>${await body(path,u)}</main></body></html>`);
 }catch(err){res.writeHead(404);res.end('Missing test file');console.log(err.code||'error');}
}).listen(8278,'127.0.0.1',()=>console.log(local));
