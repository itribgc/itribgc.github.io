import {mountCarousel} from './home-carousel.mjs?v=swipe1';
import {el,link,picture,button,kind} from './views.mjs?v=20261218r';

// Show the same swipe behavior when arranging the homepage slides.
export function rotation(slides,preview=false){
  const box=el('section','press press-rotation');
  box.setAttribute('aria-label',preview?'輪播預覽':'精選文章');
  box.setAttribute('aria-roledescription','輪播');
  if(!slides.length){box.hidden=true;return {box,stop(){}};}
  const rail=el('div','press-rail'),nav=el('div','press-pins');
  for(const [i,[key,meta]] of slides.entries()){
    const a=link('',meta.href,'press-slide');
    if(preview){a.target='_blank';a.rel='noopener';}
    const body=el('div','press-caption');
    body.append(el('small','',kind(key)+'　◆　'+(i+1)+' / '+slides.length),el('h2','',meta.title));
    if(meta.summary)body.append(el('p','',meta.summary));
    a.append(picture(meta,i>0),body);rail.append(a);
    const dot=button('',null);dot.setAttribute('aria-label','切換到第 '+(i+1)+' 篇　'+meta.title);nav.append(dot);
  }
  box.append(rail);
  if(slides.length>1)box.append(nav,button('Ⅱ',null,'press-pause'));
  const dispose=mountCarousel(box,{interval:5500,paused:preview||matchMedia('(prefers-reduced-motion: reduce)').matches});
  if(slides.length===1)rail.firstElementChild.classList.add('active');
  return {box,stop(){dispose?.();box.remove();}};
}
