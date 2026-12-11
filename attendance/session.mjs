import {seatTesters} from '../meetings/config.mjs';
import {watchAttendance} from './access.mjs';
import {recordAttendance} from './record.mjs';

const root=document.querySelector('#attendance-session'),manage=root.dataset.mode==='staff';
const el=name=>root.querySelector('[data-'+name+']');
const form=el('form'),select=el('sessions'),detail=el('detail');
const db=firebase.firestore(),sessions=db.collection('attendanceSessions');
const localTime=ts=>new Date(ts.toMillis()+8*3600000).toISOString().slice(0,16);
const stamp=ts=>ts.toDate().toLocaleString('zh-TW',{timeZone:'Asia/Taipei'});
const node=(tag,text)=>{const element=document.createElement(tag);element.textContent=text;return element;};
const message=e=>e.code==='permission-denied'?'無法執行，請確認已完成社員 ID 設定、在本場名單內且仍在簽到時段。':e.message;
let stop=()=>{},generation=0;
firebase.auth().onAuthStateChanged(user=>{
  stop();
  stop=watchAttendance(db,user,(allowed,staff)=>{
    const version=++generation,alive=()=>generation===version;
    el('content').hidden=true;el('setup').hidden=true;detail.replaceChildren();el('people').replaceChildren();
    if(!allowed || manage&&!staff){el('status').textContent=user?'此功能目前僅開放給具資格的測試帳號。':'請先登入。';return;}
    el('status').textContent='正在載入例會簽到…';
    let roster=new Map(),entries=new Map(),editing=null,loadVersion=0,pageVersion=0,newId=sessions.doc().id;
    const say=text=>{if(alive())el('status').textContent=text;};
    function edit(entry) {
      editing=entry;form.reset();newId=sessions.doc().id;
      form.elements.title.value=entry?.title||'';
      form.elements.reward.value=entry?.reward||0;form.elements.reward.disabled=!!entry;
      if(entry){form.elements.start.value=localTime(entry.start);form.elements.end.value=localTime(entry.end);}
      el('save').textContent=entry?'儲存場次設定':'建立簽到場次';
      const list=el('people');list.replaceChildren();
      for(const [uid,name] of roster){
        const label=document.createElement('label'),box=document.createElement('input');
        box.type='checkbox';box.name='eligible';box.value=uid;box.checked=entry?.eligible.includes(uid)||false;
        label.append(box,name);list.append(label);
      }
    }
    async function load(chosen=select.value){
      const ticket=++loadVersion;
      const query=manage?sessions:sessions.where('eligible','array-contains',user.uid);
      const snapshot=await query.get({source:'server'});
      if(!alive()||ticket!==loadVersion)return;
      const sorted=snapshot.docs.map(d=>({id:d.id,...d.data()})).sort((a,b)=>b.start.toMillis()-a.start.toMillis());
      entries=new Map(sorted.map(s=>[s.id,s]));
      select.replaceChildren(...sorted.map(s=>new Option(s.title+' · '+stamp(s.start),s.id)));
      if(entries.has(chosen))select.value=chosen;
      await show();
    }
    function button(label,run){
      const b=node('button',label);b.type='button';b.onclick=async()=>{b.disabled=true;try{await run();}catch(e){say(message(e));}finally{b.disabled=false;}};return b;
    }
    async function show(){
      const ticket=++pageVersion,s=entries.get(select.value);detail.replaceChildren();
      if(!s){detail.textContent=manage?'尚未建立例會簽到。':'目前沒有列入你名下的簽到場次。';return;}
      const ref=sessions.doc(s.id).collection('checkins');
      const records=manage?await ref.get({source:'server'}):await ref.doc(user.uid).get({source:'server'});
      if(!alive()||ticket!==pageVersion)return;
      detail.append(node('p',stamp(s.start)+' ～ '+stamp(s.end)+'（臺灣時間） · 簽到獎勵 '+s.reward+' 點'));
      if(!manage){
        if(records.exists){detail.append(node('strong','已簽到 · '+stamp(records.data().at)));return;}
        const now=Date.now();
        if(now<s.start.toMillis()||now>=s.end.toMillis())detail.append(node('p',now<s.start.toMillis()?'尚未開放簽到':'簽到已截止'));
        else detail.append(button('本人簽到',async()=>{const done=await recordAttendance(db,s.id,user.uid,user.uid);say(done?'簽到成功，已計入出席。':'你已完成這場簽到。');if(alive())await show();}));
        detail.append(button('更新簽到狀態',()=>load(s.id)));return;
      }
      const signed=new Map(records.docs.map(d=>[d.id,d.data()]));
      const ids=[...new Set([...s.eligible,...signed.keys()])];
      detail.append(button('編輯本場設定',()=>{edit(s);el('setup').hidden=false;form.scrollIntoView({block:'start'});}),button('更新名單',()=>load(s.id)),
        node('p','已簽到 '+signed.size+' 人 · 待簽到 '+ids.filter(id=>!signed.has(id)).length+' 人'));
      const search=document.createElement('input'),label=node('label','搜尋社員'),list=document.createElement('ul');search.type='search';label.append(search);
      function draw(){
        list.replaceChildren();
        for(const uid of ids){
          const name=roster.get(uid)||'已離開社員',receipt=signed.get(uid);
          if(!name.toLowerCase().includes(search.value.trim().toLowerCase()))continue;
          const li=document.createElement('li');li.className='attendance-person';
          li.append(node('span',name+'　'+(receipt?'已簽到 · '+stamp(receipt.at)+' · '+receipt.reason:'未簽到')));
          if(!receipt)li.append(button('補簽',async()=>{
            const reason=prompt('請填寫 '+name+' 的補簽原因（最多 190 字）')?.trim();
            if(!reason)return;if(reason.length>190)throw Error('請將原因縮短到 190 字。');
            const done=await recordAttendance(db,s.id,uid,user.uid,'幹部補簽：'+reason);say(done?'已補簽並記錄原因。':'此社員已簽到。');if(alive())await show();
          }));
          list.append(li);
        }
      }
      search.oninput=draw;draw();detail.append(label,list,button('匯出本場 CSV',()=>{
        const csvField=v=>{let t=String(v);if(/^[=+@\-\t\r]/.test(t))t="'"+t;return '"'+t.replaceAll('"','""')+'"';};
        const rows=[['例會','社員','狀態','簽到時間','操作者','原因'],...ids.map(id=>{const r=signed.get(id);return [s.title,roster.get(id)||'已離開社員',r?'已簽到':'未簽到',r?stamp(r.at):'',r?roster.get(r.actor)||'幹部':'',r?.reason||''];})];
        const url=URL.createObjectURL(new Blob(['\uFEFF',rows.map(row=>row.map(csvField).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'}));
        const link=document.createElement('a');link.href=url;link.download=s.title+'-簽到.csv';link.click();setTimeout(()=>URL.revokeObjectURL(url),10000);
      }));
    }
    select.onchange=()=>show().catch(e=>say(message(e)));
    el('new').onclick=()=>{edit(null);say('正在填寫新場次。');};
    form.onsubmit=async e=>{
      e.preventDefault();if(!manage||!alive()||el('save').disabled)return;
      el('save').disabled=true;
      try{
        const previous=editing,ref=sessions.doc(previous?.id||newId);
        const values=new FormData(form),parse=k=>firebase.firestore.Timestamp.fromDate(new Date(values.get(k)+':00+08:00'));
        const title=values.get('title').trim(),eligible=values.getAll('eligible'),start=parse('start'),end=parse('end');
        const reward=previous?.reward??Number(values.get('reward'));
        if(!title||!eligible.length||end.toMillis()<=start.toMillis()||!Number.isSafeInteger(reward)||reward<0)throw Error('請填寫例會名稱、至少勾選一位社員、設定有效起訖時間及非負整數獎勵。');
        await db.runTransaction(async tx=>{
          const snap=await tx.get(ref);
          if(previous?!snap.exists||!snap.data().updatedAt.isEqual(previous.updatedAt):snap.exists)throw Error('場次已變動，請更新名單後重新編輯。');
          tx.set(ref,{title,eligible,start,end,reward,updatedBy:user.uid,updatedAt:firebase.firestore.FieldValue.serverTimestamp()});
        });
        if(!alive())return;await load(ref.id);edit(entries.get(ref.id));say('已儲存簽到場次。');
      }catch(err){say(message(err));}finally{if(alive())el('save').disabled=false;}
    };
    async function init(){
      if(manage){
        const [users,points,roles]=await Promise.all([
          db.collection('users').get({source:'server'}),db.collection('pilotMemberPoints').get({source:'server'}),
          db.collection('clubRoles').where('active','==',true).get({source:'server'})
        ]);
        const pilot=new Set([window.BGCMemberLabPolicy.ADMIN_UID,...Object.keys(seatTesters),...roles.docs.map(d=>d.id)]);
        if(!alive())return;
        const names=new Map(points.docs.map(d=>[d.id,d.data().realName]));
        roster=new Map(users.docs.filter(d=>pilot.has(d.id)).map(d=>[d.id,[names.get(d.id)||d.data().displayName||'姓名待匯入',d.data().email].filter(Boolean).join(' · ')]).sort((a,b)=>a[1].localeCompare(b[1],'zh-Hant')));
        for(const [uid,label] of Object.entries(seatTesters)){
          if(!roster.has(uid))roster.set(uid,label+'（簽到前請先登入並設定社員 ID）');
        }
        edit(null);el('setup').hidden=true;el('new').hidden=true;
      }
      await load('');if(alive()){el('content').hidden=false;say('');}
    }
    init().catch(e=>say(message(e)));
  });
});
