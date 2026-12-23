import {newsScope, watchTotals} from './discussion.mjs?v=eng1';
import {readStats} from './archive-stats.mjs?v=rows1';

// Both directories use the same source as the article itself. Only subscribe
// to visible private rows. Historic rows use server projections and counts.
export function articleCounts(user, signal) {
  const enrollment=window.BGCEnrollment;
  const current=()=>!signal.aborted && enrollment.ready(user.uid);
  const stats=new Map(), links=new Map();
  const project=firebase.app().options.projectId;

  function show(link) {
    if(!current() || !link.isConnected) return;
    const path=link.dataset.discussion;
    if(!path || stats.has(path))return;
    const set=(name, value)=>{
      if(!current() || !link.isConnected) return;
      const field=link.querySelector('[data-'+name+']');
      field.textContent=value==null?'—':String(value);
      field.title=value==null?'暫時無法取得，請稍後重新整理':'';
    };
    if(path.startsWith('news:')){
      if(!enrollment.newsActivity?.(user.uid)){
        for(const field of link.querySelectorAll('[data-likes],[data-comments]'))field.title='這篇貼文尚未開放互動';
        return;
      }
      const ref=newsScope(firebase.firestore()).collection('totals').doc(path.slice(5));
      const stop=watchTotals(ref,current,(likes,comments)=>{
        set('likes',likes);
        set('comments',comments);
      });
      stats.set(path,stop);
    }else{
      links.set(path,link);
      const request=readStats(project,user,path,signal);
      stats.set(path,request);
      for(const [name,result] of Object.entries(request)) {
        result.then(value=>{if(stats.get(path)===request)set(name,value);});
      }
    }
  }

  // An original article opened in another tab may have just been changed.
  // Only accept known paths, then retrieve the actual figures from Firestore.
  let channel;
  if('BroadcastChannel' in window) {
    try {
      channel=new BroadcastChannel('bgc-article-updated');
      channel.onmessage=({data})=>{
        const link=links.get(data);
        if(!link || !current())return;
        stats.delete(data);
        show(link);
      };
    } catch { /* Browsers without cross-tab messaging refresh on navigation. */ }
  }
  const observer='IntersectionObserver' in window && new IntersectionObserver(entries=>{
    for(const entry of entries) {
      const path=entry.target.dataset.discussion;
      if(entry.isIntersecting){
        show(entry.target);
        if(!path.startsWith('news:'))observer.unobserve(entry.target);
      }else if(stats.has(path) && path.startsWith('news:')){
        stats.get(path)();
        stats.delete(path);
      }
    }
  },{rootMargin:'180px 0px'});
  signal.addEventListener('abort',()=>{
    if(observer)observer.disconnect();
    channel?.close();
    for(const stop of stats.values())if(typeof stop==='function')stop();
    stats.clear();
    links.clear();
  },{once:true});
  return link=>observer?observer.observe(link):show(link);
}
