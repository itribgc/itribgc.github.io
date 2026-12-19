import {identify} from './library.mjs?v=stock1';
import {edition,weightFor} from './bgg-weights.mjs?v=weights1';

// Integer hundredths keep editing, validation and the displayed score identical.
// Use separate IDs for older editions: changing identify().bgg changes cover keys.
export function weightId(name){
 const base=identify(name);
 return base.bgg||edition(base.id);
}
export function standardWeight(name){
 return weightFor(weightId(name));
}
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
 return validWeight(override)?override:standardWeight(name);
}
export function difficulty(name,library){
 const number=weightValue(level(name,library));
 return number?'難度 '+number+' / 5':'難度未設定';
}
