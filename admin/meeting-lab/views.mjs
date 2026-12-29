import {esc} from '../../meetings/game-view.mjs?v=d1';
import {guestOwner,guestApproved} from '../../registrations/guest.mjs?v=g1';
import {choiceLabel} from '../../registrations/survey.mjs?v=tw2';
import {members,phase,approved,isFinal,estimate,maximum} from './state.mjs?v=1';

const clock=new Intl.DateTimeFormat('zh-TW',{timeZone:'Asia/Taipei',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
export const time=t=>clock.format(t);
export const local=t=>new Date(t+8*3600000).toISOString().slice(0,16);
export const parse=value=>value?Date.parse(value+'+08:00'):null;
const action=(id,copy,style='',uid='')=>`<button type="button" class="lab-btn ${style}" data-lab="${id}"${uid?' data-player="'+esc(uid)+'"':''}>${copy}</button>`;
const dateInput=(name,label,t,optional=false)=>`<label>${label}<input name="${name}" type="datetime-local" ${optional?'':'required'} value="${t?local(t):''}"></label>`;
const submit=copy=>`<button class="lab-btn primary" type="submit">${copy}</button>`;
const titleInput=name=>`<label class="lab-wide">測試例會名稱<input name="title" required maxlength="100" value="${esc(name)}"></label>`;
export function shell(){
 return `<header class="lab-safety">
  <svg width="39" height="42" aria-hidden="true" viewBox="0 0 44 48" fill="none" stroke="currentColor" stroke-linejoin="round" stroke-width="2">
   <path d="M15 4H29L29 8H27V18L40 39Q42 44 35 44H9Q2 44 4 39L17 18V8H15Z"/><path d="M16 8H28M7 35L13 28Q20 24 24 27T33 28L39 40Q40 42 36 42H8Q4 42 7 35Z" fill="currentColor" opacity=".22"/>
   <path d="M23 29L30 34 23 40 16 34Z M16 34H30M23 29V40M6 12H14M10 8V16M34 17H40M37 14V20"/>
  </svg>
  <div><strong>管理員專用 · 本機測試</strong><p>不會發通知、私訊桌長或發放點數。資料只存在這個瀏覽器，與正式例會分開。</p></div>
 </header>
 <div data-lab-status role="status" aria-live="polite"></div>
 <div data-lab-work></div>`;
}
export function setup(now=Date.now()){
 return `<div class="lab-intro">
   <h2>從哪裡開始？</h2>
   <p>想先試選位，可以載入範例。6 位虛擬社員中已有 5 位報名，包含兩位有意開桌的社員和一筆攜伴申請。你可以替第 1 位試填。</p>
   ${action('example','載入範例場次','primary')}
  </div>
  <form class="lab-stack" data-lab-form="new">
   <h2>自行建立測試場次</h2>
   <div class="lab-fields">
    ${titleInput('例會流程測試')}
    <label>發布方式<select name="mode"><option value="now">立即開放報名</option><option value="later">指定時間</option></select></label>
    <label>虛擬社員人數<input type="number" name="count" min="1" max="${maximum}" required value="6"></label>
    <div data-lab-publish hidden>${dateInput('opens','預定開放報名',now+900000,true)}</div>
    ${dateInput('deadline','報名截止',now+3600000)}
   </div>
   <p class="lab-sub">時間採臺灣時間。開放後可以新增虛擬社員，或手動推進到下一步。請用化名測試。</p>
   ${submit('建立測試場次')}
  </form>`;
}
const tabs=[['signup','例會報名'],['people','名單審核'],['plan','例會排桌'],['seats','例會選位']];
export function heading(s,tab){
 const people=members(s),hosts=people.filter(p=>p.choice!=='不開桌').length;
 const count=people.length+approved(s);
 const wait=people.filter(p=>p.guest&&!p.guestDecision).length;
 const taken=Object.keys(s.meeting?.places||{}).length;
 return `<div class="lab-round">
   <div class="lab-line"><h2>${esc(s.name)}</h2><b class="lab-state">${phase(s)}</b></div>
   <div class="lab-counts"><span>報名 <b>${people.length}／${s.people.length}</b></span><span>有意開桌 <b>${hosts}</b></span><span>核准攜伴 <b>${approved(s)}</b></span><span>入座 <b>${taken}／${count}</b></span></div>
   <div class="lab-line lab-meta"><span>${s.state==='pending'?'預計開放 '+time(s.opens)+' · ':''}${s.state==='cancelled'?'測試已取消':s.meeting?'共 '+s.meeting.tables.length+' 桌 · 例會 '+time(s.meeting.when):'截止 '+time(s.deadline)}</span>
    ${action('refresh','↻ 更新測試資料','plain')}</div>
  </div>
  <nav aria-label="測試步驟" class="lab-tabs">${tabs.map(([id,label])=>`<button type="button" data-lab-tab="${id}" ${id===tab?'aria-current="page"':''}>${label}${id==='people'&&wait&&!isFinal(s)?'<i aria-label="攜伴待審核"></i>':''}</button>`).join('')}</nav>
  <div data-lab-panel></div>
  <footer class="lab-bottom"><small>同一瀏覽器開兩個分頁，分別選擇虛擬社員就能測試搶位。</small>
   <div class="lab-actions">${!isFinal(s)?action('cancel','取消測試例會','plain'):''}${action('clear','清除本場並重來','warn')}</div>
  </footer>`;
}
export function picker(s,uid){
 return `<label class="lab-id">目前模擬身分
  <select data-lab-player>${s.people.map(p=>{
   const entry=s.entries[p.uid];
   const seat=s.meeting?.places[p.uid],t=s.meeting?.tables.find(t=>t.id===seat?.table);
   const text=!entry?'未報名':t?t.name+' 第 '+seat.seat+' 席':choiceLabel(entry.choice);
   return '<option value="'+esc(p.uid)+'" '+(p.uid===uid?'selected':'')+'>'+esc(p.name+' · '+text)+'</option>';
  }).join('')}</select>
 </label>`;
}
export function editActors(s){
 if(s.meeting||isFinal(s))return '';
 return `<details class="lab-actors"><summary>新增或移除虛擬社員</summary>
  <form class="lab-actions" data-lab-form="add">
   <label>虛擬姓名（留白自動命名）<input name="alias" autocomplete="off" maxlength="24" placeholder="例如 小狐狸"></label>
   ${submit('新增 1 位')}${action('add-five','快速新增 5 位')}
  </form>
  <p class="lab-sub">只供這場測試使用，最多 ${maximum} 位。移除已報名的虛擬人前，請先取消他的報名。</p>
  <div class="lab-actions">${s.people.filter(p=>!s.entries[p.uid]).map(p=>action('remove','移除 '+esc(p.name),'plain',p.uid)).join('')}</div>
 </details>`;
}
export const responseActions=(s,uid)=>`<div class="lab-actions">
 ${s.state==='open'&&s.entries[uid]?action('withdraw','取消本場報名','warn'):''}
 ${action('people','查看名單與審核攜伴')}
</div>`;
export function publication(s){
 if(isFinal(s))return '';
 if(s.meeting)return s.meeting.tables.length?'':action('reopen','重開報名 1 小時');
 return `<div class="lab-actions">
  ${s.state==='pending'?action('publish','立即開放報名','primary'):
    (members(s).length<s.people.length?action('fill','其餘人一鍵報名（不開桌）'):'')+action('close','截止報名並排桌','primary')}
 </div>
 <details class="lab-options"><summary>修改場次名稱與截止時間</summary>
 <form class="lab-fields" data-lab-form="edit">${titleInput(s.name)}${dateInput('deadline','報名截止',s.deadline)}${submit('儲存變更')}</form></details>`;
}
export function peoplePage(s){
 const finished=isFinal(s);
 return `<div class="lab-stack">${publication(s)}${editActors(s)}</div>
  <div id="club-rounds" data-view="admin" class="lab-roster">
   ${s.people.map(({uid,name})=>{
    const p=s.entries[uid];
    return `<section class="lab-line-item">
      <div class="lab-line"><strong>${esc(name)}</strong>
       ${s.state==='open'?action('act',p?'查看或修改':'替他報名','plain',uid):!p?'<span>未報名</span>':''}
       ${p&&s.meeting&&!finished?'<label class="lab-check"><input type="checkbox" data-lab-leave="'+esc(uid)+'" '+(s.leave.includes(uid)?'checked':'')+'> 請假</label>':''}</div>
      ${p?'<div data-lab-response="'+esc(uid)+'"></div>':''}
      ${p?.guest&&!finished?`<div class="lab-actions">${!guestApproved(p)?action('approve','同意攜伴','',uid):''}${p.guestDecision?.status!=='rejected'?action('reject','拒絕攜伴','warn',uid):''}</div>`:''}
     </section>`;
   }).join('')}
  </div>`;
}
export function beforePlan(s){
 if(isFinal(s))return outcome(s);
 return `<div class="lab-stack"><h2>先完成報名</h2><p>截止後就能依照報名回覆排桌，也可以手動指定桌長。</p>${publication(s)}</div>`;
}
export function plan(s){
 const m=s.meeting;
 if(!m||isFinal(s))return beforePlan(s);
 const pending=members(s).filter(p=>p.guest&&!p.guestDecision).length;
 return `<div class="lab-stack">
   ${pending?'<div class="lab-actions"><span>還有 '+pending+' 筆攜伴待審核，未計入所需座位。</span>'+action('people','前往審核','plain')+'</div>':''}
   <h2>安排桌次</h2>
   ${!members(s).length?'<p>目前沒有人報名，重開報名後可重新填寫。</p>'+publication(s):''}
   <div id="meeting-app" data-page="admin" class="meeting-office"><div class="tables-panel"><div data-planner></div></div></div>
   ${m.tables.length?`<form class="lab-stack" data-lab-form="schedule">
    <h2>開放選位</h2>
    <p class="lab-sub">已排 ${m.tables.length} 桌。可指定時間先預覽，或直接開放選位。儲存後只有本機看得到。</p>
    <div class="lab-fields">
     <label>例會地點<input name="location" required maxlength="100" value="${esc(m.location)}"></label>
     ${dateInput('when','例會開始',m.when)}
     ${dateInput('previewAt','開放預覽（留白立即預覽）',m.previewAt,true)}
     ${dateInput('opens','開放選位',m.opens)}
    </div>
    <div class="lab-actions">
     <label class="lab-check"><input name="cancel" type="checkbox" ${m.cancel?'checked':''}>允許取消座位</label>
     <label class="lab-check"><input name="swap" type="checkbox" ${m.swap?'checked':''}>允許換位</label>
    </div>
    <div class="lab-actions">
     <button type="submit" name="mode" value="now" class="lab-btn primary">立即開放選位</button>
     <button type="submit" name="mode" value="timed" class="lab-btn">依時間開放</button>
     <button type="submit" name="mode" value="draft" class="lab-btn plain">存為草稿</button>
    </div>
   </form>
   ${seated(s)}
   <details class="lab-options"><summary>結束測試並試算點數</summary>
    <p>只列出試算結果。桌長不重複領參加點數，未入座、請假和攜伴都不計點。</p>
    <form data-lab-form="end" class="lab-fields">
     <label>桌長點數<input type="number" name="host" required min="0" max="999999" value="${s.rates.host}"></label>
     <label>參加點數<input type="number" name="attendee" required min="0" max="999999" value="${s.rates.attendee}"></label>
     ${submit('結束並試算')}
    </form>
   </details>`:''}
  </div>`;
}
function seated(s){
 const m=s.meeting;
 const label=uid=>m.roster[uid]||(s.entries[guestOwner(uid)]?.guestName||'朋友')+'（攜伴）';
 return '<section class="lab-results"><h2>選位名單</h2>'+m.tables.map(t=>{
  const seats=Object.entries(m.places).filter(([,p])=>p.table===t.id).sort(([,a],[,b])=>Number(a.seat)-Number(b.seat));
  return '<div class="lab-line-item"><strong>'+esc(t.name+'　'+t.games.join('、'))+'</strong><p>'+seats.map(([uid,p])=>
   esc(p.seat+' 席 '+label(uid)+(uid===t.host?'（桌長）':''))).join('、')+'</p></div>';
 }).join('')+'</section>';
}
export function outcome(s){
 if(s.state==='cancelled')return '<h2>本次測試已取消</h2><p>已停止報名與選位。可到名單審核查看報名紀錄，或清除本場再試一次。</p>';
 const m=s.meeting;
 return `<h2>測試已結束</h2><p>以下只供試算，沒有更動社員點數。</p>
 ${seated(s)}<h2>點數試算</h2>
 ${estimate(s).map(({uid,role,points})=>`<div class="lab-line lab-line-item">
 <span>${esc(m.roster[uid])} · ${s.leave.includes(uid)?'請假':role==='host'?'桌長':role?'參加':'未入座'}</span><strong>+${points} 點</strong></div>`).join('')}`;
}
export function waiting(s){
 if(isFinal(s))return outcome(s);
 if(!s.meeting)return beforePlan(s);
 const m=s.meeting;
 return `<div class="lab-stack"><h2>${m.pilotSeats?'尚未開放預覽':'尚未開放選位'}</h2>
 <p>${m.pilotSeats?'預覽將於 '+time(m.previewAt)+' 開始，屆時自動更新。':'請先在排桌頁儲存桌次，再設定開放時間。'}</p>
 ${action('plan','前往排桌')}</div>`;
}
