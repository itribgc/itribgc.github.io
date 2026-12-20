import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {taiwanGames} from '../../meetings/taiwan-games.mjs';
import {listedNames,identify,filterTitles,submittedTitle} from '../../meetings/library.mjs';
import {isCustom} from '../../meetings/plan-store.mjs';
import {catalogueMatches,matchedTitle} from '../../meetings/catalog-search.mjs';
import {coverId} from '../../meetings/cover-store.mjs';
import {parseStock,stockMatches} from '../../meetings/club-stock.mjs';
import {validWeight,weightId,standardWeight} from '../../meetings/difficulty.mjs';
import {catalogueEntry} from '../../meetings/rulebooks/entry.mjs';
import {allowedText} from '../../meetings/rulebooks/shelf.mjs';
import {gameNames} from '../../registrations/survey.mjs';
import {referenceGames,recommended} from '../../registrations/plan-defaults.mjs';

test('臺灣版桌遊不和舊館藏重複，所有別名都指向同一封面和條目',async()=>{
 assert.ok(taiwanGames.length>=700);
 const ids=listedNames.map(weightId).filter(Boolean);
 assert.equal(new Set(ids).size,ids.length);
 assert.equal(new Set(await Promise.all(listedNames.map(coverId))).size,listedNames.length);
 for(const {title,aliases,bgg} of taiwanGames){
  const item=identify(title);
  assert.equal(item.id,'?'+submittedTitle(title),title);
  assert.equal(weightId(title)||0,bgg,title);
  assert.ok(listedNames.includes(title));
  assert.equal(isCustom(title),false,title);
  if(bgg)assert.deepEqual(filterTitles([title],'BGG #'+bgg),[title]);
  if(standardWeight(title)!=null)assert.ok(bgg&&validWeight(standardWeight(title)),title);
  for(const name of [title,...aliases]){
   assert.equal(identify(name).id,item.id,name);
   assert.equal(matchedTitle(name),title,name);
   assert.equal(catalogueMatches(listedNames,name)[0],title,name);
   assert.deepEqual(filterTitles([title],name),[title],name);
  }
 }
 assert.equal(isCustom('未收錄的自訂遊戲'),true);
 assert.equal(isCustom('蒐靈祭 + 擴充'),true);
 const stock=parseStock({titles:'阿瓦隆',rev:1});
 assert.equal(stockMatches(stock.items,'蒐靈祭').length,0);
});

