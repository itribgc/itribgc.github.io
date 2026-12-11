import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import test from 'node:test';

const scope='https://itribgc.github.io/pwa-test/';
const target=scope+'official-chat/?from=notification';
const script=readFileSync(new URL('../../pwa-test/sw.js',import.meta.url),'utf8');

async function click(windows,tag='bgc-device-test') {
  const events={}, opened=[];
  const self={registration:{scope}, addEventListener:(type,fn)=>events[type]=fn,
    clients:{matchAll:async()=>windows,openWindow:async url=>opened.push(url)}};
  vm.runInNewContext(script,{self,URL,MessageChannel,setTimeout,clearTimeout});
  let result;
  events.notificationclick({notification:{tag,close(){}},waitUntil:p=>result=p});
  await result;
  return opened;
}
test('a closed app targets the installed manifest scope',async()=>{
  assert.deepEqual(await click([]),[target]);
  assert.deepEqual(await click([],'bgc-broadcast-test'),[target]);
});

test('scheduled preview requires the signed-in recipient, enabled phone and latest official message',async()=>{
  const events={},notices=[],uid='staff',device='registered',runId='a'.repeat(20);
  let allowed=true,latest=runId;
  const user={uid,getIdToken:async()=>'session'};
  const auth={currentUser:user,onAuthStateChanged(fn){queueMicrotask(()=>fn(this.currentUser));return ()=>{};}};
  const fields=s=>({stringValue:s});
  const self={registration:{scope,showNotification:(...args)=>notices.push(args)},addEventListener:(type,fn)=>events[type]=fn};
  vm.runInNewContext(script,{self,URL,firebase:{auth:()=>auth},fetch:async(url,opts)=>{
    assert.equal(opts.headers.Authorization,'Bearer session');
    return {ok:allowed,json:async()=>({fields:url.includes('Phones')?{device:fields(device)}:
      {lastId:fields(latest),lastMode:fields('official'),lastText:fields('例會提醒\n今晚七點開桌')}})};
  }});
  async function push(format){let work;events.push({data:{json:()=>({data:{uid,device,runId,format,kind:'scheduled-broadcast'}})},waitUntil:p=>work=p});await work;}
  await push();assert.equal(notices[0][1].body,'今晚七點開桌');
  await push('official-reply');assert.equal(notices[1][1].body,'例會提醒\n今晚七點開桌');
  await push('immediate-broadcast');assert.equal(notices[2][0],'例會提醒');
  latest='other';await push();latest=runId;allowed=false;await push();
  allowed=true;auth.currentUser={uid:'different'};await push();
  assert.equal(notices.length,3);
});
test('prefer a running app over a regular tab',async()=>{
  let navigated,focused=false;
  const client=standalone=>({url:scope,postMessage:(_,ports)=>ports[0].postMessage(standalone),
    navigate:async url=>{assert.ok(standalone);navigated=url;return {focus:()=>focused=true};}});
  assert.deepEqual(await click([client(false),client(true)]),[]);
  assert.equal(navigated,target);
  assert.ok(focused);
});
