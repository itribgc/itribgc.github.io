import {advance,apply,startRound} from './state.mjs?v=1';

// No real collections, scheduler, Auth accounts or push/mail jobs. A single key
// per administrator also serializes competing seat selections across local tabs.
const STORE='rehearsals';
export function openWorkspace(owner,signal,authorized){
 return new Promise((resolve,reject)=>{
  const open=indexedDB.open('watchkeepers-meeting-lab-v1',1);
  open.onupgradeneeded=()=>open.result.createObjectStore(STORE);
  open.onerror=()=>reject(open.error);
  open.onsuccess=()=>{
   const db=open.result;
   if(signal.aborted||!authorized()){db.close();reject(Error('請重新確認管理員身分。'));return;}
   const channel=typeof BroadcastChannel==='function'?new BroadcastChannel('watchkeepers-lab-changed'):null;
   const transactions=new Set();
   let notify=()=>{};
   if(channel)channel.onmessage=()=>notify();
   else window.addEventListener('storage',e=>{if(e.key==='watchkeepers-lab-clock')notify();},{signal});
   signal.addEventListener('abort',()=>{
    for(const tx of transactions){try{tx.abort();}catch{}}
    channel?.close();db.close();
   },{once:true});
   function transact(command,seen){
    return new Promise((ok,no)=>{
     const allowed=()=>!signal.aborted&&authorized();
     if(!allowed())throw Error('請重新確認管理員身分。');
     const tx=db.transaction(STORE,'readwrite');
     transactions.add(tx);
     const store=tx.objectStore(STORE),req=store.get(owner);
     let value,problem,changed=false;
     req.onsuccess=()=>{
      try{
       if(!allowed())throw Error('本次登入已失效。');
       const now=Date.now();
       value=req.result??null;
       changed=advance(value,now);
       if(command){
        const same=seen?.id===value?.id;
        const latest=seen?.rev===value?.rev;
        // Distinct people may choose seats concurrently. A changed table layout
        // or revoked approval must be checked again before selecting a seat.
        const concurrent=command.type==='seat'&&value?.meeting&&seen?.meeting&&
          seen.meeting.rev===value.meeting.rev&&seen.state===value.state;
        if(!same||(!latest&&!concurrent))throw Object.assign(Error('場次已更新，請重新整理測試資料後再操作。'),{stale:true});
        if(command.type==='new'){
         if(value)throw Error('請先清除本次測試。');
         value=startRound(command,now);
        }else if(command.type==='clear')value=null;
        else apply(value,command,now);
        changed=true;
       }
       if(changed){if(value)store.put(value,owner);else store.delete(owner);}
      }catch(e){problem=e;tx.abort();}
     };
     tx.onabort=()=>{transactions.delete(tx);no(problem||tx.error||Error('此次測試變更未儲存。'));};
     tx.oncomplete=()=>{
      transactions.delete(tx);
      if(changed&&!signal.aborted){
       if(channel)channel.postMessage('refresh');
       else try{localStorage.setItem('watchkeepers-lab-clock',String(Date.now()));}catch{}
      }
      ok(value);
     };
    });
   }
   resolve({read:()=>transact(null),update:transact,subscribe(fn){notify=fn;}});
  };
 });
}
