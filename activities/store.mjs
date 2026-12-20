import {open,placement} from './model.mjs?v=post2';

const server={source:'server'};
const read=doc=>doc.exists?{...doc.data(),id:doc.id}:null;
const stamp=()=>firebase.firestore.FieldValue.serverTimestamp();
const requireState=(ok,msg)=>{if(!ok)throw Error(msg);};
const conflict='資料已在其他視窗更新，請返回清單重新開啟。';

export function surveys(db,user) {
  const forms=db.collection('clubSurveys');
  const byId=id=>forms.doc(id);
  const mine=id=>byId(id).collection('responses').doc(user.uid);
  const names=new Map();
  const guard=()=>requireState(firebase.auth().currentUser?.uid===user.uid,'登入帳號已變動，請重新整理。');

  // Look up only people who answered this survey. Never trust a name sent with an answer.
  async function identify(uid){
    const field=async(col,key)=>{
      const value=(await db.collection(col).doc(uid).get(server)).data()?.[key];
      return typeof value==='string'?value.trim():'';
    };
    const [answer,nickname]=await Promise.all([
      field('memberNames','realName').then(value=>value||field('pilotMemberPoints','realName')),
      field('users','displayName')
    ]);
    return answer&&nickname&&answer!==nickname?answer+'（'+nickname+'）':answer||nickname||'未設定名稱';
  }
  function name(uid){
    if(!names.has(uid))names.set(uid,identify(uid).catch(err=>{names.delete(uid);throw err;}));
    return names.get(uid);
  }
  return {
    async list(cursor=null){
      guard();
      let query=forms.orderBy('updatedAt','desc').limit(20);
      if(cursor)query=query.startAfter(cursor);
      const batch=await query.get(server);
      const items=batch.docs.map(read);
      return {items,cursor:items.length===20?batch.docs.at(-1):null};
    },
    posted(channel,show,failed){
      guard();
      requireState(['onHome','onForum'].includes(channel),'不支援的發布位置。');
      // No answer documents or private names are needed for a posting.
      return forms.where('status','==','open').where(channel,'==',true)
        .onSnapshot({includeMetadataChanges:true},snap=>{
          if(snap.metadata.fromCache||snap.metadata.hasPendingWrites)return;
          show(snap.docs.map(read).filter(s=>open(s)&&s[channel]===true)
            .sort((a,b)=>b.updatedAt.toMillis()-a.updatedAt.toMillis()));
        },failed);
    },
    async move(old,places){
      guard();
      const ref=byId(old.id),selection=placement(places);
      await db.runTransaction(async tx=>{
        const now=read(await tx.get(ref));
        guard();
        requireState(now&&open(now)&&now.version===old.version,conflict);
        tx.update(ref,{...selection,version:now.version+1,updatedAt:stamp(),updatedBy:user.uid});
      });
    },
    async one(id){
      guard();
      const row=read(await byId(id).get(server));
      requireState(row,'找不到這份調查。');
      return row;
    },
    async own(id){
      guard();
      return read(await mine(id).get(server));
    },
    async save(old,fields,publish){
      guard();
      const ref=old?byId(old.id):forms.doc();
      const data={...fields,status:publish?'open':'draft',updatedAt:stamp(),updatedBy:user.uid,version:(old?.version||0)+1};
      await db.runTransaction(async tx=>{
        const current=read(await tx.get(ref));
        guard();
        if(old){
          requireState(current?.status==='draft'&&current.version===old.version,conflict);
          tx.update(ref,data);
        }else{
          requireState(!current,conflict);
          tx.set(ref,{...data,createdBy:user.uid,createdAt:stamp()});
        }
      });
      return ref.id;
    },
    async close(old){
      guard();
      const ref=byId(old.id);
      await db.runTransaction(async tx=>{
        const current=read(await tx.get(ref));
        guard();
        requireState(current?.status==='open'&&current.version===old.version,conflict);
        tx.update(ref,{status:'closed',version:current.version+1,updatedAt:stamp(),updatedBy:user.uid});
      });
    },
    async submit(form,old,answer){
      guard();
      const ref=mine(form.id);
      await db.runTransaction(async tx=>{
        const [survey,latest]=await Promise.all([tx.get(byId(form.id)),tx.get(ref)]);
        const current=read(survey),previous=read(latest);
        guard();
        requireState(current&&open(current),'調查已截止，沒有送出這次修改。');
        requireState(current.version===form.version&&previous?.version===old?.version,conflict);
        const data={...answer,version:(old?.version||0)+1,updatedAt:stamp()};
        if(old)tx.update(ref,data);
        else tx.set(ref,{...data,createdAt:stamp()});
      });
    },
    watch(id,show,failed){
      return byId(id).onSnapshot({includeMetadataChanges:true},doc=>{
        if(!doc.metadata.fromCache&&!doc.metadata.hasPendingWrites)show(read(doc));
      },failed);
    },
    results(id,show,failed){
      let sequence=0;
      const stop=byId(id).collection('responses').orderBy('updatedAt','desc')
        .onSnapshot({includeMetadataChanges:true},async snap=>{
          if(snap.metadata.fromCache||snap.metadata.hasPendingWrites)return;
          const rev=++sequence;
          try{
            const rows=await Promise.all(snap.docs.map(async doc=>({...read(doc),name:await name(doc.id)})));
            if(rev===sequence)show(rows);
          }catch(e){if(rev===sequence)failed(e);}
        },err=>{sequence++;failed(err);});
      return ()=>{sequence++;stop();};
    }
  };
}
