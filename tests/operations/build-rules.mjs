// Apply only to the release this migration was tested against. Never commit
// production rules or identifiers. Both input and output belong outside the site.
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
const [input,output]=process.argv.slice(2);
assert(input&&output&&resolve(input)!==resolve(output));
const original=readFileSync(input,'utf8').replaceAll('\r','');
assert.equal(createHash('sha256').update(original.trim()).digest('hex'),'2bc65f97daa52af935ac75ca81ba270598159425c60f29121bf3cf511b9b0d52','Baseline changed. Review remote rules before applying.');
const lines=['',...original.split('\n')];
function replace(n,from,to){assert(lines[n].includes(from),'unexpected rule at '+n);lines[n]=lines[n].replace(from,to);}
function after(n,add){lines[n]+='\n'+add;}
replace(270,'getAfter(', '(getAfter(');
replace(270,'.data.deletedAt==request.time;',`.data.get('deletedAt',null)==request.time ||
         cancellationStamp(getAfter(/databases/$(database)/documents/clubMeetingRounds/$(resource.data.sid)).data));`);
// Route by operation before invoking the more expensive role predicates.
replace(294,'if staffRound()', 'if request.resource.data.state==resource.data.state && staffRound()');
replace(305,"staffRound() && 'deletedAt' in request.resource.data","'deletedAt' in request.resource.data && staffRound()");
replace(316,'staffRound() && request.resource.data.starts!=resource.data.starts','request.resource.data.starts!=resource.data.starts && staffRound()');
after(293,`      allow update: if request.resource.data.state=='cancelled' && opsStaff() &&
        cancelRegistration(sid,resource.data,request.resource.data);`);
replace(303,"['settling','archived']","['settling','archived','cancelled']");
after(317,'');
after(320,`        (!('seatingId' in resource.data) || opsLinked('close-'+resource.data.seatingId,'closePoints',resource.data.seatingId)) &&`);
after(403,`      allow create: if request.resource.data.kind=='cancelMeeting' && cancellationJob(jid,request.resource.data);
      allow create: if request.resource.data.kind in ['hosts','closePoints','yearReset','activity','forum'] &&
        validOpsJob(jid,request.resource.data);`);
replace(412,'attUser()','opsUser()');
replace(413,'attUser()','opsUser()');
after(482,`      (request.resource.data.source!='manual' || (
        request.resource.data.reason.matches('(?s).*[^[:space:]　].*') &&
        getAfter(/databases/$(database)/documents/clubPointFeed/$(uid+'_'+id)).data==request.resource.data)) &&`);
replace(564,'pilotRecipient(uid)',"(pilotRecipient(uid) || m.get('system','')=='host')");
replace(594,'request.auth.uid;',"request.auth.uid || (d.get('system','')=='host' && tableNotice(uid,mid,d));");
after(600,`    function hostOwner(){return request.auth.uid==uid && attUser() && resource.data.system=='host';}`);
replace(601,'owner() || staff()','owner() || staff() || hostOwner()');
replace(602,'owner() || staff()','owner() || staff() || hostOwner()');
replace(609,'|| staffRead()','|| staffRead() || hostOwner()');
replace(613,"['senderUid','sentAt']","['senderUid','sentAt','scheduled']");
after(614,`      request.resource.data.get('scheduled',false)==(getAfter(msg(mid)).data.get('system','')=='host') &&`);
replace(805,'return (', "return n.status!='已取消' && !n.keys().hasAny(['cancelledAt','cancelledBy']) && (");
after(849,`      allow update: if request.resource.data.status=='已取消' && opsStaff() &&
        cancelBoard(meetingId,resource.data,request.resource.data);`);
after(850,`      function validClose(m,n){
        let p=opsOrder('close-'+meetingId);
        return m.status=='已結束' ?
          (n.status=='已結束' && n.places==m.places && (!exists(p) || !('due' in get(p).data))) :
          (n.status!='已結束' || (n.places==m.places && n.roster==m.roster && opsLinked('close-'+meetingId,'closePoints',meetingId)));
      }`);
after(851,"        resource.data.status!='已取消' && validClose(resource.data,request.resource.data) &&");
replace(861,"resource.data.status!='已結束'", "resource.data.status!='已結束' && resource.data.status!='已取消'");
replace(855,"resource.data.status=='已結束';",`resource.data.status=='已結束' &&
        (!exists(opsOrder('close-'+meetingId)) || !('due' in get(opsOrder('close-'+meetingId)).data));`);
replace(1116,'staff()','opsUser()');
replace(1152,'||ownerOrAdmin(g)',"||ownerOrAdmin(g)||(g.status=='pending' && staff())");
replace(1165,'ownerOrAdmin(get(forumPath()).data)',"(ownerOrAdmin(get(forumPath()).data) || (staff() && get(forumPath()).data.status in ['pending','published']))");
after(1328,readFileSync(new URL('./staff.rules.fragment',import.meta.url),'utf8').trimEnd());
after(1334,`          || (resource.data.status=='pending' && staff())`);
after(1392,`            && freshPublication(guideId,request.resource.data,{})`);
after(1398,`            && !('forumNotifiedAt' in request.resource.data)`);
after(1408,`        && (!('forumNotifiedAt' in resource.data) || !existsAfter(opsPost(guideId)))`);
replace(1476,'if isAdmin()',`if opsStaff() && resource.data.status=='pending'
        && request.resource.data.reviewedAt==request.time && request.resource.data.updatedAt==request.time`);
replace(1479,'"noticeAt",','"noticeAt","forumNotifiedAt",');
after(1494,`            && freshPublication(guideId,request.resource.data,resource.data)`);
after(1499,`            && request.resource.data.get('forumNotifiedAt',null)==resource.data.get('forumNotifiedAt',null)
            && request.resource.data.rejectionReason is string && request.resource.data.rejectionReason.size()>0`);
lines[1503]=`        && !('reviewedByEmail' in request.resource.data);`;
for(let i=1505;i<=1516;i++)lines[i]='';
after(1529,`        && (!('forumNotifiedAt' in resource.data) || !existsAfter(opsPost(guideId)))`);
after(1534,`          || (resource.data.status in ['pending','published'] && staff())`);
replace(1539,'isAdmin()','staff()');
replace(1584,'isAdmin()',`staff() && resource.data.status=='open' &&
        request.resource.data.handledAt==request.time && request.resource.data.updatedAt==request.time`);
replace(1593,'["open", "resolved", "deleted"]',`["resolved", "deleted"]
        && (request.resource.data.status=='resolved' || !existsAfter(/databases/$(database)/documents/guides/$(resource.data.guideId)))`);
// A reporter can still read the resolved record. Record the staff UID, never their login email.
replace(1595,'request.resource.data.handledByEmail == request.auth.token.email',"!('handledByEmail' in request.resource.data)");
writeFileSync(output,lines.slice(1).join('\n').replace(/\n{5,}/g,'\n\n'));
