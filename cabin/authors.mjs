import {art,artLoader,stock} from './catalog.mjs';

export function authors(db){
  const byAuthor=new Map(), images=artLoader(db), products=new Map();
  const visible=new IntersectionObserver(entries=>{
    for(const {target,isIntersecting} of entries){
      if(!target.isConnected||!isIntersecting)continue;
      visible.unobserve(target);
      const uid=target.dataset.uid;
      let group=byAuthor.get(uid);
      if(!group){
        group={nodes:new Set(),markup:'',revision:0};
        byAuthor.set(uid,group);
        group.stop=db.collection('nightLooks').doc(uid).onSnapshot({includeMetadataChanges:true},snap=>{
          if(snap.metadata.fromCache||snap.metadata.hasPendingWrites)return;
          show(group,uid,snap.data());
        },()=>show(group,uid,null));
      }
      group.nodes.add(target);
      render(target,group.markup);
    }
  },{rootMargin:'120px'});
  function render(target,html){
    target.innerHTML=html;
    images.scan(target);
  }
  function product(id){
    const builtIn=stock.find(p=>p.id===id);
    if(builtIn)return builtIn;
    if(!products.has(id))products.set(id,db.collection('nightItems').doc(id).get({source:'server'}).then(d=>({...d.data(),id})));
    return products.get(id);
  }
  async function show(group,uid,look){
    const revision=++group.revision;
    let markup='';
    if(look){
      try{
        const [avatar,title]=await Promise.all([product(look.avatar),product(look.title)]);
        markup=`<a aria-label="查看作者小屋" href="/cabin/?uid=${encodeURIComponent(uid)}">${art(avatar)}${art(title)}</a>`;
      }catch{ /* Fall back to plain name on failed reads. */ }
    }
    if(group.revision!==revision||byAuthor.get(uid)!==group)return;
    group.markup=markup;
    for(const node of group.nodes)render(node,markup);
  }
  return {
    add(node){visible.observe(node);},
    remove(node){
      visible.unobserve(node);
      const uid=node.dataset.uid,g=byAuthor.get(uid);
      if(g&&g.nodes.delete(node)&&!g.nodes.size){g.stop();byAuthor.delete(uid);}
    },
    clear(){
      visible.disconnect();images.clear();
      for(const group of byAuthor.values())group.stop();
      byAuthor.clear();products.clear();
    }
  };
}
