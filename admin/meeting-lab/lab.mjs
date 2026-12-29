import {openWorkspace} from './workspace.mjs?v=1';
import {members,offers,approved,phase,isFinal,boundary} from './state.mjs?v=1';
import {shell,setup,heading,picker,editActors,responseActions,publication,peoplePage,plan,waiting,time,parse} from './views.mjs?v=1';
import {surveyForm,showResponse} from '../../registrations/survey-form.mjs?v=lab1';
import {guestKey,guestApproved,guestStatus} from '../../registrations/guest.mjs?v=g1';
import {seatBoard} from '../../meetings/board-view.mjs?v=lab1';
import {seatFeedback} from '../../meetings/seat-motion.mjs?v=glow1';
import {tapToRelease} from '../../meetings/seat-hold.mjs?v=lab1';
import {guestList} from '../../meetings/guest-seats.mjs?v=lab1';
import {openBooks} from '../../meetings/game-view.mjs?v=d1';
import {listedNames,filterTitles,choices} from '../../meetings/library.mjs?v=tw2';
import {mountPlanner} from '../../meetings/table-planner.mjs?v=lab1';

const catalog={
 local:true,
 records:async()=>new Map(),
 search:async(query='',extra=[])=>filterTitles(choices([...extra,...listedNames]),query)
};
const covers=new Map();
const eligible=(s,uid)=>guestApproved(s.entries[uid]);
const nextFriend=(s,uid)=>eligible(s,uid)&&!!s.meeting?.places[uid]&&!s.meeting.places[guestKey(uid)];
const firstTab=s=>!s||s.state==='open'?'signup':s.state==='pending'?'people':s.meeting?.pilotSeats?'seats':'plan';

