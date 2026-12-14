import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {stock} from '../cabin/catalog.mjs';
import {cabinRole} from '../cabin/access.mjs';
import {seatTesters} from '../meetings/config.mjs';
globalThis.document={addEventListener(){}};
const {directoryGroups}=await import('../assets/js/club-navigation.mjs');
test('public meetings alone, signed-out and anonymous sessions do not grant cabin access',()=>{
  for(const user of [null,{uid:'ordinary'},{uid:Object.keys(seatTesters)[0],isAnonymous:true}]){
    const cabin=cabinRole(user,false);
    assert.equal(cabin,null);
    assert.doesNotMatch(JSON.stringify(directoryGroups({tester:true,cabin})),/cabin/);
  }
});
test('exactly the same three testers enter the cabin as members, without management links',()=>{
  const fragment=readFileSync(new URL('./cabin/cabin.rules.fragment',import.meta.url),'utf8');
  const ids=Object.keys(seatTesters);
  assert.equal(ids.length,3);
  const spec=fragment.match(/function cabinTester\(\)\s*\{\s*return request.auth.uid in \[([^\]]+)\]/);
  assert.deepEqual([...spec[1].matchAll(/'([^']+)'/g)].map(m=>m[1]).sort(),ids.sort());
  for(const uid of ids){
    const cabin=cabinRole({uid},false);
    assert.equal(cabin,'member');
    const pages=directoryGroups({tester:true,cabin});
    assert.deepEqual(pages.sidebar,[['個人小屋','/cabin/']]);
    assert.deepEqual(pages['club-admin'],[]);
    assert.equal(pages.weekly.length,3);
    // An independent officer appointment must not enable catalog management for pilots.
    const dual=cabinRole({uid},true);
    assert.equal(dual,'member');
    assert.doesNotMatch(JSON.stringify(directoryGroups({tester:true,cabin:dual,staff:true})),/cabin\/admin/);
  }
});
test('existing staff and administrators keep their management links',()=>{
  for(const role of [{staff:true},{staff:true,admin:true}]){
    const pages=directoryGroups({...role,cabin:cabinRole({uid:'staff'},role.staff)});
    assert.ok(pages.sidebar.some(([label,url])=>label==='個人小屋'&&url==='/cabin/'));
    assert.match(JSON.stringify(pages['club-admin']),/cabin\/admin/);
  }
});
test('36 profile styles with free starters and no doll parts',()=>{
  assert.equal(stock.length,36);
  assert.equal(new Set(stock.map(p=>p.id)).size,36);
  assert.deepEqual(stock.filter(p=>p.price===0).map(p=>p.slot),['avatar','banner','title']);
  assert.ok(stock.every(p=>['avatar','banner','title'].includes(p.slot)));
});
