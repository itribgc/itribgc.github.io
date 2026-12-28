import {time,questions,valueFor,stats,csv,open,stateLabel,channels} from './model.mjs?v=post2';
import {esc,notice,errorText,deadline,alarm,locationPicker} from './form.mjs?v=post2';

function download(survey,rows){
  const url=URL.createObjectURL(new Blob([csv(survey,rows)],{type:'text/csv;charset=utf-8'}));
  const link=document.createElement('a');
  link.href=url;
  link.download=survey.title.replace(/[\\/:*?"<>|]/g,'_')+'－活動回覆.csv';
  link.click();
  setTimeout(()=>URL.revokeObjectURL(url),30000);
}
function totals(survey,rows){
  const result=stats(survey,rows);
  const fields=questions(survey);
  const choices=fields.filter(q=>q.options.length);
  const tabs=choices.length<2?'':`<div class="sv-topics" role="group" aria-label="查看各題統計">
    <button type="button" data-topic="">全部</button>
    ${choices.map(q=>`<button type="button" data-topic="${q.key}" title="${esc(q.label)}">第 ${fields.indexOf(q)+1} 題</button>`).join('')}
  </div>`;
  const metric=(label,count,style)=>`<div class="${style}"><span>${label}</span><strong>${count}</strong> 人</div>`;
  return `<div class="sv-totals">${metric('已回覆',rows.length,'')}${metric('參加',result.yes,'sv-yes')}${metric('不參加',result.no,'sv-no')}</div>
    ${result.groups.length&&rows.length?`<details class="sv-groups" open>
    <summary>選項統計</summary>${tabs}<div class="sv-graphs">
    ${result.groups.map((g,i)=>`<section data-graph="${choices[i].key}" style="--sv-ticks:${Math.min(20,g.count||1)}">
      <h4>${esc(g.label)}</h4>
      <small class="sv-note">${g.count} 人回答${g.kind==='multi'?'，可複選':''}</small>
      ${g.choices.map(c=>`<div class="sv-bar"><span>${esc(c.option)}</span><div class="sv-track"><progress aria-label="${esc(c.option)}" value="${c.count}" max="${g.count||1}"></progress></div><strong>${c.count} 人</strong></div>`).join('')}
    </section>`).join('')}</div></details>`:''}`;
}
export function results(ctx,survey){
  const {root,store,valid,dispose,fail}=ctx;
  if(survey.status==='draft')throw Error('草稿尚未發布，還沒有回覆。');
  const id=encodeURIComponent(survey.id),url='/activities/?id='+id,fields=questions(survey);
  root.innerHTML=`<a class="sv-back" href="/activities/admin/">← 調查清單</a>
    <header class="sv-head">
      <div class="sv-row"><h2>${esc(survey.title)}</h2><strong data-state></strong></div>
      <p class="sv-time" data-time></p>
      <p data-placed></p>
      <details data-location>
        <summary>調整發布位置</summary>
        <div data-picker></div>
        <button type="button" data-apply>儲存發布位置</button>
      </details>
      <div class="sv-actions">
        <a href="${url}" class="sv-btn">查看填答頁</a>
        <button type="button" data-copy>複製填答連結</button>
        <a href="?view=copy&amp;id=${id}" class="sv-btn">複製為新調查</a>
        <button type="button" data-close class="sv-danger">立即截止</button>
      </div><div data-msg></div>
    </header>
    <div class="sv-row sv-title"><h3>回覆結果</h3><button class="sv-primary" data-export disabled>匯出全部 CSV</button></div>
    <div data-totals role="status">正在讀取回覆…</div>
    <div class="sv-row sv-title"><h3>個別回覆</h3><small data-count class="sv-note"></small></div>
    <div class="sv-filters">
      <input type="search" aria-label="搜尋姓名、站內 ID 或回覆" placeholder="搜尋姓名、站內 ID 或回覆">
      <select aria-label="篩選參加意願"><option value="">全部回覆</option><option value="yes">參加</option><option value="no">不參加</option></select>
    </div>
    <div data-people></div>
    <p class="sv-note">時間採臺灣時間。匯出包含本場所有回覆，請妥善保管社員資料。</p>`;
  const el=s=>root.querySelector(s),people=el('[data-people]'),search=el('input[type=search]'),filter=el('select'),exporter=el('[data-export]'),close=el('[data-close]');
  const msg=el('[data-msg]');
  let rows=[],hasLoaded=false,topic='',lastTotals;
  const summary=el('[data-totals]');
  function showTopic(animate){
    for(const button of summary.querySelectorAll('[data-topic]')){
      button.setAttribute('aria-pressed',String(button.dataset.topic===topic));
    }
    for(const section of summary.querySelectorAll('[data-graph]')){
      section.hidden=!!topic&&section.dataset.graph!==topic;
      if(section.hidden||!animate||matchMedia('(prefers-reduced-motion: reduce)').matches)continue;
      for(const bar of section.querySelectorAll('progress')){
        if(!bar.value||!bar.animate)continue;
        const ratio=bar.value/bar.max;
        const steps=Math.max(1,Math.round(ratio*Math.min(20,bar.max)));
        bar.animate([{clipPath:'inset(0 100% 0 0)'},{clipPath:'inset(0 '+(1-ratio)*100+'% 0 0)'}],
          {id:'survey-tally',duration:Math.min(600,steps*75+120),easing:'steps('+steps+',end)'});
      }
    }
  }
  summary.onclick=e=>{
    const btn=e.target.closest('[data-topic]');
    if(!btn||!valid()||btn.dataset.topic===topic)return;
    topic=btn.dataset.topic;
    showTopic(true);
  };
  function draw(){
    const expanded=new Set([...people.querySelectorAll('details[open]')].map(d=>d.recordId));
    const needle=search.value.trim().toLocaleLowerCase();
    const matches=rows.filter(r=>(filter.value===''||r.going===(filter.value==='yes'))&&
      (!needle||[r.name,...fields.map(q=>valueFor(q,r))].join(' ').toLocaleLowerCase().includes(needle)));
    el('[data-count]').textContent='顯示 '+matches.length+' / '+rows.length+' 人';
    people.replaceChildren();
    if(!matches.length&&hasLoaded){
      people.innerHTML=notice(rows.length?'查無符合的回覆。':'還沒有社員回覆。可複製上方連結供社員填寫。');
      return;
    }
    for(const row of matches){
      const detail=document.createElement('details');
      detail.className='sv-person';
      detail.recordId=row.id;
      detail.open=expanded.has(row.id);
      detail.innerHTML=`<summary><strong>${esc(row.name)}</strong>
        <span class="${row.going?'sv-yes':'sv-no'}">${row.going?'參加':'不參加'}</span>
        <time>${time(row.updatedAt)}</time></summary>
        <div class="sv-details">${fields.length?`<dl>${fields.map(q=>`<dt>${esc(q.label)}</dt><dd class="sv-copy">${esc(valueFor(q,row))}</dd>`).join('')}</dl>`:''}
        <p class="sv-note">首次回覆　${time(row.createdAt,true)}<br>最後修改　${time(row.updatedAt,true)}</p></div>`;
      people.append(detail);
    }
  }
  search.oninput=filter.onchange=draw;
  exporter.onclick=()=>{if(valid()&&rows.length)download(survey,rows);};
  el('[data-copy]').onclick=async()=>{
    const link=new URL(url,location.origin).href;
    try{await navigator.clipboard.writeText(link);msg.innerHTML=notice('已複製填答連結。');}
    catch{
      msg.innerHTML=notice('請複製這個連結。')+'<input readonly aria-label="填答連結">';
      const field=el('[data-msg] input');field.value=link;field.select();
    }
  };
  const locationPanel=el('[data-location]'),picker=el('[data-picker]'),apply=el('[data-apply]');
  let editing;
  locationPanel.ontoggle=()=>{
    if(!locationPanel.open)return;
    editing=survey;
    picker.innerHTML=locationPicker(editing);
    msg.replaceChildren();
  };
  apply.onclick=async()=>{
    if(!valid()||!open(survey)||apply.disabled||!editing)return;
    const selected=Object.fromEntries([...picker.querySelectorAll('[data-place]')].map(b=>[b.dataset.place,b.checked]));
    apply.disabled=true;
    try{
      await store.move(editing,selected);
      if(valid()){
        locationPanel.open=false;
        msg.innerHTML=notice('已更新發布位置。填答連結與回覆都會保留。');
      }
    }catch(e){if(valid()){
      if(survey.version!==editing.version)locationPanel.open=false;
      msg.innerHTML=notice(errorText(e),'alert');
    }}finally{apply.disabled=false;}
  };
  function phase(){
    el('[data-placed]').textContent=(open(survey)?'發布位置　':'原發布位置　')+channels(survey);
    locationPanel.hidden=!open(survey);
    close.hidden=!open(survey);
    el('[data-state]').textContent=stateLabel(survey);
    el('[data-state]').className=open(survey)?'sv-yes':'sv-note';
    el('[data-time]').textContent=survey.status==='closed'?'已於 '+time(survey.updatedAt)+' 截止（臺灣時間）':deadline(survey);
  }
  phase();
  close.onclick=async()=>{
    if(!valid()||!open(survey)||!confirm('確定立即截止「'+survey.title+'」？已送出的回覆會保留，社員將無法再填答或修改。'))return;
    close.disabled=true;
    try{
      await store.close(survey);
      if(valid()){close.hidden=true;msg.innerHTML=notice('已截止，所有回覆已保留。');}
    }catch(e){if(valid())msg.innerHTML=notice(errorText(e),'alert');}
    finally{close.disabled=false;}
  };
  dispose(alarm(survey,()=>{if(valid())phase();}));
  dispose(store.watch(survey.id,fresh=>{
    if(!valid())return;
    if(!fresh){fail(Error('找不到這份調查。'));return;}
    survey=fresh;phase();
  },fail));
  dispose(store.results(survey.id,all=>{
    if(!valid())return;
    const fold=el('.sv-groups')?.open;
    const first=!hasLoaded,focused=summary.contains(document.activeElement)?document.activeElement:null;
    rows=all;hasLoaded=true;
    const next=totals(survey,rows);
    if(next!==lastTotals){
      lastTotals=next;
      summary.innerHTML=next;
      showTopic(first);
    }
    if(fold===false&&el('.sv-groups'))el('.sv-groups').open=false;
    if(focused&&!focused.isConnected)summary.querySelector(focused.matches('summary')?'summary':'[aria-pressed="true"]')?.focus({preventScroll:true});
    exporter.disabled=!rows.length;
    draw();
  },fail));
}
