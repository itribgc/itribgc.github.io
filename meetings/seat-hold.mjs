// Never release a different chair if this account moved on another device.
export function assertSameSeat(meeting,uid,expected){
 const current=meeting?.places[uid];
 if(!expected||current?.seat!==expected.seat||current.table!==expected.table)
  throw Error('你的座位已變更，已保留新座位，請重新確認。');
}

export function holdToRelease(root,release){
 let hold,block;
 function stop(){
  if(hold){clearTimeout(hold.timer);hold.button.classList.remove('holding');hold=null;}
 }
 root.addEventListener('pointerdown',e=>{
  stop();block=null;
  const button=e.target.closest?.('button[data-release]');
  if(!button||button.disabled||e.button!==0||!e.isPrimary)return;
  const {table,seat}=button.dataset;
  const {pointerId:id,clientX:x,clientY:y}=e;
  button.setPointerCapture?.(id);
  button.classList.add('holding');
  hold={button,id,x,y,timer:setTimeout(()=>{
   stop();
   if(!button.isConnected||document.hidden)return;
   // A fast server update may replace the chair before the finger is lifted.
   // Suppress only this gesture's click, not a subsequent deliberate tap.
   block={x,y};
   release({table,seat});
  },750)};
 });
 root.addEventListener('click',e=>{
  if(block&&e.detail&&Math.hypot(block.x-e.clientX,block.y-e.clientY)<28){
   e.preventDefault();e.stopImmediatePropagation();block=null;
  }
 },true);
 root.addEventListener('contextmenu',e=>{
  if(e.target.closest?.('[data-release]')||block)e.preventDefault();
 });
 root.addEventListener('pointermove',e=>{
  if(hold?.id===e.pointerId&&Math.hypot(hold.x-e.clientX,hold.y-e.clientY)>10)stop();
 });
 for(const name of ['pointerup','pointercancel','lostpointercapture'])root.addEventListener(name,stop);
 document.addEventListener('pointerdown',stop,true);
 document.addEventListener('visibilitychange',stop);
 window.addEventListener('scroll',stop,true);
 window.addEventListener('blur',stop);
}
