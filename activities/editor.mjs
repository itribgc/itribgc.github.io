import {limits,kinds,block,editable,definition,channels} from './model.mjs?v=post2';
import {esc,notice,errorText,focusSection,mountForm,locationPicker} from './form.mjs?v=post2';

const button=(action,label,extra='',style='')=>`<button type="button" class="${style}" data-do="${action}" ${extra}>${label}</button>`;
function toggle(field,label,on){
  return `<label class="sv-toggle"><input type="checkbox" data-field="${field}"${on?' checked':''}> ${label}</label>`;
}
function part(q,i,count){
  const info=q.kind==='info',n=i+1;
  const options=q.options.map((o,j)=>`<div class="sv-option">
    <span aria-hidden="true">${j+1}.</span><input type="text" aria-label="第 ${n} 項的選項 ${j+1}" placeholder="選項 ${j+1}" data-idx="${j}" maxlength="${limits.option}" value="${esc(o)}">
    ${button('drop-option','×',`data-option="${j}" aria-label="移除選項 ${j+1}" ${q.options.length===2?'disabled':''}`,'sv-icon')}</div>`).join('');
  return `<section class="sv-editor-item" data-part="${i}">
    <div class="sv-row"><h3>${n}. ${kinds[q.kind]}</h3>
      <div class="sv-actions">${button('up','↑',`aria-label="上移第 ${n} 項" ${!i?'disabled':''}`,'sv-icon')}${button('down','↓',`aria-label="下移第 ${n} 項" ${n===count?'disabled':''}`,'sv-icon')}${button('drop','移除',`aria-label="移除第 ${n} 項"`,'sv-link')}</div>
    </div>
    <label class="sv-field">${info?'說明內容':'題目'}
      ${info?`<textarea rows="3" data-field="label" maxlength="${limits.info}" placeholder="例如：集合後會依路線分組，每組四人。">${esc(q.label)}</textarea>`:
       `<input type="text" data-field="label" value="${esc(q.label)}" maxlength="${limits.label}" placeholder="${q.kind==='single'?'例如：偏好哪個集合時段？':q.kind==='multi'?'例如：哪些路線你都可以參加？':'例如：有什麼需要主辦人協助的地方？'}">`}
    </label>
    ${options?`<div class="sv-options">${options}${button('option','＋ 新增選項',q.options.length>=limits.options?'disabled':'','sv-link')}</div>`:''}
    <div class="sv-actions sv-flags">${info?'':toggle('required','必填',q.required)}${toggle('onlyGoing',info?'只顯示給參加者':'只讓參加者填寫',q.onlyGoing)}</div>
  </section>`;
}
export function edit(ctx,original,copy){
  const {root,store,valid,dirty,replace}=ctx;
  if(original&&original.status!=='draft'&&!copy)throw Error('這份調查已發布，請複製後另建一份。');
  const saved=copy?null:original,draft=editable(original,copy);
  let busy=false;
  root.innerHTML=`<a class="sv-back" href="/activities/admin/">← 調查清單</a>
    <div data-compose>
      <header class="sv-head"><h2>${copy?'複製活動調查':saved?'編輯草稿':'新增活動調查'}</h2>
        <p class="sv-note">${copy?'已複製說明與題目。截止時間及舊回覆不會帶入。':'所有啟用中的社員都能在發布後填答。'}</p></header>
      <div class="sv-fields">
        <label class="sv-field">活動名稱（必填）<input type="text" data-main="title" maxlength="${limits.title}" placeholder="例如：城市尋寶" value="${esc(draft.title)}"></label>
        <label class="sv-field">活動說明<textarea data-main="description" rows="4" maxlength="${limits.description}" placeholder="寫下活動日期、集合地點、費用及注意事項。">${esc(draft.description)}</textarea></label>
        <label class="sv-field">回覆截止時間（臺灣時間）<input type="datetime-local" data-main="deadline" value="${esc(draft.deadline)}" aria-describedby="sv-until"></label>
        <p class="sv-note" id="sv-until">留空即可手動截止。所有時間均以臺灣時間為準。</p>
      </div>
      ${locationPicker(draft)}
      <div class="sv-fixed"><strong>是否參加</strong><span>固定必答，選擇「我要參加」或「不參加」。</span></div>
      <div data-parts></div>
      <div class="sv-add">
        <div class="sv-row"><h3>新增內容</h3><small class="sv-note" data-size></small></div>
        <div class="sv-palette">${Object.entries(kinds).map(([k,v])=>button('add','＋ '+v,'data-kind="'+k+'"')).join('')}</div>
      </div>
      <div data-error></div>
      <div class="sv-actions sv-bottom">${button('save','儲存草稿')}${button('preview','預覽與發布','','sv-primary')}</div>
    </div>
    <div data-preview hidden></div>`;
  const find=sel=>root.querySelector(sel);
  const editor=find('[data-compose]'),parts=find('[data-parts]'),preview=find('[data-preview]');
  const redraw=(index,selector)=>{
    parts.innerHTML=draft.blocks.map((q,i)=>part(q,i,draft.blocks.length)).join('');
    find('[data-size]').textContent='已用 '+draft.blocks.length+' / '+limits.blocks+' 項';
    root.querySelectorAll('[data-do=add]').forEach(btn=>btn.disabled=draft.blocks.length>=limits.blocks);
    const section=parts.querySelector('[data-part="'+index+'"]');
    const target=section?.querySelector(selector||'[data-field=label]');
    if(target){target.focus({preventScroll:true});target.scrollIntoView({block:'nearest'});}
  };
  redraw();
  function changed(){
    dirty(true);
    editor.querySelector('[data-error]').replaceChildren();
  }
  editor.oninput=e=>{
    const el=e.target,d=el.dataset;
    if(d.place)draft[d.place]=el.checked;
    else if(d.main)draft[d.main]=el.value;
    else {
      const q=draft.blocks[Number(el.closest('[data-part]')?.dataset.part)];
      if(!q)return;
      if(d.idx!=null)q.options[Number(d.idx)]=el.value;
      else if(d.field)q[d.field]=el.type==='checkbox'?el.checked:el.value;
    }
    changed();
  };
  const showError=error=>{
    const where=(preview.hidden?editor:preview).querySelector('[data-error]');
    where.innerHTML=notice(errorText(error),'alert');
    focusSection(where);
  };
  const fields=publish=>{
    if(find('[data-main=deadline]').validity.badInput)throw Error('請填入完整的截止日期及時間。');
    return definition(draft,publish);
  };
  const save=async publish=>{
    if(busy)return;
    const data=fields(publish);
    busy=true;
    const area=publish?preview:editor;
    area.inert=true;
    area.querySelector('[data-error]').innerHTML=notice(publish?'正在發布…':'正在儲存…');
    try{
      const id=await store.save(saved,data,publish);
      if(!valid())return;
      dirty(false);
      replace(publish?'?view=results&id='+id:'',publish?'調查已發布至'+channels(data)+'，社員可開始填答。':'草稿已儲存，社員尚未看到這份調查。');
    }finally{area.inert=false;busy=false;}
  };
  const onClick=async e=>{
    const b=e.target.closest('button[data-do]');
    if(busy||!b||b.disabled)return;
    const act=b.dataset.do,i=Number(b.closest('[data-part]')?.dataset.part);
    const list=draft.blocks,q=list[i];
    try{
      if(act==='save')return await save(false);
      if(act==='publish')return await save(true);
      if(act==='preview'){
        const data=fields(true);
        preview.innerHTML=`<div class="sv-row"><h2>社員填答預覽</h2>${button('back','返回編輯')}</div>
          <p>發布位置　<strong>${channels(data)}</strong></p><p class="sv-note">可以試選各項答案，預覽不會留下回覆。</p>
          <div data-form></div>
          <footer class="sv-bottom"><p>發布後，所有啟用中的社員都能填答，題目與截止時間將固定。需要改題時可複製為新調查。</p>
          <div data-error></div><div class="sv-actions">${button('back','返回編輯')}${button('publish','確認發布','','sv-primary')}</div></footer>`;
        mountForm(find('[data-form]'),data,null);
        editor.hidden=true;preview.hidden=false;focusSection(preview.querySelector('h2'));return;
      }
      if(act==='back'){
        preview.hidden=true;preview.replaceChildren();editor.hidden=false;
        focusSection(editor.querySelector('h2'));return;
      }
      if(act==='add'&&list.length<limits.blocks){
        list.push(block(b.dataset.kind));redraw(list.length-1);
      }else if(act==='drop'&&q){
        if((q.label||q.options.some(Boolean))&&!confirm('要移除第 '+(i+1)+' 項及其內容嗎？'))return;
        list.splice(i,1);redraw();
      }else if((act==='up'||act==='down')&&q){
        const j=i+(act==='up'?-1:1);
        if(!list[j])return;
        [list[i],list[j]]=[list[j],list[i]];redraw(j);
      }else if(act==='option'&&q.options.length<limits.options){
        q.options.push('');redraw(i,'[data-idx="'+(q.options.length-1)+'"]');
      }else if(act==='drop-option'&&q.options.length>2){
        q.options.splice(Number(b.dataset.option),1);redraw(i,'[data-do=option]');
      }else return;
      changed();
    }catch(error){if(valid())showError(error);}
  };
  editor.onclick=onClick;
  preview.onclick=onClick;
}
