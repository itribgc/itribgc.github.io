import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {pagesFor,turnTo,fitPage,pinchAt} from '../../assets/js/newsletter-reader.mjs';
import {toNotice,addSeen,newest,threadLink,newer} from '../../site-notices/bell.mjs';
import {publicId} from '../../site-notices/ids.mjs';
import {guideMeta,safeCover,newsMeta} from '../../site-notices/articles.mjs';
import {currentBoard} from '../../meetings/store.mjs';
import {openRegistration} from '../../registrations/current.mjs';
import {starters,colors,titles,gift} from '../../cabin/starters.mjs';

test('new notifications relight the bell even within the same second',()=>{
  const opened={seconds:20,nanoseconds:100};
  assert.equal(newer(null,opened),false);
  assert.equal(newer(opened,null),true);
  assert.equal(newer({...opened},opened),false);
  assert.equal(newer({seconds:19,nanoseconds:999},opened),false);
  assert.equal(newer({seconds:20,nanoseconds:101},opened),true);
  assert.equal(newer({seconds:21,nanoseconds:0},opened),true);
});

test('public bylines do not fall back to real names, email, raw keys or unconfirmed names',()=>{
  const profile={realName:'私有姓名',email:'demo@example.invalid'};
  assert.equal(publicId('actor',profile),'');
  for(const displayName of ['actor',profile.email,'<b>',' @名字 ',null]){
    assert.equal(publicId('actor',{...profile,displayName}),'');
  }
  assert.equal(publicId('actor',{...profile,displayName:'尚未確認',displayNameConfirmed:false}),'');
  assert.equal(publicId('actor',{...profile,displayName:' 小骰子 ',displayNameConfirmed:true}),'小骰子');
});

test('latest registration uses its publication window, even over a weekend',()=>{
  const r={state:'open',opens:{toMillis:()=>11},deadline:{toMillis:()=>21}};
  assert.equal(openRegistration(r,10),false);
  assert.equal(openRegistration(r,11),true);
  assert.equal(openRegistration(r,20),true);
  assert.equal(openRegistration(r,21),false);
  for(const state of ['scheduled','closed','archived'])assert.equal(openRegistration({...r,state},13),false);
  const m={status:'開放選位',pilotSeats:true,tables:[{}],registrationId:'b',closes:45};
  assert.ok(currentBoard(m,'b',44));assert.ok(!currentBoard(m,'c',44));
  assert.ok(!currentBoard(m,'b',45));assert.ok(!currentBoard({...m,status:'草稿'},'b',25));
  assert.ok(!currentBoard({...m,tables:[]},'b',25));assert.ok(!currentBoard({...m,pilotSeats:false},'b',25));
  assert.ok(currentBoard({...m,registrationId:undefined},null,44));
});
test('starter profiles include free decor, separate from paid goods',()=>{
  assert.equal(starters.length,10);
  assert.equal(new Set(colors.map(c=>c.color)).size,8);
  assert.deepEqual(titles.map(t=>t.name),['初心守夜人','首次守夜']);
  for(const item of [...colors,...titles]){assert.equal(gift(item.id).price,0);assert.equal(item.active,false);}
});
test('published news and meeting notifications point only to their respective pages',()=>{
  const id='r'.repeat(20);
  assert.equal(newsMeta(id,{status:'draft'}),null);
  assert.equal(newsMeta('../admin',{status:'published'}),null);
  assert.equal(newsMeta(id,{status:'published'}).href,'/news/?id='+id);
  const target='news:'+id;
  assert.equal(toNotice('b',id,{target},'reader').postPath,target);
  assert.equal(toNotice('b',id,{kind:'meeting-checkin',sid:id},'reader'),null);
  for(const [kind,path] of [['meeting-seat','/meetings/?id='+id],['meeting-registration','/registrations/?id='+id]]){
    assert.equal(toNotice('b',id,{kind,sid:id},'reader').href,path);
    assert.equal(toNotice('b',id,{kind,sid:'../other'},'reader'),null);
  }
  assert.equal(toNotice('c',id,{deletedAt:1,notifyUids:['a'],postPath:'guide:x'},'a'),null);
});

const window={};
runInNewContext(readFileSync(new URL('../../site-notices/discussion.js',import.meta.url),'utf8'),{window});
const {arrange,enabled}=window.BGCDiscussion;
const comment=(id,time,replyTo,threadId)=>({id,data:{replyTo,threadId,createdAt:{toMillis:()=>time}}});
test('two levels only, retaining both conversation and direct addressee',()=>{
  const a=comment('A',1),b=comment('B',2,'A','A'),c=comment('C',3,'B','A');
  const d=comment('D',4),e=comment('E',5,'D','D');
  const list=arrange([c,a,d,e,b]);
  const shape=rows=>Array.from(rows,x=>[x.id,x.depth,x.parent?.id]);
  assert.deepEqual(shape(list),[['A',0,undefined],['B',1,'A'],['C',1,'B'],['D',0,undefined],['E',1,'D']]);
  assert.deepEqual(shape(arrange([c,b])),[['B',1,undefined],['C',1,'B']]);
  assert.deepEqual(shape(arrange([c,a])),[['A',0,undefined],['C',1,undefined]]);
  assert.deepEqual(shape(arrange([comment('C',3,'B'),comment('B',2,'A'),a])),shape(list.slice(0,3)));
});
test('deep historical chains do not recurse or narrow a comment',()=>{
  const chain=Array.from({length:3000},(_,i)=>comment(String(i),i,i?String(i-1):null));
  const rows=arrange(chain.reverse());
  assert.equal(rows.length,chain.length);
  assert.ok(rows.slice(1).every(row=>row.depth===1));
  assert.equal(rows.at(-1).parent.id,'2998');
  assert.equal(enabled(),false);
  window.BGCEnrollment={staff:uid=>uid==='officer'};
  assert.equal(enabled('member'),false);
  assert.equal(enabled('officer'),true);
});

