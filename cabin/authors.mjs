import {isWarden,regalia,visibleLook,ring} from './warden.mjs?v=armor1';
import {art,artLoader,stock} from './catalog.mjs?v=club19';
import {starter,gift,fallback} from './starters.mjs?v=20261218r';
import {validId} from '../site-notices/articles.mjs?v=20261218r';

// Server-authorized, read-only probe. Only an in-term officer has permission
// to read this empty path. A network error or a cached result never grants a ring.
export async function currentOfficer(db,uid) {
  if(!validId(uid))return false;
  if(isWarden(uid))return true;
  try{
    const proof=await db.collection('officerInsignia').doc(uid).get({source:'server'});
    return !proof.metadata.fromCache && !proof.exists;
  }catch{return false;}
}
export function authors(db,pilot){
  const byAuthor=new Map(),images=artLoader(db),products=new Map();
  const visible=new IntersectionObserver(entries=>{
    for(const {target,isIntersecting} of entries){
      if(!target.isConnected||!isIntersecting)continue;
      visible.unobserve(target);
      const uid=target.dataset.uid;
      let group=byAuthor.get(uid);
      if(!group){
        const [portrait,medal]=regalia(uid);
        group={nodes:new Set(),avatar:art(portrait||fallback(uid)),title:art(medal),officer:isWarden(uid),revision:0,stops:[]};
        byAuthor.set(uid,group);
        currentOfficer(db,uid).then(ok=>{group.officer=ok;redraw(group);});
        const observe=(collection,field)=>{
          const update=data=>{group[field]=data;show(group,uid);};
          group.stops.push(db.collection(collection).doc(uid).onSnapshot({includeMetadataChanges:true},snap=>{
            if(!snap.metadata.fromCache&&!snap.metadata.hasPendingWrites)update(snap.data());
          },()=>update(null)));
        };
        observe('memberFaces','face');
        if(pilot)observe('nightLooks','look');
      }
      group.nodes.add(target);
      render(target,group);
    }
  },{rootMargin:'100px'});
  function render(target,group){
    const isStaff=group.officer===true;
    const mark=isStaff?(isWarden(target.dataset.uid)?'網站管理員':'本屆幹部'):'';
    target.innerHTML=`<span class="club-face${isStaff?ring(target.dataset.uid):''}"${mark?' title="'+mark+'"':''}>${group.avatar}</span>${mark?'<span class="sr-only">'+mark+'</span>':''}${'faceOnly' in target.dataset?'':group.title}`;
    images.scan(target);
  }
  const redraw=group=>group.nodes.forEach(node=>render(node,group));
  function product(id,uid){
    const builtIn=regalia(uid).find(item=>item.id===id)||starter(id)||gift(id)||stock.find(p=>p.id===id);
    if(builtIn)return builtIn;
    if(!id||!validId(id)||id.startsWith('admin-'))return null;
    if(!products.has(id))products.set(id,db.collection('nightItems').doc(id).get({source:'server'})
      .then(d=>d.exists?{...d.data(),id}:null).catch(()=>null));
    return products.get(id);
  }
  async function show(group,uid){
    const revision=++group.revision;
    const look=visibleLook(uid,group.look);
    const [avatar,title]=await Promise.all([product(look.avatar,uid),product(look.title,uid)]);
    if(group.revision!==revision||byAuthor.get(uid)!==group)return;
    group.avatar=art(avatar||starter(group.face?.avatar)||fallback(uid));
    group.title=art(title);redraw(group);
  }
  return {
    add(node){visible.observe(node);},
    remove(node){
      visible.unobserve(node);
      const uid=node.dataset.uid,g=byAuthor.get(uid);
      if(!g||!g.nodes.delete(node)||g.nodes.size)return;
      // A like or reply may replace the entire comment list in the same frame.
      clearTimeout(g.timer);
      g.timer=setTimeout(()=>{
        if(!g.nodes.size&&byAuthor.get(uid)===g){g.stops.forEach(stop=>stop());byAuthor.delete(uid);}
      },1000);
    },
    clear(){
      visible.disconnect();images.clear();
      for(const group of byAuthor.values()){clearTimeout(group.timer);group.stops.forEach(stop=>stop());}
      byAuthor.clear();products.clear();
    }
  };
}
