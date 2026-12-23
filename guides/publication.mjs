// Keep a single compact notice per article. Only its first publication queues a phone alert.
export function publishNotice(db,batch,id,guide,by){
 const at=guide.forumNotifiedAt||firebase.firestore.FieldValue.serverTimestamp();
 batch.set(db.collection('clubForumPosts').doc(id),{authorUid:guide.authorUid,title:guide.title,at});
 if(!guide.forumNotifiedAt){
  batch.set(db.collection('clubMeetingJobs').doc('forum-'+id),{kind:'forum',sid:id,by,due:at});
 }
 return at;
}
export function writeGuide(db,batch,ref,data,old){
 if(!old&&data.status==='published'){
  data={...data,forumNotifiedAt:publishNotice(db,batch,ref.id,data,data.authorUid)};
 }else if(old?.forumNotifiedAt&&old.status==='published'&&data.status==='pending'){
  batch.delete(db.collection('clubForumPosts').doc(ref.id));
 }
 if(old)batch.update(ref,data);else batch.set(ref,data);
}
export async function savePlain(db,ref,data,old){
 const batch=db.batch();
 writeGuide(db,batch,ref,data,old);
 await batch.commit();
}
