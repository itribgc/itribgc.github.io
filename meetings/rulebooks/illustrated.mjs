import {fileName,isMatched} from './discover.mjs?v=cn12';
// Some original Chinese documents print an image path instead of an <img>.
// Bind each reader to the reviewed file, not the position of a translated page.
const files=new Map([
 ['bgg-436217','rules_zh_魔戒：命运同盟_5541.md'],
 ['bgg-184267','rules_zh_火星之上_2992.md'],
 ['bgg-256916','rules_zh_康考迪娅：维纳斯_488.md'],
 ['bgg-201808','rules_zh_噤声寻宝记_592.md'],
 ['bgg-72125','rules_zh_星蚀_1037.md'],
 ['bgg-279537','rules_zh_X行星之谜_3459.md'],
 ['bgg-310873','rules_zh_钢铁大王：卡内基_3959.md'],
 ['bgg-310100','rules_zh_复仇女神号：全面封锁_5530.md'],
 ['bgg-271055','rules_zh_幻谷征拓_3439.md'],
 ['bgg-233371','rules_zh_噤声寻宝记：太空回响_816.md'],
 ['bgg-304783','rules_zh_哈德良长城_4889.md'],
 ['bgg-180263','rules_zh_第七大陆_1168.md'],
 ['bgg-268864','rules_zh_不屈战场：诺曼底_3438.md'],
 ['bgg-364011','rules_zh_大西部开拓者：阿根廷开拓史_4255.md'],
 ['bgg-308765','rules_zh_王都布拉格_3647.md'],
 ['bgg-146652','rules_zh_传奇冲突：异形卡牌构筑游戏_3207.md'],
 ['bgg-421','rules_zh_1830：铁路与资本大鳄_3118.md'],
 ['bgg-46213','rules_zh_传情画意_754.md'],
 ['bgg-322708','rules_zh_深入绝地：黑暗传奇_4577.md']
]);
const origin='https://cunlema.cn';
// Keep the independent illustrated edition even when a traditional Chinese
// reading link has since become available for the same game.
const extraPages=new Map([
 ['bgg-201808','102_201808_clank-a-deck-building-adventure.html'],
 ['bgg-279537','116_279537_the-search-for-planet-x.html']
]);
export function alternateIllustrations(game){
 const page=extraPages.get(game.id);
 if(!page||isMatched(game)||game.text?.language!=='zh-Hant')return;
 return {...game,source:'村了嗎（社群整理）',text:{url:origin+'/rules/'+page,language:'zh-Hans',section:1}};
}
export function hasIllustrations(game){
 if(isMatched(game))return true;
 return files.has(game.id)&&game.text?.url?.startsWith(origin+'/rules/')&&
  game.text.url.split('/').pop().split('_')[1]===game.id.slice(4);
}
export function pictureURL(path){
 if(typeof path==='string')path=path.replace(/^(?:(?:https:\/\/cunlema\.cn)?\/rules\/|\.\/)/,'');
 return /^images\/[0-9a-f]{64}\.jpg$/.test(path)?origin+'/rules/'+path:null;
}
const tags=new Set('p br hr strong b i em s small sub sup code pre ol ul li table thead tbody tfoot tr td th caption details summary blockquote h1 h2 h3 h4 h5 h6 span div'.split(' '));
const omit=new Set('script style noscript base link meta svg video audio iframe embed object form input button template math canvas'.split(' '));
const element=(name,txt)=>{
 const e=document.createElement(name);
 if(txt)e.textContent=txt;
 return e;
};
function external(url,txt){
 const a=element('a',txt);
 a.href=url;a.target='_blank';a.rel='noopener noreferrer';
 return a;
}

// Parse in an inert template. Only newly created text, layout and verified
// picture links reach the live document, never source markup or active URLs.
function formatArticle(html,game){
 const template=element('template');
 template.innerHTML=html;
 const auto=isMatched(game),file=auto?game.ruleSource.file:files.get(game.id);
 const doc=[...template.content.querySelectorAll('details')].find(node=>
  fileName(node.querySelector(':scope > summary'))===file
 )?.querySelector(':scope > .doc');
 if(!doc)throw Error('source changed');
 const result=document.createDocumentFragment(),headings=[];
 let count=0;
 function picture(parent,path){
  const url=pictureURL(path);
  if(!url)return;
  const n=++count,img=element('img'),link=external(url);
  link.className='rule-picture';
  link.setAttribute('aria-label','另開第 '+n+' 張原圖');
  img.loading='lazy';img.decoding='async';img.referrerPolicy='no-referrer';
  img.alt=game.name+' 規則圖 '+n;
  img.onerror=()=>{link.textContent='圖 '+n+' 暫時無法載入，另開原圖 ↗';};
  img.src=url;
  link.append(img);parent.append(link);
 }
 function copy(node,parent){
  if(node.nodeType===Node.TEXT_NODE){
   const text=node.data.replace(/〔[图圖]：images\/xxx\.jpg〕/g,'插圖');
   let last=0;
   for(const m of text.matchAll(/〔\s*[圖图]\s*[:：]\s*(images\/[0-9a-f]{64}\.jpg)\s*〕/g)){
    parent.append(text.slice(last,m.index));
    picture(parent,m[1]);last=m.index+m[0].length;
   }
   parent.append(text.slice(last));
   return;
  }
  if(node.nodeType!==Node.ELEMENT_NODE)return;
  const tag=node.localName;
  if(omit.has(tag)||node.classList.contains('dl'))return;
  if(tag==='img'){picture(parent,node.getAttribute('src'));return;}
  const dest=tags.has(tag)?element(tag):parent;
  if(tag==='th'||tag==='td'){
   for(const attr of ['rowspan','colspan']){
    const n=Number(node.getAttribute(attr));
    if(Number.isInteger(n)&&n>1&&n<=100)dest.setAttribute(attr,n);
   }
  }
  if(tag==='ol'&&Number.isInteger(node.start))dest.start=node.start;
  if(/^h[1-3]$/.test(tag)&&node.textContent.trim())headings.push(dest);
  for(const child of node.childNodes)copy(child,dest);
  if(dest!==parent)parent.append(dest);
 }
 for(const node of doc.childNodes)copy(node,result);
 if((!auto&&!count)||!result.textContent.trim())throw Error('missing pictures');
 return {result,headings,count};
}

