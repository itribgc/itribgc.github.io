import test from 'node:test';
import assert from 'node:assert/strict';
import {guides} from '../../meetings/rulebooks/guides.mjs';
import {allowed} from '../../meetings/rulebooks/shelf.mjs';
import {hasBook,renderGames,tableLevels} from '../../meetings/game-view.mjs';
import {identify,gameNames} from '../../meetings/library.mjs';

test('中文檔案、桌遊版本與攻略一一對應',()=>{
 const ids=new Set(gameNames.map(identify).filter(hasBook).map(g=>g.id));
 const links=new Set();
 assert.equal(ids.size,guides.length);
 for(const g of guides){
  assert.ok(ids.delete(g.id));
  assert.equal(identify(g.name).id,g.id);
  assert.ok(g.intro&&g.edition&&g.books.length);
  assert.equal(new Set(g.tips).size,8);
  for(const list of [g.books,g.aids]){
   assert.deepEqual(allowed(list),list);
   for(const f of list){
    assert.equal(links.has(f.url),false);
    links.add(f.url);
   }
  }
 }
});

test('優先選臺灣繁中，略過非中文、非 PDF 及清單外的檔案',()=>{
 const t=guides[0].books[0];
 const tw={...t,language:'zh-Hant-TW'},s={...t,language:'zh-Hans'};
 const invalid=[{language:'en'},{url:t.url+'.html'},{url:t.url.replace('.com/','.com.example/')},{url:t.url.replace('files/','files/../')},{url:t.url.replace('.pdf','-other.pdf')},{pages:0}];
 assert.deepEqual(allowed([s,t,...invalid.map(i=>({...t,...i})),tw]),[tw,t,s]);
});

test('規則僅出現在桌遊簡介；不誤套到擴充、同系列版本或選位桌面',()=>{
 const table={games:['機密代號','機密代號圖片版','阿納克遺跡 + 擴充','SETI','無此遊戲']};
 assert.doesNotMatch(renderGames(table,[]),/data-rulebook/);
 assert.doesNotMatch(tableLevels(table),/data-rulebook/);
 for(const html of [renderGames(table,[],true),tableLevels(table,null,true)]){
  assert.equal(html.match(/data-rulebook=/g).length,3);
  assert.match(html,/data-rulebook="codenames"/);
  assert.match(html,/data-rulebook="codenames-pictures"/);
  assert.match(html,/data-rulebook="seti-search-for-extraterrestrial-intelligence"/);
 }
});
