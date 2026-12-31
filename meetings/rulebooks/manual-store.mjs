import {coverId} from '../cover-store.mjs?v=ops1';
import {validManual} from './manual-source.mjs?v=2';
import {isWritten,validBody,validateHTML} from './written-store.mjs?v=w1';
import {validSource} from './discover.mjs?v=cn12';

// Only names of games with a published change are read on entering the library.
// Large URLs, file metadata and translated sources are read only on demand.
export function manualStore(db,active){
 const names=new Set(),cache=new Map(),index=db.collection('clubRulebookNames').doc('current');
 const books=db.collection('clubRulebooks'),texts=db.collection('clubRulebookTexts'),formats=new Map();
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
     if(!/^[a-f0-9]{64}$/.test(id)||typeof title!=='string'||!title||title.length>200)continue;
     names.add(title);
     const format=data.formats?.[id];
     if(typeof format==='string'&&/^(written|web|pdf|drive)\/(zh-Hant|zh-Hans|other)$/.test(format))formats.set(title,format);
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
     d.kind!=='auto'&&!isWritten(d)&&!validManual(d)||d.ruleSource&&!validSource(d.bgg,d.ruleSource))throw Error('invalid');
   if(!d.hidden)cache.set(name,d);
   return d;
  }catch{
   if(editing)throw Error('無法確認已收錄的規則書，請重新開啟編輯頁。');
   return {unavailable:true};
  }
 }
 // No persistent cache for rule text. The server rechecks access every time
 // a reader opens a rule, including after a role or year change.
 async function text(name,revision,editing=false){
  if(!name||!here())throw Error('請重新確認登入身分。');
  const key=await coverId(name);
  try{
   const doc=await timed(texts.doc(key).get({source:'server'}));
   if(!here())throw Error('請重新確認登入身分。');
   if(editing&&!doc.exists&&revision===undefined)return null;
   return validBody(doc.data(),revision);
  }catch(e){
   // Refresh metadata on reopen if another editor has changed the source.
   cache.delete(name);throw e;
  }
 }
 async function stage(name,hidden,fields,book,html){
  const key=await coverId(name);
  const data={name,hidden,bgg:fields.bggId||0,kind:'auto',provider:'auto',lang:'',url:''};
  if(isWritten(book)){
   for(const k of ['kind','provider','lang','url','textRev'])data[k]=book[k];
   if(html!==undefined)validateHTML(html);
  }else if(book&&book.kind!=='auto'){
   if(!validManual(book))throw Error('規則書連結格式不正確，請重新檢查。');
   for(const k of ['kind','provider','lang','url'])data[k]=book[k];
  }
  if(fields.ruleSource)data.ruleSource=fields.ruleSource;
  return tx=>{
   if(!here())throw Error('登入已變更，請重新整理。');
   const at=firebase.firestore.FieldValue.serverTimestamp();
   if(isWritten(data)&&html!==undefined)tx.set(texts.doc(key),{html,rev:data.textRev,at});
   tx.set(books.doc(key),{...data,at});
   tx.set(index,{key,names:{[key]:hidden?'':name},formats:{[key]:hidden?'':data.kind+'/'+data.lang}},{merge:true});
  };
 }
 return {names,formats,load,get,text,stage,
  changed(){ready=false;names.clear();formats.clear();cache.clear();},
  close(){live=false;names.clear();formats.clear();cache.clear();}};
}
