import {identify} from './library.mjs?v=stock2';
import {coverId} from './cover-store.mjs?v=stock2';
import {catalogueMatches} from './catalog-search.mjs?v=stock2';

// An entire lending list costs one document read. No member names, prices,
// loans, inventory notes or cover data are part of this public-to-pilot view.
// Catalogue titles cannot contain semicolons. The full-width separator marks
// each item, an optional ASCII separator preserves a specific edition label.
export const stockRef=db=>db.collection('meetingClubGames').doc('current');
export const stockKey=name=>identify(name).id;
const invalid=()=>Error('社產資料格式不完整，請重新載入後再試。');
const nameOK=n=>typeof n==='string'&&n.length>0&&n.length<=200&&n.trim()===n&&!/[;；<>\p{Cc}]/u.test(n);
export function parseStock(value){
 const items=new Map();
 if(value===undefined)return {items,rev:0};
 if(!Number.isSafeInteger(value.rev)||value.rev<1||typeof value.titles!=='string'||value.titles.length>120000)throw invalid();
 if(value.titles)for(const item of value.titles.split('；')){
  const [name,label=name,extra]=item.split(';');
  if(!nameOK(name)||!nameOK(label)||extra!==undefined)throw invalid();
  const key=stockKey(name);
  if(items.has(key))throw invalid();
  items.set(key,{name,label});
 }
 return {items,rev:value.rev};
}
export function packStock(items){
 const encoded=[];
 for(const [key,{name,label}] of items){
  if(!nameOK(name)||!nameOK(label)||stockKey(name)!==key)throw invalid();
  encoded.push(name===label?name:name+';'+label);
 }
 const titles=encoded.join('；');
 if(titles.length>120000)throw Error('社產清單過長，請縮短桌遊名稱。');
 return titles;
}
export function stockMatches(items,term){
 const names=[...items.values()].map(t=>t.name);
 const key=term.normalize('NFKC').toLowerCase().replace(/\s+/g,'');
 if(!key)return names;
 const matches=catalogueMatches(names,term);
 const editions=names.filter(n=>items.get(stockKey(n)).label.normalize('NFKC').toLowerCase().replace(/\s+/g,'').includes(key));
 return [...new Set([...matches,...editions])];
}
export async function readStock(db){
 return parseStock((await stockRef(db).get({source:'server'})).data());
}
export async function checkStock(db,tx,before,items){
 const ref=stockRef(db);
 const actual=parseStock((await tx.get(ref)).data());
 if(actual.rev!==before.rev)throw Error('其他幹部已更新社產，請重新載入後再確認清單。');
 // A catalogue rename/removal can race with a new inventory selection.
 if(!items)return null;
 const titles=packStock(items);
 return ()=>tx.set(ref,{titles,rev:actual.rev+1,at:firebase.firestore.FieldValue.serverTimestamp()});
}
export async function saveStock(db,before,items,active){
 const added=await Promise.all([...items].filter(([k])=>!before.items.has(k)).map(async([,{name}])=>
   db.collection('meetingGameLibrary').doc(await coverId(name))));
 await db.runTransaction(async tx=>{
  if(!active())throw Error('請確認登入身分。');
  const write=await checkStock(db,tx,before,items);
  const games=await Promise.all(added.map(ref=>tx.get(ref)));
  if(games.some(game=>game.data()?.hidden))throw Error('有桌遊已被移除，請重新載入清單。');
  if(!active())throw Error('登入身分已變更。');
  write();
 });
}
