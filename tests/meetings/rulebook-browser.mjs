// node tests/meetings/guest-browser.mjs --browser --books [--network-pdf]
// Only the optional flag permits GETs to the publisher's listed Chinese PDFs.
import assert from 'node:assert/strict';
import {call} from '../chat/emulator.mjs';
import {member,officer,meeting,close,check,move} from './guest-check.mjs';
import {guides} from '../../meetings/rulebooks/guides.mjs';
import {hasIllustrations} from '../../meetings/rulebooks/illustrated.mjs';

export async function checkBooks({actor,wide,visit,shot,watch,online}){
 const [reader,staff,ordinary]=await Promise.all([actor(member,360,'dark'),actor(officer,1240,'light'),actor(member,375,'dark')]);
 const path='/meetingAdminPilot/'+meeting;
 const patch=(url,f)=>check(call('owner',url+'?'+Object.keys(f).map(k=>'updateMask.fieldPaths='+k).join('&'),'PATCH',{fields:f}),200);
 await close(['阿納克遺跡','阿瓦隆']);
 const {tables}=(await (await call('owner',path)).json()).fields;
 tables.arrayValue.values[0].mapValue.fields.games.arrayValue.values.push({stringValue:'阿納克遺跡'});
 const previewAt={integerValue:String(Date.now()-2000)};
 await patch(path,{tables,previewAt,opens:{integerValue:String(Date.now()+3600000)}});
 await patch('/clubMeetingState/seating',{previewAt});
 const lazy=[];
 for(const page of [reader,staff])page.on('request',r=>{
  if(/pdfjs-|\.pdf$/.test(r.url()))lazy.push(r.url().split('/').at(-1));
 });
 await Promise.all([visit(staff,'/meetings/library/?rules=1'),visit(ordinary,'/meetings/library/?rules=1'),visit(reader,'/meetings/')]);
 await watch(reader,'桌次預覽中');
 await reader.locator('#table-guide summary').tap();
 await reader.locator('#table-guide [data-rulebook="lost-ruins-of-arnak"]').first().tap();
 await reader.locator('#booklist[open]').waitFor();
 await staff.locator('#booklist[open]').waitFor();
 await ordinary.locator('#booklist[open]').waitFor();
 assert.equal(await ordinary.locator('[data-add],[data-edit],#edit-game:visible').count(),0);
 assert.equal(await reader.locator('#edit-game:visible').count(),0);
 assert.equal((await reader.locator('#documents .main').textContent()).trim(),'查看規則');
 assert.equal(await reader.locator('#selector option').count(),1);
 assert.equal(await staff.locator('#selector option').count(),guides.length);
 assert.equal(await reader.locator('.chair:enabled,.table-pick:enabled').count(),0);
 await check(move(member,member,1),403);
 for(const p of [reader,staff]){
  await wide(p);
  assert.ok(await p.locator('#booklist').evaluate(e=>e.scrollWidth<=e.clientWidth+1));
  await p.locator('#cover').evaluate(img=>img.decode());
  await shot(p,p===staff?'rulebook-list':'rulebook-seat');
 }
 if(guides.length>40){
  assert.ok(await staff.locator('.gbtn img[src]').count()<24);
  assert.equal(await reader.locator('.gbtn img[src]').count(),0);
 }
 for(const [i,g] of guides.entries()){
  if(g.text)continue;
  await staff.locator('.gbtn').nth(i).click();
  assert.equal(await staff.locator('#booklist #title').textContent(),g.name);
  assert.equal(await staff.locator('#tips li').count(),8);
  const anchor=g.books[0].external?'#documents a.main':'#detail a';
  assert.equal(await staff.locator(anchor).getAttribute('href'),g.books[0].url+(g.books[0].startPage?'#page='+g.books[0].startPage:''));
  assert.equal(await staff.locator(anchor).getAttribute('rel'),'noopener noreferrer');
  assert.equal(await staff.locator('#documents .action').count(),1+new Set(g.aids.map(f=>f.label||'速查表')).size);
 }
 const texts=guides.filter(g=>g.text);
 for(const format of ['cloud','document','tutorial','text']){
  const subset=texts.filter(g=>(g.format||'text')===format);
  await staff.locator('#format').selectOption(format);
  assert.equal(await staff.locator('#selector option').count(),subset.length);
  const rendered=await staff.locator('#selector').evaluate(selector=>{
   const root=selector.getRootNode(),img=root.getElementById('cover');
   // Exercise every selection without fetching hundreds of unrelated covers.
   Object.defineProperty(img,'src',{configurable:true,writable:true,value:''});
   try{
    return Array.from(selector.options,option=>{
     selector.value=option.value;
     selector.dispatchEvent(new Event('change'));
     const a=root.querySelector('#documents a')||root.querySelector('#detail a');
     return [root.getElementById('title').textContent,a?.href,root.querySelector('#documents .main').textContent.trim(),
      a?.rel,a?.target,root.querySelectorAll('#tips li').length,!!root.querySelector('#documents button.main')];
    });
   }finally{delete img.src;}
  });
  assert.deepEqual(rendered,subset.map(g=>[g.name,g.text.url,'查看規則','noopener noreferrer','_blank',8,hasIllustrations(g)]));
 }
 for(const g of [texts.find(g=>g.name==='阿瓦隆'),texts.find(g=>g.text.section&&!hasIllustrations(g)),texts.find(g=>g.text.language==='zh-Hans'&&!hasIllustrations(g))]){
  await staff.locator('#lang').selectOption(g.text.language);
  await staff.locator('#lookup').fill(g.name);
  await staff.locator('.gbtn').getByText(g.name,{exact:true}).click();
  assert.equal(await staff.locator('#title').textContent(),g.name);
  assert.equal(await staff.locator('#tips li').count(),8);
  const a=staff.locator('#documents a.main');
  assert.equal((await a.textContent()).trim(),'查看規則');
  assert.equal(await a.getAttribute('href'),g.text.url);
  assert.equal(await a.getAttribute('target'),'_blank');
  assert.equal(await a.getAttribute('rel'),'noopener noreferrer');
  assert.equal(await staff.locator('#documents button,#reader[open]').count(),0);
  if(g.text.section)assert.ok((await staff.locator('#detail').textContent()).includes('第 '+g.text.section+' 份'));
 }
 await shot(staff,'rulebook-text');
 const size=staff.viewportSize();
 await staff.setViewportSize({width:320,height:740});
 await staff.locator('.gbtn').first().waitFor({state:'detached'});
 assert.equal(await staff.locator('#selector option').count()>0,true);
 await wide(staff);
 assert.equal(await staff.locator('#booklist').evaluate(e=>e.scrollWidth<=e.clientWidth+1),true);
 assert.equal(await staff.locator('#selection').textContent(),await staff.locator('#title').textContent());
 await shot(staff,'rulebook-text-mobile');
 await staff.setViewportSize(size);
 await staff.locator('.gbtn').first().waitFor();
 assert.equal(await staff.locator('.gbtn[aria-current=true] strong').textContent(),await staff.locator('#title').textContent());
 await staff.locator('#lang').selectOption('');
 await checkPictures(staff);
 await staff.locator('#lookup').fill('Avalon');
 assert.ok(await staff.locator('#selector option').count()>0);
 await staff.locator('#format').selectOption('pdf');
 assert.ok(await staff.locator('#empty').isVisible());
 await staff.locator('#lookup').fill('');
 assert.equal(await staff.locator('#selector option').count(),guides.length-texts.length);
 await staff.locator('#format').selectOption('');
 await staff.locator('#lookup').fill('機密代號圖片版');
 assert.equal(await staff.locator('#title').textContent(),'機密代號圖片版');
 await staff.locator('#lookup').fill('機密代號');
 assert.equal(await staff.locator('#title').textContent(),'機密代號');
 await staff.locator('#lookup').fill('Codenames');
 assert.equal(await staff.locator('#selector option').count(),3);
 await staff.locator('#lang').selectOption('zh-Hans');
 assert.equal(await staff.locator('#title').textContent(),'機密代號圖片版');
 await staff.locator('#lookup').fill('沒有收錄的遊戲000000');
 assert.ok(await staff.locator('#empty').isVisible());
 assert.equal(await staff.locator('.action.main:visible').count(),0);
 await staff.locator('#lang').selectOption('');
 await staff.locator('#lookup').fill('七大奇蹟');
 assert.equal(await staff.locator('#title').textContent(),'七大奇蹟');
 assert.deepEqual(lazy,[]);
 console.log('通過桌次預覽與後端權限、搜尋與篩選、單桌入口、延遲載入及簡繁版本。');
 await staff.locator('#exit').click();
 assert.equal(await staff.locator('.catalog-row [data-rulebook],[data-books]').count(),0);
 await staff.locator('.catalog-find input').fill('機密代號');
 const row=staff.locator('.catalog-row[data-key=codenames]');
 await row.waitFor();
 await shot(staff.locator('#meeting-app'),'rulebook-card');
 await staff.setViewportSize({width:360,height:790});
 await wide(staff);await shot(staff.locator('#meeting-app'),'rulebook-card-mobile');
 await row.locator('[data-detail]').click();
 await staff.locator('#booklist[open]').waitFor();
 assert.equal(await staff.locator('#title').textContent(),'機密代號');
 assert.match(await staff.locator('#stats a').getAttribute('href'),/^https:\/\/boardgamegeek\.com\/boardgame\/\d+$/);
 assert.equal(await staff.locator('#tips li').count(),8);
 assert.equal(await staff.locator('#documents .main').textContent(),'查看規則');
 assert.ok(await staff.locator('#edit-game').isVisible());
 await wide(staff);await shot(staff,'catalog-detail-phone');
 await staff.locator('#edit-game').click();
 await staff.locator('.catalog-edit').waitFor();
 assert.equal((await staff.locator('[name=tip]').inputValue()).split('\n').length,8);
 assert.equal(await staff.locator('[name=title]').inputValue(),'機密代號');
 assert.equal(await staff.locator('[name=title]').getAttribute('readonly'),null);
 await staff.locator('[data-cancel]').click();
 await row.locator('[data-detail]').click();
 await staff.locator('#booklist[open]').waitFor();
 await staff.keyboard.press('Escape');
 await staff.locator('#booklist').waitFor({state:'detached'});
 assert.equal(await staff.evaluate(()=>document.documentElement.style.overflow),'');
 await staff.locator('[data-layout=list] button,button[data-layout=list]').first().click();
 await wide(staff);await shot(staff.locator('#meeting-app'),'rulebook-table-mobile');
 await row.locator('[data-edit]').click();
 await staff.locator('.catalog-edit').waitFor();
 await staff.locator('[data-cancel]').click();
 await staff.locator('[data-add]').click();
 const form=staff.locator('.catalog-edit'),name='測試桌遊'+Date.now();
 await form.locator('[name=title]').fill(name);
 assert.equal(await form.locator('[data-art] img').count(),0);
 await form.locator('[name=bgg]').fill('https://boardgamegeek.com.invalid/boardgame/421');
 assert.equal(await form.evaluate(f=>f.checkValidity()),false);
 await form.locator('[name=bgg]').fill('https://boardgamegeek.com/boardgame/421/1830-railways-and-robber-barons');
 await form.locator('[name=difficulty]').fill('3.81');
 await form.locator('[name=how]').fill('完成軌道並營運公司');
 await form.locator('[name=tip]').fill('先算現金\n再鋪軌道');
 await wide(staff);
 await shot(staff.locator('#meeting-app'),'catalog-new-phone');
 await form.locator('[type=submit]').click();
 const testRow=staff.locator('.catalog-row').filter({hasText:name});
 await testRow.waitFor();await testRow.locator('[data-detail]').click();
 await staff.locator('#booklist[open]').waitFor();
 assert.equal(await staff.locator('#title').textContent(),name);
 assert.equal(await staff.locator('#stats a').getAttribute('href'),'https://boardgamegeek.com/boardgame/421');
 assert.equal(await staff.locator('#intro').textContent(),'完成軌道並營運公司');
 assert.deepEqual(await staff.locator('#tips li').allTextContents(),['先算現金','再鋪軌道']);
 await staff.locator('#stats').getByText(/3\.81/).waitFor();
 await staff.locator('#edit-game').click();
 await form.locator('[name=title]').fill(name+' 新名稱');
 await form.locator('[name=bgg]').fill('9123456');
 await form.locator('[type=submit]').click();
 await staff.locator('.catalog-row strong').filter({hasText:name+' 新名稱'}).waitFor();
 await staff.locator('.catalog-find input').fill('9123456');
 await testRow.locator('[data-detail]').click();
 await staff.locator('#booklist[open]').waitFor();
 assert.equal(await staff.locator('#title').textContent(),name+' 新名稱');
 assert.equal(await staff.locator('#stats a').getAttribute('href'),'https://boardgamegeek.com/boardgame/9123456');
 assert.ok(await staff.locator('#documents .main').isDisabled());
 await staff.locator('#exit').click();
 await staff.setViewportSize(size);
 console.log('通過單一詳情、直接編輯、新增、改名、BGG 連結、難度、技巧與未收錄規則。');
 await checkDiscovery(staff,visit);
 const pageReady=async(p,n=1)=>{
  await p.locator('#sheet[aria-label*="第 '+n+' 頁"]:visible,#alternative:visible').first().waitFor({timeout:60000});
  if(await p.locator('#alternative').isVisible())throw Error(await p.locator('#status').textContent());
 };
 if(online){
  await reader.locator('.action.main').tap();
  await pageReady(reader);await shot(reader,'rulebook-pdf');
  await reader.locator('#next').tap();
  await pageReady(reader,2);
  await reader.locator('#enlarge').tap();
  await reader.waitForFunction(()=>document.querySelector('[data-rulebooks]').shadowRoot.getElementById('sheet').style.width.replace('px','')>innerWidth);
  await shot(reader,'rulebook-zoom');
  await reader.locator('#dismiss').tap();
  await reader.locator('.action:not(.main)').tap();
  await pageReady(reader);await shot(reader,'rulebook-aid');
  await reader.locator('#dismiss').tap();
  await visit(staff,'/meetings/library/?rules=1');
  await staff.locator('#booklist[open]').waitFor();
  for(const [i,game] of guides.entries()){
   if(i===0||game.text||game.books[0].external)continue;
   await staff.locator('.gbtn').nth(i).click();
   await staff.locator('.action.main').click();
   await pageReady(staff,game.books[0].startPage||1);
   assert.equal(await staff.locator('#original').getAttribute('href'),game.books[0].url+(game.books[0].startPage?'#page='+game.books[0].startPage:''));
   assert.equal(await staff.locator('#counter').textContent(),'/ '+game.books[0].pages);
   await shot(staff,'rulebook-real-'+i);
   await staff.locator('#dismiss').click();
  }
  console.log('通過繁簡中文 PDF 站內閱讀、換頁、放大與速查表。');
 }
 await reader.route('https://filemanager.czechgames.com/**',r=>r.abort());
 await reader.locator('.action.main').tap();
 await reader.locator('#alternative:visible').waitFor({timeout:16000});
 assert.equal(await reader.locator('#alternative').getAttribute('href'),guides[0].books[0].url);
 await shot(reader,'rulebook-offline');
 await reader.locator('#dismiss').tap();
 await reader.locator('#exit').tap();
 await reader.locator('#booklist').waitFor({state:'detached'});
 await check(move(member,member,1),403);
 console.log('通過手機介面、搜尋及編輯、連線異常改用官方連結，關閉後維持預覽鎖定。');
}

