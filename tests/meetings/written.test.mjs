import assert from 'node:assert/strict';
import test from 'node:test';
import {isWritten,writtenBook,validBody,validateHTML} from '../../meetings/rulebooks/written-store.mjs';
import {validManual} from '../../meetings/rulebooks/manual-source.mjs';
import {manualStore} from '../../meetings/rulebooks/manual-store.mjs';

test('written references are distinct from URLs and require a positive version',()=>{
 const book=writtenBook();
 assert(isWritten(book));assert(!validManual(book));
 assert.equal(writtenBook(book.textRev).textRev,2);
 for(const changed of [{kind:'pdf'},{url:'https://example.org/'},{provider:'link'},{textRev:0},{textRev:2.5},{lang:'other'}])
  assert(!isWritten({...book,...changed}));
 assert.throws(()=>writtenBook(-1));
 assert.throws(()=>writtenBook(Number.MAX_SAFE_INTEGER));
});
test('validate the compressed HTML UTF-8 byte limit and refuse stale bodies',()=>{
 const max='圖'.repeat(240000);
 assert.equal(validateHTML(max),max);
 for(const input of ['','   ',0,{},max+'!'])assert.throws(()=>validateHTML(input));
 assert.throws(()=>validBody({rev:3,html:'新稿'},2));
 const raw={rev:2,html:'<p>圖文</p>',other:'staff-only'};
 assert.deepEqual(validBody(raw,2),{rev:2,html:'<p>圖文</p>'});
});
test('catalogue summaries are small, text is fetched only by an explicit read, with fresh access checks',async()=>{
 let active=true;
 const storage=new Map(),reads=[];
 const db={collection:c=>({doc:k=>({path:c+'/'+k,async get(opts){
  assert.equal(opts.source,'server');reads.push(c);
  const data=storage.get(c+'/'+k);return {exists:!!data,data:()=>data};
 }})})};
 const previous=globalThis.firebase;
 try{
  globalThis.firebase={firestore:{FieldValue:{serverTimestamp:()=>1}}};
  const store=manualStore(db,()=>active);
  const name='圖文測試卡',html='<p>目標</p>',book=writtenBook();
  const write=await store.stage(name,false,{},book,html);
  write({set(ref,v){storage.set(ref.path,v);}});
  assert.equal(storage.size,3);
  for(const [path,value] of storage)if(!path.startsWith('clubRulebookTexts/'))assert(!JSON.stringify(value).includes(html));
  await store.load();await store.load();
  assert.deepEqual(reads,['clubRulebookNames']);
  assert.equal(store.formats.get(name),'written/zh-Hant');
  const item=await store.get(name);
  assert(isWritten(item));assert.equal(reads.length,2);
  await store.get(name);
  assert.equal(reads.length,2);
  assert.deepEqual(await store.text(name,item.textRev),{html,rev:1});
  assert.equal(reads.at(-1),'clubRulebookTexts');
  await assert.rejects(store.text(name,2));
  const count=reads.length;active=false;
  await assert.rejects(store.text(name,1));
  assert.equal(reads.length,count);
  store.close();
  assert.equal(store.names.size,0);assert.equal(store.formats.size,0);
 }finally{globalThis.firebase=previous;}
});
