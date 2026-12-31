import {cleanLink,driveFile,languages,validManual} from './manual-source.mjs?v=2';

// A plain, human-readable reference at the end of an existing introduction.
// Editors can see the complete text and remove it. Never truncate the intro
// or turn arbitrary links, prose or Markdown into embedded content.
const code=new Map([...languages].map(([k,v])=>[v,k]));
export function introLink(text){
 const value=(text||'').trim();
 const match=/(?:^|\n)規則書（(繁體中文|簡體中文|其他語言) (PDF|網頁)） (https:\/\/\S+)$/.exec(value);
 if(!match)return null;
 const url=cleanLink(match[3]);
 const kind=match[2]==='網頁'?'web':driveFile(url)?'drive':'pdf';
 const book={provider:'link',kind,lang:code.get(match[1]),url};
 return validManual(book)?{text:value.slice(0,match.index).trimEnd(),book}:null;
}
export function addIntroLink(text,book){
 if(!validManual(book))throw Error('規則網址格式不正確。');
 const body=introLink(text)?.text??text.trim();
 const line='規則書（'+languages.get(book.lang)+' '+(book.kind==='web'?'網頁':'PDF')+'） '+book.url;
 return [body,line].filter(Boolean).join('\n');
}