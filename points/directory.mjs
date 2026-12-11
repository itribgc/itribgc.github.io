const clean=v=>String(v??'').trim();
const mail=v=>clean(v).toLowerCase();
export function directoryRows(rows){
  const headers=(rows[0]||[]).map(mail);
  const names=headers.flatMap((h,i)=>['姓名','社員姓名'].includes(h)?[i]:[]);
  const emails=headers.flatMap((h,i)=>['gmail','email','e-mail','電子郵件','電子信箱'].includes(h)?[i]:[]);
  if(names.length!==1||emails.length!==1)throw Error('Email 名單第一列須各有一欄姓名與 Email（或 gmail）。');
  return rows.slice(1).map(r=>({name:clean(r[names[0]]),email:mail(r[emails[0]])})).filter(r=>r.name||r.email);
}

export function matchDirectory(name,uid,directory,people){
  const entries=directory.filter(r=>r.name===name);
  if(!name||entries.length!==1)return {reason:entries.length?'Email 名單姓名重複':'Email 名單缺少此姓名'};
  const {email}=entries[0];
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))return {reason:'Email 缺漏或格式有誤'};
  if(directory.filter(r=>r.email===email).length!==1)return {email,reason:'Email 名單中信箱重複'};
  const accounts=people.filter(p=>mail(p.email)===email);
  if(accounts.length!==1)return {email,reason:accounts.length?'網站有多個相同信箱':'網站沒有相符信箱'};
  const account=accounts[0];
  if(uid && uid!==account.uid || people.some(p=>p.name===name && p.uid!==account.uid))return {email,reason:'信箱與 UID 或姓名指向不同帳號'};
  return {uid:account.uid,email,reason:'姓名與名單信箱唯一相符'};
}
