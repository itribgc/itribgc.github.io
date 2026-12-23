import assert from 'node:assert/strict';
import {port,id,base,seedMember,call,str,token} from '../chat/emulator.mjs';
import policy from '../../admin/member-lab/access-policy.js';
assert.equal(port,8277);
const [a,b,c,m,x]=['al','bob','cat','mo','ex'].map(role=>role+id());
const staff=policy.ADMIN_UID,ordinary=id();
const names={[ordinary]:'一般社員',[a]:'愛麗絲',[b]:'小波',[c]:'貓（小）',[m]:'M. (GM)+',[x]:'測試離社',[staff]:'管理員'};
const list=arr=>({arrayValue:{values:arr.map(str)}});
const map=fields=>({mapValue:{fields}});
const bool=booleanValue=>({booleanValue});
const zero={integerValue:'0'};
const write=(path,fields,...timestamps)=>({update:{name:base+'/'+path,fields},
  updateTransforms:timestamps.map(fieldPath=>({fieldPath,setToServerValue:'REQUEST_TIME'}))});
const patch=(path,fields,...ts)=>({...write(path,fields,...ts),updateMask:{fieldPaths:Object.keys(fields)}});
function bearerFor(uid) {
  let bearer='owner';
  if(uid!=='owner'){
    const payload=token(uid).split('.');
    const data=JSON.parse(Buffer.from(payload[1],'base64url'));
    const email=uid===staff?'itribgc@gmail.com':uid+'@example.invalid';
    payload[1]=Buffer.from(JSON.stringify({...data,email})).toString('base64url');
    bearer=payload.join('.');
  }
  return bearer;
}
function commit(uid,writes) {
  const bearer=bearerFor(uid);
  return fetch('http://127.0.0.1:'+port+'/v1/'+base+':commit',{method:'POST',headers:{Authorization:'Bearer '+bearer,'Content-Type':'application/json'},body:JSON.stringify({writes})});
}
let checks=0;
async function expect(label,response,status=200) {
  const r=await response; const msg=await r.text();
  assert.equal(r.status,status,label+' '+(r.status===200?'unexpectedly allowed':msg.slice(0,550)));
  checks++;return r.status===200 ? JSON.parse(msg) : null;
}
const ok=(label,actor,ops)=>expect(label,commit(actor,ops));
const deny=(label,actor,ops)=>expect(label,commit(actor,ops),403);
for(const [uid,name] of Object.entries(names))await seedMember(uid,name,false);
await ok('roles','owner',[write('clubAccess/'+a,{enabled:bool(true)}),...[a,b,c,m].map(uid=>write('clubRoles/'+uid,{active:bool(true)})),write('clubAccess/'+x,{enabled:bool(false)})]);
const identity=(uid,name)=>write('memberNames/'+uid,{realName:str(name)},'at');
const identityId=(uid,displayName=names[uid])=>patch('users/'+uid,{email:str(uid+'@example.invalid'),displayName:str(displayName),displayNameConfirmed:bool(true),mustChangePassword:bool(false)},'updatedAt');
await expect('ordinary can use the site without a private name',call(ordinary,'/users/'+a));
await expect('officer can discover own role before registering',call(a,'/clubRoles/'+a));
await expect('ordinary has no access to private names',call(ordinary,'/memberNames/'+ordinary),403);
await deny('ordinary cannot submit a staff profile',ordinary,[identityId(ordinary),identity(ordinary,'測試')]);
await expect('can read own nickname before registration',call(a,'/users/'+a));
await expect('cannot read others before registration',call(a,'/users/'+b),403);
await deny('cannot post without verified profile',a,[chooseForTest(a)]);
function chooseForTest(uid){return write('memberFaces/'+uid,{avatar:str('starter-cat')},'at');}
await deny('must have a confirmed nickname',a,[identity(a,'測試會員')]);
await deny('both fields must be valid',a,[identityId(a,'  '),identity(a,'測試會員')]);
await deny('must have a real name',a,[identityId(a),identity(a,'　 ')]);
await deny('cannot set someone else',a,[identityId(a),identity(b,'測試會員')]);
await deny('disabled member',x,[identityId(x),identity(x,'離社')]);
for(const uid of [a,b,c,m])await ok('profile bootstrap',uid,[identityId(uid),identity(uid,'測試會員')]);
await expect('own real name',call(a,'/memberNames/'+a));
await expect('staff can access member name',call(b,'/memberNames/'+a));
await expect('ordinary cannot read other names',call(ordinary,'/memberNames/'+a),403);
await expect('no public list',call(ordinary,'/memberNames'),403);
await expect('no unbounded list even for staff',call(a,'/memberNames'),403);
await expect('bounded search',call(a,'/memberNames?pageSize=6'));
await expect('no oversized name list',call(a,'/memberNames?pageSize=7'),403);
await expect('no searches by member',call(ordinary,'/memberNames?pageSize=6'),403);
await expect('admin bypass',call(staff,'/memberNames/'+a));
await ok('term','owner',[patch('clubRoles/'+b,{year:{integerValue:String(new Date(Date.now()+28800000).getUTCFullYear())}})]);
await expect('ordinary cannot probe a ring',call(ordinary,'/officerInsignia/'+b),403);
await expect('badge granted without role document',call(a,'/officerInsignia/'+b),404);
await expect('no non-officer badges',call(a,'/officerInsignia/'+c),403);
await expect('role data private',call(a,'/clubRoles/'+b),403);
await deny('no self-assigned badge',a,[write('officerInsignia/'+a,{active:bool(true)})]);
await ok('past term','owner',[patch('clubRoles/'+b,{year:{integerValue:'2001'}})]);
await expect('expired badge',call(a,'/officerInsignia/'+b),403);
const post='/strategy/2026-12-15-new/',root=id(),second=id();
const fields=(uid,body,more={})=>({postPath:str(post),uid:str(uid),displayName:str(names[uid]),content:str(body),likedBy:map({}),likeCount:zero,...more});
const note=(cid,uid,body,more)=>write('comments/'+cid,fields(uid,body,more),'createdAt','updatedAt');
const mentions=(...uids)=>({mentions:map(Object.fromEntries(uids.map(uid=>[uid,str(names[uid])]))),notifyUids:list(uids)});
const mark=uid=>'@【'+names[uid]+'】';
const basic=id();
await ok('ordinary top-level comments',ordinary,[note(basic,ordinary,'一般留言')]);
await ok('ordinary editing',ordinary,[patch('comments/'+basic,{content:str('修正一般留言')},'updatedAt')]);
await deny('ordinary cannot tag on edit',ordinary,[patch('comments/'+basic,{content:str(mark(b)),...mentions(b)},'updatedAt')]);
await deny('ordinary cannot tag on create',ordinary,[note(id(),ordinary,mark(b),mentions(b))]);
await deny('admin cannot tag self',staff,[note(id(),staff,mark(staff),{mentions:map({[staff]:str('管理員')}),notifyUids:list([])})]);
await deny('admin cannot send self notice',staff,[note(id(),staff,mark(staff),mentions(staff))]);
await deny('officer cannot tag admin',b,[note(id(),b,mark(staff),mentions(staff))]);
await deny('admin label cannot target a different UID',b,[note(id(),b,mark(staff),{mentions:map({[a]:str('管理員')}),notifyUids:list([a])})]);
await ok('old top comment',a,[note(root,a,'舊留言')]);
await ok('second thread',m,[note(second,m,'別串')]);
await ok('mention punctuation',b,[note(id(),b,'hi '+mark(m)+'\n'+mark(a),mentions(m,a))]);
await deny('cannot forge target',b,[note(id(),b,'unrelated',mentions(a))]);
await deny('cannot forge author',b,[note(id(),b,mark(a),{...mentions(a),displayName:str(names[c])})]);
await deny('cannot notify self',a,[note(id(),a,mark(a),mentions(a))]);
await deny('cannot add strangers',a,[note(id(),a,'hi',{notifyUids:list([b])})]);
await deny('cannot notify without name match',a,[note(id(),a,'@【小波】',{mentions:map({[c]:str('小波')}),notifyUids:list([c])})]);
await deny('cannot use external target',b,[note(id(),b,mark(a),{...mentions(a),postPath:str('//test.test/')})]);
await deny('disabled member',x,[note(id(),x,'hi '+mark(a),mentions(a))]);
await deny('4 tags',m,[note(id(),m,[a,b,c,x].map(mark).join(),mentions(a,b,c,x))]);
await deny('no source guide',m,[note(id(),m,mark(a),{...mentions(a),postPath:str('guide:'+id())})]);
function reply(mid,author,parent,owner,members,others=[],group=root,at=post) {
  const audience=members.filter(uid=>uid!==author);
  return [
    write('webThreads/'+group,{members:list(members),last:str(mid),postPath:str(at)},'at'),
    note(mid,author,'回覆 '+others.map(mark).join(' '),{postPath:str(at),replyTo:str(parent),replyToUid:str(owner),threadId:str(group),
      threadUids:list(audience),...mentions(...others),notifyUids:list([...new Set([...audience,...others])])})
  ];
}
const r1=id(),r2=id(),r3=id();
const first=reply(r1,b,root,a,[a,b],[a,m]);
await deny('ordinary reply denied even with valid transaction',ordinary,reply(id(),ordinary,root,a,[ordinary,a]));
await expect('ordinary cannot read thread',call(ordinary,'/webThreads/'+root),403);
await deny('cannot join thread alone',b,[first[0]]);
await deny('cannot send without joining',b,[first[1]]);
await deny('cross thread',b,reply(id(),b,second,m,[b,m]));
await deny('cross article',b,reply(id(),b,root,a,[b,a],[],root,'/different/'));
await deny('injected participant',b,reply(id(),b,root,a,[b,a,m]));
await deny('parent impersonation',b,reply(id(),b,root,c,[b,c]));
await ok('first reply also mentions author and outsider',b,first);
await deny('cannot omit prior participant',c,reply(id(),c,r1,b,[b,c]));
await ok('nested reply only notifies a,b, not m',c,reply(r2,c,r1,b,[a,b,c]));
await ok('repeat participant and 3 mentions',b,reply(r3,b,root,a,[a,b,c],[a,c,m]));
await ok('like does not touch notification',a,[patch('comments/'+r2,{likeCount:{integerValue:'1'},likedBy:map({[a]:bool(true)})},'updatedAt')]);
await deny('cannot rewrite reply target',c,[patch('comments/'+r2,{replyTo:str(second)})]);
await deny('cannot drop thread audience',c,[patch('comments/'+r2,{content:str('更新'),notifyUids:list([a])})]);
await deny('other cannot edit',a,[patch('comments/'+r2,{content:str('更新')})]);
await ok('author edit removes mention',b,[patch('comments/'+r1,{content:str('編輯'),mentions:map({}),notifyUids:list([a])},'editedAt','updatedAt')]);
const tombstone=mid=>({...patch('comments/'+mid,{content:str('')},'deletedAt','updatedAt'),
  updateMask:{fieldPaths:['content','mentions','notifyUids']}});
