import {rate} from '../meetings/rewards.mjs?v=hosts3';
import {taipeiTime} from '../assets/js/club-csv.mjs?v=ops1';
const clean=value=>String(value||'').trim().replace(/\s+/gu,' ');
export async function eventKey(day,title){
 const text=day+'|'+clean(title).normalize('NFKC').toLowerCase().replace(/\s+/gu,'');
 const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text));
 return Array.from(new Uint8Array(digest).slice(0,10),n=>n.toString(16).padStart(2,'0')).join('');
}
export function eventData(name,day,types,selected){
 const title=clean(name);
 if(!title||title.length>60)throw Error('請填寫 1～60 字的活動名稱。');
 if(!/^\d{4}-\d{2}-\d{2}$/.test(day)||!Number.isFinite(Date.parse(day))||new Date(day).toISOString().slice(0,10)!==day)throw Error('請選擇正確的活動日期。');
 if(!selected.size)throw Error('請先加入參加社員。');
 const roles=types.map(type=>({name:clean(type.name),points:rate(type.points)}));
 if(!roles.length||roles.some(r=>!r.name||r.name.length>24))throw Error('每個角色都需要 1～24 字的名稱。');
 if(new Set(roles.map(r=>r.name.normalize('NFKC').toLowerCase())).size!==roles.length)throw Error('角色名稱不能重複。');
 if([...selected.values()].some(n=>!Number.isInteger(n)||!roles[n]))throw Error('請確認每位社員的身分。');
 return {title,day,roles,members:Object.fromEntries(selected)};
}
export function totals(roles,members){
 const counts=roles.map(()=>0);
 for(const n of Object.values(members))counts[n]++;
 return roles.map((role,i)=>({...role,count:counts[i]}));
}
export const rulesText=d=>totals(d.roles,d.members).map(r=>r.name+' '+r.count+' 人 × '+r.points+' 點').join('、');
export const eventState=d=>d.state==='done'?'已結算':d.state==='pending'?'等待結算':'未發點';
export const eventColumns=['活動名稱','日期','參加人數','角色規則','姓名','身分','設定點數','實發點數','狀態','登錄時間（臺灣）','完成時間（臺灣）','經手人'];
export function eventRows(d,lookup){
 const body=[],rules=rulesText(d),entries=Object.entries(d.members);
 for(const [uid,i] of entries){
  const award=d.results?.[uid];
  body.push([d.title,d.day,entries.length,rules,award?.name||lookup(uid),d.roles[i].name,d.roles[i].points,award?.points??'',
    award?.skipped?'未發點（停用或無帳本資格）':eventState(d),taipeiTime(d.at),taipeiTime(d.finishedAt),lookup(d.by)]);
 }
 return body;
}
