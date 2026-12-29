import {choices,choiceLabel,sources,planNames,playerLimit,titleLimit,gameNames,range,planDetails,surveyData} from './survey.mjs?v=tw2';
import {guestStatus,guestApproved} from './guest.mjs?v=g1';

function node(tag,content='',className=''){
  const item=document.createElement(tag);
  item.textContent=content;
  if(className)item.className=className;
  return item;
}

export function showResponse(container,person){
  const heading=node('div','','survey-meta');
  heading.append(node('strong',choiceLabel(person.choice),'survey-badge'));
  if(person.guest){
    const status=guestStatus(person);
    heading.append(node('span','希望帶一位朋友'+(person.guestName?' · '+person.guestName:'')+'（'+status+'）',
      'guest-state '+(guestApproved(person)?'approved':status==='已拒絕'?'rejected':'pending')));
  }
  container.append(heading);
  if(person.plans.length){
    const grid=node('div','','survey-summary');
    person.plans.forEach((plan,i)=>{
      const sheet=node('div','','survey-sheet');
      sheet.append(node('strong',planNames[i]),node('div',planDetails(plan)));
      for(const [name,label] of Object.entries({...sources,legacyGame:'原報名桌遊（來源未註明）'})){
        if(plan[name]){
          const line=node('div','','survey-source');
          line.append(node('small',label),node('span',plan[name]));
          sheet.append(line);
        }
      }
      grid.append(sheet);
    });
    container.append(grid);
  }else if(person.choice!=='不開桌'){
    container.append(node('small','舊報名未提供劇本。'));
  }
  if(person.notes){
    const feedback=node('div','','survey-feedback');
    feedback.append(node('small','意見回饋'),node('span',person.notes));
    container.append(feedback);
  }
}

function input(name,type='text'){
  const el=node('input');
  el.name=name;
  el.type=type;
  return el;
}
function check(name,title,checked){
  const label=node('label','','survey-check');
  const box=input(name,'checkbox');
  box.checked=!!checked;
  label.append(box,node('span',title));
  return label;
}
function setVisible(group,visible){
  group.disabled=group.hidden=!visible;
}

function planFields(index,plan={},recognize){
  const group=node('fieldset','','survey-plan');
  group.append(node('legend',planNames[index]));
  const key=name=>'plan'+index+'-'+name;
  if(plan.legacyGame)group.append(node('p','舊報名未記錄來源，遊戲暫放在自備欄。請確認來源後再儲存。'));
  for(const [name,title] of Object.entries(sources)){
    const label=node('label',title+(name==='borrowed'?'（已徵得對方同意）':''));
    const area=node('textarea');
    area.name=key(name);
    area.rows=2;
    area.maxLength=titleLimit;
    area.value=plan[name]||(name==='own'?plan.legacyGame||'':'');
    area.placeholder=name==='club'?'點選查看全部社產，或輸入名稱搜尋':name==='own'?'輸入桌遊名搜尋，例如 阿瓦隆；花磚物語':'輸入桌遊名搜尋，沒有借用可留空';
    const preview=node('div','','survey-games');
    preview.id=key(name)+'-preview';
    area.setAttribute('aria-describedby',preview.id);
    const update=()=>{
      const names=gameNames(area.value,recognize);
      preview.replaceChildren();
      if(names.length)preview.append(node('small','辨識到 '+names.length+' 款'),...names.map(game=>node('span',game)));
    };
    area.addEventListener('input',update);
    area.addEventListener('catalog-ready',update);
    update();
    label.append(area);
    group.append(label,preview);
  }
  const limits=node('div','','survey-limits');
  for(const name of ['minimum','maximum']){
    const label=node('label',name==='minimum'?'最少人數':'最多人數');
    const select=node('select');
    select.name=key(name);
    select.required=true;
    select.add(new Option('請選擇',''));
    for(let i=1;i<=playerLimit;i++)select.add(new Option(i+' 人',String(i)));
    select.value=String(plan[name]||'');
    label.append(select);
    limits.append(label);
  }
  const time=node('label','遊玩時間（分鐘）');
  const minutes=input(key('minutes'));
  minutes.required=true;
  minutes.maxLength=24;
  minutes.placeholder='例如 90 或 120～150';
  minutes.value=range(plan.minutes,plan.minutesMax);
  time.append(minutes);
  limits.append(time);
  group.append(limits,node('small','含桌長。固定人數請選相同數字。'));
  return group;
}

