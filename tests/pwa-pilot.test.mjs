import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFile} from 'node:fs/promises';
import {eligible,PWA_PUBLIC_ENABLED} from '../pwa-test/config.js';
import {installGuide,installPath} from '../pwa-test/install-guide.mjs';
import {notificationTarget,redirectForNotification} from '../pwa-test/notification-route.mjs';
import policy from '../admin/member-lab/access-policy.js';

const dir = new URL('../pwa-test/', import.meta.url);
test('iPhone, iPad and embedded browsers get usable installation directions',()=>{
  const ios='Mozilla/5.0 (iPhone; CPU iPhone OS 16_4 like Mac OS X) AppleWebKit/605.1.15 ';
  const chrome=ios+'CriOS/124.0 Mobile/15E148 Safari/604.1';
  const safari=ios+'Version/16.4 Mobile/15E148 Safari/604.1';
  const guide=installGuide({userAgent:chrome});
  assert.equal(guide.browser,'Chrome');
  assert.match(guide.steps[0],/分享/);
  assert.match(guide.steps[1],/加入主畫面/);
  assert.match(guide.tip,/Safari/);
  assert.equal(installGuide({userAgent:chrome.replace('16_4','16_3')}).kind,'legacy');
  assert.equal(installGuide({userAgent:safari}).browser,'Safari');
  assert.equal(installGuide({userAgent:safari+' Line/15.0'}).kind,'embedded');
  const mac={userAgent:'Mozilla/5.0 (Macintosh) Version/18.2 Safari/605.1.15',platform:'MacIntel'};
  assert.equal(installGuide({...mac,maxTouchPoints:5}).kind,'ios');
  assert.equal(installGuide({...mac,maxTouchPoints:0}),null);
  assert.equal(installGuide({userAgent:'Android Chrome/132'}).kind,'android');
});
test('installation returns to the correct scope after login and password change',()=>{
  const url=path=>new URL(path,'https://example.org');
  for(const path of [installPath,'/pwa-test/']){
    const login=redirectForNotification('/login/',url(path));
    const change=redirectForNotification('/change-password/',url(login));
    assert.equal(redirectForNotification('/',url(change)),path);
    assert.equal(redirectForNotification('/',url(login)),path);
  }
  assert.equal(redirectForNotification('/',url('/pwa-test/index.html?foo=1#install')),installPath);
  assert.equal(redirectForNotification('/',url('/pwa-test/?foo=1#other')),'/pwa-test/');
  for(const path of ['/pwa-test/#other','//example.net/pwa-test/#install','/pwa-test/?url=example.net#install']){
    assert.equal(notificationTarget(path),null);
    assert.equal(redirectForNotification('/',url('/login/?noticeTarget='+encodeURIComponent(path))),'/');
  }
  const alert='/pwa-test/?alerts=abc12345678912345678';
  assert.equal(redirectForNotification('/',url(alert+'&from=notification#install')),alert);
});
test('pilot requires the designated account and live project claims', () => {
  const uid = policy.ADMIN_UID;
  const user = {uid};
  const claims = {sub:uid, aud:policy.PROJECT_ID, iss:'https://securetoken.google.com/'+policy.PROJECT_ID, exp:Date.now()/1000+60, email:'itribgc@gmail.com'};
  assert.equal(PWA_PUBLIC_ENABLED,false);
  assert.ok(eligible(user,{claims},policy));
  for(const changes of [{email:'other@example.org'},{exp:1},{aud:'other'},{sub:'other'}])
    assert.equal(eligible(user,{claims:{...claims,...changes}},policy),false);
  assert.equal(eligible(null,{claims},policy),false);
  assert.equal(eligible({...user,isAnonymous:true},{claims},policy),false);
});
test('offline interception is confined to exact static URLs and clean launch navigation', async () => {
  const scope = 'https://example.org/pwa-test/';
  const handlers = {};
  const assets = [];
  const cache = {async addAll(urls){assets.push(...urls)}, async match(){return 'cached'}};
  vm.runInNewContext(await readFile(new URL('sw.js',dir),'utf8'),{URL,self:{skipWaiting:async()=>{},registration:{scope},addEventListener:(name,fn)=>handlers[name]=fn},caches:{open:async()=>cache},fetch:async()=>{throw Error('offline')}});
  let done;
  handlers.install({waitUntil:p=>done=p}); await done;
  assert.deepEqual(assets,['offline.html','icon-192.png','icon-512.png','apple-touch-icon.png'].map(p=>scope+p));
  function response(url, mode='cors', method='GET',headers={}) {
    let result;
    handlers.fetch({request:{url,mode,method,headers:new Headers(headers)},respondWith:p=>result=p});
    return result;
  }
  for(const url of ['https://firestore.googleapis.com/v1/projects/test','https://identitytoolkit.googleapis.com/v1/test',scope+'?token=x',scope+'icon-192.png?user=1','https://example.org/guides/','https://example.org/admin/'])
    assert.equal(response(url,'navigate'),undefined);
  assert.equal(response(assets[1],'cors','GET',{Authorization:'Bearer sample'}),undefined);
  assert.equal(response(assets[1],'cors','POST'),undefined);
  assert.equal(await response(scope,'navigate'),'cached');
  assert.equal(await response(assets[1]),'cached');
});
test('manifest launch scope and actual PNG dimensions match the pilot',async()=>{
  const manifest=JSON.parse(await readFile(new URL('manifest.webmanifest',dir)));
  assert.equal(manifest.start_url,manifest.scope);
  assert.equal(manifest.scope,'/pwa-test/');
  assert.equal(manifest.display,'standalone');
  for(const [file,size] of [...manifest.icons.map(i=>[i.src,parseInt(i.sizes)]),['apple-touch-icon.png',180]]){
    const png=await readFile(new URL(file,dir));
    assert.equal(png.readUInt32BE(16),size);
    assert.equal(png.readUInt32BE(20),size);
  }
});
