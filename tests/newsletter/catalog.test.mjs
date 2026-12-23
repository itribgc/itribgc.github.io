import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,statSync} from 'node:fs';
import {
  details,defaultTitle,periodKey,periodFromFile,originals,validId,issueLink,
  mergeIssues,resolveIssue,sizeText,PART
} from '../../newsletter/catalog.mjs';
import {cleanLink} from '../../news/content.mjs';
import {checksum,download,issue,issues} from '../../newsletter/store.mjs';

const id='news1234567890news01';
const doc=(id,data)=>({id,data:()=>data});
test('existing issues keep their URLs, cover files, period identifiers and actual PDF sizes',()=>{
  for(const entry of originals){
    const text=readFileSync(new URL('../..'+entry.path.slice(0,-1)+'.md',import.meta.url),'utf8');
    assert(text.includes('newsletter_sort: '+entry.id));
    assert(text.includes('permalink: '+entry.path));
    assert(text.includes('pdf_url: '+entry.pdf));
    assert.equal(periodFromFile(entry.pdf),entry.period);
    assert.equal(issueLink(entry.id),entry.path);
    assert.equal(statSync(new URL('../..'+entry.pdf,import.meta.url)).size,entry.size);
    const cover=readFileSync(new URL('../..'+entry.cover,import.meta.url));
    assert.equal(cover.subarray(8,12).toString(),'WEBP');
    assert(cover.length<108000);
  }
});
test('publication months, title defaults and file sizes',()=>{
  for(const [file,key] of [
    ['2026年 02-06月 電子報.pdf','20260206'],['2026-2~6.pdf','20260206'],
    ['社刊２０２６年９月.pdf','20260909'],['2025-03+04.pdf','20250304'],
    ['2026_02_06.pdf','20260206'],['20260206.pdf','20260206'],
    ['2026-12.pdf','20261212'],['newsletter.pdf',''],['2026-9~3.pdf','']
  ])assert.equal(periodFromFile(file),key,file);
  for(const entry of [[2026,0],[2026,12,1],[2026,13],[202,12],[2026,'1x']])assert.throws(()=>periodKey(...entry));
  assert.equal(defaultTitle(periodKey(2027,'2')),'2027 年 02 月電子報');
  assert.equal(defaultTitle(periodKey('2027','02',4)),'2027 年 02–04 月電子報');
  assert.equal(sizeText(20000000),'20 MB');
  assert.equal(sizeText(17596281),'17.6 MB');
  const meta={year:'2027',first:'01',last:'02',title:' 春季特刊 ',summary:' 活動集錦\n'};
  assert.deepEqual(details(meta),{period:'20270102',title:'春季特刊',summary:'活動集錦'});
  assert.throws(()=>details({...meta,title:'  '}));
  assert.throws(()=>details({...meta,summary:'文'.repeat(151)}));
});
test('static newsletter sizes survive metadata edits without changing uploaded replacements',()=>{
  for(const entry of originals){
    assert(entry.size<entry.legacySize);
    const edit={title:'新版刊名',file:'',cover:'',size:entry.legacySize};
    const item=resolveIssue(entry.id,edit);
    assert.equal(item.size,entry.size);
    assert.equal(item.title,edit.title);
    assert.equal(item.path,entry.path);
    assert.equal(item.pdf,entry.pdf);
    const replacement=resolveIssue(entry.id,{...edit,file:id,size:1536,cover:'updated'});
    assert.equal(replacement.size,1536);
    assert.equal(replacement.cover,'updated');
    assert.equal(replacement.pdf,'');
    assert.equal(replacement.path,entry.path);
  }
});
test('overrides, replacements and removals preserve stable issue identity',()=>{
  const [first,second,third]=originals;
  const edited={period:'20251212',title:'更正',file:''};
  const uploaded={period:'20270304',title:'新版',file:'ref',cover:'cover'};
  const shelf=mergeIssues([doc(second.id,{removed:true}),doc(first.id,edited),doc(id,uploaded)]);
  assert.deepEqual(shelf.map(e=>e.id),[id,first.id,third.id]);
  assert.equal(shelf[1].pdf,first.pdf);
  assert.equal(shelf[1].cover,first.cover);
  const swap=resolveIssue(first.id,uploaded);
  assert.equal(swap.path,first.path);
  assert.equal(swap.pdf,'');
  assert.equal(swap.cover,'cover');
  assert.equal(shelf[0].path,'/newsletter/read/?id='+id);
  assert.equal(resolveIssue(id),null);
  assert.equal(resolveIssue(id,{file:''}),null);
  assert.equal(resolveIssue(first.id,{removed:true}),null);
});
test('unknown paths are rejected without database reads',async()=>{
  for(const key of [null,'','20260207','a/b','a'.repeat(21),'../admin/']){
    assert.equal(validId(key),false);
    assert.equal(issueLink(key),'');
    assert.equal(await issue(null,key),null);
  }
});
test('catalog queries fetch metadata only, continue in bounded pages and include all issues',async()=>{
  let limit=0,calls=0;
  const docs=Array.from({length:43},(_,i)=>doc(String(i).padStart(20,'0'),{period:'20271212',file:'file'}));
  const query=(pos=0)=>({
    startAfter:last=>query(docs.indexOf(last)+1),
    async get({source}){
      assert.equal(source,'server');calls++;
      const slice=docs.slice(pos,pos+limit);
      return {size:slice.length,docs:slice};
    }
  });
  const db={collection(name){
    assert.equal(name,'clubNewsletters');
    return {limit(n){limit=n;return query();}};
  }};
  assert.equal((await issues(db)).length,docs.length+originals.length);
  assert.equal(calls,3);assert.equal(limit,20);
});
test('home link labels can target old and new issues, with same-site paths or external HTTPS only',()=>{
  const prev=globalThis.location;
  try{
    globalThis.location={origin:'https://club.example'};
    for(const href of ['/',issueLink(id),...originals.map(x=>x.path),'/guides/post/?id=abc','https://example.com/help'])
      assert.equal(cleanLink(href),href);
    assert.equal(cleanLink('https://club.example/newsletter/'),'/newsletter/');
    for(const bad of ['//other.example','javascript:foo','http://other.example','https://name@club.example/private','/a/..//other.example','/bad\\path','news'])
      assert.equal(cleanLink(bad),'');
  }finally{if(prev===undefined)delete globalThis.location;else globalThis.location=prev;}
});
test('download checks chunk order, length and digest and stops when access changes',async()=>{
  const prev=globalThis.firebase;
  globalThis.firebase={firestore:{FieldPath:{documentId:()=>true}}};
  try{
    const bytes=new Uint8Array(PART*5+1).fill(37);
    const meta={file:id,size:bytes.length,digest:await checksum(bytes)};
    const parts=Array.from({length:6},(_,n)=>doc('0'+n,{data:{toUint8Array:()=>bytes.subarray(PART*n,PART*(n+1))}}));
    let offset=0,count=0;
    const ref={
      collection:()=>ref,doc:()=>ref,orderBy:()=>ref,startAt(key){offset=Number(key);return ref;},
      limit(n){assert(n<=5);count=n;return ref;},
      async get(){const docs=parts.slice(offset,offset+count);return {docs,size:docs.length};}
    };
    const progress=[];
    const file=await download(ref,meta,()=>true,n=>progress.push(n));
    assert.equal(file.size,bytes.length);assert.equal(file.type,'application/pdf');
    assert.deepEqual(progress,[83,100]);
    assert.equal(await download(ref,meta,()=>false),null);
    bytes[0]=99;
    await assert.rejects(download(ref,meta,()=>true),/未完整/);
    parts[0].id='03';
    await assert.rejects(download(ref,meta,()=>true),/未完整/);
    parts.shift();
    await assert.rejects(download(ref,meta,()=>true),/未完整/);
  }finally{if(prev===undefined)delete globalThis.firebase;else globalThis.firebase=prev;}
});
