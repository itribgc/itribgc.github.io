// Administrative views only. Keep account numbers out of visible labels and exports.
export const server={source:'server'};
export const byName=(a,b)=>a.name.localeCompare(b.name,'zh-Hant')||a.nick.localeCompare(b.nick,'zh-Hant');
export const label=p=>p.name+(p.nick&&p.nick!==p.name?'（'+p.nick+'）':'');
export const matchMember=(p,input)=>[p.name,p.nick].some(v=>v?.normalize('NFKC').toLocaleLowerCase().includes(input.trim().normalize('NFKC').toLocaleLowerCase()));
export async function directory(db){
 const names=new Map();
 // The profile rule intentionally limits each name lookup to six documents.
 async function privateNames(){
  let cursor;
  const query=db.collection('memberNames').orderBy(firebase.firestore.FieldPath.documentId()).limit(6);
  for(;;){
   const page=await (cursor?query.startAfter(cursor):query).get(server);
   for(const d of page.docs)names.set(d.id,d.data().realName);
   if(page.size<6)break;
   cursor=page.docs.at(-1);
  }
 }
 const [profiles,books,disabled]=await Promise.all([
  db.collection('users').get(server),db.collection('pilotMemberPoints').get(server),
  db.collection('clubAccess').where('enabled','==',false).get(server),privateNames()
 ]);
 const accounts=new Map(books.docs.map(d=>[d.id,d.data()]));
 const blocked=new Set(disabled.docs.map(d=>d.id));
 const people=profiles.docs.map(d=>{
  const book=accounts.get(d.id),profile=d.data();
  const name=names.get(d.id)||book?.realName||(d.id===window.BGCMemberLabPolicy?.ADMIN_UID?'管理員':'姓名待補');
  return {uid:d.id,name,nick:profile.displayName||'',nickname:profile.displayName||'',email:profile.email||'',
   enabled:book?.enabled!==false&&!blocked.has(d.id)};
 }).sort(byName);
 return {accounts,people,byId:new Map(people.map(p=>[p.uid,p]))};
}

export function memberPicker(root,people,{selected,select,empty='找不到符合的社員。'}){
 const input=root.querySelector('input[type=search]'),list=root.querySelector('[data-members]');
 function render(){
  list.replaceChildren();
  const matches=people.filter(p=>matchMember(p,input.value));
  for(const p of matches){
   const button=document.createElement('button');
   button.type='button';button.textContent=label(p);
   button.disabled=selected(p.uid);
   if(button.disabled)button.textContent+=' · 已加入';
   button.onclick=()=>{select(p);render();input.focus({preventScroll:true});};
   list.append(button);
  }
  if(!matches.length)list.textContent=empty;
 }
 input.oninput=render;render();
 return render;
}
