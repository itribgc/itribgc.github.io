import {cleanBody} from '../news/content.mjs';

const bodyRef=(db,id)=>db.collection('guideRichBodies').doc(id);

// Only the detail view (or the author editing the post) fetches the pictures.
// Never send a rich post's plain-text fallback to a Markdown/HTML parser.
export async function readBody(db,id,version){
  const snap=await bodyRef(db,id).get();
  if(!snap.exists||snap.data().version!==version)throw Error('文章內容已更新，請重新整理。');
  return snap.data().html;
}
export function displayBody(host,html){
  const {out}=cleanBody(html);
  host.classList.add('press');
  out.className='press-text';
  host.replaceChildren(out);
}

export async function saveBody(db,ref,data,post,old){
  const version=(old?.richVersion||0)+1;
  const attrs={...data,richVersion:version,coverImage:data.coverImage||post.cover};
  const batch=db.batch();
  if(old)batch.update(ref,attrs);
  else batch.set(ref,attrs);
  batch.set(bodyRef(db,ref.id),{version,html:post.html,at:firebase.firestore.FieldValue.serverTimestamp()});
  await batch.commit();
}

// Keep the forum's existing author/admin delete checks, removing pictures in the same commit.
export async function deleteGuide(db,id){
  const ref=db.collection('guides').doc(id);
  await db.runTransaction(async tx=>{
    const doc=await tx.get(ref);
    if(!doc.exists)return;
    if(doc.data().richVersion)tx.delete(bodyRef(db,id));
    tx.delete(ref);
  });
}
