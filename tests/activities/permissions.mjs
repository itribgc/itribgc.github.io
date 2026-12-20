// Use only the local Firestore emulator with the production baseline plus surveys.rules.fragment.
import assert from 'node:assert/strict';
import {port,base,call,id,seedMember,commit} from '../chat/emulator.mjs';
import policy from '../../admin/member-lab/access-policy.js';
import {block,response} from '../../activities/model.mjs';
assert.ok(port>=8366&&port<=8379);
const [gm,user,other,disabled,locked,outsider]=Array.from({length:6},()=>id());
const admin=policy.ADMIN_UID;
function encode(x){
  if(x===null)return {nullValue:null};
  if(typeof x==='string')return {stringValue:x};
  if(typeof x==='number')return {integerValue:String(x)};
  if(typeof x==='boolean')return {booleanValue:x};
  if(x instanceof Date)return {timestampValue:x.toISOString()};
  if(Array.isArray(x))return {arrayValue:{values:x.map(encode)}};
  return {mapValue:{fields:Object.fromEntries(Object.entries(x).map(([k,v])=>[k,encode(v)]))}};
}
const fields=x=>encode(x).mapValue.fields;
const write=(p,data,stamp=['createdAt','updatedAt'],patch=false)=>({
  update:{name:base+'/'+p,fields:fields(data)},updateTransforms:stamp.map(fieldPath=>({fieldPath,setToServerValue:'REQUEST_TIME'})),
  ...(patch?{updateMask:{fieldPaths:Object.keys(data)}}:{})
});
const set=(uid,p,data)=>commit(uid,[write(p,data)]);
const patch=(uid,p,data)=>commit(uid,[write(p,data,['updatedAt'],true)]);
let checks=0;
async function verify(label,promise,allow=true){
  const res=await promise,body=await res.text();
  assert.equal(res.status,allow?200:403,label+' ['+res.status+'] '+(res.ok?'unexpected access':body.slice(0,490)));
  checks++;
}
const denied=(label,p)=>verify(label,p,false);
const owner=(p,data)=>verify('seed '+p.split('/')[0],call('owner','/'+p,'PATCH',{fields:fields(data)}));
for(const uid of [gm,user,other,disabled,locked,admin])await seedMember(uid,'示範',uid===gm);
await owner('clubRoles/'+gm,{active:true,year:2026});
await owner('clubAccess/'+disabled,{enabled:false});
await owner('users/'+locked,{displayName:'需改密碼',mustChangePassword:true});
const p='clubSurveys/'+id(),r=p+'/responses/',get=(who,path)=>call(who,'/'+path);
const question=(kind,options=[],onlyGoing=false,required=true)=>({...block(kind),label:'測試題',options,onlyGoing,required});
const blocks=[question('info',[],false,false),question('single',['早','晚']),question('multi',['步行','搭車'],true),question('text',[],true),question('text',[],false,false)];
const draft={status:'draft',version:1,title:'城市尋寶',description:'小隊集合',blocks,closesAt:null,createdBy:gm,updatedBy:gm};
const updating={status:'open',version:2,updatedBy:gm};
const yes={version:1,...response(draft,true,{q1:'早',q2:['步行','搭車'],q3:'我可以帶路。'})};
const no={version:1,...response(draft,false,{q1:'晚'})};
await denied('社員不能建立調查',set(user,p,{...draft,createdBy:user,updatedBy:user}));
await denied('無法假冒他人',set(admin,p,draft));
await denied('無效選項',set(gm,p,{...draft,blocks:[question('multi',['早','早'])]}));
await denied('無效文字題',set(gm,p,{...draft,blocks:[question('text',['其餘'])]}));
await denied('文字題的選項仍須為空清單',set(gm,p,{...draft,blocks:[question('text','')]}));
await denied('題目不可超過 160 字',set(gm,p,{...draft,blocks:[{...question('text'),label:'字'.repeat(161)}]}));
await denied('不可夾帶任意欄位',set(gm,p,{...draft,other:'x'}));
await verify('現任幹部可以儲存草稿',set(gm,p,draft));
await verify('管理員可以讀取草稿',get(admin,p));
await denied('社員不能讀取草稿',get(user,p));
await denied('社員不能瀏覽整個集合',get(user,'clubSurveys'));
await denied('草稿不能填答',set(gm,r+gm,yes));
await denied('社員不能發布',patch(user,p,{...updating,updatedBy:user}));
await denied('過期無法發布',patch(gm,p,{...updating,closesAt:new Date(1)}));
await verify('幹部發布',patch(gm,p,updating));
await denied('發布後不可改題',patch(gm,p,{title:'另一份問卷',version:3,updatedBy:gm}));
await verify('普通社員可查看開放調查',get(user,p));
await verify('普通社員可依狀態查詢',call(user,':runQuery','POST',{structuredQuery:{from:[{collectionId:'clubSurveys'}],where:{fieldFilter:{field:{fieldPath:'status'},op:'EQUAL',value:encode('open')}}}}));
await verify('幹部可查詢調查清單',get(gm,'clubSurveys'));
for(const who of [null,disabled,locked,outsider]){
  await denied('未通過身分檢查不可瀏覽',get(who,p));
  await denied('未通過身分檢查不可填答',set(who,r+(who||user),yes));
}
await denied('不可代填',set(gm,r+user,yes));
await denied('不得少題',set(user,r+user,{...yes,answers:{}}));
await denied('拒絕多餘題號',set(user,r+user,{...yes,answers:{...yes.answers,q7:null}}));
for(const [key,value] of [['q0','填在說明'],['q1','不在清單'],['q1',null],['q2',[]],['q2',['步行','步行']],['q2',['飛行']],['q2','步行'],['q3','  \n'],['q3','a'.repeat(1001)],['q3',5]]){
  await denied('拒絕無效答案 '+key,set(user,r+user,{...yes,answers:{...yes.answers,[key]:value}}));
}
await denied('不參加者不可偽填限定題',set(user,r+user,{...yes,going:false}));
await verify('參加並填答',set(user,r+user,yes));
await verify('不參加可免填限定題',set(other,r+other,no));
await verify('可單筆讀本人回覆',get(user,r+user));
await denied('不可讀他人',get(other,r+user));
await denied('不可列出整場回覆',get(user,r.slice(0,-1)));
await verify('管理員查結果',get(admin,r.slice(0,-1)));
await verify('幹部查結果',get(gm,r.slice(0,-1)));
await denied('不可重設初次時間',set(user,r+user,{...no,version:2}));
await denied('不可刪他人回覆',call(gm,'/'+r+user,'DELETE'));
const race=await Promise.all([patch(user,r+user,{...no,version:2}),patch(user,r+user,{...yes,version:2})]);
assert.deepEqual(race.map(s=>s.status).sort(),[200,403]);checks++;
await denied('禁止過時版本',patch(user,r+user,{...yes,version:2}));
await verify('管理員截止',patch(admin,p,{version:3,status:'closed',updatedBy:admin}));
await denied('截止後不可修改',patch(user,r+user,{...yes,version:3}));
await denied('截止後不可新增',set(admin,r+admin,yes));
await verify('截止後本人可讀取',get(user,r+user));
await denied('不允許刪除已發布調查',call(admin,'/'+p,'DELETE'));
const timed='clubSurveys/'+id();
await owner(timed,{...draft,status:'open',closesAt:new Date(1)});
await denied('伺服器以截止時間拒絕',set(user,timed+'/responses/'+user,yes));
const max='clubSurveys/'+id(),opts=Array.from({length:10},(_,i)=>'選項'+i);
const full={...draft,closesAt:new Date(Date.now()+86400000),blocks:Array.from({length:8},()=>question('multi',opts,true))};
await owner('clubAccess/'+gm,{enabled:true});
await owner('clubAccess/'+user,{enabled:true});
await verify('最多 8 題各 10 個選項',set(gm,max,full));
await verify('最大題數發布',patch(gm,max,updating));
const filled={...yes,answers:Object.fromEntries(full.blocks.map((_,i)=>['q'+i,opts]))};
await verify('填滿 8 題各 10 個選項',set(user,max+'/responses/'+user,filled));
await verify('幹部本人填滿 8 題',set(gm,max+'/responses/'+gm,filled));
await verify('幹部本人修改 8 題',patch(gm,max+'/responses/'+gm,{...filled,version:2}));
const simple='clubSurveys/'+id();
const placed='clubSurveys/'+id();
await denied('發布位置不可為文字',set(gm,placed,{...draft,onHome:'home'}));
await denied('不可發布到空白位置',set(gm,placed,{...draft,status:'open',onHome:false,onForum:false}));
await verify('只刊登首頁',set(gm,placed,{...draft,status:'open',onHome:true,onForum:false}));
await denied('社員不能改刊登位置',patch(user,placed,{onForum:true,version:2,updatedBy:user}));
await denied('刊登時不能改題目',patch(gm,placed,{onForum:true,title:'不同',version:2,updatedBy:gm}));
await denied('不允許第三方連結',patch(gm,placed,{onForum:true,url:'test',version:2,updatedBy:gm}));
await verify('幹部可同時刊登兩處',patch(gm,placed,{onForum:true,version:2,updatedBy:gm}));
await verify('管理員可改為只刊登論壇',patch(admin,placed,{onHome:false,version:3,updatedBy:admin}));
await verify('關閉已刊登問卷',patch(gm,placed,{status:'closed',version:4,updatedBy:gm}));
await denied('不能重刊已截止的問卷',patch(gm,placed,{onHome:true,version:5,updatedBy:gm}));
await verify('管理員直接發布簡單調查',set(admin,simple,{...draft,status:'open',blocks:[],updatedBy:admin,createdBy:admin}));
await verify('僅回答參加意願',set(other,simple+'/responses/'+other,{version:1,going:true,answers:{}}));
await owner('clubRoles/'+gm,{active:false});
await denied('卸任後不可查結果',get(gm,r.slice(0,-1)));
await denied('卸任後不可新建',set(gm,'clubSurveys/'+id(),draft));
await verify('卸任後仍可當社員填答',set(gm,simple+'/responses/'+gm,{version:1,going:true,answers:{}}));
await owner('clubRoles/'+gm,{active:true});
await owner('clubAccess/'+gm,{enabled:false});
await denied('停用幹部不可查結果',get(gm,r.slice(0,-1)));
await owner('clubAccess/'+gm,{enabled:true});
await verify('復權後可查結果',get(gm,r.slice(0,-1)));
console.log('Activity surveys:',checks,'emulator checks passed.');
