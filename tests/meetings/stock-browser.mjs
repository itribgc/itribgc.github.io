// Run with guest-browser --browser --stock. Only synthetic emulator users.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {call,id,str,project,port} from '../chat/emulator.mjs';
import {member,officer,read} from './guest-check.mjs';
import {parseStock,packStock,stockMatches} from '../../meetings/club-stock.mjs';
import {listedNames,gameNames} from '../../meetings/library.mjs';

export async function checkStockBrowser({actor,wide,visit,shot,watch}){
 assert.equal(port,8385);assert.equal(project,'demo-club-chat');
 const source=process.env.STOCK_FIXTURE?await readFile(process.env.STOCK_FIXTURE,'utf8'):
   [...new Set(['伊斯坦堡','石器時代','璀璨寶石',...gameNames.filter(n=>n!=='阿瓦隆'&&n!=='花磚物語')])].slice(0,30).join('；');
 const {items}=parseStock({titles:source,rev:1});
 assert.equal(items.size,30);assert.equal(packStock(items),source);
 for(const {name}of items.values())assert.ok(listedNames.includes(name));
 assert.deepEqual(stockMatches(items,'Istanbul'),['伊斯坦堡']);
 const current=await read(member);
 const path='/meetingClubGames/current';
 const set=await call('owner',path,'PATCH',{fields:{rev:{integerValue:'1'},titles:str(source)}});
 assert.equal(set.status,200);
 const [p,m,a]=await Promise.all([actor(member,360,'dark'),actor(officer,390,'dark'),actor(officer,1230,'light')]);
 await Promise.all([visit(m,'/meetings/library/'),visit(p,'/registrations/'),visit(a,'/meetings/library/?view=stock')]);
 await a.locator('[data-stock-games]').waitFor();await wide(a);
 assert.equal(await a.locator('[data-stock-games] input:checked').count(),30);
 await shot(a.locator('#meeting-app'),'stock-editor');
 await m.locator('[data-stock-only]').click();
 await m.locator('[data-count]').filter({hasText:'30'}).waitFor();await wide(m);
 assert.ok(await m.locator('[data-ribbon]').count()>0);
 assert.equal(await m.locator('[data-ribbon]').count(),await m.locator('.catalog-row').count());
 assert.equal(await m.locator('[data-ribbon] [data-art]').first().evaluate(el=>getComputedStyle(el,'::after').animationName),'stock-ribbon');
 await shot(m,'stock-mobile');
 const search=m.locator('.catalog-find input');
 // WebKit retargets hit tests on a dialog in a shadow root to its host.
 // Use a real tap on the painted button, and require the dialog to disappear.
 async function closeDetails(){
  const exit=await m.locator('#exit').boundingBox();
  assert.ok(exit&&exit.width>0&&exit.height>0);
  await m.touchscreen.tap(exit.x+exit.width/2,exit.y+exit.height/2);
  await m.locator('#booklist[open]').waitFor({state:'detached'});
 }
 if(process.env.STOCK_FIXTURE){
  for(const title of ['空中之城','諾丁漢警長','瘋狂詭宅']){
   await search.fill(title);
   assert.equal(await m.locator('.catalog-row').count(),0);
  }
  await search.fill('說夢人');
  const published=m.locator('.catalog-row [data-art] img').first();
  await published.evaluate(img=>img.decode());
  assert.ok(await published.evaluate(img=>img.naturalWidth>100));
  assert.equal(await m.locator('[data-weight]').textContent(),'難度 1.19 / 5');
  await m.locator('[data-detail]').first().click();
  const cover=m.locator('#booklist[open] #cover');
  await cover.waitFor();
  await cover.evaluate(img=>img.decode());
  assert.equal(await cover.getAttribute('src'),await published.getAttribute('src'));
  await wide(m);await shot(m,'stock-community-detail');
  await closeDetails();
  await search.fill('艋舺花巷');
  await m.locator('[data-detail]').first().click();
  await m.locator('#booklist[open] #stats').getByText('解憂桌遊堂評測 ↗').waitFor();
  await wide(m);
  await closeDetails();
 }
 await search.fill('阿瓦隆');
 assert.equal(await m.locator('.catalog-row').count(),0);
 await search.fill('Istanbul');
 await m.locator('.catalog-row .stock-tag').first().waitFor();
 await m.locator('[data-detail]').first().click();
 await m.locator('#booklist[open] .stock-label').waitFor();
 assert.equal(await m.locator('.stock-label').textContent(),'社產');
 await wide(m);await shot(m,'stock-detail-mobile');
 await closeDetails();
 await m.locator('[data-stock-manage]').click();await wide(m);
 await shot(m,'stock-editor-mobile');
 const first=m.locator('.stock-game input[aria-label="石器時代"]');
 await first.uncheck();
 await m.locator('.catalog-find input').fill('阿瓦隆');
 await m.locator('.stock-game input[aria-label="阿瓦隆"]').check();
 await m.locator('[data-stock-save]').click();
 await watch(m,'社產清單已儲存');
 await a.locator('.stock-game input[aria-label="璀璨寶石"]').uncheck();
 await a.locator('[data-stock-save]').click();
 await watch(a,'其他幹部已更新社產');
 const custom='社產新遊戲'+id().slice(0,6);
 await m.locator('.catalog-find input').fill(custom);
 await m.locator('[data-stock-add]').click();
 assert.equal(await m.locator('[name=title]').inputValue(),custom);
 await m.locator('[name=bgg]').fill('421');
 await m.locator('[name=how]').fill('遊戲介紹');
 await m.locator('[name=tip]').fill('技巧甲\n技巧乙');
 await m.locator('[type=submit]').click();
 await watch(m,'已新增社產');
 assert.ok(await m.locator('.stock-game input').isChecked());
 await m.locator('[data-stock-back]').click();
 await search.fill(custom);
 await m.locator('.catalog-row .stock-tag').waitFor();
 await m.locator('[data-detail]').click();
 await m.locator('#booklist[open] .stock-label').waitFor();
 assert.equal(await m.locator('#intro').textContent(),'遊戲介紹');
 await closeDetails();
 console.log('通過 30 款社產、桌機與手機管理、勾選及取消、過期儲存拒絕、新增即標記、詳情標籤。');
 await p.getByText('修改報名與開桌意願',{exact:true}).tap();
 await p.locator('input[name=choice][value="主動開桌"]').check();
 const club=p.locator('[name=plan0-club]'),results=p.locator('#plan0-club-matches');
 await club.tap();
 await results.locator('[role=option]').nth(30).waitFor({state:'attached'});
 await wide(p);await shot(p.locator('.survey-plan').first(),'stock-lending');
 const available=await results.locator('strong').allTextContents();
 assert.equal(available.length,31);
 assert.ok(available.includes(custom)&&!available.includes('石器時代'));
 if(process.env.STOCK_FIXTURE){
  for(const title of ['空中之城','諾丁漢警長','瘋狂詭宅']){
   assert.ok(!available.includes(title));
   await club.fill(title);await watch(p,'沒有相符的社產');
   assert.equal(await results.locator('[role=option]').count(),0);
  }
  await club.fill('說夢人');
  const pic=results.getByRole('option').filter({hasText:'說夢人'}).locator('img');
  await pic.scrollIntoViewIfNeeded();
  await pic.evaluate(img=>img.decode());
  assert.match(await pic.getAttribute('src'),/when-i-dream\.webp/);
  for(const title of ['殭屍塔3D KS版','疆屍塔']){
   assert.equal(available.filter(t=>t===title).length,1);
   await club.fill(title);
   await results.getByText(title,{exact:true}).tap();
   assert.equal(await club.inputValue(),title);
  }
  await club.fill('大盒');
  await results.getByText('伊斯坦堡大盒',{exact:true}).waitFor();
 }
 await club.fill('石器時代');await watch(p,'沒有相符的社產');
 assert.equal(await results.locator('[role=option]').count(),0);
 await club.fill('阿瓦龍');
 await results.getByText('阿瓦隆',{exact:true}).tap();
 assert.equal(await club.inputValue(),'阿瓦隆');
 assert.deepEqual(await p.locator('.survey-plan').first().locator('.survey-limits select,.survey-limits input')
  .evaluateAll(fields=>fields.map(el=>el.value)),['5','10','30']);
 await club.fill('阿瓦隆；');
 await results.locator('[role=option]').nth(30).waitFor({state:'attached'});
 await club.fill('阿瓦隆；社產新遊');
 await results.getByText(custom,{exact:true}).tap();
 assert.equal(await club.inputValue(),'阿瓦隆；'+custom);
 await p.locator('[name=plan0-own]').fill('石器時代');
 await p.locator('#plan0-own-matches').getByText('石器時代',{exact:true}).waitFor();
 await p.locator('[name=plan0-own]').press('Escape');
 await p.locator('input[name=second]').check();
 const second=p.locator('[name=plan1-club]');
 await second.tap();
 await p.locator('#plan1-club-matches [role=option]').nth(30).waitFor({state:'attached'});
 await second.fill('Istanbul');
 await p.locator('#plan1-club-matches [role=option]').first().waitFor();
 await second.press('ArrowDown');await second.press('Enter');
 assert.equal(await second.inputValue(),'伊斯坦堡');
 await m.locator('[data-edit]').click();
 await m.locator('[data-hide]').click();await watch(m,'已移除「'+custom+'」');
 await p.locator('[name=plan0-own]').focus();await second.fill('社產新遊');
 await watch(p,'沒有相符的社產');
 await p.locator('[name=plan0-own]').focus();
 await p.evaluate(()=>window.firebase.firestore().disableNetwork());
 await second.fill('石器時代');
 await watch(p,'暫時無法取得社產');
 assert.equal(await p.locator('#plan1-club-matches [role=option]').count(),0);
 assert.equal(await second.inputValue(),'石器時代');
 await p.evaluate(()=>window.firebase.firestore().enableNetwork());
 await second.tap();await watch(p,'沒有相符的社產');
 assert.deepEqual(await read(member),current);
 // Release the registration listener before WebKit tears down the document.
 await p.evaluate(()=>window.firebase.firestore().terminate());
 await visit(p,'/meetings/library/?view=stock');
 await p.locator('[data-detail]').first().waitFor();
 assert.equal(await p.locator('[data-stock-games],[data-stock-manage],[data-edit],[data-add]').count(),0);
 console.log('通過兩套劇本、空白列出全部、模糊搜尋只出社產、鍵盤、多款、自備欄獨立、移除同步、不影響既有報名。');
}
