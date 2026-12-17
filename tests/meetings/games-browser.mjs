// Browser checks on the local fixture server only.
const id=new URL(import.meta.url).searchParams.get('id');
if(location.origin!=='http://127.0.0.1:8271'||!/^round-[a-f0-9]{20}$/.test(id))throw Error('請使用本機預覽。');
const pre=document.querySelector('pre'),wait=ms=>new Promise(ok=>setTimeout(ok,ms));
function check(ok,label){if(!ok)throw Error(label);pre.textContent+='\n通過 '+label;}
async function until(fn,label){
 for(let i=0;i<200;i++){if(fn())return;await wait(60);}
 throw Error('等候逾時 '+label);
}
async function panel(view,query,selector){
 const frame=document.createElement('iframe');
 frame.src='/'+view+'?id='+id+'&'+query;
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
   const problems=qa('#meeting-app,.tabletop,.game-option,.game-rack,.game-preview,.game-guide,.option-line,.toolbar,.panel,fieldset')
    .filter(e=>e.clientWidth&&e.scrollWidth>e.clientWidth+2).map(e=>e.className+' '+e.scrollWidth+'/'+e.clientWidth);
   check(!problems.length&&doc.documentElement.scrollWidth<=doc.documentElement.clientWidth+2,label+' '+width+'px '+problems.join());
  }
  frame.width=390;
 };
 return {q,qa,set,frame,sizes};
}
try{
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
 a.set(s+'[name=status]','開放選位');a.q(s+'[name=pilotSeats]').checked=true;
 a.q(s+'button').click();
 await until(()=>a.q(s+'[name=pilotSeats]')?.checked&&a.qa('[data-kind="table"]').length===2&&a.q('[data-tip]')?.value==='隨時確認有沒有指向刺客。','重新載入圖文');
 const me=await panel('seat','slow','.table-pick');
 check(me.qa('.tabletop .game-tile').length===3&&!me.q('[data-kind]'),'測試社員看到三遊戲，無管理入口');
 me.q('#table-guide').open=true;
 await until(()=>me.q('#table-guide')?.textContent.includes('隨時確認有沒有指向刺客。'),'自訂攻略');
 check(me.qa('#table-guide .game-guide').length===3&&me.qa('#table-guide img').length===3,'簡介逐款提供圖片、玩法與攻略');
 await until(()=>me.qa('.tabletop img').some(el=>el.src.endsWith('?slow')&&!el.complete),'刻意延後封面載入');
 check(me.qa('.tabletop img').every(el=>el.src.endsWith('?slow')&&!el.complete),'三張圖均延後四秒載入');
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
}catch(e){pre.textContent+='\n失敗 '+e.message+' '+(e.stack||'').split('\n').slice(0,2).join(' ');}
