import {test} from 'node:test';
import assert from 'node:assert/strict';
import {stock} from '../cabin/catalog.mjs';
globalThis.document={addEventListener(){}};
const {directoryGroups}=await import('../assets/js/club-navigation.mjs');
test('cabin and management are staff-only, never enabled by seat pilot or public meetings',()=>{
  for(const role of [{},{tester:true},{staff:false,admin:false}])assert.doesNotMatch(JSON.stringify(directoryGroups(role)),/cabin/);
  for(const role of [{staff:true},{staff:true,admin:true}]){
    const pages=directoryGroups(role);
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
