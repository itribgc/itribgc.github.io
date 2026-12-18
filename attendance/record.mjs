// Both the incoming receipt and (only for archived rounds) the settlement job
// are validated together by Firestore. Amounts and ledger entries stay on the server.
export async function recordAttendance(db, sid, uid, actor, reason='本人簽到'){
  const round=db.collection('clubMeetingRounds').doc(sid);
  const receipt=round.collection('arrivals').doc(uid);
  const self=reason==='本人簽到';
  const pointer=db.collection('clubMeetingState').doc('current');
  return db.runTransaction(async tx=>{
    const [entry,meeting]=await Promise.all([tx.get(receipt),tx.get(round)]);
    if(entry.exists)return 'duplicate';
    if(!meeting.exists)throw Error('找不到例會，請更新畫面。');
    const r=meeting.data();
    if(self&&(await tx.get(pointer)).data()?.sid!==sid)throw Error('已發布新的例會，本場請洽幹部補簽。');
    if(!r.starts||Date.now()<r.starts.toMillis())throw Error('例會開始後才能簽到。');
    const late=!self&&r.state==='archived';
    if(!late&&!['open','closed'].includes(r.state))throw Error('本場尚未開放或已停止本人簽到。');
    const at=firebase.firestore.FieldValue.serverTimestamp();
    tx.set(receipt,{at,actor,reason});
    if(late){
      tx.set(db.collection('clubMeetingJobs').doc('makeup-'+sid+'-'+uid),{
        kind:'makeup',sid,uid,by:actor,due:at
      });
    }
    return late?'queued':'recorded';
  });
}
