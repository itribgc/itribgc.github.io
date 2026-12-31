import {matchPublisher,matchArticle,cleanLink} from './manual-source.mjs?v=2';
import {discover,validSource,directory} from './discover.mjs?v=cn14';

let cached,until=0;
// This publisher explicitly enables browser reads. Server-side refreshes
// are optional. Do not send search terms or any site credentials.
export async function browserSources(signal){
 const url='https://pwud.ga/zh-hant/resources/';
 const response=await fetch(url,{credentials:'omit',mode:'cors',referrerPolicy:'no-referrer',redirect:'error',signal});
 if(!response.ok||Number(response.headers.get('content-length'))>600000)return {};
 const text=await response.text();
 if(text.length>600000)return {};
 const t=document.createElement('template');t.innerHTML=text;
 const rows=[];
 for(const section of t.content.querySelectorAll('section.resource-row')){
  const path=section.querySelector('a[href$="-zh-hant.pdf"]')?.getAttribute('href');
  if(!/^\/rules\/[\w-]+-zh-hant[.]pdf$/.test(path||''))continue;
  const labels=['h2','p'].map(css=>section.querySelector(css)?.textContent.trim()).filter(s=>s&&s.length<=140);
  if(labels.length&&!/擴充|expansion|勘誤/i.test(labels.join(' ')))rows.push({provider:'pwud',labels,url:'https://pwud.ga'+path});
 }
 return {rows};
}
async function within(promise,ms,fallback){
 let timer;
 try{return await Promise.race([promise,new Promise(resolve=>{timer=setTimeout(()=>resolve(fallback),ms);})]);}
 catch{return fallback;}
 finally{clearTimeout(timer);}
}
// Only public directories are requested. Unsubmitted game titles stay here.
// Keep the last known good sources if a publisher blocks automated access.
async function publishers(fetchRows){
 if(cached&&Date.now()<until)return cached;
 const [{snapshot},{paths},result]=await Promise.all([
  import('./publisher-snapshot.mjs?v=1'),import('./article-snapshot.mjs?v=1'),within(fetchRows(),5200,{})
 ]);
 const rows=Array.isArray(result.rows)&&result.rows.length<=480?result.rows:[];
 const providers=new Set(rows.map(row=>row?.provider));
 const sources={
  pdfs:[...rows,...snapshot.filter(row=>!providers.has(row.provider))],
  articles:Array.isArray(result.articles)&&result.articles.length&&result.articles.length<=2000?result.articles:paths
 };
 if(rows.length||result.articles?.length){cached=sources;until=Date.now()+1800000;}
 return sources;
}
export async function localMatch(name){
 const sources=await publishers(()=>browserSources(AbortSignal.timeout(3500)));
 return pickMatch(sources,name,0,{}).book;
}
export function pickMatch({pdfs,articles},label,number,found){
 const pdf=matchPublisher(pdfs,label),article=matchArticle(articles,label);
 const hit=pdf.book||pdf.ambiguous?pdf:article;
 const byNumber=!number||found.titleMatch===true;
 const candidates=hit.book?[hit.book]:hit.candidates||[];
 if(found.ambiguous)return {ambiguous:true,candidates};
 // Prefer a book over an article, and a complete traditional dossier over
 // an article. Never silently replace a title identified by a different BGG id.
 if(pdf.book&&byNumber)return {book:pdf.book,url:pdf.book.url,number:found.number};
 if(found.source?.language==='zh-Hant')return {...found,url:directory+found.source.page};
 if(hit.book&&byNumber)return {book:hit.book,url:hit.book.url,number:found.number};
 if(found.source)return {...found,url:directory+found.source.page};
 if(candidates.length)return {ambiguous:true,candidates};
 return {offline:!!found.offline};
}
export async function searchManual({entry,canonical,label,number,original,signal,fetchRows,lookup=discover,localOnly=false}){
 const built=entry.verifiedGuide(canonical||label,number);
 if(built){
  const doc=built.books?.[0]||built.text;
  return {built:true,name:built.name,language:doc.language,kind:built.text?'網頁':'PDF',url:cleanLink(doc.url)};
 }
 if(validSource(number,original?.ruleSource)){
  return {number,source:original.ruleSource,url:directory+original.ruleSource.page};
 }
 const [catalogue,found]=await Promise.all([
  publishers(fetchRows),within(lookup(number,label,signal),7000,{offline:true})
 ]);
 if(signal.aborted)throw Error('timeout');
 // A links-only fallback can persist a BGG-backed Chinese dossier through
 // the original schema. Never imply a publisher title overrides that ID.
 if(localOnly&&found.source)return {...found,url:directory+found.source.page};
 // If the typed BGG code has no dossier, still offer any name matches
 // for an explicit preview. Never silently override the editor's BGG code.
 if(localOnly&&number)return pickMatch(catalogue,label,number,{...found,titleMatch:false});
 return pickMatch(catalogue,label,number,found);
}
