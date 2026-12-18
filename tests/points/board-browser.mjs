// Local integration checks only. No production project or real accounts.
const params=new URL(import.meta.url).searchParams;
const current=params.get('current'),old=params.get('old');
if(location.origin!=='http://127.0.0.1:8271'||![current,old].every(id=>/^[a-f0-9]{20}$/.test(id)))throw Error('隔離測試資料錯誤');
const status=document.querySelector('pre');
const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
function ok(value,label){
  if(!value)throw Error(label);
  status.textContent+='\n通過 '+label;
}
async function until(test,label){
  for(let i=0;i<200;i++){if(test())return;await pause(80);}
  throw Error('逾時 '+label);
}
async function view(url,selector,width=390){
  const frame=document.createElement('iframe');
  frame.width=width;frame.height=850;frame.style.cssText='border:0;vertical-align:top';
  frame.src='/'+url;frame.title=url;
  document.body.append(frame);
  const q=s=>frame.contentDocument?.querySelector(s);
  const qa=s=>Array.from(frame.contentDocument.querySelectorAll(s));
  const fire=(s,v,type='change')=>{
    const e=q(s);e.value=v;e.dispatchEvent(new Event(type,{bubbles:true}));
  };
  await until(()=>q(selector)&&!q('[data-body]').hidden,url);
  async function sizes(label){
    for(const w of [320,375,768,1100]){
      frame.width=w;await pause(100);
      const doc=frame.contentDocument;
      const overflow=qa('[data-body],.round-picker,.round-tabs,.roll-grid,.round-block,[data-publish],.round-controls,dl,.makeup-form')
        .filter(e=>e.clientWidth&&e.scrollWidth>e.clientWidth+2).map(el=>el.className+' '+el.scrollWidth+'/'+el.clientWidth);
      ok(doc.documentElement.scrollWidth<=doc.documentElement.clientWidth+1&&!overflow.length,label+' '+w+'px '+overflow.join());
    }
    frame.width=width;
  }
  return {q,qa,fire,frame,sizes};
}
try{
  const pub=await view('publish','[data-publish]');
  ok(!pub.q('[data-round]')&&!pub.q('.round-people')&&pub.qa('.round-tabs a').length===2,'發布與結果分頁獨立');
  ok(pub.q('[name=opens]').disabled,'立即發布免填排程時間');
  // Hydejack removes optional closing tags in the HTML served by GitHub Pages.
  for(const mode of ['now','once','weekly','now']){
    pub.fire('[name=mode]',mode);
    ok(['deadline','starts','reward'].every(name=>{
      const input=pub.q('[name='+name+']');
      return input?.required&&!input.disabled&&input.offsetHeight>0&&!input.closest('[data-mode-help]');
    }),'壓縮後仍保留報名截止、例會開始與點數 '+mode);
  }
  pub.fire('[name=mode]','weekly');
  ok(pub.q('[name=opens]').required&&!pub.q('[name=opens]').disabled,'每週排程必填時間');
  await pub.sizes('發布頁亮色');
  pub.fire('[name=mode]','now');
  pub.fire('[name=title]','本機發表測試');
  pub.fire('[name=deadline]','2035-12-20T18:00');
  pub.fire('[name=starts]','2035-12-19T18:00');
  pub.q('[data-publish] button').click();
  ok(pub.q('[data-status]').textContent.includes('截止'),'截止日期驗證');
  pub.fire('[name=starts]','2035-12-20T19:00');
  pub.q('[data-publish] button').click();
  await until(()=>pub.q('[data-detail] a'),'模擬排程建立');
  ok(pub.q('[data-detail] a').getAttribute('href').startsWith('/registrations/admin/?id='),'發布成功可直接開該場結果');
  pub.frame.remove();
  const staff=await view('overview?dark&id='+current,'.roll-out button',850);
  const me=await view('checkin?id='+old,'.checkin-button');
  ok(me.q('.checkin-button').textContent==='立即簽到'&&!me.q('select')&&
    me.q('[data-detail]').textContent.includes('冬夜遊戲桌'),'忽略舊連結，社員無場次選單');
  ok(staff.qa('.roll-grid li').length===12&&staff.qa('.roll-in').length===7,'即時名單顯示 12 人、7 人簽到');
  await me.sizes('簽到頁亮色');await staff.sizes('即時看板暗色');
  me.q('.checkin-button').click();
  await until(()=>staff.qa('.roll-in').length===8&&me.q('.checked-in'),'跨視窗更新本人簽到');
  ok(me.q('.checked-in').disabled,'簽到後停用按鈕，幹部即時收到紀錄');
  staff.fire('[aria-label="篩選簽到狀況"]','未簽到');
  ok(staff.qa('.roll-grid li').length===4,'僅顯示未簽到社員');
  staff.q('.roll-out button').click();
  ok(!staff.q('.makeup-form').hidden,'補簽需要再確認');
  staff.fire('.makeup-form input','現場核對');
  staff.q('.makeup-form button[type=submit]').click();
  await until(()=>staff.qa('.roll-out').length===3,'即時補簽');
  staff.fire('[aria-label="篩選簽到狀況"]','幹部補簽');
  ok(staff.qa('.roll-in').length===1&&staff.q('.roll-in').textContent.includes('補簽'),'區分補簽與本人簽到');
  const result=await view('admin?id='+current,'.round-people li',740);
  ok(!result.q('[data-publish]')&&result.qa('.round-tabs a').length===2&&result.q('.round-people').textContent.includes('現場核對'),'結果頁不含發布表單且有補簽明細');
  await result.sizes('結果頁亮色');result.frame.remove();
  await fetch('/new-round',{method:'POST'});
  await until(()=>me.q('.checkin-button')?.textContent==='尚未報名','推送新場次');
  ok(!me.q('.checked-in')&&me.q('.checkin-button').disabled,'發布新場後自動切換，不回退到有報名的舊場');
  const prior=await view('history?id='+old,'.attendance-person button');
  prior.q('.attendance-person button').click();
  prior.fire('.makeup-form input','核對到場名單');
  prior.q('.makeup-form button[type=submit]').click();
  await until(()=>prior.q('.attendance-person').textContent.includes('等待補算'),'補簽封存場次');
  ok(prior.q('.attendance-person').textContent.includes('核對到場名單'),'補簽歷屆例會保留原因');
  prior.frame.remove();
  status.textContent+='\n完成簽到看板瀏覽器驗收';
}catch(error){
  status.textContent+='\n失敗 '+error.message+' '+(error.stack||'').split('\n').slice(0,2).join(' ');
}
