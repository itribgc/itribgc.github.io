// Run via guest-browser.mjs --browser --reader on an isolated emulator.
import assert from 'node:assert/strict';
import {call,id,str,project,port,seedMember} from '../chat/emulator.mjs';
import {member,officer} from './guest-check.mjs';
import {coverId} from '../../meetings/cover-store.mjs';
import {lessonFiles} from '../../meetings/rulebooks/lesson-files.mjs';
import {listedNames} from '../../meetings/library.mjs';

export async function checkReader({actor,wide,visit,shot,watch}){
 assert.equal(port,8383);assert.equal(project,'demo-club-chat');
 const regular='reader'+id(),newName='新收藏測試',label='孤島藏書',hiddenName='隱藏自訂遊戲';
 await seedMember(regular,'測試讀者',false);
 const put=async(path,fields)=>assert.equal((await call('owner',path,'PATCH',{fields})).status,200);
 const root='/meetingClubGames/current',rev={integerValue:'1'};
 await put(root,{titles:str('阿瓦隆；'+newName),rev});
 for(const [name,hidden] of [[newName,false],['風聲',true],[hiddenName,true]]){
  const key=await coverId(name);
  await put('/meetingGameLibrary/'+key,{name:str(name),key:str(name),rev,displayName:str(hidden?name:label),
    hidden:{booleanValue:hidden},how:str('測試說明'),tip:str('測試提示')});
  await put('/meetingGameTitles/'+key,{name:str(hidden?'':name)});
 }
 await put('/meetingGameCovers/'+await coverId('阿瓦隆'),{rev,weight100:{integerValue:'359'}});
 const [p,t,g]=await Promise.all([actor(regular,375,'dark'),actor(member,1240,'light'),actor(officer,390,'dark')]);
 const library='/meetings/library/';
 await Promise.all([visit(p,library+'?view=stock'),visit(t,library+'?game=阿瓦隆'),visit(g,library)]);
 const locked=async page=>assert.equal(await page.locator('[data-edit],[data-stock-manage],[data-add],[data-stock-games],[data-restore],#edit-game:visible,.catalog-edit,[value=removed]').count(),0);
 await p.locator('[data-detail]').first().waitFor();
 await locked(p);await wide(p);
 const full=process.env.READER_SHARED==='1';
 assert.equal(await p.locator('[data-stock-only]').isVisible(),full);
 await shot(p,'library-member-phone');
 const lookup=p.locator('.catalog-find input');
 await lookup.fill('花磚物語');
 await p.locator('[data-detail]').first().click();
 await p.locator('#booklist[open]').waitFor();
 await watch(p,'30–45 分鐘');await locked(p);await wide(p);
 assert.equal(await p.locator('#lesson iframe').count(),lessonFiles.has('azul')?1:0);
 await shot(p,'library-member-guide');await p.locator('#exit').click();
 await lookup.fill('阿瓦隆');
 await p.locator('button[data-layout=list]').first().click();
 await wide(p);await locked(p);
 await t.locator('#booklist[open]').waitFor();await locked(t);await wide(t);
 await watch(t,'阿瓦隆');
 const player=t.locator('#lesson iframe');
 await player.waitFor();
 const video=new URL(await player.getAttribute('src'));
 assert.equal(video.origin,'https://drive.google.com');
 assert.equal(video.pathname,'/file/d/1VGDI7ahluaqO9hLiW0Q6UGmDuzmy4TAH/preview');
 assert.equal(await t.locator('#lesson button,#lesson select').count(),0);
 assert.equal(await t.locator('#lesson a').getAttribute('href'),video.href.replace('/preview','/view'));
 assert.ok((await player.boundingBox()).y<(await t.locator('#booklist #title').boundingBox()).y);
 await t.locator('#exit').click();
 assert.equal(await player.count(),0);
 await watch(t,'3.59');
 const group=t.getByRole('combobox',{name:'篩選桌遊'});
 await group.selectOption('videos');
 await t.locator('.catalog-find input').fill('Decrypto');
 await t.locator('.catalog-row[data-key="bgg-225694"] [data-lesson]').click();
 await player.waitFor();
 assert.equal(new URL(await player.getAttribute('src')).pathname,'/file/d/'+lessonFiles.get('bgg-225694').drive+'/preview');
 await locked(t);
 await t.locator('#exit').click();
 await group.selectOption('all');
 await t.locator('.catalog-find input').fill('風聲');
 assert.equal(await t.locator('.catalog-row[data-key=spy]').count(),0);
 await locked(t);
 await t.locator('.catalog-find input').fill('');
 await shot(t,'library-member-desktop');
 // Each format uses its reviewed source, including aliases shared with registration.
 for(const [page,query,title,format,count] of [
   [p,'Soulaween','蒐靈祭','繁體中文 PDF',1],
   [t,'臺北大空襲','台北大空襲','繁體中文圖文教學',1],
   [p,'本草','本草','Google 雲端硬碟',1],
   [p,'貓老闆的路邊攤','台灣夜市','另看集資試玩版圖解',1],
   [t,'Kimono Memories','和服印象','基本模式',2],
   [p,'Gift Swap','交換禮物','Dropbox',1],
   [t,'1st Band','王牌天團','Google 文件',1],
   [p,'亞瑟傳奇','亞瑟傳奇','繁體中文圖文教學',1],
   [t,'Dintao','拚陣頭','繁體中文圖文教學',1],
   [p,'作伙來辦桌','作伙來辦桌','繁體中文圖文教學',1]
 ]){
  await page.locator('.catalog-find input').fill(query);
  await page.locator('[data-detail]').filter({hasText:title}).first().click();
  const dialog=page.locator('#booklist[open]');
  await dialog.waitFor();
  assert.equal(await dialog.locator('.brand').textContent(),'守夜人典籍');
  assert.equal(await dialog.locator('#title').textContent(),title);
  await watch(dialog.locator('#detail'),format);
  assert.equal(await dialog.locator('#tips li').count(),8);
  assert.equal(await dialog.locator('#documents a[target=_blank][rel~=noopener]').count(),count);
  assert.equal(await dialog.locator('#documents a.main').textContent(),'查看規則');
  if(title==='台灣夜市'){
   const photoLink=dialog.locator('#detail a');
   assert.equal(new URL(await photoLink.getAttribute('href')).hostname,'www.punchboardgame.com');
  }
  await dialog.locator('#cover').evaluate(img=>img.decode());
  await locked(page);await wide(page);
  await shot(page,'tw-reader-'+title);
  await dialog.locator('#exit').click();
 }
 if(full){
  await lookup.fill(label);
  await p.locator('[data-detail]').first().click();
  const detail=p.locator('#booklist[open]');
  await watch(detail,'測試說明');await watch(detail,'測試提示');await locked(p);
  await p.locator('#exit').click();
  await lookup.fill(hiddenName);
  await watch(p,'找不到');
  await lookup.fill('風聲');
  assert.equal(await p.locator('.catalog-row[data-key=spy]').count(),0);
  await lookup.fill('');
  await p.locator('[data-stock-only]').click();
  assert.equal(await p.locator('.catalog-row').count(),2);
  await watch(p,'3.59');
 }else{
  await lookup.fill('');
  await watch(p,String(listedNames.length));
 }
 await g.locator('[data-edit]').first().waitFor();
 await g.locator('.catalog-find input').fill('塗鴉神諭');
 await g.locator('[data-detail]').first().click();
 await g.locator('#edit-game:visible').click();
 await g.locator('[name=title]').waitFor();
 assert.equal(await g.locator('[name=title]').inputValue(),'塗鴉神諭');
 await g.evaluate(()=>window.simulateRole('member'));
 await g.locator('[data-detail]').first().waitFor();
 await locked(g);
 await g.locator('[data-detail]').first().click();
 await g.locator('#booklist[open]').waitFor();
 await g.evaluate(()=>window.simulateRole('logout'));
 await watch(g,'請使用社員帳號登入');
 assert.equal(await g.locator('#booklist[open],.catalog-row').count(),0);
 console.log('通過守夜人典籍的手機和桌面、搜尋、連結、唯讀、權限撤回及登出。',full?'共享館藏':'內建館藏');
}
