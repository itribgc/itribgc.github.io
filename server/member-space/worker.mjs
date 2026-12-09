import {Economy,ApiError} from './economy.mjs';
import {verifyFirebaseToken} from './auth.mjs';
import {CATALOG} from '../../admin/member-space-next/catalog.mjs';
function json(value,status=200,origin=''){return new Response(JSON.stringify(value),{status,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Vary':'Origin',...(origin?{'Access-Control-Allow-Origin':origin}:{} )}});}
async function body(request){const length=Number(request.headers.get('content-length')||0);if(length>12000)throw new ApiError('BODY_TOO_LARGE','請求內容過大。',413);const reader=request.body?.getReader();if(!reader)return {};const chunks=[];let size=0;while(true){const {value,done}=await reader.read();if(done)break;size+=value.length;if(size>12000){await reader.cancel();throw new ApiError('BODY_TOO_LARGE','請求內容過大。',413);}chunks.push(value);}const all=new Uint8Array(size);let offset=0;for(const chunk of chunks){all.set(chunk,offset);offset+=chunk.length;}try{return JSON.parse(new TextDecoder().decode(all));}catch{throw new ApiError('BAD_JSON','請求格式不正確。');}}
export async function handle(request,env,{verify=verifyFirebaseToken}={}){
 const origin=request.headers.get('origin')||'',allowed=(env.ALLOWED_ORIGINS||'').split(',').map(s=>s.trim()).filter(Boolean),cors=allowed.includes(origin)?origin:'';
 try{
  if(origin&&!cors)throw new ApiError('ORIGIN_DENIED','此網站尚未允許使用交易 API。',403);
  if(request.method==='OPTIONS')return new Response(null,{status:204,headers:{'Access-Control-Allow-Origin':cors,'Access-Control-Allow-Methods':'GET,POST,PUT,OPTIONS','Access-Control-Allow-Headers':'Authorization,Content-Type','Access-Control-Max-Age':'600','Vary':'Origin'}});
  if(!env.DB||!env.ADMIN_UID||!env.FIREBASE_PROJECT_ID)throw new ApiError('NOT_CONFIGURED','正式交易後端尚未設定完成。',503);
  const auth=request.headers.get('authorization')||'';if(!auth.startsWith('Bearer '))throw new ApiError('UNAUTHORIZED','請先登入管理員帳號。',401);
  const claims=await verify(auth.slice(7),env.FIREBASE_PROJECT_ID);if(claims.sub!==env.ADMIN_UID)throw new ApiError('ADMIN_ONLY','此階段僅開放管理員使用。',403);
  const url=new URL(request.url),economy=new Economy(env.DB),uid=claims.sub;
  if(url.pathname==='/api/catalog'&&request.method==='GET'){const rows=(await env.DB.prepare('SELECT id,price,active FROM products').all()).results;return json({items:CATALOG.map(item=>{const row=rows.find(r=>r.id===item.id);return row&&row.active?{...item,price:row.price}:null;}).filter(Boolean)},200,cors);}
  if(url.pathname==='/api/me'&&request.method==='GET'){await economy.ensure(uid);return json(await economy.me(uid),200,cors);}
  if(['POST','PUT'].includes(request.method)&&request.headers.get('content-type')?.split(';')[0]!=='application/json')throw new ApiError('CONTENT_TYPE','此操作只接受 JSON。',415);
  if(url.pathname==='/api/purchase'&&request.method==='POST'){const data=await body(request);if(Object.keys(data).some(k=>!['itemId','requestId','expectedPrice'].includes(k)))throw new ApiError('UNEXPECTED_FIELDS','請勿傳入餘額或他人的會員識別碼。');return json(await economy.purchase(uid,data.itemId,data.requestId,data.expectedPrice),200,cors);}
  if(url.pathname==='/api/admin/opening-credit'&&request.method==='POST'){if(env.ENABLE_OPENING_CREDIT!=='true')throw new ApiError('OPENING_DISABLED','首次入帳尚未啟用。',403);await economy.ensure(uid);return json(await economy.opening(uid),200,cors);}
  if(url.pathname==='/api/profile'&&request.method==='PUT'){const data=await body(request);return json(await economy.save(uid,data.look,data.revision),200,cors);}
  throw new ApiError('NOT_FOUND','找不到這個 API。',404);
 }catch(error){if(error instanceof ApiError)return json({error:{code:error.code,message:error.message}},error.status,cors);console.error('Member economy unavailable');return json({error:{code:'SERVICE_UNAVAILABLE',message:'交易服務暫時無法使用，請稍後重試。請勿自行修改顯示餘額。'}},503,cors);}
}
export default {fetch:handle};
