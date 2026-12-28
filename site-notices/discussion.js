// Both forum guides and Jekyll articles keep their original comments / XP source.
(function () {
  'use strict';
  if (window.BGCDiscussion) return;
  const maxMentions=3, pickers=new WeakMap();
  const enabled=uid=>window.BGCEnrollment?.staff(uid)===true;
  const watch=fn=>window.BGCEnrollment.watch(fn);
  const stamp=()=>firebase.firestore.FieldValue.serverTimestamp();
  const unique=values=>[...new Set(values)];
  const token=name=>'@【'+name+'】';
  const safeName=name=>typeof name==='string' && name.trim()!=='' && name.length<=20 && !/[\\@【】\r\n]/.test(name);
  const label=name=>safeName(name)?name:'社員';
  const el=(tag,cls,txt)=>{
    const node=document.createElement(tag);
    if(cls) node.className=cls;
    if(txt) node.textContent=txt;
    return node;
  };
  function button(cls,txt,action) {
    const b=el('button',cls,txt); b.type='button'; b.onclick=action; return b;
  }

  const ids=()=>import('/site-notices/ids.mjs?v=club19');
  const forumIds=async (db,authors)=>(await ids()).forumIds(db,authors);

  // Titles and IDs are text, never HTML provided by a post author.
  function authorLink(uid,name){
    const out=el('span');
    if(!enabled()||typeof uid!=='string'||!/^[a-zA-Z0-9_-]{1,128}$/.test(uid)){
      out.textContent=label(name);return out.innerHTML;
    }
    const a=el('a','club-member-link'),photo=el('night-author');
    photo.dataset.uid=uid;a.href='/cabin/?uid='+encodeURIComponent(uid);
    a.append(photo,el('span','club-member-id',label(name)));out.append(a);
    return out.innerHTML;
  }
  function likeMarkup(data,emoji=false){
    const names=Object.keys(data.likedBy||{}).filter(k=>/^[a-zA-Z0-9_-]{1,128}$/.test(k)&&data.likedBy[k]===true);
    const value=Number.isSafeInteger(data.likeCount)?data.likeCount:names.length;
    if(!enabled())return `<span class="guide-card-stat">${emoji?'👍 ':''}${value}</span>`;
    return `<button type="button" class="club-like-count" data-likers="${names.join(',')}" aria-haspopup="dialog" aria-label="查看按讚名單，${value} 人" title="查看按讚名單">${emoji?'👍 ':''}${value}</button>`;
  }
  const animated=()=>enabled()&&!matchMedia('(prefers-reduced-motion: reduce)').matches;
  function traceReply(card,form) {
    if(!animated()||!card.animate)return;
    const portrait=card.querySelector('.club-member-link night-author');
    if(!portrait)return;
    const box=card.getBoundingClientRect(),from=portrait.getBoundingClientRect(),to=form.getBoundingClientRect();
    const x=from.left-box.left,y=from.top-box.top+from.height/2;
    const end=to.left-box.left,base=to.top-box.top+14;
    const rail=Math.max(3,Math.min(x,end)*.44);
    if(from.width<1||end<6||base-y<20)return;
    const ns='http://www.w3.org/2000/svg',wire=document.createElementNS(ns,'svg');
    const line=document.createElementNS(ns,'path');
    wire.classList.add('club-reply-trace');
    wire.setAttribute('aria-hidden','true');
    wire.setAttribute('viewBox',[0,0,box.width,box.height].join(' '));
    wire.setAttribute('preserveAspectRatio','none');
    line.setAttribute('pathLength','1');
    line.setAttribute('d','M'+x+' '+y+' Q'+rail+' '+y+' '+rail+' '+(y+9)+' V'+(base-8)+
      ' Q'+rail+' '+base+' '+end+' '+base+' l-4 -4 m4 4 l-4 4');
    wire.append(line);card.append(wire);
    const ink=line.animate([{strokeDashoffset:'1'},{strokeDashoffset:'0',opacity:1,offset:.52},
      {strokeDashoffset:'0',opacity:1,offset:.76},{strokeDashoffset:'0',opacity:0}],
      {id:'reply-trace',duration:950,easing:'ease-out'});
    ink.finished.then(()=>wire.remove(),()=>wire.remove());
  }
  function spotlight(card){
    if(!animated()||card.classList.contains('club-removed'))return;
    card.querySelector('.club-fireflies')?.remove();
    const sparks=el('span','club-fireflies');sparks.setAttribute('aria-hidden','true');
    for(let i=0;i<6;i++)sparks.append(el('i'));
    card.append(sparks);
    setTimeout(()=>sparks.remove(),1900);
  }
  // A snapshot can rebuild every button. Only animate a change requested
  // here, never an existing like or another reader's count update.
  const touches=new Map();
  const likeKey=b=>location.pathname+location.search+'#'+(b.id||b.closest('.club-comment')?.id);
  function rememberLike(event){
    if(!animated())return;
    const b=event.currentTarget,key=likeKey(b);
    const touch={liked:b.getAttribute('aria-pressed')==='true',uid:firebase.auth().currentUser?.uid};
    touches.set(key,touch);
    setTimeout(()=>{if(touches.get(key)===touch)touches.delete(key);},8000);
  }
  function splitLike(like,data) {
    if(!like)return;
    if(like.nextElementSibling?.classList.contains('club-like-count'))like.nextElementSibling.remove();
    if(!enabled())return;
    like.textContent='👍';
    const liked=like.classList.contains('liked');
    like.title=liked?'收回讚':'按讚';
    like.setAttribute('aria-label',like.title);
    like.setAttribute('aria-pressed',String(liked));
    like.insertAdjacentHTML('afterend',likeMarkup(data));
    like.addEventListener('click',rememberLike);
    const key=likeKey(like),prior=touches.get(key);
    if(prior&&prior.liked!==liked&&prior.uid===firebase.auth().currentUser?.uid){
      touches.delete(key);
      if(!animated())return;
      const mark=el('span','club-stamp');mark.setAttribute('aria-hidden','true');
      if(liked){like.append(mark);setTimeout(()=>mark.remove(),700);}
      like.nextElementSibling.animate?.([{transform:'scale(1)'},{transform:'scale('+(liked?1.32:.84)+')'},{transform:'scale(1)'}],
        {duration:360,delay:liked?110:0,id:'like-count',easing:'ease-out'});
    }
  }

  // Discard private names after picking. Only the UID and the public nickname
  // can enter tags(), submitted text, activity excerpts and notice previews.
  // An ordinary member may have no role document. A documentId() "in" query
  // would reject the entire set when a requested document doesn't exist.
  let officers;
  async function activeOfficers(db,user) {
    if(officers?.user===user && officers.until>Date.now()) return officers.ids;
    const active=await db.collection('clubRoles').where('active','==',true).get({source:'server'});
    const ids=new Set(active.docs.map(row=>row.id));
    officers={user,ids,until:Date.now()+30000};
    return ids;
  }
  async function suggestions(db,user,query,current,staffOnly) {
    const term=query.trim(),admin=window.BGCMemberLabPolicy.ADMIN_UID;
    const prefix=(collection,field)=>db.collection(collection).orderBy(field)
      .startAt(term).endAt(term+'\uf8ff').limit(6).get({source:'server'});
    const optional=promise=>promise.catch(()=>null);
    const [aliases,personal,imported]=await Promise.all([
      prefix('users','displayName'),optional(prefix('memberNames','realName')),
      optional(prefix('pilotMemberPoints','realName'))
    ]);
    if(!current())return [];
    const matches=new Map(),names=new Map(),uids=new Set();
    for(const snap of [personal,imported]){
      for(const doc of snap?.docs||[]){
        const name=doc.data().realName;
        if(typeof name==='string'&&name.startsWith(term)&&!name.includes('@')&&!names.has(doc.id)){
          names.set(doc.id,name);
          uids.add(doc.id);
        }
      }
    }
    const nicknames=new Map(aliases.docs.map(doc=>[doc.id,doc.data().displayName]));
    // Fetch only profiles matched by a private name, never the whole directory.
    const missing=[...uids].filter(uid=>!nicknames.has(uid)&&uid!==admin).slice(0,6);
    if(missing.length){
      const people=await db.collection('users').where(firebase.firestore.FieldPath.documentId(),'in',missing)
        .get({source:'server'});
      if(!current())return [];
      for(const doc of people.docs)nicknames.set(doc.id,doc.data().displayName);
    }
    for(const uid of new Set([...uids,...nicknames.keys()])){
      const name=nicknames.get(uid);
      if(uid===admin||uid===user.uid||!safeName(name)||name==='管理員')continue;
      matches.set(uid,{uid,name,real:names.get(uid)});
    }
    if(staffOnly && matches.size){
      const allowed=await activeOfficers(db,user);
      if(!current())return [];
      for(const uid of matches.keys())if(!allowed.has(uid))matches.delete(uid);
    }
    const exact=p=>Number(p.name===term||p.real===term);
    return [...matches.values()].sort((a,b)=>exact(b)-exact(a)).slice(0,6);
  }

  function picker(input,db,user,initial={},rich=null,staffOnly=false) {
    pickers.get(input)?.remove();
    if(!input || !user || user.isAnonymous || !enabled(user.uid)) return;
    const box=el('div','club-mention-tools');
    const help=el('small',null,staffOnly?'輸入 @ 加幹部的站內 ID 或本名，最多標記 3 人。送出後只顯示站內 ID。':'輸入 @ 加站內 ID 或本名，從清單選取，最多 3 人。送出後只顯示站內 ID。');
    const search=el('div','club-mention-options');
    const note=el('small','club-mention-hint');
    note.setAttribute('role','status');
    const text=()=>rich?input.textContent:input.value;
    const insert=(value,start,end)=>{
      if(rich)return rich.insert(value,start,end);
      input.focus();
      input.setRangeText(value,start??input.selectionStart,end??input.selectionEnd,'end');
      input.dispatchEvent(new Event('input',{bubbles:true}));
    };
    const add=button('club-mention-add','@ 標記',()=>{
      if(input.disabled || input.readOnly) return;
      insert('@');
    });
    search.hidden=true;
    box.append(add,help,note,search);
    input.after(box);
    let selected=new Map(Object.entries(initial)),version=0,timer,composing=false,active=-1;
    const listener=new AbortController(),opt={signal:listener.signal};
    const valid=()=>!listener.signal.aborted && enabled(user.uid) && box.isConnected;
    function close() {
      clearTimeout(timer);version++;
      search.hidden=true;search.replaceChildren();active=-1;note.textContent='';
    }
    function retained() {
      return Object.fromEntries([...selected].filter(([,name])=>text().includes(token(name))));
    }
    function query() {
      if(!rich && input.selectionStart!==input.selectionEnd) return null;
      const before=rich?rich.beforeCaret():input.value.slice(0,input.selectionStart);
      if(before==null)return null;
      const m=/@([^@【】\r\n]{0,20})$/.exec(before);
      return m && {start:m.index,end:before.length,term:m[1]};
    }
    function choose(member,q) {
      if (!valid() || query()?.start!==q.start || query()?.end!==q.end) return close();
      const names=retained();
      if(!(member.uid in names) && Object.keys(names).length>=maxMentions) {
        close();note.textContent='最多可標記 3 人，請先移除一個標記。';return;
      }
      if(Object.entries(names).some(([id,name])=>id!==member.uid&&name===member.name)){
        close();note.textContent='這則留言已標記相同 ID 的另一位社員。';return;
      }
      const replacement=token(member.name)+' ';
      if(input.maxLength>0 && input.value.length+replacement.length-(q.end-q.start)>input.maxLength) {
        close();note.textContent='字數不足，請先縮短內容。';return;
      }
      selected.set(member.uid,member.name);
      insert(replacement,q.start,q.end);
      close();
      // Only describe the inserted range. Keep the editor text and identity private.
      input.dispatchEvent(new CustomEvent('bgc-mention-inserted',{
        bubbles:true,detail:{start:q.start+2,length:member.name.length}
      }));
    }
    function highlight(i) {
      const n=search.children.length;
      active=(i+n)%n;
      [...search.children].forEach((btn,j)=>btn.classList.toggle('is-current',j===active));
    }
    function lookup() {
      close();
      selected=new Map(Object.entries(retained()));
      if(composing || !valid()) return;
      const q=query();
      if(!q || !q.term.trim()) return;
      const current=version;
      timer=setTimeout(async()=>{
        try {
          const latest=()=>valid() && current===version && query()?.term===q.term;
          const found=await suggestions(db,user,q.term,latest,staffOnly);
          if(!latest())return;
          for (const p of found) {
            const suffix=p.real&&p.real!==p.name?'（'+p.real+'）':'';
            const item=button('', '@'+p.name+suffix,()=>choose(p,q));
            item.onmousedown=e=>e.preventDefault();
            search.append(item);
          }
          search.hidden=!found.length;
          if(found.length) highlight(0);
          note.textContent=found.length?'':'找不到符合的站內 ID 或本名。';
        } catch {
          if(valid() && current===version) note.textContent='暫時無法查詢社員，請稍後再試。';
        }
      },240);
    }
    input.addEventListener('compositionstart',()=>{composing=true;close();},opt);
    input.addEventListener('compositionend',()=>{composing=false;lookup();},opt);
    input.addEventListener('input',lookup,opt);
    input.addEventListener('click',lookup,opt);
    input.addEventListener('keydown',e=>{
      if(e.isComposing || composing || e.keyCode===229) return;
      if(e.key==='Escape' && !search.hidden){e.preventDefault();e.stopPropagation();close();return;}
      if(search.hidden) return;
      if (e.key==='ArrowUp' || e.key==='ArrowDown') {
        e.preventDefault();highlight(active+(e.key==='ArrowUp'?-1:1));
      } else if (e.key==='Enter' && !e.shiftKey) {
        e.preventDefault();search.children[active]?.click();
      }
    },opt);
    function blur(e) {
      if (!box.contains(e.relatedTarget) && e.relatedTarget!==input) setTimeout(()=>{
        if(!box.contains(document.activeElement) && document.activeElement!==input) close();
      },150);
    }
    input.addEventListener('blur',blur,opt);box.addEventListener('focusout',blur,opt);
    const handle={read:retained,reset(){close();selected.clear();},remove(){
      listener.abort();close();box.remove();pickers.delete(input);
    }};
    window.addEventListener('bgc-community-change',()=>{if(!enabled(user.uid))handle.remove();},opt);
    pickers.set(input,handle);
    return handle;
  }
  function tags(input) {return pickers.get(input)?.read() || {};}
  function markText(root,mentions) {
    const names=new Set(Object.values(mentions||{}).filter(safeName));
    if(!root || !names.size) return;
    const nodes=[],walk=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);
    while(walk.nextNode()) nodes.push(walk.currentNode);
    for (const node of nodes) {
      if(node.parentElement.closest('a,code,pre,.club-tag')) continue;
      const parts=node.data.split(/(@【[^【】\n]{1,20}】)/g);
      if(parts.length>1) node.replaceWith(...parts.map(part=>
        part.startsWith('@【') && names.has(part.slice(2,-1))
          ? (enabled()?el('span','club-tag',part.slice(2,-1)):part.slice(2,-1)) : part));
    }
  }
  function addresses(mentions,threadUids=[],author=firebase.auth().currentUser?.uid) {
    return {mentions,notifyUids:unique([...threadUids,...Object.keys(mentions)]).filter(uid=>uid!==author)};
  }
  function guideTags(input,old={},published=false) {
    if(!enabled())return {};
    const mentions=tags(input);
    if(!Object.keys(mentions).length && !old.mentions) return {};
    const data=addresses(mentions,[],old.authorUid);
    if(published && data.notifyUids.length && !old.noticeAt) data.noticeAt=stamp();
    return data;
  }
  function commentTags(input,old={}) {
    if(!enabled())return {};
    const mentions=tags(input);
    if(!Object.keys(mentions).length && !old.mentions) return {};
    return addresses(mentions,old.threadUids);
  }

  // Keep the document identity, timestamp and thread links. Erase the text
  // and notification recipients in the same write, including on older posts.
  const removed=data=>!!data&&Object.hasOwn(data,'deletedAt');
  function removeComment(ref) {
    const drop=firebase.firestore.FieldValue.delete();
    return ref.update({content:'',mentions:drop,notifyUids:drop,deletedAt:stamp(),updatedAt:stamp()});
  }
  // A fresh reply and its thread roster are one atomic update. On contention,
  // Firestore reruns the read, so a simultaneous participant is never lost.
  async function post(db,user,displayName,postPath,input,parent=null,{scope=db,totals,onCreated}={}) {
    const content=input.value.trim(), uid=user?.uid, mentions=tags(input);
    if(!uid || user.isAnonymous || firebase.auth().currentUser?.uid!==uid) throw Error('signed-out');
    if(!displayName || !content || content.length>500) throw Error('invalid');
    const comments=scope.collection('comments'), ref=comments.doc();
    // The roster, comment and lightweight archive count share one commit.
    const count=writer=>{
      if(totals)writer.set(totals,{last:ref.id,comments:firebase.firestore.FieldValue.increment(1)},{merge:true});
    };
    const data={postPath,uid,displayName,content,createdAt:stamp(),updatedAt:stamp(),likedBy:{},likeCount:0};
    if(!parent && !totals) {
      await ref.set({...data,...commentTags(input)});
    } else if(!parent) {
      const batch=db.batch();
      batch.set(ref,{...data,...commentTags(input)});
      count(batch);
      await batch.commit();
    } else {
      if(!enabled(uid))throw Error('restricted');
      const target=comments.doc(parent.id),threadId=parent.data.threadId || parent.id;
      const thread=scope.collection('webThreads').doc(threadId);
      await db.runTransaction(async tx=>{
        const original=(await tx.get(target)).data();
        if(!original || removed(original) || original.postPath!==postPath || original.uid!==parent.data.uid ||
          (original.threadId || parent.id)!==threadId) throw Error('missing');
        const prev=(await tx.get(thread)).data();
        if(prev && prev.postPath!==postPath) throw Error('missing');
        const members=unique([...(prev?.members || []),original.uid,uid]);
        const threadUids=members.filter(id=>id!==uid);
        if(!enabled(uid)) throw Error('signed-out');
        count(tx);
        tx.set(thread,{postPath,members,last:ref.id,at:stamp()});
        tx.set(ref,{...data,threadId,replyTo:parent.id,replyToUid:original.uid,threadUids,
          ...addresses(mentions,threadUids)});
      });
    }
    onCreated?.();
    return ref.id;
  }

  // One visual level for all replies, regardless of the direct addressee.
  // Keep the original root order and use time order within each conversation.
  function arrange(rows) {
    const indexed=new Map(rows.map(row=>[row.id,row])),groups=new Map(),roots=new Map();
    function rootOf(row){
      if(row.data.threadId)return row.data.threadId;
      // Backward compatibility for a reply without a recorded root.
      const trail=new Set();
      let target=row.id;
      while(indexed.get(target)?.data.replyTo&&!trail.has(target)){
        const data=indexed.get(target).data;
        if(roots.has(target)){target=roots.get(target);break;}
        trail.add(target);
        if(data.threadId){target=data.threadId;break;}
        target=data.replyTo;
      }
      for(const id of trail)roots.set(id,target);
      return target;
    }
    for(const row of rows){
      if(!row.data.replyTo)continue;
      const root=rootOf(row);
      if(!groups.has(root))groups.set(root,[]);
      groups.get(root).push({...row,depth:1,parent:indexed.get(row.data.replyTo)});
    }
    const time=row=>row.data.createdAt?.toMillis?.()??Infinity;
    const result=[];
    function append(root){
      const group=groups.get(root);
      if(!group)return;
      group.sort((a,b)=>time(a)-time(b)||a.id.localeCompare(b.id));
      for(const reply of group)result.push(reply);
      groups.delete(root);
    }
    for(const row of rows){
      if(row.data.replyTo)continue;
      result.push({...row,depth:0});append(row.id);
    }
    // A deleted root does not delete or split the surviving discussion.
    for(const id of groups.keys())append(id);
    return result;
  }

  const destinations=new WeakMap();
  function locate(card){
    const visit=destinations.get(card);
    if(!visit||!card.isConnected)return false;
    visit();return true;
  }
  function controller(db,postPath,identity,discussion) {
    let open=null,byId=new Map(),highlighted='',focus=null,lastHash='',stopVisit;
    const drafts=new Map();
    function reset() {
      open?.picker?.remove();open?.form.remove();open=null;byId.clear();
      stopVisit?.();drafts.clear();highlighted=lastHash='';focus=null;
    }
    function item(id) {return byId.get(id)?.data;}
    function cancel(keep=false) {
      if(!open) return;
      const {id,form,picker:binding,input}=open;
      if(keep && input.value)drafts.set(id,{body:input.value,mentions:tags(input)});
      else drafts.delete(id);
      form.parentNode?.querySelector('.club-reply-trace')?.remove();
      binding?.remove();form.remove();open=null;
      document.getElementById('comment-'+id)?.querySelector('.club-reply')?.setAttribute('aria-expanded','false');
    }
    function answer(row,card,toggle) {
      if(!enabled()||open?.busy) return;
      if(open?.id===row.id) {cancel(true);return;}
      cancel(true);
      const {user,displayName}=identity();
      if(!user || !displayName) {
        toggle.textContent='請先登入並設定社員 ID';
        return;
      }
      const draft=drafts.get(row.id);
      const form=el('div','club-reply-form'),title=el('strong',null,'↳ 回覆 '+label(row.data.displayName));
      const input=el('textarea'), controls=el('div','club-reply-actions'), msg=el('small');
      input.maxLength=500;input.rows=2;input.placeholder='寫下回覆…';
      input.setAttribute('aria-label',title.textContent);
      msg.setAttribute('role','status');
      const back=button('club-quiet','取消',()=>{cancel();toggle.focus();});
      const send=button('club-send','送出回覆',async()=>{
        if(!input.value.trim()){ msg.textContent='請輸入回覆內容。';input.focus();return; }
        const target=open;
        target.busy=send.disabled=back.disabled=input.readOnly=true;
        msg.textContent='送出中…';
        try {
          const id=await post(db,user,displayName,postPath,input,row,discussion);
          if(open!==target) return;
          cancel();pointTo(id,true);
        } catch (err) {
          if(open!==target) return;
          msg.textContent=err.message==='missing'?'原留言已被刪除，請複製內容後取消回覆。':
            err.code==='permission-denied'?'無法送出，請確認標記的社員 ID 及帳號權限。':'回覆未送出，請檢查網路後重試。';
          target.busy=send.disabled=back.disabled=input.readOnly=false;
        }
      });
      controls.append(msg,back,send);form.append(title,input,controls);
      card.append(form);toggle.setAttribute('aria-expanded','true');
      input.value=draft?.body||'';
      open={id:row.id,form,input,picker:picker(input,db,user,draft?.mentions,null,!!discussion?.totals)};
      input.focus();
      traceReply(card,form);
    }
    function pointTo(id,local=false) {
      if(!id||!byId.has(id))return;
      stopVisit?.();
      highlighted=id;
      const html=document.documentElement;
      let frame,veil,timer;
      const cancel=stopVisit=()=>{
        cancelAnimationFrame(frame);veil?.disconnect();clearTimeout(timer);
        if(stopVisit===cancel)stopVisit=null;
      };
      // The conversation and the login cover finish independently. Resolve
      // the current card after both are ready, even if a snapshot replaced it.
      function show(){
        if(html.hasAttribute('data-watchfire'))return;
        veil?.disconnect();
        frame=requestAnimationFrame(()=>{
          const node=document.getElementById('comment-'+id);
          if(!node||!byId.has(id)){cancel();return;}
          for(const old of document.querySelectorAll('.club-comment-target')){
            old.classList.remove('club-comment-target');old.querySelector('.club-fireflies')?.remove();
          }
          node.classList.add('club-comment-target');
          const box=node.getBoundingClientRect(),tall=box.height>innerHeight*.75;
          const drift=!local&&animated()&&Math.abs(box.top-innerHeight/2)<innerHeight*1.5;
          node.focus({preventScroll:true});
          node.scrollIntoView({block:tall?'start':'center',behavior:drift?'smooth':'instant'});
          if(local){cancel();return;}
          clearTimeout(timer);
          timer=setTimeout(()=>{
            const current=document.getElementById('comment-'+id);
            if(current&&highlighted===id)spotlight(current);
            cancel();
          },drift?310:0);
        });
      }
      if(html.hasAttribute('data-watchfire')){
        veil=new MutationObserver(show);
        veil.observe(html,{attributes:true,attributeFilter:['data-watchfire']});
        timer=setTimeout(cancel,30000);
      }else show();
    }
    function beforeRender() {
      if(!open)return;
      focus=open.input===document.activeElement?[open.input.selectionStart,open.input.selectionEnd]:null;
    }
    function afterRender(list,rows) {
      byId=new Map(rows.map(row=>[row.id,row]));
      const cards=list.querySelectorAll('.firebase-comment-item, .post-comment-card');
      cards.forEach((card,i)=>{
        const row=rows[i];
        if(!row)return;
        const {data,parent,depth,id}=row;
        card.id='comment-'+id;card.tabIndex=-1;
        card.classList.add('club-comment');
        destinations.set(card,()=>{lastHash=location.hash;pointTo(id);});
        if(id===highlighted)card.classList.add('club-comment-target');
        if(removed(data)){
          card.classList.add('club-removed');
          if(depth && enabled())card.classList.add('club-nested');
          card.textContent='該留言已被作者刪除';
          return;
        }
        const body=card.querySelector('.firebase-comment-content, .post-comment-content');
        markText(body,data.mentions);
        if(!enabled())return;
        if(depth) {
          card.classList.add('club-nested');
          const target=parent&&!removed(parent.data)?button('club-parent','↳ 回覆 '+label(parent.data.displayName),()=>pointTo(parent.id,true)):
            el('small','club-parent','↳ 原留言已刪除');
          body.before(target);
        }
        const toggle=button('club-reply','↳ 回覆',()=>answer(row,card,toggle));
        toggle.setAttribute('aria-label','回覆 '+label(data.displayName));
        toggle.setAttribute('aria-expanded',String(open?.id===id));
        const like=card.querySelector('.firebase-like-btn, .post-comment-like-btn');
        splitLike(like,data);
        like.nextElementSibling.after(toggle);
        if(open?.id===id)card.append(open.form);
      });
      if(open && (!byId.has(open.id)||removed(item(open.id)))) {
        list.append(open.form);
        open.form.querySelector('small[role=status]').textContent='原留言已被刪除，請複製內容後取消回覆。';
        open.form.querySelector('.club-send').disabled=true;
      }
      if(focus && open){
        open.input.focus({preventScroll:true});open.input.setSelectionRange(...focus);
      }
      focus=null;
      const match=/^#comment-([a-zA-Z0-9_-]+)$/.exec(location.hash);
      if(match&&lastHash!==location.hash&&byId.has(match[1])){
        lastHash=location.hash;pointTo(match[1]);
      }
    }
    return {beforeRender,afterRender,reset,item};
  }
  window.addEventListener?.('hashchange',()=>{
    if(/^#comment-[a-zA-Z0-9_-]+$/.test(location.hash))locate(document.getElementById(location.hash.slice(1)));
  });
  window.BGCDiscussion={watch,enabled,ids,forumIds,removed,removeComment,authorLink,likeMarkup,splitLike,picker,tags,guideTags,commentTags,post,arrange,controller,markText,spotlight,locate};
})();
