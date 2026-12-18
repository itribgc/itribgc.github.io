// A forum byline is the club ID, never the name supplied by an identity
// provider or a historical post. Fetch only authors of the current results.
export function publicId(uid,profile){
  if(uid&&uid===globalThis.BGCMemberLabPolicy?.ADMIN_UID)return '管理員';
  const id=typeof profile?.displayName==='string'?profile.displayName.trim():'';
  return profile?.displayNameConfirmed!==false&&id!==uid&&id&&id.length<=20&&!/[<>\\@【】\r\n]/.test(id)?id:'';
}
const idCache=new Map();
let forReader='';
globalThis.addEventListener?.('bgc-profile-updated',()=>idCache.clear());
export async function forumIds(db,authors){
  const reader=firebase.auth().currentUser?.uid;
  if(reader!==forReader){idCache.clear();forReader=reader;}
  const names=new Map();
  if(!reader)return names;
  const uids=Array.from(new Set(authors.filter(id=>typeof id==='string'&&/^[a-zA-Z0-9_-]{1,128}$/.test(id))));
  const now=Date.now(),pending=[];
  for(const uid of uids){
    if(uid===globalThis.BGCMemberLabPolicy?.ADMIN_UID){names.set(uid,'管理員');continue;}
    if(now-(idCache.get(uid)?.time||0)>120000)pending.push(uid);
  }
  for(let i=0;i<pending.length;i+=10){
    const batch=pending.slice(i,i+10);
    const read=db.collection('users').where(firebase.firestore.FieldPath.documentId(),'in',batch)
      .get({source:'server'}).then(result=>new Map(result.docs.map(doc=>[doc.id,publicId(doc.id,doc.data())])))
      .catch(()=>new Map());
    for(const uid of batch)idCache.set(uid,{time:now,read:read.then(ids=>ids.get(uid)||'社員')});
  }
  await Promise.all(uids.map(async uid=>{
    if(!names.has(uid))names.set(uid,await idCache.get(uid)?.read||'社員');
  }));
  return firebase.auth().currentUser?.uid===reader?names:new Map();
}
