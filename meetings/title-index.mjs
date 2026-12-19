import {choices,listedNames as gameNames,identify} from './library.mjs?v=stock3';
import {coverId} from './cover-store.mjs?v=stock3';

// Only custom titles and overrides need a Firestore row. An empty name hides
// the built-in entry by its existing cover hash without revealing a removed
// title. The staff-only library, descriptions and guides stay inaccessible.
export const titleCollection='meetingGameTitles';
export async function readTitleIndex(db,active){
 const names=new Map();
 let cursor;
 do{
  if(!active())return names;
  const ref=db.collection(titleCollection);
  const page=await (cursor?ref.startAfter(cursor):ref).limit(40).get({source:'server'});
  for(const doc of page.docs){
   const {name}=doc.data();
   if(typeof name==='string'&&name.length<=200&&(!name||await coverId(name)===doc.id))names.set(doc.id,name);
  }
  cursor=page.size===40?page.docs.at(-1):null;
 }while(cursor);
 return names;
}
export async function indexedTitles(db,active){
 const index=await readTitleIndex(db,active);
 let visible=gameNames;
 if(Array.from(index.values()).includes('')){
  const ids=await Promise.all(gameNames.map(coverId));
  visible=gameNames.filter((name,i)=>index.get(ids[i])!=='');
 }
 return {titles:choices([...visible,...index.values()]),overrides:new Set([...index.values()].filter(Boolean).map(n=>identify(n).id))};
}

// Backfill pre-index games from a staff read. Check against the source again
// in Rules, so a stale tab cannot publish a removed or renamed game.
export async function syncTitles(db,records,active){
 if(!records.size||!active())return;
 const current=await readTitleIndex(db,active),updates=[];
 for(const game of records.values()){
  const id=await coverId(game.name),name=game.hidden?'':game.name;
  if(current.get(id)!==name)updates.push({id,name});
 }
 while(updates.length&&active()){
  const batch=db.batch();
  for(const {id,name} of updates.splice(0,8))batch.set(db.collection(titleCollection).doc(id),{name});
  await batch.commit();
 }
}
