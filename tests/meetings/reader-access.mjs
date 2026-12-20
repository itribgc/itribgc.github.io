// Check the staged catalogue rollout on a disposable Firestore emulator only.
import assert from 'node:assert/strict';
import {base,call,commit,id,port,project,seedMember,str} from '../chat/emulator.mjs';
import {coverId} from '../../meetings/cover-store.mjs';
assert.equal(project,'demo-club-chat');
assert.equal(port,8381);
const shared=process.env.READER_SHARED==='1';
const ordinary='reader'+id(), staff='editor'+id(), blocked='blocked'+id(), locked='locked'+id();
const stock='/meetingClubGames/current', games='meetingGameLibrary', titles='meetingGameTitles';
const name='典籍測試'+id(), key=await coverId(name), cover='/meetingGameCovers/'+key;
const field=value=>({booleanValue:value});
let count=0;
async function check(task,status,label){
 const response=await task;
 assert.equal(response.status,status,label);
 count++;
 return response;
}
const seed=(path,fields)=>check(call('owner',path,'PATCH',{fields}),200,'seed '+path.split('/')[1]);
const write=(path,fields)=>({
 update:{name:base+path,fields:{...fields,rev:{integerValue:'1'}}},
 updateTransforms:[{fieldPath:'at',setToServerValue:'REQUEST_TIME'}]
});
const list=(uid,collectionId,limit,hidden)=>call(uid,':runQuery','POST',{structuredQuery:{
 from:[{collectionId}],limit,...(hidden===undefined?{}:{where:{fieldFilter:{
  field:{fieldPath:'hidden'},op:'EQUAL',value:field(hidden)
 }}})
}});
await seedMember(ordinary,'一般社員',false);
await seedMember(staff,'測試幹部');
await seedMember(blocked,'已停權');
await seed('/clubRoles/'+staff,{active:field(true)});
await seed('/clubAccess/'+blocked,{enabled:field(false)});
await seed('/users/'+locked,{displayName:str('待改密碼'),mustChangePassword:field(true)});
const writes=[
 write(stock,{titles:str(name)}),write(cover,{weight100:{integerValue:'317'}}),
 write('/'+games+'/'+key,{name:str(name),key:str(key),how:str('測試簡介'),tip:str('測試攻略'),hidden:field(false)}),
 {update:{name:base+'/'+titles+'/'+key,fields:{name:str(name)}}}
];
for(const op of writes.slice(0,3))await check(commit(ordinary,[op]),403,'ordinary cannot create');
await check(commit(staff,writes),200,'officer can manage stock, covers, game details and index');
await seed('/'+games+'/'+await coverId(name+'秘密'),{name:str('已下架'),hidden:field(true)});
for(const [uid,permitted] of [[staff,true],[ordinary,shared],[null,false],[blocked,false],[locked,false],['missing'+id(),false]]){
 const status=permitted?200:403;
 await check(call(uid,stock),status,'stock read');
 await check(call(uid,cover),status,'single cover read');
 await check(list(uid,titles,40),status,'title index read');
 const results=await check(list(uid,games,20,false),status,'visible game query');
 if(permitted)assert.deepEqual((await results.json()).filter(row=>row.document).map(row=>row.document.fields.name.stringValue),[name]);
 await check(list(uid,titles,41),403,'title limit');
 await check(list(uid,games,21,false),403,'game limit');
 if(uid===staff)continue;
 await check(list(uid,games,20),403,'no unfiltered list');
 await check(list(uid,games,20,true),403,'no hidden games');
 await check(call(uid,'/'+games+'/'+key),403,'no staff direct reads');
 await check(call(uid,'/clubMeetingState/current'),403,'meeting audience unchanged');
 await check(commit(uid,[{delete:base+stock}]),403,'cannot delete');
}
console.log(count,'項典籍讀寫檢查通過。',shared?'社員唯讀':'原正式站權限');
