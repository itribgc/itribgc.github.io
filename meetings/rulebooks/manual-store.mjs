import {coverId} from '../cover-store.mjs?v=ops1';
import {validManual} from './manual-source.mjs?v=1';
import {validSource} from './discover.mjs?v=cn12';

// Only names of games with a published change are read on entering the library.
// Large URLs, file metadata and translated sources are read only on demand.
export function manualStore(db,active){
 const names=new Set(),cache=new Map(),index=db.collection('clubRulebookNames').doc('current');
 const books=db.collection('clubRulebooks');
 let live=true,ready=false,loading;
 const here=()=>live&&active();
 const timed=async pending=>{
  let timer;
  try{return await Promise.race([pending,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('timeout')),5500);})]);}
  finally{clearTimeout(timer);}
 };
 async function load(){
  if(ready)return true;
  if(!loading)loading=(async()=>{
   try{
    const data=(await timed(index.get({source:'server'}))).data();
    if(!here())return false;
    for(const [id,title] of Object.entries(data?.names||{})){
     if(/^[a-f0-9]{64}$/.test(id)&&typeof title==='string'&&title&&title.length<=200)names.add(title);
    }
    ready=true;return true;
   }catch{return false;}
   finally{loading=null;}
  })();
  return loading;
 }
 async function get(name,editing=false){
  if(!name||!here())return null;
  if(!editing&&ready&&!names.has(name))return null;
  if(!editing&&cache.has(name))return cache.get(name);
  const key=await coverId(name);
  if(!here())return null;
  try{
   const d=(await timed(books.doc(key).get({source:'server'}))).data();
   if(!here()||!d||d.hidden&&!editing)return null;
   if(d.name!==name||typeof d.hidden!=='boolean'||!Number.isSafeInteger(d.bgg)||d.bgg<0||d.bgg>99999999||
     d.kind!=='auto'&&!validManual(d)||d.ruleSource&&!validSource(d.bgg,d.ruleSource))throw Error('invalid');
   if(!d.hidden)cache.set(name,d);
   return d;
  }catch{
   if(editing)throw Error('無法確認已收錄的規則書，請重新開啟編輯頁。');
   return {unavailable:true};
  }
 }
 async function stage(name,hidden,fields,book){
  const key=await coverId(name);
  const data={name,hidden,bgg:fields.bggId||0,kind:'auto',provider:'auto',lang:'',url:''};
  if(book&&book.kind!=='auto'){
   if(!validManual(book))throw Error('規則書連結格式不正確，請重新檢查。');
   for(const k of ['kind','provider','lang','url'])data[k]=book[k];
  }
  if(fields.ruleSource)data.ruleSource=fields.ruleSource;
  return tx=>{
   if(!here())throw Error('登入已變更，請重新整理。');
   tx.set(books.doc(key),{...data,at:firebase.firestore.FieldValue.serverTimestamp()});
   tx.set(index,{key,names:{[key]:hidden?'':name}},{merge:true});
  };
 }
 return {names,load,get,stage,
  changed(){ready=false;names.clear();cache.clear();},
  close(){live=false;names.clear();cache.clear();}};
}