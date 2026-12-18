// The feed and carousel need only small cards. Fetch the rich text and
// compressed images from the paired body document only when opening a story.
export const PAGE_SIZE=8, MAX_SLIDES=6, MAX_HTML=720000, MAX_COVER=48000;
export const validKey=id=>typeof id==='string'&&/^[a-zA-Z0-9]{20}$/.test(id);
export const storyURL=id=>'/news/?id='+id;
export const bytes=text=>new TextEncoder().encode(text).length;
export const conflict='內容已由其他幹部更新。請先保留你的修改，再從列表重新開啟最新版本。';
export const server={source:'server'};
const timestamp=()=>firebase.firestore.FieldValue.serverTimestamp();

export function readableError(e) {
  if(e.code==='permission-denied')return '未能存取內容，請確認幹部權限及登入狀態。';
  if(e.code==='unavailable')return '目前無法連線，請保留這個頁面，恢復連線後再試。';
  return e.code?'操作未完成，請稍後再試。':e.message;
}
export function newsStore(db,user){
  const cards=db.collection('clubNews'),bodies=db.collection('clubNewsBodies');
  const slots=db.collection('clubNewsSettings').doc('home');
  function active(){
    if(firebase.auth().currentUser?.uid!==user.uid||!window.BGCEnrollment?.staff(user.uid))throw Error('請重新確認登入身分。');
  }
  async function page(published=true,cursor=null,limit=PAGE_SIZE){
    active();
    // Drafts have no publishedAt field, so the published feed needs only
    // a single-field index, and editing a post does not reset its date.
    const q=cards.orderBy(published?'publishedAt':'updatedAt','desc');
    const result=await (cursor?q.startAfter(cursor):q).limit(limit).get(server);
    active();
    return {rows:result.docs.map(d=>({...d.data(),id:d.id})).filter(r=>!published||r.status==='published'),
      next:result.size===limit?result.docs.at(-1):null};
  }
  async function read(id,editing=false){
    if(!validKey(id))throw Error('找不到這篇貼文。');
    active();
    const story=await db.runTransaction(async tx=>{
      const card=(await tx.get(cards.doc(id))).data();
      if(!card||(!editing&&card.status!=='published'))throw Error('貼文尚未上架或已下架。');
      const body=(await tx.get(bodies.doc(id))).data();
      if(!body||body.rev!==card.rev)throw Error('內容版本不同，請重新載入。');
      return {...card,id,html:body.html};
    });
    active();return story;
  }
  async function save(previous,content,publish){
    active();
    const ref=previous?cards.doc(previous.id):cards.doc();
    const {title,summary,cover,html}=content;
    if(!title?.trim()||title.length>80||summary.length>150)throw Error('請填寫標題（最多 80 字），摘要最多 150 字。');
    if(!html||bytes(html)>MAX_HTML||cover.length>MAX_COVER)throw Error('貼文容量過大，請減少圖片或篇幅後再試。');
    await db.runTransaction(async tx=>{
      const old=(await tx.get(ref)).data();
      active();
      if(previous?!old||old.rev!==previous.rev:!!old)throw Error(conflict);
      const rev=(old?.rev||0)+1,updatedAt=timestamp();
      const card={title,summary,cover,rev,updatedAt,editor:user.uid,status:publish?'published':'draft'};
      if(publish)card.publishedAt=old?.publishedAt||updatedAt;
      tx.set(ref,card);
      tx.set(bodies.doc(ref.id),{html,rev,updatedAt});
    });
    return {id:ref.id,rev:(previous?.rev||0)+1,status:publish?'published':'draft'};
  }
  async function settings(){
    active();
    const doc=await slots.get(server);active();
    return doc.exists?doc.data():null;
  }
  async function setSlides(items,rev){
    if(!Array.isArray(items)||items.length>MAX_SLIDES||items.some(item=>!item)||new Set(items).size!==items.length)
      throw Error('最多選 6 篇不同的文章。');
    active();
    await db.runTransaction(async tx=>{
      const old=(await tx.get(slots)).data();
      active();
      if((old?.rev||0)!==rev)throw Error('其他幹部已更新輪播，請重新載入再調整。');
      tx.set(slots,{items:[...items],rev:rev+1,editor:user.uid,updatedAt:timestamp()});
    });
  }
  return {page,read,save,settings,setSlides};
}
