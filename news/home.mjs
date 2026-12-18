import {articleInfo,newsMeta} from '../site-notices/articles.mjs?v=20261218r';
import {originals,importedPath} from './originals.mjs?v=layout1';
import {newsStore} from './store.mjs';
import {el,link} from './views.mjs?v=20261218r';
import {mountCarousel} from './home-carousel.mjs?v=layout1';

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
  if(slides.length>1){
    for(const [side,text,label] of [['prev','‹','上一張'],['next','›','下一張']]){
      const button=el('button','home-carousel-btn '+side,text);
      button.type='button';button.setAttribute('aria-label',label);root.append(button);
    }
    root.append(dots);
  }
  mountCarousel(root);
}

function fillArchive(main,rows,more,undo){
  const groups=new Map(),anchor=main.querySelector('h2[id^="y-"], ul.related-posts');
  const active=new Set(rows.filter(row=>row.rev===1).map(row=>originals.get(row.id)));
  for(const list of main.querySelectorAll('ul.related-posts')){
    const year=list.previousElementSibling;
    if(!year?.id.startsWith('y-'))continue;
    groups.set(year.id.slice(2),list);
    for(const a of list.querySelectorAll('li>a[href]')){
      if(a.origin!==location.origin||!importedPath(a.pathname)||active.has(a.pathname))continue;
      const item=a.closest('li'),marker=document.createComment('article');
      item.replaceWith(marker);undo.push(()=>marker.replaceWith(item));
    }
  }
  const format=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Taipei',day:'2-digit',month:'short'});
  for(const row of rows){
    const meta=newsMeta(row.id,row),d=row.publishedAt?.toDate?.();
    if(!meta||!d||row.rev===1&&originals.has(row.id))continue;
    const y=d.toLocaleDateString('en-US',{timeZone:'Asia/Taipei',year:'numeric'});
    let list=groups.get(y);
    if(!list){
      const year=el('h2','hr-bottom',y);year.id='y-'+y;
      list=el('ul','related-posts');
      const next=[...groups].find(([v])=>Number(v)<Number(y))?.[1].previousElementSibling;
      if(next)next.before(year,list);
      else (main.querySelector('ul.related-posts:last-of-type')||anchor||main.querySelector('header,h1')).after(year,list);
      groups.set(y,list);undo.push(()=>{year.remove();list.remove();});
    }
    const li=el('li','h4'),a=link('',meta.href,'flip-title'),time=el('time','faded fine',format.format(d));
    a.append(el('span','',meta.title));time.dateTime=d.toISOString();li.append(a,time);
    const next=[...list.children].find(n=>Date.parse(n.querySelector('time')?.dateTime)<d.getTime());
    list.insertBefore(li,next||null);undo.push(()=>li.remove());
  }
  for(const list of groups.values()){
    if(list.children.length)continue;
    const year=list.previousElementSibling;
    year.hidden=list.hidden=true;undo.push(()=>{year.hidden=list.hidden=false;});
  }
  if(more&&groups.size){
    const all=link('查看全部首頁貼文','/news/');
    main.querySelector('ul.related-posts:last-of-type')?.after(all);undo.push(()=>all.remove());
  }
}

export function staffHome(db,user){
  const main=document.querySelector('main');
  const carousel=main?.querySelector('#homeCarousel');
  const archive=location.pathname==='/example/';
  if(!main||!(archive||carousel))return ()=>{};
  let live=true;
  const store=newsStore(db,user),undo=[];
  const allowed=()=>live&&main.isConnected&&window.BGCEnrollment?.staff(user.uid)&&firebase.auth().currentUser?.uid===user.uid;
  async function render(){
    const [{rows,next},config]=await Promise.all([store.page(true,null,12),archive?null:store.settings()]);
    if(!allowed())return;
    if(archive){
      if(rows.length)fillArchive(main,rows,next,undo);
      return;
    }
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
      const section=list.closest('.home-post-section');
      const before=[...list.childNodes],hidden=section?.hidden;
      const items=[...stories,...cards.filter(a=>!importedPath(a.pathname))].slice(0,12);
      list.replaceChildren(...items);
      if(section)section.hidden=!items.length;
      undo.push(()=>{list.replaceChildren(...before);if(section)section.hidden=hidden;});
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
  render().catch(()=>{ /* The original page remains usable offline. */ });
  return ()=>{live=false;for(const restore of undo.reverse())restore();};
}
