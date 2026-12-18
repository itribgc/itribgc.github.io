// Tiny fixture router shared with tests/points/rounds-preview.mjs.
// No real Firestore endpoint, account or production data is used.
import {readFile,readdir} from 'node:fs/promises';
import {id,port,str,call,seedMember} from '../chat/emulator.mjs';
import {seatTesters} from '../../meetings/config.mjs';
const root=new URL('../../',import.meta.url);
const types={mjs:'text/javascript',css:'text/css',webp:'image/webp'};
const gamesList=['花磚物語','Azul','殖民火星','阿瓦隆','機密代號','阿納克遺跡','星杯傳說破曉','機密代號：雙人版',
  '熱力狂飆','拼布藝術','火星研究團202601','測試：<header>'];
const testId=new Set();
const encode=v=>v===null?{nullValue:null}:Array.isArray(v)?{arrayValue:{values:v.map(encode)}}:typeof v==='number'?{integerValue:String(v)}:
 typeof v==='boolean'?{booleanValue:v}:typeof v==='string'?str(v):
 {mapValue:{fields:Object.fromEntries(Object.entries(v).map(([k,x])=>[k,encode(x)]))}};
async function fixture({admin,member,write,ts},live,games){
 if(port!==8265)throw Error('Preview requires the local Firestore emulator');
 const sid=id(),key='round-'+sid,roster={[member]:'小木偶',[admin]:'模擬桌長',[Object.keys(seatTesters)[1]]:'阿福'};
 const rpath='/clubMeetingRounds/'+sid,mpath='/meetingAdminPilot/'+key;
 const now=Date.now();
 await write(rpath,{title:str('桌遊選位驗收'),state:str('closed'),seatingId:str(key),opens:ts(-60000),deadline:ts(-30000),starts:ts(240000),reward:{integerValue:'2'}});
 for(const uid of Object.keys(roster))await write(rpath+'/participants/'+uid,{choice:str('不開桌'),at:ts(-50000)});
 const table={id:'a',name:'第 1 桌',games:games||['機密代號','花磚物語','阿瓦隆'],description:'新手友善，先由桌長教學。',chairs:6,capacity:6,host:admin,holds:{},locked:[],order:1,closed:false};
 await write(mpath,encode({id:key,registrationId:sid,rev:1,name:'週三例會・春日聚會',when:now+3600000,location:'會議一室',opens:now-5000,closes:now+3500000,
  status:live?'開放選位':'草稿',pilotSeats:live,roster,cancel:true,swap:true,seatReaders:live?Object.keys(roster):[],places:live?{[admin]:{seat:'1',table:'a'}}:{},tables:live?[table]:[]}).mapValue.fields);
 await write(mpath+'/guides/offers',encode({titles:games?[...games,'風聲','未收錄的測試桌遊']:gamesList}).mapValue.fields);
 await write('/clubMeetingState/current',{sid:str(sid),publishedAt:ts(-50000)});
 if(live)await write('/clubMeetingState/seating',{sid:str(key),registrationId:str(sid),at:ts(-5000)});
 testId.add(key);
 return key;
}
export async function gamesPreview(url,req,res,ctx){
 const {pathname}=url,send=body=>{res.setHeader('Content-Type','text/html;charset=utf-8');res.end(body);return true;};
 if(/^\/meetings\/(?:[a-z0-9-]+\.(?:mjs|css|webp)|covers\/[a-z0-9-]+\.webp)$/.test(pathname)){
  if(pathname.startsWith('/meetings/covers/')&&url.searchParams.has('slow'))await new Promise(r=>setTimeout(r,4000));
  res.setHeader('Content-Type',types[pathname.split('.').pop()]);
  res.end(await readFile(new URL(pathname.slice(1),root)));return true;
 }
 if(pathname==='/games-browser.mjs'){
  res.setHeader('Content-Type','text/javascript');
  res.end(await readFile(new URL('games-browser.mjs',import.meta.url)));return true;
 }
 if(pathname==='/covers-test'){
  const game='模擬桌遊'+id();
  const key=await fixture(ctx,true,[game,'殖民火星','種豆得豆','幽港迷城','Air, Land, & Sea']);
  const next=await fixture(ctx,true,[game+' BGG:3.1','Terraforming Mars','Gloomhaven']);
  await ctx.write('/clubMeetingState/current',{sid:str(key.slice(6)),publishedAt:ctx.ts(-50000)});
  await ctx.write('/clubMeetingState/seating',{sid:str(key),registrationId:str(key.slice(6)),at:ctx.ts(-5000)});
  return send('<!doctype html><html lang="zh-Hant"><meta charset="utf-8"><title>例會封面驗收</title><body><pre>準備測試…</pre><script type="module" src="/games-browser.mjs?id='+key+'&next='+next+'"></script></body></html>');
 }
 if(pathname==='/plan-test'){
  const {member,admin,write,ts}=ctx;
  const sid=id(),key='round-'+sid,r='/clubMeetingRounds/'+sid,s='/meetingAdminPilot/'+key;
  const host='planHost',helper='planHelper',officer='planOfficer';
  const roster={[admin]:'管理員',[member]:'測試社員',[host]:'阿志',[helper]:'貝兒',[officer]:'小幫手'};
  for(let i=0;i<25;i++)roster['reserve'+i]='模擬社員 '+(i+1);
  for(const uid of [host,helper,officer]){
   await seedMember(uid,roster[uid]);
   await write('/clubRoles/'+uid,encode({active:true}).mapValue.fields);
  }
  await write(r,{title:str('週三例會排桌測試'),state:str('closed'),seatingId:str(key),opens:ts(-120000),deadline:ts(-30000),starts:{nullValue:null},reward:{integerValue:'2'}});
  for(const uid of Object.keys(roster)){
   const first={own:'阿瓦隆；花磚物語',club:'風聲',borrowed:'',minimum:5,maximum:8,minutes:60,minutesMax:120};
   const second={own:'卡斯卡迪亞',club:'',borrowed:'Bang',minimum:1,maximum:5,minutes:90,minutesMax:90};
   const data=uid===host?{choice:'主動開桌',plans:[first,second]}:uid===helper?{choice:'需要時可協助',plans:[{...second,own:'殖民火星',borrowed:''}]}:{choice:'不開桌',plans:[]};
   await write(r+'/participants/'+uid,{...encode(data).mapValue.fields,at:ts(-50000)});
  }
  await write(s,encode({id:key,registrationId:sid,rev:1,name:'週三例會排桌測試',when:null,location:'會議一室',opens:Date.now(),untilEnded:true,
    status:'草稿',pilotSeats:false,roster,cancel:true,swap:true,seatReaders:[],places:{},tables:[]}).mapValue.fields);
  await write(s+'/guides/offers',encode({titles:['阿瓦隆','花磚物語','風聲','卡斯卡迪亞','Bang','殖民火星']}).mapValue.fields);
  await write('/clubMeetingState/current',{sid:str(sid),publishedAt:ts(-50000)});
  return send('<a href="/manager?id='+key+'&officer&dark">開啟排桌</a>');
 }
 if(pathname==='/games-test'){
  const key=await fixture(ctx,false);
  return send('﻿<!doctype html><html lang="zh-Hant"><meta charset="utf-8"><title>多款遊戲驗收</title><body><pre>準備測試…</pre><script type="module" src="/games-browser.mjs?id='+key+'"></script></body></html>');
 }
 if(pathname==='/fixture-covers'){
  const files=await readdir(new URL('meetings/covers/',root));
  return send('<body style="display:grid;grid-template-columns:repeat(7,126px);gap:6px;font:12px system-ui">'+files.map(f=>'<div><img style="object-fit:contain;width:126px;height:110px" src="/meetings/covers/'+f+'"><br>'+f+'</div>').join(''));
 }
 if(pathname==='/check-source'){
  return send('<body><pre>查核公開桌遊辨識…</pre><script type="module" src="/source-browser.mjs"></script>');
 }
 if(pathname==='/source-browser.mjs'){
  res.setHeader('Content-Type','text/javascript');
  res.end(await readFile(new URL('source-browser.mjs',import.meta.url)));return true;
 }
 if(pathname==='/test-current'&&req.method==='POST'&&req.headers.origin==='http://127.0.0.1:8271'&&testId.has(url.searchParams.get('id'))){
  const key=url.searchParams.get('id');
  await ctx.write('/clubMeetingState/current',{sid:str(key.slice(6)),publishedAt:ctx.ts(-1000)});
  await ctx.write('/clubMeetingState/seating',{sid:str(key),registrationId:str(key.slice(6)),at:ctx.ts(-1000)});
  res.end('ok');return true;
 }
 if(pathname==='/test-opening'&&req.method==='POST'&&req.headers.origin==='http://127.0.0.1:8271'&&testId.has(url.searchParams.get('id'))){
  const path='/meetingAdminPilot/'+url.searchParams.get('id');
  const {fields}=await (await call('owner',path)).json();
  const opens=Date.now()+2000;
  await ctx.write(path,{...fields,opens:{integerValue:String(opens)}});
  res.end(String(opens));return true;
 }
 if(pathname==='/desk-demo'){
  const key=await fixture(ctx,true);
  const links=['seat','manager'].map(view=>'<a href="/'+view+'?id='+key+'&dark">'+view+'</a>');
  return send(links.join(' '));
 }
 return false;
}
