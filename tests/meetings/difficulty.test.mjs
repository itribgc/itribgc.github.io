import test from 'node:test';
import assert from 'node:assert/strict';
import {difficulty,level,parseWeight,standardWeight,weightId,weightValue} from '../../meetings/difficulty.mjs';

test('difficulty accepts valid ratings in hundredths and treats blank as a reset',()=>{
  assert.equal(parseWeight('  '),null);
  assert.equal(parseWeight('１．０１'),101);
  assert.equal(parseWeight('2,4'),240);
  assert.equal(parseWeight('5.00'),500);
  assert.equal(weightValue(100),'1.00');
  assert.equal(weightValue(501),'');
  for(const invalid of ['0.99','5.01','1.2.3','1.001','3e0','NaN','-1']){
    assert.throws(()=>parseWeight(invalid),/難度/);
  }
});

test('aliases share the correct BGG edition and the editor can override or reset it',()=>{
  assert.equal(weightId('阿瓦隆'),128882);
  assert.equal(standardWeight('Avalon'),standardWeight('阿瓦隆'));
  assert.equal(weightId('Azul'),230802);
  const book=new Map([['花磚物語',{weight100:241}]]);
  assert.equal(difficulty('花磚物語',book),'難度 2.41 / 5');
  book.get('花磚物語').weight100=null;
  assert.equal(level('花磚物語',book),standardWeight('Azul'));
});

test('no made-up rating for an unmatched game, manual entries still work',()=>{
  const title='本機測試用自製桌遊';
  assert.equal(difficulty(title),'難度未設定');
  assert.equal(difficulty(title,new Map([[title,{weight100:375}]])),'難度 3.75 / 5');
});
