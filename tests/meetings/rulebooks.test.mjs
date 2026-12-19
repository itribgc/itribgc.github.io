import test from 'node:test';
import assert from 'node:assert/strict';
import {guides} from '../../meetings/rulebooks/guides.mjs';
import {allowed,allowedText} from '../../meetings/rulebooks/shelf.mjs';
import {hasBook,renderGames,tableLevels} from '../../meetings/game-view.mjs';
import {identify,gameNames} from '../../meetings/library.mjs';

test('中文檔案、桌遊版本與攻略一一對應',()=>{
 const ids=new Set(gameNames.map(identify).filter(hasBook).map(g=>g.id));
 const links=new Set();
 assert.equal(ids.size,guides.length);
 for(const g of guides){
  assert.ok(ids.delete(g.id));
  assert.equal(identify(g.name).id,g.id);
  assert.ok(g.intro&&g.edition);
  assert.notEqual(!!g.text,g.books.length>0,g.name);
  assert.equal(g.tips.length,8,g.name);
  assert.equal(new Set(g.tips).size,8);
  if(g.text){
   assert.ok(allowedText(g),g.name);
   const u=new URL(g.text.url);
   assert.ok(g.source&&!links.has(g.text.url),g.name);
   links.add(g.text.url);
   assert.match(g.text.language,/^zh-Han[st]$/);
   if(u.hostname==='cunlema.cn'){
    assert.ok(Number.isInteger(g.text.section)&&g.text.section>0);
    assert.match(u.pathname,/^\/rules\/[\w-]+\.html$/);
    if(u.pathname==='/rules/_arkham_lcg.html')assert.equal(g.id,'bgg-205637');
    else if(g.id.startsWith('bgg-'))assert.equal(u.pathname.split('_')[1],g.id.slice(4));
   }
   assert.deepEqual(allowed([{...g.text,pages:1,bytes:1}]),[]);
  }
  for(const list of [g.books,g.aids]){
   assert.deepEqual(allowed(list),list);
   for(const f of list){
    assert.equal(links.has(f.url),false);
    links.add(f.url);
   }
  }
 }
});

test('文字版連結只接受清單內對應遊戲的原始網址與語言',()=>{
 const [g,other]=guides.filter(g=>g.text);
 for(const url of [other.text.url,'http://example.org/',g.text.url+'?redirect=1','javascript:alert(0)']){
  assert.equal(allowedText({...g,text:{...g.text,url}}),false);
 }
 assert.equal(allowedText({...g,text:{...g.text,language:'en'}}),false);
 assert.equal(allowedText({...g,id:'local-unverified'}),false);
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
