// These are account entitlements, never store products or coin awards.
const portrait={id:'admin-nightwarden',slot:'avatar',name:'鎧甲守夜人',src:'/cabin/avatars/nightwarden.webp'};
const medal={id:'admin-omnipotent',slot:'title',name:'全能者'};
const wardrobe=[portrait,medal].map(item=>({...item,themeName:'管理員專屬',price:0,active:false}));
export const isWarden=uid=>!!uid&&uid===window.BGCMemberLabPolicy?.ADMIN_UID;
export const regalia=uid=>isWarden(uid)?wardrobe:[];
export function visibleLook(uid,look){
  // Old looks keep their background, bio and revision. No write on sign-in.
  if(isWarden(uid)&&!look?.adminOutfit)return {...look,avatar:portrait.id,title:medal.id};
  return look||{};
}
export const ring=uid=>isWarden(uid)?' club-officer club-warden':' club-officer';
