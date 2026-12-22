import {adjust,integer,project} from './ledger.mjs';
import {configureImport} from './import.mjs';
import {watchStaff} from '../officer-center/role.mjs';

const panel=document.querySelector('#club-points'),status=document.querySelector('#points-status');
const original=panel.innerHTML;
let generation=0,stopRole=()=>{};
async function open(db,user){
  const version=++generation,alive=()=>version===generation;
  stopRole();panel.hidden=true;panel.innerHTML=original;
  if(!user||user.isAnonymous){status.textContent='請先以社員帳號登入。';return;}
  const field=n=>panel.querySelector('[data-field="'+n+'"]'),list=n=>panel.querySelector('[data-list="'+n+'"]');
  const section=n=>panel.querySelector('[data-section="'+n+'"]'),action=n=>panel.querySelector('[data-action="'+n+'"]');
  const say=text=>{if(alive())status.textContent=text;};
  const admin=user.uid===window.BGCMemberLabPolicy.ADMIN_UID,key='pilot-point-review-'+user.uid;
  const accounts=db.collection('pilotMemberPoints'),selected=new Set(),edits=new Map();
  const attendance=location.pathname.startsWith('/attendance/'),metric=attendance?'出席次數':'行政點數',column=attendance?'attendanceCount':'balance';
  list('metric').textContent=metric;
  const personLabel=p=>p.name+' · '+(p.email||'無');
  let people=[],balances=new Map(),manager=false,draft=null,busy=false,lastHistory=null,historyOwner='',fileVersion=0;
  const getBalance=uid=>balances.get(uid)||{balance:0,attendanceCount:0,revision:0};
  const name=uid=>{const p=people.find(p=>p.uid===uid);return p?personLabel(p):'姓名待匯入';};
  const date=value=>value?.toDate().toLocaleString('zh-TW',{timeZone:'Asia/Taipei'})||'尚無異動';
  function element(tag,text){const e=document.createElement(tag);e.textContent=text;return e;}
  function pending(){
    list('pending').textContent='已勾選 '+selected.size+' 人，待儲存 '+edits.size+' 人';
    action('save').disabled=busy||!!draft||!edits.size;
  }
  function remember(uid,value){
    if(String(getBalance(uid)[column])===String(value))edits.delete(uid);
    else edits.set(uid,value);
    pending();
  }
  function valueOf(value){
    const n=integer(value,metric);
    if(attendance&&n<0)throw Error('出席次數不能小於零。');
    return n;
  }
  function showRows(){
    const q=field('search').value.trim().toLowerCase(),body=list('roster');body.replaceChildren();
    for(const p of people){
      if(!personLabel(p).toLowerCase().includes(q))continue;
      const d=getBalance(p.uid),locked=busy||!!draft||(!attendance&&d.enabled===false);
      const row=body.insertRow(),identity=row.insertCell(),label=document.createElement('label');
      const check=document.createElement('input');check.type='checkbox';check.checked=selected.has(p.uid);check.disabled=locked;
      check.onchange=()=>{if(check.checked)selected.add(p.uid);else selected.delete(p.uid);pending();};
      label.append(check,p.name+(!attendance&&d.enabled===false?'（點數已停用）':''));identity.append(label,element('small',p.email||'無'));
      const cell=row.insertCell(),controls=document.createElement('div');controls.className='point-stepper';
      const input=document.createElement('input');input.type='number';input.step='1';if(attendance)input.min='0';
      input.value=edits.get(p.uid)??d[column];input.disabled=locked;input.setAttribute('aria-label',personLabel(p)+' '+metric);
      input.oninput=()=>remember(p.uid,input.value);
      function step(amount){
        const button=element('button',amount>0?'+':'−');button.disabled=locked;
        button.setAttribute('aria-label',personLabel(p)+(amount>0?' 增加':' 減少')+metric);
        button.onclick=()=>{try{input.value=valueOf(valueOf(input.value)+amount);remember(p.uid,input.value);}catch(e){say(e.message);}};
        return button;
      }
      controls.append(step(-1),input,step(1));cell.append(controls);
    }
    if(!body.rows.length)body.insertRow().insertCell().textContent='找不到符合的社員。';
    pending();
  }
  async function refresh(){
    const [users,totals]=await Promise.all([db.collection('users').get({source:'server'}),accounts.get({source:'server'})]);
    if(!alive())return;
    balances=new Map(totals.docs.map(d=>[d.id,d.data()]));
    people=users.docs.map(d=>({uid:d.id,name:balances.get(d.id)?.realName||'姓名待匯入',
      nickname:d.data().displayName||'',email:d.data().email||''})).sort((a,b)=>personLabel(a).localeCompare(personLabel(b),'zh-Hant'));
    field('history').replaceChildren(...people.map(p=>new Option(personLabel(p),p.uid)));
    field('membership').replaceChildren(new Option('請選擇社員',''),...people.map(p=>new Option(personLabel(p),p.uid)));
    showRows();
  }
  function showReview(){
    section('review').hidden=!draft;
    section('membership').inert=section('manage').inert=section('import').inert=!!draft;
    action('refresh').disabled=!!draft;showRows();
    list('review').replaceChildren();
    if(!draft)return;
    list('review').append(element('p',draft.reason+' · 共 '+draft.items.length+' 人'));
    for(const i of draft.items){
      list('review').append(element('p',(i.realName?i.realName+' · ':'')+name(i.uid)+(i.nameOnly?'（只同步姓名）':'')+'　原 '+i.before+' 點，增減 '+i.delta+' 點 → '+(i.before+i.delta)+' 點；出席 '+i.attendance+' 次'));
    }
    section('review').scrollIntoView({block:'nearest'});
  }
  async function review(items,reason,source){
    if(!manager||draft||busy)return;
    if(edits.size){say('請先儲存名單中已編輯的數值。');return;}
    busy=true;
    try{
      if(!items.length||!reason.trim())throw Error('請選取社員並填寫調整原因。');
      const snapshots=await Promise.all(items.map(i=>accounts.doc(i.uid).get({source:'server'})));
      if(!alive()||!manager)return;
      const rows=items.map((i,index)=>{
        const s=snapshots[index],d=s.data()||{balance:0,attendanceCount:0,revision:0};
        if(d.enabled===false && !['enable','attendance','import'].includes(source))throw Error(name(i.uid)+' 的點數已停用。');
        if(source==='enable' && d.enabled!==false)throw Error('此社員點數已啟用。');
        if(source==='reset')i={...i,delta:-d.balance};
        if(source==='import' && s.exists)i={...i,nameOnly:true,delta:0,attendance:d.attendanceCount};
        if(source==='manual'&&!i.delta)throw Error('增減值必須為非零整數。');
        const after=project(d,i.delta,source==='import'?i.attendance:d.attendanceCount);
        return {...i,attendance:after.attendanceCount,before:d.balance,version:d.revision};
      });
      const next={id:accounts.doc().id,reason:reason.trim(),source,items:rows};
      sessionStorage.setItem(key,JSON.stringify(next));draft=next;showReview();say('請核對每位社員的調整，再確認送出。');
    }catch(e){say(e.message);}finally{busy=false;}
  }
  for(const [op,label] of [['reset','點數歸零'],['disable','停用點數'],['enable','重新啟用點數']]){
    action(op).onclick=()=>{const uid=field('membership').value;if(admin&&uid)review([{uid,delta:0}],label,op);};
  }
  action('save').onclick=async()=>{
    if(busy||draft||!manager||!edits.size)return;
    busy=true;section('manage').inert=true;
    const failures=[];
    try{
      const batch={id:accounts.doc().id,source:attendance?'attendance':'manual',reason:metric+'名單調整'};
      const items=Array.from(edits,([uid,value])=>{
        const d=getBalance(uid),target=valueOf(value);
        return {uid,before:d.balance,version:d.revision,delta:attendance?0:integer(target-d.balance,metric),attendance:attendance?target:d.attendanceCount};
      });
      for(const i of items){
        if(!manager||!alive())return;
        try{if(i.delta||i.attendance!==getBalance(i.uid).attendanceCount){
          await adjust(db,user.uid,batch,i);
          balances.set(i.uid,{...getBalance(i.uid),balance:i.before+i.delta,attendanceCount:i.attendance,revision:i.version+1});
        }edits.delete(i.uid);}
        catch(e){failures.push(name(i.uid)+'：'+e.message);}
      }
      if(!alive()||!manager)return;
      if(failures.length){say('部分異動尚未儲存。'+failures.join('／')+'；如資料已變動，請重新整理後再編輯。');}
      else{await refresh();say('已儲存 '+items.length+' 位社員的'+metric+'。');}
    }catch(e){say(e.message);}finally{busy=false;if(alive()){section('manage').inert=false;showRows();}}
  };
  action('commit').onclick=async()=>{
    if(!draft||busy||!manager)return;
    busy=true;action('commit').disabled=action('cancel').disabled=true;
    const results=[],batch=draft;
    try{
      for(const i of batch.items){
        if(!alive()||!manager)return;
        try{await adjust(db,user.uid,i.nameOnly?{...batch,source:'name',reason:'Excel 同步姓名'}:batch,i);selected.delete(i.uid);}catch(e){results.push(name(i.uid)+'：'+e.message);}
      }
      if(!alive()||!manager)return;
      if(!results.length){sessionStorage.removeItem(key);draft=null;selected.clear();}
      await refresh();
      if(!alive())return;
      showReview();say(results.length?'成功或已完成 '+(batch.items.length-results.length)+' 人。可重試同一批，若點數已變動，請返回編輯並只選失敗者。\n'+results.join('\n'):'已完成 '+batch.items.length+' 人的異動。');
    }catch(e){say(e.message);}finally{busy=false;if(alive()){action('commit').disabled=action('cancel').disabled=false;showRows();}}
  };
  action('cancel').onclick=()=>{if(busy)return;draft=null;sessionStorage.removeItem(key);showReview();say('已返回編輯。');};
  action('uniform').onclick=()=>{try{
    if(!selected.size)throw Error('請先勾選社員。');
    const delta=integer(field('uniform').value,'統一增減');
    const next=Array.from(selected,uid=>[uid,valueOf(valueOf(edits.get(uid)??getBalance(uid)[column])+delta)]);
    for(const [uid,value] of next)remember(uid,value);
    showRows();say('調整已列入待儲存。');
  }catch(e){say(e.message);}};
  action('clear').onclick=()=>{selected.clear();showRows();};
  field('search').oninput=showRows;
  action('refresh').onclick=async()=>{if(edits.size&&!confirm('重新整理會放棄尚未儲存的修改，確定繼續？'))return;
    try{await refresh();edits.clear();selected.clear();showRows();say('名單已更新。');}catch(e){say(e.message);}};
  field('file').onchange=()=>{
    const seq=++fileVersion,file=field('file').files[0];list('mapping').replaceChildren();say('');
    if(file)configureImport(file,list('mapping'),people,review,say,()=>alive()&&seq===fileVersion&&admin&&manager).catch(e=>say(e.message));
  };
  async function history(append){
    const uid=field('history').value;
    if(!manager||!uid||append&&uid!==historyOwner)return;
    let query=accounts.doc(uid).collection('transactions').orderBy('revision','desc').limit(25);
    if(append&&lastHistory)query=query.startAfter(lastHistory);
    const page=await query.get({source:'server'});if(!alive()||!manager||field('history').value!==uid)return;
    if(!append)list('history').replaceChildren();
    for(const doc of page.docs){
      const e=doc.data();
      // Use a neutral label for archived entries, preserving the original audit record.
      const reason=e.source==='archive'?String(e.reason).replace(/^例會補簽：/,'例會更正：'):e.reason;
      list('history').append(element('p',date(e.at)+' · '+e.before+' → '+e.balance+' 點 · 出席 '+e.attendanceCount+' 次 · '+reason+' · 操作者 '+name(e.actor)));
    }
    if(!list('history').childElementCount)list('history').textContent='尚無異動。';
    historyOwner=uid;lastHistory=page.docs.at(-1);action('older').hidden=page.size<25;
  }
  field('history').onchange=()=>{list('history').replaceChildren();action('older').hidden=true;};
  action('history').onclick=()=>history(false).catch(e=>say(e.message));action('older').onclick=()=>history(true).catch(e=>say(e.message));
  try{
    say('正在確認幹部權限…');
    stopRole=watchStaff(db,user,allowed=>{
      if(!alive())return;manager=allowed;panel.hidden=true;section('membership').hidden=!admin||!allowed||attendance;
      if(allowed)refresh().then(()=>{if(alive()&&manager){panel.hidden=false;showReview();say('');}}).catch(()=>say('無法讀取行政點數，請檢查連線與權限。'));
      else say('行政點數目前僅開放幹部與管理員測試。');section('manage').hidden=!allowed;section('import').hidden=!allowed||!admin||attendance;
      if(!allowed){edits.clear();draft=null;selected.clear();list('history').replaceChildren();}
      else{try{draft=attendance?null:JSON.parse(sessionStorage.getItem(key));}catch{draft=null;}}
      showReview();
    });
  }catch(e){say('無法載入社員點數，請確認登入身分與連線。');}
}
const preview=location.hostname==='127.0.0.1' && window.pointPreview?.db.app.options.projectId==='demo-club-chat'?window.pointPreview:null;
if(preview)open(preview.db,preview.user);else firebase.auth().onAuthStateChanged(user=>open(firebase.firestore(),user));
