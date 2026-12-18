// BGG overall rank (not daily Hotness), mirrored by beefsack/bgg-ranking-historicals:
// https://github.com/beefsack/bgg-ranking-historicals/blob/18ab8f41357b4d9d74bc41316912197ef85f21b1/2026-12-17.csv
// Optional offline cross-check: node tests/meetings/bgg-ranking.mjs path/to/2026-12-17.csv
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {rankingDate,rankedGames} from '../../meetings/bgg-games.mjs';
import {identify,gameNames,filterTitles,gameTitles} from '../../meetings/library.mjs';
import {coverId} from '../../meetings/cover-store.mjs';
import {gameNames as parseSurvey} from '../../registrations/survey.mjs';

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
 25613,279537,171623,121921,410201,
 163068,155821,396790,37111,310873,310100,271055,227935,236457,42,
 40834,122515,4098,170042,146021,18602,73439,264220,203993,269385,
 43015,36218,172386,391163,163412,102680,400602,218417,144733,12493,
 205896,175640,358661,254640,196340,175155,178900,198928,325494,233371,
 189932,258779,420033,463,220877,235802,172287,400366,209418,304783,
 30549,118048,180263,132531,147020,375459,14996,161970,249259,266524,
 271324,268864,263918,77423,262712,381248,34635,271896,316377,416851,
 274364,328871,148949,364011,332686,294484,308765,146652,296151,54043,
 82222,374173,244522,283948,103885,127023,265188,2511,281259,233398,
 350184,283355,339789,233867,329082,367150,342070,314491,118,43111,
 188920,256680,227224,199561,10630,9609,242302,299659,104162,39463,
 25021,155426,434654,300531,822,128882,188,103343,31627,148228,
 17133,282524,287954,70149,454103,367220,171131,269207,385761,104006,
 215,123260,285967,150376,293014,14105,165722,7854,9209,241451,
 329839,434367,91,260605,417197,245638,188834,182631,306735,223040,
 295895,54998,295486,126042,446497,283155,351913,232832,224037,146886,
 150145,3,329500,129437,21050,19777,158600,195421,221194,232405,
 199478,192291,284189,176189,176494,19857,349067,270633,156546,156129,
 311193,274637,318977,286096,323612,169426,300322,224783,277085,555,
 297562,198994,194655,228341,421,262211,230253,400314,20551,356123,
 31481,128621,284653,9216,244271,370591,109276,331106,342810,408180,
 318184,385529,204583,2655,291572,760,206718,127060,298047,140620,
 333255,411567,246784,350316,27708,50,144344,305096,27833,384213,
 46213,257499,223321,350933,172,276182,332800,357873,92828,424981,
 108745,239188,139976,111341,160477,354934,5,146508,308119,397385,
 311988,129622,63888,379078,319966,295374,66589,155068,271601,176734,
 345972,302723,425549,219650,234277,24181,260180,97207,2653,47,
 54,436126,38453,184921,209685,202426,136888,143693,301880,22545,
 227789,245655,163967,155873,371330,336382,154203,336986,54138,334986,
 424219,40692,181279,318084,368173,422541,93260,246192,342900,187617,
 188866,48726,21241,285192,247367,368305,304420,334590,59294,203420,
 274638,456440,172081,552,297030,25292,372,345584,219513,404431,
 39856,172818,357563,193037,77130,40354,176920,128271,59959,318182,
 351040,70919,140934,155987,319910,303057,45315,386368,367498,8217,
 315767,13122,171,90137,245934,246684,181304,440540,318243,367041,
 199042,335764,119890,195539,365258,290484,146439,379629,37046,41114,
 385610,206480,352515,269210,422732,284742,25554,24480,177478,244711,
 381297,286751,15987,163745,260428,39683,322708,9217,250458,234487,
 315610,92415,316412,194594,192458,343905,70323,222509,234,236191,
 258210,198773,128671,356033,420087,101721,256226,298069,503,328565,
 31594,21348,380619,34219,406652,215311,33160,220,292375,138161,
 150,371433,166669,325635,293141,307002,151347,1,265736,144592,
 338834,11,295564,355093,262543,18833,359438,71,156858,353288,
 383607,229220,66188,100901,27162,415776,251658,182134,12942,158899,
 17392,170771,154809,186751,161614,54625,144189,55670,192153,62222,
 204305,124708,293296,256952,205398,242705,216600,353545,283393,264241,
 11170,40765,269144,175095,290359,63628,96913,36932,478,121,
 66362,176396,239942,43570,180974,215341,243,15062,79828,194607,
 98778,20437,256730,290236,340466,169427,270844,5404,21790,387866,
 274960,336794,6249,420498,136063,162082,348450,226522,157969,13,
 137408,233312,150658,193042,25417,83330,318009,266830,117959,341945,
 191862,444481,240196,84419,17226,434906,284435,105134,142379,156009,
 245654,307305,712,9674,232414,144797,218074,197376,170624,153938,
 177639,28023,31730,196326,18,296237,91312,31999,97786,252328,
 62227,133473,262215,172308,245961,432,181530,447243,183251,128996,
 170561,146791
];
// Existing games and related editions. Ranks 31 and 100 are reissues of
// two titles already selected in this import (21 and 33). Distinct games
// such as Uprising, Duel, Asia or Mission Deep Sea keep their own entries.
// #548 groups multiple products under one game system, with no single box.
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
 [134,'architects'], // Architects of the West Kingdom
 [147,'dominion'], // Dominion
 [150,'patchwork'], // Patchwork
 [155,'bgg-233078'], // Twilight Imperium: Third Edition
 [159,'justone'], // Just One
 [162,'codenames'], // Codenames
 [174,'dominion'], // Dominion: Second Edition
 [176,'pandemic'], // Pandemic
 [192,'stone'], // Stone Age
 [194,'wonders'], // 7 Wonders (Second Edition)
 [231,'bgg-115746'], // War of the Ring
 [240,'carcassonne'], // Carcassonne
 [241,'avalon'], // The Resistance: Avalon
 [245,'splendor'], // Splendor
 [264,'ticket'], // Ticket to Ride
 [269,'camel'], // Camel Up (Second Edition)
 [284,'codenames-duet'], // Codenames: Duet
 [302,'bgg-77423'], // The Lord of the Rings: The Card Game – Revised Core Set
 [314,'loveletter'], // Love Letter
 [316,'bgg-127023'], // Kemet: Blood and Sand
 [326,'galaxy-trucker'], // Galaxy Trucker
 [327,'bgg-183394'], // Viticulture
 [332,'bgg-284378'], // Kanban: Driver's Edition
 [377,'loveletter'], // Love Letter
 [409,'bgg-2651'], // Power Grid Deluxe: Europe/North America
 [422,'bgg-332800'], // Summoner Wars: Master Set
 [446,'dixit'], // Dixit
 [472,'mysterium'], // Mysterium
 [498,'bgg-257499'], // Arkham Horror
 [512,'tokyo'], // King of Tokyo
 [517,'codenames-pictures'], // Codenames: Pictures
 [528,'bgg-54998'], // Cyclades: Legendary Edition
 [532,'bgg-233398'], // Endeavor
 [538,'bgg-8217'], // San Juan (Second Edition)
 [540,'tokyo'], // King of Tokyo: Dark Edition
 [547,'bohnanza'], // Bohnanza
 [548,null], // Unmatched Game System
 [580,'citadels'], // Citadels
 [587,'bgg-299659'], // Clash of Cultures
 [594,'citadels'], // Citadels
 [595,'bgg-283355'], // Dune
 [606,'hanabi'], // Hanabi
 [617,'galaxy-trucker'], // Galaxy Trucker (Second Edition)
 [625,'catan'], // Catan
 [630,'bgg-146439'], // BattleLore
 [631,'mansions'], // Mansions of Madness
 [635,'bgg-146886'], // La Granja: Deluxe Master Set
 [640,'bgg-104162'], // Descent: Journeys in the Dark
 [655,'camel'], // Camel Up
 [659,'loveletter'], // Love Letter: Premium Edition
 [665,'bgg-103885'], // Star Wars: X-Wing (Second Edition)
 [671,'nimmt'], // Take 5
]);
assert.equal(rankingDate,'2026-12-17');
const index=new Map(rankedGames.map(g=>[g.rank,g]));
assert.equal(rankedGames.length,600);
assert.equal(index.size,600);
assert.equal(new Set(rankedIds).size,677);
assert.equal(rankedIds.length-skip.size,index.size);
assert.equal(gameNames.length,657);
assert.equal(new Set(await Promise.all(gameNames.map(coverId))).size,657);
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
  if(skip.get(rank)===null){
   assert.equal(rank,548);
   assert.ok(!game&&!identify('Unmatched Game System').cover);
   continue;
  }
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
 assert.deepEqual(parseSurvey('花磚物語；'+game.english+'；風聲'),['花磚物語',game.english,'風聲']);
 assert.deepEqual(parseSurvey(game.name),[game.name]);
 assert.equal(identify(game.name+' BGG:3.1').id,game.id);
 assert.ok(filterTitles(gameNames,game.english).includes(game.name));
}
assert.equal(knownIds.size,657);
// An alias accepted by the guide must survive the survey's auto-splitting.
for(const {id,names} of gameTitles)for(const title of names){
 assert.deepEqual(parseSurvey(title),[title],title);
 assert.equal(identify('《'+title+'》 BGG:3.1').id,id,title);
}
const added=rankedGames.filter(g=>g.rank>125);
assert.equal(added.length,500);
for(const field of ['how','tip','bgg','rank'])assert.equal(new Set(added.map(g=>g[field])).size,500,field);
assert.equal(identify('Codenames: Duet').id,'codenames-duet');
for(const game of [added[0],added[250],added.at(-1)]){
 assert.deepEqual(filterTitles(gameNames,'BGG #'+game.bgg),[game.name]);
}
console.log('通過 BGG '+rankingDate+' 綜合排名'+(csv?'原始 CSV 比對':'快照檢查')+'。本批核對第 126～677 名，略過 52 筆，新增 500 款。657 組共用封面識別碼均不重複。');
