// node tests/meetings/guest-browser.mjs --browser --books [--network-pdf]
// Only the optional flag permits GETs to the publisher's listed Chinese PDFs.
import assert from 'node:assert/strict';
import {call} from '../chat/emulator.mjs';
import {member,officer,meeting,close,check,move} from './guest-check.mjs';
import {guides} from '../../meetings/rulebooks/guides.mjs';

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
 assert.equal(await ordinary.locator('[data-books],#booklist').count(),0);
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
  assert.equal(await staff.locator(anchor).getAttribute('href'),g.books[0].url);
  assert.equal(await staff.locator(anchor).getAttribute('rel'),'noopener noreferrer');
  assert.equal(await staff.locator('#documents .action').count(),1+new Set(g.aids.map(f=>f.label||'速查表')).size);
 }
 const texts=guides.filter(g=>g.text);
 await staff.locator('#format').selectOption('text');
 assert.equal(await staff.locator('#selector option').count(),texts.length);
 const rendered=await staff.locator('#selector').evaluate(selector=>{
  const root=selector.getRootNode(),img=root.getElementById('cover');
  // Exercise every selection without fetching hundreds of unrelated covers.
  Object.defineProperty(img,'src',{configurable:true,writable:true,value:''});
  try{
   return Array.from(selector.options,option=>{
    selector.value=option.value;
    selector.dispatchEvent(new Event('change'));
    const a=root.querySelector('#documents a.main');
    return [root.getElementById('title').textContent,a?.href,a?.textContent.includes('文字版'),
     a?.rel,a?.target,root.querySelectorAll('#tips li').length];
   });
  }finally{delete img.src;}
 });
 assert.deepEqual(rendered,texts.map(g=>[g.name,g.text.url,true,'noopener noreferrer','_blank',8]));
 for(const g of [texts.find(g=>g.name==='阿瓦隆'),texts.find(g=>g.text.section),texts.find(g=>g.text.language==='zh-Hans')]){
  await staff.locator('#lang').selectOption(g.text.language);
  await staff.locator('#lookup').fill(g.name);
  await staff.locator('.gbtn').getByText(g.name,{exact:true}).click();
  assert.equal(await staff.locator('#title').textContent(),g.name);
  assert.equal(await staff.locator('#tips li').count(),8);
  const a=staff.locator('#documents a.main');
  assert.match(await a.textContent(),/文字版/);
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
 await staff.locator('[data-books]').waitFor();
 await staff.locator('.catalog-find input').fill('機密代號');
 const row=staff.locator('.catalog-row').filter({has:staff.locator('[data-rulebook=codenames]')});
 await row.waitFor();
 await shot(staff.locator('#meeting-app'),'rulebook-card');
 await staff.setViewportSize({width:360,height:790});
 await wide(staff);await shot(staff.locator('#meeting-app'),'rulebook-card-mobile');
 await row.locator('[data-rulebook]').click();
 await staff.locator('#booklist[open]').waitFor();
 assert.equal(await staff.locator('#title').textContent(),'機密代號');
 await staff.keyboard.press('Escape');
 await staff.locator('#booklist').waitFor({state:'detached'});
 assert.equal(await staff.evaluate(()=>document.documentElement.style.overflow),'');
 await staff.locator('[data-layout=list] button,button[data-layout=list]').first().click();
 await wide(staff);await shot(staff.locator('#meeting-app'),'rulebook-table-mobile');
 await row.locator('button').first().click();
 await staff.locator('.catalog-edit').waitFor();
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
   await staff.locator('#selector').selectOption(String(i));
   await staff.locator('.action.main').click();
   await pageReady(staff);
   assert.equal(await staff.locator('#original').getAttribute('href'),game.books[0].url);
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
