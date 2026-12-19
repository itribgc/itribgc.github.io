// Isolated demo project only. No production identifiers or account writes.
import assert from 'node:assert/strict';
import {port,project,base,call,commit,id,seedMember,str} from '../chat/emulator.mjs';
import {seatTesters} from '../../meetings/config.mjs';
import {coverId} from '../../meetings/cover-store.mjs';
assert.ok(port>=8381&&port<=8385&&project==='demo-club-chat');
const [pilot]=Object.keys(seatTesters),staff='staff'+id(),regular='user'+id();
for(const user of [pilot,staff,regular])await seedMember(user,'模擬玩家');
async function expect(action,code){
 const response=await action;
 assert.equal(response.status,code);
 if(code===200)return response.json();
}
const seed=(collection,uid,fields)=>expect(call('owner','/'+collection+'/'+uid,'PATCH',{fields}),200);
const bool=booleanValue=>({booleanValue});
await seed('clubRoles',staff,{active:bool(true)});
const name='社團自建'+id(),key=await coverId(name);
const staffPath='/meetingGameLibrary/'+key,searchPath='/meetingGameTitles/'+key;
const write=(path,fields)=>({update:{name:base+path,fields}});
const title=(text=name,extra={})=>write(searchPath,{name:str(text),...extra});
const record=(rev,hidden=false)=>({...write(staffPath,{name:str(name),key:str(name),how:str('玩法'),
 tip:str('攻略'),hidden:bool(hidden),rev:{integerValue:String(rev)}}),updateTransforms:[{fieldPath:'at',setToServerValue:'REQUEST_TIME'}]});
const list=(uid,limit=40,collectionId='meetingGameTitles')=>call(uid,':runQuery','POST',{structuredQuery:{from:[{collectionId}],limit}});
await expect(commit(staff,[title()]),403);
await expect(commit(staff,[record(1),title('錯字')]),403);
await expect(commit(staff,[record(1),title()]),200);
await expect(commit(pilot,[title()]),403);
await expect(commit(staff,[title(name,{notes:str('不可公開')})]),403);
await expect(commit(staff,[title('')]),403);
await expect(list(pilot,41),403);
await expect(list(regular),403);
await expect(list(null),403);
await expect(call(pilot,staffPath),403);
await expect(list(pilot,20,'meetingGameLibrary'),403);
await expect(call(pilot,searchPath),403);
const rows=await expect(list(pilot),200);
const item=rows.find(r=>r.document?.name===base+searchPath);
assert.deepEqual(item.document.fields,{name:str(name)});
await expect(commit(staff,[record(2,true),title('')]),200);
await expect(commit(staff,[title()]),403);
await expect(commit(staff,[record(3),title()]),200);
await seed('clubAccess',pilot,{enabled:bool(false)});
await expect(list(pilot),403);
await seed('clubAccess',pilot,{enabled:bool(true)});
await expect(list(pilot),200);
if(process.argv.includes('--fields')){
 const num=n=>({integerValue:String(n)});
 const info={displayName:str('社團桌遊 A'),bggId:num(421),ruleSource:{mapValue:{fields:{
  page:str('194_421_1830-railways-and-robber-barons.html'),file:str('rules_zh_1830_3118.md'),
  language:str('zh-Hans'),section:num(1)
 }}}};
 function put(rev,fields=info){
  const command=record(rev);
  Object.assign(command.update.fields,fields);
  return [command];
 }
 for(const user of [regular,pilot])await expect(commit(user,put(4)),403);
 await expect(commit(staff,put(4)),200);
 await expect(commit(staff,put(4)),403);
 for(const extra of [{displayName:str('')},{displayName:str('名'.repeat(201))},{bggId:num(-1)},
  {bggId:num(422)},{bggId:str('421')},{name:str('竄改既有索引')},{unknown:str('X')},
  {ruleSource:str('https://example.org/')}]){
  await expect(commit(staff,put(5,{...info,...extra})),403);
 }
 for(const invalid of [{page:str('194_421_../.html')},{page:str('https://example.org/rule.html')},
  {language:str('en')},{file:str('rules_en_sample.md')},{section:num(0)},{section:num(101)},{url:str('extra')}]){
  const forged=structuredClone(info);
  Object.assign(forged.ruleSource.mapValue.fields,invalid);
  await expect(commit(staff,put(5,forged)),403);
 }
 await seed('clubAccess',staff,{enabled:bool(false)});
 await expect(commit(staff,put(5)),403);
 await seed('clubAccess',staff,{enabled:bool(true)});
 await expect(commit(staff,put(5,{bggId:num(0)})),200);
 await expect(commit(staff,[record(6)]),200);
 console.log('通過顯示名稱、BGG、規則來源驗證、拒絕社員寫入、停權幹部、路徑不符與舊版本衝突。');
}
console.log('通過授權名單、停權與復權、每頁上限、索引與來源一致、隱藏及復原、拒絕夾帶欄位與存取後台。');
