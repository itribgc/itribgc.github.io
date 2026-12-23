// No production URLs, authentication or FCM calls. Emulator fixtures only.
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import {port,project,base,call,id,seedMember,token} from '../chat/emulator.mjs';
import {ADMIN_UID} from '../../admin/member-space-next/config.mjs';
import {seatTesters} from '../../meetings/config.mjs';
export {port,base,call,id,seedMember,ADMIN_UID,seatTesters};
assert.equal(port,8265);
assert.equal(project,'demo-club-chat');
const endpoint='http://127.0.0.1:'+port+'/v1/'+base;
export const ts=ms=>({timestampValue:new Date(ms).toISOString()});
// The legacy forum rules still check the original site policy on admin-only writes.
const adminLogin=readFileSync(new URL('../../assets/js/guide-editor.js',import.meta.url),'utf8').match(/const ADMIN_EMAIL\s*=\s*["']([^"']+)["']/)?.[1];
assert(adminLogin,'admin policy fixture missing');
export const emailed=uid=>uid===ADMIN_UID?adminLogin:uid+'@example.invalid';
export const makeToken=uid=>{
 const parts=token(uid).split('.'),data=JSON.parse(Buffer.from(parts[1],'base64url').toString());
 parts[1]=Buffer.from(JSON.stringify({...data,email:emailed(uid)})).toString('base64url');
 return parts.join('.');
};
export const push=[];
export const runtime={
 console,ScriptApp:{getOAuthToken:()=>{return 'local';}},
 Utilities:{
  DigestAlgorithm:{SHA_256:'sha256'},Charset:{UTF_8:'utf8'},
  formatDate:(date,tz,fmt)=>{
   assert.equal(tz,'Asia/Taipei');assert.equal(fmt,'yyyy/MM/dd');
   return new Date(date.getTime()+8*3600000).toISOString().slice(0,10).replaceAll('-','/');
  },
  computeDigest:(alg,s)=>Array.from(createHash(alg).update(s).digest())
 },
 UrlFetchApp:{fetch:(url,opts)=>{
  if(url.includes('fcm.googleapis.com')){
   push.push(JSON.parse(opts.payload).message.data);
   return {getResponseCode:()=>200,getContentText:()=>'{}'};
  }
  const path=url.split('/documents').slice(1).join('/documents');
  assert(path&&url.includes('/projects/demo-club-chat/databases/(default)/documents'));
  const command=process.platform==='win32'?'curl.exe':'curl';
  const out=execFileSync(command,['--noproxy','*','--max-time','12','-sS','-w','\n%{http_code}',
    '-H','Content-Type: application/json','-H','Authorization: Bearer owner',
    ...(opts.payload?['--data-binary','@-']:[]),endpoint+path],
   {encoding:'utf8',input:opts.payload||'',windowsHide:true,maxBuffer:16*1024*1024});
  const code=Number(out.trim().slice(-3)),body=out.slice(0,out.lastIndexOf('\n'));
  if(code>=400&&code!==404)console.warn('emulator '+path.slice(0,25)+' '+body.slice(0,180));
  return {getResponseCode:()=>code,getContentText:()=>body};
 }}
};
vm.createContext(runtime);
const src=['Code','MeetingForms','ClubOperations'].map(name=>readFileSync(new URL('../../server/notifications/'+name+'.gs',import.meta.url),'utf8')).join('\n');
vm.runInContext(src.replace(/const PROJECT = '[^']+';/,"const PROJECT = 'demo-club-chat';"),runtime);
export const fields=x=>runtime.opFields_(x);
export async function patch(path,data){
 const response=await call('owner','/'+path,'PATCH',{fields:fields(data)});
 assert(response.ok,'seed '+path+' '+response.status);
}
export async function raw(path){
 const r=await call('owner','/'+path);
 if(r.status===404)return null;
 assert(r.ok,'read '+r.status);return r.json();
}
export const read=async path=>runtime.opData_(await raw(path));
export const now=()=>({timestampValue:new Date().toISOString()});
export const writer=(path,data,transforms=[],options={})=>{
 const doc={update:{name:base+'/'+path,fields:fields(data)},...options};
 if(transforms.length)doc.updateTransforms=transforms.map(fieldPath=>({fieldPath,setToServerValue:'REQUEST_TIME'}));
 return doc;
};
export const update=(path,data,transforms=[],remove=[])=>writer(path,data,transforms,{updateMask:{fieldPaths:[...Object.keys(data),...remove]}});
export const del=path=>({delete:base+'/'+path});
export const query=(uid,path,method='GET',payload)=>fetch(endpoint+path,{method,
 headers:{Authorization:'Bearer '+makeToken(uid),'Content-Type':'application/json'},body:payload?JSON.stringify(payload):undefined});
export const write=(uid,...writes)=>query(uid,':commit','POST',{writes});
export let checks=0;
export async function check(p,expected,label){
 const r=await p;
 if(r.status!==expected){
  const data=await r.text();throw Error(label+': got '+r.status+' expected '+expected+' '+data.replace(/[a-zA-Z0-9]{25,}/g,'…').slice(0,700));
 }
 checks++;
}
export const grant=(p,label)=>check(p,200,label);
export const deny=(p,label)=>check(p,403,label);
export async function member(uid,staff=false,name=uid){
 await seedMember(uid,name);
 if(staff)await patch('clubRoles/'+uid,{active:true});
}
export const board=(sid,host,player,other)=>({
 id:sid,name:'週三例會',rev:1,status:'開放選位',pilotSeats:false,seatReaders:[],untilEnded:true,when:Date.parse('2026-12-22T19:00:00+08:00'),
 opens:Date.parse('2026-12-22T18:45:00+08:00'),location:'臺北',swap:true,cancel:true,
 roster:{[host]:'桌長甲',[player]:'社員乙',[other]:'社員丙'},
 tables:[{id:'A',name:'第 1 桌',order:1,host,capacity:5,chairs:5,closed:false,locked:[],holds:{},games:['太陽神','風聲']}],
 places:{[host]:{table:'A',seat:'1'},[player]:{table:'A',seat:'2'},[other]:{table:'A',seat:'3'},['~guest~'+player]:{table:'A',seat:'4'}}
});
