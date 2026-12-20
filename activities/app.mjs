import {open,stateLabel,time,questions,valueFor,channels} from './model.mjs?v=post2';
import {esc,notice,errorText,deadline,alarm,mountForm,focusSection} from './form.mjs?v=post2';
import {surveys} from './store.mjs?v=post2';

const root=document.querySelector('#activity-surveys');
const office=root.dataset.mode==='admin';
const home=office?'/activities/admin/':'/activities/';
const from=new URLSearchParams(location.search).get('from');
const back=from==='forum'?'/guides/':from==='app'?'/pwa-test/':'/';
const backLabel=from==='forum'?'返回社員論壇':'返回首頁';
const returnLink=`<a class="sv-back" href="${back}">← ${backLabel}</a>`;
const auth=firebase.auth();
let end=()=>{},unsaved=false;
window.addEventListener('beforeunload',e=>{if(unsaved){e.preventDefault();e.returnValue='';}});

function start(user,banner=''){
  end();unsaved=false;
  const stops=[];
  let live=true;
  end=()=>{live=false;for(const stop of stops.splice(0))stop();};
  root.replaceChildren();
  if(!user||user.isAnonymous){root.innerHTML=notice('請先登入社員帳號。');return;}
  const staff=window.BGCEnrollment.staff(user.uid);
  if(office&&!staff){root.innerHTML=notice('此頁限現任幹部與管理員使用。') +returnLink;return;}
  const valid=()=>live&&auth.currentUser?.uid===user.uid&&window.BGCEnrollment.ready(user.uid)&&
    (!office||window.BGCEnrollment.staff(user.uid));
  const fail=err=>{
    if(!valid())return;
    end();unsaved=false;
    root.innerHTML=notice(errorText(err),'alert')+(office?'<a class="sv-back" href="'+home+'">返回調查清單</a>':returnLink);
  };
  const region=document.createElement('div');
  if(banner)root.innerHTML=notice(banner);
  root.append(region);
  const ctx={root:region,staff,store:surveys(firebase.firestore(),user),valid,fail,
    dirty:value=>{if(valid())unsaved=value;},
    dispose:fn=>{if(live)stops.push(fn);else fn();},
    replace:(query,msg)=>{
      if(!valid())return;
      history.replaceState(history.state,'',home+query);
      start(user,msg);
      root.scrollIntoView({block:'start'});
    }};
  route(ctx).catch(fail);
}
async function route(ctx){
  const {root,store,valid}=ctx;
  const params=new URLSearchParams(location.search),id=params.get('id'),view=params.get('view');
  if(id&&!/^[A-Za-z0-9]{20}$/.test(id))throw Error('活動連結格式不正確。');
  root.innerHTML=notice('讀取中…');
  if(office&&['new','edit','copy'].includes(view)){
    if(view!=='new'&&!id)throw Error('請先選擇一份調查。');
    const [{edit},source]=await Promise.all([import('./editor.mjs?v=post2'),view==='new'?null:store.one(id)]);
    if(valid())edit(ctx,source,view==='copy');
    return;
  }
  if(office&&id){
    const [{results},survey]=await Promise.all([import('./results.mjs?v=post2'),store.one(id)]);
    if(valid())results(ctx,survey);
    return;
  }
  if(id)return member(ctx,id);
  if(office)return directory(ctx);
  root.innerHTML=notice('請從首頁或社員論壇的活動貼文進入填答。')+
    '<div class="sv-actions"><a class="sv-btn" href="/">首頁</a><a class="sv-btn" href="/guides/">社員論壇</a></div>';
}
async function directory(ctx){
  const {root,store,valid,dispose}=ctx;
  const newLink='<a class="sv-btn sv-primary" href="?view=new">＋ 新增調查</a>';
  root.innerHTML=`<header class="sv-row sv-head"><h2>調查清單</h2>${newLink}</header>
    <p class="sv-note">草稿僅限幹部與管理員查看。發布後，可從「回覆結果」調整發布位置、查看統計與名單。</p>
    <div class="sv-list"></div><div data-feed role="status"></div>
    <button type="button" data-more hidden>載入更多</button>`;
  const list=root.querySelector('.sv-list'),message=root.querySelector('[data-feed]'),more=root.querySelector('[data-more]');
  let cursor;
  function empty(){
    message.innerHTML=list.childElementCount?'':notice('還沒有活動調查。按「新增調查」建立第一份。');
  }
  async function load(){
    more.disabled=true;
    message.textContent='正在讀取活動…';
    try{
      const batch=await store.list(cursor);
      if(!valid())return;
      cursor=batch.cursor;
      for(const survey of batch.items){
        const row=document.createElement('article');
        const id=encodeURIComponent(survey.id),draft=survey.status==='draft';
        const action=draft?`<a class="sv-btn" href="?view=edit&amp;id=${id}">編輯草稿</a>`:
          `<a class="sv-btn" href="?view=results&amp;id=${id}">回覆結果</a>`;
        row.className='sv-list-item';
        row.innerHTML=`<div><span class="sv-state">${stateLabel(survey)}</span><h3>${esc(survey.title)}</h3><small>發布位置　${channels(survey)}</small>
           ${survey.description?'<p class="sv-blurb">'+esc(survey.description)+'</p>':''}
           <p class="sv-note">${survey.status==='closed'?'已於 '+time(survey.updatedAt)+' 截止（臺灣時間）':deadline(survey)}</p></div>
           <div class="sv-actions">${action}<a class="sv-link" href="?view=copy&amp;id=${id}">複製</a></div>`;
        list.append(row);
        const phase=()=>{

          const status=row.querySelector('.sv-state');
          status.textContent=stateLabel(survey);
          status.classList.toggle('sv-yes',open(survey));
        };
        phase();
        if(survey.closesAt&&open(survey))dispose(alarm(survey,phase));
      }
      empty();more.hidden=!cursor;
    }catch(err){if(valid()){message.innerHTML=notice(errorText(err),'alert');more.hidden=false;more.textContent='重新讀取';}}
    finally{more.disabled=false;}
  }
  more.onclick=load;
  await load();
}

