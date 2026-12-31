// Isolated test only. Load the rulebook fragment on the current emulator base.
import assert from 'node:assert/strict';
import {createHash,randomUUID} from 'node:crypto';
import {base,project,call,seedMember,commit,str} from '../chat/emulator.mjs';
import policy from '../../admin/member-lab/access-policy.js';
assert.equal(project,'demo-club-chat');
const staff='rulebook-officer',member='rulebook-member',admin=policy.ADMIN_UID;
for(const uid of [staff,member,admin])await seedMember(uid,'隔離測試');
const flag=async(path,key,b)=>assert.equal((await call('owner','/'+path+'/'+staff,'PATCH',{fields:{[key]:{booleanValue:b}}})).status,200);
await flag('clubRoles','active',true);await flag('clubAccess','enabled',true);
const key=createHash('sha256').update(randomUUID()).digest('hex'),name='規則書測試',doc='/clubRulebooks/'+key,idx='/clubRulebookNames/current';
const url='https://rules.example.org/中文規則.pdf?download=1';
const stringMap=fields=>({mapValue:{fields}}),integer=n=>({integerValue:String(n)});
function changes(rev,book={},hidden=false){
 const head={name:str(name),hidden:{booleanValue:hidden}},title=hidden?'':name;
 const stamp=[{fieldPath:'at',setToServerValue:'REQUEST_TIME'}];
 return [
  {update:{name:base+'/meetingGameLibrary/'+key,fields:{...head,key:str(name),how:str(''),tip:str(''),rev:integer(rev)}},updateTransforms:stamp},
  {update:{name:base+'/meetingGameTitles/'+key,fields:{name:str(title)}}},
  {update:{name:base+doc,fields:{...head,kind:str('pdf'),provider:str('link'),url:str(url),lang:str('zh-Hant'),bgg:integer(0),...book}},updateTransforms:stamp},
  {update:{name:base+idx,fields:{key:str(key),names:stringMap({[key]:str(title)})}},updateMask:{fieldPaths:['key','names.'+String.fromCharCode(96)+key+String.fromCharCode(96)]}}
 ];
}
const expect=async(v,code)=>{
 const response=await v;
 if(response.status!==code)throw Error(response.status+' instead of '+code+' '+(await response.text()).slice(0,350));
};
await expect(call(staff,doc),404);
await expect(commit(member,changes(1)),403);
await expect(commit(staff,changes(1).slice(2)),403);
for(const value of ['http://notsecure.example.org/test.pdf','javascript:alert(1)','https://localhost/f.pdf','https://127.0.0.1/f','https://user:pass@domain.tld/test.pdf','https://hostname.local/f']){
 await expect(commit(staff,changes(1,{url:str(value)})),403);
}
await expect(commit(staff,changes(1,{name:str('不符')})),403);
await expect(commit(staff,changes(1,{kind:str('drive')})),403);
await expect(commit(staff,changes(1,{privateKey:str('test')})),403);
await expect(commit(staff,changes(1)),200);
await expect(call(member,idx),200);
await expect(call(member,doc),200);
await expect(call(member,'/meetingGameLibrary/'+key),403);
await expect(call(null,doc),403);
await expect(call(member,'/clubRulebooks'),403);
await expect(call(staff,doc,'DELETE'),403);
await expect(commit(member,changes(2)),403);
await expect(commit(staff,changes(2).slice(2)),403);
await expect(commit(staff,changes(2,{kind:str('web'),url:str('https://publisher.example.org/games/321')})),200);
await expect(commit(staff,changes(3,{kind:str('drive'),provider:str('upload'),url:str('https://drive.google.com/file/d/abcdefghijklmnopqrstuvwxyz/view?resourcekey=abcXYZ')})),200);
await expect(commit(admin,changes(4,{kind:str('pdf'),provider:str('pwud'),url:str('https://pwud.ga/rules/leaves-zh-hant.pdf')})),200);
const idxEdit=changes(5);
idxEdit[3].update.fields.names.mapValue.fields.other=str('oops');
idxEdit[3].updateMask.fieldPaths.push('names.other');
await expect(commit(admin,idxEdit),403);
await flag('clubRoles','active',false);
await expect(commit(staff,changes(5)),403);
await flag('clubRoles','active',true);await flag('clubAccess','enabled',false);
await expect(commit(staff,changes(5)),403);
await flag('clubAccess','enabled',true);
await expect(commit(staff,changes(5,{},true)),200);
await expect(call(member,doc),403);
await expect(call(staff,doc),200);
await expect(commit(admin,changes(6)),200);
await expect(call(member,doc),200);
console.log('PASS: rulebook separation, rights, revocation, URL types, private data, atomic publication, hide and restore.');
