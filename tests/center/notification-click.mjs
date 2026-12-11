import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import test from 'node:test';

const scope='https://itribgc.github.io/pwa-test/';
const target=scope+'official-chat/?from=notification';
const script=readFileSync(new URL('../../pwa-test/sw.js',import.meta.url),'utf8');

async function click(windows,tag='bgc-device-test',data) {
  const events={}, opened=[];
  const self={registration:{scope}, addEventListener:(type,fn)=>events[type]=fn,
    clients:{matchAll:async()=>windows,openWindow:async url=>opened.push(url)}};
  vm.runInNewContext(script,{self,URL,MessageChannel,setTimeout,clearTimeout});
  let result;
  events.notificationclick({notification:{tag,data,close(){}},waitUntil:p=>result=p});
  await result;
  return opened;
}
test('a closed app targets the installed manifest scope',async()=>{
  assert.deepEqual(await click([]),[target]);
  assert.deepEqual(await click([],'bgc-broadcast-test'),[target]);
  assert.deepEqual(await click([],'bgc-inbox-test',{member:'member_A'}),[scope+'officer-center/?from=notification&member=member_A']);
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
  await push('official-reply');assert.equal(notices[1][0],'守夜人，你有一則訊息');assert.equal(notices[1][1].body,'例會提醒\n今晚七點開桌');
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
test('reopen the requested inbox thread after an officer selected a different row in the same window',async()=>{
  const url=scope+'officer-center/?from=notification&member=member_A';
  let destination;
  const client={url,postMessage:(_,ports)=>ports[0].postMessage(true),
    navigate:async path=>{destination=path;return {focus(){}};}};
  await click([client],'bgc-inbox-member_A',{member:'member_A'});
  assert.equal(destination,url);
});

test('staff preview uses sender profile, latest unread message and registered staff phone',async()=>{
  const events={},notices=[],uid='officer',member='member_A',runId='b'.repeat(20),device='phone';
  const user={uid,getIdToken:async()=>'signed-in'};
  const auth={currentUser:user,onAuthStateChanged(fn){queueMicrotask(()=>fn(this.currentUser));return ()=>{};}};
  const str=stringValue=>({stringValue});
  const docs={
    ['pilotBroadcastPhones/'+uid]:{device:str(device)},
    ['pilotOfficialChats/'+member]:{lastId:str(runId),lastMode:str('member')},
    ['users/'+member]:{displayName:str('社員甲')},
    ['pilotOfficialChats/'+member+'/messages/'+runId]:{read:{booleanValue:false},senderUid:str(member),text:str('請問幾點集合？')}
  };
  const self={registration:{scope,showNotification:(...args)=>notices.push(args)},addEventListener:(type,fn)=>events[type]=fn};
  vm.runInNewContext(script,{self,URL,firebase:{auth:()=>auth},fetch:async url=>{
    const fields=docs[url.split('/documents/')[1]];return {ok:!!fields,json:async()=>({fields})};
  }});
  async function push(){let work;events.push({data:{json:()=>({data:{kind:'staff-inbox',uid,member,runId,device}})},waitUntil:p=>work=p});await work;}
  await push();assert.equal(notices[0][0],'社員甲 傳來訊息');assert.equal(notices[0][1].body,'請問幾點集合？');
  assert.equal(notices[0][1].data.member,member);
  docs['pilotOfficialChats/'+member+'/messages/'+runId].read.booleanValue=true;await push();
  delete docs['pilotBroadcastPhones/'+uid];await push();assert.equal(notices.length,1);
});
