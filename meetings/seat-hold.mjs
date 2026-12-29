// Never release a different chair if this account moved on another device.
export function assertSameSeat(meeting,uid,expected){
 const current=meeting?.places[uid];
 if(!expected||current?.seat!==expected.seat||current.table!==expected.table)
  throw Error('你的座位已變更，已保留新座位，請重新確認。');
}

// Let the native button generate exactly one click for touch, mouse or keyboard.
// A drag, interrupted touch or changed chair is never a request to cancel.
export function tapToRelease(root,release,signal){
 let gesture;
 const cancel=()=>{if(gesture)gesture.cancelled=true;};
 root.addEventListener('pointerdown',e=>{
  if(!e.isPrimary||e.button!==0){cancel();return;}
  const button=e.target.closest?.('button[data-release]');
  gesture=button?{button,id:e.pointerId,x:e.clientX,y:e.clientY}:null;
 },{signal});
 root.addEventListener('pointermove',e=>{
  if(gesture?.id===e.pointerId&&Math.hypot(gesture.x-e.clientX,gesture.y-e.clientY)>10)cancel();
 },{signal});
 root.addEventListener('pointercancel',cancel,{signal});
 window.addEventListener('scroll',cancel,{capture:true,signal});
 window.addEventListener('blur',cancel,{signal});
 document.addEventListener('visibilitychange',cancel,{signal});
 root.addEventListener('click',e=>{
  const button=e.target.closest?.('button[data-release]');
  const previous=gesture;
  gesture=null;
  if(!button||button.disabled||!button.isConnected||document.hidden)return;
  if(e.detail&&previous&&(previous.cancelled||button!==previous.button))return;
  const {table,seat}=button.dataset;
  release({table,seat},button.hasAttribute?.('data-friend')===true);
 },{signal});
}

// A cached meeting app may still import the old name during a PWA update.
export {tapToRelease as holdToRelease};
