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
    change(section,"'audience','recipients'","'audience','group','recipients'");
    change(section,"request.resource.data.audience=='staffPilot'", "request.resource.data.get('group','selected') in ['all','selected'] &&\n    request.resource.data.audience=='staffPilot'");
  }
  change('function delivered()', "message.sentAt==request.time && message.text==job.title",
    "message.sentAt==request.time && (job.get('group','selected')!='all' ||\n       getAfter(/databases/$(database)/documents/pilotOfficialChats/$(uid)/notices/$(bid)).data.at==request.time) &&\n      message.text==job.title");
  const comments='match /comments/{commentId}',guides='match /guides/{guideId}';
  change('match /nightLooks/{uid}',"return id=='p-'+slot+'-0'", "return id=='p-'+slot+'-0' || (slot=='avatar' && starterFace(id) &&\n          getAfter(/databases/$(database)/documents/memberFaces/$(uid)).data.avatar==id)");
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
  change(guides,'&& request.resource.data.authorUid == request.auth.uid','&& request.resource.data.authorUid == request.auth.uid\n        && siteGuideTags(request.resource.data,{})');
  change(guides,'            "contentMarkdown",','            "mentions", "notifyUids",\n            "contentMarkdown",');
  // Check the fields first so liking a tagged article does not revalidate all its recipients.
  for(const tail of ['request.resource.data.status == "pending"', 'request.resource.data.category is string']){
    change(guides,'          ])\n        && '+tail,'          ])\n        && siteGuideTags(request.resource.data,resource.data)\n        && '+tail);
  }
  change(guides,'            "contentMarkdown",\n            "coverImage",\n            "updatedAt"','            "contentMarkdown", "mentions", "notifyUids", "noticeAt",\n            "coverImage",\n            "updatedAt"');
  change(guides,'            "status",\n            "reviewStatus",\n            "reviewedBy",','            "status", "noticeAt",\n            "reviewStatus",\n            "reviewedBy",');
  change(guides,'        && request.resource.data.status in ["published", "rejected"]',
    '        && (request.resource.data.get("noticeAt",null)==resource.data.get("noticeAt",null) ||\n          (request.resource.data.status=="published" && request.resource.data.noticeAt==request.time))\n        && request.resource.data.status in ["published", "rejected"]');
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
