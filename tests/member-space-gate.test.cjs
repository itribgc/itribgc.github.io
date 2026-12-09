const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const policy=require('../admin/member-lab/access-policy.js');
const source=fs.readFileSync(path.join(__dirname,'../admin/member-space-next/auth-client.mjs'),'utf8').replace(/^import[^\n]+\n/,'');
function harness(){
  const elements=new Map(),events=[];let callback;
  const element=id=>{if(!elements.has(id))elements.set(id,{hidden:false,inert:false,textContent:'',addEventListener(){}});return elements.get(id);};
  const auth={currentUser:null,onAuthStateChanged(fn){callback=fn;}};
  const firebase={apps:[{}],auth:()=>auth};
  const window={firebase,dispatchEvent(e){events.push(e);}};
  vm.runInNewContext(source,{window,firebase,document:{getElementById:element,querySelectorAll:()=>[]},ADMIN_UID:policy.ADMIN_UID,FIREBASE_CONFIG:{projectId:policy.PROJECT_ID},setTimeout,clearTimeout,Event:class{constructor(type){this.type=type;}},CustomEvent:class{constructor(type,options){this.type=type;this.detail=options.detail;}}});
  return {window,auth,element,events,async change(user){auth.currentUser=user;await callback(user);}};
}
function admin(overrides={}){return {uid:policy.ADMIN_UID,isAnonymous:false,reload:async()=>{},getIdTokenResult:async()=>({claims:{sub:policy.ADMIN_UID,aud:policy.PROJECT_ID,iss:`https://securetoken.google.com/${policy.PROJECT_ID}`,exp:Date.now()/1000+3600}}),...overrides};}
test('new page keeps anonymous and ordinary users locked',async()=>{
  const h=harness();
  for(const user of [null,{uid:'ordinary-member',isAnonymous:false},admin({isAnonymous:true})]){
    await h.change(user);assert.equal(h.element('member-area').hidden,true);assert.equal(h.element('member-area').inert,true);assert.equal(h.window.BGC_MEMBER_SESSION,null);
  }
  assert.equal(h.events.filter(e=>e.type==='member-ready').length,0);
});
test('new page unlocks for verified administrator and relocks on logout',async()=>{
  const h=harness();await h.change(admin());
  assert.equal(h.element('member-area').hidden,false);assert.equal(h.element('access-gate').hidden,true);
  const session=h.window.BGC_MEMBER_SESSION;assert.equal(session.isCurrent(),true);
  await h.change(null);assert.equal(session.isCurrent(),false);assert.equal(h.element('member-area').hidden,true);assert.equal(h.element('member-area').inert,true);
});
test('new page rejects wrong-project and expired administrator tokens',async()=>{
  for(const patch of [{aud:'another-project'},{iss:'https://attacker.invalid'},{sub:'another-user'},{exp:1}]){
    const h=harness(),claims=(await admin().getIdTokenResult()).claims;
    await h.change(admin({getIdTokenResult:async()=>({claims:{...claims,...patch}})}));
    assert.equal(h.element('member-area').hidden,true);assert.equal(h.window.BGC_MEMBER_SESSION,null);
  }
});
test('late administrator verification cannot reopen new page after logout',async()=>{
  const h=harness();let release;
  const pending=h.change(admin({reload:()=>new Promise(resolve=>{release=resolve;})}));
  await h.change(null);release();await pending;
  assert.equal(h.window.BGC_MEMBER_SESSION,null);assert.equal(h.element('member-area').hidden,true);
});
