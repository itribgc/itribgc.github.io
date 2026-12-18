import {gift} from './starters.mjs?v=20261218r';
import {CATALOG,THEMES} from '../admin/member-space-next/catalog.mjs';
import {ART_META} from '../admin/member-space-next/asset-meta.mjs';

export const slots={avatar:'頭像',banner:'小屋背景',title:'稱號'};
export const stock=CATALOG.filter(p=>p.group==='public').map(p=>({...p,active:true,themeName:THEMES[p.theme].name}));
export const defaults={avatar:'p-avatar-0',banner:'p-banner-0',title:'p-title-0',bio:''};
export const awards={welcome:'首次入住小屋',post:'首篇審核通過的文章',comment:'首次留言'};
export const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const money=n=>n.toLocaleString('zh-TW');
const faces=[[.76,.20],[.59,.29],[.67,.14],[.68,.15],[.54,.25],[.70,.15],[.65,.17],[.71,.18],[.70,.12],[.70,.22],[.57,.12],[.65,.12]];

export function art(item){
  if(!item)return '';
  const swatch=gift(item.id);
  if(swatch?.color)return `<span class="nw-art" role="img" aria-label="${esc(swatch.name)}" style="background-color:${swatch.color}"></span>`;
  if(item.src && (item.id.startsWith('starter-')||item.id==='admin-nightwarden'))return `<img class="nw-art" src="${esc(item.src)}" alt="${esc(item.name)}" width="256" height="256" loading="lazy">`;
  if(item.slot==='title')return `<span class="nw-medal">✦ ${esc(item.name)}</span>`;
  if(item.theme===undefined){
    return `<img class="nw-art" data-art="${esc(item.id)}" alt="${esc(item.name)}">`;
  }
  const i=item.theme,banner=item.slot==='banner';
  const file=banner?'profile-banners.png':'portraits-'+['a','b','c'][Math.floor(i/4)]+'.png';
  const [w,h]=ART_META[file],cw=w/(banner?3:2),ch=h/(banner?4:2);
  let x=(i%(banner?3:2))*cw,y=(banner?Math.floor(i/3):Math.floor(i%4/2))*ch;
  const side=ch*.62,[fx,fy]=faces[i];
  if(!banner){
    x+=Math.max(0,Math.min(cw-side,cw*fx-side/2));
    y+=Math.max(0,Math.min(ch-side,ch*fy-side*.38));
  }
  return `<svg class="nw-art" viewBox="${x} ${y} ${banner?cw:side} ${banner?ch:side}" role="img" aria-label="${esc(item.name)}" preserveAspectRatio="xMidYMid slice"><image href="/admin/member-space-next/assets/${file}" width="${w}" height="${h}"/></svg>`;
}

export function artLoader(db){
  const cache=new Map();
  const io=new IntersectionObserver(entries=>{
    for(const {target,isIntersecting} of entries)if(isIntersecting){
      io.unobserve(target);
      const id=target.dataset.art;
      if(!cache.has(id)){
        const p=db.collection('nightItems').doc(id).collection('art').doc('main').get({source:'server'}).then(d=>{
          const jpeg=d.data()?.jpeg;
          if(!jpeg?.startsWith('data:image/jpeg;base64,/9j/'))throw Error('圖片格式不正確');
          return jpeg;
        });
        cache.set(id,p);
      }
      cache.get(id).then(jpeg=>{if(target.isConnected)target.src=jpeg;}).catch(()=>{
        cache.delete(id);target.alt='圖片載入失敗';
      });
    }
  },{rootMargin:'120px'});
  return {scan(node){node.querySelectorAll('img[data-art]').forEach(img=>io.observe(img));},
    clear(){io.disconnect();cache.clear();}};
}

export async function compress(file,slot){
  if(!file?.size||file.size>10*1024*1024||!['image/jpeg','image/webp','image/png'].includes(file.type))
    throw Error('請選擇 10 MB 以內的 JPG、PNG 或 WebP 圖片。');
  const image=new Image(),url=URL.createObjectURL(file);
  try{
    image.src=url;
    await image.decode();
    const ratio=slot==='banner'?4:1;
    const w=Math.min(image.naturalWidth,image.naturalHeight*ratio),h=w/ratio;
    const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');
    for(const width of (ratio===1?[320,256,192]:[1440,1200,960,720])){
      canvas.width=width;canvas.height=width/ratio;
      ctx.fillStyle='#fbf5e6';ctx.fillRect(0,0,width,width/ratio);
      ctx.drawImage(image,(image.naturalWidth-w)/2,(image.naturalHeight-h)/2,w,h,0,0,width,width/ratio);
      const data=canvas.toDataURL('image/jpeg',.84);
      if(data.length<=180000)return data;
    }
    throw Error('縮圖仍過大，請改用較簡單的圖片。');
  }finally{URL.revokeObjectURL(url);}
}
