import assert from 'node:assert/strict';
import {rankMembers} from '../../rankings/model.mjs';

const accounts=new Map([
  ['one',{realName:'玩家一',balance:8,attendanceCount:1}],
  ['two',{realName:'玩家二',balance:8,attendanceCount:15}],
  ['negative',{balance:-3}],
  ['inactive',{enabled:false,balance:100}]
]);
const rows=rankMembers([...accounts.keys(),'new'],accounts);
assert.deepEqual(rows.map(r=>[r.rank,r.points]),[[1,8],[1,8],[3,0],[4,-3]]);
assert.equal(rows.find(r=>r.uid==='two').attendance,15);
assert.equal(rows.find(r=>r.uid==='new').name,'姓名待匯入');
assert.equal(rows.find(r=>r.uid==='one').name,'玩家一');
assert.deepEqual(rankMembers([],accounts),[]);
console.log('排名、並列、未建帳、負點數及停用測試通過');
