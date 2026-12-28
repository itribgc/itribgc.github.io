import {adjust,integer,project} from './ledger.mjs?v=ops1';
import {filterRows,rosterRow,savedCue} from '../assets/js/club-feedback.mjs?v=d1';
import {directory} from './members.mjs?v=ops1';
import {historyPanel} from './history.mjs?v=ops1';
import {yearReset} from './year.mjs?v=ops1';
import {configureImport} from './import.mjs?v=ops1';
import {watchStaff} from '../officer-center/role.mjs';

const panel=document.querySelector('#club-points'),status=document.querySelector('#points-status');
const original=panel.innerHTML;
let generation=0,stopRole=()=>{},stopYear=()=>{};
async function open(db,user){
  const version=++generation,alive=()=>version===generation;
  stopRole();stopYear();panel.hidden=true;panel.innerHTML=original;
  if(!user||user.isAnonymous){status.textContent='請先以社員帳號登入。';return;}
  const field=n=>panel.querySelector('[data-field="'+n+'"]'),list=n=>panel.querySelector('[data-list="'+n+'"]');
  const section=n=>panel.querySelector('[data-section="'+n+'"]'),action=n=>panel.querySelector('[data-action="'+n+'"]');
  const say=text=>{if(alive())status.textContent=text;};
  const admin=user.uid===window.BGCMemberLabPolicy.ADMIN_UID,key='pilot-point-review-'+user.uid;
  const accounts=db.collection('pilotMemberPoints'),selected=new Set(),edits=new Map(),reasons=new Map(),feedback=new Map();
  const attendance=location.pathname.startsWith('/attendance/'),metric=attendance?'出席次數':'行政點數',column=attendance?'attendanceCount':'balance';
  list('metric').textContent=metric;
  const personLabel=p=>p.name+(p.nick&&p.nick!==p.name?' · '+p.nick:'')+(p.email?' · '+p.email:'');
  let people=[],balances=new Map(),manager=false,draft=null,busy=false,fileVersion=0;
  const getBalance=uid=>balances.get(uid)||{balance:0,attendanceCount:0,revision:0};
  const name=uid=>{const p=people.find(p=>p.uid===uid);return p?personLabel(p):'姓名待匯入';};
  const active=()=>alive()&&manager;
  const shortName=uid=>people.find(p=>p.uid===uid)?.name||'姓名待補';
  const showHistory=historyPanel({db,root:section('history'),active,name:shortName});
  const hasEdits=()=>!!(busy||draft||edits.size);
  yearReset({db,user,root:section('year'),active,hasEdits,reload:refresh,name:shortName,dispose:fn=>stopYear=fn});
  const navigate=view=>{
    const history=view==='history';
    section('adjustments').hidden=history;section('history').hidden=!history;
    for(const button of panel.querySelectorAll('[data-view]')){
      if(button.dataset.view===view)button.setAttribute('aria-current','page');
      else button.removeAttribute('aria-current');
    }
    if(history)showHistory();
  };
  for(const button of panel.querySelectorAll('[data-view]'))button.onclick=()=>{
    if(!active()||busy)return;
    location.hash=button.dataset.view;
    navigate(button.dataset.view);
  };
  function element(tag,text){const e=document.createElement(tag);e.textContent=text;return e;}
  function pending(){
    list('pending').textContent='已勾選 '+selected.size+' 人，待儲存 '+edits.size+' 人';
    action('save').disabled=busy||!!draft||!edits.size;
    for(const save of panel.querySelectorAll('[data-save-row]')){
      save.disabled=busy||!!draft||!edits.has(save.dataset.saveRow);
    }
  }
  function remember(uid,value){
    feedback.delete(uid);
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
      rosterRow(row,p);
      const check=document.createElement('input');check.type='checkbox';check.checked=selected.has(p.uid);check.disabled=locked;
      check.onchange=()=>{if(check.checked)selected.add(p.uid);else selected.delete(p.uid);pending();};
      label.append(check,p.name+(!attendance&&d.enabled===false?'（點數已停用）':''));identity.append(label);
      const description=[p.nick!==p.name?p.nick:'',p.email].filter(Boolean).join(' · ');
      if(description)identity.append(element('small',description));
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
      const tools=element('div',''),reason=element('input',''),button=element('button','儲存'),note=element('small','');
      tools.className='point-save';reason.type='text';reason.disabled=locked;reason.maxLength=200;
      reason.value=reasons.get(p.uid)||'';reason.placeholder='調整事由（必填）';
      reason.setAttribute('aria-label',p.name+' 調整事由');
      reason.oninput=()=>{reasons.set(p.uid,reason.value);note.textContent='';};
      const result=feedback.get(p.uid);
      note.setAttribute('role',result?.error?'alert':'status');note.textContent=result?.text||'';
      button.dataset.saveRow=p.uid;button.className='primary';
      button.setAttribute('aria-label','儲存 '+p.name+' 的點數');
      button.onclick=()=>saveChanges(p.uid);
      tools.append(reason,button,note);row.insertCell().append(tools);
    }
    if(!body.rows.length)body.insertRow().insertCell().textContent='找不到符合的社員。';
    pending();
  }
  async function refresh(){
    const current=await directory(db);
    if(!active())return;
    balances=current.accounts;people=current.people;
    const filter=field('history').value;
    field('history').replaceChildren(new Option('全體社員（新版紀錄）',''),...people.map(p=>new Option(personLabel(p),p.uid)));
    if(current.byId.has(filter))field('history').value=filter;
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
    action(op).onclick=()=>{
      const uid=field('membership').value,why=field('qualification-reason').value.trim();
      if(!uid||!why)return say('請選擇社員並輸入操作事由。');
      if(admin)review([{uid,delta:0}],label+' · '+why,op);
    };
  }
  async function saveChanges(only){
    if(busy||draft||!active()||!edits.size)return;
    const common=field('common-reason').value.trim();
    const changes=Array.from(edits).filter(([uid])=>!only||uid===only);
    if(!changes.length)return;
    const missing=changes.filter(([uid])=>!reasons.get(uid)?.trim()&&!common);
    if(missing.length){
      for(const [uid] of missing)feedback.set(uid,{error:true,text:'請填寫調整事由。'});
      showRows();say('請填寫各列事由，或指定批次調整事由。');
      if(only)Array.from(panel.querySelectorAll('[data-save-row]')).find(b=>b.dataset.saveRow===only)?.previousElementSibling.focus();
      return;
    }
    busy=true;section('manage').inert=true;
    const failures=[],committed=new Set();
    try{
      const id=accounts.doc().id;
      const items=changes.map(([uid,value])=>{
        const d=getBalance(uid),target=valueOf(value);
        return {uid,before:d.balance,version:d.revision,delta:attendance?0:integer(target-d.balance,metric),attendance:attendance?target:d.attendanceCount};
      });
      for(const i of items){
        if(!active())return;
        try{
          const reason=reasons.get(i.uid)?.trim()||common;
          if(i.delta||i.attendance!==getBalance(i.uid).attendanceCount){
            await adjust(db,user.uid,{id,source:attendance?'attendance':'manual',reason},i);
            if(!active())return;
            committed.add(i.uid);
            balances.set(i.uid,{...getBalance(i.uid),balance:i.before+i.delta,attendanceCount:i.attendance,revision:i.version+1});
          }
          edits.delete(i.uid);reasons.delete(i.uid);feedback.set(i.uid,{text:'已儲存'});
        }catch(e){failures.push(name(i.uid));feedback.set(i.uid,{error:true,text:'未儲存，請核對餘額與網路。'});}
      }
      if(!active())return;
      if(!edits.size)field('common-reason').value='';
      say(failures.length?'未儲存 '+failures.join('、')+'。若餘額已變動，請重新整理後再編輯。':'已儲存 '+items.length+' 位社員的'+metric+'。');
    }catch(e){
      say(e.message);if(only)feedback.set(only,{error:true,text:e.message});
    }finally{
      busy=false;
      if(active()){
        section('manage').inert=false;showRows();
        if(committed.size){
          if(!only&&committed.size===changes.length)savedCue(action('save'));
          for(const button of panel.querySelectorAll('[data-save-row]')){
            if(committed.has(button.dataset.saveRow))savedCue(button);
          }
        }
      }
    }
  }
  action('save').onclick=()=>saveChanges();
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
  field('search').oninput=()=>{
    const q=field('search').value.trim().toLowerCase();
    filterRows(list('roster'),p=>personLabel(p).toLowerCase().includes(q),()=>{if(active())showRows();});
  };
  action('refresh').onclick=async()=>{if(edits.size&&!confirm('重新整理會放棄尚未儲存的修改，確定繼續？'))return;
    try{await refresh();edits.clear();reasons.clear();feedback.clear();selected.clear();showRows();say('名單已更新。');}catch(e){say(e.message);}};
  field('file').onchange=()=>{
    const seq=++fileVersion,file=field('file').files[0];list('mapping').replaceChildren();say('');
    if(file)configureImport(file,list('mapping'),people,review,say,()=>alive()&&seq===fileVersion&&admin&&manager).catch(e=>say(e.message));
  };
  try{
    say('正在確認幹部權限…');
    stopRole=watchStaff(db,user,allowed=>{
      if(!alive())return;manager=allowed;panel.hidden=true;section('membership').hidden=!admin||!allowed||attendance;
      if(allowed)refresh().then(()=>{if(alive()&&manager){panel.hidden=false;showReview();navigate(location.hash==='#history'?'history':'edit');say('');}}).catch(()=>say('無法讀取行政點數，請檢查連線與權限。'));
      else say('行政點數目前僅開放幹部與管理員測試。');section('manage').hidden=!allowed;section('import').hidden=!allowed||!admin||attendance;
      if(!allowed){stopYear();reasons.clear();feedback.clear();edits.clear();draft=null;selected.clear();list('history').replaceChildren();}
      else{try{draft=attendance?null:JSON.parse(sessionStorage.getItem(key));}catch{draft=null;}}
      showReview();
    });
  }catch(e){say('無法載入社員點數，請確認登入身分與連線。');}
}
const preview=location.hostname==='127.0.0.1' && window.pointPreview?.db.app.options.projectId==='demo-club-chat'?window.pointPreview:null;
if(preview)open(preview.db,preview.user);else firebase.auth().onAuthStateChanged(user=>open(firebase.firestore(),user));
