import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {base,call,commit,id,port,seedMember,str} from '../chat/emulator.mjs';
assert.equal(port,8265);
const release=readFileSync(process.argv[2],'utf8').replaceAll('\r','');
const fragment=readFileSync(new URL('./access.rules.fragment',import.meta.url),'utf8').replaceAll('\r','');
const hasEnrollment=release.includes('function admitted()');
if(hasEnrollment){
  assert.ok(release.includes(fragment.slice(fragment.indexOf('function siteAccess()')).replace('function siteAccess()','function admitted()')));
  assert.equal([...release.matchAll(/function admitted\(\)/g)].length,1);
}else assert.ok(release.includes(fragment));
const definitions=[...release.matchAll(/function siteAccess\(\)\s*\{([^}]+)\}/g)];
assert.equal(definitions.length,1);
assert.match(definitions[0][1],hasEnrollment?/return admitted\(\) && .*cabinAdmin\(\)[\s\S]*memberNames/:/return request.auth != null/);
assert.doesNotMatch(definitions[0][1],/siteAccess\s*\(/);
console.log('PASS full release has one nonrecursive siteAccess definition');
const admin='oZ47YsZDQSdXPgu5igBFk7L3Rrf2',officer=id(),member=id(),second=id();
for(const uid of [admin,officer,member,second])await seedMember(uid,'模擬社員');
for(const uid of [officer,second])await call('owner','/clubRoles/'+uid,'PATCH',{fields:{active:{booleanValue:true}}});
function change(actor,uid,enabled,year=2027){
  const event=id(),name=base+'/clubAccess/'+uid;
  const fields={actor:str(actor),year:{integerValue:String(year)},enabled:{booleanValue:enabled},event:str(event)};
  return [name,name+'/events/'+event].map(path=>({update:{name:path,fields},updateTransforms:[{fieldPath:'at',setToServerValue:'REQUEST_TIME'}]}));
}
async function check(p,status){const r=await p;assert.equal(r.status,status,await r.text());}
await check(call(member,'/users/'+member),200);
await check(call('owner','/guides/example','PATCH',{fields:{status:str('published'),authorUid:str(admin)}}),200);
await check(call(member,'/guides/example'),200);
await check(call(member,'/clubAccess'),403);
await check(commit(member,change(member,second,false)),403);
await check(commit(officer,change(officer,admin,false)),403);
await check(commit(admin,change(admin,admin,false)),403);
await check(commit(officer,change(officer,member,false).slice(0,1)),403);
await check(commit(officer,change(officer,member,false)),200);
await check(call(member,'/clubAccess/'+member),200);
for(const path of ['/users/'+member,'/comments','/guides/example','/postStats','/clubRoles/'+member])await check(call(member,path),403);
await check(commit(member,change(member,member,true)),403);
await check(commit(second,change(second,officer,false)),200);
await check(commit(officer,change(officer,member,true)),403);
await check(call(officer,'/pilotMemberPoints'),403);
await check(commit(admin,change(admin,officer,true,2028)),200);
await check(commit(officer,change(officer,member,true,2028)),200);
await check(call(member,'/users/'+member),200);
const history=await (await call(admin,'/clubAccess/'+member+'/events')).json();
assert.equal(history.documents.length,2);
console.log('PASS access, protected admin, suspended officer, restoration, history');
