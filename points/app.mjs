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
  const accounts=db.collection('pilotMemberPoints'),selected=new Map();
  let people=[],balances=new Map(),manager=false,draft=null,busy=false,lastHistory=null,historyOwner='',fileVersion=0;
  const getBalance=uid=>balances.get(uid)||{balance:0,attendanceCount:0,revision:0};
  const name=uid=>people.find(p=>p.uid===uid)?.name||uid;
  const date=value=>value?.toDate().toLocaleString('zh-TW',{timeZone:'Asia/Taipei'})||'尚無異動';
  function element(tag,text){const e=document.createElement(tag);e.textContent=text;return e;}
  function showRows(){
    const q=field('search').value.trim().toLowerCase(),body=list('roster');body.replaceChildren();
    const mine=getBalance(user.uid);
    panel.querySelector('#points-own').textContent='我的行政點數 '+mine.balance+' 點 · 出席 '+mine.attendanceCount+' 次';
    for(const p of people){
      if(!(p.name+' '+p.uid).toLowerCase().includes(q))continue;
      const d=getBalance(p.uid),row=document.createElement('tr'),cell=document.createElement('td'),label=document.createElement('label');
      if(manager){
        const check=document.createElement('input');check.type='checkbox';check.checked=selected.has(p.uid);check.disabled=!!draft||d.enabled===false;
        check.onchange=()=>{if(check.checked)selected.set(p.uid,'');else selected.delete(p.uid);showSelected();};
        label.append(check);
      }
      label.append(p.name+(d.enabled===false?'（點數已停用）':''));cell.append(label,element('small',p.uid));row.append(cell,...[d.balance,d.attendanceCount,date(d.at)].map(v=>element('td',v)));body.append(row);
    }
    if(!body.childElementCount){const row=body.insertRow(),cell=row.insertCell();cell.colSpan=4;cell.textContent='找不到符合的社員。';}
  }
  function showSelected(){
    list('selected').replaceChildren();
    for(const [uid,delta] of selected){
      const div=document.createElement('div'),label=element('label',name(uid)+' · '+uid),input=document.createElement('input');
      input.type='number';input.step=1;input.value=delta;input.oninput=()=>selected.set(uid,input.value);
      const remove=element('button','移除');remove.onclick=()=>{selected.delete(uid);showSelected();showRows();};
      label.append(input);div.append(label,remove);list('selected').append(div);
    }
  }
  async function refresh(){
    const [users,totals]=await Promise.all([db.collection('users').get({source:'server'}),accounts.get({source:'server'})]);
    if(!alive())return;
    people=users.docs.map(d=>({uid:d.id,name:d.data().displayName||d.id,email:admin?d.data().email:''})).sort((a,b)=>a.name.localeCompare(b.name,'zh-Hant'));
    balances=new Map(totals.docs.map(d=>[d.id,d.data()]));
    field('history').replaceChildren(...people.map(p=>new Option(p.name+' · '+p.uid,p.uid)));
    field('membership').replaceChildren(new Option('請選擇社員',''),...people.map(p=>new Option(p.name+' · '+p.uid,p.uid)));
    showRows();showSelected();
  }
  function showReview(){
    section('review').hidden=!draft;
    section('membership').inert=section('manage').inert=section('import').inert=!!draft;
    action('refresh').disabled=!!draft;showRows();
    list('review').replaceChildren();
    if(!draft)return;
    list('review').append(element('p',draft.reason+' · 共 '+draft.items.length+' 人'));
    for(const i of draft.items){
      list('review').append(element('p',name(i.uid)+' · '+i.uid+'　原 '+i.before+' 點，增減 '+i.delta+' 點 → '+(i.before+i.delta)+' 點；出席 '+i.attendance+' 次'));
    }
    section('review').scrollIntoView({block:'nearest'});
  }
  async function review(items,reason,source){
    if(!manager||draft||busy)return;
    busy=true;
    try{
      if(!items.length||!reason.trim())throw Error('請選取社員並填寫調整原因。');
      const snapshots=await Promise.all(items.map(i=>accounts.doc(i.uid).get({source:'server'})));
      if(!alive()||!manager)return;
      const rows=items.map((i,index)=>{
        const s=snapshots[index],d=s.data()||{balance:0,attendanceCount:0,revision:0};
        if(d.enabled===false && source!=='enable')throw Error(name(i.uid)+' 的點數已停用。');
        if(source==='enable' && d.enabled!==false)throw Error('此社員點數已啟用。');
        if(source==='reset')i={...i,delta:-d.balance};
        if(source==='import' && s.exists)throw Error(name(i.uid)+' 已有帳本，請在匯入配對中略過。');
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
  action('preview').onclick=()=>{
    try{review(Array.from(selected,([uid,v])=>({uid,delta:integer(v,'增減值')})),field('reason').value,'manual');}
    catch(e){say(e.message);}
  };
  action('commit').onclick=async()=>{
    if(!draft||busy||!manager)return;
    busy=true;action('commit').disabled=action('cancel').disabled=true;
    const results=[],batch=draft;
    try{
      for(const i of batch.items){
        if(!alive()||!manager)return;
        try{await adjust(db,user.uid,batch,i);selected.delete(i.uid);}catch(e){results.push(name(i.uid)+'：'+e.message);}
      }
      if(!alive()||!manager)return;
      if(!results.length){sessionStorage.removeItem(key);draft=null;selected.clear();field('reason').value='';}
      await refresh();
      if(!alive())return;
      showReview();say(results.length?'成功或已完成 '+(batch.items.length-results.length)+' 人。可重試同一批，若點數已變動，請返回編輯並只選失敗者。\n'+results.join('\n'):'已完成 '+batch.items.length+' 人的異動。');
    }catch(e){say(e.message);}finally{busy=false;if(alive())action('commit').disabled=action('cancel').disabled=false;}
  };
  action('cancel').onclick=()=>{if(busy)return;draft=null;sessionStorage.removeItem(key);showReview();say('已返回編輯。');};
  action('uniform').onclick=()=>{try{const v=integer(field('uniform').value,'統一增減');for(const uid of selected.keys())selected.set(uid,v);showSelected();}catch(e){say(e.message);}};
  action('clear').onclick=()=>{selected.clear();showRows();showSelected();};
  field('search').oninput=showRows;action('refresh').onclick=()=>refresh().catch(e=>say(e.message));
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
    for(const doc of page.docs){const e=doc.data();list('history').append(element('p',date(e.at)+' · '+e.before+' → '+e.balance+' 點 · 出席 '+e.attendanceCount+' 次 · '+e.reason+' · 操作者 '+name(e.actor)+' · '+e.batchId));}
    if(!list('history').childElementCount)list('history').textContent='尚無異動。';
    historyOwner=uid;lastHistory=page.docs.at(-1);action('older').hidden=page.size<25;
  }
  field('history').onchange=()=>{list('history').replaceChildren();action('older').hidden=true;};
  action('history').onclick=()=>history(false).catch(e=>say(e.message));action('older').onclick=()=>history(true).catch(e=>say(e.message));
  try{
    say('正在確認幹部權限…');
    stopRole=watchStaff(db,user,allowed=>{
      if(!alive())return;manager=allowed;panel.hidden=true;section('membership').hidden=!admin||!allowed;
      if(allowed)refresh().then(()=>{if(alive()&&manager){panel.hidden=false;showReview();say('');}}).catch(()=>say('無法讀取行政點數，請檢查連線與權限。'));
      else say('行政點數目前僅開放幹部與管理員測試。');section('manage').hidden=!allowed;section('import').hidden=!allowed||!admin;
      if(!allowed){draft=null;selected.clear();list('history').replaceChildren();}
      else{try{draft=JSON.parse(sessionStorage.getItem(key));}catch{draft=null;}}
      showReview();showSelected();
    });
  }catch(e){say('無法載入社員點數，請確認登入身分與連線。');}
}
const preview=location.hostname==='127.0.0.1' && window.pointPreview?.db.app.options.projectId==='demo-club-chat'?window.pointPreview:null;
if(preview)open(preview.db,preview.user);else firebase.auth().onAuthStateChanged(user=>open(firebase.firestore(),user));
