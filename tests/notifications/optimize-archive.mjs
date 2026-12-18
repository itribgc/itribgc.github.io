// One-time build of lightweight static WebPs with the same compressor used
// by the editor. Originals and permanent links stay intact for ordinary members.
// Run with the isolated notification preview on 127.0.0.1:8278.
import {strict as assert} from 'node:assert';
import {createRequire} from 'node:module';
import {readFile,readdir,mkdir,writeFile,stat} from 'node:fs/promises';
const {chromium}=createRequire(import.meta.url)('playwright');
const base=new URL('../../',import.meta.url),out=new URL('assets/img/news-archive/',base);
const pages=new URL('example/_posts/',base);
const queue=new Map(),covers=new Set();
for(const filename of await readdir(pages)){
 if(!/^2026-(04-01|04-08|05-16|06-08)-.+\.md$/.test(filename))continue;
 const doc=await readFile(new URL(filename,pages),'utf8');
 covers.add(doc.match(/\bpath: (\/assets\/img\/[\w./-]+)/)[1]);
 for(const [path] of doc.matchAll(/\/assets\/img\/[\w/-]+\.(?:png|jpg)\b/g)){
  const key=path.split('/').pop().replace(/\.\w+$/,'.webp');
  assert(!queue.has(key)||queue.get(key)===path);
  queue.set(key,path);
 }
}
assert.equal(covers.size,4);assert.equal(queue.size,47);
await mkdir(out,{recursive:true});
const browser=await chromium.launch({channel:'chrome',headless:true});
try{
 const page=await browser.newPage();
 const host='http://127.0.0.1:8278';
 await page.route('**/*',r=>r.request().url().startsWith(host+'/')?r.continue():r.abort());
 await page.goto(host+'/site-notices/posts.json');
 let from=0,to=0;
 for(const [key,path] of queue){
  const {body,cover}=await page.evaluate(async({path,asCover})=>{
   const {photo,prepareStory}=await import('/news/content.mjs');
   const result=await fetch(path);
   if(!result.ok)throw Error('Missing '+path);
   const blob=await result.blob();
   const body=await photo(blob);
   if(!asCover)return {body};
   const box=document.createElement('div'),img=new Image();img.src=body;box.append(img);
   const {cover}=await prepareStory('封面','',box);return {body,cover};
  },{path,asCover:covers.has(path)});
  from+=(await stat(new URL(path.slice(1),base))).size;
  for(const [name,data] of [[key,body],['cover-'+key,cover]]){
   if(!data)continue;
   assert.match(data,/^data:image\/webp;base64,/);
   const bytes=Buffer.from(data.split(',')[1],'base64');
   assert.ok(bytes.length>100);to+=bytes.length;
   await writeFile(new URL(name,out),bytes);
  }
 }
 console.log('Optimized',{images:queue.size,covers:covers.size,from,to});
}finally{await browser.close();}
