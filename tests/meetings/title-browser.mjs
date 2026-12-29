// Driven by guest-browser.mjs on the isolated Firestore emulator.
import assert from 'node:assert/strict';
import {call,str} from '../chat/emulator.mjs';
import {coverId} from '../../meetings/cover-store.mjs';
import {readFile} from 'node:fs/promises';

export async function checkForm(p,{wide,shot,watch}){
 await p.getByText('修改報名與開桌意願',{exact:true}).tap();
 await p.locator('input[name=choice][value="主動開桌"]').check();
 const own=p.locator('[name=plan0-own]'),club=p.locator('[name=plan0-club]');
 const results=p.locator('#plan0-own-matches');
 const values=(index=0)=>p.locator('.survey-plan').nth(index).locator('.survey-limits select,.survey-limits input')
   .evaluateAll(fields=>fields.map(el=>el.value));
 const defaults=p.locator('.survey-plan').first().locator('.survey-defaults');
 await own.fill('臺北大空襲');
 // First focus lazy-loads the local library. Defaults must catch up with early input.
 await watch(defaults,'台北大空襲');
 assert.deepEqual(await values(),['2','4','40～60']);
 await own.fill('Soulaween');
 assert.deepEqual(await values(),['2','2','15～30']);
 await own.fill('南街殷賑');
 assert.deepEqual(await values(),['4','8','30']);
 await watch(defaults,'4、6、8 人');
 await own.fill('阿瓦');
 await results.getByText('阿瓦隆',{exact:true}).waitFor();
 assert.deepEqual(await values(),['','','']);
 await own.fill('風聲');
 assert.deepEqual(await values(),['3','9','30～60']);
 await own.fill('找不到的遊戲');
 assert.deepEqual(await values(),['','','']);
 await own.fill('風聲；RA 太陽；花磚物語');
 await own.evaluate(input=>{input.setSelectionRange(8,8);input.dispatchEvent(new Event('click'));});
 await results.getByText('太陽神',{exact:true}).waitFor();
 await results.getByText('太陽神',{exact:true}).tap();
 assert.equal(await own.inputValue(),'風聲；太陽神；花磚物語');
 await own.fill('伊斯坦堡 大盒');
 await results.getByText('基本版').waitFor();
 assert.equal(await own.inputValue(),'伊斯坦堡 大盒');
 await own.fill('阿瓦龍');
 await results.getByText('阿瓦隆',{exact:true}).waitFor();
 await own.press('ArrowDown');
 await own.press('Enter');
 assert.equal(await own.inputValue(),'阿瓦隆');
 assert.deepEqual(await values(),['5','10','30']);
 await own.fill('阿納克遺跡');
 assert.deepEqual(await values(),['1','4','30～120']);
 await p.locator('[name=plan0-minimum]').selectOption('3');
 assert.deepEqual(await values(),['3','4','90～120']);
 await own.fill('RA 太陽神');
 assert.deepEqual(await values(),['3','5','45～60']);
 await defaults.getByRole('button',{name:'套用《太陽神》'}).tap();
 assert.deepEqual(await values(),['2','5','45～60']);
 await own.fill('');
 await own.fill('RA 太陽神；伊斯坦堡 大盒；阿瓦龍；待移除遊戲；蒐靈祭');
 assert.equal((await call('owner','/meetingClubGames/current','PATCH',{fields:{rev:{integerValue:'1'},titles:str('花磚物語；石器時代')}})).status,200);
 await club.fill('花磚');
 await p.locator('#plan0-club-matches [role=option]').first().waitFor();
 await p.waitForFunction(()=>document.querySelector('#plan0-club-matches img')?.naturalWidth>0);
 await wide(p);
 await shot(p.locator('.survey-plan').first(),'light-suggest');
 await p.locator('#plan0-club-matches').getByText('花磚物語',{exact:true}).tap();
 assert.equal(await club.inputValue(),'花磚物語');
 assert.deepEqual(await values(),['2','5','45～60']);
 await defaults.getByRole('button',{name:'套用《花磚物語》'}).tap();
 assert.deepEqual(await values(),['2','4','30～45']);
 await wide(p);
 await shot(p.locator('.survey-plan').first(),'plan-defaults-mobile');
 await p.locator('input[name=second]').check();
 const second=p.locator('[name=plan1-borrowed]');
 await second.fill('AzlU');
 await p.locator('#plan1-borrowed-matches').getByText('花磚物語',{exact:true}).waitFor();
 await second.press('Escape');
 await second.fill('Avalon');
 assert.deepEqual(await values(1),['5','10','30']);
 await p.locator('[name=plan1-minutes]').fill('75');
 await second.fill('風聲');
 assert.deepEqual(await values(1),['3','9','75']);
 assert.deepEqual(await values(),['2','4','30～45']);
 await p.locator('input[name=second]').uncheck();
 await p.locator('[name=plan0-minimum]').selectOption('2');
 await p.locator('[name=plan0-maximum]').selectOption('6');
 await p.locator('[name=plan0-minutes]').fill('60～90');
 await p.locator('.survey-save').tap();
 await own.waitFor({state:'hidden'});
 await watch(p,'伊斯坦堡 大盒');
 await p.getByText('修改報名與開桌意願',{exact:true}).tap();
 await own.focus();
 await results.waitFor({state:'attached'});
 assert.deepEqual(await values(),['2','6','60～90']);
 await p.getByText('修改報名與開桌意願',{exact:true}).tap();
 console.log('通過報名手機點選、縮圖、鍵盤、第一及第二劇本、錯字建議、版本保留和中間替換。');
 return ['RA 太陽神','伊斯坦堡 大盒','阿瓦龍','待移除遊戲','蒐靈祭','花磚物語'];
}

