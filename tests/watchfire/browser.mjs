// Browser-level coverage without real accounts, external requests or email.
import {createRequire} from 'node:module';
import {readFile, mkdir} from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
const {chromium, webkit} = createRequire(import.meta.url)('playwright');
const web = process.env.FIRE_ENGINE === 'webkit';
const browser = await (web ? webkit : chromium).launch(web ? {} : {channel:'chrome'});
const root = 'https://login-test.invalid';
const shots = process.env.FIRE_SHOTS;
if (shots) await mkdir(shots,{recursive:true});
const testing = process.argv.includes('--preview');
const assets = new Map();
const fixture = '<!doctype html><html lang="zh-Hant"><head><meta name="viewport" content="width=device-width,initial-scale=1">' +
  '<script src="/assets/js/watchfire.js"></script><script src="/assets/js/auth-guard.js"></script>' +
  '<script src="/assets/js/membership-guard.js"></script><script src="/assets/js/first-login-id.js"></script>' +
  '</head><body><a id="next" href="/second/">站內換頁</a><p id="private">社員頁</p></body></html>';
const errors=[];
async function pageFor(mode, width=390,height=844,motion='no-preference') {
  const page=await browser.newPage({viewport:{width,height},reducedMotion:motion});
  page.setDefaultTimeout(6500);
  page.on('pageerror',error => errors.push(error.message));
  page.on('console',m=>{if(m.type()==='error'&&!m.text().includes('404'))console.log('Browser',m.text().slice(0,135));});
  await page.addInitScript(({mode})=>{
    const wait=ms=>new Promise(r=>setTimeout(r,ms));
    const account={uid:'synthetic-test-user',email:'member@example.invalid'};
    const isLogin=location.pathname==='/login/';
    const initial=(mode.startsWith('restore')||(!isLogin&&mode!=='visitor')||sessionStorage.testUser)?account:null;
    const listeners=new Set();
    const auth={currentUser:initial,
      onAuthStateChanged(fn){
        listeners.add(fn);
        setTimeout(()=>{if(listeners.has(fn))fn(auth.currentUser);},24);
        return ()=>listeners.delete(fn);
      },
      async signOut(){
        auth.currentUser=null;
        delete sessionStorage.testUser;
        for(const fn of listeners) fn(null);
      },
      async signInWithEmailAndPassword(_,v) {
        window.calls++;
        await wait(100);
        if(v==='wrong')throw {code:'auth/invalid-credential'};
        auth.currentUser=account;sessionStorage.testUser='1';return {user:account};
      },
      async sendPasswordResetEmail(){ window.sent=true; }
    };
    const profile={displayName:'星光',displayNameConfirmed:true,mustChangePassword:mode==='must'};
    const db={collection(name){
      const metadata = (fromCache=false)=>({fromCache,hasPendingWrites:false});
      const snap = (cache=false)=>({exists:true,metadata:metadata(cache),data:()=>
        name==='clubAccess'?{enabled:mode!=='disabled'}:name==='clubRoles'?{active:mode==='setup'}:
        name==='memberNames'?{}:profile});
      return {doc(){return {
        async get(options){
          if(options?.source!=='server')throw Error('expected live reads');
          if(mode==='network'&&name==='users')throw Error('offline');
          await wait(mode==='preview'?950:64);
          return snap();
        },
        async set(){window.writes++;},
        async update(){window.writes++;},
        onSnapshot(_,show,fail){
          const id=setTimeout(()=>{
            if(mode==='denied'&&name==='clubAccess')return fail(Error('denied'));
            show(snap(true));
            if(mode==='hold'&&name==='clubAccess')window.release=()=>show(snap());
            else show(snap());
          },mode==='preview'?1300:76);
          return ()=>clearTimeout(id);
        }
      };}};
    }};
    window.calls=window.writes=0;
    window.BGCMemberLabPolicy={ADMIN_UID:'demo-admin'};
    window.firebase={apps:[{}],auth:()=>auth,firestore:Object.assign(()=>db,{FieldValue:{serverTimestamp:()=>0}})};
  },{mode});
  await page.route('**/*',async route=>{
    const url=new URL(route.request().url());
    if(url.origin!==root)return route.fulfill({contentType:'application/javascript',body:''});
    const file=url.pathname;
    if(file==='/login/')return route.fulfill({path:'login/index.html',contentType:'text/html; charset=utf-8'});
    if(file==='/change-password/')return route.fulfill({body:'change',contentType:'text/html'});
    if(file.endsWith('/'))return route.fulfill({body:fixture,contentType:'text/html; charset=utf-8'});
    if(!/^\/(?:assets|pwa-test|login)\//.test(file))return route.fulfill({status:404});
    if(!assets.has(file))assets.set(file,await readFile('.'+file));
    const type=file.endsWith('webp')?'image/webp':file.endsWith('css')?'text/css':'text/javascript';
    return route.fulfill({contentType:type,body:assets.get(file)});
  });
  return page;
}
async function snap(p,name) {
  if(shots)await p.screenshot({path:path.join(shots,name+'.png'),fullPage:true});
}
async function enter(p,v='demo') {
  await p.locator('#email').fill('member@example.invalid');
  await p.locator('#password').fill(v);
  await p.locator('#loginBtn').click();
}
try{
 if(testing){
  for(const [w,h] of [[1440,900],[390,844],[360,640],[844,390],[1024,768],[768,1024],[1920,1080],[320,568],[568,320]]){
    const p=await pageFor('preview',w,h);
    await p.goto(root+'/login/');
    await p.waitForTimeout(280);
    await snap(p,'idle-'+w);
    console.log(w,h,await p.evaluate(()=>[document.body.scrollWidth,document.body.scrollHeight,Math.round(document.querySelector('#loginBtn').getBoundingClientRect().bottom)]));
    if(w===1440||w===390){
      await p.fill('#email','member@example.invalid');
      await p.waitForTimeout(215);
      await snap(p,'hit-'+w);
      await p.fill('#password','wrong');
      await p.locator('#loginBtn').click();
      await p.waitForSelector('[data-state="error"]');
      await snap(p,'wrong-'+w);
    }
    await enter(p);
    await p.waitForSelector('[data-state="checking"]');
    await p.waitForTimeout(980);
    await snap(p,'check-'+w);
    if(w===390) {await p.waitForSelector('[data-state="ready"]');await snap(p,'ready-'+w);}
    await p.close();
  }
 }else{
  const match=(p,state)=>p.locator('#bgc-watchfire[data-state="'+state+'"]').waitFor();
  const dest=(p,path)=>p.waitForURL(u=>u.pathname===path);
  const caption=async(p,text)=>assert.equal(await p.locator('.wf-call').textContent(),text);
  const check=async(p,text)=>assert.equal(await p.locator('.wf-check').textContent(),text);
  {
    const p=await pageFor('manual');
    await p.goto(root+'/login/');
    await caption(p,'請點燃螢火，守夜人');
    await p.waitForSelector('.wf-scene.wf-drawn > canvas');
    assert.equal(await p.locator('.wf-brand svg').count(),0);
    assert.equal(await p.locator('.wf-brand').textContent(),'守夜人桌遊社');
    const art=()=>p.evaluate(()=>document.querySelector('.wf-scene > canvas').toDataURL());
    const idle=await art();
    await p.fill('#email','m');
    await p.waitForFunction(()=>Number(document.querySelector('.wf-scene').style.getPropertyValue('--light'))>0);
    assert.notEqual(await art(),idle);
    await p.waitForFunction(()=>document.querySelector('.wf-scene').style.getPropertyValue('--light')==='0.000');
    assert.equal((await art())===idle,true,'a typing spark should fade away');
    await p.fill('#email','');
    await p.locator('#loginBtn').click();
    await caption(p,'點火失敗了守夜人..再試一次吧！');
    assert.equal(await p.evaluate(()=>window.calls),0);
    await p.fill('#email','member@example.invalid');
    await p.locator('#email').press('Enter');
    assert.equal(await p.evaluate(()=>document.activeElement.id),'password');
    await p.locator('#showPassword').click();
    assert.equal(await p.locator('#password').getAttribute('type'),'text');
    await p.locator('#showPassword').click();
    await p.locator('#forgotBtn').click();
    assert.ok(await p.evaluate(()=>window.sent));
    await enter(p,'wrong');
    await match(p,'error');
    await caption(p,'點火失敗了守夜人..再試一次吧！');
    await p.fill('#password','again');
    await p.locator('#password').press('Enter');
    await p.evaluate(()=>document.getElementById('loginForm').requestSubmit());
    await match(p,'checking');
    await caption(p,'營火點燃成功了！歡迎，守夜人');
    await check(p,'正在確認守夜人身份');
    assert.equal(await p.evaluate(()=>window.calls),2);
    await match(p,'ready');
    await check(p,'拿好你的骰子與卡牌，一起守夜吧！');
    await dest(p,'/');
    assert.equal(await p.locator('#watchfire-shell').count(),0);
    await p.close();
    console.log('OK login, error, retry, reset, password visibility, keyboard, single submit, handoff');
  }
  {
    // No flame or sparks here. Check the actual artwork moves and that
    // the rim leaves the lap, reaches the hood, and settles back down.
    for(const [width,height] of [[1440,900],[390,844]]){
      const p=await pageFor('manual',width,height);
      await p.clock.install({time:new Date('2026-01-20T08:00:00Z')});
      await p.clock.pauseAt(new Date('2026-01-20T08:00:03Z'));
      await p.goto(root+'/login/');
      await p.waitForSelector('.wf-keepers canvas',{state:'attached'});
      const pose=()=>p.evaluate(()=>{
        const people=[...document.querySelectorAll('.wf-keepers canvas')];
        const cup=people[1], c=cup.getContext('2d');
        const bright=(x,y,w,h)=>{
          const px=c.getImageData(x*cup.width,y*cup.height,w*cup.width,h*cup.height).data;
          let n=0;
          for(let i=0;i<px.length;i+=4)if(px[i+1]>140)n++;
          return n;
        };
        const actors=people.map(el=>el.toDataURL());
        return {actors,low:bright(.52,.66,.18,.09),high:bright(.52,.37,.18,.13)};
      });
      await p.clock.runFor(120);
      const resting=await pose();
      await p.clock.runFor(1390);
      const lifted=await pose();
      await p.clock.runFor(1310);
      const returned=await pose();
      assert.equal(resting.actors.length,3);
      assert.ok(resting.actors.every((src,i)=>src!==lifted.actors[i]),'every traveller moves');
      assert.ok(resting.low>lifted.low && returned.low>lifted.low,'the bowl returns to the lap');
      assert.ok(lifted.high>resting.high && lifted.high>returned.high,'the traveller takes a sip');
      assert.equal(await p.evaluate(()=>window.calls),0);
      await p.close();
    }
    console.log('OK three independent idle poses and full sip on both illustrations');
  }
  {
    const p=await pageFor('manual',390,844);
    await p.goto(root+'/login/');
    await p.waitForSelector('.wf-scene.wf-drawn .wf-light canvas');
    const strength=()=>p.locator('.wf-scene').evaluate(el=>Number(el.style.getPropertyValue('--light')));
    await p.evaluate(()=>window.BGCWatchfire.light(true));
    await p.waitForFunction(()=>Number(document.querySelector('.wf-scene').style.getPropertyValue('--light'))>.55);
    await p.waitForFunction(previous=>Number(document.querySelector('.wf-scene').style.getPropertyValue('--light'))!==previous,await strength());
    assert.equal(await p.evaluate(()=>window.calls),0);
    for(const [width,height,artWidth,bed] of [[390,844,1024,1048],[844,390,1536,708],[390,844,1024,1048]]){
      await p.setViewportSize({width,height});
      await p.waitForFunction(expected=>document.querySelector('.wf-scene img').naturalWidth===expected &&
        !!document.querySelector('.wf-light canvas'),artWidth);
      const aligned=await p.evaluate(bed=>{
        const img=document.querySelector('.wf-scene img');
        const rect=img.getBoundingClientRect();
        const y=rect.top+rect.height*bed/img.naturalHeight;
        const ok=(selector,anchor)=>{
          const canvas=document.querySelector(selector);
          const r=canvas.getBoundingClientRect();
          return Math.abs(r.left+r.width/2-innerWidth/2)<1 && Math.abs(r.top+r.height*anchor/canvas.height-y)<1;
        };
        // The portrait artwork uses a smaller sword. Its spark ceiling must
        // fall just below the guard in the illustration after each rotation.
        const ink=document.querySelector('.wf-scene > canvas').getBoundingClientRect();
        const guard=img.naturalWidth===1024 ? 869 : 508;
        const highest=(ink.top+ink.height*(654-192)/760-rect.top)*img.naturalHeight/rect.height;
        const figures=[...document.querySelectorAll('.wf-keepers canvas')];
        return figures.length===3 && figures.every(actor=>{
          const r=actor.getBoundingClientRect();
          return Math.abs(r.width/rect.width*img.naturalWidth-actor.width)<1 &&
            Math.abs(r.height/rect.height*img.naturalHeight-actor.height)<1;
        }) && highest>guard && highest<guard+22 &&
          ok('.wf-scene > canvas',654) && ok('.wf-light canvas',450) &&
          y<document.querySelector('.wf-caption').getBoundingClientRect().top;
      },bed);
      assert.ok(aligned,'campfire must track the illustration on rotation');
    }
    await p.emulateMedia({reducedMotion:'reduce'});
    await p.waitForSelector('.wf-keepers',{state:'detached'});
    await p.waitForFunction(()=>document.querySelector('.wf-scene').style.getPropertyValue('--light')==='0.850');
    assert.equal(await p.locator('.wf-keepers').count(),0,'reduced motion uses the original still poses');
    const still=()=>p.locator('.wf-scene > canvas').evaluate(c=>c.toDataURL());
    const before=await still();
    await p.waitForTimeout(180);
    assert.equal((await still())===before,true,'reduced motion must stop the flicker');
    await p.evaluate(()=>window.BGCWatchfire.reset(true));
    await p.waitForFunction(()=>Number(document.querySelector('.wf-scene').style.getPropertyValue('--light'))===0);
    await p.emulateMedia({reducedMotion:'no-preference'});
    await p.waitForSelector('.wf-keepers canvas',{state:'attached'});
    assert.equal(await p.locator('.wf-keepers canvas').count(),3);
    await p.close();
    console.log('OK illustrated scene, flicker, orientation changes, reduced motion and extinguish');
  }
  {
    // The two plates share the same local sword coordinates. Exercise the
    // high and low extremes of the particle fan as well as random strikes.
    const p=await pageFor('manual');
    await p.goto(root+'/login/');
    await p.waitForSelector('.wf-scene.wf-drawn');
    const result=await p.evaluate(async()=>{
      const {bladeSpark,paintBladeSpark,steelTop}=await import('/assets/js/watchfire-sprites.mjs');
      const canvas=document.createElement('canvas');
      canvas.width=400;
      canvas.height=600;
      const ctx=canvas.getContext('2d',{willReadFrequently:true});
      ctx.translate(200,600);
      let previous;
      for(let i=0;i<512;i++){
        const point=bladeSpark(previous);
        if(Math.abs(point.x)>4||point.y< -168||point.y> -32)return 'outside the steel';
        if(previous!=null&&Math.abs(point.y-previous)<45.99)return 'overlapping strikes';
        previous=point.y;
        if(i>=16)continue;
        for(const y of [-168,-32,point.y]){
          for(const t of [.07,.18,.32,.49])paintBladeSpark(ctx,{...point,y},t,1);
        }
      }
      const ink=(y,h)=>ctx.getImageData(0,y,400,h).data.some(v=>v!==0);
      if(steelTop!==-192||ink(0,600+steelTop))return 'particles above the blade';
      return ink(600+steelTop,-steelTop)?'ok':'no spark drawn';
    });
    assert.equal(result,'ok');
    await p.close();
    console.log('OK random strikes and spark trails stay below the guard');
  }
  // A missing WebP or an unavailable Canvas must never block authentication.
  for(const missing of ['painting','canvas']){
    const p=await pageFor('manual',390,844,'reduce');
    if(missing==='painting'){
      await p.route('**/assets/img/watchfire/**',r=>r.fulfill({contentType:'image/webp',body:'invalid'}));
    }else{
      await p.addInitScript(()=>{HTMLCanvasElement.prototype.getContext=()=>null;});
    }
    await p.goto(root+'/login/');
    if(missing==='painting')await p.waitForSelector('.wf-scene.wf-no-art');
    assert.ok(await p.locator('#loginBtn').isEnabled());
    await enter(p);
    await match(p,'checking');
    if(missing==='canvas'){
      assert.equal(await p.locator('.wf-drawn').count(),0);
      assert.equal(await p.locator('.wf-light').evaluate(el=>getComputedStyle(el).opacity),'1');
    }
    await dest(p,'/');
    assert.equal(await p.locator('#watchfire-shell').count(),0);
    await p.close();
    console.log('OK login without',missing);
  }
  for(const mode of ['disabled','network','must','restore','notification']){
    const p=await pageFor(mode,1280,720,'reduce');
    await p.goto(root+'/login/'+(mode==='notification'?'?noticeTarget=%2Fpwa-test%2Fofficial-chat%2F':''));
    if(mode!=='restore')await enter(p);
    if(mode==='network'||mode==='disabled'){
      await match(p,'error');
      assert.equal(await p.evaluate(()=>firebase.auth().currentUser),null);
      assert.equal(await p.evaluate(()=>window.writes),0);
    }else{
      await match(p,'ready');
      assert.equal(await p.evaluate(()=>window.writes),mode==='restore'?0:1);
      await dest(p,mode==='must'?'/change-password/':mode==='notification'?'/pwa-test/official-chat/':'/');
    }
    console.log('OK form',mode);
    await p.close();
  }
  for(const mode of ['hold','active','disabled','denied','network','visitor','setup','must']){
    const p=await pageFor(mode,390,844,mode==='active'?'reduce':'no-preference');
    await p.addInitScript(()=>{
      const observer=new MutationObserver(()=>{
        const el=document.getElementById('watchfire-shell')?.shadowRoot?.getElementById('bgc-watchfire');
        if(el?.dataset.state==='checking') window.shownAt??=performance.now();
        if(!el&&window.shownAt){window.shownFor=performance.now()-window.shownAt;observer.disconnect();}
      });
      observer.observe(document,{subtree:true,childList:true});
      const track=()=>{
        const root=document.getElementById('watchfire-shell')?.shadowRoot;
        if(root)observer.observe(root,{subtree:true,attributes:true,childList:true});
        else if(!window.shownAt)requestAnimationFrame(track);
        if(root?.getElementById('bgc-watchfire')?.dataset.state==='checking')window.shownAt??=performance.now();
      };
      requestAnimationFrame(track);
    });
    await p.goto(root+(mode==='active'?'/':'/pwa-test/'));
    if(mode==='hold'||mode==='active'){
      await match(p,'checking');
      if(mode==='hold'){
        await p.waitForTimeout(1330);
        await match(p,'checking');
        assert.equal(await p.locator('#private').isVisible(),false);
        await p.evaluate(()=>release());
      }
      await match(p,'ready');
      await p.waitForSelector('#private');
      const duration=await p.evaluate(()=>window.shownFor);
      assert.ok(duration>=3000,'returning session shown for '+duration+' ms');
      console.log('Welcome time (ms)',duration);
      await p.locator('#next').click();
      await dest(p,'/second/');
      assert.equal(await p.locator('#watchfire-shell').count(),0);
    }else if(mode==='setup'){
      await p.waitForSelector('.club-enroll[open]');
      assert.ok(await p.evaluate(()=>window.shownFor>=3000));
      assert.equal(await p.locator('#watchfire-shell').count(),0);
    }else{
      await dest(p,mode==='must'?'/change-password/':'/login/');
      if(mode==='disabled'||mode==='denied'||mode==='network')
        assert.equal(new URL(p.url()).searchParams.get('access'),mode==='disabled'?'disabled':'unavailable');
    }
    await p.close();
    console.log('OK opening',mode);
  }
 }
 assert.deepEqual(errors,[]);
}finally{await browser.close();}
