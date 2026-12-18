export function watchStaff(db,user,change){
 if(!user||user.isAnonymous)return ()=>{};
 // In the site shell, wait for both officer access and completed enrollment.
 if(window.BGCEnrollment?.watch)return window.BGCEnrollment.watch(current=>{
  change(current?.uid===user.uid && window.BGCEnrollment.staff(user.uid));
 });
 if(user.uid===window.BGCMemberLabPolicy.ADMIN_UID){change(true);return ()=>{};}
 let live=true,last;
 const set=value=>{if(live&&last!==value){last=value;change(value);}};
 const stop=db.collection('clubRoles').doc(user.uid).onSnapshot({includeMetadataChanges:true},s=>set(!s.metadata.fromCache&&!s.metadata.hasPendingWrites&&s.data()?.active===true),()=>set(false));
 return ()=>{live=false;stop();};
}
