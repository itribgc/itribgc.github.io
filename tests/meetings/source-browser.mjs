import {discover} from '/meetings/lookup.mjs';
const msg=document.querySelector('pre');
if(location.origin!=='http://127.0.0.1:8271')throw Error('僅限本機測試');
for(const title of ['Abalone','Chess']){
 try{
  const card=await discover(title);
  msg.textContent+='\n'+title+' / '+JSON.stringify({type:card.kind,license:card.credit?.license,image:card.cover?.length,how:card.how?.length,tip:card.tip?.length});
  if(card.cover){
   const img=new Image();
   img.src=card.cover;document.body.append(img);
  }
 }catch(err){msg.textContent+='\n'+err.message;}
}
msg.textContent+='\n查核完畢';