export async function checkPlanner(manager,q,{wide,shot,watch}){
 const row=manager.locator('tr[data-source=survey]').first();
 await row.locator('[data-choose]').check();
 await row.locator('[data-field=order]').fill('2');
 await row.locator('[data-field=capacity]').fill('5');
 await row.locator('[data-adjust]').click();
 const picker=manager.locator('[data-picker]:visible');
 const action=(name)=>picker.getByRole('button',{name,exact:true});
 await picker.locator('[data-field=game]:enabled').waitFor();
 await action('移除 待移除遊戲').click();
 const fromTaiwan=row.locator('[data-games]>span').filter({hasText:'蒐靈祭'});
 await fromTaiwan.waitFor();
 assert.doesNotMatch(await fromTaiwan.textContent(),/未收錄|將新增/);
 assert.equal(await action('新增至桌遊庫 蒐靈祭').count(),0);
 await action('改配對 阿瓦龍').click();
 await picker.locator('[data-match]').selectOption('阿瓦隆');
 const edition=action('新增至桌遊庫 伊斯坦堡 大盒');
 if(await edition.count())await edition.click();
 const game='隔離遊戲'+Date.now();
 await picker.locator('[data-field=game]').fill(game);
 await picker.locator('[data-create]').click();
 const details=manager.locator('.plan-note').filter({hasText:game});
 await details.locator('summary').click();
 await details.locator('[data-intro]:enabled').fill('隔離測試簡介');
 // Windows WebKit does not infer a MIME type for a .webp fixture on disk.
 await details.locator('input[type=file]').setInputFiles({name:'avalon.webp',mimeType:'image/webp',
  buffer:await readFile(new URL('../../meetings/covers/avalon.webp',import.meta.url))});
 await watch(manager,'已壓縮，儲存排桌後會更新共用封面');
 await wide(manager);await shot(manager.locator('[data-planner]'),'dark-admin');
 await manager.setViewportSize({width:360,height:850});
 await wide(manager);await shot(manager.locator('[data-planner]'),'dark-mobile-admin');
 await manager.setViewportSize({width:1100,height:920});
 await manager.locator('[data-save-plan]').click();
 await manager.waitForFunction(()=>document.querySelector('#meeting-msg')?.textContent.includes('已儲存排桌')||
   document.querySelector('[data-plan-message].form-error'));
 const error=await manager.locator('[data-plan-message].form-error').allTextContents();
 assert.deepEqual(error,[]);
 if(process.argv.includes('--webkit'))await manager.evaluate(()=>firebase.firestore().terminate());
 await manager.reload();
 await row.locator('[data-choose]:checked').waitFor();
 assert.equal(await manager.locator('tr[data-source=manual]').count(),0);
 const names=await row.locator('[data-games]>span').allTextContents();
 assert.equal(names.length,6);
 const key=await coverId('蒐靈祭');
 for(const collection of ['meetingGameLibrary','meetingGameTitles']){
  assert.equal((await call('owner','/'+collection+'/'+key)).status,404);
 }
 for(const [i,name] of ['太陽神','伊斯坦堡 大盒','阿瓦隆','蒐靈祭','花磚物語',game].entries())assert.ok(names[i].startsWith(name),name);
 await q.locator('.seat-table').getByText(game,{exact:true}).first().waitFor();
 const results=await q.evaluate(async query=>{
  const {indexedTitles}=await import('/meetings/title-index.mjs?v=names1');
  const {catalogueMatches}=await import('/meetings/catalog-search.mjs?v=names1');
  const data=await indexedTitles(firebase.firestore(),()=>true);
  return [data.titles.includes(query),catalogueMatches(data.titles,'Istanbul Big Box')[0]];
 },game);
 assert.deepEqual(results,[true,'伊斯坦堡 大盒']);
 await q.evaluate(async name=>{
  const {surveyForm}=await import('/registrations/survey-form.mjs?v=names1');
  const section=document.createElement('section');section.id='club-rounds';
  section.append(surveyForm(null,null,{db:firebase.firestore(),staff:false,active:()=>true}));
  document.body.append(section);
  section.querySelector('[value="主動開桌"]').click();
 },game);
 await q.locator('[name=plan0-own]').fill(game);
 await q.waitForFunction(()=>document.querySelector('#plan0-own-matches img')?.src.startsWith('data:image/')&&
  document.querySelector('#plan0-own-matches img').naturalWidth>0);
 await q.locator('#plan0-own-matches [role=option]').first().tap();
 assert.equal(await q.locator('[name=plan0-own]').inputValue(),game);
 await q.locator('#club-rounds').evaluate(n=>n.remove());
 console.log('通過排桌移除、改配對、加入版本、建立遊戲、儲存並重開、檢查社員查詢索引和原報名單。');
}
