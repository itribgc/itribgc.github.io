import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {classifyLink,linkType,drivePreview,cleanLink,validManual,pdfData,matchArticle,matchPublisher,manualLimit} from '../../meetings/rulebooks/manual-source.mjs';
import {pickMatch,searchManual} from '../../meetings/rulebooks/manual-search.mjs';
import {snapshot as pdfs} from '../../meetings/rulebooks/publisher-snapshot.mjs';
import {paths as articles} from '../../meetings/rulebooks/article-snapshot.mjs';
import * as entry from '../../meetings/rulebooks/entry.mjs';
const testURL='https://rules.example.org/get?id=1';
const app={};
vm.runInNewContext(fs.readFileSync(new URL('../../server/lessons/Code.gs',import.meta.url),'utf8'),app);
test('HTTPS links, extension, origin and Drive preview are fail-closed',()=>{
 for(const input of ['','file:///tmp/doc.pdf','data:','http://test.site/file','https://a:x@a.co/book','https://[::1]/',
 'https://127.0.0.1','https://localhost/','https://local.lan/','https://10.1.1.1.nip.io/a','https:///domain.org','https://a.org:8888','https://a.org/%0a','https://a.co/\\evil'])assert.equal(cleanLink(input),'',input);
 assert.equal(linkType('https://example.org/規則.PDF?download=1#page=3'),'pdf');
 assert.equal(linkType('https://example.org/get?filename=cat.pdf'),'pdf');
 assert.equal(linkType('https://example.org/book.pdf.html'),'web');
 const id='a234567890_234567890-2345';
 assert.equal(drivePreview('https://drive.google.com/open?id='+id+'&resourcekey=abc_123&x=wrong'),
 'https://drive.google.com/file/d/'+id+'/preview?resourcekey=abc_123');
 assert.equal(drivePreview('https://drive.google.com.evil.org/file/d/'+id+'/view'),'');
 assert.equal(drivePreview('https://evil.org/drive.google.com/file/d/'+id+'/view'),'');
 assert.equal(drivePreview('https://drive.google.com/file/d/short/view'),'');
 assert.equal(validManual({kind:'drive',url:testURL,provider:'upload',lang:'zh-Hant'}),false);
});
test('sniff files without extensions, reject HTML disguised as PDF, bound size and fall back on CORS',async t=>{
 const signal=new AbortController().signal;
 const fetch=t.mock.method(globalThis,'fetch',async(url,options)=>{
  assert.equal(options.redirect,'error');assert.equal(options.credentials,'omit');assert.equal(options.referrerPolicy,'no-referrer');
  return new Response('%PDF-1.7 test',{headers:{'Content-Type':'application/octet-stream'}});
 });
 assert.equal((await classifyLink(testURL,signal)).kind,'pdf');
 assert.equal((await pdfData(testURL,signal)).length,13);
 fetch.mock.mockImplementation(async()=>new Response('<html>',{headers:{'Content-Type':'text/html'}}));
 assert.equal((await classifyLink(testURL+'.pdf',signal)).kind,'web');
 await assert.rejects(pdfData(testURL,signal));
 fetch.mock.mockImplementation(async(_url,opts)=>opts.method==='HEAD'?
  new Response(null,{headers:{'content-type':'application/pdf; charset=binary'}}):new Response('',{status:416}));
 assert.equal((await classifyLink(testURL,signal)).kind,'pdf');
 fetch.mock.mockImplementation(async()=>new Response('%PDF-1.4',{headers:{'content-length':String(manualLimit+1)}}));
 await assert.rejects(pdfData(testURL,signal));
 fetch.mock.mockImplementation(async()=>{throw Error('cors');});
 assert.deepEqual(await classifyLink('https://example.org/doc.PDF',signal),{kind:'pdf',url:'https://example.org/doc.PDF',checked:false});
});
test('fixed public publisher directories only, filter supplements and translations',()=>{
 const p=app.publisherRows_('pwud','<section class="resource-row"><h2>中文</h2><p>Demo</p><a href="/rules/demo-zh-hant.pdf"></a></section>');
 assert.equal(p.length,1);
 assert.equal(p[0].url,'https://pwud.ga/rules/demo-zh-hant.pdf');
 assert.equal(app.publisherRows_('gege','<a href="DOC/Gossip_T.pdf">緋聞擴充</a>').length,0);
 assert.equal(app.publisherRows_('swan','<a href="https://evil.org/file.pdf">Test｜測試</a>').length,0);
 assert.equal(app.articleSlugs_('<loc>https://www.punchboardgame.com/zh-hant/blog/posts/大冒險擴充-繁體中文版-規則介紹-高雄龐奇桌遊</loc>').length,0);
 assert(pdfs.length>50&&articles.length>1000);
 for(const row of pdfs)assert(validManual({url:row.url,kind:'pdf',lang:'zh-Hant',provider:row.provider}));
 assert.equal(matchPublisher(pdfs,'拉密兒童').book.provider,'gege');
 assert(!matchPublisher(pdfs,'中文').book);
 assert(!matchPublisher(pdfs,'暗夜驚魂記').book);
 assert(!matchArticle(articles,'誰是默契').book);
 assert.equal(matchArticle(articles,'誰是默契王').book.provider,'punch');
 assert.equal(matchArticle(articles,'Sounds Like You').book.url,matchArticle(articles,'誰是默契王').book.url);
});
test('do not auto-link conflicting BGG editions or ambiguous sources',()=>{
 const source={language:'zh-Hant',page:'7_111_demo.html'};
 const hit=(number,found)=>pickMatch({pdfs,articles},'拉密兒童',number,found);
 assert.equal(hit(0,{}).book.kind,'pdf');
 assert.equal(hit(42,{titleMatch:false}).book,undefined);
 assert.equal(hit(42,{titleMatch:false}).candidates.length,1);
 assert.equal(hit(42,{source,titleMatch:false}).source,source);
 assert.equal(hit(42,{source,titleMatch:true}).book.kind,'pdf');
 assert.equal(hit(0,{ambiguous:true}).book,undefined);
 assert.equal(pickMatch({pdfs,articles},'誰是默契王',0,{}).book.kind,'web');
 assert.equal(pickMatch({pdfs,articles},'誰是默契王',0,{source}).source,source);
});
test('preserve verified sources, default to local title matches during outages',async()=>{
 const fail=async()=>{throw Error('offline');};
 const run=(label,number=0)=>searchManual({label,number,entry,signal:new AbortController().signal,lookup:fail,fetchRows:fail});
 assert.equal((await run('阿瓦隆')).built,true);
 assert.equal((await run('拉密兒童')).book.provider,'gege');
 assert.equal((await run('誰是默契王')).book.provider,'punch');
 assert.equal((await run('暫時沒有規則的隔離測試')).offline,true);
});


import {introLink,addIntroLink} from '../../meetings/rulebooks/intro-link.mjs';
test('visible introduction references preserve prose, unrelated links and explicit display type',()=>{
 const original='設定好起始手牌。\n出版社 https://example.org/';
 const pdf={kind:'pdf',url:testURL,provider:'link',lang:'zh-Hant'};
 const first=addIntroLink(original,pdf);
 assert(first.includes('規則書（繁體中文 PDF） '+testURL));
 assert.deepEqual(introLink(first),{book:pdf,text:original});
 assert.equal(introLink(original),null);
 assert.equal(introLink('規則書（繁體中文 PDF） javascript:alert(1)'),null);
 assert.equal(introLink(first+'\n其他內容'),null);
 const web={kind:'web',url:'https://example.org/article',provider:'link',lang:'zh-Hans'};
 assert.deepEqual(introLink(addIntroLink(first,web)),{book:web,text:original});
 assert.deepEqual(introLink(addIntroLink('',pdf)),{book:pdf,text:''});
 const drive={...pdf,kind:'drive',url:'https://drive.google.com/file/d/abcdefghijklmnopqrstu123456789/view'};
 assert.deepEqual(introLink(addIntroLink(first,drive)),{book:drive,text:original});
});
