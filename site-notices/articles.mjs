const validId=s=>typeof s==='string' && /^[A-Za-z0-9_-]{1,128}$/.test(s);
export function threadLink(path,id) {
  if(!validId(id) || typeof path!=='string')return null;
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
  return {title:String(data.title||'社員文章').slice(0,80),cover:safeCover(data.coverImage),href:'/guides/post/?id='+id};
}
function canonical(path) {
  try{return decodeURI(path).normalize('NFC').replace(/\/$/,'');}catch{return '';}
}
let posts;
export function articleInfo(db) {
  // One request per visible guide on demand. Keep private guide results per signed-in view.
  const links=new Map();
  return async path=>{
    if(!threadLink(path,'safe'))return null;
    if(path.startsWith('guide:')) {
      const id=path.slice(6);
      const record=links.get(id);
      if(record && Date.now()-record.start<60000)return record.promise;
      const promise=db.collection('guides').doc(id).get({source:'server'})
        .then(row=>guideMeta(id,row.data())).catch(()=>null);
      links.set(id,{start:Date.now(),promise});
      if(links.size>30)links.delete(links.keys().next().value);
      return promise;
    }
    posts??=fetch('/site-notices/posts.json',{credentials:'omit'}).then(r=>{
      if(!r.ok)throw Error();
      return r.json();
    }).then(rows=>new Map(rows.map(row=>[canonical(row.path),{title:row.title,cover:safeCover(row.cover),href:row.path}])))
      .catch(()=>{posts=null;return new Map();});
    return (await posts).get(canonical(path))||null;
  };
}
export function showCover(parent,src) {
  if(!src)return;
  const image=new Image();
  image.alt='';image.referrerPolicy='no-referrer';image.decoding='async';
  image.onload=()=>{if(parent.isConnected){parent.prepend(image);parent.classList.add('has-cover');}};
  image.src=src;
}
