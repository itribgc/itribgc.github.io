import {test} from 'node:test';
import assert from 'node:assert/strict';
import {catalogueEntry} from '../../meetings/rulebooks/entry.mjs';
import {identify} from '../../meetings/library.mjs';
import {lessonFor,hasLessonKey,lessonPlayers} from '../../meetings/rulebooks/lessons.mjs';
import {lessonState,openLessonIndex,validChange} from '../../meetings/rulebooks/lesson-index.mjs?v=1';
import {CHUNK,MAX_BYTES,fingerprint,inspectFile,movieInfo,jobId,problem,uploadLesson} from '../../meetings/lesson-upload.mjs';
const game=catalogueEntry('阿瓦隆'),first=lessonFor(game),id=game.id;
const record={drive:'uploaded_mock_not_a_file_12345678',seconds:105,rev:1,bgg:game.bgg,mode:'show'};
const store=get=>({collection(k){assert.equal(k,'clubLessonIndexes');return {doc(id){assert.equal(id,'current');return {get};}};}});
const snap=clips=>({data:()=>({clips})});
test('同一頁只讀一次索引，換片、下架和復原不影響原始連結',async()=>{
 let reads=0;
 const session=openLessonIndex(store(async options=>{assert.equal(options.source,'server');reads++;return snap({[id]:record});}),()=>true);
 assert.deepEqual(await Promise.all([session.load(),session.load()]),[true,true]);
 assert.equal(await session.load(),true);
 assert.equal(reads,1);
 assert.equal(lessonFor(game).length,'1:45');
 assert.equal(lessonPlayers(game)[0].embed,'https://drive.google.com/file/d/'+record.drive+'/preview');
 assert.equal(lessonFor({...game,bgg:1234}),null);
 assert.equal(lessonFor({...game,canonical:'說夢人'}),null);
 assert.equal(lessonFor(catalogueEntry('不存在的桌遊',{displayName:'阿瓦隆',bggId:game.bgg})),null);
 assert.equal(session.accept(id,{...record,rev:2,mode:'hide',drive:'',seconds:0}),true);
 assert.equal(hasLessonKey(id),false);assert.equal(lessonFor(game),null);
 assert.equal(session.accept(id,record),false);
 assert.equal(session.accept(id,{...record,rev:3,mode:'base',drive:'',seconds:0}),true);
 assert.equal(lessonFor(game),first);
 const name='未收錄測試',catalogKey=identify(name).id;
 const custom={...catalogueEntry(name,{bggId:game.bgg}),catalogKey};
 assert.equal(lessonFor(custom),null);
 assert.equal(session.accept(catalogKey,record),true);assert.equal(lessonFor(custom).drive,record.drive);
 assert.equal(lessonFor(game),first);
 session.close();assert.equal(lessonState(catalogKey),undefined);assert.equal(lessonFor(game),first);
});
test('無效檔案與離線備援、身分切換、舊回應都不會把連結套到別款',async()=>{
 for(const edit of [{drive:'https://example.com/foo'},{drive:'bad'},{mode:'hide'},{seconds:0},{seconds:601},{seconds:90.5},{rev:0},{bgg:-4}])
   assert.equal(validChange({...record,...edit}),false);
 let resolve;
 const prior=openLessonIndex(store(()=>new Promise(r=>{resolve=r;})),()=>true);
 const late=prior.load();
 const current=openLessonIndex(store(async()=>{throw Error('offline');}),()=>true);
 assert.equal(await current.load(),false);
 resolve(snap({[id]:record}));assert.equal(await late,false);assert.equal(lessonFor(game),first);
 assert.equal(prior.accept(id,record),false);prior.close();current.close();
});
const media=(b=128)=>{const payload=new Uint8Array(b);payload.set([102,116,121,112],4);return new File([payload],'試用.mp4');};
test('拒絕超限與偽裝檔案，同一檔案依內容續傳',async()=>{
 const f=media(CHUNK+80);
 assert.equal(await inspectFile(f),'mp4');
 await assert.rejects(inspectFile({size:MAX_BYTES+1}),e=>e.code==='size');
 await assert.rejects(inspectFile(new File([new Uint8Array(400)],'fake.mp4')),e=>e.code==='file');
 const same=new File([f],'另一個檔名.mp4');
 const diff=new File([f.slice(0,-1),'x'],'試用.mp4');
 assert.equal(await fingerprint(f),await fingerprint(same));
 assert.notEqual(await fingerprint(f),await fingerprint(diff));
 assert.match(jobId(),/^[0-9a-f]{32}$/);
});
test('無法直接預覽時從前置或尾端的影片標頭讀尺寸和片長，不讀取媒體內容',async()=>{
 const atom=(key,data,wide=false)=>{
  const header=Buffer.alloc(wide?16:8);header.write(key,4);
  header.writeUInt32BE(wide?1:header.length+data.length);
  if(wide)header.writeBigUInt64BE(BigInt(16+data.length),8);
  return Buffer.concat([header,data]);
 };
 const build=({v=0,kind='vide',ms=20500,scale=1000,mdat=true}={})=>{
  const mv=Buffer.alloc(v?112:100),tk=Buffer.alloc(v?96:84),hdlr=Buffer.alloc(24);
  mv[0]=tk[0]=v;hdlr.write(kind,8);
  mv.writeUInt32BE(scale,v?20:12);
  if(v)mv.writeBigUInt64BE(BigInt(ms),24);else mv.writeUInt32BE(ms,16);
  tk.writeUInt16BE(1280,tk.length-8);tk.writeUInt16BE(720,tk.length-4);
  const trak=atom('trak',Buffer.concat([atom('tkhd',tk),atom('mdia',atom('hdlr',hdlr))]));
  const moov=atom('moov',Buffer.concat([atom('mvhd',mv),trak]));
  const data=mdat?atom('mdat',Buffer.alloc(512),!!v):Buffer.alloc(0);
  return new File([atom('ftyp',Buffer.from('isom')),v?data:moov,v?moov:data],v?'片尾.mov':'片頭.mp4');
 };
 for(const v of [0,1]){
  const file=build({v}),reads=[];
  const info=await movieInfo({size:file.size,slice(a,b){reads.push(b-a);return file.slice(a,b);}});
  assert.deepEqual(info,{duration:20.5,width:1280,height:720,offline:true});
  assert(Math.max(...reads)<=96);
 }
 assert.equal((await movieInfo(build({ms:600000}))).duration,600);
 for(const f of [build({kind:'soun'}),build({scale:0}),build({mdat:false}),build().slice(0,-1),
  new Blob([Buffer.from('000000016d6f6f76ffffffffffffffff','hex')]),
  new Blob([Buffer.from('000000026d6f6f76','hex')]),new Blob(Array(300).fill(atom('free',Buffer.alloc(0))))])
  await assert.rejects(movieInfo(f),e=>e.code==='codec');
 await assert.rejects(movieInfo(build({v:1,ms:600001})),e=>e.code==='duration');
});
test('重試先查伺服器進度，不重送已傳區段，等待處理後才回報上架',async()=>{
 const before=globalThis.FileReader;
 globalThis.FileReader=class{
  async readAsDataURL(blob){this.result='data:video/mp4;base64,'+Buffer.from(await blob.arrayBuffer()).toString('base64');this.onload();}
 };
 try{
  const file=media(CHUNK+32),job=jobId(),steps=[];
  const send=async(action,payload)=>{
   assert.equal(payload.job,job);steps.push(action);
   if(action==='start')return {offset:0};
   if(action==='part'&&!payload.offset)throw problem('network');
   if(action==='probe')return {offset:CHUNK};
   if(action==='part'){assert.equal(payload.offset,CHUNK);return {offset:file.size};}
   return steps.length===5?{processing:true}:{published:true};
  };
  const options={send,file,job,request:{bytes:file.size},progress(){},wait:async()=>{}};
  assert.equal((await uploadLesson(options)).published,true);
  assert.deepEqual(steps,['start','part','probe','part','finish','finish']);
  const controller=new AbortController();controller.abort();
  await assert.rejects(uploadLesson({...options,signal:controller.signal}),e=>e.code==='stopped');
  let calls=0;
  await assert.rejects(uploadLesson({...options,send:async()=>{calls++;throw problem('denied');}}),e=>e.code==='denied');
  assert.equal(calls,1);
 }finally{if(before)globalThis.FileReader=before;else delete globalThis.FileReader;}
});
