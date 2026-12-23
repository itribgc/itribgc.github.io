import test from 'node:test';
import assert from 'node:assert/strict';
import {difficulty,level,parseWeight,standardWeight,weightId,weightValue} from '../../meetings/difficulty.mjs';

test('supplemental editions keep zero-vote titles unrated and separate both tower games',()=>{
  assert.equal(standardWeight('殭屍塔3D KS版'),200);
  assert.equal(standardWeight('疆屍塔'),null);
  assert.equal(standardWeight('艋舺花巷'),null);
  assert.equal(standardWeight('炸彈競技場2：基地爭霸戰'),null);
  assert.equal(difficulty('艋舺花巷'),'複雜度 3.00 / 5（評測）');
  assert.equal(difficulty('艋舺花巷',new Map([['艋舺花巷',{weight100:212}]])),'複雜度 2.12 / 5');
  assert.equal(standardWeight('猜心俱樂部'),163);
  assert.equal(standardWeight('When I Dream'),119);
});

test('difficulty accepts valid ratings in hundredths and treats blank as a reset',()=>{
  assert.equal(parseWeight('  '),null);
  assert.equal(parseWeight('１．０１'),101);
  assert.equal(parseWeight('2,4'),240);
  assert.equal(parseWeight('5.00'),500);
  assert.equal(weightValue(100),'1.00');
  assert.equal(weightValue(501),'');
  for(const invalid of ['0.99','5.01','1.2.3','1.001','3e0','NaN','-1']){
    assert.throws(()=>parseWeight(invalid),/複雜度/);
  }
});

test('aliases share the correct BGG edition and the editor can override or reset it',()=>{
  assert.equal(weightId('阿瓦隆'),128882);
  assert.equal(standardWeight('Avalon'),standardWeight('阿瓦隆'));
  assert.equal(weightId('Azul'),230802);
  const book=new Map([['花磚物語',{weight100:241}]]);
  assert.equal(difficulty('花磚物語',book),'複雜度 2.41 / 5');
  book.get('花磚物語').weight100=null;
  assert.equal(level('花磚物語',book),standardWeight('Azul'));
});

test('no made-up rating for an unmatched game, manual entries still work',()=>{
  const title='本機測試用自製桌遊';
  assert.equal(difficulty(title),'複雜度未設定');
  assert.equal(difficulty(title,new Map([[title,{weight100:375}]])),'複雜度 3.75 / 5');
});
