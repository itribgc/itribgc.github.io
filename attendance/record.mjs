export async function recordAttendance(db, sessionId, uid, actor, reason='') {
  const session=db.collection('attendanceSessions').doc(sessionId);
  const receipt=session.collection('checkins').doc(uid);
  const account=db.collection('pilotMemberPoints').doc(uid);
  const event=account.collection('transactions').doc();
  return db.runTransaction(async tx=>{
    if((await tx.get(receipt)).exists)return false;
    const previous=(await tx.get(account)).data() || {balance:0,attendanceCount:0,revision:0};
    const settings=(await tx.get(session)).data();
    const reward=previous.enabled===false?0:settings.reward;
    const at=firebase.firestore.FieldValue.serverTimestamp();
    const next={balance:previous.balance+reward,attendanceCount:previous.attendanceCount+1,revision:previous.revision+1,actor,at};
    tx.set(account,{...previous,...next,lastEvent:event.id});
    tx.set(event,{...next,uid,batchId:event.id,source:'checkin',reason:reason||'例會簽到',
      before:previous.balance,delta:reward,previousAttendance:previous.attendanceCount,sessionId});
    tx.set(receipt,{eventId:event.id,actor,at,reason:reason||'例會簽到'});
    return true;
  });
}
