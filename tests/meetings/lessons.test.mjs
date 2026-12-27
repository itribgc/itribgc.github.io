import test from 'node:test';
import assert from 'node:assert/strict';
import {listedNames} from '../../meetings/library.mjs';
import {catalogueEntry} from '../../meetings/rulebooks/entry.mjs';
import {lessonFor,hasLessonKey,lessonPlayers} from '../../meetings/rulebooks/lessons.mjs';
import {driveLayout} from '../../meetings/rulebooks/shelf.mjs';

test('手機直式與橫向全螢幕都避開 Drive 的小型遮罩，內嵌時控制列在字幕下方',()=>{
 for(const [w,h] of [[320,568],[360,800],[390,844],[412,915],[430,932],[768,1024]]){
  const width=w-36;
  const {zoom,height,fullZoom}=driveLayout(width,w,h);
  assert.ok(zoom>0&&zoom<=1);
  assert.ok(width/zoom>=511&&height>480);
  assert.ok((height-width/zoom*9/16)/2>=110);
  assert.ok(height*zoom<h);
  assert.ok(w/fullZoom>480);
  const rotated=driveLayout(w,h,w);
  assert.ok(w/rotated.fullZoom>480&&h/rotated.fullZoom>480);
 }
 assert.equal(driveLayout(1120,1440,900).fullZoom,1);
});

test('館藏短片只配對原本的遊戲，依遊戲編號取用獨立影片',()=>{
 const videos=new Set();
 for(const name of listedNames){
  const game=catalogueEntry(name),guide=lessonFor(game);
  assert.equal(!!guide,hasLessonKey(game.id),name);
  if(!guide)continue;
  assert.equal(guide.title,game.canonical);
  const sources=lessonPlayers(game);
  assert.ok(sources.length>0,name);
  if(guide.video)assert.match(guide.video,/^[A-Za-z0-9_-]{11}$/);
  assert.match(guide.length,/^\d+:[0-5]\d$/);
  for(const source of sources){
   assert.ok(!videos.has(source.embed),name);
   videos.add(source.embed);
  }
 }
 assert.ok(videos.size>=10);
 for(const [game,video] of [['阿瓦隆','Jl69H3wsKCU'],['說夢人','qe8w5LIwTbc'],['估估劃劃','OiAEzXhk47c'],
  ['截碼戰','U3JtqpxU6N8'],['炸彈競技場2：基地爭霸戰','cXiFtd23IsA'],['港都情濃','GzMCET5fZrc'],
  ['伊斯坦堡','gWFj42EjfMw'],['石器時代','RmQ7y0vyUPA'],['四季物語','p7Syx3TCueU'],['橫濱','l0WniOdrlz0']]){
  assert.equal(lessonFor(catalogueEntry(game))?.video,video,game);
 }
});

test('更名不會換片，其他遊戲或版本不能因為改名或指定 BGG 編號而套用影片',()=>{
 const source=lessonFor(catalogueEntry('說夢人'));
 assert.equal(lessonFor(catalogueEntry('說夢人',{displayName:'夜間版'})),source);
 assert.equal(lessonFor(catalogueEntry('說夢人',{bggId:128882})),null);
 assert.equal(lessonFor(catalogueEntry('其他桌遊',{displayName:'說夢人',bggId:198454})),null);
 assert.equal(lessonFor(catalogueEntry('炸彈競技場2：基地爭霸戰',{bggId:3818})),null);
 assert.equal(lessonFor(null),null);
});

test('阿瓦隆預設內嵌 Drive，保留 YouTube 備援，其他九款仍只用 YouTube',()=>{
 const game=catalogueEntry('阿瓦隆');
 const sources=lessonPlayers(game),file='https://drive.google.com/file/d/1VGDI7ahluaqO9hLiW0Q6UGmDuzmy4TAH';
 assert.deepEqual(sources[0],{name:'Drive',url:file+'/view',embed:file+'/preview'});
 assert.equal(sources[1].url,'https://youtu.be/Jl69H3wsKCU');
 for(const title of ['說夢人','估估劃劃','截碼戰','炸彈競技場2：基地爭霸戰','港都情濃','伊斯坦堡','石器時代','四季物語','橫濱']){
  const other=catalogueEntry(title);
  assert.deepEqual(lessonPlayers({...other,drive:lessonFor(game).drive}).map(p=>p.name),['YouTube']);
 }
 assert.deepEqual(lessonPlayers({...game,bgg:0}),[]);
 assert.deepEqual(lessonPlayers({...game,canonical:'花磚物語'}),[]);
 assert.deepEqual(lessonPlayers(null),[]);
});
