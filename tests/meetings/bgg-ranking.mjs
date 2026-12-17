// BGG overall rank (not daily Hotness), mirrored by beefsack/bgg-ranking-historicals:
// https://github.com/beefsack/bgg-ranking-historicals/blob/18ab8f41357b4d9d74bc41316912197ef85f21b1/2026-12-17.csv
// Optional offline cross-check: node tests/meetings/bgg-ranking.mjs path/to/2026-12-17.csv
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {rankingDate,rankedGames} from '../../meetings/bgg-games.mjs';
import {identify,gameNames,filterTitles,gameTitles} from '../../meetings/library.mjs';
import {coverId} from '../../meetings/cover-store.mjs';

const rankedIds=[
 224517,342942,161936,174430,397598,316554,233078,115746,167791,187645,
 162886,291457,220308,418059,338960,84876,12333,421006,182028,295770,
 193738,28720,246900,173346,167355,177736,169786,266507,312484,124361,
 341169,373106,205637,237182,164928,120677,192135,251247,96848,266192,
 321608,284378,436217,365717,521,390092,183394,199792,324856,366013,
 414317,285774,247763,175914,253344,256960,383179,3076,184267,314040,
 367966,240980,185343,295947,102794,31260,251661,182874,231733,170216,
 161533,371942,380607,337627,221107,2651,126163,216132,255984,205059,
 413246,244521,266810,35677,124742,200680,125153,164153,366161,322289,
 332772,276025,277659,28143,209010,391137,55690,284083,157354,359609,
 230802,93,256916,159675,359871,201808,356080,110327,72125,364073,
 191189,291453,12,229853,317985,225694,62219,68448,429293,217372,
 25613,279537,171623,121921,410201
];
// Existing games and related editions. Ranks 31 and 100 are reissues of
// two titles already selected in this import (21 and 33). Distinct games
// such as Uprising, Duel, Asia or Mission Deep Sea keep their own entries.
const skip=new Map([
 [1,'brass'], // Brass: Birmingham
 [2,'ark'], // Ark Nova
 [6,'dune'], // Dune: Imperium
 [9,'mars'], // Terraforming Mars
 [14,'seti-search-for-extraterrestrial-intelligence'], // SETI: Search for Extraterrestrial Intelligence
 [16,'burgundy'], // The Castles of Burgundy
 [19,'through-the-ages-a-new-story-of-civilization'], // Through the Ages: A New Story of Civilization
 [24,'duel'], // 7 Wonders Duel
 [29,'lost-ruins-of-arnak'], // Lost Ruins of Arnak
 [31,'bgg-193738'], // Great Western Trail: Second Edition
 [34,'root'], // Root
 [40,'wingspan'], // Wingspan
 [48,'everdell'], // Everdell
 [50,'heat'], // Heat: Pedal to the Metal
 [58,'puerto-rico'], // Puerto Rico
 [64,'cascade'], // Cascadia
 [66,'agricola'], // Agricola
 [80,'mansions'], // Mansions of Madness: Second Edition
 [82,'quacks'], // Quacks
 [86,'agricola'], // Agricola (Revised Edition)
 [98,'crew'], // The Crew: The Quest for Planet Nine
 [100,'bgg-205637'], // Arkham Horror: The Card Game (Revised Core Set)
 [101,'azul'], // Azul
 [118,'wonders'], // 7 Wonders
 [121,'through-the-ages-a-new-story-of-civilization'], // Through the Ages: A Story of Civilization
]);
assert.equal(rankingDate,'2026-12-17');
const index=new Map(rankedGames.map(g=>[g.rank,g]));
assert.equal(rankedGames.length,100);
assert.equal(index.size,100);
assert.equal(new Set(rankedIds).size,125);
assert.equal(rankedIds.length-skip.size,index.size);
assert.equal(gameNames.length,157);
assert.equal(new Set(await Promise.all(gameNames.map(coverId))).size,157);
const knownIds=new Set(gameTitles.map(g=>g.id).filter(id=>!id.startsWith('bgg-')));
assert.equal(knownIds.size,57);
const csv=process.argv[2]?readFileSync(process.argv[2],'utf8').split(/\r?\n/):null;
if(csv)assert.match(csv[0],/^ID,Name,Year,Rank,/);
for(let i=0;i<rankedIds.length;i++){
 const id=rankedIds[i],rank=i+1,game=index.get(rank);
 let source;
 if(csv){
  const row=csv[rank].match(/^(\d+),("(?:[^"]|"")*"|[^,]*),(\d{4}),(\d+),/);
  assert.ok(row,'Malformed rank '+rank);
  assert.equal(Number(row[1]),id);
  assert.equal(Number(row[4]),rank);
  source={english:row[2].replace(/^"|"$/g,'').replaceAll('""','"'),year:Number(row[3])};
 }
 if(skip.has(rank)){
  assert.ok(!game&&knownIds.has(skip.get(rank)),'Unverified skip #'+rank);
  if(source)assert.equal(identify(source.english).id,skip.get(rank));
  continue;
 }
 assert.equal(game.bgg,id,'BGG #'+rank);
 if(source){
  assert.equal(game.english,source.english);
  assert.equal(game.year,source.year);
 }
 assert.ok(!knownIds.has(game.id)&&game.id==='bgg-'+id);
 knownIds.add(game.id);
 assert.match(game.name,/\p{Script=Han}/u);
 assert.ok(game.how.length>=25&&game.tip.length>=20&&game.genre,game.name);
 assert.equal(identify(game.name).bgg,id);
 assert.equal(identify(game.english).bgg,id);
 assert.ok(filterTitles(gameNames,game.english).includes(game.name));
}
assert.equal(knownIds.size,157);
console.log('通過 BGG '+rankingDate+' 綜合排名'+(csv?'原始 CSV 比對':'快照檢查')+'。前 125 筆略過 25 筆，新增 100 款，157 組共用封面識別碼均不重複。');