export function readIllustrated(shadow,game,signal){
 if(signal.aborted||!hasIllustrations(game)||shadow.getElementById('illustrated'))return;
 const trigger=shadow.activeElement;
 const modal=element('dialog'),bar=element('div'),scroll=element('div'),body=element('div');
 const controls=element('div'),toc=element('select'),state=element('p');
 const title=element('h2',game.name),url=game.text.url;
 const close=element('button','×'),original=external(url,'另開原站 ↗');
 modal.id='illustrated';modal.setAttribute('aria-labelledby','illustrated-title');
 title.id='illustrated-title';bar.className='read-head';
 close.className='icon';close.setAttribute('aria-label','關閉圖文版');close.autofocus=true;
 scroll.id='article-viewport';scroll.tabIndex=0;body.id='article-body';
 body.lang=game.text.language;
 state.setAttribute('role','status');state.className='article-status';
 controls.className='tools';controls.hidden=true;
 toc.setAttribute('aria-label','前往章節');
 const smaller=element('button','A−'),larger=element('button','A＋');
 smaller.setAttribute('aria-label','縮小文字');larger.setAttribute('aria-label','放大文字');
 let size=17;
 function resize(amount){
  size=Math.max(15,Math.min(25,size+amount));
  body.style.fontSize=size+'px';smaller.disabled=size<=15;larger.disabled=size>=25;
 }
 smaller.onclick=()=>resize(-2);
 larger.onclick=()=>resize(2);
 bar.append(title,original,close);
 controls.append(toc,smaller,larger);
 scroll.append(state,body);
 modal.append(bar,scroll,controls);
 shadow.append(modal);
 const controller=new AbortController();
 const exit=()=>{
  controller.abort();
  signal.removeEventListener('abort',exit);
  modal.close();modal.remove();
  if(trigger?.isConnected&&!signal.aborted)trigger.focus({preventScroll:true});
 };
 close.onclick=exit;
 modal.oncancel=e=>{e.preventDefault();exit();};
 signal.addEventListener('abort',exit,{once:true});
 modal.showModal();
 async function read(){
  state.textContent='正在從村了嗎載入圖文規則…';
  const timer=setTimeout(()=>controller.abort(),25000);
  try{
   const response=await fetch(url,{signal:controller.signal,mode:'cors',credentials:'omit',redirect:'error',referrerPolicy:'no-referrer'});
   if(!response.ok||response.url!==url||!response.headers.get('Content-Type')?.startsWith('text/html')||
    +response.headers.get('Content-Length')>4000000)throw Error('source unavailable');
   const html=await response.text();
   if(controller.signal.aborted||html.length>4000000)throw Error('source unavailable');
   const {result,headings,count}=formatArticle(html,game);
   state.textContent='來源　'+game.source+'　·　'+(count?count+' 張插圖，點圖可另開放大。':'文字版');
   toc.add(new Option('前往章節',''));
   for(const [i,h] of headings.entries())toc.add(new Option(h.textContent.trim().slice(0,90),i));
   toc.onchange=()=>{
    if(toc.value==='')return;
    headings[Number(toc.value)].scrollIntoView({block:'start'});
    toc.value='';scroll.focus({preventScroll:true});
   };
   toc.hidden=!headings.length;
   controls.hidden=false;
   body.append(result);
  }catch{
   if(!modal.isConnected)return;
   const retry=element('button','重新載入');
   retry.className='action';retry.onclick=()=>{exit();readIllustrated(shadow,game,signal);};
   state.replaceChildren('目前無法載入圖文規則，請稍後重試或直接閱讀原站。',element('br'),retry,'　',external(url,'另開原站 ↗'));
  }finally{clearTimeout(timer);}
 }
 read();
}