async function checkDiscovery(page,visit){
 const directory='https://cunlema.cn/rules/',file='39_9283456_brave.html',calls=[];
 const label='試玩新桌遊'+Date.now(); // Safe to repeat against the same local emulator.
 const tw='遊戲準備，洗好牌。輪到你的回合可以選擇執行行動。遊戲結束，獲得最多分數的玩家獲勝。'.repeat(18);
 const cn='游戏准备，洗好牌。轮到你的回合可以选择执行行动。游戏结束，获得最多分数的玩家获胜。'.repeat(18);
 const block=(name,body)=>'<details><summary>rules_zh_'+name+'.md <span>規則</span></summary><div class="doc"><h3>'+name+'</h3><p>'+body+'</p></div></details>';
 const mock=r=>{
  const u=r.request().url();calls.push(u);
  if(u!==directory&&u!==directory+file)return r.abort();
  return r.fulfill({headers:{'access-control-allow-origin':'*'},contentType:'text/html;charset=utf-8',
   body:u===directory?'<a href="/rules/'+file+'"><span class="nm">'+label+'</span><span class="en">Brave</span></a>':
   block('简体',cn)+block('繁體',tw)+block('快速速查表',tw)});
 };
 await page.route(directory+'**',mock);
 await visit(page,'/meetings/library/');
 await page.locator('[data-add]').click();
 const form=page.locator('.catalog-edit');
 await form.locator('[name=title]').fill(label);
 await form.locator('[data-match]').filter({hasText:'已找到繁中'}).waitFor();
 await form.locator('[type=submit]').click();
 await page.locator('[data-detail]').filter({hasText:label}).click();
 await page.locator('#booklist[open]').waitFor();
 assert.equal(await page.locator('#stats a').getAttribute('href'),'https://boardgamegeek.com/boardgame/9283456');
 await page.locator('#documents .main').click();
 await page.locator('#article-body h3').waitFor();
 assert.deepEqual(await page.locator('#article-body h3').allTextContents(),['繁體']);
 assert.deepEqual(calls,[directory,directory+file,directory+file]);
 await page.keyboard.press('Escape');await page.locator('#exit').click();
 await page.unroute(directory+'**',mock);
 console.log('通過自動尋找與儲存中文規則、排除速查表、優先繁中、開啟指定文件。');
}

