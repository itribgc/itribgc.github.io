import {bytes,MAX_HTML,MAX_COVER} from './store.mjs';

const formats=new Set(['P','DIV','BR','B','STRONG','I','EM','U','S','STRIKE','H2','H3','BLOCKQUOTE','OL','UL','LI','A','SPAN','HR','PRE','CODE','TABLE','THEAD','TBODY','TFOOT','TR','TH','TD']);
const skip=new Set(['SCRIPT','NOSCRIPT','TEMPLATE','STYLE','OBJECT','IFRAME','FORM','BUTTON','INPUT','TEXTAREA','VIDEO','AUDIO','SVG','MATH','HEAD','LINK','META']);
const encoded=/^data:image\/(?:webp|jpeg|png|gif);base64,[A-Za-z0-9+/]+=*$/;
const tooLarge='圖片過大，請先把原圖縮小後再加入。';
export const MAX_IMAGES=30;
// Only the original club assets and their compressed archive copies are trusted.
const archiveImage=/^\/assets\/img\/(?:(?:blog\/(?:city-treasure|Orientation|demon_king_challenge)|site_img|news-archive)\/[\w-]+|city_treasure_hunt|Orientation|site_user_guide)\.(?:png|jpg|jpeg|webp)$/i;
const inArchive=img=>/^\/assets\/img\/news-archive\/[\w-]+\.webp$/.test(img.getAttribute('src')||'');
export const sizeLabel=n=>Math.ceil(n/1024)+' KB';
export function cleanLink(href){
  if(typeof href!=='string'||!href.trim()||/[\x00-\x1f\\]/.test(href))return '';
  const s=href.trim();
  if(s==='/')return '/';
  if(!/^(?:https:\/\/|\/[^/])/i.test(s))return '';
  try{
    const url=new URL(s,location.origin);
    if(url.username||url.password||url.pathname.startsWith('//'))return '';
    return url.origin===location.origin?url.pathname+url.search+url.hash:url.protocol==='https:'?url.href:'';
  }catch{return '';}
}

// The source is parsed only in an inert template. Rebuild the supported DOM
// with fresh nodes both before saving and before any stored text is displayed.
export function cleanBody(source){
  let input=source;
  if(typeof source==='string'){
    const template=document.createElement('template');
    template.innerHTML=source;
    input=template.content;
  }
  const out=document.createElement('div');
  let lost=0,visited=0;
  function copy(node,parent,depth){
    if(++visited>30000||depth>48)throw Error('文件格式過於複雜，請改貼純文字後再排版。');
    if(node.nodeType===3){parent.append(node.nodeValue);return;}
    if(node.nodeType!==1||node.namespaceURI!=='http://www.w3.org/1999/xhtml'||skip.has(node.tagName))return;
    const tag=node.tagName==='H1'?'H2':node.tagName;
    if(tag==='IMG'){
      const src=node.getAttribute('src')||'';
      const local=archiveImage.test(src);
      if(!local&&!encoded.test(src)){lost++;return;}
      const img=document.createElement('img');
      if(local)img.loading='lazy';
      img.src=src;
      img.alt=(node.getAttribute('alt')||'').trim().slice(0,90);
      parent.append(img);return;
    }
    let next=parent;
    if(formats.has(tag)){
      const el=document.createElement(tag.toLowerCase());
      if(tag==='A'){
        const href=cleanLink(node.getAttribute('href'));
        if(href){el.href=href;el.rel='noopener noreferrer';}
      }
      const style=node.style;
      if(tag==='SPAN'){
        if(/^(bold|[6-9]00)$/.test(style.fontWeight))el.style.fontWeight='bold';
        if(style.fontStyle==='italic')el.style.fontStyle='italic';
        if(style.textDecorationLine==='underline')el.style.textDecoration='underline';
      }
      const alignment=style?.textAlign||node.getAttribute('align');
      if(['left','center','right'].includes(alignment))el.style.textAlign=alignment;
      if((tag!=='SPAN'||el.hasAttribute('style'))&&(tag!=='A'||el.hasAttribute('href'))){
        parent.append(el);next=el;
      }
    }
    for(const child of node.childNodes)copy(child,next,depth+1);
    if(tag==='FIGURE')parent.append(document.createElement('br'));
  }
  for(const child of input.childNodes)copy(child,out,0);
  return {out,lost};
}
async function decode(src){
  const img=new Image();
  img.src=src;
  try{await img.decode();}catch{throw Error('無法開啟這張圖片，請改用 JPG、PNG 或 WebP。');}
  if(!img.naturalWidth||!img.naturalHeight||img.naturalWidth*img.naturalHeight>48000000)throw Error(tooLarge);
  return img;
}
async function compress(src,maxSide,limit){
  const img=await decode(src);
  const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');
  if(!ctx)throw Error('瀏覽器目前無法壓縮圖片，請重新開啟頁面。');
  let scale=Math.min(1,maxSide/Math.max(img.naturalWidth,img.naturalHeight));
  try{
    for(let pass=0;pass<10;pass++){
      canvas.width=Math.max(1,Math.round(img.naturalWidth*scale));
      canvas.height=Math.max(1,Math.round(img.naturalHeight*scale));
      ctx.imageSmoothingQuality='high';
      ctx.drawImage(img,0,0,canvas.width,canvas.height);
      const quality=Math.max(.6,.82-.05*pass);
      let encoded=canvas.toDataURL('image/webp',quality);
      if(!encoded.startsWith('data:image/webp;')){
        ctx.globalCompositeOperation='destination-over';
        ctx.fillStyle='#ffffff';ctx.fillRect(0,0,canvas.width,canvas.height);
        encoded=canvas.toDataURL('image/jpeg',quality);
      }
      if(!encoded.startsWith('data:image/'))throw Error(tooLarge);
      if(encoded.length<=limit)return encoded;
      scale*=Math.min(.87,Math.max(.58,Math.sqrt(limit/encoded.length)));
      await new Promise(resolve=>setTimeout(resolve,0));
    }
  }finally{canvas.width=canvas.height=1;}
  throw Error(tooLarge);
}

