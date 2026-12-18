import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {listenMembers} from '../../admin/officers/store.mjs';

test('use the imported account mapping, never the nickname; use enrollment only if needed',async()=>{
 const subs={},reads=[],data={m1:{realName:'錯誤備援'},m2:{realName:'設定姓名'}};
 const db={collection:col=>({
  onSnapshot(cb){subs[col]=fields=>cb({metadata:{},docs:Object.entries(fields).map(([id,value])=>({id,data:()=>value}))});return ()=>delete subs[col];},
  doc(uid){assert.equal(col,'memberNames');reads.push(uid);return {get:async()=>({data:()=>data[uid]})};}
 })};
 let latest;
 const stop=listenMembers(db,rows=>{latest=rows;},assert.fail);
 subs.users({m1:{displayName:'同名'},m2:{displayName:'同名'},m3:{}});
 subs.clubRoles({m2:{active:true}});
 subs.pilotMemberPoints({m1:{realName:' 匯入姓名 '}});
 await new Promise(resolve=>setImmediate(resolve));
 assert.deepEqual(latest.map(r=>r.realName),['匯入姓名','設定姓名','未登錄']);
 assert.equal(latest[1].role.active,true);
 subs.clubRoles({});
 subs.pilotMemberPoints({m1:{realName:'匯入姓名'},m2:{realName:'新匯入'}});
 assert.equal(latest[1].realName,'新匯入');
 assert.deepEqual(reads,['m2','m3']);
 stop();assert.deepEqual(Object.keys(subs),[]);
});
test('name search and confirmation do not disclose internal identifiers',async()=>{
 const app=await readFile(new URL('../../admin/officers/app.mjs',import.meta.url),'utf8');
 assert.match(app,/搜尋站內 ID 或真實姓名/);
 assert.match(app,/confirm\(.*m\.realName/);
 assert.doesNotMatch(app,/confirm\(.*m\.uid|textContent=.*m\.uid|m\.name\+' '\+m\.uid/);
});
