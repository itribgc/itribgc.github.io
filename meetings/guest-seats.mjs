import {guestKey,guestOwner,guestApproved,guestStatus} from '../registrations/guest.mjs?v=g1';
import {esc} from './game-view.mjs?v=d1';

// One listener per displayed meeting. A player reads just their own private registration.
// Names stay out of the board payload, seat-reader list and the list of potential hosts.
export function guestList(initial){
  let key='',stop=()=>{},byKey=initial?.names??new Map(),info=initial?.note||'',ready=!!initial;
  function clear(){
    key='';stop();stop=()=>{};byKey.clear();ready=false;info='';
  }
  function watch(db,page,m,uid,onChange){
    const sid=m?.registrationId;
    const single=page==='seat';
    if(!sid||!db||(single&&!Object.hasOwn(m.roster,uid))){clear();return;}
    const tag=sid+'/'+uid+'/'+page;
    if(key===tag)return;
    clear();key=tag;
    const records=db.collection('clubMeetingRounds').doc(sid).collection('participants');
    const query=single?records.doc(uid):records.where('guestDecision.status','==','approved');
    stop=query.onSnapshot({includeMetadataChanges:true},snap=>{
      if(key!==tag||snap.metadata.fromCache||snap.metadata.hasPendingWrites)return;
      const next=new Map();
      const own=single?snap.data():null;
      for(const doc of single?[snap]:snap.docs){
        const v=doc.data();
        if(guestApproved(v)&&Object.hasOwn(m.roster,doc.id)&&!Object.hasOwn(m.roster,guestKey(doc.id)))
          next.set(guestKey(doc.id),v.guestName);
      }
      info=own?.guest&&!guestApproved(own)?'攜伴申請'+guestStatus(own)+'，目前僅能選擇本人的座位。':'';
      const approvedNow=single&&!byKey.has(guestKey(uid))&&next.has(guestKey(uid));
      byKey=next;ready=true;onChange(approvedNow);
    },()=>{
      if(key!==tag)return;
      byKey.clear();ready=false;
      info='無法確認攜伴資料，請重新載入頁面。';onChange();
    });
  }
  function label(m,id){
    if(!id)return '';
    if(Object.hasOwn(m.roster,id))return m.roster[id];
    const owner=guestOwner(id);
    if(!owner)return '';
    const who=m.roster[owner]||'社員';
    return (byKey.get(id)||'朋友')+'（'+who+' 攜伴）';
  }
  function publicLabel(m,id,uid){
    if(!id)return '';
    if(Object.hasOwn(m.roster,id))return m.roster[id];
    if(id===guestKey(uid))return byKey.get(id)||'我的朋友';
    return guestOwner(id)?'同行朋友':'';
  }
  function switcher(m,uid,actor){
    const k=guestKey(uid);
    if(!byKey.has(k))return info?'<p class="seat-help" role="status">'+esc(info)+'</p>':'';
    const option=(id,who,name)=>{
      const p=m.places[id],t=m.tables.find(v=>v.id===p?.table);
      return '<button type="button" data-rider="'+(id===uid?'self':'guest')+'" aria-pressed="'+(id===actor)+'"><strong>'+
        esc(who)+' · '+esc(name)+'</strong><span>'+(t?esc(t.name)+' · 第 '+esc(p.seat)+' 席':'尚未選位')+'</span></button>';
    };
    return '<div class="guest-switch" role="group" aria-label="選擇要替誰選位">'+option(uid,'本人',m.roster[uid])+
      option(k,'朋友',byKey.get(k))+'</div><p class="seat-help">本人入座後，若朋友還沒有座位，會自動切換至朋友。也可點上方切換，點藍色座位只會取消該席。</p>';
  }
  return {watch,clear,label,publicLabel,switcher,has:uid=>byKey.has(guestKey(uid)),
    count:()=>ready?byKey.size:null,all:()=>Array.from(byKey.keys()),warning:()=>info};
}
