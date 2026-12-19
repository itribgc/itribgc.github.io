import {listedTitles as gameTitles,identify,normalizeTitle,submittedTitle} from './library.mjs?v=stock1';
import {weightId} from './difficulty.mjs?v=stock1';

const fold=s=>normalizeTitle(s).replace(/[\s:!.,'’·‐‑–—()【】「」《》-]+/gu,'');
const han=/\p{Script=Han}/u;
const titlesById=new Map(),bySpelling=new Map();
const edition=/\s*[(【]?\s*(?:大盒(?:版|裝)?|big\s*box(?: edition)?|豪華版|典藏版|紀念版|收藏版|修訂版|第[二三四五2-5]版)\s*[)】]?$/iu;
function remember(key,name){
 if(key)bySpelling.set(key,bySpelling.has(key)&&bySpelling.get(key)!==name?null:name);
}
for(const {id,names} of gameTitles){
 const keys=[...new Set(names.map(fold))].filter(Boolean);
 titlesById.set(id,{name:names[0],keys,number:weightId(names[0])});
 for(const key of keys)remember(key,names[0]);
}
// Match two complete aliases of the SAME game. A partial or merely similar
// spelling may be suggested, but is never substituted in a saved table.
export function matchedTitle(text){
 const raw=submittedTitle(text),key=fold(raw);
 const direct=titlesById.get(identify(raw).id)?.name||bySpelling.get(key);
 if(direct)return direct;
 if(!han.test(key)||!/[a-z]/.test(key))return;
 for(let i=1;i<key.length;i++){
  const left=key.slice(0,i),right=key.slice(i);
  if(han.test(left)===han.test(right))continue;
  const name=bySpelling.get(left);
  if(name&&name===bySpelling.get(right))return name;
 }
}
export function editionBase(text){
 const raw=submittedTitle(text),base=raw.replace(edition,'').trim();
 if(base&&base!==raw)return matchedTitle(base)||base;
}
export function editionKey(text){
 const raw=submittedTitle(text);
 const box=raw.match(/^(.+?)\s*[(【]?\s*(?:大盒(?:版|裝)?|big\s*box(?: edition)?)\s*[)】]?$/iu);
 return box?fold(matchedTitle(box[1])||box[1])+'大盒版':fold(raw);
}
// Search tolerates one typo, adjacent transposition or a short gap. Never
// use this score for identities, authorisation or duplicate detection.
function close(a,b){
 if(a.length<3||Math.abs(a.length-b.length)>1)return false;
 if(b.length>a.length)[a,b]=[b,a];
 let i=0;
 while(i<b.length&&a[i]===b[i])i++;
 if(a.length>b.length)return a.slice(i+1)===b.slice(i);
 return a.slice(i+1)===b.slice(i+1)||
  (a[i]===b[i+1]&&a[i+1]===b[i]&&a.slice(i+2)===b.slice(i+2));
}
function abbreviated(key,term){
 if(term.length<2||key.length<=term.length||key.length>term.length+4||!han.test(term))return false;
 let i=0;
 for(const ch of key)if(ch===term[i]&&++i===term.length)return true;
 return false;
}
const cache=new Map();
function entry(name){
 if(cache.has(name))return cache.get(name);
 const builtin=titlesById.get(identify(name).id);
 const row={name,key:fold(name),edition:editionKey(name),keys:builtin?.keys||[fold(name)],number:builtin?.number};
 if(builtin)cache.set(name,row);
 return row;
}
export function catalogueMatches(titles,query){
 const raw=normalizeTitle(query),term=fold(raw);
 if(!term)return titles;
 const number=Number(raw.match(/^(?:bgg\s*)?#?\s*(\d+)$/)?.[1]);
 const match=matchedTitle(raw),base=editionBase(raw),key=editionKey(raw);
 const tokens=raw.split(/\s+|(?<=[a-z])(?=\p{Script=Han})|(?<=\p{Script=Han})(?=[a-z])/u).map(fold).filter(Boolean);
 const results=Array.from({length:9},()=>[]);
 for(const name of titles){
  const data=entry(name),{keys}=data;
  if(data.key===term||data.number===number)results[0].push(name);
  else if(name===match||keys.includes(term)||data.edition===key)results[1].push(name);
  else if(data.key.startsWith(term))results[2].push(name);
  else if(keys.some(k=>k.startsWith(term)))results[3].push(name);
  else if(keys.some(k=>k.includes(term)))results[4].push(name);
  else if(tokens.length>1&&tokens.every(t=>keys.some(k=>k.includes(t))))results[5].push(name);
  else if(base&&keys.includes(fold(base)))results[6].push(name);
  else if(keys.some(k=>abbreviated(k,term)))results[7].push(name);
  else if(!base&&!number&&keys.some(k=>close(term,k)))results[8].push(name);
 }
 return results.flat();
}
