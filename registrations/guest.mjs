// The friend's name and review never leave this private registration.
// Only the deterministic seat key is shared on the board, never a second member.
export const guestKey=uid=>'~guest~'+uid;
export const guestOwner=key=>typeof key==='string'&&key.startsWith('~guest~')?key.slice(7):'';
export function guestApproved(entry){
  return entry?.guest===true && !!entry.guestName?.trim() && entry.guestDecision?.status==='approved';
}
export function guestStatus(entry){
  if(!entry?.guest)return '';
  if(guestApproved(entry))return '已同意';
  if(entry.guestDecision?.status==='rejected')return '已拒絕';
  return entry.guestName?'待審核':'姓名待補';
}
export function guestName(value){
  const name=String(value||'').trim();
  if(!name||name.length>50||/[\r\n]/.test(name))
    throw Object.assign(Error('請填寫一位朋友的姓名，最多 50 字。'),{field:'guestName'});
  return name;
}

export function registrationWrite(data,previous,at){
  const next={...data,at};
  if(data.guest && previous?.guest && data.guestName===previous.guestName && previous.guestDecision)
    next.guestDecision=previous.guestDecision;
  return next;
}

const outdated=()=>Error('報名或攜伴資料已更新，請重新載入後再確認。');
export function sameEntry(row,previous){
  if(!row||!previous)return !row&&!previous;
  return !!row.guest===!!previous.guest && (row.guestName||'')===(previous.guestName||'') &&
    (!row.at || !previous.modified || Math.floor(row.at.toMillis())===Date.parse(previous.modified));
}

export async function reviewGuest(ctx,person,approve,value){
  const {db,user,ref,active}=ctx;
  const entry=ref.collection('participants').doc(person.uid);
  const assertActive=()=>{
    if(!active()||firebase.auth().currentUser?.uid!==user.uid)throw Error('場次或帳號已變更。');
  };
  const name=approve?guestName(person.guestName||value):person.guestName;
  await db.runTransaction(async tx=>{
    assertActive();
    const [round,registration]=await Promise.all([tx.get(ref),tx.get(entry)]);
    const r=round.data(),p=registration.data();
    if(!r||r.deletedAt||!['open','closed'].includes(r.state))throw Error('本場已結束，無法調整攜伴。');
    if(!p?.guest||!sameEntry(p,person)||p.guestDecision?.status!==person.guestDecision?.status||
        Math.floor(p.guestDecision?.at?.toMillis()??0)!==(person.guestDecision?.at?Date.parse(person.guestDecision.at):0))throw outdated();
    if(r.seatingId){
      const board=db.collection('meetingAdminPilot').doc(r.seatingId);
      const m=(await tx.get(board)).data();
      if(!m||m.status==='已結束'||m.registrationId!==ref.id)throw Error('請確認例會狀態。');
      if(approve&&!Object.hasOwn(m.roster,person.uid))throw Error('這位社員不在本場開桌名單內。');
      const key=guestKey(person.uid);
      if(!approve&&m.places[key]){
        const places={...m.places};
        delete places[key];
        tx.update(board,{places,rev:m.rev+1});
      }
    }
    assertActive();
    tx.update(entry,{...(!p.guestName&&approve?{guestName:name}:{}),
      guestDecision:{status:approve?'approved':'rejected',by:user.uid,at:firebase.firestore.FieldValue.serverTimestamp()}});
  });
}
