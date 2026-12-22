import assert from 'node:assert/strict';
import test from 'node:test';
import {editRegistration} from '../../registrations/manage.mjs';
import {watchRegistration} from '../../registrations/current.mjs';

const stamp=ms=>({toMillis:()=>ms,isEqual:other=>ms===other?.toMillis()});
const open={state:'open',title:'週三例會',opens:stamp(Date.parse('2025-10-01T00:00Z')),
  deadline:stamp(Date.parse('2090-06-10T15:59:31.123Z')),starts:null};
const active=()=>true;
const save=(db,title,value,guard=active)=>editRegistration(db,'testRound',open,title,value,guard);
const dbFor=(current,writes)=>({runTransaction:work=>work({
  get:async()=>({data:()=>current}),
  update:(ref,fields)=>writes.push({ref,fields})
})});

test('unchanged input skips the transaction and a rename preserves the exact cutoff',async()=>{
  const minute='2090-06-10T23:59',writes=[];
  assert.equal(await save(null,open.title,minute),false);
  assert.equal(await save(dbFor(open,writes),'  期末例會  ',minute),true);
  assert.deepEqual(writes,[{ref:'testRound',fields:{title:'期末例會'}}]);
  await assert.rejects(save(null,'　',minute),/例會名稱/);
  await assert.rejects(save(null,'新名稱',''),/報名截止/);
});

test('a retry with newer staff edits, a closed form or a stale page never overwrites the round',async()=>{
  const writes=[];
  for(const next of [{title:'別人已改名'},{deadline:stamp(open.deadline.toMillis()+1)},{state:'closed'},
    {deletedAt:stamp(Date.now())},{seatingId:'draft'},{deadline:stamp(Date.now()-1000)}]){
    await assert.rejects(save(dbFor({...open,...next},writes),'變更','2090-06-10T23:59'),/已變更|截止或關閉/);
  }
  await assert.rejects(save(dbFor(open,writes),'變更','2090-06-10T23:59',()=>false),/切換/);
  assert.deepEqual(writes,[]);
});

test('moving the cutoff keeps the same draft until the new deadline',t=>{
  t.mock.timers.enable({apis:['Date','setTimeout'],now:2000});
  const watch={};
  const doc=key=>({id:key,onSnapshot(_,next){watch[key]=data=>next({metadata:{},exists:true,data:()=>data});return ()=>{};}});
  const db={collection:()=>({doc})};
  let rendered=0,current,shown;
  const detail={replaceChildren(){},querySelector:()=>null};
  const old=globalThis.document;
  globalThis.document={addEventListener(){},removeEventListener(){}};
  const stop=watchRegistration({db,rounds:{doc},detail,active,say:()=>{}},async(r,ref,valid)=>{
    rendered++;shown=r;current=valid;
  });
  t.after(()=>{
    stop();
    if(old===undefined)delete globalThis.document;
    else globalThis.document=old;
  });
  watch.current({sid:'sample'});
  const round={...open,opens:stamp(1000),deadline:stamp(3000)};
  watch.sample(round);
  watch.sample({...round,deadline:stamp(8000),title:'延長'});
  t.mock.timers.tick(1200);
  assert.equal(current(),true);
  assert.equal(shown.title,'延長');
  assert.equal(shown.deadline.toMillis(),8000);
  watch.sample({...round,deadline:stamp(4000)});
  assert.equal(rendered,1);
  t.mock.timers.tick(850);
  assert.equal(current(),false);
  assert.equal(detail.textContent,'目前沒有例會可以報名');
});
