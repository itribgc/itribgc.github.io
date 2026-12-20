import {test} from 'node:test';
import assert from 'node:assert/strict';
import {referenceGames,recommended,gameInfo} from '../../registrations/plan-defaults.mjs';
import {duration,playerLimit} from '../../registrations/survey.mjs';
import {listedNames} from '../../meetings/library.mjs';
import {catalogueEntry} from '../../meetings/rulebooks/entry.mjs';

const lookup=(title,players)=>recommended(referenceGames([title])[0],players);
test('registration names and displayed guides use the same edition and valid form values',()=>{
 for(const name of listedNames){
  const [game]=referenceGames([name]);
  const guide=catalogueEntry(name);
  assert.equal(game?.name,name);
  assert.deepEqual([game.players,game.time],[guide.players,guide.time],name);
  const {minimum,maximum,minutes}=recommended(game);
  assert.ok(+minimum>=1&&+minimum<=playerLimit,name);
  if(maximum)assert.ok(+minimum<=+maximum&&+maximum<=playerLimit,name);
  if(minutes)assert.ok(duration(minutes),name);
 }
});
test('exact aliases work and suggestions never silently substitute an edition or typo',()=>{
 assert.deepEqual(lookup('RA 太陽神'),{minimum:'2',maximum:'5',minutes:'45～60'});
 assert.deepEqual(lookup('Azul'),{minimum:'2',maximum:'4',minutes:'30～45'});
 assert.deepEqual(lookup('疆屍塔'),{minimum:'3',maximum:'4',minutes:'60'});
 assert.equal(gameInfo('新增遊戲',{bggId:128882}).players,'5–10 人');
 assert.deepEqual(referenceGames(['阿瓦龍；待新增的遊戲','伊斯坦堡 大盒','花磚']),[]);
 assert.deepEqual(referenceGames(['阿瓦隆；Avalon','花磚物語','Azul；風聲']).map(g=>g.name),
  ['阿瓦隆','花磚物語','風聲']);
});
test('hours, per-player estimates, open ranges and non-numeric play times stay honest',()=>{
 assert.equal(lookup('帝國曙光：第四版').minutes,'240～480');
 assert.equal(lookup('阿納克遺跡').minutes,'30～120');
 assert.equal(lookup('阿納克遺跡',{minimum:'3',maximum:'3'}).minutes,'90');
 assert.equal(lookup('西洋棋').minutes,'');
 assert.equal(lookup('機密代號').maximum,'');
 assert.equal(lookup('製圖師').maximum,'');
 assert.equal(recommended({players:'1–5 人',time:'2–48 小時'}).minutes,'');
});
