// Run on every protected route, including direct notification and installed-app links.
(function(){
  'use strict';
  if(/^\/(?:login|change-password)(?:\/|$)/.test(location.pathname)||window.BGCEnrollment)return;
  const auth=firebase.auth(),db=firebase.firestore(),html=document.documentElement;
  const admin=window.BGCMemberLabPolicy.ADMIN_UID;
  // Release client reads only after Firestore accepts the private scope.
  // This switch controls rollout, never the server's authorization.
  const newsEnabled=document.currentScript?.dataset.newsActivity==='staff';
  let generation=0,dialog,current,ready,role=null,stopRole,checking=false;
  const isCurrent=(uid,n)=>n===generation&&auth.currentUser?.uid===uid;
  const clean=v=>String(v||'').trim().replace(/\s+/gu,' ');
  const validId=v=>v.length>=2 && v.length<=20 && !/[<>@【】\\\r\n]/.test(v);
  const validName=v=>v.length>0 && v.length<=60 && !/[<>@\r\n]/.test(v);
  const dismiss=()=>{dialog?.close();dialog?.remove();dialog=null;};
  function publish(user,isStaff=false){
    const changed=ready!==user?.uid || isStaff!==(html.dataset.community==='staff');
    ready=user?.uid;
    if(user)html.dataset.community=isStaff?'staff':'member';
    else delete html.dataset.community;
    if(changed)window.dispatchEvent(new Event('bgc-community-change'));
  }
  const approved=()=>ready&&auth.currentUser?.uid===ready ? auth.currentUser : null;
  const staff=(uid=auth.currentUser?.uid)=>!!uid&&approved()?.uid===uid&&role===true;
  window.BGCEnrollment=Object.freeze({
    ready:uid=>!!uid&&approved()?.uid===uid,
    staff,
    newsActivity:uid=>newsEnabled&&staff(uid),
    watch(fn){
      const send=()=>fn(approved());
      window.addEventListener('bgc-community-change',send);
      if(approved()||!auth.currentUser)send();
      return ()=>window.removeEventListener('bgc-community-change',send);
    }
  });
  function show(state,existing,n,offline=false){
    if(!isCurrent(state.uid,n))return;
    if(window.BGCWatchfire?.needsSetup?.(state.uid,()=>show(state,existing,n,offline)))return;
    dismiss();
    dialog=document.createElement('dialog');dialog.className='club-modal club-enroll';
    dialog.setAttribute('aria-labelledby','club-account-title');
    dialog.innerHTML=`<form>
      <h2 id="club-account-title">${offline?'暫時無法確認社員資料':'設定社員資料'}</h2>
      <p>${offline?'請檢查網路連線，再試一次。':'請先完成這兩項資料。你在論壇和小屋使用站內 ID，只有你、現任幹部和管理員可查看這裡填寫的本名。'}</p>
      ${offline?'':`<label>站內 ID<input name="nickname" autocomplete="nickname" required maxlength="20" minlength="2" placeholder="2 至 20 個字"></label>
        <label>本名<input name="fullName" autocomplete="name" required maxlength="60" placeholder="供幹部在官方聊天室辨識"></label>`}
      <p class="club-form-error" role="alert"></p>
      <div class="club-footer"><button type="button" data-exit>登出</button>
        <button type="submit" class="club-primary">${offline?'重新載入':'儲存並繼續'}</button></div>
    </form>`;
    const sheet=dialog,form=sheet.querySelector('form'),feedback=sheet.querySelector('[role=alert]');
    // A cancelled system close (Escape / Android Back) must never strand a
    // signed-in member behind the blocking identity check.
    sheet.setAttribute('closedby','none');
    sheet.addEventListener('cancel',e=>e.preventDefault());
    sheet.addEventListener('keydown',e=>{
      if(e.key==='Escape'&&!e.isComposing){e.preventDefault();e.stopPropagation();}
    });
    sheet.addEventListener('close',()=>{
      if(sheet===dialog&&sheet.isConnected&&!sheet.open&&isCurrent(state.uid,n)&&!ready)sheet.showModal();
    });
    sheet.querySelector('[data-exit]').onclick=async()=>{await auth.signOut();location.replace('/login/');};
    document.body.append(sheet);sheet.showModal();
    if(offline){form.onsubmit=e=>{e.preventDefault();location.reload();};return;}
    const nickname=form.elements.nickname,name=form.elements.fullName;
    if(state.confirmed)nickname.value=state.displayName;
    name.value=existing||'';
    (validId(nickname.value)?name:nickname).focus();
    form.onsubmit=async e=>{
      e.preventDefault();
      const uid=state.uid,user=auth.currentUser;
      if(!isCurrent(uid,n)||form.matches('[aria-busy]'))return;
      const displayName=clean(nickname.value),realName=clean(name.value);
      if(!validId(displayName)){
        feedback.textContent='站內 ID 請填 2 至 20 字，請避開 @、尖括號、反斜線和【】。';
        nickname.focus();return;
      }
      if(!validName(realName)){
        feedback.textContent='請填寫本名，請勿使用電子信箱或尖括號。';name.focus();return;
      }
      const submit=form.querySelector('[type=submit]');
      form.setAttribute('aria-busy','true');submit.disabled=true;feedback.textContent='正在儲存…';
      try{
        const stamp=firebase.firestore.FieldValue.serverTimestamp();
        const profile=db.collection('users').doc(uid),identity=db.collection('memberNames').doc(uid);
        await db.runTransaction(async tx=>{
          const [old,privateRow]=await Promise.all([tx.get(profile),tx.get(identity)]);
          if(!isCurrent(uid,n)||old.data()?.mustChangePassword)throw Error('changed');
          if(privateRow.exists&&privateRow.data()?.realName!==existing)throw Error('concurrent');
          const fields={email:user.email||'',displayName,displayNameConfirmed:true,updatedAt:stamp};
          if(old.exists)tx.update(profile,fields);
          else tx.set(profile,{...fields,createdAt:stamp,mustChangePassword:false});
          tx.set(identity,{realName,at:stamp});
        });
        // Reconnect pending listeners with the completed server-side profile.
        if(isCurrent(uid,n))location.reload();
      }catch(err){
        if(!isCurrent(uid,n))return;
        feedback.textContent=err.message==='concurrent'?'資料已在其他裝置更新，請重新整理。':'未能儲存，請確認連線及輸入內容後再試。';
        form.removeAttribute('aria-busy');submit.disabled=false;
      }
    };
  }
  async function check(){
    const state=window.BGCAccountCheck,uid=current;
    if(!uid||uid!==state?.uid||uid!==auth.currentUser?.uid||state.locked||
       ready===uid||role===null||checking||dialog||document.readyState==='loading')return;
    const n=generation;
    // Ordinary members never fetch a private name or wait for an enrollment prompt.
    if(!role||uid===admin)return publish(auth.currentUser,role);
    checking=true;
    try{
      const info=await db.collection('memberNames').doc(uid).get({source:'server'});
      if(!isCurrent(uid,n))return;
      const real=info.data()?.realName||'';
      if(state.confirmed&&validId(clean(state.displayName))&&validName(clean(real)))publish(auth.currentUser,true);
      else show(state,real,n);
    }catch{show(state,'',n,true);}
    finally{if(n===generation)checking=false;}
  }
  function setRole(value){
    if(role!==value){
      ++generation;checking=false;role=value;dismiss();
      if(ready)publish(null);
    }
    check();
  }
  window.addEventListener('bgc-account-checked',check);
  document.addEventListener('DOMContentLoaded',check,{once:true});
  auth.onAuthStateChanged(user=>{
    stopRole?.();stopRole=null;++generation;checking=false;dismiss();
    role=null;current=user&&!user.isAnonymous?user.uid:null;publish(null);
    if(!current)return;
    if(current===admin){setRole(true);return;}
    const uid=current;
    // A cached or locally edited role must never enable the pilot.
    stopRole=db.collection('clubRoles').doc(uid).onSnapshot({includeMetadataChanges:true},snap=>{
      if(current!==uid||auth.currentUser?.uid!==uid)return;
      if(snap.metadata.fromCache||snap.metadata.hasPendingWrites){
        if(role===true)setRole(null);
        return;
      }
      setRole(snap.data()?.active===true);
    },()=>{if(current===uid)setRole(false);});
  });
})();
