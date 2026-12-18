// Browser checks on the local fixture server only.
const id=new URL(import.meta.url).searchParams.get('id');
if(location.origin!=='http://127.0.0.1:8271'||!/^round-[a-f0-9]{20}$/.test(id))throw Error('請使用本機預覽。');
const pre=document.querySelector('pre'),wait=ms=>new Promise(ok=>setTimeout(ok,ms));
function check(ok,label){if(!ok)throw Error(label);pre.textContent+='\n通過 '+label;}
async function until(fn,label){
 for(let i=0;i<200;i++){if(fn())return;await wait(60);}
 throw Error('等候逾時 '+label);
}
async function panel(view,query,selector,meetingId=id){
 const frame=document.createElement('iframe');
 frame.src='/'+view+'?id='+meetingId+'&'+query;
 frame.width=390;frame.height=1200;frame.style.cssText='border:0;vertical-align:top';
 document.body.append(frame);
 const q=s=>frame.contentDocument?.querySelector(s);
 const qa=s=>Array.from(frame.contentDocument.querySelectorAll(s));
 const set=(s,v)=>{
  const el=typeof s==='string'?q(s):s;
  el.value=v;el.dispatchEvent(new Event('change',{bubbles:true}));
 };
 await until(()=>q(selector),view);
 const sizes=async(label)=>{
  for(const width of [320,390,768,1100]){
   frame.width=width;await wait(80);
   const doc=frame.contentDocument;
   const problems=qa('#meeting-app,.tabletop,.game-option,.game-rack,.game-preview,.game-guide,.option-line,.toolbar,.panel,fieldset,#game-covers,.cover-picker,.cover-work,.cover-actions')
    .filter(e=>e.clientWidth&&e.scrollWidth>e.clientWidth+2).map(e=>e.className+' '+e.scrollWidth+'/'+e.clientWidth);
   check(!problems.length&&doc.documentElement.scrollWidth<=doc.documentElement.clientWidth+2,label+' '+width+'px '+problems.join());
  }
  frame.width=390;
 };
 return {q,qa,set,frame,sizes};
}
async function gamesTest(){
 const a=await panel('manager','dark','.game-option select');
 const pick='[data-kind="table"][data-id=""] ',open=()=>{a.q(pick).closest('details').open=true;};
 open();
 check(!a.q('[name=games]')&&!a.q('[name=picture]'),'報名場次只能從本場選單開桌');
 const titles=a.qa('.game-option option').map(o=>o.value);
 check(titles.length===12&&titles.filter(t=>['花磚物語','Azul'].includes(t)).length===1,'中英文去重，保留兩套劇本的所有選項');
 a.set(pick+'[name=host]',a.qa(pick+'[name=host] option')[2].value);
 for(const [i,name] of ['機密代號','花磚物語','阿瓦隆'].entries()){
  if(i)a.q(pick+'.add-game').click();
  const s=a.qa(pick+'.game-option select')[i];
  if(i)check(Array.from(s.options).find(x=>x.value==='機密代號').disabled,'同桌已選遊戲在後續選單停用');
  a.set(s,name);
 }
 check(a.qa('.game-preview img').length===3,'三款遊戲有三張預覽圖');
 a.q('.game-preview details').open=true;
 a.q('[data-tip]').value='隨時確認有沒有指向刺客。';
 a.q('[name=description]').value='新手友善';
 await a.sizes('多遊戲管理');
 a.q(pick+'button:not([type])').click();
 await until(()=>a.qa('[data-kind="table"]').length===2&&a.q('.game-option'),'建立桌次');
 const s='[data-kind="settings"] ';
 a.set(s+'[name=status]','開放選位');check(!a.q(s+'[name=pilotSeats]')&&!a.q(s+'[name=closes]'),'不再顯示額外測試開關與選位截止');
 a.q(s+'button').click();
 await until(()=>a.q(s+'[name=status]')?.value==='開放選位'&&a.qa('[data-kind="table"]').length===2&&a.q('[data-tip]')?.value==='隨時確認有沒有指向刺客。','重新載入圖文');
 const me=await panel('seat','slow','.table-pick');
 check(me.qa('.tabletop .game-tile').length===3&&!me.q('[data-kind]'),'測試社員看到三遊戲，無管理入口');
 me.q('#table-guide').open=true;
 await until(()=>me.q('#table-guide')?.textContent.includes('隨時確認有沒有指向刺客。'),'自訂攻略');
 check(me.qa('#table-guide .game-guide').length===3&&me.qa('#table-guide img').length===3,'簡介逐款提供圖片、玩法與攻略');
 await until(()=>me.qa('.tabletop img').some(el=>new URL(el.src).searchParams.has('slow')&&!el.complete),'刻意延後封面載入');
 check(me.qa('.tabletop img').every(el=>new URL(el.src).searchParams.has('slow')&&!el.complete),'三張圖均延後四秒載入');
 const pending=a.q(pick+'[name=name]');
 pending.value='幹部輸入中';
 me.q('.table-pick').click();
 await until(()=>me.q('.chair.mine'),'選位');
 check(me.q('.chair.mine').dataset.seat==='2'&&me.qa('.tabletop img').every(el=>!el.complete),'封面尚未完成也可自動遞補，跳過桌長席');
 await until(()=>a.q('[data-seat-results]')?.textContent.includes('2 席 小木偶'),'幹部看到社員入座');
 check(a.q(pick+'[name=name]')===pending&&pending.value==='幹部輸入中','同步選位不會清除尚未儲存的桌次');
 me.q('[data-seat="4"]').click();
 await until(()=>me.q('.chair.mine')?.dataset.seat==='4','換位');
 check(me.qa('.chair.mine').length===1,'指定椅子換位只保留一席');
 me.q('[data-action=refresh]').click();
 await until(()=>me.q('#meeting-msg')?.textContent.includes('座位已更新'),'伺服器重整');
 check(me.q('#table-guide').open&&me.q('.chair.mine').dataset.seat==='4','重整後保留座位、場次與展開的簡介');
 await me.sizes('選位亮色');
 me.q('[data-action=cancel]').click();
 await until(()=>!me.q('.chair.mine'),'取消選位');
 await fetch('/test-opening?id='+id,{method:'POST'});
 await until(()=>me.q('.table-pick')?.disabled,'開放前停用');
 await until(()=>me.q('.table-pick')&&!me.q('.table-pick').disabled,'到點自動開放');
 check(!me.q('[data-seat="2"]').disabled,'到達開放時間自動啟用座位');
 await until(()=>me.qa('.tabletop img').length===3&&me.qa('.tabletop img').every(img=>img.naturalWidth),'延後的封面');
 check(me.qa('.tabletop img').length===3,'圖文補齊不影響座位');
 a.frame.remove();me.frame.remove();
 const denied=await panel('manager','tester','#meeting-app');
 await wait(500);
 check(!denied.q('[data-kind]')&&!denied.q('[data-offers]'),'測試社員無法進入管理介面或看到候選名單');
 denied.frame.remove();
 pre.textContent+='\n完成多款遊戲開桌及選位驗收';
}
async function coverTest(next){
 if(!/^round-[a-f0-9]{20}$/.test(next))throw Error('只接受隔離測試資料。');
 const planning=await panel('manager','dark','[data-manage-cover]');
 const game=planning.q('.game-option select').value;
 const manager=()=>panel('library','asAdmin&dark&game='+encodeURIComponent(game)+'#covers','[data-cover-choice]');
 const staff=await manager(),other=await manager(),me=await panel('seat','','.table-pick');
 check(!planning.q('#game-covers')&&planning.q('[data-manage-cover]').getAttribute('href')==='/meetings/library/?game='+encodeURIComponent(game)+'#covers','桌次只提供獨立資料庫入口');
 const tile=(p,index=0)=>p.qa('.tabletop .game-tile')[index];
 const src=(p,index=0)=>tile(p,index)?.querySelector('img')?.getAttribute('src')||'';
 const input='#game-covers input[type=file]',submit='[data-save-cover]',message='[data-cover-msg]';
 const ready=p=>p.q(input)&&!p.q(input).disabled;
 const box=(p,index=0)=>{
  p.set('[data-cover-choice]',index?'game:殖民火星':'other');
  if(!index){p.q('#game-covers input[type=text]').value=game;p.q('[data-find-cover]').click();}
 };
 const upload=async(p,source)=>{
  const file=p.q(input),win=p.frame.contentWindow,list=new win.DataTransfer();
  const blob=source==='bad'?new Blob(['invalid'],{type:'image/webp'}):await (await fetch('/meetings/covers/'+source+'.webp')).blob();
  list.items.add(new win.File([blob],source+'.webp',{type:blob.type}));
  file.files=list.files;
  file.dispatchEvent(new win.Event('change',{bubbles:true}));
  await until(()=>!p.q(submit).disabled||p.q(message).classList.contains('form-error'),'壓縮圖片');
 };
 me.q('#table-guide').open=true;
 check(!me.q('#game-covers')&&!me.q('[data-manage-cover]'),'選位頁無上傳工具');
 check(!src(me)&&!tile(me).querySelector('.game-back')&&!tile(me).querySelector('.game-art').textContent.trim()&&tile(me).textContent.includes(game),'無圖只保留遊戲名，圖片區留白');
 check(!me.q('.game-guide').querySelector('img'),'簡介無代用圖片');
 const untouched=src(me,2);
 check(untouched.includes('/bohnanza.webp?')&&me.qa('.game-guide')[2].querySelector('img')?.getAttribute('src')===untouched,'種豆得豆的桌面與簡介使用同一張官方外盒圖');
 const added=me.qa('.game-guide')[3];
 check(src(me,3).includes('/bgg-174430.webp?')&&added.querySelector('img')?.getAttribute('src')===src(me,3)&&
  added.querySelector('a[href="https://boardgamegeek.com/boardgame/174430"]')&&added.textContent.includes('入門攻略'),'新增款的桌面及簡介均有壓縮盒圖、玩法、攻略與來源');
 check(!me.qa('img').some(im=>im.src.includes('bgg-397598')),'沒有下載未開桌的圖');
 const air=me.qa('.game-guide')[4];
 check(src(me,4).includes('/bgg-247367.webp?')&&air.querySelector('img')?.getAttribute('src')===src(me,4)&&
  air.querySelector('a[href="https://boardgamegeek.com/boardgame/247367"]')&&air.textContent.includes('入門攻略'),'本批新增款用英文報名後顯示封面、玩法、攻略與來源');
 // The links on the tables deep-link to the corresponding cover.
 await until(()=>ready(staff)&&ready(other),'管理員連線讀取');
 check(staff.q('#game-covers').open&&staff.q('[data-cover-title]').textContent===game,'從桌次直接開啟正確的桌遊');
 await upload(staff,'bad');
 check(staff.q(submit).disabled&&staff.q(message).textContent.includes('失敗'),'拒絕損毀圖檔');
 await upload(staff,'azul');
 const preview=staff.q('[data-preview] img').src;
 check(preview.startsWith('data:image/')&&preview.length<=24000&&!src(me),'本機壓縮和預覽，不提前更新社員畫面');
 staff.q('[data-discard-cover]').click();
 check(!staff.q('[data-preview] img')&&!src(me)&&staff.q(submit).disabled,'取消選圖不寫入');
 await upload(staff,'azul');await upload(other,'codenames');
 await staff.sizes('深色封面管理');
 const editing=planning.q('[name=description]');editing.value='未儲存的備註';
 staff.q(submit).click();
 await until(()=>src(me)===preview&&staff.q(message).textContent.includes('已儲存'),'儲存與跨畫面切換');
 check(me.q('.game-guide img').src===preview,'第一款封面即時套用到桌面和簡介');
 check(other.q(submit).disabled&&other.q(message).classList.contains('form-error'),'另一個編輯視窗的舊草稿不會覆蓋新版');
 other.frame.remove();
 check(planning.q('[name=description]')===editing&&editing.value==='未儲存的備註','儲存共用封面不重建桌次或清除編輯中欄位');
 const originalArt=src(me,3);
 check(src(me,2)===untouched,'切換前同桌其他遊戲封面未被變更');
 await fetch('/test-current?id='+next,{method:'POST'});
 await until(()=>tile(me)?.textContent.includes('BGG:3.1'),'原視窗自動切到新一場');
 const second=await panel('seat','dark','.table-pick',id);
 check(!second.q('#pick')&&!me.q('#pick'),'舊網址也只能檢視最新開放的場次');
 await until(()=>src(second)===preview,'下一場套用');
 // A new event replaces the old guide. Open this event's guide before refreshing.
 me.q('#table-guide').open=true;
 check(tile(second).textContent.includes('BGG:3.1')&&src(second)===preview,'不同場次相同遊戲、額外的 BGG 難度均共用封面');
 check(originalArt===src(second,2),'新收錄的中文名與英文名跨場次共用同一張外盒圖');
 box(staff,1);await until(()=>ready(staff),'內建圖已有資料');
 // The shared upload from a previous run intentionally survives across meetings.
 const previous=staff.q('[data-preview] img').src;
 await until(()=>tile(me,1).querySelector('img')?.src===previous&&tile(second,1).querySelector('img')?.src===previous,'讀取管理員與社員共同看到的版本');
 check(previous.startsWith('data:image/')?staff.q('[data-preview-caption]').textContent==='共用封面':previous.includes('/mars.webp?'),'殖民火星使用官方圖或上次測試儲存的共用封面');
 let replacement='codenames';
 await upload(staff,replacement);
 if(staff.q('[data-preview] img').src===previous){
  replacement='codenames-duet';
  await upload(staff,replacement);
 }
 const mars=staff.q('[data-preview] img').src;
 check(previous!==mars&&mars.startsWith('data:image/'),'本次確實更換不同的圖片');
 staff.q(submit).click();
 await until(()=>src(second,1)===mars&&src(me,1)===mars&&staff.q(message).textContent.includes('已儲存'),'套用手動圖');
 check(src(me)===preview&&src(me,2)===originalArt&&tile(second,1).textContent.includes('Terraforming Mars'),'上傳圖優先於現有圖片，中英文共用，不影響同桌其他款');
 box(staff);await until(()=>ready(staff),'更換前讀取');
 await upload(staff,replacement);staff.q(submit).click();
 await until(()=>src(me)===mars&&src(second)===mars&&staff.q(message).textContent.includes('已儲存'),'更換既有圖');
 me.q('[data-action=refresh]').click();
 await until(()=>me.q('#meeting-msg')?.textContent.includes('座位已更新')&&src(me)===mars,'重整後保留新圖');
 check(me.q('#table-guide').open&&me.q('.game-guide img').src===mars,'更換後保留簡介及其新圖');
 await second.sizes('深色選位');
 for(const view of [staff,me,second,planning])view.frame.remove();
 const bright=await panel('library','asAdmin#covers','[data-cover-choice]',next);
 bright.q('#game-covers').open=true;
 const search=value=>{
  const field=bright.q('[data-cover-search]');
  field.value=value;field.dispatchEvent(new Event('input',{bubbles:true}));
 };
 const found=()=>bright.qa('[data-cover-choice] option').map(option=>option.value).filter(value=>value.startsWith('game:'));
 check(found().length>=657,'封面管理顯示可用桌遊');
 search('幽暗港灣');
 check(found().length===1&&found()[0]==='game:幽港迷城','中文別名查到本場用英文報名的遊戲，只出現一次');
 search('Air, Land, & Sea');
 check(found().length===1&&found()[0]==='game:海陸空','含標點的英文名稱對應同一款中文桌遊');
 search('BGG #146791');
 check(found().length===1&&found()[0].includes('硫磺之影'),'用編號查到新增批次最後一款');
 bright.set('[data-cover-choice]',found()[0]);
 await until(()=>ready(bright)&&bright.q('[data-preview] img')?.naturalWidth>0&&bright.q('[data-preview] img').src.includes('/bgg-146791.webp?'),'確認新增外盒可載入');
 check(bright.q('[data-credit]').textContent.includes('綜合排名第 677 名')&&!bright.q('.game-option'),'顯示新盒圖來源，封面管理與例會開桌分開');
 bright.set('[data-cover-choice]','');
 search('imperium uprising');
 const match=found()[0];
 check(found().length===1&&match.includes('起義')&&!bright.qa('.game-option option').some(o=>o.value.includes('起義')),'可用英文搜尋其他桌遊，不會擴大本場開桌清單');
 bright.set('[data-cover-choice]',match);
 await until(()=>ready(bright)&&bright.q('[data-preview] img')?.src.includes('/bgg-397598.webp?'),'檢視新增款的預設封面');
 check(bright.q('[data-credit]').textContent.includes('BGG 編號 397598')&&bright.q('[data-credit]').textContent.includes('綜合排名第 5 名'),'封面管理分別顯示編號和排名');
 await upload(bright,'azul');
 search('無結果的測試字串');
 check(bright.q('[data-cover-count]').textContent.includes('沒有符合')&&!bright.q(submit).disabled&&bright.q('[data-cover-choice]').value===match,'搜尋無結果仍保留原選擇與未儲存的預覽');
 search('');
 bright.set('[data-cover-choice]','other');
 const custom=bright.q('#game-covers input[type=text]');
 custom.value=game;bright.q('[data-find-cover]').click();
 await until(()=>ready(bright)&&bright.q('[data-preview] img')?.src===mars,'以自訂名稱讀取');
 check(bright.q('[data-cover-title]').textContent===game,'輸入未收錄的名稱可找到跨週封面');
 await bright.sizes('亮色封面管理');
 await upload(bright,'azul');
 bright.set('[data-cover-choice]','game:風聲');
 await until(()=>ready(bright)&&bright.q('[data-preview] img')?.src.includes('/spy.webp?'),'切換至風聲外盒');
 check(bright.q(submit).disabled&&!bright.q(input).files.length&&bright.q('[data-preview-caption]').textContent.includes('黑名單'),'風聲顯示黑名單版、清除未儲存選圖');
 await upload(bright,'azul');
 bright.set('[data-cover-choice]','game:大搜查！');
 await until(()=>ready(bright)&&bright.q('[data-preview] img')?.src.includes('/unlock.webp?'),'切換至大搜查第一輯');
 check(bright.q('[data-preview-caption]').textContent.includes('第一輯'),'大搜查使用第一輯外盒');
 await upload(bright,'azul');
 bright.set('[data-cover-choice]','other');custom.value='未收錄的測試桌遊';bright.q('[data-find-cover]').click();
 await until(()=>ready(bright),'切換至缺圖桌遊');
 check(bright.q(submit).disabled&&!bright.q('[data-preview] img')&&!bright.q(input).files.length,'切換桌遊清空未儲存選圖，缺圖維持空白');
 bright.frame.remove();
 pre.textContent+='\n完成跨場次共用封面驗收';
}
try{
 const next=new URL(import.meta.url).searchParams.get('next');
 if(next)await coverTest(next);else await gamesTest();
}catch(e){pre.textContent+='\n失敗 '+e.message+' '+(e.stack||'').split('\n').slice(0,2).join(' ');}