export function surveyForm(person,save,lookup){
  const form=node('form','','survey-form');
  form.noValidate=true;
  const fieldset=node('fieldset','','survey-options');
  fieldset.append(node('legend','本週開桌意願'));
  const descriptions=['我想帶大家玩，請優先安排。','開桌人手不足時，可以安排我。','我會參加例會，這次不帶桌。'];
  const radios=Object.entries(choices).map(([value,title],index)=>{
    const label=node('label','','survey-choice');
    const radio=input('choice','radio');
    radio.value=value;
    radio.checked=person?.choice===value;
    const copy=node('span');
    copy.append(node('strong',title),node('small',descriptions[index]));
    label.append(radio,copy);
    fieldset.append(label);
    return radio;
  });
  // An explicit button, not a radio change, can register a first-time attendee
  // in one tap. Edits always require Save, even when changing to non-hosting.
  const direct=node('button','本次不開桌，直接報名','survey-direct');
  direct.type='button';
  const tip=node('small','想帶朋友或留言，可先填下方選填欄位，報名後也能在截止前修改。');
  fieldset.append(direct,tip);
  const host=node('fieldset','','survey-host');
  host.append(node('legend','開桌資料'),
    node('p','每套至少填一款，依來源分欄。多款請用分號或換行分開。'),
    node('small','借用社產可直接從清單選取。自備或向社員借用的桌遊，找不到可直接填寫。'));
  let lookupTitle;
  const recognize=text=>lookupTitle?.(text);
  const first=planFields(0,person?.plans[0],recognize);
  const second=planFields(1,person?.plans[1],recognize);
  const more=check('second','再提供第二套劇本，方便幹部擇一安排',person?.plans[1]);
  host.append(first,more,second);
  // Do not load the game library for members who only want to attend.
  if(lookup){
    const load=async event=>{
      if(!event.target.matches('.survey-plan textarea'))return;
      host.removeEventListener('focusin',load);
      try{
        const {attachSuggestions,matchedTitle}=await import('./game-suggest.mjs?v=lab1');
        if(!host.isConnected||!lookup.active())return;
        lookupTitle=matchedTitle;
        attachSuggestions(host,lookup);
      }catch{
        host.addEventListener('focusin',load);
        host.querySelector('small').textContent='桌遊搜尋暫時無法載入，仍可直接填寫名稱。';
      }
    };
    host.addEventListener('focusin',load);
  }
  const extra=node('div','','survey-extra');
  const guest=check('guest','有名額時，希望帶一位朋友',person?.guest);
  const guestFields=node('div','','guest-fields');
  const guestLabel=node('label','朋友姓名（必填）');
  const name=input('guestName');
  name.value=person?.guestName||'';
  name.maxLength=50;name.autocomplete='off';name.placeholder='請填寫一位朋友的姓名';
  guestLabel.append(name);
  const guestInfo=node('small','幹部同意後，開放選位時可替朋友選一席。');
  guestFields.append(guestLabel,guestInfo);
  if(person?.guest)guestFields.append(node('small',person.guestName?
    '更換朋友姓名後須由幹部重新審核。':'原報名仍有效，請補填朋友姓名後儲存。'));
  const feedback=node('label','意見回饋（選填）');
  const notes=node('textarea');
  notes.name='notes';
  notes.rows=3;
  notes.maxLength=500;
  notes.placeholder='給幹部的建議或想說的話，限 500 字';
  notes.value=person?.notes||'';
  feedback.append(notes);
  extra.append(guest,guestFields,feedback);
  const notice=node('p','','survey-error');
  notice.setAttribute('role','alert');
  notice.id='survey-error';
  const submit=node('button','','survey-save');
  submit.type='submit';
  form.append(fieldset,host,extra,notice,submit);

  function clearError(){
    notice.textContent='';
    for(const el of form.querySelectorAll('[aria-invalid]')){
      el.removeAttribute('aria-invalid');
      el.removeAttribute('aria-errormessage');
    }
  }
  function toggle(){
    const choice=form.elements.choice.value;
    tip.hidden=direct.hidden=!!person||!!choice;
    radios[2].parentElement.hidden=!direct.hidden;
    setVisible(host,!!choice&&choice!=='不開桌');
    setVisible(second,!host.hidden&&form.elements.second.checked);
    const bringing=form.elements.guest.checked;
    guestFields.hidden=!bringing;name.disabled=!bringing;name.required=bringing;
    submit.hidden=!choice;
    submit.textContent=person?'儲存報名變更':choice==='不開桌'?'直接報名':'送出例會報名';
  }
  form.addEventListener('input',clearError);
  // Blurring a text field while pressing Save fires change between pointerdown
  // and click. Replacing the button's text there cancels the click in WebKit.
  form.addEventListener('change',event=>{
    if(['choice','second','guest'].includes(event.target.name))toggle();
  });
  direct.onclick=()=>{
    radios[2].checked=true;
    toggle();
    submit.click();
  };
  toggle();
  form.onsubmit=async event=>{
    event.preventDefault();
    if(submit.disabled)return;
    clearError();
    try{
      const data=surveyData(new FormData(form),recognize);
      // An unrelated edit must not rewrite old free-form answers.
      data.plans.forEach((plan,i)=>{
        for(const source of Object.keys(sources)){
          const old=person?.plans?.[i]?.[source];
          if(old&&form.elements['plan'+i+'-'+source].value===old)plan[source]=old;
        }
      });
      submit.disabled=direct.disabled=true;
      await save(data);
    }catch(err){
      notice.textContent=err.message;
      const field=err.field&&form.querySelector('[name="'+err.field+'"]');
      if(field){
        field.setAttribute('aria-invalid','true');
        field.setAttribute('aria-errormessage',notice.id);
        field.closest('label').after(notice);
        field.focus();
      }else{
        submit.before(notice);
        notice.scrollIntoView({block:'nearest'});
      }
    }finally{
      submit.disabled=direct.disabled=false;
    }
  };
  return form;
}
