import {articleInfo,newsMeta} from '../site-notices/articles.mjs?v=20261218r';
import {replaceOriginals,originals} from './originals.mjs';
import {newsStore} from './store.mjs';
import {el,link,card} from './views.mjs?v=20261218r';
import {rotation} from './rotation.mjs?v=20261218r';

export function staffHome(db,user){
  const original=document.querySelector('#homeCarousel,#carousel');
  const articles=location.pathname==='/example/';
  const anchor=original||document.querySelector('main h1.page-title,main h1');
  if(!anchor||(!articles&&!original))return ()=>{};
  const store=newsStore(db,user);
  const area=el('section','press press-feed');
  const styles=el('link');
  styles.rel='stylesheet';styles.href='/news/press.css';document.head.append(styles);
  const holder=original?.nextElementSibling;
  const empty=holder?.matches('.home-empty')?holder:null;
  const previous=original?.hidden,blank=empty?.hidden;
  let live=true,slider,restore;
  const allowed=()=>live&&window.BGCEnrollment?.staff(user.uid)&&firebase.auth().currentUser?.uid===user.uid;
  async function render(){
    const {rows}=await store.page(true,null,articles?8:4);
    if(!allowed())return;
    if(rows.some(r=>originals.has(r.id))||rows.length>=4)restore=replaceOriginals();
    if(rows.length){
      const header=el('div','press-row press-between'),grid=el('div','press-grid');
      header.append(el('h2','','社團新訊'),link('查看全部 →','/news/'));
      grid.append(...rows.map(card));area.append(header,grid);
      if(articles)(anchor.closest('header')||anchor).after(area);
      else (empty||anchor).after(area);
    }
    if(!original)return;
    const config=await store.settings();
    if(!allowed()||!config)return;
    const memo=new Map(rows.map(r=>['news:'+r.id,newsMeta(r.id,r)]));
    const lookup=articleInfo(db);
    const slides=await Promise.all(config.items.slice(0,6).map(async key=>[key,memo.get(key)||await lookup(key)]));
    if(!allowed())return;
    slider=rotation(slides.filter(([,meta])=>meta));
    original.hidden=true;
    if(empty)empty.hidden=true;
    original.before(slider.box);
  }
  render().catch(()=>{ /* Keep the original page available if Firestore is offline. */ });
  return ()=>{
    live=false;restore?.();area.remove();slider?.stop();styles.remove();
    if(original)original.hidden=previous;
    if(empty)empty.hidden=blank;
  };
}
