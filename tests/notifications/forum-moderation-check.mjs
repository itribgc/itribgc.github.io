// Run on the loopback candidate emulator after tests/notifications/preview.mjs.
import assert from 'node:assert/strict';
import {port,project,base,id,call,commit,str,seedMember} from '../chat/emulator.mjs';
import policy from '../../admin/member-lab/access-policy.js';
assert.equal(project,'demo-club-chat');
assert.equal(port,8277);
const admin=policy.ADMIN_UID, author='erase'+id(), other='localFawn', staff='localOwl';
const root=id(), liked=id(), second=id(), gray=id(), original=id(), news=id();
const comment=cid=>'/comments/'+cid;
const score='/forumCommentXp/'+author;
const del=cid=>({delete:base+comment(cid)});
const credit=(last,n)=>({
  update:{name:base+score,fields:{last:str(last),total:{integerValue:String(n)}}},
  updateTransforms:[{fieldPath:'at',setToServerValue:'REQUEST_TIME'}]
});
const deny=async action=>assert.equal((await action).status,403);
const ok=async action=>assert.equal((await action).status,200);
const seed=async(cid,n,extra={})=>ok(call('owner',comment(cid),'PATCH',{fields:{
  postPath:str('guide:isolated'),uid:str(author),content:str('隔離留言'),likeCount:{integerValue:String(n)},...extra
}}));
await seedMember(author,'測試作者');
await seed(root,0);
await seed(liked,3);
await seed(second,2);
await seed(gray,0,{content:str(''),deletedAt:{timestampValue:new Date().toISOString()}});
await seed(original,0,{postPath:str('/example/old/')});
await ok(call('owner','/clubNewsActivity/staff/comments/'+news,'PATCH',{fields:{uid:str(author),postPath:str('news:test')}}));
for(const who of [author,other,staff,null]){
  await deny(call(who,comment(root),'DELETE'));
  await deny(call(who,comment(gray),'DELETE'));
  await deny(commit(who,[del(liked),credit(liked,3)]));
}
await deny(call(admin,comment(original),'DELETE'));
await deny(call(admin,'/clubNewsActivity/staff/comments/'+news,'DELETE'));
await deny(commit(admin,[credit(liked,3)]));
await deny(commit(admin,[del(liked)]));
await deny(commit(admin,[del(liked),credit(liked,5)]));
await deny(commit(admin,[del(liked),del(second),credit(liked,3)]));
await ok(call(author,comment(liked)));
await ok(commit(admin,[del(liked),credit(liked,3)]));
await deny(commit(admin,[del(liked),credit(liked,3)]));
await deny(commit(admin,[del(second),credit(second,2)]));
await ok(commit(admin,[del(second),credit(second,5)]));
await ok(call(admin,comment(root),'DELETE'));
await ok(call(admin,comment(gray),'DELETE'));
await deny(call(author,score,'DELETE'));
await deny(call(admin,score,'DELETE'));
await deny(call(other,'/forumCommentXp'));
await deny(call(null,score));
assert.equal((await (await call(author,score)).json()).fields.total.integerValue,'5');
assert.equal((await call('owner',comment(liked))).status,404);
console.log('PASS administrator-only forum removal, unrelated scopes denied, atomic historical likes, replay and rollback');
