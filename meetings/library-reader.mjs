// Member reads never create a game, repair the title index, or sync a cover.
// Deletions are represented by opaque blanks in the public name index.
import {choices,listedNames,identify} from './library.mjs?v=stock3';
import {coverId} from './cover-store.mjs?v=stock3';
import {indexedTitles} from './title-index.mjs?v=stock3';
import {readStock} from './club-stock.mjs?v=stock3';

export async function readLibrary(db,active){
 const overrides=new Map();
 let stock,titles;
 try{
  stock=await readStock(db);
  if(!active())return;
  ({titles}=await indexedTitles(db,active));
  if(!active())return;
  const published=db.collection('meetingGameLibrary').where('hidden','==',false);
  let cursor;
  do{
   const page=await (cursor?published.startAfter(cursor):published).limit(20).get({source:'server'});
   if(!active())return;
   for(const doc of page.docs){
    const data=doc.data();
    if(data.hidden===false&&data.name&&doc.id===await coverId(data.name)){
     overrides.set(identify(data.name).id,data);
    }
   }
   cursor=page.size===20?page.docs.at(-1):null;
  }while(cursor&&active());
 }catch(e){
  if(e.code!=='permission-denied')throw e;
  // While the club collection is still on a limited rollout, make the
  // built-in guide usable without retrying denied reads on every search.
  overrides.clear();
  return {overrides,stock:stock||null,names:titles||choices(listedNames),local:true};
 }
 return {overrides,stock,names:choices([...titles,...Array.from(overrides.values(),d=>d.name)])};
}
