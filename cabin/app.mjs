import {ring,isWarden} from './warden.mjs?v=armor1';
import {awards,defaults,esc,slots,money,art,artLoader,compress} from './catalog.mjs?v=club19';
import {cottage,stainedGlass} from './cottage.mjs?v=g1';
import {activities} from './community.mjs?v=e1';
import {currentOfficer} from './authors.mjs?v=club19';
import {cabinStore} from './store.mjs?v=club19';

const tabs={closet:'我的收藏',shop:'造型商店',ledger:'守夜幣紀錄'};
const when=date=>date?.toDate().toLocaleString('zh-TW',{timeZone:'Asia/Taipei',hour12:false})||'';
const amount=(name,value=0,label='售價')=>`<label>${label}<input name="${name}" type="number" min="0" max="99999" step="1" required value="${value}"></label>`;
const errorText=e=>e.code==='permission-denied'?'權限不足，請確認帳號與幹部資格。':e.code?'讀取或儲存失敗，請確認連線並重新整理。':e.message;
function selectButtons(kind,options,current){
  return Object.entries(options).map(([value,label])=>`<button type="button" data-${kind}="${value}" aria-pressed="${current===value}">${label}</button>`).join('');
}
export function mount(root,user,role){
  const area=root.querySelector('[data-room]'),message=root.querySelector('[role=status]');
  const db=firebase.firestore(),store=cabinStore(db,user.uid),images=artLoader(db);
  const manager=role==='staff';
  const adminPage=manager&&root.dataset.cabin==='admin',admin=manager&&user.uid===window.BGCMemberLabPolicy.ADMIN_UID;
  const target=(!adminPage&&new URLSearchParams(location.search).get('uid'))||user.uid;
  const mine=target===user.uid;
  const abort=new AbortController(),{signal}=abort;
  let tab=location.hash==='#shop'?'shop':'closet',slot='avatar',state,draft,working=false,pendingImage='',revision=0;
  let activity,insignia,officer=isWarden(target),entered=false;
  const find=id=>state.items.find(p=>p.id===id);
  const own=id=>state.owned.has(id);
  function tell(text,failed=false){
    if(signal.aborted)return;
    message.textContent=text;message.classList.toggle('nw-error',failed);
  }
  function profile(){
    const hearth=manager&&(!draft.banner||draft.banner===defaults.banner||/^starter-color-[0-7]$/.test(draft.banner));
    const detail=hearth?cottage(!entered):'';
    entered=true;
    return `<div class="nw-card nw-profile">
      <div class="nw-cover${hearth?' nw-hearth':''}">${art(find(draft.banner))}${detail}</div>
      <div class="nw-person">
        <div class="nw-face club-face${officer?ring(target):''}"${officer?(isWarden(target)?' title="網站管理員"':' title="本屆幹部"'):''}>${art(find(draft.avatar))}</div>
        <div><strong>${esc(state.name)}</strong>${art(find(draft.title))}</div>
      </div>
      ${draft.bio?`<p class="nw-bio">${esc(draft.bio)}</p>`:''}
    </div>`;
  }
  function collection(){
    const shop=tab==='shop';
    const items=state.items.filter(p=>p.slot===slot&&(shop?p.active:own(p.id)));
    return `<div class="nw-card">
      <div class="nw-line nw-controls">${selectButtons('slot',slots,slot)}</div>
      <div class="nw-grid nw-${slot}">${items.map(p=>{
        const selected=p.id===draft[slot],owned=own(p.id);
        return `<div class="nw-item ${selected?'nw-selected':''}">
          <div class="nw-thumb">${art(p)}</div>
          ${p.slot!=='title'?`<b>${esc(p.name)}</b>`:''}
          <small>${esc(p.themeName||'社團典藏')} · ${owned?'已擁有':p.price?money(p.price)+' 幣':'免費'}</small>
          <div class="nw-line">
            <button type="button" data-try="${p.id}" aria-pressed="${selected}">${selected?(owned?'已選取':'預覽中'):owned?'選用':'預覽'}</button>
            ${owned?'':`<button data-buy="${p.id}" class="nw-primary">兌換</button>`}
          </div></div>`;
      }).join('')}</div>
      </div>`;
  }
  function ledger(){
    const opening=state.history.some(e=>e.kind==='opening');
    return `<section class="nw-card"><h2>成就獎勵</h2>
      <p>每項限領一次，開啟自己的小屋時核對並入帳。已達成的歷史紀錄也計入。</p>
      ${Object.entries(awards).map(([key,label])=>{
        const earned=state.history.find(e=>e.kind===key);
        return `<div class="nw-row"><span>${label}</span><b>${earned?'已領 '+money(earned.delta)+' 幣':state.policy[key]?money(state.policy[key])+' 幣':'尚未開放'}</b></div>`;
      }).join('')}
      ${admin&&!opening&&state.balance<99999?'<p><button data-opening>管理員一次性補至 99,999 幣</button></p>':''}
      </section><section class="nw-card"><h2>收支明細</h2>
      ${state.history.map(e=>`<div class="nw-row"><div>${esc(e.kind==='buy'?find(e.source)?.name:awards[e.kind]||'管理員測試額度')}
      <small>${esc(when(e.at))} · 第 ${e.seq} 筆</small></div>
      <div><b>${e.delta>0?'+':''}${money(e.delta)}</b><small>餘額 ${money(e.balance)}</small></div></div>`).join('')||'<p>尚無交易紀錄。</p>'}</section>`;
  }
  function home(){
    if(!mine)return profile()+'<a href="/cabin/">返回我的小屋</a>';
    const unowned=Object.keys(slots).some(s=>!own(draft[s]));
    const changed=['bio',...Object.keys(slots)].some(k=>state.look[k]!==draft[k]);
    return `<div class="nw-top">${manager?'<a href="/cabin/admin/">造型管理</a>':'<span>我的錢包</span>'}<strong class="nw-coins">◈ 守夜幣　${money(state.balance)}</strong></div>
      ${profile()}
      <div class="nw-line nw-tabs">${selectButtons('tab',tabs,tab)}</div>
      ${tab==='ledger'?ledger():`<div class="nw-card nw-edit">
        <label>小屋簡介<input type="text" name="bio" value="${esc(draft.bio)}" maxlength="160" placeholder="介紹自己喜歡的桌遊…"></label>
        <div class="nw-line"><button data-reset>還原</button><button class="nw-primary" data-save ${unowned?'disabled':''}>儲存造型</button></div>
        <small data-hint>${unowned?'預覽含未擁有的物品，請先兌換或還原。':changed?'尚未儲存。':'儲存後會同步更新文章及留言。'}</small>
      </div>${collection()}`}`;
  }
  function manage(){
    const custom=state.items.filter(p=>p.theme===undefined);
    return `<div class="nw-top"><a href="/cabin/">返回個人小屋</a><a href="/cabin/#shop">前往造型商店</a></div>
      <form class="nw-card" data-add>
        <h2>新增造型</h2>
        <div class="nw-line nw-controls">${selectButtons('slot',slots,slot)}</div>
        <div class="nw-fields"><label>${slots[slot]}名稱<input name="name" maxlength="32" required></label>${amount('price')}</div>
        ${slot==='title'?'<small>稱號會以文字徽章顯示。</small>':`<label>圖片 · ${slot==='avatar'?'正方形':'橫幅 4 比 1'}
          <input type="file" required name="image" accept="image/jpeg,image/webp,image/png"></label>
          <small>JPG、PNG 或 WebP，最大 10 MB。自動置中裁切，請確認你有權使用這張圖片。</small>
          <div data-preview class="nw-${slot}"></div>`}
        <button class="nw-primary" type="submit">確認上架</button>
      </form>
      ${admin?`<form class="nw-card" data-policy><h2>守夜幣發放設定</h2>
        <p>每項限領一次，設為 0 即暫停。調整後不追補差額，也不扣回已發放金額。</p>
        <div class="nw-fields">${Object.entries(awards).map(([k,label])=>amount(k,state.policy[k]||0,label)).join('')}</div>
        <button type="submit" class="nw-primary">儲存獎勵設定</button></form>`:''}
      <section class="nw-card"><h2>社團上架的造型 · ${custom.length}</h2>
        <p>下架後不再販售，已兌換者仍可使用。更換圖片時請另建新品。</p>
        ${custom.map(p=>`<form class="nw-product" data-revise="${p.id}">
          <div class="nw-sample">${art(p)}</div>
          <div>${esc(p.name)}<small>${slots[p.slot]} · ${p.active?'販售中':'已下架'}</small></div>
          ${amount('price',p.price)}
          <label><input type="checkbox" name="active" ${p.active?'checked':''}> 上架</label><button type="submit">更新</button>
        </form>`).join('')||'<small>尚未上架自訂造型。</small>'}</section>`;
  }

  function render(){
    if(signal.aborted)return;
    ++revision;pendingImage='';
    area.innerHTML=adminPage?manage():home();
    if(!adminPage) {
      activity??=activities(db,target,signal);
      area.querySelector('.nw-profile').after(activity);
      if(!officer)insignia??=currentOfficer(db,target).then(ok=>{
        if(signal.aborted||!ok)return;
        officer=true;
        const frame=area.querySelector('.nw-face');
        if(frame){frame.classList.add('club-officer');frame.title='本屆幹部';}
      });
    }
    images.scan(area);
  }
  async function refresh(note='',keep=false,awardsCheck=false){
    if(target.includes('/')||target.length>128)throw Error('小屋連結無效。');
    const load=()=>store.load(target,adminPage);
    let data=await load(),earned=[];
    if(awardsCheck&&mine&&!adminPage&&!signal.aborted){
      try{
        const credits=await store.syncAwards(data.policy);
        if(credits.length){
          note='守夜幣已入帳 · '+credits.join('、');
          data=await load();
          if(manager)earned=credits;
        }
      }catch{note='部分獎勵暫時無法核對，下次進入小屋時會重新確認。';}
    }
    if(signal.aborted)return;
    state=data;
    if(!keep||!draft)draft={...data.look};
    render();tell(note);
    if(earned.length){
      message.textContent='成就達成，守夜幣已入帳';
      for(const label of earned){
        const badge=document.createElement('span');
        badge.className='nw-credit';
        badge.textContent=label;
        message.append(badge);
      }
    }
  }
  async function run(action){
    if(signal.aborted||working)return;
    working=true;area.inert=true;area.setAttribute('aria-busy','true');
    tell('處理中…');
    try{await action();}
    catch(e){tell(errorText(e),true);}
    finally{
      working=false;
      if(!signal.aborted){area.inert=false;area.removeAttribute('aria-busy');}
    }
  }
  area.inert=false;
  area.removeAttribute('aria-busy');
  function confirmPurchase(p){
    if(p.price>state.balance){tell('守夜幣不足，沒有扣款。',true);return;}
    if(!confirm(`用 ${money(p.price)} 守夜幣兌換「${p.name}」？\n兌換後將剩下 ${money(state.balance-p.price)} 幣。`))return;
    run(async()=>{
      const bought=await store.record('buy',p.id,p.price);
      draft[p.slot]=p.id;
      await refresh(bought?'兌換成功，已加入收藏。請儲存造型以套用。':'已擁有，沒有重複扣款。',true);
    });
  }
  area.addEventListener('click',ev=>{
    const button=ev.target.closest('button');
    if(!button||working||!state)return;
    const d=button.dataset;
    if(d.slot){slot=d.slot;render();tell('');return;}
    if(adminPage||!mine)return;
    if(d.tab){tab=d.tab;render();tell('');}
    if(d.try){
      const p=find(d.try),ribbon=manager&&p.slot==='title'&&draft.title!==p.id;
      const oldBanner=manager&&p.slot==='banner'&&draft.banner!==p.id&&area.querySelector('.nw-cover>.nw-art');
      draft[p.slot]=p.id;render();
      const card=area.querySelector('.nw-profile');
      if(card.getBoundingClientRect().top<0)card.scrollIntoView({block:'center'});
      if(oldBanner)stainedGlass(card.querySelector('.nw-cover'),oldBanner);
      if(ribbon&&!matchMedia('(prefers-reduced-motion: reduce)').matches){
        card.querySelector('.nw-medal')?.animate?.([
          {clipPath:'inset(0 49% round 8px)',transform:'scaleY(.72)',filter:'brightness(1.35)'},
          {clipPath:'inset(0 0 round 8px)',transform:'scaleY(1.1)',filter:'brightness(1.14)',offset:.74},
          {clipPath:'inset(0 0 round 8px)',transform:'scaleY(1)',filter:'brightness(1)'}
        ],{duration:420,easing:'cubic-bezier(.2,.66,.26,1)'});
      }
      tell(own(p.id)?'已選取，儲存後套用。':'試穿預覽，不會扣款。');
    }
    if(d.buy)confirmPurchase(find(d.buy));
    if('reset' in d){
      const oldBanner=manager&&state.look.banner!==draft.banner&&area.querySelector('.nw-cover>.nw-art');
      draft={...state.look};render();tell('已還原。');
      if(oldBanner)stainedGlass(area.querySelector('.nw-cover'),oldBanner);
    }
    if('save' in d)run(async()=>{
      await store.save(draft,state.look);
      await refresh('造型已儲存，文章與留言會顯示新造型。');
    });
    if('opening' in d&&admin&&confirm('將管理員的正式守夜幣餘額補至 99,999 幣？此操作只能執行一次。'))run(async()=>{
      await store.record('opening');
      await refresh('已核對管理員額度。',true);
    });
  },{signal});
  area.addEventListener('input',ev=>{
    if(ev.target.name==='bio'){
      draft.bio=ev.target.value;
      if(!area.querySelector('[data-save]').disabled)area.querySelector('[data-hint]').textContent='尚未儲存。';
    }
  },{signal});
  area.addEventListener('change',async ev=>{
    if(ev.target.name!=='image')return;
    const id=++revision,file=ev.target.files[0],preview=area.querySelector('[data-preview]');
    pendingImage='';preview.replaceChildren();
    if(!file)return;
    tell('正在準備縮圖…');
    try{
      const jpeg=await compress(file,slot);
      if(id!==revision||signal.aborted)return;
      pendingImage=jpeg;
      const img=new Image();img.src=jpeg;img.alt='上架預覽';preview.append(img);tell('請確認裁切範圍後再上架。');
    }catch(e){if(id===revision){ev.target.value='';tell(e.message,true);}}
  },{signal});
  area.addEventListener('submit',ev=>{
    ev.preventDefault();
    if(!adminPage||working)return;
    const form=ev.target,fields=Object.fromEntries(new FormData(form));
    const item=find(form.dataset.revise);
    if(item&&!confirm('確定更新「'+item.name+'」的價格及上架狀態？'))return;
    run(async()=>{
      if(form.hasAttribute('data-add'))await store.upload(slot,fields.name,fields.price,pendingImage);
      else if(item)await store.revise(item,fields.price,!!fields.active);
      else if(admin&&form.hasAttribute('data-policy'))await store.configure(fields);
      else return;
      await refresh('已儲存變更。');
    });
  },{signal});
  run(()=>refresh('',false,true));
  return ()=>{abort.abort();images.clear();area.replaceChildren();};
}
