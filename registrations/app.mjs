import {time,registrations,directory} from './reports.mjs?v=survey1';
import {node,block,link,managementTabs,meetingInfo,roundUrl,paths} from './round-ui.mjs';
import {watchAttendance} from '../attendance/access.mjs';

const root=document.querySelector('#club-rounds'),view=root.dataset.view;
const el=key=>root.querySelector('[data-'+key+']');
const db=firebase.firestore(),rounds=db.collection('clubMeetingRounds'),jobs=db.collection('clubMeetingJobs');
const staffView=['admin','publish','overview','history'].includes(view);
const body=el('body'),detail=el('detail'),selector=el('round'),form=el('publish');
const totals=document.querySelector('#attendance-totals');
const stamp=()=>firebase.firestore.FieldValue.serverTimestamp();
const empty=()=>{};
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
    function button(title,work){
      const b=node('button',title);
      b.type='button';
      b.onclick=async()=>{
        if(busy||!alive()||!b.isConnected)return;
        busy=true;b.disabled=true;
        try{await work();}catch(err){fail(err);}finally{busy=false;b.disabled=false;}
      };
      return b;
    }
    async function member(r,ref,active,readPeople){
      const {surveyForm,showResponse}=await import('./survey-form.mjs');
      const [people,a]=await Promise.all([readPeople(),ref.collection('arrivals').doc(user.uid).get({source:'server'})]);
      if(!active())return;
      const p=people[0];
      const personal=meetingInfo(detail,r,{p,a:a.data()});
      if(p){
        showResponse(personal,p);
        personal.append(node('small','最後修改時間 '+time(p.modified)+'（臺灣時間）'));
        const links=node('div','','round-controls');
        if(r.state==='closed'&&r.seatingId)links.append(link('前往本場例會選位','/meetings/?id='+encodeURIComponent(r.seatingId)));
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
          try{await parts.doc(user.uid).set({...data,at:stamp()});}
          catch(err){throw Error(error(err));}
          if(!active())return;
          const result=p?'已更新報名資料。':'報名成功，已列入本場參與名單。';
          say(result);
          try{await show();}
          catch(err){say(result+' 目前無法重新讀取，請按「更新場次」。');}
        }finally{busy=false;}
      });
      const registration=block(detail,p?'管理本場報名':'填寫報名資料');
      if(p){
        const details=node('details');
        details.append(node('summary','修改報名與開桌意願'),survey);
        registration.append(details,button('取消本場報名',async()=>{
          if(confirm('確定取消本場報名？')){
            await parts.doc(user.uid).delete();
            if(active()){say('已取消本場報名。');await show();}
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
      if(view==='member')return member(r,ref,active,readPeople);
      const info=meetingInfo(detail,r);
      if(view==='overview'){
        const {watchBoard}=await import('../attendance/board.mjs');
        if(!active())return;
        stopRoster=watchBoard(ctx);
      }else{
        const [entries,{results}]=await Promise.all([readPeople(),import('./results.mjs')]);
        if(!active())return;
        if(view==='admin'){
          const {adminTools}=await import('./manage.mjs');
          if(!active())return;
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
        if(fresh.state!==r.state||fresh.reward!==r.reward||fresh.seatingId!==r.seatingId){
          Object.assign(r,fresh);
          show().catch(fail);
        }
      },err=>{if(active()){if(err.code==='permission-denied')detail.replaceChildren();fail(err);}});
      stopRoster=()=>{unwatch();stopLive();};
    }
    async function refresh(wanted=selector.value){
      const ticket=++listVersion;
      const query=view==='history'?rounds.where('state','==','archived'):
        view==='member'?rounds.where('state','in',['open','closed','settling']):
        view==='overview'?rounds.where('state','in',['open','closed','settling','archived']):rounds;
      const [snapshot,profiles,latest]=await Promise.all([
        query.get({source:'server'}),staffView?readMembers():null,
        view==='overview'&&!wanted?db.collection('clubMeetingState').doc('current').get({source:'server'}):null
      ]);
      if(!alive()||ticket!==listVersion)return;
      if(profiles)members=profiles;
      items=snapshot.docs.map(d=>({id:d.id,...d.data()})).sort((a,b)=>b.starts.toMillis()-a.starts.toMillis());
      selector.replaceChildren(...items.map(r=>new Option(r.title+' · '+time(r.starts),r.id)));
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
        const {publication}=await import('./manage.mjs');
        if(alive())publication(common);
      }else if(view==='checkin'){
        const {watchCheckin}=await import('../attendance/checkin.mjs');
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
