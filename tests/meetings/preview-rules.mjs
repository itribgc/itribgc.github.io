// Apply only the seating changes to a verified private rules snapshot.
// The published marker is a wake-up hint, never the authority for a read.
export function previewRules(base){
 let s=base.replaceAll('\r\n','\n');
 const once=(from,to)=>{
   if(s.split(from).length!==2)throw Error('Unexpected seating rule: '+from);
   s=s.replace(from,()=>to);
 };
 once("    function currentSeat(m,id) {\n      return get(",
 `    function currentSeat(m,id) {
      return (!('previewAt' in m) || request.time>=timestamp.value(m.previewAt)) &&
        get(`);
 once("      function validClock(n){\n        return n.get('untilEnded',false)!=true || (",
 `      function previewPaired(n){
        let p=getAfter(/databases/$(database)/documents/clubMeetingState/seating).data;
        return p.sid==meetingId && p.at==request.time && p.get('previewAt',0)==n.get('previewAt',0);
      }
      function staffTiming(m,n){
        return (n.places==m.places || n.tables!=m.tables ||
            (m.status=='開放選位' && request.time>=timestamp.value(m.opens))) &&
          (n.status!='開放選位' || !n.pilotSeats || n.tables.size()==0 ||
           (n.get('previewAt',0)==m.get('previewAt',0) &&
             (!('previewAt' in n) || (m.status=='開放選位' && m.pilotSeats && m.tables.size()>0))) ||
           previewPaired(n));
      }
      function validClock(n){
        return (!('previewAt' in n) || (n.previewAt is int && n.previewAt>0 &&
          n.opens is int && n.previewAt<=n.opens)) && (n.get('untilEnded',false)!=true || (`);
 once("        );\n      }\n      function linkedClock(m,n){","        ));\n      }\n      function linkedClock(m,n){");
 once("      allow update: if seatStaff() && validReaders(request.resource.data) && validClock(request.resource.data) && (",
 `      allow update: if seatStaff() && validReaders(request.resource.data) && validClock(request.resource.data) &&
        staffTiming(resource.data,request.resource.data) && (`);
 once("      function publishing(d) {",
 `      function previewOnly(d,m,old) {
        return resource!=null && resource.data.sid==d.sid && old.status=='開放選位' &&
          old.pilotSeats==true && old.tables.size()>0 && old.opens==m.opens &&
          old.get('previewAt',0)!=m.get('previewAt',0);
      }
      function publishing(d) {`);
 once("        return d.keys().hasOnly(['sid','registrationId','by','at','rev']) && d.at==request.time && d.by==request.auth.uid",
 `        return d.keys().hasOnly(['sid','registrationId','by','at','rev','previewAt']) && d.at==request.time && d.by==request.auth.uid
          && d.get('previewAt',0)==m.get('previewAt',0)`);
 once("          && getAfter(job).data.due==request.time;",
      "          && (previewOnly(d,m,get(path).data) || getAfter(job).data.due==request.time);");
 return s;
}