test('spreads show every page in both directions, including the back cover',()=>{
  for(const pages of [1,2,3,8,9,12])for(const mobile of [true,false]){
    let n=1;
    const list=[];
    while(n!==null){
      list.push(...pagesFor(n,pages,mobile).filter(Boolean));
      assert.ok(list.length<=pages);
      n=turnTo(n,pages,mobile,1);
    }
    assert.deepEqual(list,Array.from({length:pages},(_,i)=>i+1));
    const reverse=[];
    for(n=pages;n!==null;n=turnTo(n,pages,mobile,-1)){
      reverse.unshift(...pagesFor(n,pages,mobile).filter(Boolean));
      assert.ok(reverse.length<=pages);
    }
    assert.deepEqual(reverse,list);
  }
});
test('fit both axes, zoom at a point and clamp panning',()=>{
  for(const [w,h,s] of [[340,655,true],[960,700,false],[960,480,false],[730,399,true]]){
    const view=fitPage(w,h,.7,s);
    assert.ok(view.width<=w&&view.height<=h);
    assert.ok(Math.abs(view.width/view.height/(s?1:2)-.7)<.01);
  }
  const from={x:120,y:175},to={x:130,y:181};
  const next=pinchAt({x:0,y:0,z:1},from,to,2,350,490);
  assert.deepEqual(next,{x:-110,y:-169,z:2});
  assert.deepEqual(pinchAt(next,to,from,.8,350,490),{x:0,y:0,z:1});
  assert.deepEqual(pinchAt(next,to,{x:999,y:-9999},10,350,490),{x:0,y:-1470,z:4});
});
test('same thread and mentions appear once with most specific reason and a safe link',()=>{
  const c={notifyUids:['a','b','c'],uid:'author',displayName:'鴞',content:'@【林地】 新回合',postPath:'guide:xy',mentions:{a:'林地'},replyToUid:'b'};
  const one=u=>toNotice('c','test',c,u);
  assert.equal(one('a').title,'林地 新回合');
  assert.equal(one('a').href,'/guides/post/?id=xy#comment-test');
  assert.match(one('a').kind,/標記/);
  assert.match(one('b').kind,/你的留言/);
  assert.match(one('c').kind,/參與/);
  assert.equal(one('d'),null);
  assert.equal(toNotice('c','test',{...c,uid:'b'},'b'),null);
  assert.equal(toNotice('g','test',{...c,status:'pending'},'a'),null);
  assert.equal(toNotice('g','test',{...c,status:'published',authorUid:'a'},'a'),null);
  assert.equal(toNotice('g','test',{...c,status:'published',authorUid:'k'},'a').href,'/guides/post/?id=test');
  assert.equal(guideMeta('id',{status:'rejected'}),null);
});
test('do not follow script, external links or private routes from a comment',()=>{
  for(const path of ['javascript:x','https://a','//a','/a/..//a','/a/../admin/','/%2fb','/a\\b','/login/','/pwa-test/','/a#b','guide:../b','guide:'])assert.equal(threadLink(path,'x'),null,path);
  assert.equal(threadLink('/a','x?'),null);
  assert.equal(threadLink('/a/','x'),'/a/#comment-x');
  assert.equal(safeCover('data:text/html,abc'),'');
  assert.equal(safeCover('data:image/webp;base64,YWI='),'data:image/webp;base64,YWI=');
});
test('latest five across feeds, deterministic order and per-notice read state',()=>{
  const item=n=>toNotice('b',String(n),{at:{seconds:n,nanoseconds:1,toDate:()=>new Date()},title:'公告'+n},'a');
  const rows=newest(new Map([['g',[1,7,2].map(item)],['b',[3,4,6,5].map(item)],['c',[null,{}]]]));
  assert.deepEqual(rows.map(x=>x.title),[7,6,5,4,3].map(n=>'公告'+n));
  let seen=addSeen([],rows[1].key);
  assert.deepEqual(addSeen(seen,rows[1].key),seen);
  assert.equal(rows.filter(x=>!seen.includes(x.key)).length,4);
  for(let i=0;i<110;i++)seen=addSeen(seen,'g:'+i);
  assert.equal(seen.length,100);assert.equal(seen[0],'g:109');
});