await expect('cannot erase thread anchor',call(a,'/comments/'+root,'DELETE'),403);
await deny('other user cannot delete author text',b,[tombstone(root)]);
await deny('no tombstone on create',a,[note(id(),a,'偽造',{deletedAt:bool(true)})]);
await deny('cannot retain body in tombstone',a,[patch('comments/'+root,{content:str('殘留')},'updatedAt','deletedAt')]);
await ok('author removes root',a,[tombstone(root)]);
const savedRoot=await expect('thread anchor survives',call(a,'/comments/'+root));
assert.equal(savedRoot.fields.content.stringValue,'');assert.ok(savedRoot.fields.deletedAt.timestampValue);
await deny('cannot restore deleted post',a,[patch('comments/'+root,{content:str('還原')},'updatedAt')]);
await deny('cannot like deleted comment',b,[patch('comments/'+root,{likeCount:{integerValue:'1'},likedBy:map({[b]:bool(true)})},'updatedAt')]);
await deny('deleted parent',m,reply(id(),m,root,a,[a,b,c,m]));
await ok('reply to surviving child',m,reply(id(),m,r1,b,[a,b,c,m]));
await deny('reuse deleted thread root',b,[note(root,b,'假冒舊串')]);
await deny('must remove mentions on delete',b,[patch('comments/'+r3,{content:str('')},'updatedAt','deletedAt')]);
await ok('remove child retaining links',b,[tombstone(r3)]);
const child=(await expect('child preserved',call(a,'/comments/'+r3))).fields;
assert.equal(child.threadId.stringValue,root);assert.equal(child.replyTo.stringValue,root);
assert.ok(!child.notifyUids&&!child.mentions);
await deny('cannot reply directly to removed child',m,reply(id(),m,r3,b,[a,b,c,m]));
await expect('no thread scan',call(m,'/webThreads'),403);
await expect('disabled thread access',call(x,'/webThreads/'+root),403);
const read=write('webNoticeReads/'+a,{seen:list(['c:'+r1])});
await ok('ordinary can save read state',ordinary,[write('webNoticeReads/'+ordinary,{seen:list(['c:'+r1])})]);
await expect('ordinary can load read state',call(ordinary,'/webNoticeReads/'+ordinary),200);
await ok('own read',a,[read]);
const openBell=uid=>patch('webNoticeReads/'+uid,{},'openedAt');
await ok('opening the bell preserves individual reads',a,[openBell(a)]);
const opened=(await expect('opened',call(a,'/webNoticeReads/'+a))).fields;
assert.deepEqual(opened.seen,read.update.fields.seen);
assert.ok(opened.openedAt.timestampValue);
await ok('open list with no prior reads',c,[write('webNoticeReads/'+c,{},'openedAt')]);
await deny('cannot clear other bell',a,[openBell(c)]);
await ok('ordinary can open forum bell',ordinary,[openBell(ordinary)]);
await deny('reject invalid timestamp',a,[patch('webNoticeReads/'+a,{openedAt:str('today')})]);
await deny('reject later time',a,[patch('webNoticeReads/'+a,{openedAt:{timestampValue:'2099-01-01T00:00:00Z'}})]);
await deny('reject older time',a,[patch('webNoticeReads/'+a,{openedAt:{timestampValue:'2020-01-01T00:00:00Z'}})]);
await deny('cannot mark for other user',b,[read]);
await expect('others cannot read',call(b,'/webNoticeReads/'+a),403);
await expect('no anonymous',call(null,'/webNoticeReads/'+a),403);
await deny('bounded seen',a,[write('webNoticeReads/'+a,{seen:list(Array.from({length:101},id))})]);
const gid=id(),gpath='guides/'+gid;
const guide={title:str('標記討論'),gameName:str('遊戲'),category:str('規則討論'),coverImage:str(''),summary:str('摘要'),
 contentMarkdown:str('討論 '+mark(b)),...mentions(b),authorUid:str(a),authorName:str(names[a]),status:str('pending'),
 reviewStatus:str('pending'),likeCount:zero,viewCount:zero,likedBy:map({})};
