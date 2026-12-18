// Read a private export, build a separate Rules candidate. No network or deployment.
import {readFileSync,writeFileSync,realpathSync} from 'node:fs';
import {dirname,resolve,relative,isAbsolute} from 'node:path';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
const base=fileURLToPath(new URL('../',import.meta.url));
export function patchRules(source,setupOnly=false) {
  const additions=readFileSync(new URL('../tests/notifications/site.rules.fragment',import.meta.url),'utf8').replaceAll('\r','').trimEnd();
  let rules=source.replace(/^\uFEFF/,'').replaceAll('\r','');
  assert.ok(!rules.includes('match /webThreads/'),'Already patched');
  function change(start,original,replacement) {
    const section=rules.indexOf(start), pos=rules.indexOf(original,section);
    assert.ok(section>=0 && pos>=section,'Check the live Rules for changes near '+start);
    assert.ok(!rules.slice(section+start.length,pos).includes('match /'),'Unexpected section for '+original);
    rules=rules.slice(0,pos)+replacement+rules.slice(pos+original.length);
  }
  for (const section of ['match /pilotBroadcastSchedules/{id}','match /pilotOfficialBroadcasts/{bid}']) {
    change(section,"'audience','recipients'","'audience','group','target','recipients'");
    change(section,"request.resource.data.audience=='staffPilot'", "request.resource.data.get('group','selected') in ['all','selected'] && promotion(request.resource.data) &&\n    request.resource.data.audience=='staffPilot'");
  }
  change('match /pilotBroadcastSchedules/{id}',"['title','body','dueAt','revision','repeat','editedBy']) && valid", "['title','body','target','dueAt','revision','repeat','editedBy']) && promotion(request.resource.data) && valid");
  change('function author(d)',"d.keys().hasOnly(['senderMode','sentAt','read','text'])", "d.keys().hasOnly(['senderMode','sentAt','read','text','target']) && promotion(d)");
  change('match /clubMeetingJobs/{jid}', "(request.resource.data.kind=='makeup' ? validMakeup(request.resource.data) : validJob())",
    `(request.resource.data.kind=='announcement' ? validAnnouncement(jid,request.resource.data) :
         request.resource.data.kind=='seat' ? validSeatJob(jid,request.resource.data) :
         request.resource.data.kind=='makeup' ? validMakeup(request.resource.data) : validJob())`);
  change('function delivered()', `let message=getAfter(path).data;
     return pilotRecipient(uid) && job.audience=='staffPilot' && uid in job.recipients && !exists(path) && message.senderMode=='official' &&
      message.sentAt==request.time && message.text==job.title+'\\n'+job.body;`,
    `return pilotRecipient(uid) && job.audience=='staffPilot' && uid in job.recipients && !exists(path)
      && (job.get('group','selected')=='all'
        ? !existsAfter(path) && getAfter(/databases/$(database)/documents/pilotOfficialChats/$(uid)/notices/$(bid)).data.at==request.time
          && getAfter(/databases/$(database)/documents/clubMeetingJobs/$('notice-'+bid+'-'+uid)).data.due==request.time
        : deliveredMessage(getAfter(path).data,job));`);
  // With a reinstated officer and a reinstated participant, counting both
  // exists() and get() would exhaust the rule budget for archived corrections.
  change('function attPilot(uid)', "(exists(/databases/$(database)/documents/clubRoles/$(uid)) &&\n        get(/databases/$(database)/documents/clubRoles/$(uid)).data.active == true)", "activeRole(uid)");
  change('function attStaff()', "(exists(/databases/$(database)/documents/clubRoles/$(request.auth.uid)) &&\n        get(/databases/$(database)/documents/clubRoles/$(request.auth.uid)).data.active == true)", "activeRole(request.auth.uid)");
  change('function writable(){let r=round();', "return r.state=='open' && request.time>=r.opens",
    "return get(/databases/$(database)/documents/clubMeetingState/current).data.sid==sid && r.state=='open' && request.time>=r.opens");
  change('match /clubMeetingRounds/{sid}',"allow read: if roundUser() && (attStaff() || resource.data.state in ['open','closed','settling','archived']);",
    "allow read: if roundUser() && attStaff();\n      allow get: if roundUser() && get(/databases/$(database)/documents/clubMeetingState/current).data.sid==sid && resource.data.state in ['open','closed','settling','archived'];");
  change('function canSeat()', "return roundUser() && m.status", "return roundUser() && currentSeat(m,meetingId) && m.status");
  change('function guideReader(m)', "return m.status", "return currentSeat(m,meetingId) && m.status");
  change('function ownMove()', "// Single array-contains listener, so an unregistered member never downloads other rosters.\n      allow list: if roundUser() && request.auth.uid in resource.data.seatReaders;",
    "// Players listen to the single published board. Only the management pages list meetings.");
  const comments='match /comments/{commentId}',guides='match /guides/{guideId}';
  change('match /nightLooks/{uid}',"return id=='p-'+slot+'-0'", "return id=='p-'+slot+'-0' || (slot=='banner' && id.matches('^starter-color-[0-7]$')) || (slot=='title' && id.matches('^starter-title-[01]$')) || (slot=='avatar' && starterFace(id) &&\n          getAfter(/databases/$(database)/documents/memberFaces/$(uid)).data.avatar==id)");
  const entry='function siteAccess()';
  // Only activated officers need both fields. They must still be able to
  // read their own role before completing enrollment. The administrator is exempt.
  const gate=setupOnly?'admitted()':`admitted() && (cabinAdmin() || exists(/databases/$(database)/documents/memberNames/$(request.auth.uid)) ||
        !pilotRecipient(request.auth.uid))`;
  change(entry,entry,'function siteAccess() {return '+gate+';}\n    function admitted()');
  change('match /clubRoles/{uid}', 'allow get: if signed() && request.auth.uid==uid;',
    'allow get: if entryMember() && request.auth.uid==uid;');
  change('function cabinMember()', '(cabinTester() || attStaff())', 'attStaff()');
  // The independent online game gate probes only this non-product key.
  change('match /nightItems/{item}', 'allow get: if cabinMember();', `allow get: if cabinMember() ||
        (item=='game-pilot-access' && attUser() && cabinTester() &&
          !exists(/databases/$(database)/documents/nightItems/$(item)));`);
  const users='match /users/{userId}';
  change(users,'allow read: if isSignedIn();','allow read: if isSignedIn();\n      allow get: if entryMember() && request.auth.uid==userId;');
  for(const action of ['create','update']){
    change(users,'allow '+action+': if isSignedIn()','allow '+action+': if entryMember()');
  }
  change(users,'allow update: if entryMember()',`allow update: if entryMember()
        && (!exists(/databases/$(database)/documents/memberNames/$(userId)) || confirmedId(request.resource.data))`);
  const stats='match /postStats/{postId}';
  for(const section of [stats,comments,guides]){
    change(section,'&& request.resource.data.likedBy is map',
      '&& request.resource.data.likedBy is map && request.resource.data.likedBy.size()==0 && request.resource.data.likeCount==0');
    if(section===stats){
      change(stats,'      allow update: if isSignedIn()', '      allow update: if isSignedIn()\n        && (!request.resource.data.diff(resource.data).affectedKeys().hasAny(["likedBy","likeCount"]) ||\n          siteLikeChange(resource.data,request.resource.data))');
    }else{
      change(section,'.hasOnly(["likedBy", "likeCount", "updatedAt"]);',
        '.hasOnly(["likedBy", "likeCount", "updatedAt"])\n        && siteLikeChange(resource.data,request.resource.data);');
    }
  }
  change(comments,'&& request.resource.data.uid == request.auth.uid','&& request.resource.data.uid == request.auth.uid\n        && siteComment(commentId,request.resource.data)');
  change(comments,'.hasOnly(["content", "editedAt", "updatedAt"])','.hasOnly(["content", "editedAt", "updatedAt", "mentions", "notifyUids"])\n        && siteCommentEdit(request.resource.data)');
  // Preserve the thread's anchor, XP history and immutable reply links.
  change(comments,'allow update: if isSignedIn()', "allow update: if isSignedIn() && !resource.data.keys().hasAny(['deletedAt'])");
  change(comments,"allow update: if isSignedIn()\n        && request.auth.uid",
    "allow update: if isSignedIn() && !resource.data.keys().hasAny(['deletedAt'])\n        && request.auth.uid");
  change(comments,`allow delete: if isSignedIn()
        && (
          request.auth.uid == resource.data.uid
          || isAdmin()
        );`,`allow update: if isSignedIn() && (request.auth.uid==resource.data.uid || isAdmin())
        && !resource.data.keys().hasAny(['deletedAt'])
        && request.resource.data.diff(resource.data).affectedKeys().hasOnly(['content','deletedAt','updatedAt','mentions','notifyUids'])
        && request.resource.data.deletedAt==request.time && request.resource.data.updatedAt==request.time
        && request.resource.data.content=='' && !request.resource.data.keys().hasAny(['mentions','notifyUids']);`);
  change(guides,'&& request.resource.data.authorUid == request.auth.uid','&& request.resource.data.authorUid == request.auth.uid\n        && guideFormat(guideId,request.resource.data,{})\n        && siteGuideTags(request.resource.data,{})');
  change(guides,'            "contentMarkdown",','            "mentions", "notifyUids", "richVersion",\n            "contentMarkdown",');
  // Check the fields first so liking a tagged article does not revalidate all its recipients.
  for(const tail of ['request.resource.data.status == "pending"', 'request.resource.data.category is string']){
    change(guides,'          ])\n        && '+tail,'          ])\n        && guideFormat(guideId,request.resource.data,resource.data)\n        && siteGuideTags(request.resource.data,resource.data)\n        && '+tail);
  }
  change(guides,'            "contentMarkdown",\n            "coverImage",\n            "updatedAt"','            "contentMarkdown", "mentions", "notifyUids", "noticeAt", "richVersion",\n            "coverImage",\n            "updatedAt"');
  change(guides,'            "status",\n            "reviewStatus",\n            "reviewedBy",','            "status", "noticeAt",\n            "reviewStatus",\n            "reviewedBy",');
  change(guides,'        && request.resource.data.status in ["published", "rejected"]',
    '        && (request.resource.data.get("noticeAt",null)==resource.data.get("noticeAt",null) ||\n          (request.resource.data.status=="published" && request.resource.data.noticeAt==request.time))\n        && request.resource.data.status in ["published", "rejected"]');
  change(guides,'allow delete: if isSignedIn()',`allow delete: if isSignedIn()
        && (!resource.data.keys().hasAny(['richVersion']) ||
          !existsAfter(/databases/$(database)/documents/guideRichBodies/$(guideId)))`);
  return rules.replace('    '+comments,()=>additions+'\n\n    '+comments);
}
if(process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  const [, , input,output]=process.argv;
  assert(input && output,'node scripts/prepare-site-notices.mjs private-snapshot.rules new-private-file.rules');
  const dir=relative(realpathSync(base),realpathSync(dirname(resolve(output))));
  assert.ok(dir.startsWith('..') || isAbsolute(dir),'Keep private rules outside the Pages repository');
  const result=patchRules(readFileSync(input,'utf8'),process.argv[4]==='--setup');
  writeFileSync(output,result,{flag:'wx'});
  console.log('Prepared candidate outside Pages ('+Buffer.byteLength(result)+' bytes).');
}
