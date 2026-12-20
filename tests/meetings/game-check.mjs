import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {identify,choices,card,guideFields,filterTitles,gameNames,gameTitles} from '../../meetings/library.mjs';
import {safeQuery,matchGame,discover} from '../../meetings/lookup.mjs';
import {boxes} from '../../meetings/photos.mjs';
import {fronts} from '../../meetings/community-art.mjs';
import {withCover} from '../../meetings/cover-store.mjs';
import {taiwanGames} from '../../meetings/taiwan-games.mjs';
import {additions} from '../../meetings/community-games.mjs';
import {renderGames} from '../../meetings/game-view.mjs';
import {coverId,isCover,createCoverStore} from '../../meetings/cover-store.mjs';
import {saveTable} from '../../meetings/model.mjs';

const base=new URL('../../meetings/',import.meta.url);
const rows=gameTitles;
const files=new Set(readdirSync(new URL('covers/',base)));
const total=files.size,hashes=new Set();
assert.equal(Object.keys(boxes).length,rows.length);
assert.equal(total,rows.length);
assert.equal(rows.length,657);
assert.equal(choices(gameNames).length,657);
for(const {id,names} of rows){
 const record=identify(names[0]);
 assert.equal(record.id,id);
 assert.ok(record.how&&record.tip);
 assert.deepEqual(choices(names),[names[0]]);
 assert.equal(record.cover,'/meetings/covers/'+id+'.webp?v='+(record.bgg?'rank1':'front1'));
 assert.ok(record.credit.author&&(record.kind.startsWith('官方盒圖')||record.rank>125&&record.kind.startsWith('外盒圖錄')));
 assert.ok(record.credit.url.startsWith('https://')&&!/wikimedia|boardgamegeek/.test(record.credit.url));
 const guide=renderGames({games:[names[0]]},[],true);
 assert.ok(guide.includes(record.cover)&&guide.includes(record.credit.url.replaceAll('&','&amp;')),id);
 if(record.bgg)assert.ok(guide.includes('https://boardgamegeek.com/boardgame/'+record.bgg)&&guide.includes(record.rankingDate));
 for(const alias of names)assert.equal(identify(alias).cover,record.cover);
 assert.ok(files.delete(id+'.webp'));
 const picture=readFileSync(new URL('covers/'+id+'.webp',base));
 assert.equal(picture.toString('ascii',8,12),'WEBP');
 assert.ok(picture.length<=(record.bgg?24000:30000));
 hashes.add(createHash("sha256").update(picture).digest("hex"));
}
assert.deepEqual([...files],[]);
assert.equal(hashes.size,total);
const extraFiles=new Set(readdirSync(new URL('box-fronts/',base)));
for(const [title,english] of additions){
 const record=identify(title);
 assert.ok(record.how&&record.tip);
 if(!Object.hasOwn(fronts,title)){
  assert.ok(!record.cover);
  continue;
 }
 const [slug,source,href]=fronts[title];
 assert.match(slug,/^[a-z0-9-]+$/);
 assert.equal(record.cover,'/meetings/box-fronts/'+slug+'.webp?v=box1');
 assert.deepEqual(record.credit,{author:source,url:href});
 assert.ok(source&&new URL(href).protocol==='https:');
 if(english)assert.equal(identify(english).cover,record.cover);
 assert.ok(extraFiles.delete(slug+'.webp'));
 const webp=readFileSync(new URL('box-fronts/'+slug+'.webp',base));
 assert.equal(webp.toString('ascii',8,12),'WEBP');
 assert.ok(webp.length>2000&&webp.length<24000,slug);
 assert.ok(renderGames({games:[title]},[],true).includes(record.cover));
 const custom='data:image/webp;base64,'+webp.toString('base64');
 const shared=withCover(card(title),new Map([[title,{image:custom}]]));
 assert.equal(shared.cover,custom);assert.ok(!shared.credit);
}
for(const {slug,title,credit} of taiwanGames){
 const record=identify(title);
 assert.equal(record.cover,'/meetings/box-fronts/'+slug+'.webp?v=tw1');
 assert.ok(extraFiles.delete(slug+'.webp'));
 const webp=readFileSync(new URL('box-fronts/'+slug+'.webp',base));
 const hash=createHash('sha256').update(webp).digest('hex');
 assert.ok(webp.length>2000&&webp.length<24000,slug);
 assert.ok(!hashes.has(hash),slug);
 hashes.add(hash);
 const page=renderGames({games:[title]},[],true);
 assert.ok(page.includes(record.cover)&&page.includes(credit.url.replaceAll('&','&amp;')),title);
 assert.ok(page.includes('data-rulebook='),title);
}
assert.deepEqual([...extraFiles],[]);
assert.equal(identify('《花磚物語》').id,'azul');
assert.equal(identify('Terraforming Mars BGG:3.2').id,'mars');
assert.equal(identify('《沙丘：帝國 - 起義》 BGG:3.1').bgg,397598);
assert.notEqual(identify('Eclipse').id,identify('星蝕第二版').id);
assert.equal(identify('Dune: Imperium - Uprising').rank,5);
assert.equal(identify('Dune: Imperium - Uprising + 擴充').cover,undefined);
assert.equal(identify('Imperium').cover,undefined);
assert.equal(identify('傳承').cover,undefined);
assert.equal(filterTitles(gameNames,'克蘇魯：死亡湮滅').length,1);
assert.equal(filterTitles(gameNames,'Clank!').length,4);
assert.equal(filterTitles(gameNames,'Pandemic Legacy').length,3);
assert.equal(filterTitles(gameNames,'   ').length,657);
assert.deepEqual(filterTitles(['星蝕2','幽港迷城'],'Eclipse'),['星蝕2']);
assert.deepEqual(filterTitles(['Eclipse','星蝕2'],'第二版'),['星蝕2']);
assert.equal(choices(['大西部之路','Great Western Trail','Great Western Trail: New Zealand']).length,2);
assert.equal(await coverId('幽港迷城'),await coverId('Gloomhaven'));
assert.equal(await coverId('幽港迷城'),createHash('sha256').update('?幽港迷城').digest('hex'));
assert.equal(identify('瘋狂詭宅＋擴充長蛇之路').baseOnly,true);
assert.equal(identify('瘋狂詭宅＋擴充長蛇之路').cover,undefined);
assert.equal(await coverId('《風聲》'),await coverId('The Message BGG:3.1'));
assert.equal(await coverId('  新的名稱  '),await coverId('新的名稱 BGG:2'));
assert.notEqual(await coverId('瘋狂詭宅＋擴充長蛇之路'),await coverId('瘋狂詭宅'));
assert.match(await coverId('A / B'),/^[0-9a-f]{64}$/);
await assert.rejects(coverId(' '));
assert.equal(isCover('data:image/svg+xml;base64,'+'A'.repeat(200)),false);
const blank=renderGames({games:['無對應盒圖的測試桌遊']},[]);
assert.ok(blank.includes('無對應盒圖的測試桌遊')&&blank.includes('class="game-art"></span>')&&!blank.includes('<img'));
assert.equal(identify('《風聲》 BGG:3.1').cover,identify('風聲－黑名單').cover);
assert.equal(identify('風聲').credit.url,'https://www.phantasia.tw/bg/home/2838');
assert.equal(identify('風聲：決密行動').cover,undefined);
assert.notEqual(identify('星杯傳說：破曉').cover,identify('星杯傳說').cover);
assert.notEqual(identify('波多黎各1897').cover,identify('波多黎各').cover);
assert.equal(identify('大搜查').cover,identify('Unlock!').cover);
assert.equal(identify('大搜查！神秘冒險').cover,undefined);
const image='data:image/webp;base64,'+readFileSync(new URL('covers/azul.webp',base)).toString('base64');
const old={name:'風聲',kind:'公開參考圖',how:'本次玩法',tip:'本次攻略',credit:{url:'https://commons.wikimedia.org/wiki/File:old.jpg'},cover:image};
assert.deepEqual(guideFields(old),{name:'風聲',how:'本次玩法',tip:'本次攻略'});
const migrated=renderGames({games:['風聲']},[old],true);
assert.ok(migrated.includes('本次玩法')&&migrated.includes('本次攻略')&&migrated.includes(identify('風聲').cover));
assert.ok(!migrated.includes('commons.wikimedia')&&!migrated.includes('base64'));
const unknown=renderGames({games:['未收錄']},[{...old,name:'未收錄'}],true);
assert.ok(unknown.includes('本次玩法')&&!unknown.includes('<img'));
const supplied=renderGames({games:['風聲']},[{...old,kind:'幹部提供封面'}],true);
assert.ok(supplied.includes(image)&&!supplied.includes('官方盒圖')&&!supplied.includes('commons.wikimedia'));
const listen=[],stop=[];
const covers=createCoverStore({collection:()=>({doc:id=>({onSnapshot(){
 listen.push(id);return ()=>stop.push(id);
}})})},()=>true,()=>{});
const settle=async()=>{
 for(let i=0;i<100&&listen.length<2;i++)await new Promise(ok=>setTimeout(ok,5));
};
covers.watch(['花磚物語','Azul','風聲','風聲']);await settle();
assert.equal(listen.length,2);
covers.watch(['Azul','The Message']);await settle();
assert.equal(listen.length,2);assert.equal(stop.length,0);
covers.watch(['Azul']);assert.equal(stop.length,1);
covers.close();assert.equal(stop.length,2);
// Imported names used to be unknown keys. Keep an older upload under the
// exact submitted alias until a shared canonical cover takes precedence.
const hashName=s=>createHash('sha256').update('?'+s).digest('hex');
const oldHash=hashName('gloomhaven');
const refHash=await coverId('幽港迷城');
const reads=[];
let primary,delay;
const legacy=createCoverStore({collection:()=>({doc:key=>({
 onSnapshot(_,emit){
  reads.push(key);
  primary=data=>emit({data:()=>data,metadata:{}});
  primary();
  return ()=>{};
 },
 async get(){
  reads.push(key);
  if(delay)await delay;
  return {data:()=>key===oldHash?{rev:2,image}:undefined};
 }
})})},()=>true,()=>{});
const waitFor=async test=>{
 for(let i=0;i<100&&!test();i++)await new Promise(ok=>setTimeout(ok,5));
 assert.ok(test());
};
legacy.watch(['幽港迷城','幽暗港灣']);
await waitFor(()=>reads.length===2);
legacy.watch(['幽港迷城','Gloomhaven BGG:3.2']);
await waitFor(()=>legacy.get('幽港迷城')?.image);
assert.deepEqual(reads,[refHash,hashName('幽暗港灣'),oldHash]);
assert.equal(legacy.get('幽港迷城').image,image);
legacy.watch(['Gloomhaven','Gloomhaven']);
const replacement='data:image/webp;base64,'+readFileSync(new URL('covers/mind.webp',base)).toString('base64');
primary({rev:1,image:replacement});
assert.equal(legacy.get('Gloomhaven').rev,1);
assert.equal(legacy.get('Gloomhaven').image,replacement);
assert.equal(reads.length,3);
legacy.close();
let release;
delay=new Promise(resolve=>{release=resolve;});
legacy.watch(['Gloomhaven']);
await waitFor(()=>reads.length===5);
primary({rev:3,image:replacement});
release();
await waitFor(()=>!legacy.get('幽港迷城').restoring);
assert.equal(legacy.get('幽港迷城').image,replacement);
legacy.watch(['幽港迷城','幽暗港灣']);
assert.equal(reads.length,5);
legacy.close();
assert.equal(identify('星杯傳說與別款桌遊').cover,undefined);
assert.deepEqual(choices(['花磚物語','Ａｚｕｌ','Azul']),['花磚物語']);
assert.equal(card('花磚物語',[{name:'花磚物語',tip:'本場補充'}]).tip,'本場補充');
const claim=value=>({mainsnak:{datavalue:{value}}});
const game={labels:{en:{value:'Just One'}},claims:{P2339:[claim('254640')],P18:[claim('Bruno Sautter.jpg')]}};
assert.equal(matchGame({a:game},'Just One'),game);
assert.equal(matchGame({a:game,b:game},'Just One'),null);
assert.equal(matchGame({a:game},'Just'),null);
// Even a matching board-game photograph must not be used as a cover.
game.claims.P18.push(claim('Just One board game.jpg'));
const requests=[],originalFetch=globalThis.fetch;
try{
 globalThis.fetch=async href=>{
  const url=new URL(href);requests.push(url.hostname);
  const data=url.searchParams.get('action')==='wbsearchentities'?{search:[{id:'Q1'}]}:{entities:{Q1:game}};
  return {ok:true,json:async()=>data};
 };
 assert.deepEqual(await discover('風聲'),{});
 assert.deepEqual(await discover('Gloomhaven'),{});
 game.labels.en.value='Test mock title';
 assert.deepEqual(await discover('Test mock title'),{});
 assert.deepEqual(requests,['www.wikidata.org','www.wikidata.org']);
}finally{globalThis.fetch=originalFetch;}
for(const s of ['a@example.com','http://example.com','要借用 社員','12345678','<script>'])assert.equal(safeQuery(s),false);
const t={id:'one',chairs:4,capacity:4,games:['花磚物語','機密代號','阿瓦隆'],holds:{},locked:[],host:''};
const m={registrationId:'one',tables:[],places:{},roster:{}};
assert.throws(()=>saveTable(m,t,['阿瓦隆']));
assert.throws(()=>saveTable(m,{...t,games:['阿瓦隆','阿瓦隆']},t.games));
saveTable(m,t,t.games);
const guide=renderGames(t,[],true);
for(const pattern of [/<img /g,/入門攻略/g,/<b>玩法/g])assert.equal(guide.match(pattern).length,3);
assert.ok(!renderGames({games:['<script>alert(1)</script>']},[],true).includes('<script>'));
console.log('通過 '+(rows.length+additions.length+taiwanGames.length)+' 款桌遊的縮圖、來源、同義名稱、誤配排除及開桌限制檢查。');