const regularGuide={...guide,authorUid:str(ordinary),authorName:str(names[ordinary])};
const normalPath='guides/'+id();
await deny('ordinary article cannot mention',ordinary,[write(normalPath,regularGuide,'createdAt','updatedAt','submittedAt')]);
delete regularGuide.mentions;delete regularGuide.notifyUids;
await ok('ordinary article submission',ordinary,[write(normalPath,regularGuide,'createdAt','updatedAt','submittedAt')]);
await deny('ordinary article cannot mention via edit',ordinary,[patch(normalPath,mentions(b),'updatedAt')]);
await ok('pending guide with tag',a,[write(gpath,guide,'createdAt','updatedAt','submittedAt')]);
await deny('no premature publication time',a,[write('guides/'+id(),guide,'createdAt','updatedAt','submittedAt','noticeAt')]);
await expect('non-officer cannot see pending guide',call(ordinary,'/'+gpath),403);
await deny('forged tag on guide',a,[patch(gpath,{notifyUids:list([b,c])})]);
const full={contentMarkdown:str([b,c,m].map(mark).join(' ')),...mentions(b,c,m)};
await ok('tag three people on creation',a,[write('guides/'+id(),{...guide,...full},'createdAt','updatedAt','submittedAt')]);
await ok('author can retag three on edit',a,[patch(gpath,full,'updatedAt','submittedAt')]);
const approve=(key,headline)=>[
 patch('guides/'+key,{status:str('published'),reviewStatus:str('approved'),reviewedBy:str(staff)},'reviewedAt','updatedAt','noticeAt','forumNotifiedAt'),
 write('clubForumPosts/'+key,{title:headline,authorUid:str(a)},'at'),
 write('clubMeetingJobs/forum-'+key,{by:str(staff),kind:str('forum'),sid:str(key)},'due')];
