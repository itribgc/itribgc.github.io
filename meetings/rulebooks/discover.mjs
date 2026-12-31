import {titleForm} from './name-forms.mjs?v=1';
// This source type may link only to the public rules directory. Search locally:
// unsubmitted names, member data and Firebase credentials never leave the site.
export const directory='https://cunlema.cn/rules/';
const chineseFile=/^rules_zh_[^\/\\?#<>\u0000-\u001f]+\.md$/u;
const pageNumber=p=>Number(/^(\d+)_([1-9]\d{0,7})_[a-zA-Z0-9_-]+\.html$/.exec(p)?.[2]);
export function validSource(id,s){
 return Number.isSafeInteger(id)&&id>0&&s&&typeof s.page==='string'&&s.page.length<=220&&pageNumber(s.page)===id&&
  typeof s.file==='string'&&s.file.length<=240&&chineseFile.test(s.file)&&
  ['zh-Hant','zh-Hans'].includes(s.language)&&Number.isInteger(s.section)&&s.section>=1&&s.section<=100;
}
export function matchedGuide(bgg,s){
 if(!validSource(bgg,s))return;
 return {id:'bgg-'+bgg,source:'村了嗎',ruleSource:s,text:{url:directory+s.page,language:s.language,section:s.section}};
}
export function isMatched(game){
 const g=matchedGuide(game.bgg,game.ruleSource);
 return !!g&&game.id===g.id&&game.text?.url===g.text.url&&game.text.language===g.text.language&&game.text.section===g.text.section;
}
export function fileName(summary){
 return summary?.textContent?.trim().match(/^(rules_zh_[^\r\n]+?\.md)(?=\s|$)/u)?.[1];
}
const normalize=s=>titleForm(s.normalize('NFKC').toLowerCase().replace(/[\s.,：:!'“”’「」【】《》·－–—-]/gu,'')).replace(/游戏|游戲/g,'遊戲');
const template=html=>{
 const t=document.createElement('template');
 t.innerHTML=html;
 return t.content;
};
export function parseDirectory(html){
 const rows=[];
 for(const el of template(html).querySelectorAll('a[href^="/rules/"]')){
  const page=el.getAttribute('href').slice('/rules/'.length),id=pageNumber(page);
  if(!id||page.length>220)continue;
  const labels=['.nm','.en'].map(sel=>el.querySelector(sel)?.textContent.trim()||'').filter(Boolean);
  // The current grid uses plain links. Keep the old structured layout and
  // the complete English slug as well; never strip edition suffixes.
  if(!labels.length&&el.textContent.trim())labels.push(el.textContent.trim());
  const english=page.match(/^\d+_\d+_([a-z0-9_-]+)\.html$/i)?.[1]?.replace(/[-_]+/g,' ');
  if(english&&/[a-z]/i.test(english))labels.push(english);
  if(labels.length)rows.push({id,page,labels});
 }
 if(!rows.length)throw Error('目錄暫時無法使用。');
 return rows;
}
export function findPage(rows,number,name){
 const label=normalize(name);
 if(!number&&(!label||label.length<2||/^\d+$/.test(label)))return {};
 const matches=rows.filter(r=>number?r.id===number:r.labels.some(n=>normalize(n)===label));
 const keyed=new Map(matches.map(r=>[r.page,r]));
 if(keyed.size!==1)return {ambiguous:keyed.size>1};
 return {row:matches[0]};
}
export function documentLanguage(file,text){
 // Reject covers, reference cards, expansion guides, incomplete transcripts
 // and English-only material even if the site's file metadata says Chinese.
 if(!chineseFile.test(file)||file.length>240||
  /勘[誤误]|翻[译譯]表|速查|[扩擴][充展]|[词詞]表|[术術][语語]|[简簡][易明]|[指导導]引|[单單]人|[图圖][标標]|附[录錄]|[范範]例|[帮幫]助|[备備]忘|FAQ|promo|reference|summary|expansion|quick.?start|solo/i.test(file))return;
 const count=re=>(text.match(re)||[]).length;
 const han=count(/[\u3400-\u9fff]/gu);
 if(han<420||han<text.length*.19||count(/�/g)>5||
  !/(?:[准準][备備]|[设設]置|[设設]定|起始|[開开]始|[配组組]件|[佈布]置|[佈布]局)/.test(text)||
  !/(?:回合|行[動动]|[轮輪]到|[阶階]段|你的[轮輪]|[玩打]法|[流过過]程|[顺順]序)/.test(text)||
  !/(?:[结結]束|[获獲][胜勝]|[胜勝]利|[计計得評评]分|[赢贏]家|[赢贏]得|[终終]局|[胜勝]者)/.test(text))return;
 const hant=count(/[這遊戲為個將場後獲時條張與開圖體動選結標實數點該獎過則進塊說還擇費輪從]/g);
 const hans=count(/[这游戏为个将场后获时条张与开图体动选结标实数点该奖过则进块说还择费轮从]/g);
 if(Math.max(hant,hans)<8)return;
 return hant>hans?'zh-Hant':'zh-Hans';
}
export function findSource(row,html){
 const hits=[];
 let section=0;
 for(const d of template(html).querySelectorAll('details')){
  if(++section>100)break;
  const file=fileName(d.querySelector(':scope > summary'));
  if(!file)continue;
  const body=d.querySelector(':scope > .doc');
  if(!body)continue;
  // Some dossiers include other games or expansions. If present the
  // download path embeds the underlying BGG number as well.
  const path=d.querySelector('a[href^="/api/rules/file/"]')?.getAttribute('href');
  if(path&&[...path.matchAll(/\/\d+_(\d+)_/g)].some(m=>Number(m[1])!==row.id))continue;
  const language=documentLanguage(file,body.textContent);
  const source={file,section,language,page:row.page};
  if(validSource(row.id,source))hits.push(source);
 }
 const tw=hits.filter(x=>x.language==='zh-Hant');
 const pool=tw.length?tw:hits;
 if(pool.length!==1)return {ambiguous:pool.length>1};
 return {number:row.id,source:pool[0]};
}
async function getPage(page,signal){
 const url=directory+page;
 const r=await fetch(url,{mode:'cors',signal,credentials:'omit',redirect:'error',referrerPolicy:'no-referrer'});
 if(!r.ok||r.url!==url||!r.headers.get('content-type')?.startsWith('text/html')||
   Number(r.headers.get('content-length'))>4000000)throw Error('無法取得目錄。');
 const html=await r.text();
 if(signal.aborted||html.length>4000000)throw Error('目錄讀取中斷。');
 return html;
}
let cache,expires=0;
// Called only by a staff editor. A lookup is optional and bounded, so a
// missing Chinese translation or a slow third party never prevents saving.
export async function discover(number,name,signal){
 if(!cache||Date.now()>=expires){
  const fresh=parseDirectory(await getPage('',signal));
  if(signal.aborted)return {};
  cache=fresh;expires=Date.now()+1800000;
 }
 const hit=findPage(cache,number,name);
 if(!hit.row)return hit;
 const result=findSource(hit.row,await getPage(hit.row.page,signal));
 return {...result,titleMatch:hit.row.labels.some(label=>normalize(label)===normalize(name))};
}
