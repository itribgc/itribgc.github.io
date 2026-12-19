import {identify} from './library.mjs?v=stock3';
import {edition,weightFor} from './bgg-weights.mjs?v=weights2';

// Integer hundredths keep editing, validation and the displayed score identical.
// Use separate IDs for older editions: changing identify().bgg changes cover keys.
export function weightId(name){
 const base=identify(name);
 return base.bgg||edition(base.id);
}
export function standardWeight(name){
 return weightFor(weightId(name));
}
// Editorial ratings are never written to the BGG table. A saved club
// override always wins, and a future BGG vote supersedes the fallback.
const sources=new Map([
 [451147,{score:300,label:'解憂桌遊堂',url:'https://www.chitchatclinic.com.tw/blog/street-blooms-of-monga-board-game-review'}],
]);
export function ratingSource(name){
 const number=weightId(name);
 return weightFor(number)?undefined:sources.get(number);
}
export const defaultWeight=name=>standardWeight(name)??ratingSource(name)?.score??null;
export const validWeight=n=>Number.isInteger(n)&&n>=100&&n<=500;
export function parseWeight(text){
 const value=String(text).normalize('NFKC').trim().replace(',','.');
 if(!value)return null;
 if(/^[1-5](?:\.\d{1,2})?$/.test(value)){
  const score=Math.round(Number(value)*100);
  if(validWeight(score))return score;
 }
 throw Error('難度請填 1 到 5 之間的數字，最多兩位小數。');
}
export const weightValue=n=>validWeight(n)?(n/100).toFixed(2):'';
export function level(name,library){
 const override=library?.get(name)?.weight100;
 return validWeight(override)?override:defaultWeight(name);
}
export function difficulty(name,library){
 const override=library?.get(name)?.weight100;
 const number=weightValue(validWeight(override)?override:defaultWeight(name));
 if(!number)return '難度未設定';
 return '難度 '+number+' / 5'+(!validWeight(override)&&ratingSource(name)?'（評測）':'');
}
