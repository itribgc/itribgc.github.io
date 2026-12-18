// Apply only the guest changes to a verified private deployment snapshot.
export function guestRules(base){
  let s=base.replaceAll('\r\n','\n');
  const replace=(a,b)=>{
    if(s.split(a).length!==2)throw Error('Unexpected rules baseline: '+a.slice(0,45));
    s=s.replace(a,()=>b);
  };
  replace("d.keys().hasOnly(['choice','plans','guest','notes','at'])", "d.keys().hasOnly(['choice','plans','guest','guestName','guestDecision','notes','at'])");
  replace(`        allow create,update: if roundUser() && uid==request.auth.uid && writable() && validSurvey(request.resource.data);`,String.raw`        // Older clients send only guest. A review never changes the original registration time.
        function namedGuest(d){
          return d.guest && d.guestName is string && d.guestName.size()<=50 &&
            d.guestName.matches('[^\\r\\n]*[^\\s　\\r\\n][^\\r\\n]*');
        }
        function memberGuest(d,prev){
          let named='guestName' in d;
          let same=d.guest && prev.get('guest',false) && d.get('guestName','')==prev.get('guestName','');
          return (named ? namedGuest(d) : (!d.guest || !('guestName' in prev))) &&
            (same ? d.get('guestDecision',{})==prev.get('guestDecision',{}) &&
                      ('guestDecision' in d)==('guestDecision' in prev)
                  : !('guestDecision' in d));
        }
        function guestReview(d){
          let old=resource.data;
          let r=round();
          let v=d.guestDecision;
          return old.guest && r.state in ['open','closed'] && !('deletedAt' in r) &&
            d.diff(old).affectedKeys().hasOnly(['guestDecision','guestName']) &&
            v is map && v.keys().hasOnly(['status','by','at']) && v.by==request.auth.uid && v.at==request.time &&
            v.status in ['approved','rejected'] &&
            (!('guestName' in old) || old.guestName==d.guestName) &&
            (v.status=='approved' ? (namedGuest(d) && activeRoundMember(uid))
              : d.get('guestName','')==old.get('guestName','')) &&
            (!('seatingId' in r) || guestBoard(r.seatingId,v.status));
        }
        function guestBoard(board,status){
          let m=getAfter(/databases/$(database)/documents/meetingAdminPilot/$(board)).data;
          return m.registrationId==sid && m.status!='已結束' &&
            (status=='approved' ? uid in m.roster : !(('~guest~'+uid) in m.places));
        }
        allow create: if roundUser() && uid==request.auth.uid && writable() &&
          validSurvey(request.resource.data) && memberGuest(request.resource.data,{});
        allow update: if (roundUser() && uid==request.auth.uid && writable() &&
          validSurvey(request.resource.data) && memberGuest(request.resource.data,resource.data)) ||
          (staffRound() && guestReview(request.resource.data));`);
  // Admin edits can retain or release an existing guest place. New places and moves
  // still go through the same one-person, one-chair rules as either of the two riders.
  replace('n.places.keys().hasOnly(m.roster.keys())','n.places.keys().hasOnly(m.roster.keys().concat(m.places.keys()))');
  replace('function ownMove() { let m=resource.data; let n=request.resource.data; let u=request.auth.uid; return u in m.roster &&',
     'function ownMove(u) { let m=resource.data; let n=request.resource.data; return');
  // Choose the rider once. Running the full seat validator twice can hit the
  // Firestore expression limit on a swap, particularly for an officer.
  replace('      allow update: if canSeat() && ownMove();','');
  replace("n.diff(m).affectedKeys().hasOnly(['places','rev','sourceIndex','targetIndex']) && n.rev == m.rev+1", "n.rev == m.rev+1");
  replace("n.places.diff(m.places).affectedKeys().hasOnly([u]) && movable(m,n,u)", "movable(m,n,u)");
  replace('      allow update: if seatStaff() && validReaders(request.resource.data) && validClock(request.resource.data) && (',`      function approvedGuest(uid){
        let sid=resource.data.registrationId;
        let p=get(/databases/$(database)/documents/clubMeetingRounds/$(sid)/participants/$(uid)).data;
        return p.guest && p.guestName.size()>0 && p.guestDecision.status=='approved' &&
          !(('~guest~'+uid) in resource.data.roster);
      }
      function moveRider(uid){
        let friend='~guest~'+uid;
        let changed=request.resource.data.places.diff(resource.data.places).affectedKeys();
        let proxy=changed.hasAny([friend]);
        let rider=proxy ? friend : uid;
        return changed.hasOnly([rider]) &&
          request.resource.data.diff(resource.data).affectedKeys().hasOnly(['places','rev','sourceIndex','targetIndex']) &&
          canSeat() && (!proxy || ('registrationId' in resource.data && approvedGuest(uid))) && ownMove(rider);
      }
      allow update: if request.auth!=null && moveRider(request.auth.uid);
      allow update: if seatStaff() && validReaders(request.resource.data) && validClock(request.resource.data) && (`);
  return s;
}
