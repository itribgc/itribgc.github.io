import test from 'node:test';
import assert from 'node:assert/strict';
import {guides} from '../../meetings/rulebooks/guides.mjs';
import {allowed,allowedText} from '../../meetings/rulebooks/shelf.mjs';
import {hasBook,renderGames,tableLevels} from '../../meetings/game-view.mjs';
import {identify,listedNames as gameNames} from '../../meetings/library.mjs';
import {findPage,matchedGuide,documentLanguage} from '../../meetings/rulebooks/discover.mjs';
import {alternateIllustrations,hasIllustrations} from '../../meetings/rulebooks/illustrated.mjs';
import {catalogueEntry} from '../../meetings/rulebooks/entry.mjs';

test('自動比對只用明確編號或唯一完整名稱，拒絕空白、片段、重名與異站',()=>{
 const rows=[{id:71,page:'1_71_one.html',labels:['第一版','共用名稱']},
  {id:72,page:'2_72_two.html',labels:['第二版','共用名稱']}];
 assert.equal(findPage(rows,71,'共用名稱').row.id,71);
 assert.equal(findPage(rows,0,'第一版').row.id,71);
 assert.equal(findPage(rows,0,'共用名稱').ambiguous,true);
 for(const [n,t] of [[0,''],[0,'第一'],[74,'第一版']])assert.equal(findPage(rows,n,t).row,undefined);
 const s={page:'1_71_one.html',file:'rules_zh_測試.md',language:'zh-Hant',section:2};
 const entry=catalogueEntry('自訂名稱',{bggId:71,ruleSource:s});
 assert.ok(allowedText(entry));
 assert.equal(allowedText({...entry,text:{...entry.text,url:entry.text.url+'?other'}}),false);
 for(const invalid of [{file:'other.md'},{file:'rules_zh_../x.md'},{page:'1_72_one.html'},{page:'../1_71_one.html'},{section:0},{section:101},{language:'en'}])
  assert.equal(matchedGuide(71,{...s,...invalid}),undefined);
 const text='遊戲開始之前洗牌，輪到你時執行一個行動。最後一回合結束時，獲得最多分數的玩家獲勝。'.repeat(20);
 assert.equal(documentLanguage(s.file,text),'zh-Hant');
 for(const body of ['規則',text.slice(0,150),'遊戲簡介和遊戲封面'.repeat(100),'other'.repeat(3000)+text])
  assert.equal(documentLanguage(s.file,body),undefined);
 assert.equal(documentLanguage('rules_zh_速查表.md',text),undefined);
 const pdf=guides.find(g=>g.id.startsWith('bgg-')&&g.books.length);
 assert.equal(catalogueEntry('其他譯名',{bggId:Number(pdf.id.slice(4))}).books[0].url,pdf.books[0].url);
});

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

test('雙語檔從繁中頁開始，既有圖解不因新增繁中來源而消失',()=>{
 const file=catalogueEntry('說夢人').books[0];
 assert.equal(file.startPage,5);
 assert.deepEqual(allowed([file]),[file]);
 for(const startPage of [0,-1,1.5,file.pages+1,'5',null]){
  assert.deepEqual(allowed([{...file,startPage}]),[]);
 }
 for(const name of ['噤聲尋寶記！','尋找X行星']){
  const game=catalogueEntry(name),other=alternateIllustrations(game);
  assert.ok(allowedText(game));
  assert.equal(game.text.language,'zh-Hant');
  assert.equal(other.text.language,'zh-Hans');
  assert.equal(other.source,'村了嗎（社群整理）');
  assert.ok(hasIllustrations(other));
  assert.equal(alternateIllustrations(other),undefined);
 }
 assert.equal(alternateIllustrations(catalogueEntry('說夢人')),undefined);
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
