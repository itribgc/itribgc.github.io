import {prepareClosing,prepareHosts,rememberHosts} from './rewards.mjs?v=hosts3';
import {guestKey,guestApproved} from '../registrations/guest.mjs?v=g1';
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
// Staff use the same single public entry as the players. Only the separate
// admin and archive views load a collection of meetings.
export function previewReady(m,now=Date.now()){
 return m?.previewAt===undefined||(Number.isSafeInteger(m.previewAt)&&m.previewAt>0&&m.previewAt<=now);
}
export function currentBoard(m,published,now=Date.now()){
 return m?.status==='開放選位'&&m.pilotSeats&&m.tables?.length&&previewReady(m,now)&&(m.untilEnded||m.closes>now)&&
    (!m.registrationId||m.registrationId===published);
}
export function firestoreStore(db,seatOnly=false,uid,single=seatOnly){
 const collection=db.collection('meetingAdminPilot');
 const state=db.collection('clubMeetingState'),seat=state.doc('seating'),head=state.doc('current');
 const server={source:'server'};
 async function latest(){
   const marker=(await seat.get(server)).data();
   if(!marker?.sid||!previewReady(marker))return [];
   const published=marker.registrationId?(await head.get(server)).data()?.sid:null;
   if(marker.registrationId&&marker.registrationId!==published)return [];
   try{
     const m=(await collection.doc(marker.sid).get(server)).data();
     return currentBoard(m,published)?[m]:[];
   }catch(e){if(e.code==='permission-denied')return [];throw e;}
 }
 function watchLatest(fn,onError){
   const options={includeMetadataChanges:true};
   let cancel=()=>{},stopBoard=()=>{},key=0,live=true,reconnectedAt=0;
   const connectedAt=Date.now();
   const fresh=s=>!s.metadata.fromCache&&!s.metadata.hasPendingWrites;
   const off=seat.onSnapshot(options,s=>{
     if(!live||!fresh(s))return;
     cancel();stopBoard();const token=++key;
     const marker=s.data();
     if(!marker?.sid){fn([]);return;}
     const listen=published=>{
       if(!live||key!==token)return;
       stopBoard();
       if(marker.registrationId&&marker.registrationId!==published){fn([]);return;}
       // The small publication marker carries the time, never the games or roster.
       // Don't fetch the protected board until it is due. Replacing the marker
       // or closing this page cancels both the timer and the previous listener.
       const ref=collection.doc(marker.sid);
       let timer,unsubscribe,stopped=false,retried=false,received=false;
       const active=()=>live&&!stopped&&key===token;
       const start=()=>{
         if(!active()||unsubscribe)return;
         clearTimeout(timer);
         const now=Date.now();
         if(!previewReady(marker,now)){
           if(Number.isSafeInteger(marker.previewAt)&&marker.previewAt>now)
             timer=setTimeout(start,Math.min(2147000000,marker.previewAt-now+50));
           return;
         }
         unsubscribe=ref.onSnapshot(options,row=>{
           if(!active()||!fresh(row))return;
           received=true;
           const m=row.data();
           fn(currentBoard(m,published)?[m]:[]);
         },async error=>{
           if(!active())return;
           if(error.code!=='permission-denied'){onError(error);return;}
           fn([]);
           // A listen stream started before the boundary can still be denied.
           // Reconnect once only if a new read-only transaction confirms access.
           if(!received&&marker.previewAt>=connectedAt&&marker.previewAt!==reconnectedAt){
             const check=await db.runTransaction(tx=>tx.get(ref)).catch(()=>null);
             if(!active())return;
             if(currentBoard(check?.data(),published)){
               reconnectedAt=marker.previewAt;
               try{
                 try{await db.disableNetwork();}
                 finally{await db.enableNetwork();}
               }catch(failure){if(active())onError(failure);return;}
               if(active()){unsubscribe=null;start();}
               return;
             }
           }
           // Firestore uses server time. Allow one retry for small clock skew.
           if(!retried&&Math.abs(marker.previewAt-Date.now())<3000){
             retried=true;unsubscribe=null;timer=setTimeout(start,3000);
           }
         });
       };
       const resume=()=>{if(!document.hidden)start();};
       stopBoard=()=>{
         stopped=true;clearTimeout(timer);unsubscribe?.();
         globalThis.document?.removeEventListener('visibilitychange',resume);
       };
       if(!previewReady(marker)){
         fn([]);
         globalThis.document?.addEventListener('visibilitychange',resume);
       }
       start();
     };
     if(marker.registrationId)cancel=head.onSnapshot(options,h=>{if(fresh(h))listen(h.data()?.sid);},onError);
     else listen(null);
   },onError);
   return ()=>{live=false;off();cancel();stopBoard();};
 }
 return {
  async all(){return single?latest():(await collection.get(server)).docs.map(d=>d.data());},
  async material(id,key){
   const snap=await collection.doc(id).collection('guides').doc(key).get({source:'server'});
   return snap.data();
  },
  update(id,change,player,cards,stageResources,saveSettings=false){
   const ref=collection.doc(id);
   return db.runTransaction(async tx=>{
    const snap=await tx.get(ref),m=snap.data();
    if(single&&player){
      const pointer=await tx.get(seat);
      if(pointer.data()?.sid!==id||!currentBoard(m,m?.registrationId))throw Error('選位場次已更新，請重新整理。');
    }
    if(m?.registrationId && player){
     const round=db.collection('clubMeetingRounds').doc(m.registrationId);
     const owner=uid||player;
     const [link,entry]=await Promise.all([tx.get(round),tx.get(round.collection('participants').doc(owner))]);
     if(!entry.exists || !Object.hasOwn(m.roster,owner))throw Error('請先完成本場例會報名。');
     if(player!==owner&&(player!==guestKey(owner)||!guestApproved(entry.data())||Object.hasOwn(m.roster,player)))
       throw Error('朋友的選位資格已變更，請重新整理。');
     if(single&&(await tx.get(head)).data()?.sid!==m.registrationId)throw Error('本場例會已結束。');
     if(link.data()?.state!=='closed'||link.data()?.seatingId!==id||!m.pilotSeats)throw Error('本場尚未開放選位或已結束。');
    }
    const openTime=x=>x?.status==='開放選位'&&x.pilotSeats&&x.tables?.length?x.opens:null;
    // Capture the old opening time before change mutates the meeting.
    const previous=openTime(m),was=m?.status,wasWhen=m?.when,wasPreview=m?.previewAt;
    if(!player&&m&&!m.hostMail&&!saveSettings)await rememberHosts(m);
    const next=change(m);
    const publish=!player&&m&&uid&&openTime(next)!=null;
    const openingChanged=publish&&previous!==openTime(next);
    const previewChanged=publish&&wasPreview!==next.previewAt;
    if(previewChanged&&!openingChanged&&(await tx.get(seat)).data()?.sid!==id)
      throw Error('選位場次已更新，請先確認目前發布的場次。');
    const close=!player&&was&&was!=='已結束'&&next?.status==='已結束'
      ?await prepareClosing(tx,db,id,uid):null;
    const queueHosts=saveSettings&&!player&&next&&!close?await prepareHosts(db,next,uid,tx):null;
    // Keep the start time on the linked registration and its meeting in sync.
    if(!player&&m&&next?.registrationId){
      const sid=next.registrationId,round=db.collection('clubMeetingRounds').doc(sid);
      const ending=was!=='已結束'&&next.status==='已結束';
      if(ending||wasWhen!==next.when){
        const r=(await tx.get(round)).data();
        if(r?.state!=='closed'||r.seatingId!==id)throw Error('報名狀態已變更，請重新整理本場例會。');
        if(ending){
          if(next.when!==wasWhen)throw Error('結束例會時無法一併修改時間。');
          tx.update(round,{state:'settling',closedBy:uid,closedAt:firebase.firestore.FieldValue.serverTimestamp()});
        }else{
          if(!Number.isSafeInteger(next.when)||next.when<=next.opens)throw Error('例會開始時間必須晚於開放選位。');
          const starts=firebase.firestore.Timestamp.fromMillis(next.when);
          tx.update(round,{starts});
        }
      }
    }
    // Optional manual game records and covers belong to the transaction for
    // this table. Compare their revisions before writing anything.
    if(stageResources){
      if(single||player||!next?.registrationId)throw Error('本場無法新增桌遊。');
      await stageResources(tx);
    }
    if(openingChanged||previewChanged){
      tx.set(seat,{sid:id,by:uid,rev:next.rev,registrationId:next.registrationId||'',
        ...(next.previewAt!==undefined?{previewAt:next.previewAt}:{}),at:firebase.firestore.FieldValue.serverTimestamp()});
    }
    // Only the actual opening generates a push, never a preview reschedule.
    if(openingChanged){
      tx.set(db.collection('clubMeetingJobs').doc('seat-'+id+'-'+next.rev),{
        kind:'seat',sid:id,by:uid,rev:next.rev,due:firebase.firestore.FieldValue.serverTimestamp()
      });
    }
    if(cards){
     if(!next?.registrationId||player)throw Error('本場無法調整桌遊圖文。');
     next.guideRev=next.rev;
     tx.set(ref.collection('guides').doc('weekly'),{cards,rev:next.rev});
    }
    if(close)close();
    if(queueHosts)queueHosts(tx);
    if(next===null)tx.delete(ref);else tx.set(ref,next);
    // Return the committed revision, including the guide pointer. The live
    // listener supplies changes from other devices without an extra list read.
    return next;
   });
  },
  listen(fn,onError){this.stop=single?watchLatest(fn,onError):collection.onSnapshot(snap=>fn(snap.docs.map(d=>d.data())),onError);},close(){this.stop?.();}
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
