import {test} from 'node:test';
import assert from 'node:assert/strict';
import {startRound,advance,apply,estimate,phase,boundary,offers,members,approved,maximum} from '../../admin/meeting-lab/state.mjs';
import {picker,heading,outcome} from '../../admin/meeting-lab/views.mjs';
import {prepareChanges,planRows,manualRow,totals} from '../../meetings/planning.mjs';
import {guestKey} from '../../registrations/guest.mjs';
import {seatBoard} from '../../meetings/board-view.mjs';
import {guestList} from '../../meetings/guest-seats.mjs';
import {surveyData} from '../../registrations/survey.mjs';
globalThis.document={addEventListener(){}};
const {directoryGroups}=await import('../../assets/js/club-navigation.mjs');
const now=Date.UTC(2026,11,28,12);
const sample=(example=true)=>startRound({name:'甲測試',opens:now,deadline:now+3600000,example,count:4},now);
const act=(s,type,values={},at=now)=>apply(s,{type,...values},at);
const attend=()=>surveyData(new Map([['choice','不開桌']]));
function plan(s,size=5){
 act(s,'close');
 const list=offers(s),rows=planRows(s.meeting,members(s),list);
 Object.assign(rows[0],{selected:true,capacity:String(size),order:'1'});
 act(s,'plan',{ops:prepareChanges(s.meeting,rows,list)});
}
function open(s){
 act(s,'schedule',{when:now+900000,opens:now,location:'活動室',swap:true,cancel:true});
}
test('the rehearsal link belongs only to the confirmed admin menu',()=>{
 for(const staff of [true,false])for(const admin of [true,false]){
  const nav=directoryGroups({staff,admin,tester:true,member:true,cabin:'staff'});
  assert.equal(JSON.stringify(nav['club-admin']).includes('/admin/meeting-lab/'),staff&&admin);
  assert.ok(!JSON.stringify([nav.sidebar,nav.weekly]).includes('meeting-lab'));
 }
});
test('scheduled enrollment changes at the boundary even when a tab was suspended',()=>{
 const s=startRound({name:'預約',opens:now+20,deadline:now+80,count:1},now);
 assert.equal(boundary(s,now),now+20);
 assert.throws(()=>act(s,'fill'));
 assert.equal(advance(s,now+19),false);
 assert.equal(advance(s,now+20),true);
 assert.equal(phase(s,now+20),'報名中');
 assert.equal(advance(s,now+80),true);
 assert.throws(()=>act(s,'register',{uid:s.people[0].uid,data:attend()},now+80));
 assert.equal(phase(s,now+80),'排桌中');
 act(s,'reopen',{},now+81);
 assert.equal(s.state,'open');
 act(s,'edit',{name:'<白 & 黑>',deadline:now+900000});
 assert.doesNotMatch(heading(s,'signup'),/<白/);
});
test('simulated people are local identifiers, unique, bounded and safely displayed',()=>{
 const s=sample(false);
 act(s,'add',{name:'<沙盒>',count:1});
 const uid=s.people.at(-1).uid;
 assert.match(uid,/^v-/);
 assert.ok(!picker(s,uid).includes('<沙盒>'));
 assert.throws(()=>act(s,'add',{name:'<沙盒>',count:1}));
 assert.throws(()=>act(s,'add',{count:maximum}));
 assert.throws(()=>act(s,'register',{uid:'other',data:attend()}));
 act(s,'register',{uid,data:attend()});
 assert.throws(()=>act(s,'remove',{uid}));
 act(s,'withdraw',{uid});act(s,'remove',{uid});
 assert.equal(s.people.length,4);
});
test('only approved guests need a seat, changing the name resets the decision',()=>{
 const s=sample(),uid=s.people[3].uid;
 assert.equal(members(s).length,5);
 assert.equal(approved(s),0);
 act(s,'review',{uid,approve:true});
 assert.equal(approved(s),1);
 act(s,'register',{uid,data:{...attend(),guest:true,guestName:'娜娜'}});
 assert.equal(approved(s),0);
 plan(s);
 act(s,'review',{uid,approve:true});
 assert.deepEqual(offers(s),['阿瓦隆','花磚物語']);
 assert.equal(totals(s.meeting,planRows(s.meeting,members(s),offers(s)),approved(s)).registered,6);
});
test('preview, login identity, host seats, same-seat conflict, release, cancellation and swap settings',()=>{
 const s=sample(),[absent,host,other,player]=s.people.map(p=>p.uid);
 plan(s);
 const m=s.meeting,table=m.tables[0].id,target={table,seat:'2'};
 assert.deepEqual(m.places[host],{table,seat:'1'});
 assert.throws(()=>act(s,'schedule',{when:now+75,opens:now+75,location:'A'}));
 act(s,'schedule',{when:now+100,opens:now+75,previewAt:now+50,location:'A'});
 assert.equal(phase(s,now),'等待預覽');
 assert.equal(boundary(s,now),now+50);
 assert.equal(phase(s,now+50),'桌次預覽中');
 assert.throws(()=>act(s,'seat',{uid:player,target},now+74));
 assert.throws(()=>act(s,'seat',{uid:absent,target},now+75));
 act(s,'seat',{uid:player,target},now+75);
 assert.throws(()=>act(s,'seat',{uid:other,target},now+75),/不可選/);
 assert.throws(()=>act(s,'seat',{uid:host,expected:m.places[host],target:null},now+75),/桌長席固定/);
 assert.throws(()=>act(s,'seat',{uid:player,expected:target,target:{table,seat:'3'}},now+75),/未開放換位/);
 assert.throws(()=>act(s,'seat',{uid:player,expected:target,target:null},now+75),/未開放取消/);
 open(s);
 act(s,'seat',{uid:player,expected:target,target:{table,seat:'4'}});
 assert.throws(()=>act(s,'seat',{uid:player,expected:target,target:null}),/已變更/);
 act(s,'seat',{uid:player,expected:m.places[player],target:null});
 assert.equal(m.places[player],undefined);
 act(s,'cancel');
 assert.throws(()=>act(s,'seat',{uid:player,target}));
 assert.throws(()=>act(s,'end',{host:10,attendee:1}));
 assert.match(outcome(s),/已取消/);
});
test('guest revocation releases just the friend, point simulation respects leave and never pays twice',()=>{
 const s=sample(),[notSigned,host,absent,uid]=s.people.map(p=>p.uid);
 plan(s);open(s);
 const m=s.meeting,auto=m.tables[0].id;
 act(s,'seat',{uid,auto});
 assert.throws(()=>act(s,'seat',{uid,guest:true,auto}),/攜伴/);
 act(s,'review',{uid,approve:true});
 act(s,'seat',{uid,guest:true,auto});
 assert.equal(m.places[guestKey(uid)].seat,'3');
 act(s,'review',{uid,approve:false});
 assert.equal(m.places[guestKey(uid)],undefined);
 assert.equal(m.places[uid].seat,'2');
 act(s,'review',{uid,approve:true});act(s,'seat',{uid,guest:true,auto});
 act(s,'seat',{uid:absent,auto});
 act(s,'leave',{uid:absent,on:true});act(s,'end',{host:'7',attendee:'2'});
 const pts=new Map(estimate(s).map(x=>[x.uid,x.points]));
 assert.equal(pts.get(uid),2);assert.equal(pts.get(host),7);assert.equal(pts.get(absent),0);
 assert.equal(pts.get(notSigned),undefined);assert.equal(pts.get(guestKey(uid)),undefined);
 assert.match(outcome(s),/試算/);
});
test('manual planning works even when no one volunteered and local games are not persisted to the catalogue',()=>{
 const s=sample(false);act(s,'fill');act(s,'close');
 const {meeting:m}=s,host=s.people[0].uid;
 const row={...manualRow(),host,games:['測試遊戲甲','測試遊戲乙'],capacity:'4',hours:'30~60',players:'2~5',order:'5'};
 act(s,'plan',{ops:prepareChanges(m,[row],[])});
 assert.equal(m.tables[0].games.length,2);assert.deepEqual(offers(s),[]);
 open(s);
 const view=seatBoard(m,{admin:host,actor:host,guests:guestList(),cards:[],covers:new Map(),phase:phase(s,now),effects:true});
 assert.match(view,/測試遊戲乙/);
 assert.equal((view.match(/data-seat=/g)||[]).length,4);
 assert.doesNotMatch(view,/data-release/);
});