await ok('admin approval sets publish time',staff,approve(gid,guide.title));
await ok('admin edits published guide mentioning three',staff,[patch(gpath,{...full,title:str('修正標題')},'updatedAt','noticeAt')]);
await expect('published accessible',call(b,'/'+gpath));
const richId=id(),richPath='guides/'+richId,richBody='guideRichBodies/'+richId;
const rev=n=>({integerValue:String(n)});
const articleWrite=(fields=guide)=>write(richPath,{...fields,richVersion:rev(1)},'createdAt','updatedAt','submittedAt');
const bodyWrite=(v=1,html='<p>文章</p>')=>write(richBody,{version:rev(v),html:str(html)},'at');
await deny('ordinary cannot create rich post',ordinary,[articleWrite(regularGuide),bodyWrite()]);
await deny('officer cannot leave rich card without body',a,[articleWrite()]);
await deny('no detached body',a,[bodyWrite()]);
await deny('body version follows post',a,[articleWrite(),bodyWrite(2)]);
await deny('reject oversized forum body in bytes',a,[articleWrite(),bodyWrite(1,'字'.repeat(240001))]);
await ok('officer submits rich post with mention for review',a,[articleWrite(),bodyWrite()]);
await expect('another officer can review pending body',call(b,'/'+richBody),200);
await expect('admin can review rich post',fetch('http://127.0.0.1:'+port+'/v1/'+base+'/'+richBody,{headers:{Authorization:'Bearer '+bearerFor(staff)}}));
await expect('author sees own draft',call(a,'/'+richBody));
await deny('cannot replace unreviewed body alone',a,[bodyWrite(2)]);
await deny('cannot edit rich post from stale Markdown editor',a,[patch(richPath,{title:str('舊版')},'updatedAt')]);
const changePost=patch(richPath,{title:str('新版'),richVersion:rev(2)},'updatedAt','submittedAt');
await deny('officer cannot edit another officer post',b,[changePost,bodyWrite(2)]);
await ok('author edits rich article atomically',a,[changePost,bodyWrite(2)]);
await deny('stale version rejected',a,[changePost,bodyWrite(2)]);
await ok('reviewer can approve rich post',staff,approve(richId,str('新版')));
await expect('member reads approved forum body',call(ordinary,'/'+richBody));
await deny('cannot write after approval without review',a,[patch(richPath,{richVersion:rev(3)},'updatedAt'),bodyWrite(3)]);
const removePost={delete:base+'/'+richPath},removeBody={delete:base+'/'+richBody};
await deny('author cannot orphan pictures',a,[removePost]);
await deny('author cannot orphan rich card',a,[removeBody]);
await deny('cannot leave stale notice',b,[removePost,removeBody]);
await ok('author removes guide, notice and body together',a,[removePost,removeBody,{delete:base+'/clubForumPosts/'+richId}]);
await ok('guide comment',m,[note(id(),m,mark(c),{...mentions(c),postPath:str('guide:'+gid)})]);
const title='公告',body='全員活動',chat='pilotOfficialChats/'+b;
const createPromotion=(who,link)=>write('pilotOfficialBroadcasts/'+id(),{senderUid:str(who),title:str(title),body:str(body),audience:str('staffPilot'),recipients:list([b]),group:str('all'),target:str(link)},'createdAt');
for(const link of ['https://example.invalid','//invalid','/admin/','/other/../2026-01-01-page/','guide:'+id()])await deny('reject unverified page '+link,staff,[createPromotion(staff,link)]);
for(const link of ['',post,'guide:'+gid])await ok('allow published target',a,[createPromotion(a,link)]);
for(const [group,link] of [['all',post],['all','guide:'+gid],['all',''],['selected',post],[null,null]]){
  const mid=id(),broadcast='pilotOfficialBroadcasts/'+mid;
  const job=write(broadcast,{senderUid:str(staff),title:str(title),body:str(body),audience:str('staffPilot'),recipients:list([b]),...(group?{group:str(group),target:str(link)}:{})},'createdAt');
  await deny('ordinary broadcast',ordinary,[job]);
  await ok('staff job',staff,[job]);
  const delivery=[write(chat,{lastMode:str('official'),lastText:str(title+'\n'+body),lastId:str(mid),lastMemberId:{nullValue:null}},'lastAt'),
    write(chat+'/messages/'+mid,{senderMode:str('official'),text:str(title+'\n'+body),read:bool(false),...(link?{target:str(link)}:{})},'sentAt'),
    write(chat+'/replyAudit/'+mid,{senderUid:str(staff)},'sentAt'),
    write(broadcast+'/deliveries/'+b,{by:str(staff)},'at')];
  const target=chat+'/notices/'+mid,fields={title:str(title),body:str(body),target:str(link||'')},alert=write(target,fields,'at');
  const push=write('clubMeetingJobs/notice-'+mid+'-'+b,{kind:str('announcement'),uid:str(b),bid:str(mid)},'due');
  const receipt=delivery[3];
  await deny('no fake staff notices',staff,[alert]);
  if(group==='all'){
    await deny('must include notice',staff,delivery);
    await deny('cannot alter title',staff,[...delivery,write(target,{title:str('other')},'at')]);
    await deny('no chat copy on all',staff,[...delivery,alert,push]);
    await deny('no unverified body',staff,[receipt,write(target,{...fields,body:str('fake')},'at'),push]);
    await deny('cannot swap target',staff,[receipt,write(target,{...fields,target:str('bad')},'at'),push]);
    await deny('no missing queue for all',staff,[receipt,alert]);
    await deny('no missing notification',staff,[receipt,push]);
    await deny('push cannot be forged',staff,[push]);
    await ok('all notice and queue without chat',staff,[receipt,alert,push]);
    await expect('no chat copy',call(b,'/'+chat+'/messages/'+mid),404);
    await deny('no duplicate delivery',staff,[receipt,alert,push]);
    await expect('own notice',call(b,'/'+target));
    await expect('another officer cannot read personal feed',call(staff,'/'+target),403);
    await expect('no member access',call(a,'/'+target),403);
    await deny('no second notice',staff,[alert]);
  } else {
    await deny('no notice for selected or old jobs',staff,[...delivery,alert]);
    await ok('ordinary delivery',staff,delivery);
  }
}
const face='memberFaces/'+a;
const choose=(uid,avatar)=>write('memberFaces/'+uid,{avatar:str(avatar)},'at');
await ok('staff starter',a,[choose(a,'starter-knight')]);
await expect('other officer can view starter',call(c,'/'+face));
await deny('ordinary cannot choose a portrait',ordinary,[choose(ordinary,'starter-cat')]);
await expect('ordinary cannot read starter',call(ordinary,'/'+face),403);
await expect('visitor cannot view',call(null,'/'+face),403);
await expect('disabled cannot view',call(x,'/'+face),403);
await expect('no directory scan',call(c,'/memberFaces'),403);
await expect('shop looks still private',call(ordinary,'/nightLooks/'+b),403);
await expect('wallet still private',call(ordinary,'/nightWallets/'+b),403);
await deny('no third party avatar edits',c,[choose(a,'starter-cat')]);
await deny('no disabled avatar edits',x,[choose(x,'starter-cat')]);
await deny('no paid avatar bypass',a,[choose(a,'p-avatar-1')]);
await deny('no arbitrary external images',a,[choose(a,'https://example.invalid')]);
await deny('no unexpected field',a,[patch(face,{bio:str('!')},'at')]);
await deny('no shop access',ordinary,[write('nightLooks/'+ordinary,{avatar:str('starter-fox'),title:str('p-title-0'),banner:str('p-banner-0'),bio:str('')},'at')]);
const look=avatar=>write('nightLooks/'+b,{avatar:str(avatar),title:str('p-title-0'),banner:str('p-banner-0'),bio:str('')},'at');
await deny('free choice must be paired',b,[look('starter-cat')]);
await ok('free paired style',b,[choose(b,'starter-cat'),look('starter-cat')]);
const decor=(banner,title)=>write('nightLooks/'+b,{avatar:str('starter-cat'),title:str(title),banner:str(banner),bio:str('')},'at');
for(let i=0;i<8;i++)await ok('free background and title '+i,b,[decor('starter-color-'+i,'starter-title-'+(i%2))]);
for(const pair of [['starter-color-8','starter-title-0'],['starter-color-1','starter-title-2'],['starter-title-1','starter-color-0'],['p-banner-6','starter-title-0'],['starter-color-0','p-title-1']])
  await deny('invalid free look '+pair.join('/'),b,[decor(...pair)]);
