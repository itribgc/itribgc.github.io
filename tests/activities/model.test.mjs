import {test} from 'node:test';
import assert from 'node:assert/strict';
import {definition,blank,block,editable,open,stateLabel,response,questions,time,stats,valueFor,csv,parseDeadline} from '../../activities/model.mjs';
import {esc} from '../../activities/form.mjs';

const base=()=>({...blank(),title:' 活動測試 ',description:'一起出發。'});
test('問卷可只刊登在首頁、只刊登在論壇或兩處一起，舊問卷不擅自刊登',()=>{
  for(const [onHome,onForum] of [[true,false],[false,true],[true,true]]){
    const form=definition({...base(),onHome,onForum},true);
    assert.equal(form.onHome,onHome);assert.equal(form.onForum,onForum);
    assert.equal(editable(form).onForum,onForum);
  }
  const old=editable({title:'舊問卷',description:'',blocks:[]});
  assert.equal(old.onHome,false);
  assert.equal(old.onForum,false);
  assert.throws(()=>definition(old,true),/發布/);
  assert.equal(definition(old,false).onHome,false);
});
const data=()=>definition({...base(),blocks:[
  {...block('info'),label:'請準時到場。'},
  {...block('single'),label:'時段',required:true,options:['早','晚']},
  {...block('multi'),label:'任務',options:['找線索','拍照']},
  {...block('text'),label:'備註',onlyGoing:false}
]});
test('臺灣時間與午夜、閏日及截止邊界',()=>{
  assert.equal(parseDeadline('2028-02-29T00:00').toISOString(),'2028-02-28T16:00:00.000Z');
  for(const d of ['2027-02-29T00:00','2028-02-30T10:30','2028-01-01T24:00','2028-01-01T00:00:00','abc'])assert.throws(()=>parseDeadline(d));
  assert.equal(parseDeadline(''),null);
  const form={status:'open',closesAt:{toMillis:()=>10000}};
  assert.equal(time(form.closesAt,true),'1970-01-01 08:00:10');
  assert.ok(open(form,9999));assert.ok(!open(form,10000));assert.ok(!open(form,11000));
  assert.equal(stateLabel({...form,status:'draft'}),'草稿');
  assert.equal(stateLabel(form),'已截止');
  assert.equal(stateLabel({...form,closesAt:null}),'開放中');
  assert.throws(()=>definition({...base(),deadline:'2000-01-01T12:00'},true));
});
test('僅詢問意願也能建立，複製時清除時間及原有回覆',()=>{
  const form=definition(base(),true);
  assert.equal(form.title,'活動測試');
  assert.deepEqual(response(form,false,{}),{going:false,answers:{}});
  const old={...data(),closesAt:new Date('2030-01-01T00:00Z'),id:'id',answers:'ignored'};
  const copy=editable(old,true);
  assert.equal(copy.deadline,'');
  assert.equal(editable(old).deadline,'2030-01-01T08:00');
  assert.equal(Object.hasOwn(copy,'id'),false);assert.equal(Object.hasOwn(copy,'answers'),false);
  copy.blocks[1].options[0]='中';assert.equal(old.blocks[1].options[0],'早');
});
test('驗證重複、空值、選項數量和項目上限',()=>{
  assert.throws(()=>definition(blank()));
  const make=options=>definition({...base(),blocks:[{...block('single'),label:'選一個',options}]});
  for(const options of [['a','Ａ'],['一',' 一 '],['早',' '],['一'],Array.from({length:11},(_,i)=>String(i))])assert.throws(()=>make(options));
  assert.throws(()=>definition({...base(),blocks:Array(9).fill({...block('text'),label:'姓名'})}));
  assert.throws(()=>definition({...base(),blocks:[{kind:'invalid'}]}));
});
test('未參加不保留隱藏答案，仍可填一般題目',()=>{
  const s=data();
  assert.throws(()=>response(s,undefined,{}),e=>e.field==='going');
  assert.throws(()=>response(s,true,{}),e=>e.field==='q1');
  assert.throws(()=>response(s,true,{q1:'中'}));
  assert.throws(()=>response(s,true,{q1:'晚',q2:['拍照','拍照']}));
  assert.throws(()=>response(s,true,{q1:'晚',q2:['其他']}));
  assert.throws(()=>response(s,true,{q1:'晚',q3:'字'.repeat(1001)}));
  const no=response(s,false,{q1:'早',q2:['拍照'],q3:' 下次參加 '});
  assert.deepEqual(no.answers,{q0:null,q1:null,q2:null,q3:'下次參加'});
  assert.equal(valueFor(questions(s)[0],no),'不適用');
  assert.equal(valueFor(questions(s)[1],response(s,true,{q1:'晚'})),'未填寫');
});
test('統計回答人數、複選分項與 CSV 的內容安全',()=>{
  const s=data(),rows=[{...response(s,true,{q1:'早',q2:['拍照','找線索'],q3:'=1+1'}),name:'+示範'},
    {...response(s,false,{q3:'第一行\n含 "引號",逗號'}),name:'小海'}];
  const report=stats(s,rows);
  assert.deepEqual([report.yes,report.no],[1,1]);
  assert.deepEqual(report.groups.map(g=>g.count),[1,1]);
  assert.deepEqual(report.groups[1].choices.map(c=>c.count),[1,1]);
  const file=csv(s,rows);
  assert.ok(file.startsWith('\uFEFF')&&file.includes("'+示範")&&file.includes("'=1+1"));
  assert.ok(file.includes('第一行\n含 ""引號"",逗號')&&file.includes('找線索、拍照'));
  assert.equal(esc('<img alt="foo" src="x">'),'&lt;img alt=&quot;foo&quot; src=&quot;x&quot;&gt;');
});
