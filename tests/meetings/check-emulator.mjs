// REST emulator check: two independent clients use the same read version.
import assert from 'node:assert/strict';
const project='demo-meeting-pilot';
const root='http://127.0.0.1:8187/v1/projects/'+project+'/databases/(default)/documents';
const id=crypto.randomUUID(),path='/meetingAdminPilot/'+id;
const admin='oZ47YsZDQSdXPgu5igBFk7L3Rrf2';
function token(uid){
 const enc=x=>Buffer.from(JSON.stringify(x)).toString('base64url');
 return enc({alg:'none',typ:'JWT'})+'.'+enc({sub:uid,user_id:uid,aud:project,iss:'https://securetoken.google.com/'+project,iat:Math.floor(Date.now()/1000),exp:Math.floor(Date.now()/1000)+3600,firebase:{sign_in_provider:'password'}})+'.';
}
async function call(uid,route,method,body){
 return fetch(root+route,{method,headers:{Authorization:'Bearer '+token(uid),'Content-Type':'application/json'},body:body&&JSON.stringify(body)});
}
const initial=await call(admin,path,'PATCH',{fields:{occupied:{booleanValue:false}}});assert.equal(initial.status,200);
assert.equal((await call('ordinary',path,'GET')).status,403);
assert.equal((await call('ordinary',path,'PATCH',{fields:{occupied:{booleanValue:true}}})).status,403);
const dbname='projects/'+project+'/databases/(default)/documents'+path;
async function readSeat(){
 const snapshot=await call(admin,path,'GET');assert.equal(snapshot.status,200);
 const doc=await snapshot.json();assert.equal(doc.fields.occupied.booleanValue,false);
 return doc.updateTime;
}
const versions=await Promise.all([readSeat(),readSeat()]);
const results=await Promise.all(versions.map((updateTime,i)=>call(admin,':commit','POST',{writes:[{currentDocument:{updateTime},update:{name:dbname,fields:{occupied:{booleanValue:true},winner:{integerValue:String(i)}}}}]})));
assert.equal(results.filter(r=>r.ok).length,1,results.map(r=>r.status).join(','));
console.log('Emulator: admin allowed, ordinary account denied, exactly one competing versioned commit succeeded.',results.map(r=>r.status));
const [a,b]=Object.keys((await import('../../meetings/config.mjs')).seatTesters);
function value(v){
 if(typeof v==='string')return {stringValue:v};
 if(typeof v==='number')return {integerValue:String(v)};
 if(typeof v==='boolean')return {booleanValue:v};
 if(Array.isArray(v))return {arrayValue:{values:v.map(value)}};
 return {mapValue:{fields:Object.fromEntries(Object.entries(v).map(([k,x])=>[k,value(x)]))}};
}
const room={status:'開放選位',pilotSeats:true,roster:{[a]:'A',[b]:'B'},opens:1,closes:Date.now()+3600000,rev:1,
 places:{},swap:true,cancel:true,tables:[{id:'t',host:'',capacity:4,chairs:4,holds:{},locked:[],closed:false}]};
const write=(uid,m)=>call(uid,path,'PATCH',value(m).mapValue);
assert.equal((await write(admin,room)).status,200);
assert.equal((await call(a,path,'GET')).status,200);
const picked={...room,rev:2,sourceIndex:-1,targetIndex:0,places:{[a]:{table:'t',seat:'2'}}};
const pick=await write(a,picked);assert.equal(pick.status,200,await pick.text());
assert.equal((await write(b,{...picked,rev:3,places:{...picked.places,[b]:{table:'t',seat:'2'}}})).status,403);
assert.equal((await write(b,{...picked,rev:3,places:{}})).status,403);
assert.equal((await write(b,{...picked,rev:3,status:'已結束'})).status,403);
assert.equal((await write(a,{...picked,rev:3,sourceIndex:0,targetIndex:-1,places:{}})).status,200);
assert.equal((await write(admin,{...room,status:'已結束'})).status,200);
assert.equal((await call(a,path,'GET')).status,403);
console.log('Verified tester selection, occupied seat, own-seat scope, protected settings, cancellation and hidden history.');
