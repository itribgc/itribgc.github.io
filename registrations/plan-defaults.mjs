import {gameNames,playerLimit,range} from './survey.mjs?v=tw2';
import {matchedTitle} from '../meetings/catalog-search.mjs?v=ops1';
import {identify} from '../meetings/library.mjs?v=tw2';
import {weightId} from '../meetings/difficulty.mjs?v=ops1';
import {playInfo} from '../meetings/play-data.mjs?v=tw2';

export function gameInfo(name,record){
 const key=record?.bggId||weightId(name)||identify(name).id;
 return playInfo(key);
}

// A title suggestion is not a confirmed game until it is chosen or typed in
// full. In particular, never use the base game for an unrecognised edition.
export function referenceGames(values,resolve=matchedTitle,read=gameInfo){
 const games=new Map();
 for(const value of values)for(const label of gameNames(value,resolve)){
  const name=resolve(label);
  if(!name||games.has(name))continue;
  const data=read(name);
  if(data)games.set(name,{name,...data});
 }
 return [...games.values()];
}

export function recommended(game,bounds={}){
 const result={minimum:'',maximum:'',minutes:''};
 if(!game)return result;
 // Keep discrete group sizes visible in the hint. The form takes their bounds.
 const label=game.players.replace(/^(\d+)(?:、\d+)*、(\d+) 人$/,'$1–$2 人').replace(/（可加人）$/,'');
 const players=/^(\d+)(?:[–～-](\d+))? 人(以上|或分隊)?$/.exec(label);
 if(players){
  const min=Number(players[1]),max=Number(players[2]||players[1]);
  if(min>=1&&min<=playerLimit)result.minimum=String(min);
  if(!players[3]&&max>=min&&max<=playerLimit)result.maximum=String(max);
 }
 const time=/^(每人)?(?:約 |少於 )?(\d+)(?:[–～-](\d+))? (分鐘|小時)(?:，可分次|以上)?$/.exec(game.time);
 if(time){
  const unit=time[4]==='小時'?60:1;
  const low=Number(time[2])*unit*(time[1]?Number(bounds.minimum||result.minimum):1);
  const high=Number(time[3]||time[2])*unit*(time[1]?Number(bounds.maximum||result.maximum):1);
  if(low>0&&high>=low&&high<=1440)result.minutes=range(low,high);
 }
 return result;
}

export function attachDefaults(group,resolve,read){
 const titles=[...group.querySelectorAll('textarea')];
 const fields=Object.fromEntries(['minimum','maximum','minutes'].map(key=>
  [key,group.querySelector('[name$="-'+key+'"]')]));
 // Treat stored answers as deliberate edits, including in an older registration.
 const edited=new Set(Object.keys(fields).filter(k=>fields[k].value));
 const panel=document.createElement('div');
 panel.className='survey-defaults';
 panel.hidden=true;
 const hint=document.createElement('small'),actions=document.createElement('div');
 hint.setAttribute('role','status');
 panel.append(hint,actions);
 group.querySelector('.survey-limits').before(panel);
 let chosen,signature;
 function update(){
  const games=referenceGames(titles.map(el=>el.value),resolve,read);
  const game=games.find(g=>g.name===chosen)||games[0];
  chosen=game?.name;
  const values=recommended(game,{
   minimum:edited.has('minimum')?fields.minimum.value:'',
   maximum:edited.has('maximum')?fields.maximum.value:''
  });
  let delay=0;
  for(const key of Object.keys(values)){
   const field=fields[key];
   if(edited.has(key)||field.value===values[key])continue;
   field.value=values[key];
   // Never animate the first hydration or a cleared value. The actual
   // selected values are available immediately, including during a submit.
   if(signature===undefined||!field.value||!globalThis.BGCEnrollment?.staff?.()||
      matchMedia('(prefers-reduced-motion: reduce)').matches)continue;
   field.getAnimations?.().find(a=>a.id==='plan-suggested')?.cancel();
   field.animate?.([{transform:'translateY(-5px)',opacity:.7},
     {transform:'translateY(1px)',opacity:1,boxShadow:'0 0 0 2px #bc8b4d',offset:.57},
     {transform:'none',boxShadow:'0 0 0 0 transparent'}],
     {id:'plan-suggested',duration:420,delay,easing:'ease-out'});
   delay+=55;
  }
  // Keep the current button focused while unrelated input / catalogue events arrive.
  const key=JSON.stringify([games,chosen,edited.size]);
  if(key===signature)return;
  signature=key;
  panel.hidden=!game;
  actions.replaceChildren();
  if(!game){hint.textContent='';return;}
  const missing=[];
  if(!values.maximum)missing.push('最多人數');
  if(!values.minutes)missing.push('遊玩時間');
  const manual=edited.size?'保留已填內容，點「套用」可改用建議值。':'可自行調整。';
  hint.textContent='《'+game.name+'》'+game.players+' · '+game.time+'。'+
   (missing.length?'請確認並填寫'+missing.join('、')+'。':'')+manual;
  if(games.length>1||edited.size){
   for(const item of games){
    const button=document.createElement('button');
    button.type='button';
    button.textContent='套用《'+item.name+'》';
    if(games.length>1)button.setAttribute('aria-pressed',String(!edited.size&&item.name===chosen));
    button.onclick=()=>{
     chosen=item.name;
     // An explicit choice may restore defaults. Never discard input for an
     // unbounded player count or an unknown scenario duration.
     for(const [key,value] of Object.entries(recommended(item)))if(value)edited.delete(key);
     update();
     if(!button.isConnected)fields.minimum.focus({preventScroll:true});
    };
    actions.append(button);
   }
  }
 }
 for(const area of titles){
  area.addEventListener('input',e=>{if(!e.isComposing)update();});
  area.addEventListener('compositionend',update);
 }
 for(const [key,field] of Object.entries(fields)){
  const mark=()=>{edited.add(key);update();};
  field.addEventListener('input',mark);
  field.addEventListener('change',mark);
 }
 update();
 return update;
}
