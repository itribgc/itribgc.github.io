import {watchStaff} from '../../officer-center/role.mjs';
import {filterRows,rosterRow,stopFilter} from '../../assets/js/club-feedback.mjs?v=d1';

const db=firebase.firestore(), auth=firebase.auth(), access=db.collection('clubAccess');
const admin=window.BGCMemberLabPolicy.ADMIN_UID;
const root=document.querySelector('#membership');
const find=selector=>root.querySelector(selector);
const panel=find('[data-panel]'), list=find('[data-list]'), status=find('[role=status]');
const year=find('[data-year]'), search=find('[data-search]'), filter=find('[data-filter]');
const taipei=new Intl.DateTimeFormat('zh-TW',{timeZone:'Asia/Taipei',dateStyle:'short',timeStyle:'short'});
year.value=new Date(Date.now()+8*3600000).getUTCFullYear();

function node(tag,label){
  const element=document.createElement(tag);
  element.textContent=label;
  return element;
}

async function save(uid,actor,previous,enabled,annual){
  const ref=access.doc(uid), event=ref.collection('events').doc();
  await db.runTransaction(async tx=>{
    const latest=await tx.get(ref);
    if(latest.data()?.event!==previous?.event)throw Error('conflict');
    const data={actor,enabled,year:annual,event:event.id,at:firebase.firestore.FieldValue.serverTimestamp()};
    tx.set(ref,data);
    tx.set(event,data);
  });
}

let version=0, stopRole=()=>{}, stopAccess=()=>{};
function clear(){
  version++;
  stopAccess();
  panel.hidden=true;
  stopFilter(list);
  list.replaceChildren();
  search.value=filter.value='';
  search.oninput=filter.onchange=null;
  status.textContent='此頁限幹部與管理員使用。';
}
auth.onAuthStateChanged(user=>{
  stopRole();
  clear();
  if(!user||user.isAnonymous)return;
  stopRole=watchStaff(db,user,async allowed=>{
    clear();
    if(!allowed)return;
    const token=version;
    const current=()=>version===token&&auth.currentUser?.uid===user.uid;
    status.textContent='正在讀取社員名單…';
    try{
      const [users,books,roles]=await Promise.all([
        db.collection('users').get({source:'server'}),
        db.collection('pilotMemberPoints').get({source:'server'}),
        db.collection('clubRoles').where('active','==',true).get({source:'server'})
      ]);
      if(!current())return;
      const names=new Map(books.docs.map(d=>[d.id,d.data().realName]));
      const officers=new Set(roles.docs.map(d=>d.id));
      const people=new Map(users.docs.map(d=>{
        const {displayName,email}=d.data();
        const name=names.get(d.id)||displayName||email||'姓名待補';
        return [d.id,{uid:d.id,name,email,displayName}];
      }));
      let records=new Map();
      const enabledFor=uid=>uid===admin||records.get(uid)?.enabled!==false;
      const matches=({uid,name,email,displayName})=>
        (!filter.value||filter.value===(enabledFor(uid)?'啟用':'停用'))&&
        [name,email,displayName].join(' ').toLowerCase().includes(search.value.trim().toLowerCase());
      function draw(){
        if(!current())return;
        list.replaceChildren();
        let count=0;
        for(const [uid,person] of people){
          if(!matches(person))continue;
          const {name,email}=person, previous=records.get(uid);
          const enabled=enabledFor(uid);
          const state=enabled?'啟用':'停用';
          count++;
          const role=uid===admin?'管理員':officers.has(uid)?'幹部':'社員';
          const row=document.createElement('article'), info=document.createElement('div');
          info.append(node('strong',name+' · '+role),node('small',email||'無 Email'));
          if(previous){
            const history=document.createElement('details');
            history.append(node('summary',previous.year+' 年 · 異動紀錄'));
            history.ontoggle=async()=>{
              if(!history.open||history.childElementCount>1)return;
              const box=node('div','載入中…');history.append(box);
              try{
                const events=await access.doc(uid).collection('events').orderBy('at','desc').get({source:'server'});
                box.replaceChildren();
                for(const doc of events.docs){
                  const e=doc.data();
                  box.append(node('small',e.year+' 年 · '+(e.enabled?'恢復':'停用')+' · '+taipei.format(e.at.toDate())+' · '+(people.get(e.actor)?.name||'原經辦人')));
                }
              }catch{box.textContent='讀取失敗，請重新整理。';}
            };
            info.append(history);
          }
          row.append(info,node('span',uid===admin?'永久啟用':state));
          if(uid!==admin){
            const action=enabled?'停用':'恢復';
            const button=node('button',action+'訪問');
            button.className=enabled?'off':'on';
            button.setAttribute('aria-label',action+' '+name+' 的訪問權');
            button.onclick=async()=>{
              if(!current()||!year.reportValidity())return;
              const annual=year.valueAsNumber;
              const note=uid===user.uid?'你將立即登出，需由其他幹部或管理員恢復。':officers.has(uid)?'幹部權限也會一併'+action+'。':'';
              if(!confirm(annual+' 年，確定立即'+action+'「'+name+'」（'+(email||'無 Email')+'）的網站訪問權？'+note))return;
              button.disabled=true;
              try{
                await save(uid,user.uid,previous,!enabled,annual);
                if(current())status.textContent='已'+action+' '+name+' 的網站訪問權。';
              }catch(error){
                if(current())status.textContent=error.message==='conflict'?'狀態已被其他幹部修改，請重新確認。':'儲存失敗，請確認連線及管理權限。';
              }finally{button.disabled=false;}
            };
            row.append(button);
          }
          list.append(rosterRow(row,person));
        }
        find('[data-count]').textContent='顯示 '+count+' 人，共 '+people.size+' 人';
      }
      search.oninput=filter.onchange=()=>filterRows(list,matches,draw);
      stopAccess=access.onSnapshot({includeMetadataChanges:true},snapshot=>{
        if(!current()||snapshot.metadata.fromCache||snapshot.metadata.hasPendingWrites)return;
        records=new Map(snapshot.docs.map(d=>[d.id,d.data()]));
        if(panel.hidden)status.textContent='';
        panel.hidden=false;
        draw();
      },()=>{if(current())clear();});
    }catch{if(current())status.textContent='無法載入社員名單，請確認權限及連線。';}
  });
});
