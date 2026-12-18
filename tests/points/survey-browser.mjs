// Loaded only by the local demo-club-chat server in rounds-preview.mjs.
const sid=new URL(import.meta.url).searchParams.get('id');
if(location.origin!=='http://127.0.0.1:8271'||!/^previewSurvey[0-9]+$/.test(sid))throw Error('僅限隔離的測試場次');
const log=document.querySelector('pre');
const ok=(value,label)=>{if(!value)throw Error(label);log.textContent+='\n通過 '+label;};
const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function until(condition,label){
  for(let i=0;i<200;i++){
    if(condition())return;
    await pause(100);
  }
  throw Error('逾時 '+label);
}
async function page(view,width,dark=false,id=sid){
  const frame=document.createElement('iframe');
  frame.style.cssText='height:750px;border:1px solid #888;vertical-align:top';
  frame.width=width;
  frame.title=view;
  frame.src='/'+view+'?id='+id+(dark?'&dark':'');
  document.body.append(frame);
  const query=sel=>frame.contentDocument?.querySelector(sel);
  const ready=()=>query('[data-detail] .round-block')&&!query('[data-body]').hidden&&
    (view!=='admin'||query('.round-people li'));
  await until(ready,'載入 '+view);
  if(view==='member')ok(!query('[data-round]'),'社員入口沒有場次選單');
  const input=(name,value)=>{
    const e=query('[name="'+name+'"]');
    e.value=value;
    e.dispatchEvent(new Event('input',{bubbles:true}));
    e.dispatchEvent(new Event('change',{bubbles:true}));
  };
  const widthCheck=async(w,label)=>{
    frame.width=w;
    await pause(150);
    const doc=frame.contentDocument;
    ok(doc.documentElement.scrollWidth<=doc.documentElement.clientWidth+1&&
      Array.from(doc.querySelectorAll('#club-rounds fieldset,.survey-sheet,.survey-games')).every(e=>!e.clientWidth||e.scrollWidth<=e.clientWidth+2),label+' '+w+'px');
  };
  const saved=async previous=>{
    await until(()=>!previous.isConnected&&ready(),'儲存問卷');
    ok(query('[data-status]').textContent.match(/報名成功|已更新/),'收到成功回覆');
  };
  return {frame,query,input,widthCheck,saved};
}

try{
  const {frame,query:q,input,saved,widthCheck}=await page('member',375);
  if(q('details')){
    // Re-running the check uses a fresh local preview server and ID.
    throw Error('請重開 rounds-preview.mjs 產生新的測試場次。');
  }
  ok(q('.survey-host').hidden&&!q('.survey-direct').hidden,'初次不顯示開桌資料');
  await widthCheck(320,'手機亮色');
  input('notes','想玩較輕鬆的桌遊');
  q('.survey-direct').click();
  await saved(q('.survey-form'));
  ok(q('.survey-badge').textContent==='不開桌'&&!q('.survey-sheet'),'直接報名保留參加資格');
  q('summary').click();
  q('[value="需要時可協助"]').click();
  ok(!q('.survey-host').hidden&&q('[name="plan1-own"]').closest('fieldset').disabled,'被動開桌可填第一套');
  q('.survey-save').click();
  ok(q('.survey-error').textContent.includes('至少要填一款'),'空白劇本提示');
  input('plan0-club','阿瓦隆、風聲');
  input('plan0-minimum','4');input('plan0-maximum','2');input('plan0-minutes','120~150分鐘');
  q('.survey-save').click();
  ok(q('.survey-error').textContent.includes('最多人數不能小於'),'人數範圍提示');
  input('plan0-maximum','6');
  q('[name="second"]').click();
  q('.survey-save').click();
  ok(q('.survey-error').textContent.includes('第二套'),'第二套同樣檢查');
  input('plan1-borrowed','花磚物語 殖民火星');
  input('plan1-own','瘋狂詭宅+擴充長蛇之路');
  input('plan1-minimum','1');input('plan1-maximum','5');input('plan1-minutes','45');
  input('notes','<b>不要轉成 HTML</b>\n第二行回饋');
  q('[name="guest"]').click();
  input('guestName','測試朋友');
  for(const size of [320,390,768,1100])await widthCheck(size,'表單亮色');
  await widthCheck(390,'手機雙劇本');
  const f=q('.survey-form');
  q('.survey-save').click();
  await saved(f);
  ok(q('.survey-summary').children.length===2&&q('.survey-badge').textContent==='被動開桌','儲存後讀回兩套劇本');
  q('summary').click();
  ok(q('[name="second"]').checked&&q('[name="plan0-minutes"]').value==='120～150'&&q('[name="guest"]').checked,'重載回填時間、第二套與朋友');
  const staff=await page('admin',940,true);
  const panel=staff.query('.attendance-person');
  ok(panel.textContent.includes('阿瓦隆；風聲')&&panel.textContent.includes('花磚物語；殖民火星')&&
    panel.textContent.includes('希望帶一位朋友')&&panel.textContent.includes('第二行回饋')&&!panel.querySelector('b'),'幹部明細及純文字回饋');
  for(const size of [320,375,820,1100])await staff.widthCheck(size,'後台暗色');
  const search=staff.query('[placeholder="搜尋社員、朋友或桌遊"]');
  search.value='殖民火星';search.dispatchEvent(new Event('input'));
  ok(staff.query('.attendance-person'),'用第二套搜尋');
  const filter=staff.query('[aria-label="篩選開桌意願"]');
  filter.value='主動開桌';filter.dispatchEvent(new Event('change'));
  ok(!staff.query('.attendance-person'),'依意願排除不符資料');
  filter.value='被動開桌';filter.dispatchEvent(new Event('change'));
  ok(staff.query('.attendance-person'),'被動開桌篩選');
  staff.frame.remove();
  q('[value="主動開桌"]').click();q('[name="second"]').click();
  const edited=q('.survey-form');
  q('.survey-save').click();
  await saved(edited);
  ok(q('.survey-summary').children.length===1&&q('.survey-badge').textContent==='主動開桌','主動開桌一套且不殘留第二套');
  const legacy=await page('admin',880,false,'previewRound');
  ok(legacy.query('.attendance-person').textContent.includes('來源未註明'),'舊資料來源未誤標');
  legacy.frame.remove();
  q('summary').click();
  q('[value="不開桌"]').click();
  ok(q('.survey-host').disabled&&q('.survey-host').hidden,'不開桌時停用所有劇本欄位');
  const last=q('.survey-form');
  q('.survey-save').click();
  await saved(last);
  ok(!q('.survey-sheet')&&q('.survey-feedback').textContent.includes('第二行回饋'),'改成不開桌只保留回饋與參加意願');
  q('summary').click();
  q('[value="主動開桌"]').click();
  frame.title='社員填寫畫面';
  log.textContent+='\n完成例會報名瀏覽器驗收';
}catch(error){
  log.textContent+='\n失敗 '+error.message+' '+(error.stack||'').split('\n').slice(0,2).join(' ');
}
