import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {latestIssue,homeReader,topThree} from '../../news/home-data.mjs';
import {tableGames,recommendation} from '../../news/home-game.mjs';
import {coverId} from '../../meetings/cover-store.mjs?v=ops1';

const active=()=>true;
const user={uid:'fixture',getIdToken:async()=>'fixture'};
const snapshot=(id,data)=>({id,data:()=>data,exists:!!data});

// Only bounded reads and individual documents are allowed in these fixtures.
function database(data){
  const reads=[];
  return {reads,collection(name){
    const rows=data[name]||{};
    function query(field,after){
      const docs=Object.entries(rows).filter(([,row])=>field in row)
        .sort(([,a],[,b])=>a[field]===b[field]?0:a[field]>b[field]?-1:1)
        .map(([id,row])=>snapshot(id,row));
      return {
        startAfter:doc=>query(field,doc.id),
        limit:n=>({async get(opts){
          assert.equal(opts.source,'server');
          assert.ok(n>0&&n<=8);
          const first=docs.findIndex(row=>row.id===after)+1;
          const page=docs.slice(first,first+n);
          reads.push([name,field,n]);
          return {docs:page,size:page.length};
        }})
      };
    }
    return {
      doc:id=>({async get(opts){
        assert.equal(opts.source,'server');
        reads.push([name,id]);
        return snapshot(id,rows[id]);
      }}),
      orderBy:(field,order)=>{assert.equal(order,'desc');return query(field);}
    };
  }};
}

