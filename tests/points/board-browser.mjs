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
      const overflow=qa('[data-body],.round-picker,.round-tabs,.round-block,[data-publish],.round-controls,dl')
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
    ok(['deadline'].every(name=>{
      const input=pub.q('[name='+name+']');
      return input?.required&&!input.disabled&&input.offsetHeight>0&&!input.closest('[data-mode-help]');
    }),'壓縮後仍保留報名截止 '+mode);
  }
  pub.fire('[name=mode]','weekly');
  ok(pub.q('[name=opens]').required&&!pub.q('[name=opens]').disabled,'每週排程必填時間');
  await pub.sizes('發布頁亮色');
  pub.fire('[name=mode]','now');
  pub.fire('[name=title]','本機發表測試');
  ok(!pub.q('[name=starts],[name=reward]'),'發布時不設定例會開始或發點');
  pub.fire('[name=deadline]','2020-12-19T18:00');
  pub.q('[data-publish] button').click();
  ok(pub.q('[data-status]').textContent.includes('截止'),'截止日期驗證');
  pub.fire('[name=deadline]','2035-12-20T18:00');
  pub.q('[data-publish] button').click();
  await until(()=>pub.q('[data-detail] a'),'模擬排程建立');
  ok(pub.q('[data-detail] a').getAttribute('href').startsWith('/registrations/admin/?id='),'發布成功可直接開該場結果');
  pub.frame.remove();
  const staff=await view('admin?dark&id='+current,'.round-people li',850);
  const history=await view('history?id='+old,'.round-people li');
  for(const v of [staff,history]){
    ok(!v.q('[name=reward],.makeup-form,.roll-grid,.checkin-button'),'沒有線上出席操作');
    ok(!/簽到|補簽|結算點數/.test(v.q('[data-body]').textContent),'名單僅顯示報名資料');
    ok(v.q('.round-people').textContent.includes('模擬社員一'),'報名名單仍可查看');
  }
  ok(staff.qa('.round-people li').length===12,'報名社員人數獨立');
  ok(!history.q('.round-admin'),'歷屆例會只供查詢');
  await staff.sizes('報名結果暗色');await history.sizes('歷屆例會亮色');
  status.textContent+='\n完成報名與封存瀏覽器驗收';
}catch(error){
  status.textContent+='\n失敗 '+error.message+' '+(error.stack||'').split('\n').slice(0,2).join(' ');
}
