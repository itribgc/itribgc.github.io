// One read/write transaction for each action, including competing browser tabs.
export function localStore(uid){
 const open=indexedDB.open('bgc-meeting-pilot-'+uid,1);
 open.onupgradeneeded=()=>open.result.createObjectStore('meetings',{keyPath:'id'});
 const ready=new Promise((ok,no)=>{open.onsuccess=()=>ok(open.result);open.onerror=()=>no(open.error);});
 const channel=new BroadcastChannel('bgc-meeting-'+uid);
 return {
  async all(){const db=await ready;return new Promise((ok,no)=>{const r=db.transaction('meetings').objectStore('meetings').getAll();r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error);});},
  async update(id,change){
   const db=await ready;
   return new Promise((ok,no)=>{
    const tx=db.transaction('meetings','readwrite'),store=tx.objectStore('meetings'),read=store.get(id);
    let error;
    read.onsuccess=()=>{try{
     const next=change(read.result);
     if(next===null)store.delete(id);else store.put(next);
    }catch(e){error=e;tx.abort();}};
    tx.oncomplete=()=>{channel.postMessage(id);ok();};tx.onabort=()=>no(error||tx.error);
   });
  },
  listen(fn){channel.onmessage=fn;},close(){channel.close();ready.then(db=>db.close());}
 };
}
// Keep a single live subscription. The transaction reads the server version on every retry.
export function firestoreStore(db,seatOnly=false,uid){
 const collection=db.collection('meetingAdminPilot');
 const visible=seatOnly?collection.where('seatReaders','array-contains',uid):collection;
 return {
  async all(){return (await visible.get({source:'server'})).docs.map(d=>d.data());},
  async material(id,key){
   const snap=await collection.doc(id).collection('guides').doc(key).get({source:'server'});
   return snap.data();
  },
  update(id,change,player,cards){
   const ref=collection.doc(id);
   return db.runTransaction(async tx=>{
    const snap=await tx.get(ref),m=snap.data();
    if(m?.registrationId && player){
     const round=db.collection('clubMeetingRounds').doc(m.registrationId);
     const [link,entry]=await Promise.all([tx.get(round),tx.get(round.collection('participants').doc(player))]);
     if(!entry.exists || !Object.hasOwn(m.roster,player))throw Error('請先完成本場例會報名。');
     if(link.data()?.state!=='closed'||link.data()?.seatingId!==id||!m.pilotSeats)throw Error('本場尚未開放選位或已結束。');
    }
    const next=change(m);
    if(cards){
     if(!next?.registrationId||player)throw Error('本場無法調整桌遊圖文。');
     next.guideRev=next.rev;
     tx.set(ref.collection('guides').doc('weekly'),{cards,rev:next.rev});
    }
    if(next===null)tx.delete(ref);else tx.set(ref,next);
    // Return the committed revision, including the guide pointer. The live
    // listener supplies changes from other devices without an extra list read.
    return next;
   });
  },
  listen(fn,onError){this.stop=visible.onSnapshot(snap=>fn(snap.docs.map(d=>d.data())),onError);},close(){this.stop?.();}
 };
}
// A null result removes the selected document in the same transaction as the checks.
export function deleteArchivedMeeting(store,meeting){
 return store.update(meeting.id,old=>{
  if(!old)throw Error('這場例會已被刪除。');
  if(old.status!=='已結束'||old.rev!==meeting.rev)throw Error('例會狀態或內容已變更，請重新確認後再刪除。');
  return null;
 });
}