export async function photo(file){
  if(!/^image\/(?:jpeg|png|webp|gif|bmp|avif|heic|heif)$/i.test(file.type))throw Error('請使用 JPG、PNG、WebP 或手機照片。');
  if(file.size>24*1024*1024)throw Error(tooLarge);
  const tmp=URL.createObjectURL(file);
  try{return await compress(tmp,1440,230000);}finally{URL.revokeObjectURL(tmp);}
}
export async function pasteBody(raw){
  const {out,lost}=cleanBody(raw);
  const images=[...out.querySelectorAll('img')];
  if(images.length>MAX_IMAGES)throw Error('單篇最多放入 '+MAX_IMAGES+' 張圖片。');
  for(const img of images)img.src=await compress(img.src,1440,230000);
  return {out,lost};
}

export async function prepareStory(title,summary,editor,progress=()=>{}){
  const {out,lost}=cleanBody(editor);
  if(lost)throw Error('有圖片無法儲存，請刪除外部圖片並重新貼上原圖。');
  const images=[...out.querySelectorAll('img')],first=images[0];
  // Static archive WebPs are already optimized at import. All new images
  // are compressed on insertion and repacked into the final byte budget.
  const photos=images.filter(img=>!inArchive(img));
  const plain=out.textContent.replace(/\s+/g,' ').trim();
  if(!title.trim())throw Error('請先填寫貼文標題。');
  if(!plain&&!first)throw Error('請寫一些內文或加入圖片。');
  if(images.length>MAX_IMAGES)throw Error('單篇最多放入 '+MAX_IMAGES+' 張圖片。');
  // A single article-wide byte budget lets text-heavy posts keep sharper photos.
  const textBytes=bytes(out.innerHTML)-photos.reduce((n,img)=>n+img.src.length,0);
  if(textBytes>160000)throw Error('文字與排版已超過 160 KB，請縮短篇幅或分篇發表。');
  let left=MAX_HTML-textBytes;
  const bySize=[...photos].sort((a,b)=>a.src.length-b.src.length);
  for(const [i,img] of bySize.entries()){
    const budget=Math.min(230000,Math.floor(left/(photos.length-i)));
    if(photos.length>5)progress('正在檢查及壓縮圖片 '+(i+1)+'／'+photos.length+'…');
    if(img.src.length>budget||!/^data:image\/(webp|jpeg);/.test(img.src)){
      img.src=await compress(img.src,1440,budget);
    }
    left-=img.src.length;
  }
  const cover=first?await compress(first.src,820,MAX_COVER):'';
  const html=out.innerHTML;
  if(bytes(html)>MAX_HTML)throw Error('請減少圖片或篇幅後再試。');
  return {title:title.trim(),summary:summary.trim()||Array.from(plain).slice(0,90).join(''),html,cover};
}
