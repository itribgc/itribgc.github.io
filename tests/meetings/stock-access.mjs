// Only the fixed isolated Firestore project. Never use real responses.
import assert from 'node:assert/strict';
import {port,project,base,call,commit,id,seedMember,str} from '../chat/emulator.mjs';
import {seatTesters} from '../../meetings/config.mjs';
import policy from '../../admin/member-lab/access-policy.js';
assert.equal(port,8385);
assert.equal(project,'demo-club-chat');
const admin=policy.ADMIN_UID,staff='staff'+id(),regular='ordinary'+id(),pilot=Object.keys(seatTesters);
const path='/meetingClubGames/current';
const write=(rev,titles='範例甲；範例乙;顯示名稱',extra={})=>({
 update:{name:base+path,fields:{rev:{integerValue:String(rev)},titles:str(titles),...extra}},
 updateTransforms:[{fieldPath:'at',setToServerValue:'REQUEST_TIME'}]
});
const expect=async(task,status)=>{
 const reply=await task;
 assert.equal(reply.status,status);
};
const enable=(user,value)=>expect(call('owner','/clubAccess/'+user,'PATCH',{fields:{enabled:{booleanValue:value}}}),200);
for(const user of [admin,staff,regular,...pilot])await seedMember(user,'模擬玩家');
await expect(call('owner','/clubRoles/'+staff,'PATCH',{fields:{active:{booleanValue:true}}}),200);
await call('owner',path,'DELETE');
for(const uid of [...pilot,regular,null])await expect(commit(uid,[write(1)]),403);
await expect(commit(staff,[write(1)]),200);
for(const uid of [admin,staff,...pilot])await expect(call(uid,path),200);
for(const uid of [regular,null])await expect(call(uid,path),403);
await expect(call(staff,'/meetingClubGames/other'),403);
await expect(call(staff,'/meetingClubGames'),403);
await expect(call(admin,path,'DELETE'),403);
for(const titles of ['a;b;c','a；','；',';name','甲\n乙','<test>','x'.repeat(120001)])
 await expect(commit(staff,[write(2,titles)]),403);
for(const data of [{extra:str('test')},{titles:{integerValue:'0'}}])
 await expect(commit(staff,[write(2,'甲',data)]),403);
await expect(commit(admin,[{update:write(2).update}]),403);
await expect(commit(staff,[write(1)]),403);
await expect(commit(admin,[write(2,'')]),200);
await enable(staff,false);
await expect(commit(staff,[write(3)]),403);
await expect(call(staff,path),403);
await enable(staff,true);
await enable(pilot[1],false);
await expect(call(pilot[1],path),403);
await enable(pilot[1],true);
await expect(call(pilot[1],path),200);
const replies=await Promise.all([admin,staff].map(u=>commit(u,[write(3)])));
assert.deepEqual(replies.map(r=>r.status).sort(),[200,403]);
console.log('通過社產管理、三個報名測試身分、一般社員、訪客、年度停復權、非預期欄位、刪除及並行修改。');
