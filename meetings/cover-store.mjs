import {identify,submittedTitle} from './library.mjs?v=rank2';

import {validWeight} from './difficulty.mjs?v=weights1';

// Stable across meetings and the known aliases of one game. No raw input,
// filename, user ID or meeting name is stored in the document or its path.
// Keep the pre-import document ID for each new game's Chinese title.
const oldKey=name=>'?'+submittedTitle(name);
export function coverId(name){
 const record=identify(name);
 return digest(record.bgg?oldKey(record.title):record.id);
}
async function digest(key){
 if(!key||key==='?')throw Error('請填寫桌遊名稱。');
 const bytes=new TextEncoder().encode(key);
 const hash=await crypto.subtle.digest('SHA-256',bytes);
 return Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,'0')).join('');
}
export function isCover(value){
 return typeof value==='string'&&value.length>=64&&value.length<=24000&&
  /^data:image\/(?:webp;base64,UklGR[A-Za-z0-9+/]{6}XRUJQ|jpeg;base64,\/9j\/)[A-Za-z0-9+/]+={0,2}$/.test(value);
}
export function withCover(card,library){
 const image=library?.get(card.name)?.image;
 return image?{...card,cover:image,kind:'共用封面',credit:undefined}:card;
}

// Listen only for games displayed at this moment. Seat changes and opening
// the guide must not re-read the same cover or depend on its availability.
export function createCoverStore(db,allowed,notify){
 const live=new Map();
 const active=entry=>live.get(entry.key)===entry&&allowed();
 const get=name=>live.get(identify(name).id);
 // Only probe exact, previously unknown spellings used on this screen.
 // Keep one listener per game and read each older spelling at most once.
 // A canonical upload always wins, even if a legacy read returns later.
 async function restore(entry){
  const current=()=>active(entry)&&entry.ready&&!entry.image;
  if(entry.restoring||!current())return;
  entry.restoring=true;
  try{
   for(const key of entry.legacy){
    if(entry.checked.has(key))continue;
    entry.checked.add(key);
    const id=await digest(key);
    if(!current())return;
    const snap=await db.collection('meetingGameCovers').doc(id).get({source:'server'});
    if(!current())return;
    const data=snap.data();
    if(data&&isCover(data.image)&&Number.isSafeInteger(data.rev)&&data.rev>0){
     entry.image=data.image;
     notify(entry.key,true);
     return;
    }
   }
  }catch{
   // The built-in cover remains usable if the optional legacy read fails.
  }finally{entry.restoring=false;}
 }
 async function subscribe(name,entry){
  const fail=()=>{
   if(!active(entry))return;
   entry.failed=true;
   entry.ready=false;
   const changed=!!entry.image||!!entry.weight100;
   entry.image=null;entry.weight100=null;
   notify(entry.key,changed);
  };
  try{
   const id=await coverId(name);
   if(!active(entry))return;
   entry.ref=db.collection('meetingGameCovers').doc(id);
   entry.stop=entry.ref.onSnapshot({includeMetadataChanges:true},snap=>{
    if(!active(entry)||snap.metadata.hasPendingWrites||snap.metadata.fromCache)return;
    const doc=snap.data();
    if(doc&&(!Number.isSafeInteger(doc.rev)||doc.rev<1||
       ('image' in doc?!isCover(doc.image):!('weight100' in doc))||
       (doc.weight100!=null&&!validWeight(doc.weight100)))){fail();return;}
    const rev=doc?.rev||0;
    if(entry.ready&&entry.rev>=rev)return;
    // Weight-only edits do not invalidate an older alias's uploaded cover.
    const weight100=doc?.weight100??null;
    const image=doc?.image||entry.image||null;
    const changed=image!==(entry.image||null)||weight100!==(entry.weight100??null);
    entry.rev=rev;
    entry.image=image;
    entry.weight100=weight100;
    entry.ready=true;
    entry.failed=false;
    notify(entry.key,changed);
    if(!entry.image)restore(entry);
   },fail);
  }catch{fail();}
 }
 function watch(names){
  const wanted=new Map();
  for(const name of names){
   if(!name)continue;
   const record=identify(name),key=record.id;
   if(!key||key==='?')continue;
   if(!wanted.has(key))wanted.set(key,{name,legacy:new Set()});
   if(record.addedAlias||(record.bgg&&oldKey(name)!==oldKey(record.title)))wanted.get(key).legacy.add(oldKey(name));
  }
  for(const [key,entry] of live){
   if(!wanted.has(key)||entry.failed){entry.stop?.();live.delete(key);}
  }
  for(const [key,{name,legacy}] of wanted){
   const existing=live.get(key);
   if(existing){
    const before=existing.legacy.size;
    for(const old of legacy)existing.legacy.add(old);
    if(existing.legacy.size!==before)restore(existing);
    continue;
   }
   const entry={key,rev:0,ready:false,legacy,checked:new Set()};
   live.set(key,entry);
   subscribe(name,entry);
  }
 }
 async function save(name,image,expected){
  const entry=get(name);
  if(!entry?.ready||!active(entry))throw Error('請先連線並載入目前封面。');
  if(!isCover(image))throw Error('無法使用這張圖，請重新選擇圖片。');
  const conflict='另一位幹部剛更新了這張封面，請確認新版後再選圖。';
  const rev=expected+1;
  await db.runTransaction(async tx=>{
   const snap=await tx.get(entry.ref);
   if(!active(entry))throw Error('帳號或桌遊已切換，請重新選圖。');
   if((snap.data()?.rev||0)!==expected)throw Error(conflict);
   tx.set(entry.ref,{image,rev,at:firebase.firestore.FieldValue.serverTimestamp()},{merge:true});
  });
  if(active(entry)&&entry.rev<rev){
   Object.assign(entry,{image,rev,ready:true,failed:false});
   notify(entry.key);
  }
 }
 return {get,watch,save,close:()=>watch([])};
}
