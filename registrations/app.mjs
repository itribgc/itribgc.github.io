import {time,registrations,directory} from './reports.mjs?v=tw2';
import {registrationWrite,sameEntry,guestApproved} from './guest.mjs?v=g1';
import {node,block,link,managementTabs,meetingInfo,updateMeetingInfo,roundUrl,paths} from './round-ui.mjs?v=edit1';
import {watchAttendance} from '../attendance/access.mjs';

const root=document.querySelector('#club-rounds'),view=root.dataset.view;
const el=key=>root.querySelector('[data-'+key+']');
const db=firebase.firestore(),rounds=db.collection('clubMeetingRounds'),jobs=db.collection('clubMeetingJobs');
const staffView=['admin','publish','overview','history'].includes(view);
const body=el('body'),detail=el('detail'),selector=el('round'),form=el('publish');
const totals=document.querySelector('#attendance-totals');
const stamp=()=>firebase.firestore.FieldValue.serverTimestamp();
const empty=()=>{};
const roundLabel=r=>(r.state==='cancelled'?'已取消 · ':'')+r.title+' · '+(r.starts?time(r.starts):'報名截止 '+time(r.deadline));
const error=err=>err.code==='permission-denied'?'操作未完成，請確認場次、時段與帳號權限後更新畫面。':err.message;
let generation=0,stopRole=empty,stopView=empty;
function reset(){
  ++generation;stopView();stopView=empty;
  body.hidden=true;
  detail.replaceChildren();selector?.replaceChildren();form?.reset();
  body.querySelector('.round-tabs')?.remove();
  if(totals){totals.hidden=true;totals.open=false;}
  el('status').classList.remove('form-error');
  el('status').textContent='正在確認例會權限…';
}
firebase.auth().onAuthStateChanged(user=>{
  stopRole();reset();
  stopRole=watchAttendance(db,user,(allowed,staff)=>{
    reset();
    const version=generation,alive=()=>version===generation&&firebase.auth().currentUser?.uid===user?.uid;
    function say(text,failed=false){
      if(!alive())return;
      const status=el('status');
      status.textContent=text;status.classList.toggle('form-error',failed);
      if(text)status.scrollIntoView({block:'nearest'});
    }
    if(!allowed||(staffView&&!staff)){
      say(user?'此功能目前僅供具資格的測試帳號。':'請先登入社員帳號。');return;
    }
    const readMembers=()=>directory(db,window.BGCMemberLabPolicy.ADMIN_UID);
    let members=new Map(),items=[],busy=false,sequence=0,listVersion=0,stopRoster=empty;
    const fail=err=>say(error(err),true);
    const common={user,db,rounds,jobs,detail,say,error,form,active:alive};
    stopView=()=>{stopRoster();if(totals)totals.ontoggle=null;};
    function button(title,work,submitForm){
      const b=node('button',title);
      b.type=submitForm?'submit':'button';
      const run=async()=>{
        if(busy||!alive()||!b.isConnected)return;
        busy=true;b.disabled=true;
        try{await work();}catch(err){fail(err);}finally{busy=false;b.disabled=false;}
      };
      if(submitForm)submitForm.onsubmit=event=>{event.preventDefault();run();};
      else b.onclick=run;
      return b;
    }
    async function member(r,ref,active,reload){
      const readPeople=()=>registrations(firebase.app().options.projectId,user,r.id,false);
      const {surveyForm,showResponse}=await import('./survey-form.mjs?v=tw2');
      const [people,a]=await Promise.all([readPeople(),ref.collection('arrivals').doc(user.uid).get({source:'server'})]);
      if(!active())return;
      const p=people[0];
      const personal=meetingInfo(detail,r,{p,a:a.data()});
      if(p){
        showResponse(personal,p);
        if(p.guest)personal.append(node('small',guestApproved(p)?'開放選位後，先替自己選位，畫面會自動切換，讓你繼續替朋友選位。':
          p.guestDecision?.status==='rejected'?'這次只保留你的報名，沒有朋友名額。':
          p.guestName?'等待幹部審核，核准後才會增加一個名額。':'你的報名已保留，請展開「修改報名與開桌意願」補填朋友姓名。'));
        personal.append(node('small','最後修改時間 '+time(p.modified)+'（臺灣時間）'));
        const links=node('div','','round-controls');
        if(!a.exists)links.append(link('查看最新例會簽到',paths.checkin));
        personal.append(links);
      }
      if(r.state!=='open'||Date.now()>=r.deadline.toMillis())return;
      const parts=ref.collection('participants');
      const survey=surveyForm(p,async data=>{
        if(busy||!active())throw Error('場次正在更新，請稍後再試。');
        if(Date.now()>=r.deadline.toMillis())throw Error('本場報名已截止，無法再修改。');
        busy=true;
        try{
          try{await db.runTransaction(async tx=>{
            const entry=parts.doc(user.uid),old=(await tx.get(entry)).data();
            if(!active()||!sameEntry(old,p))throw Error('報名資料已變更，請重新載入後再確認。');
            tx.set(entry,registrationWrite(data,old,stamp()));
          });}
          catch(err){throw Error(error(err));}
          if(!active())return;
          const result=p?'已更新報名資料。':'報名成功，已列入本場參與名單。';
          say(result);
          reload();
        }finally{busy=false;}
      },{db,staff,active});
      const registration=block(detail,p?'管理本場報名':'填寫報名資料');
      if(p){
        const details=node('details');
        details.append(node('summary','修改報名與開桌意願'),survey);
        registration.append(details,button('取消本場報名',async()=>{
          if(confirm('確定取消本場報名？')){
            await parts.doc(user.uid).delete();
            if(active()){say('已取消本場報名。');reload();}
          }
        }));
      }else registration.append(survey);
    }
    async function show(){
      stopRoster();stopRoster=empty;
      const seq=++sequence,r=items.find(r=>r.id===selector.value);
      detail.replaceChildren();
      if(!r){detail.textContent='目前沒有可顯示的例會。';return;}
      const active=()=>alive()&&seq===sequence;
      const ref=rounds.doc(r.id);
      const readPeople=()=>registrations(firebase.app().options.projectId,user,r.id,staffView);
      const ctx={...common,r,ref,members,active,readMembers,readPeople,refresh,button};
      const info=meetingInfo(detail,r);
      let syncEditor=empty;
      if(view==='overview'){
        const {watchBoard}=await import('../attendance/board.mjs?v=plan1');
        if(!active())return;
        stopRoster=watchBoard(ctx);
      }else{
        const [entries,{results}]=await Promise.all([readPeople(),import('./results.mjs?v=tw2')]);
        if(!active())return;
        if(view==='admin'){
          const {adminTools,registrationEditor}=await import('./manage.mjs?v=edit1');
          if(!active())return;
          syncEditor=registrationEditor(ctx,info);
          adminTools(ctx);
        }
        stopRoster=results(ctx,entries);
      }
      const stopLive=stopRoster;
      // A scheduled round may open, close or finish settling while this screen
      // stays open. Rebuild only when this round's server version has changed.
      const unwatch=ref.onSnapshot({includeMetadataChanges:true},snap=>{
        if(!active()||snap.metadata.fromCache||snap.metadata.hasPendingWrites||!snap.exists)return;
        const fresh=snap.data();
        if(fresh.deletedAt&&view==='admin'){
          stopRoster();++sequence;detail.replaceChildren();
          refresh('').catch(fail);return;
        }
        if(fresh.state!==r.state||fresh.reward!==r.reward||fresh.seatingId!==r.seatingId||
            fresh.starts?.toMillis()!==r.starts?.toMillis()||!!fresh.deletedAt!==!!r.deletedAt){
          Object.assign(r,fresh);
          selector.selectedOptions[0].textContent=roundLabel(r);
          show().catch(fail);
        }else if(fresh.title!==r.title||!r.deadline.isEqual(fresh.deadline)){
          Object.assign(r,fresh);
          selector.selectedOptions[0].textContent=roundLabel(r);
          updateMeetingInfo(info,r);
          syncEditor();
        }
      },err=>{if(active()){if(err.code==='permission-denied')detail.replaceChildren();fail(err);}});
      stopRoster=()=>{unwatch();stopLive();};
    }
    async function refresh(wanted=selector.value){
      const ticket=++listVersion;
      const query=view==='history'?rounds.where('state','==','archived'):
        view==='overview'?rounds.where('state','in',['open','closed','settling','archived','cancelled']):rounds;
      const [snapshot,profiles,latest]=await Promise.all([
        query.get({source:'server'}),staffView?readMembers():null,
        view==='overview'&&!wanted?db.collection('clubMeetingState').doc('current').get({source:'server'}):null
      ]);
      if(!alive()||ticket!==listVersion)return;
      if(profiles)members=profiles;
      items=snapshot.docs.map(d=>({id:d.id,...d.data()}))
        .filter(r=>view==='admin'?!r.deletedAt:r.state!=='cancelled'||r.retainedAttendance).sort((a,b)=>(b.starts??b.deadline).toMillis()-(a.starts??a.deadline).toMillis());
      selector.replaceChildren(...items.map(r=>new Option(roundLabel(r),r.id)));
      const target=wanted||latest?.data()?.sid;
      if(items.some(r=>r.id===target))selector.value=target;
      else if(wanted&&wanted===new URLSearchParams(location.search).get('id')){
        stopRoster();++sequence;
        selector.selectedIndex=-1;
        detail.textContent='指定的例會目前無法使用，請從選單查看其他例會。';return;
      }
      await show();
    }
    async function start(){
      say('');
      if(view==='admin'||view==='publish')managementTabs(body,view);
      if(view==='publish'){
        const {publication}=await import('./manage.mjs?v=edit1');
        if(alive())publication(common);
      }else if(view==='member'){
        const {watchRegistration}=await import('./current.mjs?v=edit1');
        if(alive())stopRoster=watchRegistration(common,member);
      }else if(view==='checkin'){
        const {watchCheckin}=await import('../attendance/checkin.mjs?v=plan1');
        if(alive())stopRoster=watchCheckin(common);
      }else{
        selector.onchange=()=>{say('');show().catch(fail);};
        el('refresh').onclick=()=>{say('');refresh().catch(fail);};
        if(totals&&staff){
          totals.hidden=false;
          totals.ontoggle=()=>{
            if(totals.open&&alive())import('../points/app.mjs').catch(fail);
          };
        }
        const id=new URLSearchParams(location.search).get('id')||'';
        await refresh(id);
      }
      if(alive())body.hidden=false;
    }
    start().catch(err=>{
      if(alive()){
        fail(err);
        if(selector)body.hidden=false;
      }
    });
  });
});
