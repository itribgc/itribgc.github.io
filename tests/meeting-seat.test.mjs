import test from 'node:test';
import assert from 'node:assert/strict';
import {clearArchivedImages} from '../meetings/table-info.mjs';
import {saveTable,transfer,removeTable} from '../meetings/model.mjs';
export function fixture(){
 const m={roster:{a:'甲',b:'乙',c:'丙'},places:{},tables:[],opens:0,closes:Date.now()+60000,status:'開放選位',swap:true,cancel:true};
 for(const id of ['one','two'])saveTable(m,{id,order:1,games:[{name:'測試'}],chairs:3,capacity:2,locked:[],holds:{},host:''});
 return m;
}
const at=(table,seat)=>({table,seat});
test('archived image cleanup keeps seat assignments, descriptions and other meetings',()=>{
 const m=fixture();
 transfer(m,'a',at('one','1'));
 Object.assign(m.tables[0],{image:'poster',description:'桌遊簡介'});
 const copy=structuredClone(m);
 assert.throws(()=>clearArchivedImages(m));
 assert.deepEqual(m,copy);
 m.status='已結束';
 clearArchivedImages(m);
 clearArchivedImages(m);
 assert.equal(m.tables[0].image,undefined);
 assert.equal(m.tables[0].description,'桌遊簡介');
 assert.deepEqual(m.places,copy.places);
 assert.equal(copy.tables[0].image,'poster');
});
test('failed cross-table move retains the old seat; same-table and cross-table transfers release exactly one seat',()=>{
 const m=fixture();
 transfer(m,'a',at('one','1'));transfer(m,'b',at('two','1'));
 assert.throws(()=>transfer(m,'a',at('two','1')));assert.deepEqual(m.places.a,at('one','1'));
 transfer(m,'a',at('one','2')); transfer(m,'a',at('two','2'));
 for(const seat of ['1','2','3'])assert.throws(()=>transfer(m,'c',at('two',seat)));
 transfer(m,'a',null);transfer(m,'c',at('two','2'));
});
test('table host, holds, close, cutoff, cancel and administrative adjustments',()=>{
 const m=fixture(),t=m.tables[0];saveTable(m,{...t,host:'b',holds:{2:'a'}});
 assert.throws(()=>transfer(m,'c',at('one','2')));
 transfer(m,'a',at('one','2'));assert.throws(()=>removeTable(m,'one'));
 assert.throws(()=>saveTable(m,{...m.tables[0],holds:{},capacity:1}));
 m.cancel=false;assert.throws(()=>transfer(m,'a',null));transfer(m,'a',null,{admin:true});
 saveTable(m,{...m.tables[0],closed:true});assert.throws(()=>transfer(m,'a',at('one','2')));
 assert.throws(()=>transfer(m,'c',at('two','1'),{now:m.closes}));
});
