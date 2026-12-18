import {storyURL} from './store.mjs';
import {newsMeta} from '../site-notices/articles.mjs?v=20261218r';

export function el(tag,cls='',text=''){
  const item=document.createElement(tag);
  if(cls)item.className=cls;
  if(text)item.textContent=text;
  return item;
}
export function link(label,href,cls=''){
  const a=el('a','no-push-state '+cls,label);a.href=href;return a;
}
export function button(label,action,cls=''){
  const b=el('button',cls,label);
  b.type='button';b.onclick=action;return b;
}
export function date(ts) {
  return ts?.toDate?.().toLocaleDateString('zh-TW',{timeZone:'Asia/Taipei',month:'2-digit',day:'2-digit',year:'numeric'})||'';
}
export const kind=path=>path.startsWith('guide:')?'社員論壇':path.startsWith('news:')?'首頁貼文':'首頁文章';
export function picture(meta,lazy=true){
  const frame=el('span','press-art');
  frame.setAttribute('aria-hidden','true');
  if(meta?.cover){
    const img=new Image();img.alt='';img.decoding='async';img.referrerPolicy='no-referrer';
    if(lazy)img.loading='lazy';
    img.onerror=()=>img.remove();img.src=meta.cover;frame.append(img);
  }
  return frame;
}
export function card(row){
  const box=link('',storyURL(row.id),'press-card');
  const body=el('div','press-card-info');
  body.append(el('small','press-date',date(row.publishedAt)),el('h3','',row.title));
  if(row.summary)body.append(el('p','',row.summary));
  box.append(picture(newsMeta(row.id,row)),body);return box;
}
export function story(row,cleanBody,preview=false){
  const article=el('article','press-story');
  const stamp=preview?'貼文預覽':date(row.publishedAt);
  article.append(el('small','press-date','守夜人桌遊社　◆　'+stamp),el('h2','',row.title));
  const {out}=cleanBody(row.html);out.className='press-text';
  for(const img of out.querySelectorAll('img'))img.decoding='async';
  article.append(out);return article;
}
