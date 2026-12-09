import {ApiError} from './economy.mjs';
const KEY_URL='https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com';
let keyCache=null,keyExpires=0,lastRefresh=0;
function bytes(s){return Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));}
function decode(s){return JSON.parse(new TextDecoder().decode(bytes(s)));}
export async function verifyFirebaseToken(token,project,{fetcher=fetch,cryptoAPI=crypto,clock=()=>Date.now(),keys=null}={}){
 try{
  if(typeof token!=='string'||token.length>12000)throw Error('token');
  const parts=token.split('.');if(parts.length!==3)throw Error('token');const header=decode(parts[0]),claims=decode(parts[1]),now=clock()/1000;
  if(header.alg!=='RS256'||typeof header.kid!=='string'||header.kid.length>200||claims.aud!==project||claims.iss!==`https://securetoken.google.com/${project}`||typeof claims.sub!=='string'||!claims.sub||claims.sub.length>128||!Number.isFinite(claims.exp)||claims.exp<=now||!Number.isFinite(claims.iat)||claims.iat>now+60||!Number.isFinite(claims.auth_time)||claims.auth_time>now+60||claims.auth_time<0||claims.firebase?.sign_in_provider==='anonymous'||(claims.nbf!==undefined&&(!Number.isFinite(claims.nbf)||claims.nbf>now+60)))throw Error('claims');
  if(!keys){if(!keyCache||clock()>=keyExpires){if(keyCache&&clock()-lastRefresh<30000)throw Error('refresh');const r=await fetcher(KEY_URL,{signal:AbortSignal.timeout(8000)});if(!r.ok)throw Error('keys');const jwks=await r.json();if(!Array.isArray(jwks.keys)||jwks.keys.length>20)throw Error('keys');keyCache=jwks.keys;lastRefresh=clock();const ttl=Number(r.headers.get('cache-control')?.match(/max-age=(\d+)/)?.[1]||300);keyExpires=clock()+Math.min(3600,Math.max(60,ttl))*1000;}keys=keyCache;}
  const jwk=keys.find(k=>k.kid===header.kid&&k.kty==='RSA'&&(!k.alg||k.alg==='RS256'));if(!jwk)throw Error('key');const key=await cryptoAPI.subtle.importKey('jwk',jwk,{name:'RSASSA-PKCS1-v1_5',hash:'SHA-256'},false,['verify']);const ok=await cryptoAPI.subtle.verify('RSASSA-PKCS1-v1_5',key,bytes(parts[2]),new TextEncoder().encode(parts[0]+'.'+parts[1]));if(!ok)throw Error('signature');return claims;
 }catch{throw new ApiError('UNAUTHORIZED','登入憑證無效或已到期，請重新登入。',401);}
}
