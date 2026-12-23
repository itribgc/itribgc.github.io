export function integer(value,label){
  if(!/^-?\d+$/.test(String(value).trim()) || !Number.isSafeInteger(Number(value)))throw Error(label+'請填安全範圍內的整數。');
  return Number(value);
}

export function project(before,delta,attendance){
  const balance=integer(before.balance+delta,'調整後點數');
  if(!Number.isSafeInteger(attendance)||attendance<0)throw Error('出席次數須為非負整數。');
  return {balance,attendanceCount:attendance};
}

export async function adjust(db,actor,batch,item){
  if(!batch.reason?.trim()||batch.reason.length>200)throw Error('請填寫 1～200 字的調整事由。');
  const account=db.collection('pilotMemberPoints').doc(item.uid);
  const event=account.collection('transactions').doc(batch.id);
  return db.runTransaction(async tx=>{
    const history=await tx.get(event);
    if(history.exists){
      const old=history.data();
      if(old.actor!==actor||old.reason!==batch.reason||old.source!==batch.source||
        old.delta!==item.delta||old.before!==item.before||old.attendanceCount!==item.attendance||
        old.revision!==item.version+1)throw Error('同一操作編號的內容不同，請重新預覽。');
      return;
    }
    const snap=await tx.get(account);
    if(snap.exists && batch.source==='import')throw Error('此社員已有帳本，無法再次匯入。');
    const prev=snap.data()||{revision:0,balance:0,attendanceCount:0};
    if(prev.revision!==item.version||prev.balance!==item.before)throw Error('點數在預覽後已變動，請重新預覽。');
    if(prev.enabled===false && !['enable','attendance','name'].includes(batch.source))throw Error('此社員點數已停用。');
    const next=project(prev,item.delta,['import','attendance'].includes(batch.source)?item.attendance:prev.attendanceCount);
    const at=firebase.firestore.FieldValue.serverTimestamp();
    const common={...next,revision:prev.revision+1,actor,at};
    const realName=['import','name'].includes(batch.source)?item.realName:prev.realName;
    const enabled=['attendance','name'].includes(batch.source)?prev.enabled!==false:batch.source!=='disable';
    tx.set(account,{...common,...(realName?{realName}:{}),enabled,lastEvent:batch.id});
    const record={...common,uid:item.uid,batchId:batch.id,source:batch.source,reason:batch.reason,
      before:prev.balance,delta:item.delta,previousAttendance:prev.attendanceCount};
    tx.set(event,record);
    if(batch.source!=='attendance'&&batch.source!=='name'){
      tx.set(db.collection('clubPointFeed').doc(item.uid+'_'+batch.id),record);
    }
  });
}
