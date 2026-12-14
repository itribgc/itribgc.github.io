import assert from 'node:assert/strict';
import {base,call,commit,id,port,seedMember,str} from '../chat/emulator.mjs';
import {CATALOG} from '../../admin/member-space-next/catalog.mjs';
import {seatTesters} from '../../meetings/config.mjs';
import {readFileSync} from 'node:fs';
assert.equal(port,8265);
const admin='oZ47YsZDQSdXPgu5igBFk7L3Rrf2', a=id(),b=id(),regular=id();
const rules=readFileSync(new URL('./cabin.rules.fragment',import.meta.url),'utf8');
for(const product of CATALOG.filter(i=>i.group==='public'&&i.price>0)){
  assert.ok(rules.includes("'"+product.id+"':"+product.price));
}
const num=n=>({integerValue:String(n)}),bool=booleanValue=>({booleanValue});
const write=(path,fields,stamp=true)=>({update:{name:base+path,fields},...(stamp?{updateTransforms:[{fieldPath:'at',setToServerValue:'REQUEST_TIME'}]}:{})});
async function check(p,expected=200){const r=await p;assert.equal(r.status,expected,await r.text());}
const seed=(path,fields)=>check(call('owner',path,'PATCH',{fields}));
for(const uid of [a,b,admin,regular])await seedMember(uid,'模擬幹部');
for(const uid of [a,b])await seed('/clubRoles/'+uid,{active:bool(true)});
const policy='/nightSettings/awards',item='avatar-'+id(),path='/nightItems/'+item,art=path+'/art/main';
const program=uid=>write(policy,{by:str(uid),welcome:num(1600),post:num(80),comment:num(10)});
const product=(price,active=true)=>write(path,{by:str(a),price:num(price),name:str('港口'),slot:str('avatar'),active:bool(active)});
const image=write(art,{jpeg:str('data:image/jpeg;base64,/9j/AA==')},false);
const purse=uid=>'/nightWallets/'+uid;
function trade(uid,seq,balance,kind,source,delta){
  const key=kind==='buy'?'buy-'+source:kind;
  return [write(purse(uid),{balance:num(balance),seq:num(seq),last:str(key)}),
    write(purse(uid)+'/entries/'+key,{kind:str(kind),source:str(source),delta:num(delta),balance:num(balance),seq:num(seq)})];
}
const look=(uid,avatar='p-avatar-0',title='p-title-0')=>write('/nightLooks/'+uid,{avatar:str(avatar),title:str(title),banner:str('p-banner-0'),bio:str('桌遊同好')});
await check(commit(a,[program(a)]),403);
await check(commit(admin,[program(admin)]));
for(const uid of [regular,null]){
  for(const p of [path,policy,purse(a),'/nightLooks/'+a])await check(call(uid,p),403);
  await check(commit(uid,[look(regular)]),403);
  await check(commit(uid,[product(5),image]),403);
  await check(commit(uid,trade(regular,1,1600,'welcome','',1600)),403);
}
await check(commit(a,[product(888)]),403);
await check(commit(a,[product(888),image]));
await check(commit(a,[image]),403);
await check(commit(a,[look(a)]));
await check(commit(a,[look(b)]),403);
await check(commit(a,[look(a,item)]),403);
await check(commit(a,trade(a,1,99999,'opening','',99999)),403);
await check(commit(a,trade(a,1,5000,'welcome','',5000)),403);
const bonus=trade(a,1,1600,'welcome','',1600);
await check(commit(a,[bonus[0]]),403);
await check(commit(a,[bonus[1]]),403);
await check(commit(a,[...bonus,trade(a,1,1600,'buy',item,0)[1]]),403);
await check(commit(a,bonus));
await check(commit(a,trade(a,2,3200,'welcome','',1600)),403);
await check(commit(b,trade(a,2,1601,'gift','',1)),403);
await check(call(b,purse(a)),403);
await check(call(b,purse(a)+'/entries'),403);
await check(commit(a,trade(a,2,1601,'gift','',1)),403);
await check(commit(a,trade(a,2,-150,'buy','p-avatar-11',-1750)),403);
await check(commit(a,trade(a,2,1599,'buy',item,-1)),403);
await check(commit(a,trade(a,2,1599,'buy','p-title-1',-1)),403);
await check(commit(a,trade(a,2,1700,'buy','p-fake',100)),403);
await check(commit(a,[product(888,false)]));
await check(commit(a,trade(a,2,712,'buy',item,-888)),403);
await check(commit(a,[product(888)]));
const buy=()=>commit(a,trade(a,2,712,'buy',item,-888));
assert.deepEqual((await Promise.all([buy(),buy()])).map(r=>r.status).sort(),[200,403]);
await check(commit(a,[look(a,item)]));
await check(commit(a,[look(a,item,item)]),403);
await check(commit(a,trade(a,3,192,'buy','p-title-1',-520)));
await check(commit(a,[look(a,item,'p-title-1')]));
await check(commit(a,trade(a,4,272,'post',id(),80)),403);
const post=id(),comment=id();
await seed('/guides/'+post,{status:str('pending'),authorUid:str(a),reviewStatus:str('pending')});
await check(commit(a,trade(a,4,272,'post',post,80)),403);
await seed('/guides/'+post,{status:str('published'),authorUid:str(a),reviewStatus:str('approved')});
await check(commit(b,trade(b,1,80,'post',post,80)),403);
await check(commit(a,trade(a,4,272,'post',post,80)));
await seed('/comments/'+comment,{uid:str(a)});
await check(commit(a,trade(a,5,282,'comment',comment,10)));
await check(commit(a,trade(a,6,292,'comment',comment,10)),403);
await check(call(a,purse(a)+'/entries/welcome','DELETE'),403);
await check(call(a,purse(a),'DELETE'),403);
await check(call(b,'/nightLooks/'+a));
await seed('/clubAccess/'+a,{enabled:bool(false)});
for(const p of [path,art,purse(a),'/nightLooks/'+b,policy])await check(call(a,p),403);
await check(commit(a,[product(1)]),403);
console.log('PASS roles, restricted art, policy, receipts, concurrency, ownership, valid rewards, no transfers and disabled accounts');

