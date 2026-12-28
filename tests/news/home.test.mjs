import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {recentIssues,editionCopy,homeReader,topThree} from '../../news/home-data.mjs';
import {tableGames,recommendations,publishTableGames} from '../../news/home-game.mjs';
import {coverId} from '../../meetings/cover-store.mjs?v=ops1';

const active=()=>true;
const documentId=Symbol('documentId');
test.before(()=>{globalThis.firebase={firestore:{FieldPath:{documentId:()=>documentId}}};});
test.after(()=>{delete globalThis.firebase;});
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
      where(field,operator,ids){
        assert.equal(field,documentId);
        assert.equal(operator,'in');
        assert.equal(ids.length,new Set(ids).size);
        return {limit:n=>({async get(opts){
          assert.equal(opts.source,'server');
          assert.ok(n>0&&n<=8&&n===ids.length);
          reads.push([name,ids,n]);
          // Firestore does not return matches in the order of the keys.
          const docs=ids.filter(id=>rows[id]).reverse().map(id=>snapshot(id,rows[id]));
          return {docs,size:docs.length};
        }})};
      },
      orderBy:(field,order)=>{assert.equal(order,'desc');return query(field);}
    };
  }};
}

test('home and PWA default to the original posts and keep five preview links inside an inert template',()=>{
  const source=file=>readFileSync(new URL('../../'+file,import.meta.url),'utf8');
  for(const file of ['index.html','pwa-test/index.html'])assert.match(source(file),/include club-home.html/);
  const html=source('_includes/club-home.html');
  const below=html.slice(html.indexOf('class="home-post-section"'));
  const [original,template]=below.split('<template data-home-preview>');
  assert.match(original,/site\.posts limit: 12 /);
  assert.doesNotMatch(original,/data-home-hub|home-more|home-heading/);
  assert.ok(template.includes('data-home-hub hidden'));
  assert.match(source('news/home.mjs'),/\.slice\(4\)/);
  assert.match(source('news/home.mjs'),/!window\.BGCEnrollment\.staff\(user\.uid\)/);
  assert.deepEqual([...below.matchAll(/class="home-more [^"]*" href="\{\{ '([^']+)'/g)].map(m=>m[1]),
    ['/example/','/newsletter/','/guides/','/meetings/library/','/rankings/']);
  assert.match(below,/data-channel="points"[^>]*hidden/);
  assert.match(source('news/home.mjs'),/store\.page\(true,null,4\)/);
});

test('the profile shortcut follows chat and stays independent from unread counters',()=>{
  const read=file=>readFileSync(new URL('../../'+file,import.meta.url),'utf8');
  const nav=read('_includes/staff-service-navbar.html').split('<template id="service-links-template">')[1];
  assert.deepEqual([...nav.matchAll(/<a href="([^"]+)"/g)].map(r=>r[1]),['/officer-center/','/official-chat/','/cabin/']);
  assert.match(nav,/class="nav-cabin no-mark" aria-label="個人小屋"/);
  assert.equal((nav.match(/class="nav-unread"/g)||[]).length,2);
  assert.match(read('official-chat/entry.mjs'),/if \(!badge\) continue/);
});

test('recent editions include the three originals, hidden markers and updated dates',async()=>{
  const rows={},db=database({clubNewsletters:rows});
  const issues=()=>recentIssues(db,active);
  assert.deepEqual((await issues()).map(o=>o.id),['20260206','20250508','20250304']);
  assert.equal((await issues())[0].path,'/newsletter-2026-02~06/');
  rows['20260206']={removed:true};
  assert.deepEqual((await issues()).map(o=>o.id),['20250508','20250304']);
  rows['20250508']={period:'20250102',title:'往期訂正'};
  assert.deepEqual((await issues()).map(o=>o.id),['20250304','20250508']);
  rows['20250304']={removed:true};
  assert.equal((await issues())[0].title,'往期訂正');
  rows['20250508']={removed:true};
  assert.deepEqual(await issues(),[]);
  assert.ok(db.reads.every(([collection])=>collection==='clubNewsletters'));
});

test('issue highlights follow the reviewed file, and an editor can supply a different game',async()=>{
  const rows=await recentIssues(database({}),active);
  assert.deepEqual(rows.map(row=>editionCopy(row).game),['璀璨寶石','花磚物語','卡坦島']);
  assert.ok(rows.every(row=>editionCopy(row).summary===row.summary&&editionCopy(row).play.length>15));
  assert.equal(editionCopy({...rows[0],file:'replacement',digest:'other'}).game,undefined);
  const edited={...rows[0],summary:'當週活動回顧\r\n《卡坦島》 交換資源蓋村莊。'};
  assert.deepEqual(editionCopy(edited),{summary:'當週活動回顧',game:'卡坦島',play:'交換資源蓋村莊。'});
  assert.equal(editionCopy({summary:'《一般活動》仍是一期原有的摘要。'}).game,undefined);
});

test('show only three newest issues, including a tie across the page boundary, without reading PDFs',async()=>{
  const rows={},db=database({clubNewsletters:rows});
  for(const i of [1,2,3,4,5,6]){
    rows['a'.repeat(19)+i]={file:'fixture',period:'20260810',updatedAt:{seconds:i},title:'新刊'+i};
  }
  const editions=await recentIssues(db,active);
  assert.deepEqual(editions.map(e=>e.title),['新刊6','新刊5','新刊4']);
  assert.equal(editions[0].path,'/newsletter/read/?id='+'a'.repeat(19)+'6');
  assert.deepEqual(db.reads,[['clubNewsletters','period',4],['clubNewsletters','period',4]]);
  assert.deepEqual(await recentIssues(db,()=>false),[]);
});

test('forum uses one published preview query, with no body or author fields and a fresh token',async t=>{
  let calls=0;
  const reader=homeReader('demo',{getIdToken:async()=>String(++calls)},new AbortController().signal);
  t.mock.method(globalThis,'fetch',async (url,options)=>{
    assert.ok(url.endsWith(':runQuery'));
    assert.equal(options.headers.Authorization,'Bearer '+calls);
    assert.equal(options.cache,'no-store');
    const {structuredQuery:q}=JSON.parse(options.body);
    assert.equal(q.limit,4);
    assert.equal(q.where.fieldFilter.value.stringValue,'published');
    assert.equal(q.orderBy[0].field.fieldPath,'createdAt');
    assert.equal(q.orderBy[0].direction,'DESCENDING');
    assert.deepEqual(q.select.fields.map(f=>f.fieldPath),['title','category','coverImage','status','createdAt']);
    return Response.json([{},...[1,2,3,4,5,6].map(i=>({document:{name:'guides/test'+i,fields:{
      status:{stringValue:i===1||calls===1?'draft':'published'},
      title:{stringValue:'測試文章'+i},createdAt:{timestampValue:'2026-11-09T17:35:00Z'}
    }}}))]);
  });
  assert.deepEqual(await reader.forum(),[]);
  const [lead,...others]=await reader.forum();
  assert.equal(lead.href,'/guides/post/?id=test2');
  assert.match(lead.label,/2026\/11\/10/);
  assert.deepEqual(others.map(row=>row.href),[3,4,5].map(i=>'/guides/post/?id=test'+i));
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
  const local=await recommendations(db,user,false,active,random);
  assert.equal(local.length,4);
  assert.equal(new Set(local.map(g=>g.href)).size,4);
  assert.ok(local.every(game=>game.label.includes('典籍精選')));
  assert.deepEqual(db.reads,[['clubHomeGames','current'],['clubHomeGames','last']]);
  assert.deepEqual((await recommendations(db,user,true,active,random)).map(g=>g.title),['花磚物語']);
  marker.previewAt=1;
  const [live,...others]=await recommendations(db,user,true,active,random);
  assert.deepEqual(others,[]);
  assert.equal(live.title,'阿瓦隆');
  assert.equal(live.href,'/meetings/library/?rules=1&book=avalon');
});

test('custom game uses the saved name and encoded detail key, a hidden title is skipped',async()=>{
  const name='測試棋 & 牌';
  const data={name,displayName:'本週自訂桌遊',how:'動動腦',hidden:false};
  const db=database({clubMeetingState:{seating:{sid:'new'}},meetingAdminPilot:{
    new:{status:'開放選位',untilEnded:true,pilotSeats:true,tables:[{games:[name]}]}
  },meetingGameLibrary:{[await coverId(name)]:data}});
  const pick=async()=>(await recommendations(db,user,true,active,()=>0))[0];
  const item=await pick();
  assert.equal(item.title,data.displayName);
  assert.equal(item.summary,data.how);
  assert.ok(item.href.includes('%26'));
  data.hidden=true;
  assert.match((await pick()).label,/典籍精選/);
});

test('one lead plus three from the same session, respecting order, aliases, visibility and the cover read limit',async()=>{
  const hidden='伊斯坦堡';
  const meeting={status:'開放選位',pilotSeats:true,untilEnded:true,tables:[
    {order:4,games:['卡坦島','殖民火星']},
    {order:3,games:['風聲','花磚物語']},
    {order:2,closed:true,games:['璀璨寶石']},
    {order:1,games:['無法對應',hidden,'Avalon',{name:'阿瓦隆'},'太陽神']}
  ]};
  const db=database({clubMeetingState:{seating:{sid:'thisWeek'}},
    meetingAdminPilot:{thisWeek:meeting,old:{status:'已結束',opens:12,tables:[{games:['璀璨寶石']}]}},
    meetingGameLibrary:{[await coverId(hidden)]:{name:hidden,hidden:true}}
  });
  const rows=await recommendations(db,user,true,active);
  assert.deepEqual(rows.map(row=>row.title),['阿瓦隆','太陽神','風聲','花磚物語']);
  assert.equal(new Set(rows.map(row=>row.href)).size,4);
  assert.ok(rows.every(row=>row.label.includes('近期開桌')));
  assert.equal(db.reads.filter(([c])=>c==='meetingGameCovers').length,4);
  assert.equal(db.reads.filter(([c])=>c==='meetingGameLibrary').length,2);
  assert.deepEqual(db.reads.filter(([c])=>c==='meetingAdminPilot'),[['meetingAdminPilot','thisWeek']]);
});

test('a recent session with no matches falls back to the catalogue, never a mix from an earlier meeting',async()=>{
  const db=database({meetingAdminPilot:{
    latest:{status:'已結束',opens:16,tables:[{games:['找不到的測試名稱']}]},
    old:{status:'已結束',opens:15,tables:[{games:['花磚物語']}]}
  }});
  const fallback=await recommendations(db,user,true,active,()=>.7);
  assert.equal(fallback.length,4);
  assert.ok(fallback.every(row=>row.label.includes('典籍精選')));
  const before=db.reads.length;
  assert.deepEqual(await recommendations(db,user,true,()=>false),[]);
  assert.equal(db.reads.length,before);
});

test('a failed server read is retryable, never interpreted as an empty meeting',async()=>{
  const offline={collection(){throw Object.assign(Error('offline'),{code:'unavailable'});}};
  await assert.rejects(recommendations(offline,user,true,active,()=>assert.fail('unexpected shuffle')),/offline/);
});

test('an empty current board with every table closed uses the last completed lineup',async()=>{
  const db=database({clubMeetingState:{seating:{sid:'new'}},meetingAdminPilot:{
    new:{status:'開放選位',pilotSeats:true,untilEnded:true,tables:[{closed:true,games:['太陽神']}]},
    old:{status:'已結束',opens:18,tables:[{games:['阿瓦隆']}]}
  }});
  const rows=await recommendations(db,user,true,active,()=>assert.fail('unexpected shuffle'));
  assert.deepEqual(rows.map(row=>row.title),['阿瓦隆']);
});

test('new drafts and cancelled meetings cannot displace the previous real lineup',async()=>{
  const history={last:{status:'已結束',opens:1,tables:[{games:['風聲']}]}};
  for(let i=2;i<9;i++)history['d'+i]={opens:i,status:i%2?'草稿':'已取消',tables};
  const db=database({meetingAdminPilot:history});
  const rows=await recommendations(db,user,true,active,()=>assert.fail('unexpected shuffle'));
  assert.deepEqual(rows.map(row=>row.title),['風聲']);
  assert.equal(db.reads.filter(r=>r[0]==='meetingAdminPilot').length,2);
});

test('the staff preview uses published names directly without reading a board, roster or seat pointer',async()=>{
  const db=database({clubHomeGames:{last:{titles:['太陽神','風聲']}},
    clubMeetingState:{seating:{sid:'should-not-read'}},
    meetingAdminPilot:{'should-not-read':{status:'開放選位',tables:[{games:['阿瓦隆']}]}}});
  const rows=await recommendations(db,user,true,active,()=>assert.fail('unexpected shuffle'));
  assert.deepEqual(rows.map(g=>g.title),['太陽神','風聲']);
  assert.deepEqual(db.reads.slice(0,2),[['clubHomeGames','current'],['clubHomeGames','last']]);
  assert.ok(db.reads.every(([name])=>['clubHomeGames','meetingGameLibrary','meetingGameCovers'].includes(name)));
});

test('the future member view reads only the title feed, even for an account with seat access',async()=>{
  const {seatTesters}=await import('../../meetings/config.mjs');
  const feed={current:{titles:['Avalon','阿瓦隆','太陽神']},last:{titles:['花磚物語']}};
  const db=database({clubHomeGames:feed});
  const read=()=>recommendations(db,{uid:Object.keys(seatTesters)[0]},false,active,()=>assert.fail('unexpected shuffle'));
  const games=await read();
  assert.deepEqual(games.map(g=>g.title),['阿瓦隆','太陽神']);
  assert.deepEqual(db.reads,[['clubHomeGames','current']]);
  assert.ok(games.every(g=>!('sourceName' in g)&&g.label.startsWith('近期開桌')));
  delete feed.current;
  assert.deepEqual((await read()).map(g=>g.title),['花磚物語']);
  feed.current={titles:['自訂的棋']};
  assert.equal((await read())[0].title,'自訂的棋');
  assert.ok(db.reads.every(([path])=>path==='clubHomeGames'));
});

test('a scheduled board uses the last completed game, not a random title, and outages are retryable',async()=>{
  const last={titles:['阿瓦隆']};
  const db={collection(name){
    assert.equal(name,'clubHomeGames');
    return {doc:slot=>({get:async()=>{
      if(slot==='last')return snapshot(slot,last);
      throw Object.assign(Error('scheduled'),{code:'permission-denied'});
    }})};
  }};
  const read=(db,staff=false)=>recommendations(db,user,staff,active,()=>assert.fail('unexpected shuffle'));
  assert.deepEqual((await read(db)).map(g=>g.title),['阿瓦隆']);
  const offline={collection(){throw Object.assign(Error('offline'),{code:'unavailable'});}};
  await assert.rejects(read(offline),/offline/);
  await assert.rejects(read(offline,true),/offline/);
  await assert.rejects(read(database({clubHomeGames:{current:{titles:['風聲'],roster:{}}}})),/格式/);
  assert.deepEqual(await recommendations(offline,user,false,()=>false),[]);
});

test('projection saves only matched titles and original positions in separate documents, in one batch',async()=>{
  const db=database({meetingGameLibrary:{[await coverId('風聲')]:{name:'風聲',hidden:true}}});
  const writes=[],commits=[];
  db.batch=()=>({set:(ref,data)=>writes.push(data),commit:async()=>commits.push(writes.length)});
  const meeting={status:'開放選位',id:'fixture',roster:{h:'桌長甲'},tables:[
    {order:4,games:['阿瓦隆','太陽神','璀璨寶石']},
    {order:1,games:['風聲','查無桌遊',{name:'Avalon'},'花磚物語']},
    {order:2,closed:true,games:['伊斯坦堡']}
  ]};
  await publishTableGames(db,meeting,active);
  assert.deepEqual(writes,[
    {sid:'fixture',positions:[{t:1,g:2},{t:1,g:3},{t:0,g:1},{t:0,g:2}]},
    {titles:['Avalon','花磚物語','太陽神','璀璨寶石']}
  ]);
  assert.deepEqual(commits,[2]);
  await publishTableGames(db,{...meeting,status:'草稿'},active);
  await publishTableGames(db,{...meeting,status:'已結束',tables:[{closed:true,games:['風聲']}]},active);
  await publishTableGames(db,meeting,()=>false);
  assert.deepEqual(commits,[2]);
});
