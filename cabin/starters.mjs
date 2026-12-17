export const names={
  ranger:'森林遊俠', mage:'星星法師', elf:'薄荷精靈', dragon:'翡翠幼龍', goblin:'芽芽哥布林',
  fox:'赤尾狐', owl:'夜梟巫師', slime:'史萊姆王', cat:'月影貓', knight:'熊騎士'
};
export const starters=Object.entries(names).map(([key,name])=>({
  id:'starter-'+key,slot:'avatar',name,themeName:'初始頭像',price:0,active:true,src:'/cabin/avatars/'+key+'.webp'
}));
export const starter=id=>starters.find(p=>p.id===id);
// A stable, varied placeholder is never persisted as a member's choice.
export function fallback(uid) {
  let hash=0;
  for(const c of uid)hash=(Math.imul(hash,31)+c.charCodeAt(0))>>>0;
  return starters[hash%starters.length];
}
export function publicName(text){
  return typeof text==='string' && text.trim() && !text.includes('@') ? text.trim().slice(0,20):'守夜人';
}
export const faceData=avatar=>({avatar,at:firebase.firestore.FieldValue.serverTimestamp()});
export const roomURL=uid=>'/cabin/?uid='+encodeURIComponent(uid);
