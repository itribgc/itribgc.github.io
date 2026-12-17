import {discover} from '/meetings/lookup.mjs';
const msg=document.querySelector('pre');
if(location.origin!=='http://127.0.0.1:8271')throw Error('僅限本機測試');
for(const title of ['Abalone','Chess']){
 try{
  const card=await discover(title);
  if(card.cover||card.credit)throw Error('外部查詢不應回傳圖片');
  msg.textContent+='\n'+title+' / '+JSON.stringify({how:card.how?.length,tip:card.tip?.length});
 }catch(err){msg.textContent+='\n'+err.message;}
}
msg.textContent+='\n查核完畢';
