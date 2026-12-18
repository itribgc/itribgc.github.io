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
console.log('通過授權名單、停權與復權、每頁上限、索引與來源一致、隱藏及復原、拒絕夾帶欄位與存取後台。');
