import {identify,submittedTitle,listedNames as gameNames,choices,filterTitles} from './library.mjs?v=tw2';
import {checkStock} from './club-stock.mjs?v=ops1';
import {validWeight} from './difficulty.mjs?v=ops1';
import {coverId} from './cover-store.mjs?v=ops1';
import {applyChange,gameKey} from './planning.mjs?v=hosts3';
import {syncTitles,titleCollection} from './title-index.mjs?v=ops1';
import {titles} from './table-info.mjs?v=games1';

export async function registrationsForTables(db,sid){
 // A closed registration never changes. Fetch only its prospective hosts and
 // never put feedback, guest status or an unchosen plan in the public board.
 const snap=await db.collection('clubMeetingRounds').doc(sid).collection('participants')
   .where('choice','in',['主動開桌','需要時可協助']).get({source:'server'});
 return snap.docs.map(d=>{
  const {choice,plans,game,minimum,maximum,minutes,minutesMax}=d.data();
  return {uid:d.id,choice,plans,game,minimum,maximum,minutes,minutesMax};
 });
}

// Supplemental titles keep their old '?' upload keys. A key alone cannot tell
// whether a game needs creating when the officer saves a table.
export function isCustom(name){
 const item=identify(name);
 return !!item.baseOnly||(!item.title&&item.id.startsWith('?'));
}
export function gameCatalog(db){
 const collection=db.collection('meetingGameLibrary');
 // The shipped library is a static index. Only additions and overrides
 // live in Firestore. Never fetch hundreds of built-in images to search.
 let list;
 const owner=globalThis.firebase?.auth?.().currentUser?.uid;
 const active=()=>!!owner&&globalThis.firebase?.auth?.().currentUser?.uid===owner;
 function records(){
  if(!list)list=(async()=>{
   const map=new Map();
   let cursor;
   do{
    const sorted=collection.orderBy('key');
    const page=await (cursor?sorted.startAfter(cursor):sorted).limit(20).get({source:'server'});
    for(const d of page.docs){
     const data=d.data();
     if(data.name&&d.id===await coverId(data.name))map.set(gameKey(data.name),data);
    }
    cursor=page.size===20?page.docs.at(-1):null;
   }while(cursor);
   // Existing data is never overwritten. Keep custom names searchable even
   // if they came from an older version of the staff editor.
   if(active())syncTitles(db,map,active).catch(()=>console.warn('桌遊名稱同步未完成，下次開啟時將重試。'));
   return map;
  })().catch(e=>{list=null;throw e;});
  return list;
 }
 async function load(name){
  return (await records()).get(gameKey(name))||null;
 }
 async function search(q='',extra=[]){
  const set=await records();
  const available=choices([...extra,...gameNames,...[...set.values()].map(d=>d.name)])
   .filter(title=>!set.get(gameKey(title))?.hidden);
  return filterTitles(available,q);
 }
 // Stage every resource in the same transaction as its first selected table.
 // A concurrent upload must never be silently replaced by an older preview.
 async function stage(changes){
  const writes=[];
  for(const info of changes){
   const {name,original,image,rating,how,tip,hidden=false}=info;
   if(!info.saveDefault&&!image&&!rating)continue;
   const id=await coverId(name);
   if(info.saveDefault){
    const title=original?.name||name;
    // Meeting planners can change a description without erasing catalogue data.
    const fields=info.profile??original??{},profile={};
    for(const k of ['displayName','bggId','ruleSource']){
     if(Object.hasOwn(fields,k))profile[k]=fields[k];
    }
    writes.push({ref:collection.doc(id),rev:original?.rev||0,name,
      title:!original||!!original.hidden!==hidden?{id,name:hidden?'':title}:null,
      data:{name:title,key:submittedTitle(title),how,tip,hidden,...profile}});
   }
   if(image||rating){
    // One existing per-game listener supplies both the cover and its optional
    // score, even for an already-open table. Never fetch the staff catalogue at a seat.
    if(rating&&rating.value!==null&&!validWeight(rating.value))throw Error('複雜度超出範圍。');
    if(image&&rating&&image.rev!==rating.rev)throw Error('封面或複雜度已更新，請重新開啟桌遊。');
    const data={};
    if(image)data.image=image.data;
    if(rating)data.weight100=rating.value;
    writes.push({ref:db.collection('meetingGameCovers').doc(id),rev:(image||rating).rev,name,data,merge:true});
   }
  }
  if(!writes.length)return;
  return async tx=>{
   const snaps=await Promise.all(writes.map(w=>tx.get(w.ref)));
   writes.forEach(({name,rev,ref,data,merge,title},i)=>{
    if((snaps[i].data()?.rev||0)!==rev)
     throw Error('「'+name+'」的桌遊資料或封面已有更新，請重新載入後再編輯。');
    tx.set(ref,{...data,rev:rev+1,at:firebase.firestore.FieldValue.serverTimestamp()},{merge:!!merge});
    if(title)tx.set(db.collection(titleCollection).doc(title.id),{name:title.name});
   });
  };
 }
 async function save(info,active){
  const write=await stage([info]);
  if(!write)throw Error('沒有需要儲存的項目。');
  await db.runTransaction(async tx=>{
   if(!active())throw Error('請確認登入身分或重新整理。');
   const stock=info.stockChange;
   const writeStock=stock&&await checkStock(db,tx,stock.before,stock.items);
   await write(tx);
   info.writeManual?.(tx);
   writeStock?.();
  });
  list=null;
 }
 return {load,records,search,stage,save,clear:()=>{list=null;}};
}

function guide(name,custom,existing){
 const base=identify(name),result={name};
 if(existing?.kind==='幹部提供封面'&&existing.cover)Object.assign(result,{kind:existing.kind,cover:existing.cover});
 for(const k of ['how','tip'])if(custom[k]&&custom[k]!==base[k])result[k]=custom[k];
 if(result.how&&existing?.article&&existing.how===result.how)result.article=existing.article;
 return Object.keys(result).length>1?result:null;
}

// Rules verify a single changed table and a single newly seated host per
// write. Plan and size-check every step before committing the first one.
export async function prepareSteps(m,ops,offers,previous,details,catalog){
 const snapshot=structuredClone(m),staged=new Set(),steps=[];
 const cards=new Map(previous.map(c=>[c.name,c]));
 for(const op of ops){
  applyChange(snapshot,op,offers);
  const writes=[];
  let changed=false;
  for(const name of op.table?.games||[]){
   const key=gameKey(name),info=details.get(key);
   if(info&&!staged.has(key)){writes.push(info);staged.add(key);}
   let values=info;
   if(!values&&!cards.has(name)){
    const item=await catalog.load(name);
    if(item&&!item.hidden)values=item;
   }
   if(values){
    const current=cards.get(name),next=guide(name,values,current);
    if(next)cards.set(name,next);else cards.delete(name);
    if(JSON.stringify(current||null)!==JSON.stringify(next))changed=true;
   }
  }
  const used=new Set(snapshot.tables.flatMap(titles));
  for(const name of cards.keys())if(!used.has(name)){cards.delete(name);changed=true;}
  const next=changed?[...cards.values()]:undefined;
  if(next&&new TextEncoder().encode(JSON.stringify(next)).length>720000)
   throw Error('本場簡介與攻略超過容量，請縮短說明再儲存。');
  steps.push({op,cards:next,stage:await catalog.stage(writes),writes});
 }
 return steps;
}
