// Run only against the dedicated local demo-club-chat emulator. Drive is a stub.
// Install lesson-access.rules.fragment with SHA256('demo-only-'.padEnd(72,'_')).
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {randomUUID,createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {base,port,project,call,seedMember,token,commit,str} from '../chat/emulator.mjs';
import policy from '../../admin/member-lab/access-policy.js';
assert(project==='demo-club-chat'&&Number.isInteger(port)&&port>1024);
const admin=policy.ADMIN_UID,staff='lesson-staff',other='lesson-colleague',member='lesson-member';
const active=async(uid,on)=>assert.equal((await call('owner','/clubRoles/'+uid,'PATCH',{fields:{active:{booleanValue:on}}})).status,200);
const enable=async(uid,on)=>assert.equal((await call('owner','/clubAccess/'+uid,'PATCH',{fields:{enabled:{booleanValue:on}}})).status,200);
for(const u of [admin,staff,member,other])await seedMember(u,'測試');
await active(staff,true);await active(other,true);await enable(staff,true);
const hash=s=>createHash('sha256').update(s).digest('hex'),seal='demo-only-'.padEnd(72,'_');
const props=new Map([['version','catalog-video-1'],['seal',seal]]),uploads=new Map();
const driveId=()=>randomUUID().replaceAll('-','');
const folder='folder-only-for-testing',idx='/clubLessonIndexes/current';
const current=await call('owner',idx);
if(current.ok)await call('owner',idx,'DELETE'); // isolated local emulator only
let ready=false,limit=1e10,shareCount=0,drop=false,commitDrop=false,forged=false;
const response=(code,data,headers={})=>({getResponseCode:()=>code,getContentText:()=>JSON.stringify(data),getHeaders:()=>headers});
function firebaseTest(path,opts){
 const args=['--silent','--show-error','--noproxy','*','-X',opts.method.toUpperCase(),'-H','Authorization: '+opts.headers.Authorization.replace(/\.fixture$/,'.'),
    '-H','Content-Type: application/json','--write-out','\n%{http_code}','http://127.0.0.1:'+port+'/v1/'+base+path];
 if(opts.payload)args.push('--data-binary','@-');
 const run=spawnSync('curl',args,{encoding:'utf8',input:opts.payload,windowsHide:true});
 assert.equal(run.status,0);
 const text=run.stdout.trim(),code=Number(text.slice(-3)),body=JSON.parse(text.slice(0,-3));
 if(path===':commit'&&code!==200&&!forged)console.error('Commit rejected',code,body.error?.message?.slice(0,260));
 if(path===':commit'&&code===200&&commitDrop){commitDrop=false;throw Error('lost acknowledgement');}
 return response(code,body);
}
function fetchStub(url,o){
 if(url.startsWith('https://firestore.googleapis.com/v1/'+base))return firebaseTest(url.split(base)[1],o);
 assert(url.startsWith('https://www.googleapis.com/upload/drive/v3/files?'));
 assert.equal(o.headers.Authorization,'Bearer mock-owner');
 if(o.method==='post'){
  const data=JSON.parse(o.payload);
  assert.deepEqual(data.parents,[data.mimeType==='application/pdf'?folder+'-pdf':folder]);assert(['video/mp4','application/pdf'].includes(data.mimeType));
  const location=url+'&id='+data.id;
  uploads.set(data.id,{...data,ownedByMe:true,progress:0,total:Number(o.headers['X-Upload-Content-Length']),permissions:[{type:'user',role:'owner'}]});
  return response(200,{}, {Location:location});
 }
 const id=new URL(url).searchParams.get('id'),file=uploads.get(id),body=o.payload;
 if(file.progress===file.total)return response(410,{});
 if(body.length){
  assert.equal(o.headers['Content-Range'],'bytes '+file.progress+'-'+(file.progress+body.length-1)+'/'+file.total);
  file.progress+=body.length;
  if(file.progress===file.total)file.size=file.total;
  if(drop){drop=false;throw Error('lost part receipt');}
 }
 if(file.progress===file.total){file.size=file.total;return response(200,{id});}
 return response(308,{},file.progress?{Range:'bytes=0-'+(file.progress-1)}:{});
}
const server={console,Drive:{
 About:{get:()=>({user:{emailAddress:'test@example.invalid'},storageQuota:{usage:0,limit:String(limit)}})},
 Files:{generateIds:()=>({ids:[driveId()]}),create:f=>{assert.equal(f.mimeType,'application/vnd.google-apps.folder');return {id:f.appProperties.catalog==='rulebooks'?folder+'-pdf':folder};},
 get:id=>id===folder+'-pdf'?{id,ownedByMe:true,mimeType:'application/vnd.google-apps.folder',appProperties:{catalog:'rulebooks'},permissions:[{}]}:id===folder?{id,ownedByMe:true,mimeType:'application/vnd.google-apps.folder',appProperties:{catalog:'lessons'},permissions:[{}]}:
  {...uploads.get(id),videoMediaMetadata:ready?{width:1280,height:720,durationMillis:'72513'}:null,hasThumbnail:ready}},
 Permissions:{create:(perm,id)=>{assert.equal(perm.role,'reader');assert.equal(perm.type,'anyone');assert.equal(perm.allowFileDiscovery,false);
  assert(uploads.get(id)?.size>0);uploads.get(id).permissions.push(perm);shareCount++;return {id:'viewer'};}}
},PropertiesService:{getScriptProperties:()=>({getProperty:k=>props.get(k),setProperty:(k,v)=>props.set(k,v),deleteProperty:k=>props.delete(k)})},
 Utilities:{Charset:{UTF_8:'utf8'},DigestAlgorithm:{SHA_256:'sha256'},computeDigest:(_,v)=>[...Buffer.from(hash(v),'hex')],base64Decode:v=>[...Buffer.from(v,'base64')]},
 LockService:{getScriptLock:()=>({tryLock:()=>true,releaseLock(){}})},UrlFetchApp:{fetch:fetchStub},
 ContentService:{MimeType:{JSON:'json'},createTextOutput:s=>({setMimeType:()=>s})},ScriptApp:{getOAuthToken:()=>'mock-owner'}};
const code=fs.readFileSync(new URL('../../server/lessons/Code.gs',import.meta.url),'utf8').replace('projects/itribgc-0/databases/(default)/documents',base)
 .replace(/const OWNER_='[A-F0-9]+';/,"const OWNER_='"+hash('test@example.invalid').toUpperCase()+"';");
vm.runInNewContext(code,server);
const invoke=(uid,action,q={})=>{
 const payload={uid,token:token(uid)+'fixture',action,...q};
 const s=server.doPost({postData:{contents:JSON.stringify(payload)}});
 assert(!s.includes(seal)&&!s.includes('mock-owner')&&!s.includes('googleapis.com')&&(!payload.token||!s.includes(payload.token)));
 return JSON.parse(s);
};
for(const u of [admin,staff,other])assert.equal(invoke(u,'check').ok,true);
const anon=token(staff).split('.');
const claims=JSON.parse(Buffer.from(anon[1],'base64url'));
claims.firebase.sign_in_provider='anonymous';
anon[1]=Buffer.from(JSON.stringify(claims)).toString('base64url');
assert.equal(invoke(staff,'check',{token:anon.join('.')+'fixture'}).error,'denied');
assert.equal(invoke(member,'check').error,'denied');
assert.equal(invoke(staff,'check',{token:token(member)+'fixture'}).error,'denied');
assert.equal(invoke(staff,'check',{token:''}).error,'denied');
await enable(staff,false);assert.equal(invoke(staff,'check').error,'denied');await enable(staff,true);
const n=3*1024*1024,buf=Buffer.alloc(n);buf.write('ftyp',4);
const game={key:'avalon',title:'阿瓦隆',rev:0,bgg:128882,ext:'mp4',bytes:n+501,fingerprint:hash('demo'),job:driveId()};
const start=()=>invoke(staff,'start',game),step=(action,q={})=>invoke(staff,action,{job:game.job,...q});
limit=1024;assert.equal(start().error,'space');limit=1e10;
assert.equal(invoke(staff,'start',{...game,bytes:200000000}).error,'file');
assert.equal(invoke(staff,'start',{...game,ext:'html'}).error,'file');
assert.equal(start().offset,0);assert.equal(start().offset,0);assert.equal(uploads.size,1);
assert.equal(invoke(other,'probe',{job:game.job}).error,'expired');
assert.equal(invoke(staff,'start',{...game,job:driveId()}).error,'pending');
assert.equal(step('part',{offset:0,data:'bad'}).error,'file');
drop=true;assert.equal(step('part',{offset:0,data:buf.toString('base64')}).error,'temporary');
assert.equal(step('probe').offset,n);assert.equal(step('part',{offset:0}).offset,n);
assert.equal(invoke(staff,'check').pending.offset,n);
await active(staff,false);assert.equal(step('part',{offset:n}).error,'denied');await active(staff,true);
drop=true;assert.equal(step('part',{offset:n,data:Buffer.alloc(501).toString('base64')}).error,'temporary');
assert.equal(step('probe').offset,game.bytes);
assert.equal(step('finish').processing,true);assert.equal(shareCount,0);
assert.equal((await call(member,idx)).status,404);
await enable(staff,false);ready=true;assert.equal(step('finish').error,'denied');assert.equal(shareCount,0);await enable(staff,true);
commitDrop=true;assert.equal(step('finish').error,'temporary');
const ack=step('finish');assert.equal(ack.published,true,JSON.stringify(ack));
assert.equal(ack.clip.seconds,73);assert.equal(ack.clip.rev,1);assert.equal(shareCount,1);
assert.deepEqual(step('finish'),ack);assert.equal(shareCount,1);
let surface=await call(member,idx);assert.equal(surface.status,200);
const publicFields=await surface.text();
for(const forbidden of [staff,seal,game.job,'proof','uid','bytes','fingerprint','parents'])assert(!publicFields.includes(forbidden));
assert(publicFields.includes(ack.clip.drive));
for(const path of ['/clubLessonGate/'+staff,'/clubLessonRelay/last','/clubLessonChanges/'+game.job,'/clubLessonIndexes','/clubLessonChanges']){
 assert.equal((await call(member,path)).status,403,path);
}
assert.equal((await call(staff,'/clubLessonRelay/last')).status,403);
assert.equal((await call(other,'/clubLessonChanges/'+game.job)).status,403);
assert.equal((await call(null,idx)).status,403);
await enable(member,false);assert.equal((await call(member,idx)).status,403);await enable(member,true);
for(const uid of [admin,staff,member]){
 assert.equal((await call(uid,idx,'DELETE')).status,403);
 assert.equal((await commit(uid,[{update:{name:base+idx,fields:{key:str('fake'),clips:{mapValue:{fields:{}}}}}}])).status,403);
}
const mutate=(u,key,rev,action)=>invoke(u,action,{key,rev,job:driveId(),bgg:0});
// Even an officer reconstructing the complete three-write request without
// the private service seal must fail without modifying the public index.
forged=true;props.set('seal','fake'.padEnd(72,'x'));
assert.equal(mutate(staff,game.key,1,'hide').error,'denied');
assert.equal((await (await call(member,idx)).json()).fields.clips.mapValue.fields.avalon.mapValue.fields.rev.integerValue,'1');
forged=false;props.set('seal',seal);
assert.equal(mutate(other,game.key,0,'hide').error,'conflict');
assert.equal(mutate(member,game.key,1,'hide').error,'denied');
assert.equal(mutate(other,'?隔離測試.一',0,'hide').clip.rev,1);
assert.equal(mutate(staff,game.key,1,'hide').clip.mode,'hide');
assert.equal(mutate(admin,game.key,2,'base').clip.rev,3);
assert.equal((await call('owner',idx)).status,200);
assert.equal(shareCount,1);assert.equal(uploads.size,1);
console.log('OK: mocked Drive, real local rules, publisher, roles, annual access, isolation, quota, resume, retries, metadata, CAS, hide and restore');

// Test the independent PDF channel with an invalid header, truncated tail,
// permission change during upload, lost receipt, and a same-job retry.
const pdf={job:driveId(),title:'測試規則',bytes:n+200,fingerprint:hash('document')};
const pdfOp=(op,q={})=>invoke(staff,'pdf'+op,{job:pdf.job,...q});
assert.equal(invoke(member,'manualSources').error,'denied');
assert.equal(invoke(member,'pdfStart',pdf).error,'denied');
assert.equal(pdfOp('Start',{...pdf,bytes:26*1024*1024}).error,'file');
assert.equal(pdfOp('Start',pdf).offset,0);
assert.equal(invoke(other,'pdfProbe',{job:pdf.job}).error,'expired');
assert.equal(pdfOp('Part',{offset:0,data:buf.toString('base64')}).error,'file');
const documentBytes=Buffer.alloc(n,32);documentBytes.write('%PDF-1.7\n');
drop=true;
assert.equal(pdfOp('Part',{offset:0,data:documentBytes.toString('base64')}).error,'temporary');
assert.equal(pdfOp('Probe').offset,n);
assert.equal(pdfOp('Part',{offset:n,data:Buffer.alloc(200,32).toString('base64')}).error,'file');
const end=Buffer.alloc(200,32);end.write('%%EOF\n',194);
assert.equal(pdfOp('Part',{offset:n,data:end.toString('base64')}).offset,pdf.bytes);
await active(staff,false);assert.equal(pdfOp('Finish').error,'denied');await active(staff,true);
const book=pdfOp('Finish');
assert(book.published&&uploads.has(book.drive));
assert.equal(pdfOp('Start',pdf).offset,pdf.bytes);
assert.equal(pdfOp('Finish').drive,book.drive);assert.equal(shareCount,2);
assert.equal(uploads.get(book.drive).parents[0],folder+'-pdf');
assert.equal(invoke(staff,'probe',{job:pdf.job}).error,'expired');
console.log('OK: separate PDF folder, type and size, part retry, access revocation and idempotent sharing');