async function checkPictures(page){
 const g=guides.find(g=>g.id==='bgg-421');
 await page.locator('#lookup').fill('鐵路與資本大鱷');
 assert.equal(await page.locator('#title').textContent(),g.name);
 const host='https://cunlema.cn/',img='images/'+'a'.repeat(64)+'.jpg',raw='images/'+'b'.repeat(64)+'.jpg';
 let failed=true;
 const serve=async route=>{
  const url=route.request().url();
  if(url===host+'rules/'+img)return route.fulfill({contentType:'image/png',body:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=','base64')});
  if(url!==g.text.url)return route.abort();
  if(failed){failed=false;return route.abort();}
  const html='<details><summary>rules_en_another.md</summary><div class="doc">irrelevant</div></details>'+
   '<details><summary>rules_zh_1830：铁路与资本大鳄_3118.md 20 KB</summary><div class="doc"><h1>營運輪</h1>'+
   '<p>前〔图：'+img+'〕後</p><table><tr><td colspan="2">股價</td></tr></table>'+
   '<p>〔圖：'+raw+'〕</p><a href="https://example.org/">原文</a><img src="https://example.org/a.jpg">'+
   '<script>window.danger=true</script><iframe src="https://example.org/"></iframe><h2>股票輪'+'章節目錄'.repeat(14)+'</h2></div></details>';
  return route.fulfill({contentType:'text/html; charset=utf-8',headers:{'access-control-allow-origin':'*'},body:html});
 };
 await page.route(host+'**',serve);
 const open=page.locator('#documents button.main');
 assert.equal(await open.textContent(),'查看規則');
 await open.click();
 await page.locator('.article-status button').click();
 await page.locator('#article-body h1').waitFor();
 assert.equal(await page.locator('#article-body .rule-picture').count(),2);
 assert.equal(await page.locator('#article-body img').first().evaluate(img=>img.decode().then(()=>img.naturalWidth)),1);
 assert.match(await page.locator('#article-body .rule-picture').last().textContent(),/另開原圖/);
 assert.equal(await page.locator('#article-body td').getAttribute('colspan'),'2');
 assert.equal(await page.locator('#article-body iframe,#article-body script,#article-body [href^="https://example."]').count(),0);
 assert.doesNotMatch(await page.locator('#article-body').innerText(),/images\/|irrelevant/);
 assert.equal(await page.locator('#illustrated .read-head a').getAttribute('href'),g.text.url);
 const before=page.viewportSize();
 await page.setViewportSize({width:320,height:740});
 const fits=()=>page.locator('#illustrated').evaluate(modal=>
  [modal,...modal.children].every(el=>el.scrollWidth<=el.clientWidth+1)&&
  modal.querySelector('.tools button:last-child').getBoundingClientRect().right<=innerWidth);
 assert.ok(await fits(),'long chapter options must not move controls off screen');
 await page.locator('#illustrated select').selectOption('1');
 await page.locator('#illustrated [aria-label="放大文字"]').click();
 assert.equal(await page.locator('#article-body').evaluate(e=>getComputedStyle(e).fontSize),'19px');
 assert.ok(await fits());
 await page.setViewportSize(before);
 await page.keyboard.press('Escape');
 await page.locator('#illustrated').waitFor({state:'detached'});
 assert.equal(await page.locator('#booklist[open]').count(),1);
 await page.unroute(host+'**',serve);
}
