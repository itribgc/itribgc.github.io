import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import test from 'node:test';

import {redirectForNotification,notificationTarget} from '../../pwa-test/notification-route.mjs';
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

test('PWA opens the bell, active registration or seating and preserves the target across login',async()=>{
  const sid='A1'.repeat(10),seat='round-'+sid;
  for(const [tag,data,expected] of [
    ['bgc-announcement-'+sid,{runId:sid},'?from=notification&alerts='+sid],
    ['bgc-meeting-'+sid,{sid},'registrations/?from=notification&id='+sid],
    ['bgc-seat-'+seat,{sid:seat},'meetings/?from=notification&id='+seat],
  ]){
    assert.deepEqual(await click([],tag,data),[scope+expected]);
    const location=new URL(scope+expected),original=location.pathname+location.search;
    const login=redirectForNotification('/login/',location);
    const dest=redirectForNotification('/',new URL(login,scope));
    assert.equal(dest,original.replace('from=notification&','').replace('?from=notification',''));
    assert.equal(notificationTarget(dest+'#//outside.invalid'),null);
  }
  assert.deepEqual(await click([],'bgc-checkin-'+sid,{sid}),[]);
  assert.equal(notificationTarget('/pwa-test/attendance/check-in/'),null);
  assert.deepEqual(await click([],'bgc-seat-1',{sid:'../admin'}),[]);
  assert.deepEqual(await click([],'bgc-announcement-1',{runId:'http://example.invalid'}),[]);
});
test('announcement reads only the signed-in notice, meetings recheck eligibility and deadlines',async()=>{
  const events={},notices=[],uid='officer',device='registered',runId='b'.repeat(20),sid='a'.repeat(20);
  const user={uid,getIdToken:async()=>'session'};
  const auth={currentUser:user,onAuthStateChanged(fn){queueMicrotask(()=>fn(this.currentUser));return ()=>{};}};
  const self={registration:{scope,showNotification:(...args)=>notices.push(args)},addEventListener:(type,fn)=>events[type]=fn};
  const str=stringValue=>({stringValue}),ts=offset=>({timestampValue:new Date(Date.now()+offset).toISOString()});
  const docs={
    ['pilotBroadcastPhones/'+uid]:{device:str(device)},
    ['pilotOfficialChats/'+uid+'/notices/'+runId]:{title:str('週會提醒'),body:str('本週換場地')},
    ['clubMeetingRounds/'+sid]:{state:str('open'),title:str('週三例會'),opens:ts(-60000),deadline:ts(50000),starts:ts(-50000)},
    ['clubMeetingRounds/'+sid+'/participants/'+uid]:{choice:str('不開桌')},
    'clubMeetingState/current':{sid:str(sid)},
    'clubMeetingState/seating':{sid:str('round-'+sid),registrationId:str(sid)},
    ['meetingAdminPilot/round-'+sid]:{status:str('開放選位'),pilotSeats:{booleanValue:true},roster:{mapValue:{fields:{[uid]:str('社員')}}},
      name:str('週三例會'),opens:{integerValue:String(Date.now()-50000)},closes:{integerValue:String(Date.now()+50000)}}
  };
  vm.runInNewContext(script,{self,URL,firebase:{auth:()=>auth},fetch:async(url,opts)=>{
    assert.equal(opts.headers.Authorization,'Bearer session');
    const fields=docs[url.split('/documents/')[1]];return {ok:!!fields,json:async()=>({fields})};
  }});
  async function push(kind,data={}){
    let work;events.push({data:{json:()=>({data:{uid,device,kind,runId,sid,...data}})},waitUntil:p=>work=p});await work;
  }
  await push('site-announcement');assert.equal(notices[0][1].body,'本週換場地');
  await push('meeting-registration');assert.equal(notices[1][0],'例會開放報名');
  await push('meeting-seat',{sid:'round-'+sid});assert.equal(notices[2][0],'例會開放選位');
  await push('meeting-checkin');assert.equal(notices.length,3);
  docs['clubMeetingState/current'].sid=str(runId);
  await push('meeting-registration');await push('meeting-seat',{sid:'round-'+sid});await push('meeting-checkin');
  docs['clubMeetingState/current'].sid=str(sid);
  docs['clubMeetingState/seating'].sid=str('round-'+runId);
  await push('meeting-seat',{sid:'round-'+sid});
  docs['clubMeetingState/seating'].sid=str('round-'+sid);
  docs['clubMeetingRounds/'+sid].state=str('closed');
  docs['meetingAdminPilot/round-'+sid].closes={integerValue:'1000'};
  docs['clubMeetingRounds/'+sid+'/arrivals/'+uid]={at:ts(-5)};
  await push('meeting-registration');await push('meeting-seat',{sid:'round-'+sid});await push('meeting-checkin');
  await push('site-announcement',{device:'old'});await push('site-announcement',{runId:sid});
  auth.currentUser={uid:'different'};await push('site-announcement');
  assert.equal(notices.length,3);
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
