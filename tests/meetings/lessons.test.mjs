import test from 'node:test';
import {existsSync} from 'node:fs';
import assert from 'node:assert/strict';
import {listedNames} from '../../meetings/library.mjs';
import {catalogueEntry} from '../../meetings/rulebooks/entry.mjs';
import {lessonFor,hasLessonKey,lessonPlayers} from '../../meetings/rulebooks/lessons.mjs';
import {lessonFiles} from '../../meetings/rulebooks/lesson-files.mjs';
import {driveLayout} from '../../meetings/rulebooks/shelf.mjs';

test('Drive 內嵌保持 16:9 的可用高度，直式或全螢幕都不觸發小型觸控遮罩',()=>{
 for(const [w,h] of [[320,568],[360,800],[390,844],[412,915],[430,932],[768,1024],[1024,768],[1440,900]]){
  const width=w-36;
  const {zoom,fullZoom}=driveLayout(width,w,h);
  assert.ok(zoom>0&&zoom<=1);
  assert.ok(Math.floor(width/zoom*9/16)>=512);
  if(width>=912)assert.equal(zoom,1);
  assert.ok(Math.min(w,h)/fullZoom>480);
  const rotated=driveLayout(w,h,w);
  assert.equal(fullZoom,rotated.fullZoom);
 }
 assert.equal(driveLayout(1120,1440,900).fullZoom,1);
});

test('每份影片對應一款已收錄的桌遊、獨立的 Drive 檔案與正確時長',()=>{
 const games=new Set(),videos=new Set();
 for(const name of listedNames){
  const game=catalogueEntry(name),guide=lessonFor(game);
  assert.equal(!!guide,hasLessonKey(game.id),name);
  if(!guide)continue;
  assert.equal(guide.title,game.canonical);
  games.add(game.id);
  const clips=lessonPlayers(game);
  assert.equal(clips.length,1,name);
  for(const clip of clips){
   assert.match(clip.length,/^\d+:[0-5]\d$/);
   assert.match(clip.url,/^https:\/\/drive\.google\.com\/file\/d\/[\w-]{20,100}\/view$/);
   assert.equal(clip.embed,clip.url.replace(/\/view$/,'/preview'));
   assert.ok(!videos.has(clip.embed),name);
   videos.add(clip.embed);
  }
 }
 assert.deepEqual(games,new Set(lessonFiles.keys()));
 assert.ok(games.size>=909);
 assert.equal(videos.size,games.size);
 for(const name of ['阿瓦隆','說夢人','估估劃劃','截碼戰','炸彈競技場2：基地爭霸戰','港都情濃','伊斯坦堡','石器時代','四季物語','橫濱']){
  assert.ok(lessonFor(catalogueEntry(name)),name);
 }
});

test('山中小屋只提供第 3 版影片，標示書面版次差異，與傳承版分開',()=>{
 const base=catalogueEntry('山中小屋');
 assert.equal(base.bgg,358504);
 const clips=lessonPlayers(base);
 assert.deepEqual(clips.map(p=>[p.edition,p.length]),[['第 3 版','1:19']]);
 assert.match(clips[0].note,/規則書是第 2 版/);
 assert.equal(lessonFor(base).alternate,undefined);
 assert.equal(clips[0].embed,'https://drive.google.com/file/d/19vSjrjBTRZ7CXPfo7DD1Z1Z3KdlttssF/preview');
 const legacy=lessonPlayers(catalogueEntry('山中小屋：傳承'));
 assert.ok(!legacy.some(p=>clips.some(c=>c.url===p.url)));
});

test('更名不會換片，其他遊戲或版本不能因為改名或指定 BGG 編號而套用影片',()=>{
 const source=lessonFor(catalogueEntry('說夢人'));
 assert.equal(lessonFor(catalogueEntry('說夢人',{displayName:'夜間版'})),source);
 assert.equal(lessonFor(catalogueEntry('說夢人',{bggId:128882})),null);
 assert.equal(lessonFor(catalogueEntry('其他桌遊',{displayName:'說夢人',bggId:198454})),null);
 assert.equal(lessonFor(catalogueEntry('炸彈競技場2：基地爭霸戰',{bggId:3818})),null);
 assert.equal(lessonFor(null),null);
});

test('阿瓦隆的 Drive 網址固定，所有遊戲都不接受自訂的播放網址',()=>{
 const game=catalogueEntry('阿瓦隆'),file='https://drive.google.com/file/d/1VGDI7ahluaqO9hLiW0Q6UGmDuzmy4TAH';
 const [source]=lessonPlayers(game);
 assert.equal(source.url,file+'/view');
 assert.equal(source.embed,file+'/preview');
 const other=catalogueEntry('說夢人');
 assert.deepEqual(lessonPlayers({...other,drive:lessonFor(game).drive,alternate:{drive:lessonFor(game).drive}}),lessonPlayers(other));
 assert.deepEqual(lessonPlayers({...game,bgg:0}),[]);
 assert.deepEqual(lessonPlayers({...game,canonical:'花磚物語'}),[]);
 assert.deepEqual(lessonPlayers(null),[]);
});

test('偏暗的 Drive 預覽使用對應盒圖，已更新影片沿用原生預覽',()=>{
 const fronts=new Set();
 for(const name of listedNames){
  const game=catalogueEntry(name);
  const [clip]=lessonPlayers(game);
  if(!clip?.faded)continue;
  const url=new URL(game.cover,'https://itribgc.github.io');
  assert.equal(url.origin,'https://itribgc.github.io',name);
  assert.match(url.pathname,/^\/meetings\/(?:box-fronts|covers)\//,name);
  assert.ok(existsSync(new URL('../..'+url.pathname,import.meta.url)),name);
  assert.ok(!fronts.has(url.pathname),name);
  fronts.add(url.pathname);
 }
 assert.equal(fronts.size,408);
 for(const name of ['乾杯','聖殿春秋']){
  assert.equal(lessonPlayers(catalogueEntry(name))[0].faded,true,name);
 }
 for(const name of ['風聲','阿瓦隆','圍棋','快手疊杯']){
  assert.equal(lessonPlayers(catalogueEntry(name))[0].faded,false,name);
 }
});
