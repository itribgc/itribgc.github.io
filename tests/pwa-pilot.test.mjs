import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFile} from 'node:fs/promises';
import {eligible,PWA_PUBLIC_ENABLED} from '../pwa-test/config.js';
import policy from '../admin/member-lab/access-policy.js';

const dir = new URL('../pwa-test/', import.meta.url);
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
