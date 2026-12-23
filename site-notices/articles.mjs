const validId=s=>typeof s==='string' && /^[A-Za-z0-9_-]{1,128}$/.test(s);
export function threadLink(path,id) {
  if(!validId(id) || typeof path!=='string')return null;
  if(/^news:[A-Za-z0-9]{20}$/.test(path))return '/news/?id='+path.slice(5)+'#comment-'+id;
  const guide=path.startsWith('guide:') && path.slice(6);
  if(guide && validId(guide))return '/guides/post/?id='+guide+'#comment-'+id;
  if(!/^\/[^/?#\\][^?#\\]*$/.test(path) || /%2f|%5c|[\u0000-\u001f]/i.test(path))return null;
  const url=new URL(path,'https://local.invalid');
  if(url.origin!=='https://local.invalid' || !/^\/[^/]/.test(url.pathname) ||
     /^\/(?:login|change-password|admin|club-admin|pwa-test|assets|officer-center|official-chat)(?:\/|$)/.test(url.pathname))return null;
  return url.pathname+'#comment-'+id;
}

export {validId};
export function safeCover(src) {
  if(typeof src!=='string'||!src.trim())return '';
  if(/^data:image\/(?:webp|jpeg|png);base64,[a-zA-Z0-9+/=]+$/.test(src))return src;
  try {
    const url=new URL(src,location.origin);
    if(url.username||url.password||!['https:','http:'].includes(url.protocol))return '';
    if(url.protocol!=='https:' && url.origin!==location.origin)return '';
    return url.href;
  }catch{return '';}
}
export function guideMeta(id,data) {
  if(!validId(id)||data?.status!=='published')return null;
  return {title:String(data.title||'社員文章').slice(0,80),summary:String(data.summary||'').slice(0,150),cover:safeCover(data.coverImage),href:'/guides/post/?id='+id};
}
export function newsMeta(id,data){
  if(!/^[A-Za-z0-9]{20}$/.test(id)||data?.status!=='published')return null;
  return {title:String(data.title||'首頁貼文').slice(0,80),summary:String(data.summary||'').slice(0,150),
    cover:safeCover(data.cover),href:'/news/?id='+id};
}
// Use the same published-only sources for a carousel, a promotion and a notice.
export async function articlePage(db,kind,cursor=null){
  if(kind==='static'){
    const all=await homeArticles();
    return {items:Array.from(all.values(),meta=>[meta.href,meta]),next:null};
  }
  const news=kind==='news';
  const q=news?db.collection('clubNews').orderBy('publishedAt','desc'):db.collection('guides').where('status','==','published');
  const rows=await (cursor?q.startAfter(cursor):q).limit(12).get({source:'server'});
  return {items:rows.docs.map(row=>[(news?'news:':'guide:')+row.id,(news?newsMeta:guideMeta)(row.id,row.data())]).filter(([,meta])=>!!meta),
    next:rows.size===12?rows.docs.at(-1):null};
}
function canonical(path) {
  try{return decodeURI(path).normalize('NFC').replace(/\/$/,'');}catch{return '';}
}
let posts;
export function homeArticles(){
  posts??=fetch('/site-notices/posts.json',{credentials:'omit'}).then(r=>{
    if(!r.ok)throw Error();
    return r.json();
  }).then(rows=>new Map(rows.filter(row=>threadLink(row.path,"safe") && row.path.startsWith("/")).map(row=>[canonical(row.path),{title:row.title,cover:safeCover(row.cover),href:row.path}])))
    .catch(()=>{posts=null;return new Map();});
  return posts;
}
export function articleInfo(db) {
  // One request per visible guide on demand. Keep private guide results per signed-in view.
  const links=new Map();
  return async path=>{
    const news=typeof path==='string'&&/^news:[A-Za-z0-9]{20}$/.test(path);
    if(!news&&!threadLink(path,'safe'))return null;
    if(news||path.startsWith('guide:')) {
      const id=path.split(':')[1];
      const record=links.get(path);
      if(record && Date.now()-record.start<60000)return record.promise;
      const promise=db.collection(news?'clubNews':'guides').doc(id).get({source:'server'})
        .then(row=>(news?newsMeta:guideMeta)(id,row.data())).catch(()=>null);
      links.set(path,{start:Date.now(),promise});
      if(links.size>30)links.delete(links.keys().next().value);
      return promise;
    }
    return (await homeArticles()).get(canonical(path))||null;
  };
}
export function showCover(parent,src) {
  if(!src)return;
  const image=new Image();
  image.alt='';image.referrerPolicy='no-referrer';image.decoding='async';
  image.onload=()=>{if(parent.isConnected){parent.prepend(image);parent.classList.add('has-cover');}};
  image.src=src;
}
