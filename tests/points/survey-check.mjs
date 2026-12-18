import assert from 'node:assert/strict';
import {gameNames,duration,surveyData,choiceLabel,range} from '../../registrations/survey.mjs';
import {participant,report,csv} from '../../registrations/reports.mjs';

for(const separator of ['；',';','、','，',',','／','/','+','＋','|','\n','\r\n','  ','和','與','及','&','＆','']){
  assert.deepEqual(gameNames(' 阿瓦隆'+separator+'花磚物語 '),['阿瓦隆','花磚物語']);
}
assert.deepEqual(gameNames('票劵之旅 風聲；；  狼人殺，'),['票劵之旅','風聲','狼人殺']);
assert.deepEqual(gameNames(' ； 、 ， + ｜ \n'),[]);
for(const single of ['瘋狂詭宅+擴充長蛇之路','瘋狂詭宅 ＋ 擴充長蛇之路','Ticket to Ride',
  'Dungeons & Dragons','《記憶，迷宮》','花磚物語（A／B）','阿瓦隆之夜','風聲和','未知的遊戲名']){
  assert.deepEqual(gameNames(single),[single]);
}
assert.deepEqual(gameNames('風聲 阿瓦隆；Ticket to Ride Azul'),['風聲','阿瓦隆','Ticket to Ride','Azul']);
for(const name of ['Air, Land, & Sea','air,land,& sea','Unmatched: Battle of Legends, Volume One',
  'Unmatched: Battle of Legends, Volume Two','Labyrinth: The War on Terror, 2001 – ?',
  'Fury of Dracula (Third/Fourth Edition)','Power Grid Deluxe: Europe/North America']){
  assert.deepEqual(gameNames('阿瓦隆； '+name+', Azul'),['阿瓦隆',name,'Azul']);
}
assert.deepEqual(gameNames('Air, Land, Sea'),['Air','Land','Sea']);
assert.deepEqual(gameNames('《文明 之旅》、Ticket to Ride；瘋狂詭宅+擴充長蛇之路'),['《文明 之旅》','Ticket to Ride','瘋狂詭宅+擴充長蛇之路']);
for(const sample of ['120~150分鐘','120 分 ～ 150 分','１２０至１５０','120-150','120–150']){
  assert.deepEqual(duration(sample),{minutes:120,minutesMax:150});
}
assert.deepEqual(duration('45'),{minutes:45,minutesMax:45});
for(const invalid of ['','0','1.5','90分鐘以上','150~120','-3','3.0','120~','1～1441'])assert.equal(duration(invalid),null);
assert.equal(range(3,3),'3');
assert.equal(choiceLabel('需要時可協助'),'被動開桌');
const f=new FormData();
const checkInvalid=name=>assert.throws(()=>surveyData(f),err=>err.field===name);
checkInvalid('choice');
f.set('choice','需要時可協助');
checkInvalid('plan0-own');
f.set('plan0-club','阿瓦隆、風聲');
checkInvalid('plan0-minimum');
f.set('plan0-minimum','4');
f.set('plan0-maximum','2');
checkInvalid('plan0-maximum');
f.set('plan0-maximum','4');
checkInvalid('plan0-minutes');
f.set('plan0-minutes','120~150分鐘');
const one=surveyData(f);
assert.deepEqual(one.plans,[{own:'',club:'阿瓦隆；風聲',borrowed:'',minimum:4,maximum:4,minutes:120,minutesMax:150}]);
f.set('second','on');
checkInvalid('plan1-own');
f.set('plan1-borrowed','化裝舞會\n卡卡頌');
f.set('plan1-minimum','1');f.set('plan1-maximum','5');f.set('plan1-minutes','60');
f.set('plan1-own','瘋狂詭宅+擴充長蛇之路');
f.set('guest','on');f.set('notes','   =1+2  ');
checkInvalid('guestName');
f.set('guestName','　 ');
checkInvalid('guestName');
f.set('guestName',' 姓名測試 ');
const two=surveyData(f);
assert.equal(two.plans.length,2);
assert.equal(two.guest,true);
assert.equal(two.notes,'=1+2');
assert.equal(two.plans[1].borrowed,'化裝舞會；卡卡頌');
f.set('choice','主動開桌');
assert.deepEqual(surveyData(f).plans,two.plans);
f.set('plan1-maximum','41');
checkInvalid('plan1-maximum');
f.set('plan1-own','甲'.repeat(251));
checkInvalid('plan1-own');
f.delete('second');
assert.deepEqual(surveyData(f).plans,one.plans);
f.set('choice','不開桌');
f.set('second','on');
assert.deepEqual(surveyData(f),{choice:'不開桌',plans:[],notes:'=1+2',guest:true,guestName:'姓名測試'});
f.set('notes','甲'.repeat(501));
checkInvalid('notes');
const item={name:'participants/test01',createTime:'2026-12-01T16:02:03Z',updateTime:'2026-12-02T00:02:03Z'};
const legacy=participant({...item,fields:{choice:{stringValue:'主動開桌'},game:{stringValue:'舊遊戲'},minutes:{integerValue:'45'},notes:{stringValue:'舊意見'}}});
assert.equal(legacy.plans[0].legacyGame,'舊遊戲');
assert.equal(legacy.plans[0].own,undefined);
assert.deepEqual(participant({...item,fields:{plans:{arrayValue:{}}}}).plans,[]);
const members=new Map([['test01',{name:'甲',active:true,eligible:true}],['test02',{name:'乙',active:true,eligible:true}]]);
const data=report(members,[legacy,{...two,uid:'test02'}],new Map());
const sheet=csv({title:'模擬例會'},data,'報名結果');
for(const phrase of ['被動開桌','第一套劇本－借用社產','第二套劇本－向其他社員借用','舊遊戲','2026-12-02 00:02:03','120～150','化裝舞會；卡卡頌',"'=1+2"])assert.ok(sheet.includes(phrase));
assert.equal(new Set(sheet.split('\r\n').map(row=>row.split('","').length)).size,1);
assert.equal(data.missing.length,0);
console.log('通過開桌意願、遊戲辨識、時間範圍、切換劇本、舊表單相容及 CSV 測試。');
