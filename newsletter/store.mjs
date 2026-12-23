import {PART,MAX_PARTS,validId,original,resolveIssue,mergeIssues,pad} from './catalog.mjs?v=ed2';

const server={source:'server'};
const stamp=()=>firebase.firestore.FieldValue.serverTimestamp();
const editions=db=>db.collection('clubNewsletters');
const files=db=>db.collection('clubNewsletterFiles');
const conflict='此期已被其他幹部修改或刪除，請重新整理後再操作。';
const incomplete='電子報尚未完整載入，請重新整理後再試。';

export async function issues(db){
  // Read only the compact index (covers and metadata), never the PDF parts.
  const list=editions(db).limit(20);
  const rows=[];
  for(;;){
    const snap=await (rows.length?list.startAfter(rows.at(-1)):list).get(server);
    rows.push(...snap.docs);
    if(snap.size<20)return mergeIssues(rows);
  }
}

export async function issue(db,id){
  if(!validId(id))return null;
  return resolveIssue(id,(await editions(db).doc(id).get(server)).data());
}

export async function checksum(bytes){
  const result=await crypto.subtle.digest('SHA-256',bytes);
  return Array.from(new Uint8Array(result),n=>n.toString(16).padStart(2,'0')).join('');
}

export async function download(db,item,active,progress){
  const count=Math.ceil(item.size/PART);
  if(!item.file||count<1||count>MAX_PARTS)throw Error(incomplete);
  const source=files(db).doc(item.file).collection('parts');
  const bytes=new Uint8Array(item.size);
  // Bound data in memory during Firestore's base64 transport on phones.
  for(let i=0;i<count;i+=5){
    if(!active())return null;
    const length=Math.min(5,count-i);
    const list=await source.orderBy(firebase.firestore.FieldPath.documentId()).startAt(pad(i)).limit(length).get(server);
    if(list.size!==length)throw Error(incomplete);
    for(const [k,doc] of list.docs.entries()){
      const part=doc.data().data.toUint8Array(),offset=PART*(i+k);
      if(doc.id!==pad(i+k)||part.length!==Math.min(PART,item.size-offset))throw Error(incomplete);
      bytes.set(part,offset);
    }
    if(active())progress?.(Math.round((i+length)/count*100));
  }
  if(await checksum(bytes)!==item.digest)throw Error(incomplete);
  return new Blob([bytes],{type:'application/pdf'});
}

export function publication(db,user,active){
  const assertStaff=()=>{
    if(!active()||!window.BGCEnrollment.staff(user.uid)||firebase.auth().currentUser?.uid!==user.uid)
      throw Error('權限或帳號已變更，請重新登入。');
  };
  // Allocate a fresh file per replacement. Old readers never see partially
  // written bytes. A final transaction switches both grants and the listing.
  async function stage(file,id,pdf,progress){
    const count=Math.ceil(pdf.bytes.length/PART);
    if(count<1||count>MAX_PARTS)throw Error('檔案超過上架大小限制。');
    assertStaff();
    await file.set({issue:id,owner:user.uid,createdAt:stamp(),state:'pending',chunks:count,size:pdf.bytes.length});
    for(let i=0;i<count;i+=5){
      assertStaff();
      const batch=db.batch();
      for(let n=i;n<Math.min(count,i+5);n++){
        const bytes=pdf.bytes.subarray(n*PART,(n+1)*PART);
        batch.set(file.collection('parts').doc(pad(n)),{data:firebase.firestore.Blob.fromUint8Array(bytes)});
      }
      await batch.commit();
      progress?.('正在上傳 PDF　'+Math.round(Math.min(count,i+5)/count*100)+'%');
    }
  }
  async function clean(file){
    assertStaff();
    const state=await db.runTransaction(async tx=>{
      const data=(await tx.get(file)).data();
      if(data?.state==='pending')tx.update(file,{state:'retired'});
      return data;
    });
    // A lost response to a successful publication must never undo it.
    if(!state||state.state==='live')return;
    for(let i=0;i<state.chunks;i+=6){
      assertStaff();
      const batch=db.batch();
      for(let n=i;n<Math.min(i+6,state.chunks);n++)batch.delete(file.collection('parts').doc(pad(n)));
      await batch.commit();
    }
    await file.delete();
  }
  async function change(before,info,pdf,progress){
    assertStaff();
    const ref=before?editions(db).doc(before.id):editions(db).doc();
    const file=pdf?files(db).doc():null;
    if(!before&&(!pdf||!info))throw Error('請先選擇電子報 PDF。');
    const rev=(before?.rev||0)+1;
    try{
      if(file)await stage(file,ref.id,pdf,progress);
      assertStaff();
      progress?.(info?'正在更新電子報…':'正在刪除電子報…');
      await db.runTransaction(async tx=>{
        const latest=(await tx.get(ref)).data();
        assertStaff();
        if(latest?.removed||(latest?.rev||0)!==rev-1||(!latest&&before&&!original(ref.id)))throw Error(conflict);
        const old=resolveIssue(ref.id,latest);
        const common={rev,updatedAt:stamp()};
        if(info){
          const source=pdf?{file:file.id,digest:pdf.digest,size:pdf.bytes.length,pages:pdf.pages,cover:pdf.cover}:
            {file:old.file,digest:old.digest||'',size:old.file?old.size:original(ref.id).legacySize,
              pages:old.pages,cover:old.file?old.cover:''};
          if(file)tx.update(file,{state:'live'});
          tx.set(ref,{...info,...source,...common});
        }else if(original(ref.id)){
          tx.set(ref,{...common,removed:true});
        }else tx.delete(ref);
        if(old?.file&&(pdf||!info))tx.update(files(db).doc(old.file),{state:'retired'});
      });
    }catch(error){
      if(file)await clean(file).catch(()=>{});
      throw error;
    }
    let pending=false;
    if(before?.file&&(pdf||!info)){
      progress?.('正在清理舊檔…');
      try{await clean(files(db).doc(before.file));}catch{pending=true;}
    }
    return {id:ref.id,pending};
  }
  // Interrupted uploads and obsolete versions are never listed for readers.
  async function leftovers(){
    assertStaff();
    const list=await files(db).where('state','in',['pending','retired']).limit(20).get(server);
    return list.docs.filter(d=>d.data().state==='retired'||d.data().createdAt.toMillis()<Date.now()-86400000);
  }
  return {change,leftovers,clean};
}
