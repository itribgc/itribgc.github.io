// Runs only after staff select a title. A public lookup never receives the
// registration, ID, notes, user name, club credentials or authenticated URL.
import {identify,licenseUrl,normalizeTitle} from './library.mjs?v=covers1';
import {thumbnail} from './table-info.mjs?v=games1';

export function safeQuery(title){
  return title.length>=2 && title.length<=90 &&
    /^[\p{L}\p{M}\p{N}][\p{L}\p{M}\p{N} ·&'’!?+(),:\-–.]*$/u.test(title) &&
    !/(?:https?|www\.|\.com\b|\d{6}|電話|地址|借用|聯絡|自備|社員|桌長)/iu.test(title);
}
async function wiki(domain,params,signal){
  const url='https://'+domain+'/w/api.php?'+new URLSearchParams({...params,origin:'*',format:'json'});
  const response=await fetch(url,{signal,credentials:'omit',referrerPolicy:'no-referrer',
    headers:{'Api-User-Agent':'ITRIBGCMeeting/1.0 (https://itribgc.github.io/)'}});
  if(!response.ok)throw Error('公開圖文服務暫時無法使用。');
  const data=await response.json();
  if(data.error)throw Error('圖文查詢稍後再試。');
  return data;
}
// Reject close matches, disambiguation pages, films and personal names.
// P2339 is the BoardGameGeek game identifier on Wikidata.
export function matchGame(entities,title){
  const same=Object.values(entities).filter(entity=>{
    if(!entity.claims?.P2339?.some(x=>x.rank!=='deprecated'&&/^\d+$/.test(x.mainsnak?.datavalue?.value)))return false;
    const names=[...Object.values(entity.labels||{}),...Object.values(entity.aliases||{}).flat()];
    return names.some(x=>normalizeTitle(x.value)===normalizeTitle(title));
  });
  return same.length===1?same[0]:null;
}
// P18 can be a designer portrait, an event, or an unrelated illustration.
// Only fetch a file when the filename also describes this game.
export function gamePhoto(game){
  const compact=text=>normalizeTitle(text).replace(/[^\p{L}\p{N}]/gu,'');
  const names=[...Object.values(game.labels||{}),...Object.values(game.aliases||{}).flat()]
    .map(x=>compact(x.value)).filter(name=>name.length>=3||/[\p{Script=Han}]{2}/u.test(name));
  for(const claim of game.claims?.P18||[]){
    const file=claim.mainsnak?.datavalue?.value;
    if(claim.rank==='deprecated'||typeof file!=='string')continue;
    if(/portrait|designer|author|interview|headshot|cosplay|設計師|作者|訪談/i.test(file))continue;
    const key=compact(file.replace(/\.[^.]+$/,''));
    if(names.some(name=>key.includes(name)))return file;
  }
}
function plain(s){
  return String(s||'').replace(/<[^>]*>/g,'').replace(/&amp;/g,'&').replace(/&#0?39;/g,"'").replace(/&quot;/g,'"').trim();
}
async function photo(file,signal){
  if(!file || !/\.(?:png|jpe?g|webp)$/i.test(file))return {};
  const data=await wiki('commons.wikimedia.org',{action:'query',formatversion:2,titles:'File:'+file,
    prop:'imageinfo',iiprop:'url|extmetadata|mime',iiurlwidth:330},signal);
  const info=data.query?.pages?.[0]?.imageinfo?.[0],meta=info?.extmetadata;
  const license=meta?.LicenseShortName?.value,author=plain(meta?.Attribution?.value||meta?.Artist?.value);
  if(!licenseUrl(license)||!author||author.length>160||meta.Restrictions?.value||
    !/^https:\/\/(?:upload|thumb)\.wikimedia\.org\/wikipedia\/commons\/thumb\//.test(info.thumburl)||
    !/^https:\/\/commons\.wikimedia\.org\/wiki\/File:/.test(info.descriptionurl)||
    !(info.thumbwidth<=480&&info.thumbheight<=960))return {};
  const res=await fetch(info.thumburl,{credentials:'omit',signal,referrerPolicy:'no-referrer',redirect:'error'});
  if(!res.ok||Number(res.headers.get('content-length'))>1000000)return {};
  const blob=await res.blob();
  if(blob.size>1000000)return {};
  return {cover:await thumbnail(blob,true),kind:'公開參考圖',credit:{license,author,url:info.descriptionurl}};
}
async function intro(title,signal){
  if(!title)return {};
  const data=await wiki('zh.wikipedia.org',{action:'query',formatversion:2,prop:'extracts',
    titles:title,exintro:1,explaintext:1,exchars:420,variant:'zh-tw'},signal);
  const entry=data.query?.pages?.[0];
  const text=entry?.extract?.trim();
  if(!text||!Number.isSafeInteger(entry.pageid))return {};
  return {how:text.slice(0,480),article:'https://zh.wikipedia.org/?curid='+entry.pageid};
}
export function hint(text){
  const patterns=[
    [/合作|協力|合作型/,'先交換各自能做到的事，找出這輪非處理不可的危機，再分配剩餘行動。'],
    [/工人擺放|工人放置/,'先安排容易被搶走的行動格，把有多種替代方式的行動留到後面。'],
    [/牌庫構築|牌組構築|牌庫構建/,'增加新牌時留意它能不能和現有的牌同時使用，避免稀釋核心組合。'],
    [/吃墩|墩牌/,'記錄各花色已出現的大牌，以及哪位玩家已經沒有某種花色。'],
    [/陣營|社交推理|隱藏身[分份]/,'比對玩家的說法與實際行動。公開一次推論後，聽聽其他人有沒有不同解釋。'],
    [/競速|賽車/,'先認出最容易失速的路段，再決定在哪裡投入有限的加速資源。'],
    [/拼放|拼接|板塊放置/,'優先保留能接上多種形狀的空位，別把最後一格留給罕見板塊。']
  ];
  return patterns.find(([re])=>re.test(text))?.[1];
}
export async function discover(name,{textOnly=false}={}){
  const title=normalizeTitle(name);
  if(!safeQuery(title))return {};
  const controller=new AbortController();
  const stop=setTimeout(()=>controller.abort(),11000);
  try{
    const language=/[\p{Script=Han}]/u.test(title)?'zh':'en';
    const results=await wiki('www.wikidata.org',{action:'wbsearchentities',language,search:title,limit:5},controller.signal);
    const ids=(results.search||[]).map(x=>x.id).filter(id=>/^Q\d+$/.test(id));
    if(!ids.length)return {};
    const data=await wiki('www.wikidata.org',{action:'wbgetentities',ids:ids.join('|'),props:'claims|labels|aliases|sitelinks',
      languages:'zh-tw|zh-hant|zh|en',sitefilter:'zhwiki|enwiki'},controller.signal);
    const game=matchGame(data.entities,title);
    if(!game)return {};
    const file=gamePhoto(game);
    const base=identify(name);
    const [image,info]=await Promise.all([
      textOnly||base.cover?{}:photo(file,controller.signal).catch(()=>({})),
      base.how?{}:intro(game.sitelinks?.zhwiki?.title,controller.signal).catch(()=>({}))
    ]);
    const tip=info.how&&hint(info.how);
    return {...image,...info,...(tip?{tip}:{})};
  }finally{clearTimeout(stop);}
}
