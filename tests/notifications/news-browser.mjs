// Start a clean rules emulator on 8277 and tests/notifications/preview.mjs on 8278.
// No production credentials, review email or real Firestore writes.
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)('playwright');
const browser=await chromium.launch({channel:'chrome',headless:true});
try{
  const base='http://127.0.0.1:8278';
  const ctx=await browser.newContext({viewport:{width:390,height:832},hasTouch:true,locale:'zh-TW'});
  const p=await ctx.newPage(),L=s=>p.locator(s),delay=n=>p.waitForTimeout(n);
  const go=(path,as='gm',params='')=>p.goto(base+path+'?as='+as+params,{waitUntil:'domcontentloaded'});
  p.setDefaultTimeout(15000);
  const errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  await ctx.route('**/*',route=>{
    const req=route.request(),url=new URL(req.url());
    if(url.hostname==='127.0.0.1'&&['8277','8278'].includes(url.port))return route.continue();
    if(req.method()==='GET'&&['www.gstatic.com','cdnjs.cloudflare.com','cdn.jsdelivr.net','unpkg.com'].includes(url.hostname)&&!url.href.includes('emailjs'))return route.continue();
    return route.abort();
  });
  for(const role of ['me','tester']){
    await go('/guides/new/',role);
    await L('#postRulesConfirmBtn').click();
    assert.ok(await L('#guideContent').isVisible());
    assert.equal(await L('.press-edit').count(),0);
  }
  // Write and preview a homepage story.
  {
    await go('/news/admin/');await L('.press-edit').waitFor();

    const editor=L('.press-edit');
    await L('[data-title]').fill('冬夜小聚｜在桌上探訪迷霧森林');
    await editor.fill('這週三來一場新的冒險！');
    await editor.press('Control+a');await L('[aria-label="粗體"]').click();await editor.press('End');await editor.press('Enter');
    await editor.press('Control+b');await p.keyboard.insertText('新手場有幹部教學，歡迎第一次來的守夜人一起入座。');
    await L('input[type=file]').setInputFiles('meetings/covers/bgg-174430.webp');
    await L('.press-edit img').first().waitFor({timeout:12000}).catch(async e=>{console.log(await L('.press-feedback').innerText());throw e;});
    for(const w of [390,1100,320,768]){await p.setViewportSize({width:w,height:1000});await delay(150);assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));}
    await L('.press-save button').nth(1).click();await L('.press-proof .press-story').waitFor();await L('.press-proof button').click();
    await L('.press-save .press-main').click();await p.waitForFunction(()=>location.search.includes('id=')||!!document.querySelector('.press-feedback.press-error')?.textContent);assert.ok(new URL(p.url()).searchParams.get('id'));
  }

  // Select all three sources and verify staff vs member visibility.
  {
    const label='冬夜小聚';
    await go('/news/admin/','gm','&light=1#carousel');
    const choose=async (key,text)=>{await L('.press-picker select').selectOption(key);await L('.press-choices .press-line').filter({hasText:text}).first().locator('button').click({timeout:11500});};
    const list=L('.press-lineup .press-line');await L('.press-lineup').waitFor();
    while(await list.count()){await list.first().getByText('移除').click()}
    await choose('news',label);await choose('static','本機桌遊記事');await choose('guide','河畔集市');
    assert.equal(await list.count(),3);await list.last().getByText('↑').click();
    assert.ok((await list.nth(1).innerText()).includes('河畔集市'));
    await L('.press-main').click();await p.waitForFunction(()=>document.querySelector('.press-error')||document.querySelector('.press-feedback')?.textContent.includes('已儲存'));console.log(await L('.press-feedback').innerText());
    for(const w of [390,1100,320,768]){await p.setViewportSize({width:w,height:1000});await delay(100);assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));}
    for(const actor of ['me','tester','admin','gm']){
      const staff=['admin','gm'].includes(actor);
      await go('/club-admin/',actor);await delay(750);
      assert.equal(await L('a[href^="/news/admin/"]').count(),staff?2:0);
      await go('/',actor);
      if(staff)await L('#homeCarousel .home-carousel-slide.active').waitFor();else await delay(650);
      assert.equal(await L('.press-rotation,.press-feed').count(),0);
      // Existing imported stories can appear next to the newly published one.
      const latest=L('.home-post-list .home-post-card').filter({hasText:label});
      if(staff)await latest.first().waitFor();
      assert.equal(await latest.count(),staff?1:0);
      assert.equal(await L('#homeCarousel:visible').count(),1);
      if(staff){
        if(actor==='admin')await p.getByText('稍後再選').click({timeout:3300}).catch(()=>{});
        assert.equal(await L('.home-carousel-slide').count(),3);
        assert.ok((await L('.home-carousel-slide.active a').textContent()).includes(label));
        assert.equal(await L('.home-carousel-btn').count(),0);
        const rail=L('.home-carousel-track');
        await rail.scrollIntoViewIfNeeded();
        const {x,y,width,height}=await rail.boundingBox();
        const next=async()=>{
          await p.mouse.move(x+width*.8,y+height*.5);
          await p.mouse.down();
          await p.mouse.move(x+width*.2,y+height*.5,{steps:8});
          await p.mouse.up();
        };
        await next();assert.equal(await L('.home-carousel-slide.active a').getAttribute('href'),'/guides/post/?id=localGuide');
        await next();assert.equal(await L('.home-carousel-slide.active a').getAttribute('href'),'/post/2026-12-18-promo/');
        await next();
        const key=(await L('.home-carousel-slide.active a').getAttribute('href')).slice(10);
        await go('/news/',actor,'&id='+key);
        await L('.press-story img').first().waitFor();assert.ok((await L('.press-story').innerText()).includes('新手場'));
      }else{
        await go('/news/admin/',actor);await p.getByText('此功能目前僅供幹部與管理員使用。').waitFor();assert.equal(await L('.press-edit').count(),0);
      }
      console.log(actor,'權限及輪播確認');
    }
  }

  // Paste unsafe HTML and large images. Re-open a draft.
  {
    await go('/news/admin/','gm','&light=1');
    const t=L('.press-edit');await t.waitFor();await L('[data-title]').fill('每人一局 ‧ 遊戲說明');
    await t.fill('文字開場');
    await t.press('End');
    await t.evaluate(editor=>{
     const clip=new DataTransfer();
     clip.setData('text/html','<p onclick="window.bad=1"><b>第一段粗體</b><em>斜體</em><a href="javascript:alert(1)">沒有連結</a><a href="https://example.org/">來源</a></p><img src="https://example.org/error.png" onerror="window.bad=2"><svg onload="window.bad=3"></svg><script>window.bad=4</script>');
     editor.dispatchEvent(new ClipboardEvent('paste',{clipboardData:clip,bubbles:true,cancelable:true}));
    });
    await delay(190);
    assert.equal(await t.locator('img,script,svg,[onclick],[onerror],[href^="javascript"]').count(),0);assert.equal(await t.locator('b, strong').count(),1);assert.equal(await t.locator('a').count(),1);
    const raw=await t.evaluate(async editor=>{
     const can=document.createElement('canvas');can.width=1800;can.height=1220;const ctx=can.getContext('2d');const data=ctx.createImageData(can.width,can.height);
     for(let i=0;i<data.data.length;i+=4){data.data[i]=Math.random()*255;data.data[i+1]=Math.random()*255;data.data[i+2]=Math.random()*255;data.data[i+3]=255;}
     ctx.putImageData(data,0,0);
     const image=await new Promise(r=>can.toBlob(r,'image/jpeg',.96));
     const clip=new DataTransfer(); for(let i=0;i<5;i++)clip.items.add(new File([image],'picture'+i+'.jpg',{type:image.type}));
     editor.dispatchEvent(new ClipboardEvent('paste',{clipboardData:clip,bubbles:true,cancelable:true}));
     return image.size*5;
    });
    await t.locator('img').nth(4).waitFor({timeout:30000});console.log('source bytes',raw);await L('.press-save button').first().click();
    await p.waitForFunction(()=>location.search.includes('id=')||!!document.querySelector('.press-feedback.press-error')?.textContent,null,{timeout:22000});
    console.log('draft',await L('.press-feedback').textContent());
    const data=await p.evaluate(async()=>{const id=new URL(location.href).searchParams.get('id');
    const doc=await firebase.firestore().doc('clubNewsBodies/'+id).get({source:'server'}),card=(await firebase.firestore().doc('clubNews/'+id).get({source:'server'})).data();
    return [new TextEncoder().encode(doc.data().html).length,card.cover.length,card.status,card.publishedAt??null];});console.log('bytes',data);
    assert.ok(data[0]<720001&&data[1]<=48000&&data[2]==='draft'&&!data[3]);
    await go('/news/admin/','gm','&light=1&id='+new URL(p.url()).searchParams.get('id'));await t.locator('img').nth(4).waitFor({timeout:12000});assert.equal(await t.locator('a').count(),1);assert.equal(await p.evaluate(()=>window.bad||null),null);
    console.log('read draft',await t.locator('img').evaluateAll(imgs=>imgs.map(im=>[im.naturalWidth,im.naturalHeight])));
  }

  // Delete a parent while preserving its reply.
  {
    for (const guide of [true,false]){
    const path=guide?'/guides/post/':'/post/',args=guide?'&id=localGuide':'&light=1';
    await go(path,'gm',args);
    const root='測試刪除'+Date.now(),reply='保留回覆'+Date.now();
    await L(guide?'#commentInput':'#postCommentInput').fill(root);
    await L(guide?'#commentSubmitBtn':'#postCommentSubmitBtn').click();
    const original=L('.club-comment').filter({hasText:root}).first();await original.waitFor();
    const id=await original.getAttribute('id');const c=L('#'+id);
    await c.locator('.club-reply').click();
    await L('.club-reply-form textarea').fill(reply);await L('.club-reply-form .club-send').click();
    const child=L('.club-comment').filter({hasText:reply}).first();
    await child.waitFor();
    const cid=await child.getAttribute('id');
    await c.locator(guide?'.firebase-delete-btn':'.post-comment-delete-btn').click();
    await L(guide?'#deleteCommentConfirmBtn':'#postCommentDeleteConfirmBtn').click();
    await L('#'+id+'.club-removed').waitFor();
    const check=async()=>{
    assert.equal(await c.innerText(),'該留言已被作者刪除');
    assert.equal(await c.locator('button,textarea,a').count(),0);
    assert.equal(await L('#'+cid+' .club-parent').innerText(),'↳ 原留言已刪除');
    assert.equal(await L('#'+cid+' .club-reply').count(),1);
    assert.ok(!(await L('body').innerHTML()).includes(root));
    };
    await check();await p.reload();await L('#'+id+'.club-removed').waitFor();
    await check(); const data=await p.evaluate(async id=>(await firebase.firestore().doc('comments/'+id.slice(8)).get({source:'server'})).data(),id);assert.ok(data.deletedAt&&!data.content&&!data.mentions&&!data.notifyUids);
    console.log(path,'deleted and preserved child',await c.evaluate(x=>getComputedStyle(x).color));
    }
  }

  // Submit as officer and administrator. Re-open, edit and check visibility.
  {

    await ctx.route(/\/guides\/post\/\?id=/,route=>route.continue({url:route.request().url()+'&as='+author}));

    let author='gm';
    const maybeSkip=async()=>{
     await p.waitForFunction(()=>document.documentElement.dataset.community);
     await delay(300);
     if(await p.getByText('稍後再選').isVisible())await p.getByText('稍後再選').click();
    };
    for(author of ['gm','admin']){
     await go('/guides/new/',author);
     await maybeSkip();await L('#postRulesConfirmBtn').click();
     await L('#guideCategory').selectOption({label:'活動心得'});
     await L('#guideTitle').fill('山林裡的故事 '+Date.now());
     await L('#guideGameName').fill('漫遊群山');
     await L('#guideSummary').fill('分享週末登山的桌遊體驗。');
     const paper=L('.press-edit');
     await paper.fill('你最想先收集哪些卡？');
     await paper.press('Control+a');await L('[aria-label="粗體"]').click();
     await paper.press('End');await paper.press('Enter');await p.keyboard.insertText('@蘆葦');
     const mention=L('.club-mention-options button').first();await mention.click();
     await p.keyboard.insertText(' 這裡有新路線。');
     await L('.press-sheet input[type=file]').setInputFiles('meetings/covers/bgg-174430.webp');
     await L('.press-edit img').first().waitFor();
     await L('#guidePreviewBtn').click();await L('#guidePreview img').first().waitFor();
     assert.match(await L('#guidePreviewContent').innerText(),/蘆葦/);
     assert.ok(!(await L('#guidePreviewContent').innerText()).includes('@【'));
     for (const w of [320,390,1320]){
      await p.setViewportSize({width:w,height:895});await delay(80);
      const dims=await p.evaluate(()=>[innerWidth,document.documentElement.scrollWidth]);
      assert.equal(dims[0],dims[1]);
     }
     await p.setViewportSize({width:390,height:920});
     await L('#guidePreview button').first().click();
     await L('.press-tools').scrollIntoViewIfNeeded();

     await L('#guidePublishBtn').click();await p.waitForURL('**/guides/post/?id=*',{waitUntil:'domcontentloaded'}).catch(async e=>{console.log(await L('#guideEditorMsg').textContent(),await L('.press-feedback').textContent());throw e;});
     const id=new URL(p.url()).searchParams.get('id');
     await go('/guides/post/',author,'&id='+id);await maybeSkip();
     const content=L('.guide-detail-content');await content.locator('.press-text img').first().waitFor();
     assert.equal(await content.locator('b,strong').count()>0,true);
     const data=await p.evaluate(async id=>(await firebase.firestore().collection('guides').doc(id).get()).data(),id);
     assert.equal(data.category,'活動心得');assert.equal(data.summary,'分享週末登山的桌遊體驗。');
     assert.match(data.coverImage,/^data:image\/(webp|jpeg);/);
     assert.equal(data.status,author==='gm'?'pending':'published');
     assert.equal(Object.keys(data.mentions||{}).length,1);

     await go('/guides/edit/',author,'&id='+id);await maybeSkip();await L('.press-edit img').first().waitFor();
     assert.equal(await L('#guideCategory').inputValue(),'活動心得');await paper.click();await paper.press('Control+End');
     await p.keyboard.insertText('試玩心得補充');await L('#guideSaveBtn').click();
     await p.waitForURL('**/guides/post/?id=*',{waitUntil:'domcontentloaded'});await go('/guides/post/',author,'&id='+id);await maybeSkip();
     await content.locator('img').first().waitFor();assert.match(await content.innerText(),/試玩心得補充/);
     await go('/guides/post/','me','&id='+id);await maybeSkip();
     if(author==='gm'){await delay(250);assert.equal(await content.count(),0);}else{await content.locator('img').first().waitFor();}
     console.log(author,'edit / view gate pass');
    }
    await go('/guides/edit/','gm','&id=localGuide');await L('#guideContent').waitFor();await p.waitForFunction(()=>document.getElementById('guideContent').value.length);
    assert.equal(await L('.press-edit').count(),0);console.log('PASS original Markdown retained');
  }
  assert.deepEqual(errors,[]);
}finally{await browser.close();}
