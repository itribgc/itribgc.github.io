import {playInfo} from '../play-data.mjs?v=play1';
import {guides} from './guides.mjs?v=cn12';
import {weightId} from '../difficulty.mjs?v=stock3';
import {card} from '../library.mjs?v=stock3';
import {matchedGuide} from './discover.mjs?v=cn12';

const byId=new Map(guides.map(g=>[g.id,g]));
const byNumber=new Map();
for(const g of guides){
 const number=weightId(g.name);
 if(number)byNumber.set(number,byNumber.has(number)?null:g);
}
export function parseBGG(input){
 const value=String(input??'').normalize('NFKC').trim();
 if(!value)return 0;
 const match=value.match(/^(?:#|BGG\s*#?)?([1-9]\d{0,7})$/i)||
  value.match(/^https?:\/\/(?:www\.)?boardgamegeek\.com\/boardgame\/([1-9]\d{0,7})(?:[/?#][^\s]*)?$/i);
 if(!match)throw Error('請貼上 BoardGameGeek 的桌遊頁面連結，或輸入正整數的 BGG 編號。');
 return Number(match[1]);
}
export const bggLink=n=>Number.isSafeInteger(n)&&n>0&&n<=99999999?'https://boardgamegeek.com/boardgame/'+n:'';
export const tipLines=value=>String(value??'').split(/\r?\n/).map(s=>s.trim()).filter(Boolean);
export const verifiedGuide=(name,number)=>{
 const original=weightId(name);
 if(number&&original!==number)return byNumber.get(number);
 return byId.get(card(name).id)||byNumber.get(number);
};

// A label is not an identifier. Keeping the original title as the key preserves
// saved table plans, registration spelling and cover/weight document IDs.
export function catalogueEntry(name,record){
 const base=card(name),bgg=record?.bggId??weightId(name)??0;
 const guide=verifiedGuide(name,bgg)||matchedGuide(bgg,record?.ruleSource);
 const customHow=record?.how?.trim(),customTip=record?.tip?.trim();
 const intro=customHow&&customHow!==base.how?customHow:guide?.intro||base.how||'';
 const tips=customTip&&customTip!==base.tip?tipLines(customTip):guide?.tips||tipLines(base.tip);
 return {id:base.id,books:[],aids:[],...playInfo(bgg||base.id),...guide,genre:base.genre,cover:base.cover,
  canonical:name,name:record?.displayName||name,bgg,intro,tips};
}