export async function mount(root,{owner,signal,active,readStock}){
 const store=await openWorkspace(owner,signal,active);
 const reference={titles:async()=>({titles:listedNames,overrides:new Set()}),stock:readStock};
 let s=await store.read(),tab=firstTab(s),uid,friend=false;
 if(!active())return;
 root.dataset.open='true';
 root.innerHTML=shell();
 const q=selector=>root.querySelector(selector),work=q('[data-lab-work]'),notice=q('[data-lab-status]');
 const effects=seatFeedback(work);
 let timer,planner,closeBook,dirty=false,busy=false,reading=false,again=false,displayed;
 const locked=()=>busy||planner?.state.busy||!active();
 const editing=()=>dirty||planner?.state.dirty;
 const confirmChange=()=>!editing()||confirm('本頁還有未儲存的測試內容，確定放棄變更？');
 function say(text='',bad=false){
  if(!active())return;
  notice.textContent=text;notice.classList.toggle('lab-error',bad);
  if(bad&&notice.getBoundingClientRect().top<80)notice.scrollIntoView({block:'center'});
 }
 function scheduleRefresh(){
  clearTimeout(timer);
  const at=s&&boundary(s);
  if(at)timer=setTimeout(()=>refresh(),Math.max(30,Math.min(at-Date.now()+35,2147000000)));
 }
 function drawSignup(slot){
  if(s.state==='pending'||!s.people.length){
   slot.innerHTML='<div class="lab-stack">'+(s.state==='pending'?'<p>預計 '+time(s.opens)+' 開放報名。</p>'+publication(s):'<p>請先新增虛擬社員。</p>')+editActors(s)+'</div>';
   return;
  }
  const person=s.entries[uid],canSign=s.state==='open';
  slot.innerHTML=picker(s,uid)+editActors(s)+'<div id="club-rounds" data-view="member">'+
   (person?'<div class="lab-receipt"><strong>已報名</strong><div data-last></div></div>':'')+
   (!canSign?'<p>報名已截止。'+(person?'':'這位虛擬社員沒有報名。')+'</p>':person?
    '<details class="lab-options"><summary>修改報名與開桌意願</summary><div data-form></div></details>':
    '<div data-form></div>')+'</div>'+responseActions(s,uid);
  if(person)showResponse(q('[data-last]'),person);
  if(!canSign)return;
  const form=surveyForm(person,async data=>{
   await change({type:'register',uid,data},'已儲存這位虛擬社員的報名。可切換身分繼續填寫，或前往名單審核。');
  },{reference,staff:true,active:()=>form.isConnected&&active()});
  q('[data-form]').append(form);
 }
 function drawPlan(slot){
  slot.innerHTML=plan(s);
  const mountAt=q('[data-planner]');
  if(!mountAt)return;
  const original=s;
  planner=mountPlanner({
   slot:mountAt,meeting:s.meeting,people:members(s),offers:offers(s),cards:[],covers,guests:approved(s),
   syncCovers(){},
   localPlan:{catalog,commit:async ops=>{
    try{return await store.update({type:'plan',ops},original);}
    finally{queueMicrotask(()=>{if(again&&active())setTimeout(flush,0);});}
   }},
   done(value,weekly,message){
    if(!active()||!mountAt.isConnected)return;
    s=value;draw();say(message);
    const form=q('[data-lab-form="schedule"]');
    if(form)form.scrollIntoView({block:'nearest'});
   },
   reload:()=>refresh(true)
  });
 }
 function drawSeats(slot){
  if(!['開放選位','桌次預覽中'].includes(displayed)){
   effects.clear();slot.innerHTML=waiting(s);return;
  }
  const m=s.meeting,person=s.entries[uid],names=new Map();
  if(eligible(s,uid))names.set(guestKey(uid),person.guestName);
  else friend=false;
  const note=person?.guest&&!names.size?'攜伴申請'+guestStatus(person)+'，目前只能替本人選位。':'';
  const view=seatBoard(m,{admin:uid,actor:friend?guestKey(uid):uid,guests:guestList({names,note}),
    cards:[],covers,phase:displayed,effects:true});
  slot.innerHTML=picker(s,uid)+'<div id="meeting-app" data-page="seat"><p class="lab-sub">'+
   (displayed==='桌次預覽中'?'目前僅供預覽，將於 '+time(m.opens)+' 開放選位。':'開放選位中 · '+time(m.when)+' 例會開始')+
   '</p>'+view+'</div>';
  q('#meeting-app .lab-sub').after(notice);
  effects.draw(m,displayed==='開放選位');
 }
 function draw(){
  if(!active())return;
  closeBook?.();closeBook=null;
  const keepGuide=!!q('#table-guide')?.open;
  if(work.contains(notice))work.before(notice);
  planner=null;dirty=false;displayed=s&&phase(s);
  if(tab!=='seats')effects.clear();
  scheduleRefresh();
  if(!s){work.innerHTML=setup();return;}
  if(!s.people.some(p=>p.uid===uid)){
   uid=s.people.find(p=>!s.meeting||s.entries[p.uid])?.uid??s.people[0]?.uid;
   friend=nextFriend(s,uid);
  }
  work.innerHTML=heading(s,tab);
  const slot=q('[data-lab-panel]');
  if(tab==='signup')drawSignup(slot);
  if(tab==='people'){
   slot.innerHTML=peoplePage(s);
   for(const line of slot.querySelectorAll('[data-lab-response]'))showResponse(line,s.entries[line.dataset.labResponse]);
  }
  if(tab==='plan')drawPlan(slot);
  if(tab==='seats')drawSeats(slot);
  if(keepGuide&&q('#table-guide'))q('#table-guide').open=true;
 }
 function focusTabs(){
  const tabs=q('.lab-tabs');
  if(tabs&&tabs.getBoundingClientRect().top<0)tabs.scrollIntoView({block:'start'});
 }
 async function refresh(force=false){
  if(!active())return;
  if(reading||locked()){again=true;return;}
  reading=true;
  const before=s;
  try{
   const value=await store.read();
   if(!active())return;
   if(locked()||s!==before){again=true;return;}
   const same=s?.id===value?.id;
   if(!force&&same&&s?.rev===value?.rev&&displayed===(value&&phase(value))){scheduleRefresh();return;}
   if(!force&&editing()&&same&&s?.state===value?.state){
    say('其他分頁有更新。已保留你在這頁的輸入，請記下內容後按「更新測試資料」。',true);
    return;
   }
   s=value;
   if(!same){tab=firstTab(s);friend=false;uid=undefined;}
   const error=!force&&same&&notice.classList.contains('lab-error')&&notice.textContent;
   draw();say(error||(force?'測試資料已更新。':!value?'其他分頁已清除本場測試。':'已同步本機測試資料。'),!!error);
  }catch{say('無法載入本機測試資料，請重新整理。',true);}
  finally{reading=false;flush();}
 }
 function flush(){
  if(again&&!locked()&&!reading){again=false;refresh();}
 }
 async function change(command,text,nextTab){
  if(locked())return;
  busy=true;work.inert=true;
  try{
   const value=await store.update(command,s);
   if(!active())return;
   s=value;
   if(nextTab)tab=nextTab;
   if(command.type==='new'||!s){uid=undefined;tab=firstTab(s);}
   if(command.type==='add')uid=s.people.at(-1).uid;
   if(command.type==='seat'){
    effects.chosen();
    friend=command.guest;
    if(!friend&&nextFriend(s,uid)){
     friend=true;text='本人已入座。已切換到朋友，請繼續替朋友選位。';
    }
   }else friend=!!s&&tab==='seats'&&nextFriend(s,uid);
   draw();say(text);
   if(command.type==='add'||command.type==='remove')q('.lab-actors')?.setAttribute('open','');
   if(nextTab||['register','new','clear'].includes(command.type))focusTabs();
  }catch(error){
   if(error.stale||command.type==='seat')again=true;
   say(error.message,true);
   throw error;
  }finally{
   work.inert=false;busy=false;flush();
  }
 }
 const send=(...args)=>change(...args).catch(()=>{});
 function seat(target,auto,proxy=friend,expected){
  if(locked()||tab!=='seats'||!s?.meeting)return;
  const previous=expected||s.meeting.places[proxy?guestKey(uid):uid];
  change({type:'seat',uid,guest:proxy,expected:previous,target,auto},
   target||auto?'已選好座位。':'已取消座位，報名仍保留。').catch(error=>{
    if(error.code==='seat-unavailable')effects.conflict(auto||target?.table,target?.seat);
   });
 }
 function navigate(dest,player){
  if(!confirmChange())return;
  tab=dest;
  if(player)uid=player;
  if(tab==='seats'&&!s.entries[uid])uid=members(s)[0]?.uid;
  friend=tab==='seats'&&nextFriend(s,uid);
  draw();say();focusTabs();
 }
 function click(event){
  const b=event.target.closest('button');
  if(!b||b.disabled||locked()||!work.contains(b)||b.hasAttribute('data-release'))return;
  const {lab,labTab,player,rider,auto,table,seat:number,action}=b.dataset;
  if(labTab){if(labTab!==tab)navigate(labTab);return;}
  if(tab==='seats'&&s?.meeting){
   if(rider){friend=rider==='guest';draw();say();return;}
   if(auto||number||action==='cancel'){seat(number?{table,seat:number}:null,auto);return;}
   if(b.hasAttribute('data-rulebook')){
    const t=s.meeting.tables[Number(b.closest('[data-rack]').dataset.rack)];
    closeBook?.();closeBook=openBooks(b,t.games,covers,text=>say(text,true));return;
   }
  }
  if(!lab)return;
  if(lab==='people'||lab==='plan')return navigate(lab);
  if(lab==='act')return navigate('signup',player);
  if(lab==='refresh'){if(confirmChange())refresh(true);return;}
  if(lab==='example'){
   const now=Date.now();
   return send({type:'new',example:true,name:'週三桌遊夜 · 範例',opens:now,deadline:now+3600000},'已載入範例。試玩員 01 還沒報名。');
  }
  if(lab==='clear'){
   if(confirm('清除本機這場測試、所有虛擬人與座位？正式例會不受影響。'))send({type:'clear'},'已清除本場測試。');
   return;
  }
  if(lab==='cancel'){
   if(confirm('確定取消這場測試並停止報名與選位？本機資料會保留供檢視。'))send({type:'cancel'},'本場測試已取消。','plan');
   return;
  }
  if(!confirmChange())return;
  switch(lab){
   case 'add-five':return send({type:'add',count:5},'已在本機新增 5 位虛擬社員。');
   case 'remove':return send({type:'remove',uid:player},'已移除虛擬社員。');
   case 'withdraw':
    if(confirm('取消目前虛擬社員的報名和攜伴申請？'))send({type:'withdraw',uid},'已取消本場報名。');
    return;
   case 'approve':case 'reject':
    return send({type:'review',uid:player,approve:lab==='approve'},lab==='approve'?'已核准攜伴，多開放一個名額。':'攜伴未核准，本次可替本人選位。');
   case 'fill':return send({type:'fill'},'其餘虛擬社員皆已報名。');
   case 'close':return send({type:'close'},'報名已截止，請勾選劇本或手動指定開桌。','plan');
   case 'reopen':return send({type:'reopen'},'已重開報名 1 小時。','signup');
   case 'publish':return send({type:'publish'},'已開放測試報名。','signup');
  }
 }
 function submit(event){
  const f=event.target,type=f.dataset.labForm;
  if(!type)return;
  event.preventDefault();
  if(locked())return;
  const values=new FormData(f),get=name=>values.get(name),now=Date.now();
  if(type==='new')return send({type,name:get('title'),opens:get('mode')==='now'?now:parse(get('opens')),
    deadline:parse(get('deadline')),count:Number(get('count'))},'已建立測試場次。');
  if(type==='edit')return send({type,name:get('title'),deadline:parse(get('deadline'))},'已更新測試場次。');
  if(type==='add')return send({type,name:get('alias'),count:1},'已新增虛擬社員。');
  if(planner?.state.dirty){say('請先儲存排桌，或按「還原排桌表」放棄變更。',true);return;}
  if(type==='schedule'){
   const mode=event.submitter?.value||'timed',instant=mode==='now';
   const when=parse(get('when'));
   return send({type,when:instant&&when<=now?now+900000:when,opens:instant?now:parse(get('opens')),
    previewAt:instant?null:parse(get('previewAt')),location:get('location'),swap:get('swap')==='on',
    cancel:get('cancel')==='on',draft:mode==='draft'},
    mode==='draft'?'已保留排桌草稿。':'已套用本機選位時間，沒有發出通知。',mode==='draft'?'plan':'seats');
  }
  if(type==='end'&&confirm('結束這場測試並試算點數？不會發放任何點數。'))
   send({type,host:get('host'),attendee:get('attendee')},'試算完成，沒有異動正式點數。','plan');
 }
 function select(event){
  const el=event.target;
  if(locked())return;
  if(el.matches('[data-lab-player]')){
   if(!confirmChange()){el.value=uid;return;}
   uid=el.value;friend=tab==='seats'&&nextFriend(s,uid);
   effects.clear();draw();say();return;
  }
  if(el.name==='mode'&&el.form?.dataset.labForm==='new'){
   const date=q('[data-lab-publish]');
   date.hidden=el.value!=='later';date.querySelector('input').required=!date.hidden;
  }
  if(el.dataset.labLeave){
   const on=el.checked;
   change({type:'leave',uid:el.dataset.labLeave,on},on?'已註記請假，本次試算不計點。':'已解除請假。').catch(()=>{el.checked=!on;});
  }
 }
 work.addEventListener('click',click,{signal});
 work.addEventListener('submit',submit,{signal});
 work.addEventListener('change',select,{signal});
 work.addEventListener('input',e=>{
  if(e.target.closest('.survey-form,[data-lab-form="schedule"],[data-lab-form="edit"]'))dirty=true;
 },{signal});
 tapToRelease(work,(expected,proxy)=>seat(null,null,proxy,expected),signal);
 store.subscribe(()=>refresh());
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh();},{signal});
 signal.addEventListener('abort',()=>{clearTimeout(timer);closeBook?.();effects.clear();},{once:true});
 draw();
}
