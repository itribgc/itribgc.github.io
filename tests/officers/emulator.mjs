import {randomBytes} from 'node:crypto';
import policy from '../../admin/member-lab/access-policy.js';
export const admin=policy.ADMIN_UID, project='demo-club-roles';
export const base='projects/'+project+'/databases/(default)/documents';
export const url='http://127.0.0.1:8193/v1/'+base;
export function token(uid){
 const enc=x=>Buffer.from(JSON.stringify(x)).toString('base64url');
 const now=Math.floor(Date.now()/1000);
 return enc({alg:'none',typ:'JWT'})+'.'+enc({sub:uid,user_id:uid,aud:project,iss:'https://securetoken.google.com/'+project,iat:now,exp:now+3600,firebase:{sign_in_provider:'password'}})+'.';
}
export async function call(uid,path,method='GET',body){
 return fetch(url+path,{method,headers:{...(uid?{Authorization:'Bearer '+(uid==='owner'?'owner':token(uid))}:{}),'Content-Type':'application/json'},body:body&&JSON.stringify(body)});
}
export async function seed(uid,name){
 const r=await call('owner','/users/'+uid,'PATCH',{fields:{displayName:{stringValue:name}}});
 if(!r.ok)throw Error(await r.text());
}
export function change(uid,revision,active,year,actor=admin){
 const event=randomBytes(10).toString('hex'),root=base+'/clubRoles/'+uid;
 const fields={active:{booleanValue:active},year:{integerValue:year},by:{stringValue:actor},revision:{integerValue:revision},lastEvent:{stringValue:event}};
 return [root,root+'/events/'+event].map(name=>({update:{name,fields},updateTransforms:[{fieldPath:'at',setToServerValue:'REQUEST_TIME'}]}));
}
