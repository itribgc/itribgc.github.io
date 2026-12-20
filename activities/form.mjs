import {limits,hidden,response,time,open} from './model.mjs?v=post2';

export const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const deadline=s=>s.closesAt?'回覆截止　'+time(s.closesAt)+'（臺灣時間）':'由幹部手動截止';
export const notice=(label,level='status')=>'<p class="sv-notice" role="'+level+'">'+esc(label)+'</p>';
export function errorText(error){
  if(error?.code==='permission-denied')return '沒有操作權限，或調查已截止。請確認登入帳號與調查狀態。';
  if(error?.code)return '連線暫時中斷，請確認網路後再試。';
  return error?.message||'操作未完成，請稍後再試。';
}
export function focusSection(node){
  node.tabIndex=-1;
  node.focus({preventScroll:true});
  node.scrollIntoView({block:'nearest'});
}
export function alarm(survey,fn){
  if(!survey.closesAt||survey.status!=='open')return ()=>{};
  let timer;
  function check(){
    clearTimeout(timer);
    const remaining=survey.closesAt.toMillis()-Date.now();
    if(remaining<=0){fn();return;}
    timer=setTimeout(check,Math.min(2147483647,remaining+50));
  }
  check();
  document.addEventListener('visibilitychange',check);
  return ()=>{clearTimeout(timer);document.removeEventListener('visibilitychange',check);};
}

export function locationPicker(survey){
  const option=(key,label)=>`<label class="sv-toggle"><input type="checkbox" data-place="${key}"${survey[key]===true?' checked':''}>${label}</label>`;
  return `<fieldset class="sv-location"><legend>發布位置</legend>
    <div class="sv-actions">${option('onHome','首頁')}${option('onForum','社員論壇')}</div>
    <small class="sv-note">可同時選兩處。兩邊共用同一份問卷，截止後自動下架。</small>
  </fieldset>`;
}

function choice(name,type,value,label,selected){
  return `<label class="sv-choice"><input type="${type}" name="${name}" value="${esc(value)}"${selected?' checked':''}><span>${esc(label)}</span></label>`;
}
function field(q,index,number,answer){
  if(q.kind==='info')return `<div class="sv-info sv-copy" data-item="${index}">${esc(q.label)}</div>`;
  const key='q'+index, multi=q.kind==='multi';
  const options=q.options.map((value,i)=>choice(key,multi?'checkbox':'radio',i,value,
    multi?answer?.includes(value):value===answer)).join('');
  const input=q.kind==='text'?`<textarea rows="3" name="${key}" maxlength="${limits.answer}" aria-label="${esc(q.label)}" placeholder="請輸入回覆，最多 ${limits.answer} 字">${esc(answer)}</textarea>`:
    `<div class="sv-choices">${options}</div>${!multi&&!q.required?'<button type="button" class="sv-link" data-clear>清除選擇</button>':''}`;
  return `<fieldset class="sv-question" data-item="${index}"><legend><span class="sv-number">${number}.</span> ${esc(q.label)}</legend>
    <p class="sv-note">${q.required?'必填':'選填'}${multi?'，可複選':q.kind==='single'?'，限選一項':''}${q.onlyGoing?'，僅參加者填寫':''}</p>${input}</fieldset>`;
}

// The officer preview and the member form share all controls and visibility rules.
// Only the member page receives a submit callback.
export function mountForm(root,survey,previous,submit,dirty){
  let number=1;
  const preview=!submit;
  root.innerHTML=`<header class="sv-head"><h2>${esc(survey.title)}</h2><p class="sv-time">${deadline(survey)}</p>
    ${survey.description?'<p class="sv-copy">'+esc(survey.description)+'</p>':''}</header>
    <form novalidate>
      <fieldset class="sv-question sv-rsvp"><legend><span class="sv-number">1.</span> 你會參加這次活動嗎？</legend>
        <p class="sv-note">必填</p>
        <div class="sv-choices">${choice('going','radio','yes','我要參加',previous?.going===true)}${choice('going','radio','no','不參加',previous?.going===false)}</div></fieldset>
      ${survey.blocks.map((q,i)=>field(q,i,q.kind==='info'?0:++number,previous?.answers['q'+i])).join('')}
      <p class="sv-note" data-conditional>選擇「我要參加」後，會顯示參加者專屬的項目。</p>
      ${preview?'':`<footer class="sv-bottom">
        <p class="sv-note">僅你、現任幹部與管理員可查看這份回覆。截止前可修改。</p>
        <div data-response-status>${previous?notice('已回覆，最後更新於 '+time(previous.updatedAt,true)+'（臺灣時間）。'):''}</div>
        <button class="sv-primary" type="submit">${previous?'更新回覆':'送出回覆'}</button>
      </footer>`}
    </form>`;
  const form=root.querySelector('form');
  const info=root.querySelector('[data-response-status]');
  const going=()=>({yes:true,no:false})[form.elements.namedItem('going').value];
  const items=Array.from(form.querySelectorAll('[data-item]'));
  function sync(){
    const chosen=going();
    let visible=1;
    items.forEach((el,i)=>{
      el.hidden=hidden(survey.blocks[i],chosen);
      if(el.tagName==='FIELDSET'){
        el.disabled=el.hidden;
        if(!el.hidden)el.querySelector('.sv-number').textContent=(++visible)+'.';
      }
    });
    form.querySelector('[data-conditional]').hidden=chosen!==undefined||!survey.blocks.some(q=>q.onlyGoing);
  }
  sync();
  const clearErrors=()=>form.querySelectorAll('fieldset [role=alert]').forEach(el=>el.remove());
  const change=event=>{
    if(event?.target.name==='going')sync();
    if(!preview){clearErrors();info.replaceChildren();dirty(true);}
  };
  form.oninput=change;
  form.onclick=e=>{
    if(!e.target.matches('[data-clear]'))return;
    e.target.closest('fieldset').querySelectorAll('input').forEach(el=>el.checked=false);
    change();
  };
  function read(){
    const values={},data=new FormData(form);
    survey.blocks.forEach((q,i)=>{
      const key='q'+i;
      if(q.kind==='text')values[key]=data.get(key);
      else if(q.kind==='multi')values[key]=data.getAll(key).map(j=>q.options[Number(j)]);
      else if(q.kind==='single'&&data.has(key))values[key]=q.options[Number(data.get(key))];
    });
    return response(survey,going(),values);
  }
  let busy=false,closed=false;
  function lock(message){
    closed=true;
    clearErrors();
    for(const el of form.elements)el.disabled=true;
    form.querySelector('[type=submit]')?.setAttribute('hidden','');
    if(info)info.innerHTML=notice(message);
  }
  form.onsubmit=async event=>{
    event.preventDefault();
    if(preview||busy||closed)return;
    clearErrors();
    if(!open(survey)){lock('調查已截止，無法再修改回覆。');return;}
    try{
      const answer=read();
      busy=true;
      form.inert=true;
      info.innerHTML=notice('正在儲存回覆…');
      await submit(answer);
    }catch(err){
      if(!root.isConnected||closed)return;
      info.innerHTML=notice(errorText(err),'alert');
      const invalid=err.field&&form.querySelector('[name="'+err.field+'"]');
      if(invalid){
        const question=invalid.closest('fieldset');
        question.querySelector('.sv-note').insertAdjacentElement('afterend',info.firstElementChild);
        invalid.focus();
      }else focusSection(info);
    }finally{busy=false;form.inert=false;}
  };
  return lock;
}
