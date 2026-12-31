// One small read for the whole catalogue. No filenames, emails or uploader UIDs.
const clips=new Map();
let owner;
export const describeTime=seconds=>Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0');
export const lessonState=key=>clips.get(key);
export function validChange(c){
 return !!c&&Number.isSafeInteger(c.rev)&&c.rev>0&&Number.isSafeInteger(c.bgg)&&c.bgg>=0&&c.bgg<=999999999&&
  typeof c.drive==='string'&&Number.isSafeInteger(c.seconds)&&
  (c.mode==='show'?/^[\w-]{20,100}$/.test(c.drive)&&c.seconds>=1&&c.seconds<=600:
    (c.mode==='hide'||c.mode==='base')&&c.drive===''&&c.seconds===0);
}
export function openLessonIndex(db,active){
 const session={};owner=session;clips.clear();
 let ready=false,pending;
 const live=()=>owner===session&&active();
 function accept(key,change){
  if(!live()||!key||!validChange(change))return false;
  const previous=clips.get(key);
  if(previous&&previous.rev>change.rev)return false;
  const {drive,mode,seconds,bgg,rev}=change;
  clips.set(key,Object.freeze({drive,mode,seconds,bgg,rev}));
  return true;
 }
 function load(){
  if(pending)return pending;
  if(ready)return Promise.resolve(true);
  if(!live())return Promise.resolve(false);
  pending=(async()=>{
   let timer;
   try{
    const snapshot=await Promise.race([
     db.collection('clubLessonIndexes').doc('current').get({source:'server'}),
     new Promise(resolve=>{timer=setTimeout(()=>resolve(null),8000);})
    ]);
    if(!snapshot||!live())return false;
    const data=snapshot.data();
    if(data&&(!data.clips||typeof data.clips!=='object'))return false;
    for(const [key,item] of Object.entries(data?.clips||{}))accept(key,item);
    ready=true;return true;
   }catch{return false;}
   finally{clearTimeout(timer);}
  })().finally(()=>{pending=null;});
  return pending;
 }
 return {load,accept,get ready(){return ready;},close(){if(owner===session){owner=null;clips.clear();}}};
}