// These fixtures only exist in the local demo project. Clean up fixed receipt
// IDs after each test so it can be rerun on the same emulator.
const pilots=Object.keys(seatTesters);
assert.equal(pilots.length,3);
for(const [i,uid] of pilots.entries()){
  const book=purse(uid),profile='/nightLooks/'+uid,access='/clubAccess/'+uid,role='/clubRoles/'+uid;
  const other=pilots[(i+1)%pilots.length];
  const custom='title-'+id(),customPath='/nightItems/'+custom;
  const asPilot=(price,enabled=true)=>write(customPath,{by:str(uid),price:num(price),name:str('測試'),slot:str('title'),active:bool(enabled)});
  const hidden=fields=>seed(access,{enabled:bool(fields)});
  const initial=trade(uid,1,1600,'welcome','',1600);
  const receipt=trade(uid,2,712,'buy',item,-888);
  await seedMember(uid,'測試社員 '+(i+1));
  await seed(role,{active:bool(false)});
  await hidden(true);
  try{
    for(const p of [policy,path,art,'/nightLooks/'+a])await check(call(uid,p));
    // Authorised first visit, no wallet or saved look until the first write.
    for(const p of [book,profile])await check(call(uid,p),404);
    for(const p of ['/nightItems','/nightLooks',purse(other),purse(other)+'/entries','/clubAccess','/clubRoles','/pilotOfficialChats','/pilotBroadcastSchedules'])
      await check(call(uid,p),403);
    await check(commit(uid,[program(uid)]),403);
    await check(commit(uid,[asPilot(0)]),403);
    await check(commit(uid,[{...product(1),update:{name:base+path,fields:{...product(1).update.fields,by:str(uid)}}}]),403);
    await check(commit(uid,trade(uid,1,99999,'opening','',99999)),403);
    await check(commit(uid,trade(other,1,1600,'welcome','',1600)),403);
    await check(commit(uid,[look(other)]),403);
    await check(commit(uid,[look(uid,item)]),403);
    await check(commit(uid,initial));
    await check(commit(uid,initial),403);
    await check(commit(uid,trade(uid,2,1599,'buy',item,-1)),403);
    assert.deepEqual((await Promise.all([commit(uid,receipt),commit(uid,receipt)])).map(r=>r.status).sort(),[200,403]);
    await check(commit(uid,[look(uid,item)]));
    await check(call(uid,book+'/entries'));
    const balance=async()=>Number((await (await call(uid,book)).json()).fields.balance.integerValue);
    assert.equal(await balance(),712);
    await check(commit(uid,trade(uid,3,-538,'buy','p-avatar-1',-1250)),403);
    await hidden(false);
    for(const p of [book,profile,path,policy,art])await check(call(uid,p),403);
    await check(commit(uid,[look(uid)]),403);
    await hidden(true);
    assert.equal(await balance(),712);
    await seed(role,{active:bool(true)});
    await check(commit(uid,[asPilot(100)]),403);
    await check(commit(uid,[program(uid)]),403);
    await check(call(uid,'/nightItems'),403);
    await check(call(uid,book));
  }finally{
    await seed(role,{active:bool(false)});
    for(const p of [book+'/entries/buy-'+item,book+'/entries/welcome',book,profile])await check(call('owner',p,'DELETE'));
  }
}
console.log('PASS all 3 member pilots, private wallets, denied admin access, concurrent checkout, suspension, reactivation and role overlap');
