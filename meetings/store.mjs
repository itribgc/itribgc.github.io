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
    read.onsuccess=()=>{try{store.put(change(read.result));}catch(e){error=e;tx.abort();}};
    tx.oncomplete=()=>{channel.postMessage(id);ok();};tx.onabort=()=>no(error||tx.error);
   });
  },
  listen(fn){channel.onmessage=fn;},close(){channel.close();ready.then(db=>db.close());}
 };
}
// For admin-only emulator integration. Production is not configured by the pilot.
export function firestoreStore(db){
 const collection=db.collection('meetingAdminPilot');
 return {
  async all(){return (await collection.get()).docs.map(d=>d.data());},
  update(id,change){const ref=collection.doc(id);return db.runTransaction(async tx=>{const snap=await tx.get(ref);tx.set(ref,change(snap.data()));});},
  listen(fn){this.stop=collection.onSnapshot(fn);},close(){this.stop?.();}
 };
}