test('封面、臺灣版來源、中文說明、八條技巧與報名建議一一對應',async()=>{
 const covers=new Set();
 for(const {title,slug,product,publisher,players,time,how,tip} of taiwanGames){
  const game=catalogueEntry(title);
  assert.equal(game.intro,how,title);
  assert.equal(game.tips[0],tip,title);
  assert.equal(game.tips.length,8,title);
  assert.ok(game.tips.every(line=>line.trim()));
  assert.match(product,/^https:\/\//);
  assert.ok(publisher);
  assert.match(identify(title).credit.url,/^https:\/\//);
  const url=new URL(game.cover,'https://itribgc.github.io');
  assert.equal(url.pathname,'/meetings/box-fronts/'+slug+'.webp');
  assert.ok(!covers.has(url.pathname));
  covers.add(url.pathname);
  const image=await readFile(new URL('../..'+url.pathname,import.meta.url));
  assert.equal(image.toString('ascii',0,4),'RIFF',title);
  assert.equal(image.toString('ascii',8,12),'WEBP',title);
  assert.equal(image.readUInt32LE(4)+8,image.length,title);
  assert.ok(image.length<32000,title);
  if(game.format==='pdf'){
   assert.equal(game.books[0].language,'zh-Hant');
   assert.ok(game.books[0].external);
  }else{
   assert.ok(allowedText(game),title);
   assert.equal(game.text.language,'zh-Hant');
   assert.ok(['tutorial','cloud','document'].includes(game.format));
   const link=new URL(game.text.url);
   assert.equal(link.protocol,'https:');
   if(game.format==='cloud')assert.ok(['drive.google.com','www.dropbox.com'].includes(link.hostname),title);
   if(game.format==='document'){
    assert.equal(link.hostname,'docs.google.com',title);
    assert.match(link.pathname,/^\/document\/d\//,title);
   }
  }
  const matches=referenceGames([title]);
  assert.deepEqual(matches,[{name:title,players,time}]);
  const values=recommended(matches[0]);
  assert.ok(values.minimum&&values.minutes,title);
  assert.equal(Boolean(values.maximum),!players.endsWith('以上'),title);
 }
 assert.deepEqual(recommended(referenceGames(['南街殷賑'])[0]),{minimum:'4',maximum:'8',minutes:'30'});
});

test('幹部自訂內容保留，讀者仍可開啟對應版本的規則',()=>{
 const base=catalogueEntry('和服印象');
 assert.equal(base.aids[0].label,'進階模式');
 const custom=catalogueEntry('和服印象',{displayName:'本社名稱',how:'自訂簡介',tip:'第一條\n第二條'});
 assert.equal(custom.name,'本社名稱');
 assert.equal(custom.intro,'自訂簡介');
 assert.deepEqual(custom.tips,['第一條','第二條']);
 assert.deepEqual(custom.books,base.books);
 assert.equal(catalogueEntry('本草').format,'cloud');
 assert.equal(catalogueEntry('蒐靈祭').format,'pdf');
 assert.equal(catalogueEntry('台北大空襲').format,'tutorial');
});

test('第二批含頓號、逗號及加號的名稱，與其他桌遊一起報名時仍維持完整',()=>{
 const samples=['書櫃、植栽、我的貓','海王、舔狗、對的人','特工解碼 13+4','SECRET CODE 13+4','1,2,3! Now you see me...'];
 for(const name of samples){
  const list='阿瓦隆；'+name+'；花磚物語';
  assert.deepEqual(gameNames(list,matchedTitle),['阿瓦隆',name,'花磚物語']);
  assert.deepEqual(referenceGames([list]).map(x=>x.name),['阿瓦隆',matchedTitle(name),'花磚物語']);
 }
 assert.deepEqual(gameNames('花磚物語、阿瓦隆+卡坦島'),['花磚物語','阿瓦隆','卡坦島']);
});

test('第二批對應正確的版本、規則網站和已確認的 BGG 編號',()=>{
 const cards=catalogueEntry('蟲蟲伸展秀'),greed=catalogueEntry('貪吃鬼');
 assert.equal(cards.bgg,377446);
 assert.equal(greed.bgg,232420);
 assert.equal(matchedTitle('Da ist der Wurm drin: Das Kartenspiel'),cards.name);
 assert.equal(matchedTitle('Gier'),greed.name);
 assert.equal(matchedTitle('極簡大師'),'極簡大思');
 assert.equal(matchedTitle('Cabanga!'),'甩鍋大王');
 assert.equal(matchedTitle('Genius Exam Master'),'天才考手');
 assert.equal(catalogueEntry('王牌天團').bgg,465946);
 assert.notEqual(catalogueEntry('太空衝衝').bgg,297812);
 assert.match(catalogueEntry('翻滾刺蝟').text.url,/\/hedgehog-roll\.html$/);
 assert.match(decodeURI(catalogueEntry('字字轉機').text.url),/字字轉機-anomia-/);
 const doc=catalogueEntry('王牌天團'),pdf=catalogueEntry('交換禮物');
 assert.equal(doc.format,'document');
 assert.equal(pdf.format,'cloud');
 assert.equal(new URL(pdf.text.url).hostname,'www.dropbox.com');
 assert.equal(allowedText({...doc,text:pdf.text}),false);
 assert.equal(allowedText({...doc,text:{...doc.text,url:doc.text.url+'?other=1'}}),false);
});