function member(ctx,id){
  const {root,store,valid,fail,dispose,dirty}=ctx;
  let form,prior,ready=false,shown=false,lock,answered=false;
  function close(){
    if(!valid()||!form||open(form))return;
    if(lock&&!answered){lock('無法再送出或修改回覆。');dirty(false);}
    const status=root.querySelector('[data-availability]');
    if(status)status.innerHTML=notice('這份調查已截止。');
    const edit=root.querySelector('[data-edit]');
    if(edit)edit.hidden=true;
  }
  function render(){
    if(!valid()||!ready||!form||shown)return;
    shown=true;
    root.innerHTML=returnLink+'<div data-availability></div><div data-sheet></div>';
    const sheet=root.querySelector('[data-sheet]');
    async function submit(answer){
      const original=prior;
      await store.submit(form,original,answer);
      if(!valid())return;
      dirty(false);answered=true;
      sheet.innerHTML=`<header class="sv-head"><h2>${esc(form.title)}</h2>
        ${notice(original?'已更新你的回覆。':'已收到你的回覆。')}</header>
        <dl><dt>是否參加</dt><dd>${answer.going?'我要參加':'不參加'}</dd>
          ${questions(form).filter(q=>!q.onlyGoing||answer.going).map(q=>`<dt>${esc(q.label)}</dt><dd class="sv-copy">${esc(valueFor(q,answer))}</dd>`).join('')}</dl>
        <div class="sv-actions sv-bottom">
          <a class="sv-btn sv-primary" href="${back}">${backLabel}</a>
          <a class="sv-btn" href="?id=${encodeURIComponent(id)}&amp;from=${from==='forum'?'forum':from==='app'?'app':'home'}" data-edit>修改回覆</a></div>`;
      focusSection(sheet.querySelector('h2'));close();
    }
    lock=mountForm(sheet,form,prior,submit,dirty);
    dispose(alarm(form,close));
    close();
  }
  dispose(store.watch(id,data=>{
    if(!valid())return;
    if(!data||data.status==='draft'){fail(Error('這份調查尚未開放或不存在。'));return;}
    form=data;render();close();
  },fail));
  return store.own(id).then(data=>{prior=data;ready=true;render();});
}

window.BGCEnrollment.watch(user=>start(user));
