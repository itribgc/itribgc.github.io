import {randomBytes} from 'node:crypto';
export const port=Number(process.env.CHAT_EMULATOR_PORT || 8197);
export const project='demo-club-chat',base='projects/'+project+'/databases/(default)/documents';
export const id=()=>randomBytes(10).toString('hex');
export function token(uid){
 const enc=x=>Buffer.from(JSON.stringify(x)).toString('base64url'),now=Math.floor(Date.now()/1000);
 return enc({alg:'none',typ:'JWT'})+'.'+enc({sub:uid,user_id:uid,aud:project,iss:'https://securetoken.google.com/'+project,iat:now,exp:now+3600,firebase:{sign_in_provider:'password'}})+'.';
}
export function call(uid,path,method='GET',data){
 return fetch('http://127.0.0.1:'+port+'/v1/'+base+path,{method,headers:{...(uid?{Authorization:'Bearer '+(uid==='owner'?'owner':token(uid))}:{}),'Content-Type':'application/json'},body:data&&JSON.stringify(data)});
}
export const str=stringValue=>({stringValue});
export async function seedMember(uid,name,enrolled=true){
 const fields={displayName:str(name)};
 if(enrolled)fields.displayNameConfirmed={booleanValue:true};
 const r=await call('owner','/users/'+uid,'PATCH',{fields});if(!r.ok)throw Error(await r.text());
 if(enrolled){
  const row=await call('owner','/memberNames/'+uid,'PATCH',{fields:{realName:str('隔離測試'),at:{timestampValue:new Date().toISOString()}}});
  if(!row.ok)throw Error(await row.text());
 }
}
export const pilotPair=(uid,mid,text,mode='member')=>pair(uid,mid,text,mode,'pilotOfficialChats');
export function pair(uid,mid,text,mode='member',collection='officialChats'){
 const name=base+'/'+collection+'/'+uid;
 const write=(name,fields,time)=>({update:{name,fields},updateTransforms:[{fieldPath:time,setToServerValue:'REQUEST_TIME'}]});
 return [write(name,{lastId:str(mid),lastMode:str(mode),lastText:str(text)},'lastAt'),
  write(name+'/messages/'+mid,{senderMode:str(mode),senderUid:str(mode==='member'?uid:'demo-official'),text:str(text),read:{booleanValue:false}},'sentAt')];
}
export const commit=(actor,writes)=>call(actor,':commit','POST',{writes});
