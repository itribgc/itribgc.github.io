// Run with the assembled pilot rules and a loopback-only Firestore emulator.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {base,call,commit,id,port,seedMember,str} from '../chat/emulator.mjs';
import {seatTesters} from '../../meetings/config.mjs';
import {coverId,isCover} from '../../meetings/cover-store.mjs';

assert.ok(port===8265||port===8262);
const publicTest=port===8262;
const [tester]=Object.keys(seatTesters);
const officer='officer'+id(),ordinary='member'+id();
const image='data:image/webp;base64,'+readFileSync(new URL('../../meetings/covers/azul.webp',import.meta.url)).toString('base64');
assert.ok(isCover(image));
const path='/meetingGameCovers/'+await coverId('隔離測試'+id());
const put=(rev=1,picture=image,extra={},key=path)=>({
 update:{name:base+key,fields:{image:str(picture),rev:{integerValue:String(rev)},...extra}},
 updateTransforms:[{fieldPath:'at',setToServerValue:'REQUEST_TIME'}]
});
let count=0;
async function check(response,expected=403){
 const r=await response;
 assert.equal(r.status,expected,(await r.text()).slice(0,250));
 count++;
}
for(const uid of [tester,officer,ordinary])await seedMember(uid,'模擬社員');
const grant=async(active)=>check(call('owner','/clubRoles/'+officer,'PATCH',{fields:{active:{booleanValue:active}}}),200);
await grant(true);
const levelKey='/meetingGameCovers/'+await coverId(id());
function rating(rev,value,withImage=false){
 const write=put(rev,image,{weight100:value},levelKey);
 if(!withImage)delete write.update.fields.image;
 return write;
}
const score=n=>({integerValue:String(n)});
for(const value of [score(0),score(99),score(501),str('3'),{doubleValue:112.5}])
 await check(commit(officer,[rating(1,value)]));
await check(commit(tester,[rating(1,score(311))]));
await check(commit(ordinary,[rating(1,score(311))]));
await check(commit(officer,[rating(1,score(100))]),200);
await check(call(tester,levelKey),200);
await check(call(ordinary,levelKey),publicTest?200:403);
await check(commit(officer,[rating(2,score(500),true)]),200);
await check(commit(officer,[rating(2,score(351),true)]));
await check(commit(officer,[rating(3,score(201))]));
await check(commit(officer,[put(3,image,{},levelKey)]));
await check(commit(officer,[rating(3,{nullValue:null},true)]),200);
await check(call(officer,path),404);
await check(commit(tester,[put()]));
await check(commit(ordinary,[put()]));
await check(commit(officer,[put(1,image,{},'/meetingGameCovers/incorrect')]));
await check(commit(officer,[put(1,'data:image/webp;base64,'+'A'.repeat(80))]));
await check(commit(officer,[put(1,'data:image/svg+xml;base64,'+'B'.repeat(80))]));
await check(commit(officer,[put(1,image.slice(0,80)+'A'.repeat(24000))]));
await check(commit(officer,[put(1,image,{name:str('不可儲存姓名')})]));
await check(commit(officer,[put(3)]));
await check(commit(officer,[put()]),200);
await check(call('',path));
await check(call(tester,path),200);
await check(call(ordinary,path),publicTest?200:403);
await check(call(tester,'/meetingGameCovers'));
await check(call(officer,'/meetingGameCovers'));
await check(commit(tester,[put(2)]));
await check(commit(officer,[put(1)]));
await check(commit(officer,[put(3)]));
const race=await Promise.all([commit(officer,[put(2)]),commit(officer,[put(2)])]);
assert.deepEqual(race.map(r=>r.status).sort(),[200,403]);
await check(call(officer,path,'DELETE'));
await check(call('owner','/clubAccess/'+officer,'PATCH',{fields:{enabled:{booleanValue:false}}}),200);
await check(call(officer,path));
await check(commit(officer,[put(3)]));
await check(call('owner','/clubAccess/'+officer,'PATCH',{fields:{enabled:{booleanValue:true}}}),200);
await check(commit(officer,[put(3)]),200);
await grant(false);
await check(commit(officer,[put(4)]));
const doc=(await (await call(tester,path)).json()).fields;
assert.equal(doc.rev.integerValue,'3');assert.equal(doc.image.stringValue,image);
console.log('通過 '+count+' 項封面權限與儲存檢查。兩筆同版更新只有一筆成功，拒絕舊版覆寫、越權操作與不合格式的圖片。');
