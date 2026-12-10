import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import test from 'node:test';

const scope='https://itribgc.github.io/pwa-test/';
const target=scope+'official-chat/?from=notification';
const script=readFileSync(new URL('../../pwa-test/sw.js',import.meta.url),'utf8');

async function click(windows) {
  const events={}, opened=[];
  const self={registration:{scope}, addEventListener:(type,fn)=>events[type]=fn,
    clients:{matchAll:async()=>windows,openWindow:async url=>opened.push(url)}};
  vm.runInNewContext(script,{self,URL,MessageChannel,setTimeout,clearTimeout});
  let result;
  events.notificationclick({notification:{tag:'bgc-device-test',close(){}},waitUntil:p=>result=p});
  await result;
  return opened;
}
test('a closed app targets the installed manifest scope',async()=>{
  assert.deepEqual(await click([]),[target]);
});
test('prefer a running app over a regular tab',async()=>{
  let navigated,focused=false;
  const client=standalone=>({url:scope,postMessage:(_,ports)=>ports[0].postMessage(standalone),
    navigate:async url=>{assert.ok(standalone);navigated=url;return {focus:()=>focused=true};}});
  assert.deepEqual(await click([client(false),client(true)]),[]);
  assert.equal(navigated,target);
  assert.ok(focused);
});
