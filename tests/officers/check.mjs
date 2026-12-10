import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {admin,base,change,call,seed} from './emulator.mjs';
const uid='check-'+randomUUID(),other='other-'+randomUUID(),probe='/officerTestData/check';
await seed(uid,'驗證社員');await seed(other,'第二位驗證社員');
const set=(actor,writes)=>call(actor,':commit','POST',{writes});
async function expect(response,code){
 const res=await response;assert.equal(res.status,code,await res.text());
}
try{
 await expect(call('owner',probe,'PATCH',{fields:{}}),200);
 await expect(call(null,'/clubRoles'),403);
 await expect(call(uid,'/clubRoles'),403);
 await expect(set(uid,change(uid,1,true,2026,uid)),403);
 await expect(set(admin,change(admin,1,true,2026)),403);
 await expect(set(admin,change('missing-member',1,true,2026)),403);
 await expect(set(admin,change(uid,1,true,2026).slice(0,1)),403);
 await expect(set(admin,change(uid,1,true,2026).slice(1)),403);
 const writes=change(uid,1,true,2026);
 await expect(set(admin,writes),200);
 await expect(call(uid,probe),200);
 await expect(call(uid,'/clubRoles/'+uid),403);
 await expect(set(uid,change(other,1,true,2026,uid)),403);
 const prior=writes[1].update.name.slice(base.length);
 await expect(call(admin,prior,'DELETE'),403);
 await expect(call(other,'/clubRoles/'+uid),403);
 const results=await Promise.all([1,2].map(()=>set(admin,change(uid,2,true,2027))));
 assert.equal(results.filter(r=>r.ok).length,1);
 await expect(set(admin,change(uid,3,false,2027)),200);
 await expect(call(uid,probe),403);
 await expect(call(admin,probe),200);
 const history=await (await call(admin,'/clubRoles/'+uid+'/events')).json();
 assert.deepEqual(history.documents.map(d=>d.fields.revision.integerValue).sort(),['1','2','3']);
 console.log('通過：訪客、一般社員、現任與卸任幹部、管理員、雙寫、不可變紀錄、續任及並行競爭。');
}finally{
 // Only remove this run’s synthetic identities and records from the loopback emulator.
 const events=await (await call('owner','/clubRoles/'+uid+'/events')).json();
 for(const d of events.documents||[])await call('owner',d.name.slice(base.length),'DELETE');
 for(const path of ['/clubRoles/'+uid,'/users/'+uid,'/users/'+other])await call('owner',path,'DELETE');
}
