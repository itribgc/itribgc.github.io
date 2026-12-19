// Runs only after staff select a title. A public lookup never receives the
// registration, ID, notes, user name, club credentials or authenticated URL.
import {identify,normalizeTitle} from './library.mjs?v=stock1';

export function safeQuery(title){
  return title.length>=2 && title.length<=90 &&
    /^[\p{L}\p{M}\p{N}][\p{L}\p{M}\p{N} ·&'’!?+(),:\-–.]*$/u.test(title) &&
    !/(?:https?|www\.|\.com\b|\d{6}|電話|地址|借用|聯絡|自備|社員|桌長)/iu.test(title);
}
async function wiki(domain,params,signal){
  const url='https://'+domain+'/w/api.php?'+new URLSearchParams({...params,origin:'*',format:'json'});
  const response=await fetch(url,{signal,credentials:'omit',referrerPolicy:'no-referrer',
    headers:{'Api-User-Agent':'ITRIBGCMeeting/1.0 (https://itribgc.github.io/)'}});
  if(!response.ok)throw Error('公開文字服務暫時無法使用。');
  const data=await response.json();
  if(data.error)throw Error('文字查詢稍後再試。');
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
export async function discover(name){
  const title=normalizeTitle(name);
  if(identify(name).how||!safeQuery(title))return {};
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
    const info=await intro(game.sitelinks?.zhwiki?.title,controller.signal);
    const tip=info.how&&hint(info.how);
    return {...info,...(tip?{tip}:{})};
  }finally{clearTimeout(stop);}
}
