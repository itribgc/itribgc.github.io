import {listenMembers,changeRole} from './store.mjs?v=names1';
import {filterRows,rosterRow,stopFilter} from '../../assets/js/club-feedback.mjs?v=d1';
const root=document.querySelector('#officers');
const {ADMIN_UID,isAllowed}=window.BGCMemberLabPolicy;
const thisYear=Number(new Intl.DateTimeFormat('en-US',{year:'numeric',timeZone:'Asia/Taipei'}).format(new Date()));

function show(db,uid){
 root.innerHTML='<p id="counts"></p><div class="filters"><label>搜尋站內 ID 或真實姓名<input type="search" id="search"></label><label>角色<select id="role"><option>全部</option><option>現任幹部</option><option>一般社員</option><option>網站管理員</option></select></label><label>任命年度<input id="year" type="number" min="2000" max="9999"></label></div><p role="status" id="message"></p><p role="alert" id="err"></p><div id="people"></div>';
 const get=id=>root.querySelector('#'+id);
 const search=get('search'),filter=get('role'),year=get('year'),people=get('people'),counts=get('counts'),err=get('err'),message=get('message');
 year.value=thisYear;
 let rows=[],live=true,busy=false,ready=false;
 const roleOf=m=>m.uid===ADMIN_UID?'網站管理員':m.role?.active?'現任幹部':'一般社員';
 const matches=m=>(filter.value==='全部'||filter.value===roleOf(m))&&
   (m.name+' '+m.realName).toLocaleLowerCase().includes(search.value.trim().toLocaleLowerCase());
 function draw(){
  if(!live)return;
  counts.textContent=ready?'社員 '+rows.length+' 人 · 現任幹部 '+rows.filter(m=>roleOf(m)==='現任幹部').length+' 人':'讀取社員名單中…';
  people.replaceChildren();
  for(const m of [...rows].sort((a,b)=>a.name.localeCompare(b.name,'zh-TW')||a.uid.localeCompare(b.uid))){
   const label=roleOf(m);
   if(!matches(m))continue;
   const row=document.createElement('div');row.className='person';
   const id=document.createElement('div');id.className='identity';id.textContent='站內 ID　'+m.name;
   const sub=document.createElement('strong');sub.textContent='真實姓名　'+m.realName;id.append(sub);row.append(id);
   const badge=document.createElement('span');badge.textContent=label+(m.role?' · '+m.role.year+' 年度':'');row.append(badge);
   if(m.uid!==ADMIN_UID){
    const sw=document.createElement('button');sw.type='button';sw.setAttribute('role','switch');sw.setAttribute('aria-checked',String(!!m.role?.active));
    sw.setAttribute('aria-label',m.name+'（'+m.realName+'）的幹部權限');sw.textContent=m.role?.active?'已開啟':'已關閉';sw.disabled=busy;
    sw.onclick=()=>submit(m,!m.role?.active);row.append(sw);
    if(m.role?.active&&Number(year.value)>m.role.year){
     const renew=document.createElement('button');renew.textContent='續任';renew.disabled=busy;renew.onclick=()=>submit(m,true);row.append(renew);
    }
   }people.append(rosterRow(row,m));
  }
  if(ready&&!people.childElementCount)people.textContent='沒有符合條件的社員。';
 }
 async function submit(m,active){
  if(!live||busy)return;
  const term=active?Number(year.value):m.role.year;
  if(!Number.isInteger(term)||term<2000||term>9999||term<(m.role?.year??0)){err.textContent='請輸入有效年度，且不可早於此人的最近任期。';return;}
  const verb=active?(m.role?.active?'續任':'任命'):'撤銷';
  if(!confirm('確認'+verb+'「'+m.name+'」（真實姓名：'+m.realName+'）的 '+term+' 年度幹部權限？變更立即生效。'))return;
  busy=true;err.textContent='';message.textContent='儲存中…';draw();
  try{await changeRole(db,uid,m,active,term);if(live)message.textContent='已完成'+verb+'。';}
  catch(e){if(live){message.textContent='';err.textContent='儲存失敗。'+e.message;}}
  finally{busy=false;draw();}
 }
 search.oninput=filter.onchange=()=>filterRows(people,matches,draw);
 year.oninput=draw;
 const stop=listenMembers(db,items=>{ready=true;rows=items;draw();},()=>{live=false;root.textContent='名單無法讀取。請確認管理員權限與網路後重新整理。';});
 draw();return ()=>{live=false;stopFilter(people);stop();};
}
let stop=()=>{},epoch=0;
async function session(user,check,db){
 const seq=++epoch;stop();stop=()=>{};root.textContent='僅網站管理員可管理幹部權限。';
 if(!user||user.isAnonymous||user.uid!==ADMIN_UID)return;
 try{if(await check()&&seq===epoch)stop=show(db,user.uid);}catch{if(seq===epoch)root.textContent='無法驗證身分，請重新登入。';}
}
if(location.hostname==='127.0.0.1' && window.officerEmulatorPreview?.db.app.options.projectId==='demo-club-roles'){
 const {db,uid}=window.officerEmulatorPreview;
 session({uid},async()=>true,db);
}else{
 const auth=firebase.auth();
 auth.onAuthStateChanged(user=>session(user,async()=>isAllowed(user,await user.getIdTokenResult())&&auth.currentUser?.uid===user.uid,firebase.firestore()));
}
