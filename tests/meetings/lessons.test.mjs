import test from 'node:test';
import assert from 'node:assert/strict';
import {listedNames} from '../../meetings/library.mjs';
import {catalogueEntry} from '../../meetings/rulebooks/entry.mjs';
import {lessonFor,hasLessonKey} from '../../meetings/rulebooks/lessons.mjs';

test('館藏短片只配對原本的遊戲，依遊戲編號取用獨立影片',()=>{
 const videos=new Set();
 for(const name of listedNames){
  const game=catalogueEntry(name),guide=lessonFor(game);
  assert.equal(!!guide,hasLessonKey(game.id),name);
  if(!guide)continue;
  assert.equal(guide.title,game.canonical);
  assert.match(guide.video,/^[A-Za-z0-9_-]{11}$/);
  assert.match(guide.length,/^\d+:[0-5]\d$/);
  assert.ok(!videos.has(guide.video),name);
  videos.add(guide.video);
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