await deny('no paid choice',b,[look('p-avatar-4')]);
const outfit=(uid,changes={})=>write('nightLooks/'+uid,{avatar:str('p-avatar-0'),banner:str('p-banner-0'),title:str('p-title-0'),bio:str(''),...changes},'at');
const regalia={avatar:str('admin-nightwarden'),title:str('admin-omnipotent'),adminOutfit:bool(true)};
await ok('admin can equip regalia',staff,[outfit(staff,regalia)]);
await ok('admin can change their mind',staff,[outfit(staff,{adminOutfit:bool(true)})]);
for(const who of [a,ordinary])for(const [field,value] of Object.entries(regalia))
  await deny('only admin '+field,who,[outfit(who,{[field]:value})]);
await deny('cannot cross equip slots',staff,[outfit(staff,{avatar:regalia.title})]);
for(const uid of [a,staff])await deny('reserved title cannot be sold',uid,[write('nightItems/title-'+id(),{
  name:str('全能者'),slot:str('title'),price:zero,active:bool(true),by:str(uid)},'at')]);
const like=(path,who,count=1)=>patch(path,{likeCount:{integerValue:String(count)},likedBy:map(who?{[who]:bool(true)}:{})},'updatedAt');
const article='postStats/'+id();
await ok('article views',a,[write(article,{postPath:str(post),title:str('文章'),viewCount:zero,likeCount:zero,likedBy:map({})},'createdAt','updatedAt')]);
await ok('view update',b,[patch(article,{viewCount:{integerValue:'1'}},'updatedAt')]);
for(const path of ['comments/'+r1,gpath,article]){
  await ok('ordinary like',ordinary,[like(path,ordinary)]);
  await ok('ordinary unlike',ordinary,[like(path,null,0)]);
  await deny('cannot impersonate a liker',a,[like(path,c)]);
  await deny('cannot inflate count',a,[like(path,a,9)]);
  await ok('like',a,[like(path,a)]);
  await deny('cannot remove someone else',c,[like(path,null,0)]);
  await ok('unlike',a,[like(path,null,0)]);
}
// A page or a direct URL must not expose the staff trial to a member.
const newsKeys=Array.from({length:6},id);
const publication=(uid,key,rev,published=true,overrides={},html='<p>最新消息</p>')=>[
  write('clubNews/'+key,{title:str('本週選桌快訊'),summary:str('三款新遊戲'),cover:str(''),status:str(published?'published':'draft'),
    rev:{integerValue:String(rev)},editor:str(uid),...overrides},'updatedAt',...(published&&!overrides.publishedAt?['publishedAt']:[])),
  write('clubNewsBodies/'+key,{html:str(html),rev:{integerValue:String(rev)}},'updatedAt')
];
const slides=(uid,items,rev=1)=>write('clubNewsSettings/home',{items:list(items),rev:{integerValue:String(rev)},editor:str(uid)},'updatedAt');
const key=newsKeys[0],items=()=>newsKeys.map(k=>'news:'+k);
const cur=await (await call('owner','/clubNewsSettings/home')).json();
const next=Number(cur.fields?.rev.integerValue||0)+1;
await deny('staff only publication',ordinary,publication(ordinary,key,1));
await deny('suspended cannot publish',x,publication(x,key,1));
await deny('missing body',a,[publication(a,key,1)[0]]);
await deny('missing card',a,[publication(a,key,1)[1]]);
await deny('unsafe cover',a,publication(a,key,1,true,{cover:str('https://site.invalid/track')}));
await deny('wrong editor',a,publication(b,key,1));
await deny('no oversized body',a,publication(a,key,1,true,{},'圖'.repeat(240001)));
await ok('officer saves draft',a,publication(a,key,1,false));
await deny('draft promotion',a,[createPromotion(a,'news:'+key)]);
await deny('draft in carousel',a,[slides(a,['news:'+key],next)]);
await ok('admin publishes draft',staff,publication(staff,key,2));
const card=(await expect('staff card',call(b,'/clubNews/'+key))).fields;
await deny('cannot backdate or refresh a published date',a,publication(a,key,3,true,{publishedAt:{timestampValue:'2025-05-01T12:00:00Z'}}));
await deny('cannot edit body on its own',a,[publication(a,key,3)[1]]);
const edit=who=>commit(who,publication(who,key,3,true,{publishedAt:card.publishedAt}));
assert.deepEqual((await Promise.all([edit(b),edit(a)])).map(r=>r.status).sort(),[200,403]);
for(const k of newsKeys.slice(1))await ok('new story',a,publication(a,k,1));
await ok('promote live story',a,[createPromotion(a,'news:'+key)]);
await deny('ordinary cannot curate',ordinary,[slides(ordinary,[],next)]);
await deny('no duplicate carousel',a,[slides(a,[post,post],next)]);
await deny('no more than six',a,[slides(a,[...items(),post],next)]);
await deny('no external address',a,[slides(a,['//example.org/book'],next)]);
await deny('no unapproved forum article',a,[slides(a,['guide:'+normalPath.slice(7)],next)]);
await ok('mixed published posts, guides and Jekyll links',a,[slides(a,[post,'guide:'+gid,items()[0]],next)]);
await ok('reinstated officer, six validated links',a,[slides(a,items(),next+1)]);
await deny('stale carousel',b,[slides(b,[],next+1)]);
for(const endpoint of ['clubNews/'+key,'clubNewsBodies/'+key,'clubNewsSettings/home','clubNews?pageSize=8']){
  for(const who of [null,ordinary,x])await expect('no pilot content '+endpoint,call(who,'/'+endpoint),403);
}
await expect('full article listing forbidden',call(a,'/clubNewsBodies'),403);
await expect('no unbounded news scan',call(a,'/clubNews'),403);
await expect('no permanent deletion',call(a,'/clubNews/'+key,'DELETE'),403);
await ok('unpublish without erasing content',b,publication(b,key,4,false));
await deny('unpublished promotion',a,[createPromotion(a,'news:'+key)]);
await ok('empty lineup disables rotation',a,[slides(a,[],next+2)]);
await ok('officer opens their personal bell',b,[write('webNoticeReads/'+b,{},'openedAt')]);
await ok('revoke','owner',[write('clubRoles/'+b,{active:bool(false)})]);
await expect('revoked cannot search private names',call(b,'/memberNames?pageSize=6'),403);
await expect('former officer still has personal notice state',call(b,'/webNoticeReads/'+b),200);
await deny('revoked cannot tag',b,[note(id(),b,mark(staff),mentions(staff))]);
await ok('former officer retains plain comments',b,[note(id(),b,'普通身分留言')]);
console.log('Website notification permissions & transactions:', checks,'checks passed.');
