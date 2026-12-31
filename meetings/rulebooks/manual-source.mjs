// Rulebook links are data, never markup or arbitrary iframe destinations.
// External PDFs run through our local PDF.js, with no cross-site credentials.
export const manualLimit=25*1024*1024;
export const languages=new Map([['zh-Hant','繁體中文'],['zh-Hans','簡體中文'],['other','其他語言']]);
export const publishers=new Map([['swan','新天鵝堡'],['pwud','玩聚設計'],['gege','GeGe'],['punch','高雄龐奇桌遊']]);
const publicHost=/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+(?:[a-z]{2,63}|xn--[a-z0-9-]+)$/;
const privateName=/(^|\.)(localhost|internal|local|lan|test|onion|invalid|home|arpa|intranet|example|localdomain|nip\.io|sslip\.io)$/;
export function cleanLink(value){
 const raw=String(value||'').trim();
 if(!/^https:\/\/[a-z0-9\u0080-\uffff]/i.test(raw)||/[\x00-\x1f\x7f<>"\\]|%(?:00|0d|0a|5c)/i.test(raw))return '';
 try{
  const u=new URL(raw);
  if(u.username||u.password||u.port||!publicHost.test(u.hostname)||privateName.test(u.hostname)||
     u.hostname.length>253||u.href.length>1600||/^(?:javascript|data):/i.test(u.pathname))return '';
  return u.href;
 }catch{return '';}
}
export function driveFile(value){
 const url=cleanLink(value);
 if(!url)return '';
 const u=new URL(url);
 if(!['drive.google.com','docs.google.com'].includes(u.hostname))return '';
 const id=u.pathname.match(/^\/file\/(?:u\/\d+\/)?d\/([\w-]{20,100})(?:\/(?:preview|view|edit))?\/?$/)?.[1]||
   (/^\/(?:open|uc)$/.test(u.pathname)?u.searchParams.get('id'):'');
 return /^[\w-]{20,100}$/.test(id||'')?id:'';
}
export function linkType(url){
 const clean=cleanLink(url);
 if(!clean)return '';
 if(driveFile(clean))return 'drive';
 const u=new URL(clean);
 return /(?:\.|%2e)pdf\/?$/i.test(u.pathname)||[...u.searchParams].some(([key,value])=>
  /^(file(name)?|path|name|download|attachment|format|type)$/i.test(key)&&/(^|[.\/])pdf$/i.test(value))?'pdf':'web';
}
export const isPdf=buf=>buf?.length>=5&&buf[0]===37&&buf[1]===80&&buf[2]===68&&buf[3]===70&&buf[4]===45;
export function drivePreview(url){
 const id=driveFile(url);
 if(!id)return '';
 const resource=new URL(url).searchParams.get('resourcekey');
 return 'https://drive.google.com/file/d/'+id+'/preview'+(/^[\w-]{4,160}$/.test(resource||'')?'?resourcekey='+resource:'');
}
const net={credentials:'omit',mode:'cors',referrerPolicy:'no-referrer',redirect:'error'};
// A short probe also handles download URLs without a filename. Do not send
// private form text or append authentication to third party links.
async function checkHeaders(url,guess,signal){
 const fallback={url,kind:guess,checked:false};
 if(signal?.aborted||guess==='pdf')return fallback;
 try{
  const r=await fetch(url,{...net,method:'HEAD',signal});
  const mime=r.headers.get('content-type')?.split(';')[0].trim().toLowerCase();
  if(r.ok&&mime==='application/pdf')return {url,kind:'pdf',checked:true};
  if(r.ok&&mime==='text/html')return {url,kind:'web',checked:true};
 }catch{ /* Some file hosts also deny HEAD. Keep the manual override. */ }
 return fallback;
}
export async function classifyLink(value,signal){
 const url=cleanLink(value),guess=linkType(url);
 if(!guess)throw Error('請輸入公開可讀的 https:// 網址。');
 if(guess==='drive')return {url,kind:guess,checked:false};
 let response,reader;
 try{
  response=await fetch(url,{...net,signal,headers:{Range:'bytes=0-1023'}});
  if(!response.ok)return checkHeaders(url,guess,signal);
  const mime=(response.headers.get('content-type')||'').toLowerCase().split(';')[0].trim();
  if(mime==='text/html'||mime==='application/xhtml+xml')return {url,kind:'web',checked:true};
  reader=response.body?.getReader();
  const first=[];
  while(reader&&first.length<5){
   const {value,done}=await reader.read();if(done)break;
   first.push(...value.subarray(0,5-first.length));
  }
  const pdf=first.length>=5?isPdf(first):mime==='application/pdf';
  return {url,kind:pdf?'pdf':'web',checked:true};
 }catch{
  if(signal?.aborted)throw Error('已中止檢查。');
  return checkHeaders(url,guess,signal);
 }finally{
  (reader||response?.body)?.cancel().catch(()=>{});
 }
}
export async function pdfData(url,signal,progress){
 const clean=cleanLink(url);
 if(!clean||driveFile(clean))throw Error('link');
 const response=await fetch(clean,{...net,signal});
 const size=Number(response.headers.get('content-length'));
 const reader=response.body?.getReader();
 if(!response.ok||!reader||size>manualLimit){reader?.cancel().catch(()=>{});throw Error('source');}
 let length=0;
 const parts=[];
 try{
  while(true){
   const {done,value}=await reader.read();
   if(done)break;
   length+=value.length;
   if(length>manualLimit)throw Error('size');
   parts.push(value);
   if(size)progress?.(Math.min(1,length/size));
  }
 }finally{reader.cancel().catch(()=>{});}
 const data=new Uint8Array(length);
 let start=0;
 for(const part of parts){data.set(part,start);start+=part.length;}
 if(!isPdf(data))throw Error('file');
 return data;
}
export function normalizeTitle(s){
 return String(s||'').normalize('NFKC').toLowerCase().replace(/[\s.,：:!'“”’「」【】《》·－–—-]/gu,'');
}
const hosts={swan:'cdn.prod.website-files.com',gege:'www.gegego.com.tw',pwud:'pwud.ga'};
export function matchPublisher(rows,name){
 const title=normalizeTitle(name);
 if(title.length<2||/^\d+$/.test(title))return {};
 const hits=new Map();
 for(const row of rows||[]){
  if(!publishers.has(row?.provider)||!Array.isArray(row.labels)||!row.labels.some(l=>normalizeTitle(l)===title))continue;
  const url=cleanLink(row.url);
  if(!url||linkType(url)!=='pdf'||new URL(url).hostname!==hosts[row.provider])continue;
  hits.set(url,{url,provider:row.provider,lang:'zh-Hant',kind:'pdf'});
 }
 return unique(hits);
}
const unique=hits=>hits.size===1?{book:[...hits.values()][0]}:{ambiguous:hits.size>1,candidates:[...hits.values()].slice(0,5)};
const articles='https://www.punchboardgame.com/zh-hant/blog/posts/';
export function matchArticle(paths,name){
 const label=normalizeTitle(name),hits=new Map();
 if(label.length<2||/^\d+$/.test(label))return {};
 for(const path of paths||[]){
  if(typeof path!=='string'||path.length>220||/[<>/?#%&=\\'"]|擴充|expansion|勘誤/i.test(path))continue;
  const title=path.match(/^(.+?)-繁體中文版-(?:開箱及)?規則介紹-(?:by-)?高雄龐奇桌遊/);
  if(!title)continue;
  // Split once at the Chinese/Latin title boundary. Keep all subtitles,
  // edition names and numbers. Never match only a prefix of a game name.
  const parts=title[1].match(/^(.+[\u3400-\u9fff])-(?=[a-z])([a-z0-9][a-z0-9-]*)$/i);
  const labels=parts?[title[1],parts[1],parts[2]]:[title[1]];
  if(!labels.some(s=>normalizeTitle(s)===label))continue;
  const url=cleanLink(articles+path);
  if(url&&url.startsWith(articles))hits.set(url,{provider:'punch',lang:'zh-Hant',kind:'web',url});
 }
 return unique(hits);
}
export function validManual(book){
 if(!book||typeof book.url!=='string'||!book.url||book.url!==cleanLink(book.url)||
     !languages.has(book.lang)||!['pdf','drive','web'].includes(book.kind))return false;
 if(book.kind==='drive'&&!driveFile(book.url))return false;
 if(book.kind==='pdf'&&driveFile(book.url))return false;
 if(book.provider==='upload')return book.kind==='drive'&&/^https:\/\/drive\.google\.com\/file\/d\/[\w-]{20,100}\/view(?:\?resourcekey=[\w-]{4,160})?$/.test(book.url);
 if(book.provider==='link')return true;
 if(book.provider==='punch')return book.kind==='web'&&book.lang==='zh-Hant'&&book.url.startsWith(articles)&&
   !/[/?#]/.test(book.url.slice(articles.length));
 return publishers.has(book.provider)&&book.kind==='pdf'&&linkType(book.url)==='pdf'&&new URL(book.url).hostname===hosts[book.provider];
}
