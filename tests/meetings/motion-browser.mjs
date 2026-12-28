// node tests/meetings/guest-browser.mjs --browser --motion (isolated emulator).
import assert from 'node:assert/strict';
import {commit} from '../chat/emulator.mjs';
import {officer,third,names,close,check,verdict,places} from './guest-check.mjs';
import {guestKey} from '../../registrations/guest.mjs';

export async function checkMotion({actor,wide,visit,shot,watch}){
 const staff=await actor(officer,390,'dark'),member=await actor(third,375,'light');
 const pages=[staff,member];
 // Close the emulator's long poll before changing documents in WebKit.
 const leave=p=>p.evaluate(()=>firebase.firestore().terminate());
 for(const p of pages){
  await p.addInitScript(()=>{
   const animate=Element.prototype.animate;
   window.effects=[];
   Element.prototype.animate=function(frames,options){
    const animation=animate.call(this,frames,options);
    if(options?.id)window.effects.push({id:options.id,seat:this.closest('[data-seat]')?.dataset.seat});
    return animation;
   };
  });
  await visit(p,'/registrations/');
  await p.locator('.survey-direct').waitFor();
 }
 await member.locator('.survey-direct').tap();
 await watch(member,'報名成功');
 assert.equal(await member.locator('.round-seal').count(),0);
 await staff.locator('input[name=guest]').check();
 await staff.locator('.survey-direct').tap();
 assert.equal(await staff.locator('.round-receipt').count(),0);
 await staff.locator('input[name=guestName]').fill('朋友甲');
 await staff.locator('input[name=guestName]').blur();
 await staff.locator('.survey-save').click();
 await staff.locator('.round-seal').waitFor();
 await watch(staff.locator('.round-receipt'),'待審核');
 await staff.waitForTimeout(510);
 await wide(staff);await shot(staff.locator('[data-status]'),'receipt-dark');
 await close(undefined,{[officer]:names[officer],[third]:names[third]});
 await Promise.all(pages.map(leave));
 await Promise.all(pages.map(p=>visit(p,'/meetings/')));
 await watch(staff,'攜伴申請待審核');
 const chair=(p,n)=>p.locator('[data-seat="'+n+'"]');
 const color=el=>el.locator('.seat-icon').evaluate(x=>getComputedStyle(x).getPropertyValue('--seat-fill').trim());
 const shakes=p=>p.evaluate(()=>[...new Set(window.effects.filter(x=>x.id==='chair-settle').map(x=>x.seat))]);
 await chair(member,1).tap();
 await member.locator('[data-seat="1"].mine').waitFor();
 assert.deepEqual(await shakes(member),[]);
 await staff.locator('[data-seat="1"].occupied').waitFor();
 assert.equal(await color(chair(staff,1)),'#b32435');
 assert.equal(await color(chair(staff,2)),'#000');
 assert.deepEqual(await shakes(staff),[]);
 // Exercise contention against the same board. The occupied chair, the
 // reserved seat and the locked seat must all be excluded.
 const hints=await staff.evaluate(async()=>{
  const {seatFeedback}=await import('/meetings/seat-motion.mjs?v=glow1');
  const preview=document.querySelector('#meeting-app').cloneNode(true);
  preview.removeAttribute('id');preview.style.position='fixed';
  preview.style.visibility='hidden';document.body.append(preview);
  const visual=seatFeedback(preview),board={id:'demo'};
  visual.draw(board);visual.conflict('a','1');
  preview.querySelector('.seat-table').setAttribute('data-full','');
  visual.draw(board);
  const result=[...new Set(window.effects.filter(e=>e.id==='seat-available').map(e=>e.seat))];
  const gold=window.effects.filter(e=>e.id==='seat-table-full').length;
  window.effects=[];visual.draw(board,false);visual.conflict('a','1');
  const forbidden=window.effects.some(e=>e.id==='seat-available');
  window.effects=[];preview.remove();return {result,gold,forbidden};
 });
 assert.deepEqual(hints.result.sort(),['2','3','4']);assert.equal(hints.gold,1);
 assert.equal(hints.forbidden,false);
 const top=()=>staff.locator('.seat-table').first().evaluate(el=>el.getBoundingClientRect().top+scrollY);
 const unseated=await top();
 await staff.locator('[data-auto=a]').tap();
 await staff.locator('[data-seat="2"].mine').waitFor();
 await staff.waitForFunction(()=>window.effects.some(x=>x.seat==='2'));
 assert.ok(Math.abs(await top()-unseated)<1,'first seat must not move the table');
 await chair(staff,2).tap();
 await staff.locator('[data-seat="2"]:not(.mine)').waitFor();
 assert.ok(Math.abs(await top()-unseated)<1,'cancelling must not move the table');
 await staff.evaluate(()=>window.effects=[]);
 await check(commit(officer,[verdict(officer)]),200);
 await staff.locator('[data-rider=guest]').waitFor();
 await staff.locator('[data-auto=a]').tap();
 await staff.locator('[data-seat="2"].mine').waitFor();
 await staff.locator('[data-rider=guest][aria-pressed=true]').waitFor();
 assert.ok(await staff.evaluate(()=>window.effects.some(e=>e.id==='seat-rider')));
 assert.equal(await color(chair(staff,2)),'#1765ae');
 assert.deepEqual(await shakes(staff),['2']);
 await staff.locator('[data-action=dismiss-guest]').tap();
 await chair(staff,4).tap();
 await staff.locator('[data-seat="4"][data-friend]').waitFor();
 await staff.waitForFunction(()=>window.effects.some(x=>x.seat==='4'));
 assert.deepEqual(await shakes(staff),['2','4']);
 assert.equal((await places())[guestKey(officer)].mapValue.fields.seat.stringValue,'4');
 await staff.waitForTimeout(520);
 assert.equal(await chair(staff,4).locator('.seat-icon').evaluate(x=>getComputedStyle(x).transform),'none');
 await wide(staff);await shot(staff.locator('.seat-table').first(),'chairs-dark');
 await staff.evaluate(()=>window.effects=[]);
 await chair(staff,4).tap();
 await staff.locator('[data-seat="4"]:not(.mine)').waitFor();
 // A committed snapshot can replace the icon between two locator calls in WebKit.
 await staff.waitForFunction(()=>{
  const icon=document.querySelector('[data-seat="4"]:not(.mine) .seat-icon');
  return icon&&getComputedStyle(icon).getPropertyValue('--seat-fill').trim()==='#000';
 });
 assert.deepEqual(await shakes(staff),[]);
 await staff.emulateMedia({reducedMotion:'reduce'});
 await chair(staff,3).tap();
 await staff.locator('[data-seat="3"][data-friend]').waitFor();
 assert.deepEqual(await shakes(staff),[]);
 console.log('通過本人與攜伴、成功才蓋章、點桌落在正確空位、點椅及取消、原有椅色、一般社員與減少動態效果。');

 for(const [p,enabled] of [[member,false],[staff,true]]){
  await p.emulateMedia({reducedMotion:'no-preference'});
  await leave(p);
  await visit(p,'/meetings/library/');
  await p.locator('.catalog-find input').fill('阿瓦隆');
  const cover=p.locator('.catalog-row[data-key=avalon] [data-art] img');
  await cover.scrollIntoViewIfNeeded();await cover.evaluate(x=>x.decode());
  const y=await p.evaluate(()=>scrollY);
  await cover.tap();
  await p.locator('#booklist[open]').waitFor();
  await p.waitForTimeout(385);
  assert.equal(await p.evaluate(()=>window.effects.some(x=>x.id==='catalog-cover-in')),enabled);
  await shot(p,'catalog-move-'+enabled);
  // On WebKit, a modal shadow host can intercept Playwright's element hit test.
  const exit=await p.locator('#exit').boundingBox();
  await p.touchscreen.tap(exit.x+exit.width/2,exit.y+exit.height/2);
  await p.locator('#booklist[open]').waitFor({state:'detached'});
  assert.equal(await p.evaluate(()=>window.effects.some(x=>x.id==='catalog-cover-out')),enabled);
  assert.ok(Math.abs(y-await p.evaluate(()=>scrollY))<=1);
  assert.equal(await p.locator('.catalog-find input').inputValue(),'阿瓦隆');
  if(enabled){
   await cover.tap();await p.locator('#edit-game').click();
   const form=p.locator('.catalog-edit[slot=editor]');
   await form.waitFor();
   assert.equal(await form.locator('input[name=title]').inputValue(),'阿瓦隆');
   assert.ok(await form.locator('input[name=title]').evaluate(el=>document.activeElement===el));
   assert.ok(await p.evaluate(()=>window.effects.some(x=>x.id==='staff-field')));
   for(const width of [320,390,1280]){
    await p.setViewportSize({width,height:844});
    await p.waitForTimeout(300);
    await shot(p,'catalog-inline-'+width);
    const sizes=await p.locator('#booklist').evaluate(el=>[el.clientWidth,el.scrollWidth]);
    assert.ok(sizes[1]<=sizes[0]+1,'editor overflow '+width+' '+sizes);
    assert.equal(await p.locator('#edit-game:visible').count(),0);
    const a=await p.locator('.hero .poster').boundingBox(),b=await p.locator('.hero .name').boundingBox();
    assert.ok(a.x+a.width<=b.x,'keep the full game name visible at '+width);
   }
   await p.setViewportSize({width:390,height:844});
   await form.locator('[data-cancel]').click();
   await form.waitFor({state:'detached'});
   assert.equal(await p.locator('.catalog-find input').inputValue(),'阿瓦隆');
   await cover.tap();
   await p.locator('#booklist').evaluate(el=>el.scrollTop=el.scrollHeight);
   await p.keyboard.press('Escape');
   await p.locator('#booklist[open]').waitFor({state:'detached'});
   assert.equal(await p.evaluate(()=>window.effects.filter(x=>x.id==='catalog-cover-out').length),2);
  }
  await p.evaluate(()=>window.effects=[]);
  await p.emulateMedia({reducedMotion:'reduce'});
  await cover.tap();await p.locator('#booklist[open]').waitFor();
  await p.keyboard.press('Escape');
  await p.locator('#booklist[open]').waitFor({state:'detached'});
  assert.deepEqual(await p.evaluate(()=>window.effects),[]);
 }
 console.log('通過典籍開啟與返回、搜尋及捲動位置、一般社員原版和減少動態效果。');
}
