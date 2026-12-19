// node tests/meetings/guest-browser.mjs --browser --preview
// Uses only the isolated guest fixture and its restricted emulator port.
import assert from 'node:assert/strict';
import {base,call,commit} from '../chat/emulator.mjs';
import {member,other,officer,meeting,close,check,move,key,verdict} from './guest-check.mjs';

export async function checkPreview({actor,wide,visit,shot,watch}){
 const [p,q,staff]=await Promise.all([actor(member,360,'dark'),actor(other,1120,'light'),actor(officer,1120,'dark')]);
 const board='/meetingAdminPilot/'+meeting,pointer='/clubMeetingState/seating',guide=board+'/guides/weekly';
 const read=async path=>(await (await call('owner',path)).json()).fields;
 const num=n=>({integerValue:String(n)});
 const patch=(path,f)=>check(call('owner',path+'?'+Object.keys(f).map(k=>'updateMask.fieldPaths='+k).join('&'),'PATCH',{fields:f}),200);
 await check(commit(officer,[verdict(member,'approved','測試朋友')]),200);
 await close();
 await patch(guide,{rev:num(1),cards:{arrayValue:{values:[]}}});
 await visit(staff,'/meetings/admin/?id='+meeting);
 await staff.locator('[data-total=registered]').waitFor();
 const settings=staff.locator('form[data-kind=settings]');
 const field=k=>settings.locator('[name='+k+']');
 const save=async()=>{
  const seen=await settings.elementHandle();
  await settings.getByRole('button',{name:'儲存例會'}).click();
  await staff.waitForFunction(el=>!el.isConnected,seen,{timeout:5500}).catch(async e=>{
   throw Error((await settings.locator('.form-error').textContent({timeout:600}).catch(()=>''))||e.message);
  });
  await staff.locator('[data-total=registered]').waitFor();
 };
 const now=Date.now(),wall=n=>new Date(now+(480+n)*60000).toISOString().slice(0,16);
 assert.equal(await field('previewAt').inputValue(),'');
 await field('previewAt').fill(wall(40));
 await field('opens').fill(wall(30));
 await settings.getByRole('button',{name:'儲存例會'}).click();
 await watch(staff,'開放預覽時間不可晚於開放選位');
 await settings.locator('.form-error').waitFor();
 assert.equal((await read(board)).rev.integerValue,'1');
 await field('previewAt').fill(wall(12));
 await field('status').selectOption('草稿');await save();
 await check(call(member,board),403);
 await field('status').selectOption('開放選位');
 await wide(staff);await shot(settings,'admin-preview');
 await staff.setViewportSize({width:360,height:780});await wide(staff);await shot(settings,'admin-preview-mobile');
 await save();
 const mark=await read(pointer);
 const job=rev=>'/clubMeetingJobs/seat-'+meeting+'-'+rev.integerValue;
 assert.equal(mark.previewAt.integerValue,String(Date.parse(wall(12)+'+08:00')));
 assert.equal((await read(job(mark.rev))).kind.stringValue,'seat');
 await Promise.all([visit(p,'/meetings/'),visit(q,'/meetings/')]);
 await watch(p,'目前沒有例會可以選位');await watch(q,'目前沒有例會可以選位');
 await check(call(member,board),403);await check(call(member,guide),403);
 await check(call(officer,board),200);await check(call(officer,guide),200);
 await check(move(member,member,1),403);await check(move(member,key,2),403);
 await p.locator('.seat-refresh').tap();
 await watch(p,'座位已更新');
 assert.equal(await p.locator('.seat-table').count(),0);
 await field('previewAt').fill(wall(30));await save();
 const next=await read(pointer);
 assert.equal(next.previewAt.integerValue,(await read(board)).opens.integerValue);
 await check(call('owner',job(next.rev)),404);
 await check(commit(officer,[{update:{name:base+board,fields:{...await read(board),previewAt:num(now),rev:num(Number(next.rev.integerValue)+1)}}}]),403);
 await field('previewAt').fill('');await save();
 assert.equal((await read(pointer)).previewAt,undefined);
 await watch(p,'桌次預覽中');
 await check(call(member,guide),200);await check(move(member,member,1),403);
 await field('previewAt').fill(wall(10));await save();
 await p.locator('.seat-table').waitFor({state:'detached'});
 console.log('通過草稿、預覽時間驗證、手機與桌機、未到時間禁止讀取桌次及簡介、重新排程不重送通知。');
 // Shrink the two boundaries to seconds, without advancing the client clock.
 const start=Date.now()+2100,opens=start+4200;
 await patch(board,{previewAt:num(start),opens:num(opens)});
 await patch(pointer,{previewAt:num(start)});
 await Promise.all([watch(p,'桌次預覽中'),watch(q,'桌次預覽中')]);
 for(const page of [p,q]){
  await wide(page);
  assert.equal(await page.locator('.chair:enabled,.table-pick:enabled,[data-rider],[data-release],[data-action=cancel]').count(),0);
  await page.locator('#table-guide summary').click();
  await watch(page,'阿瓦隆');
  await shot(page.locator('#meeting-app'),page===p?'mobile-preview':'desktop-preview');
 }
 await check(move(member,member,1),403);await check(move(member,key,2),403);
 await p.locator('[data-seat="1"]:enabled').waitFor();
 assert.ok(Date.now()>=opens);
 assert.ok(await p.locator('#table-guide').getAttribute('open')!==null);
 await p.locator('[data-seat="1"]').tap();
 await p.locator('[data-seat="1"][data-release]').waitFor();
 await p.locator('[data-rider=guest][aria-pressed=true]').waitFor();
 await q.locator('[data-seat="1"]:disabled').waitFor();
 assert.equal((await read(board)).places.mapValue.fields[member].mapValue.fields.seat.stringValue,'1');
 await check(commit(member,[{update:{name:base+board,fields:{...await read(board),previewAt:num(1)}}}]),403);
 console.log('通過實際計時到點自動預覽、保留展開的遊戲簡介、到點自動選位解鎖、攜伴連續選位及其他裝置同步。');
}
