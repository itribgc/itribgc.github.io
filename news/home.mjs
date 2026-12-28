import {articleInfo,newsMeta} from '../site-notices/articles.mjs?v=20261218r';
import {originals,importedPath} from './originals.mjs?v=layout1';
import {newsStore} from './store.mjs';
import {el,link} from './views.mjs?v=20261218r';
import {mountCarousel} from './home-carousel.mjs?v=d1';
import {mountSections} from './home-sections.mjs?v=d1';
import {mountHomeLift} from './home-lift.mjs?v=glow1';
import {mountHomeReturn} from './home-return.mjs?v=d2';

// The public HTML remains the original post list. Install the preview only
// after the current session's staff check, then discard it on role changes.
export function home(db,user,staff){
  const main=document.querySelector('main');
  if(!main||!staff||!user?.uid||firebase.auth().currentUser?.uid!==user.uid||
     !window.BGCEnrollment?.ready(user.uid)||!window.BGCEnrollment.staff(user.uid))return ()=>{};
  const template=main.querySelector('template[data-home-preview]');
  const heading=main.querySelector('.home-post-section > .home-post-section-title');
  const list=main.querySelector('.home-post-list');
  if(!template||!heading||!list)return staffHome(db,user);
  const content=template.content.cloneNode(true);
  const title=content.querySelector('.home-heading'),hub=content.querySelector('[data-home-hub]');
  const extra=[...list.querySelectorAll(':scope > .home-post-card')].slice(4);
  for(const card of extra)card.remove();
  heading.replaceWith(title);
  template.after(hub);
  const effects=mountHomeReturn(list,hub,title,main.querySelector('#homeCarousel'));
  const stopPosts=staffHome(db,user,effects.settled);
  const stopSections=mountSections(hub,db,user,staff);
  const stopLift=mountHomeLift(list,hub,main.querySelector('#homeCarousel'));
  return ()=>{
    effects.stop();
    stopLift();
    stopSections?.();
    stopPosts();
    hub.remove();
    title.replaceWith(heading);
    list.append(...extra);
  };
}

function storyLink(meta,slide=false){
  const a=link('',meta.href,slide?'':'home-post-card');
  a.setAttribute('aria-label',meta.title);
  if(meta.cover){
    const img=el('img',slide?'':'home-post-card-img');
    img.alt=meta.title;
    if(!slide)img.loading='lazy';
    img.src=meta.cover;a.append(img);
  }
  const kind=slide?'home-carousel-':'home-post-card-';
  const body=el('div',kind+(slide?'overlay':'body'));
  body.append(el(slide?'h2':'h3',kind+'title',meta.title));
  if(meta.summary)body.append(el('p',kind+'desc',meta.summary.length>90?meta.summary.slice(0,87)+'…':meta.summary));
  a.append(body);
  return a;
}

function fillCarousel(root,slides){
  const track=el('div','home-carousel-track'),dots=el('div','home-carousel-dots');
  slides.forEach((meta,i)=>{
    const slide=el('div','home-carousel-slide'+(i?'':' active'));
    slide.append(storyLink(meta,true));track.append(slide);
    const dot=el('button','home-carousel-dot'+(i?'':' active'));
    dot.type='button';dot.dataset.index=i;
    dot.setAttribute('aria-label','切換到第 '+(i+1)+' 張');dots.append(dot);
  });
  root.replaceChildren(track);
  root.hidden=!slides.length;
  if(slides.length>1)root.append(dots);
  mountCarousel(root);
}

export function staffHome(db,user,settled=()=>{}){
  const main=document.querySelector('main');
  const carousel=main?.querySelector('#homeCarousel');
  if(!carousel)return ()=>{};
  let live=true;
  const store=newsStore(db,user),undo=[];
  const allowed=()=>live&&main.isConnected&&window.BGCEnrollment?.staff(user.uid)&&firebase.auth().currentUser?.uid===user.uid;
  async function render(){
    const [{rows},config]=await Promise.all([store.page(true,null,4),store.settings()]);
    if(!allowed())return;
    // Update only the contents of the original Hydejack blocks. The old
    // imported cards already have the correct full-size assets and URLs.
    const list=main.querySelector('.home-post-list');
    const cards=[...(list?.querySelectorAll('a.home-post-card')||[])];
    const existing=new Map(cards.map(a=>[a.pathname,a]));
    const memo=new Map();
    const stories=[];
    for(const row of rows){
      const meta=newsMeta(row.id,row);
      if(!meta)continue;
      const old=row.rev===1&&existing.get(originals.get(row.id));
      if(old){
        meta.cover=old.querySelector('img')?.getAttribute('src')||meta.cover;
        meta.href=old.pathname;
      }
      memo.set('news:'+row.id,meta);
      stories.push(old||storyLink(meta));
    }
    if(list&&(config||stories.length)){
      const before=[...list.childNodes];
      const items=[...stories,...cards.filter(a=>!importedPath(a.pathname))].slice(0,4);
      list.replaceChildren(...items);
      if(!items.length)list.append(el('p','home-quiet','目前沒有新文章。'));
      undo.push(()=>list.replaceChildren(...before));
    }
    if(!config)return;
    const lookup=articleInfo(db);
    const slides=await Promise.all(config.items.slice(0,6).map(key=>memo.get(key)||lookup(key)));
    if(!allowed()||!carousel.isConnected)return;
    const before=[...carousel.childNodes],hidden=carousel.hidden;
    const empty=main.querySelector('.home-empty'),blank=empty?.hidden;
    if(empty)empty.hidden=true;
    fillCarousel(carousel,slides.filter(Boolean));
    undo.push(()=>{
      carousel.replaceChildren(...before);carousel.hidden=hidden;
      if(empty)empty.hidden=blank;
      mountCarousel(carousel);
    });
  }
  render().catch(()=>{ /* The original page remains usable offline. */ }).finally(()=>{if(live)settled();});
  return ()=>{live=false;for(const restore of undo.reverse())restore();};
}
