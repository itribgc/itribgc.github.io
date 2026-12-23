// A cancelled board stays locked until its host receipts have been processed.
// A separate removal job may then clean up a deliberately deleted form.
const stamp=()=>firebase.firestore.FieldValue.serverTimestamp();
const notice=(db,id)=>db.collection('clubMeetingJobs').doc('cancel-'+id);
const pointer=db=>db.collection('clubMeetingState').doc('current');
const boardRef=(db,id)=>db.collection('meetingAdminPilot').doc(id);
const changed='場次狀態或桌次已變動，請更新場次後再確認。';
const deletion=(uid,at)=>({deletedAt:at,deletedBy:uid});

async function stageCancellation(db,tx,ref,m,round,uid,at,remove){
  if(!m||m.id!==ref.id||['已結束','已取消'].includes(m.status))throw Error(changed);
  const mark={cancelledAt:at,cancelledBy:uid};
  if(round){
    const {data:r,ref:form}=round;
    if(!r||r.deletedAt||r.state!=='closed'||r.seatingId!==ref.id||
       ref.id!=='round-'+form.id||m.registrationId!==form.id)throw Error(changed);
    const head=pointer(db);
    if((await tx.get(head)).data()?.sid===form.id)tx.delete(head);
    tx.update(form,{state:'cancelled',...mark,...(remove?deletion(uid,at):{})});
  }
  const rev=m.rev+1;
  tx.update(ref,{status:'已取消',pilotSeats:false,seatReaders:[],rev,...mark});
  tx.set(notice(db,m.id),{kind:'cancelMeeting',sid:m.id,by:uid,due:at,rev});
}

export async function cancelMeeting(db,shown,uid){
  const ref=boardRef(db,shown.id);
  return db.runTransaction(async tx=>{
    const m=(await tx.get(ref)).data();
    if(!m||m.rev!==shown.rev||m.name!==shown.name||m.registrationId!==shown.registrationId)throw Error(changed);
    const form=m.registrationId?db.collection('clubMeetingRounds').doc(m.registrationId):null;
    const round=form?{ref:form,data:(await tx.get(form)).data()}:null;
    await stageCancellation(db,tx,ref,m,round,uid,stamp(),false);
  });
}

export async function removeRegistration(db,ref,shown,user){
  return db.runTransaction(async tx=>{
    const live=(await tx.get(ref)).data();
    if(!live||live.deletedAt)return false;
    if(live.title!==shown.title||!live.deadline.isEqual(shown.deadline)||live.state!==shown.state||
       live.seatingId!==shown.seatingId)throw Error(changed);
    const cancel=['scheduled','open','closed'].includes(live.state);
    const actor=user.uid,at=stamp();
    const seat=cancel&&live.seatingId?boardRef(db,'round-'+ref.id):null;
    const m=seat&&(await tx.get(seat)).data();
    if(m){
      await stageCancellation(db,tx,seat,m,{ref,data:live},actor,at,true);
    }else{
      const head=pointer(db);
      if(cancel&&(await tx.get(head)).data()?.sid===ref.id)tx.delete(head);
      tx.update(ref,{...deletion(actor,at),...(cancel?{state:'cancelled'}:{})});
    }
    tx.set(db.collection('clubMeetingJobs').doc('remove-'+ref.id),{kind:'remove',sid:ref.id,due:at,by:actor});
    return !!m;
  });
}
