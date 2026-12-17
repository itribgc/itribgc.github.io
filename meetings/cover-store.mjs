import {identify} from './library.mjs?v=covers1';

// Stable across meetings and the known aliases of one game. No raw input,
// filename, user ID or meeting name is stored in the document or its path.
export async function coverId(name){
 const key=identify(name).id;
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
 async function subscribe(name,entry){
  const fail=()=>{
   if(!active(entry))return;
   entry.failed=true;
   entry.ready=false;
   const hadImage=!!entry.image;
   entry.image=null;
   notify(entry.key,hadImage);
  };
  try{
   const id=await coverId(name);
   if(!active(entry))return;
   entry.ref=db.collection('meetingGameCovers').doc(id);
   entry.stop=entry.ref.onSnapshot({includeMetadataChanges:true},snap=>{
    if(!active(entry)||snap.metadata.hasPendingWrites||snap.metadata.fromCache)return;
    const doc=snap.data();
    if(doc&&(!isCover(doc.image)||!Number.isSafeInteger(doc.rev)||doc.rev<1)){fail();return;}
    const rev=doc?.rev||0;
    if(entry.ready&&entry.rev>=rev)return;
    const changed=(doc?.image||null)!==(entry.image||null);
    entry.rev=rev;
    entry.image=doc?.image||null;
    entry.ready=true;
    entry.failed=false;
    notify(entry.key,changed);
   },fail);
  }catch{fail();}
 }
 function watch(names){
  const wanted=new Map();
  for(const name of names){
   if(!name)continue;
   const key=identify(name).id;
   if(key&&key!=='?')wanted.set(key,name);
  }
  for(const [key,entry] of live){
   if(!wanted.has(key)||entry.failed){entry.stop?.();live.delete(key);}
  }
  for(const [key,name] of wanted){
   if(live.has(key))continue;
   const entry={key,rev:0,ready:false};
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
   tx.set(entry.ref,{image,rev,at:firebase.firestore.FieldValue.serverTimestamp()});
  });
  if(active(entry)&&entry.rev<rev){
   Object.assign(entry,{image,rev,ready:true,failed:false});
   notify(entry.key);
  }
 }
 return {get,watch,save,close:()=>watch([])};
}
