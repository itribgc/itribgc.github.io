import test from 'node:test';
import assert from 'node:assert/strict';
import {gameNames as split,surveyData} from '../../registrations/survey.mjs';
import {currentGame,replaceGame} from '../../registrations/game-suggest.mjs';
import {gameTitles,gameNames,identify} from '../../meetings/library.mjs';
import {catalogueMatches as search,matchedTitle,editionBase,editionKey} from '../../meetings/catalog-search.mjs';
import {planRows,prepareChanges,selectRow,applyChange} from '../../meetings/planning.mjs';
import {indexedTitles,syncTitles} from '../../meetings/title-index.mjs';
import {coverId} from '../../meetings/cover-store.mjs';

test('catalogue aliases and paired language names must refer to the same game',()=>{
 for(const {names} of gameTitles)for(const n of names)assert.equal(matchedTitle(n),names[0],n);
 for(const input of ['RA 太陽神','ra太陽神','Ｒａ　太陽神','(Ra)太陽神','太陽神（RA）','《RA 太陽神》']){
  assert.equal(matchedTitle(input),'太陽神');
  assert.equal(search(gameNames,input)[0],'太陽神');
  assert.deepEqual(split(input,matchedTitle),[input]);
 }
 for(const input of ['RA 花磚物語','太陽','伊斯坦堡 大盒','阿瓦龍','阿瓦隆之夜','風聲+擴充陌生人'])
  assert.equal(matchedTitle(input),undefined,input);
 for(const [term,answer] of [['Ra 太陽','太陽神'],['阿瓦龍','阿瓦隆'],['Azlu','花磚物語'],['殖火','殖民火星'],['BGG #12','太陽神']])
  assert.equal(search(gameNames,term)[0],answer);
 assert.deepEqual(search(gameNames,''),gameNames);
});
test('keep version markers with one game and prefer a matching edition over the base',()=>{
 for(const text of ['伊斯坦堡 大盒','伊斯坦堡大盒版','Istanbul Big Box','伊斯坦堡（大盒）']){
  assert.deepEqual(split(text,matchedTitle),[text]);
  assert.equal(editionBase(text),'伊斯坦堡');
  assert.equal(editionKey(text),editionKey('伊斯坦堡 大盒版'));
  assert.equal(search([...gameNames,'伊斯坦堡 大盒版'],text)[0],'伊斯坦堡 大盒版');
 }
 assert.deepEqual(split('伊斯坦堡；大盒；風聲'),['伊斯坦堡 大盒','風聲']);
 assert.deepEqual(split('伊斯坦堡 太陽神',matchedTitle),['伊斯坦堡','太陽神']);
 assert.deepEqual(split('失落世界 黑夜降臨',matchedTitle),['失落世界 黑夜降臨']);
 assert.deepEqual(split('瘋狂詭宅+擴充長蛇之路；《遊戲，前傳》'),['瘋狂詭宅+擴充長蛇之路','《遊戲，前傳》']);
 const fields=new FormData();
 for(const [k,v] of Object.entries({choice:'主動開桌','plan0-own':'RA 太陽神；伊斯坦堡 大盒',
  'plan0-minimum':'2','plan0-maximum':'5','plan0-minutes':'60'}))fields.set(k,v);
 assert.equal(surveyData(fields,matchedTitle).plans[0].own,'RA 太陽神；伊斯坦堡 大盒');
});
test('the picker edits only the selected segment and preserves internal delimiters',()=>{
 const value='《海洋，擴充》；  阿瓦 ；風聲+擴充黑名單';
 const part=currentGame(value,value.indexOf('瓦'));
 assert.equal(part.value,'阿瓦');
 const {text,cursor}=replaceGame(value,part,'Air, Land, & Sea');
 assert.equal(text,'《海洋，擴充》；《Air, Land, & Sea》；風聲+擴充黑名單');
 assert.equal(text[cursor],'；');
 assert.equal(split(text).length,3);
 assert.equal(replaceGame('風聲；',currentGame('風聲；',3),'花磚物語').text,'風聲；花磚物語');
});
test('corrections and legacy split editions keep their host, script, seats and frozen answers',()=>{
 const m={id:'m',registrationId:'r',roster:{h:'桌長',p:'其他'},status:'草稿',tables:[],places:{}};
 const plan={own:'RA 太陽神；伊斯坦堡；大盒；阿瓦龍',club:'',borrowed:'',minimum:2,maximum:6,minutes:60,minutesMax:90};
 const people=[{uid:'h',choice:'需要時可協助',plans:[plan,{...plan,own:'風聲'}]}];
 const offers=['RA 太陽神','伊斯坦堡','大盒','阿瓦龍','風聲'];
 const original=structuredClone({people,offers});
 const rows=planRows(m,people,offers);
 assert.deepEqual(rows[0].games,['太陽神','伊斯坦堡 大盒','阿瓦龍']);
 Object.assign(rows[0],{selected:true,order:'2',capacity:'4',games:['太陽神','伊斯坦堡 大盒','阿瓦隆']});
 const [change]=prepareChanges(m,rows,offers);
 applyChange(m,change,offers);
 assert.equal(m.tables[0].surveyOverride,true);
 assert.equal(m.tables[0].planNumber,1);
 assert.ok(!JSON.stringify(m).includes('阿瓦龍'));
 m.places.p={table:m.tables[0].id,seat:'3'};
 const stored=planRows(m,people,offers);
 assert.equal(stored.length,2);
 assert.ok(stored[0].selected);
 assert.deepEqual(stored[0].games,rows[0].games);
 assert.deepEqual(prepareChanges(m,stored,offers),[]);
 stored[0].games=[];
 assert.throws(()=>prepareChanges(m,stored,offers),/至少要有/);
 stored[0].games=['阿瓦隆','Avalon'];
 assert.throws(()=>prepareChanges(m,stored,offers),/重複/);
 selectRow(stored,stored[1],true);
 Object.assign(stored[1],{capacity:'4',order:'2'});
 applyChange(m,prepareChanges(m,stored,offers)[0],offers);
 assert.equal(m.tables[0].source,'survey');
 assert.equal(m.tables[0].surveyOverride,undefined);
 assert.deepEqual(m.tables[0].games,['風聲']);
 assert.equal(m.places.p.seat,'3');
 assert.deepEqual({people,offers},original);
});
test('the small member index excludes removed entries, backfills old names only once and pages at 40',async()=>{
 const index=new Map(),records=new Map();
 let reads=0,writes=0;
 const db={
  collection(name){
   assert.equal(name,'meetingGameTitles');
   let offset=0;
   return {doc(id){return id;},startAfter(row){offset=row.i+1;return this;},
    limit(n){assert.equal(n,40);return this;},
    get:async()=>{
     reads++;
     const docs=[...index].map(([id,v],i)=>({id,i,data:()=>v})).slice(offset,offset+40);
     return {size:docs.length,docs};
    }};
  },
  batch(){return {set(id,record){writes++;assert.deepEqual(Object.keys(record),['name']);index.set(id,record);},commit:async()=>{}};}
 };
 for(let i=0;i<43;i++)records.set(i,{name:'測試'+i,how:'介紹',tip:'私有草稿',hidden:i===2});
 records.set('h',{name:'太陽神',hidden:true});
 await syncTitles(db,records,()=>true);
 assert.equal(index.get(await coverId('太陽神')).name,'');
 const result=await indexedTitles(db,()=>true);
 assert.equal(reads,3);
 assert.ok(!result.titles.includes('太陽神')&&!result.titles.includes('測試2'));
 assert.ok(result.titles.includes('測試42')&&result.overrides.has(identify('測試42').id));
 await syncTitles(db,records,()=>true);
 assert.equal(writes,44);
});