test('the home and PWA share one feed, a four-post limit and five separate destinations',()=>{
  const source=file=>readFileSync(new URL('../../'+file,import.meta.url),'utf8');
  for(const file of ['index.html','pwa-test/index.html'])assert.match(source(file),/include club-home.html/);
  const html=source('_includes/club-home.html');
  const below=html.slice(html.indexOf('class="home-post-section"'));
  assert.match(below,/site\.posts limit: 4 /);
  assert.deepEqual([...below.matchAll(/class="home-more [^"]*" href="\{\{ '([^']+)'/g)].map(m=>m[1]),
    ['/example/','/newsletter/','/guides/','/meetings/library/','/rankings/']);
  assert.match(below,/data-channel="points"[^>]*hidden/);
  assert.match(source('news/home.mjs'),/store\.page\(true,null,4\)/);
});

test('latest newsletter respects uploaded issues, replacements, older edits and removal markers',async()=>{
  const rows={},db=database({clubNewsletters:rows});
  const latest=()=>latestIssue(db,active);
  assert.equal((await latest()).path,'/newsletter-2026-02~06/');
  rows['20260206']={removed:true};
  assert.equal((await latest()).id,'20250508');
  rows['20250508']={period:'20250102',title:'往期訂正'};
  assert.equal((await latest()).id,'20250304');
  rows['20250304']={removed:true};
  assert.equal((await latest()).title,'往期訂正');
  rows['20250508']={removed:true};
  assert.equal(await latest(),undefined);
  for(const i of [1,2,3]){
    rows['a'.repeat(19)+i]={file:'fixture',period:'20260810',updatedAt:{seconds:i},title:'新刊'+i};
  }
  assert.equal((await latest()).path,'/newsletter/read/?id='+'a'.repeat(19)+'3');
  assert.ok(db.reads.every(([collection])=>collection==='clubNewsletters'));
});

test('forum requests a single published preview without body or author fields, uses a fresh token',async t=>{
  let calls=0;
  const reader=homeReader('demo',{getIdToken:async()=>String(++calls)},new AbortController().signal);
  t.mock.method(globalThis,'fetch',async (url,options)=>{
    assert.ok(url.endsWith(':runQuery'));
    assert.equal(options.headers.Authorization,'Bearer '+calls);
    assert.equal(options.cache,'no-store');
    const {structuredQuery:q}=JSON.parse(options.body);
    assert.equal(q.limit,1);
    assert.equal(q.where.fieldFilter.value.stringValue,'published');
    assert.equal(q.orderBy[0].field.fieldPath,'createdAt');
    assert.equal(q.orderBy[0].direction,'DESCENDING');
    assert.deepEqual(q.select.fields.map(f=>f.fieldPath),['title','summary','category','coverImage','status','createdAt']);
    return Response.json([{document:{name:'guides/demo',fields:{status:{stringValue:calls===1?'draft':'published'},
      title:{stringValue:'測試文章'},createdAt:{timestampValue:'2026-11-09T17:35:00Z'}}}}]);
  });
  assert.equal(await reader.forum(),null);
  const row=await reader.forum();
  assert.equal(row.href,'/guides/post/?id=demo');
  assert.match(row.label,/2026\/11\/10/);
  assert.equal(calls,2);
});

test('top three skip disabled and removed members, support ties and negative balances',async()=>{
  const db=database({pilotMemberPoints:{
    retired:{balance:21,enabled:false},gone:{balance:20},
    a:{balance:19,realName:'甲'},b:{balance:19,realName:'乙'},
    c:{balance:-1,realName:'丙'},d:{balance:-2,realName:'丁'}
  }});
  const reader={members:async ids=>ids.filter(id=>id!=='gone').reverse()};
  const rows=await topThree(db,reader,active);
  assert.deepEqual(rows.map(r=>[r.points,r.rank]),[[19,1],[19,1],[-1,3]]);
  assert.equal(rows.at(-1).uid,'c');
  assert.deepEqual(db.reads.map(r=>r[2]),[4,8]);
  const before=db.reads.length;
  assert.deepEqual(await topThree(db,reader,()=>false),[]);
  assert.equal(db.reads.length,before);
});

const tables=[{games:['阿瓦隆',{name:'Avalon'},'花磚物語']},{closed:true,games:['風聲']}];
test('a game has one chance across aliases and old table formats, closed tables and drafts do not count',()=>{
  for(const status of ['已取消','草稿'])assert.deepEqual(tableGames({status,tables}),[]);
  assert.deepEqual(new Set(tableGames({status:'已結束',tables})),new Set(['阿瓦隆','花磚物語']));
});

test('no meeting or account queries for an ordinary reader; staff follow previews and archive dates',async()=>{
  const meeting={status:'開放選位',untilEnded:true,pilotSeats:true,tables:[{games:['Avalon']}]};
  const marker={sid:'current',previewAt:Date.now()+86400000};
  const db=database({clubMeetingState:{seating:marker},meetingAdminPilot:{
    current:meeting,cancelled:{status:'已取消',opens:7,tables},
    recent:{status:'已結束',opens:5,tables:[{games:['花磚物語']}]},
    older:{status:'已結束',opens:4,tables:[{games:['風聲']}]}
  }});
  const random=()=>0;
  const local=await recommendation(db,user,false,active,random);
  assert.match(local.label,/典籍精選/);
  assert.equal(db.reads.length,0);
  assert.equal((await recommendation(db,user,true,active,random)).title,'花磚物語');
  marker.previewAt=1;
  const live=await recommendation(db,user,true,active,random);
  assert.equal(live.title,'阿瓦隆');
  assert.equal(live.href,'/meetings/library/?rules=1&book=avalon');
});

test('custom game uses the saved name, description and encoded detail key, a hidden title is skipped',async()=>{
  const name='測試棋 & 牌';
  const data={name,displayName:'本週自訂桌遊',how:'動動腦',hidden:false};
  const db=database({clubMeetingState:{seating:{sid:'new'}},meetingAdminPilot:{
    new:{status:'開放選位',untilEnded:true,pilotSeats:true,tables:[{games:[name]}]}
  },meetingGameLibrary:{[await coverId(name)]:data}});
  const pick=()=>recommendation(db,user,true,active,()=>0);
  const item=await pick();
  assert.equal(item.title,data.displayName);
  assert.equal(item.summary,data.how);
  assert.ok(item.href.includes('%26'));
  data.hidden=true;
  assert.match((await pick()).label,/典籍精選/);
});
