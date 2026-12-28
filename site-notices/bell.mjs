import {newsScope} from '../news/discussion.mjs?v=eng1';
import {seatTesters} from '../meetings/config.mjs';
import {mountPhone} from '../pwa-test/phone.mjs?v=glow1';

const LIMIT=5;
const fmt=new Intl.DateTimeFormat('zh-TW',{timeZone:'Asia/Taipei',month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',hour12:false});
const element=(tag,cls,text)=>{
  const n=document.createElement(tag);
  if(cls)n.className=cls;
  if(text)n.textContent=text;
  return n;
};
export {threadLink} from './articles.mjs?v=eng1';
import {articleInfo,guideMeta,showCover,threadLink,validId} from './articles.mjs?v=eng1';
const plain=text=>String(text||'').replace(/@【([^【】]+)】/g,'$1').replace(/\s+/g,' ').trim().slice(0,96);
export function toNotice(source,id,d,uid) {
  if(!validId(id))return null;
  const key=source+':'+id;
  if(source==='f')return {key,forumId:id,at:d.at,authorUid:d.authorUid,kind:'社員 在社員論壇發表了文章',
    mark:'◆',title:d.title,href:'/guides/post/?id='+id};
  if(source==='b'){
    const meta={key,id,at:d.at,mark:'◆',title:d.title,body:d.body};
    if(d.kind){
      if(!validId(d.sid))return null;
      if(d.kind==='meeting-seat')return {...meta,kind:'例會選位',href:'/meetings/?id='+d.sid};
      if(!/^[A-Za-z0-9]{20}$/.test(d.sid))return null;
      if(d.kind==='meeting-registration')return {...meta,kind:'例會報名',href:'/registrations/?id='+d.sid};
      return null;
    }
    return {...meta,kind:'官方廣播',postPath:d.target||null};
  }
  if(Object.hasOwn(d,'deletedAt')||!d.notifyUids?.includes(uid))return null;
  if(source==='g')return d.status==='published' && d.authorUid!==uid ? {
    key,article:guideMeta(id,d),at:d.noticeAt,authorUid:d.authorUid,kind:'社員 在文章中標記了你',mark:'@',title:d.title,
    href:'/guides/post/?id='+id
  }:null;
  if ((source==='n') !== /^news:[a-zA-Z0-9]{20}$/.test(d.postPath)) return null;
  const href=threadLink(d.postPath,id);
  if(!href || d.uid===uid)return null;
  const tag=Object.hasOwn(d.mentions||{},uid),direct=d.replyToUid===uid;
  return {key,href,postPath:d.postPath,at:d.createdAt,mark:tag?'@':'↳',title:plain(d.content),
    authorUid:d.uid,kind:'社員'+(tag?' 在留言中標記了你':direct?' 回覆了你的留言':' 回覆了你參與的討論')};
}
export function newest(sources) {
  const posts=new Set((sources.get('f')||[]).map(item=>item?.href));
  return [...sources.values()].flat().filter(v=>v?.at?.toDate&&!(v.key?.startsWith('g:')&&posts.has(v.href)))
    .sort((a,b)=>b.at.seconds-a.at.seconds || b.at.nanoseconds-a.at.nanoseconds || b.key.localeCompare(a.key))
    .slice(0,LIMIT);
}
// Opening the list dismisses the dot. Only opening an individual item changes its colour.
export const newer=(at,prior)=>!!at&&(!prior||at.seconds>prior.seconds||
  (at.seconds===prior.seconds&&at.nanoseconds>prior.nanoseconds));
export function addSeen(seen,key) {
  return [...new Set([key,...seen.filter(k=>typeof k==='string')])].slice(0,100);
}

export function mountBell(db,user,staff) {
  if(!user?.uid || !window.BGCEnrollment?.ready(user.uid))return ()=>{};
  const uid=user.uid, owner=db.collection('webNoticeReads').doc(uid);
  const chat=db.collection('pilotOfficialChats').doc(uid);
  const lookup=articleInfo(db);
  const news=staff&&window.BGCEnrollment.newsActivity?.(uid);
  const streams=new Map(), errors=new Set(), stops=[];
  let seen=null, live=true, details=null, busy=false, visit=0;
  const current=()=>live && firebase.auth().currentUser?.uid===uid;
  const button=element('button','club-bell');button.type='button';button.title='站內通知';
  button.setAttribute('aria-controls','club-alerts');button.setAttribute('aria-expanded','false');
  button.setAttribute('aria-label','站內通知');
  button.innerHTML=`<svg width="34" height="34" viewBox="0 0 40 40" aria-hidden="true">
    <defs><linearGradient id="club-bell-paper" x2=".3" y2="1"><stop stop-color="#fff0cd"/><stop offset="1" stop-color="#ebbc86"/></linearGradient></defs>
    <rect x="1" y="1" width="38" height="38" rx="10" fill="url(#club-bell-paper)" stroke="#63321c" stroke-width="2"/>
    <rect x="4.1" y="4.1" width="31.8" height="31.8" rx="7" fill="none" stroke="#b77946" stroke-dasharray="2 2"/>
    <g class="bell-glyph" style="transform-origin:20px 9px"><g fill="#60321b"><circle cx="20" cy="9.4" r="2"/><circle cx="20" cy="28" r="3.3"/>
      <path d="M9 26Q13 23 13 17a7 7 0 0 1 14 0Q27 23 31 26v1H9z" stroke="#60321b" stroke-width="1.6" stroke-linejoin="round"/></g>
    <g transform="rotate(-12 20 19)"><rect x="16" y="15" width="8" height="8" rx="1.7" fill="#ffe2a6"/>
    <path d="M18 17h.01M20 19h.01M22 21h.01" stroke="#57301c" stroke-width="1.6" stroke-linecap="round"/></g></g>
  </svg><span hidden aria-hidden="true"></span>`;
  const dot=button.querySelector('span');
  const glyph=button.querySelector('.bell-glyph');
  function chime(){
    if(!staff||dot.hidden||document.hidden||!button.isConnected||!glyph.animate||
      matchMedia('(prefers-reduced-motion: reduce)').matches)return;
    for(const el of [glyph,dot])for(const a of el.getAnimations())if(a.id==='notice-chime')a.cancel();
    glyph.animate([0,-18,16,-10,8,0].map(degrees=>({transform:'rotate('+degrees+'deg)'})),
      {id:'notice-chime',duration:650,easing:'ease-in-out'});
    dot.animate([{transform:'scale(.45)'},{transform:'scale(1.3)'},{transform:'scale(1)'}],
      {id:'notice-chime',duration:440,easing:'ease-out'});
  }
  const panel=element('section','club-alerts');
  panel.id='club-alerts';panel.hidden=true;panel.setAttribute('aria-label','站內通知');
  const heading=element('header'),label=element('strong','','通知'),summary=element('small');
  const closeButton=element('button','club-alert-close','×');
  closeButton.type='button';closeButton.setAttribute('aria-label','關閉通知清單');
  heading.append(label,summary,closeButton);
  const list=element('div','club-alert-list'),status=element('p','club-alert-status'),settings=element('footer');
  status.setAttribute('role','status');
  panel.append(heading,list,status,settings);document.body.append(panel);
  // Only a new thread event may surface here. A fresh session, a receipt or
  // reopening a page should never replay the existing bell history.
  let peek,peekTimer;
  function clearPeek(){
    clearTimeout(peekTimer);peek?.remove();peek=null;
  }
  function replyPeek(item){
    if(!staff||!current()||!document.hasFocus()||document.hidden||!button.isConnected||
       !/^[cn]:/.test(item.key)||document.querySelector('dialog[open],html[data-watchfire]'))return;
    if(peek?.contains(document.activeElement))return;
    clearPeek();
    const hint=peek=element('aside','club-reply-peek');
    hint.setAttribute('aria-label','新留言通知');hint.dataset.notice=item.key;
    const show=element('button'),hide=element('button',null,'×');
    show.type=hide.type='button';hide.setAttribute('aria-label','關閉留言提示');
    const label=element('span',null,item.kind.replace(/^社員 /,'有人'));
    label.setAttribute('role','status');
    show.append(element('b',null,item.mark),label,element('span',null,'›'));
    hide.onclick=()=>{clearPeek();button.focus({preventScroll:true});};
    show.onclick=()=>{clearPeek();openItem(item);};
    const pause=()=>clearTimeout(peekTimer);
    const expire=()=>{pause();peekTimer=setTimeout(()=>{if(peek===hint&&!hint.contains(document.activeElement))clearPeek();},5500);};
    hint.onpointerenter=pause;hint.onpointerleave=expire;
    hint.addEventListener('focusin',pause);
    hint.addEventListener('focusout',expire);
    hint.append(show,hide);document.body.append(hint);place();expire();
  }
  function place() {
    if(panel.hidden&&!peek)return;
    const box=button.getBoundingClientRect();
    const y=Math.max(8,Math.min(box.bottom+8,innerHeight-110));
    if(peek){
      peek.style.top='max(env(safe-area-inset-top),'+y+'px)';
      peek.style.right=Math.max(8,Math.min(innerWidth-box.right,innerWidth-peek.offsetWidth-8))+'px';
    }
    if(panel.hidden)return;
    panel.style.top=y+'px';
    panel.style.right=Math.max(8,Math.min(innerWidth-box.right,innerWidth-panel.offsetWidth-8))+'px';
    panel.style.maxHeight=Math.max(90,innerHeight-y-10)+'px';
  }
  function close(focus=false) {
    launchId='';panel.hidden=true;button.setAttribute('aria-expanded','false');details=null;visit++;busy=false;
    list.replaceChildren();status.textContent='';
    if(focus)button.focus({preventScroll:true});
  }
  let launchId='';
  function remount() {
    clearPeek();
    const sameLaunch=launchId&&!panel.hidden&&location.pathname==='/pwa-test/';
    if(!sameLaunch)close();
    const bar=document.querySelector('#_navbar .nav-btn-bar');
    if(bar)bar.append(button);
    if(sameLaunch)place();
  }
  remount();
  const stopPhone=mountPhone({db,user,staff,tester:Object.hasOwn(seatTesters,uid),settings,closeList:close});
  let openedAt=null;
  function acknowledge(at){
    if(!newer(at,openedAt))return;
    openedAt=at;
    owner.set({openedAt:at},{merge:true}).catch(()=>{
      if(current()&&openedAt===at)status.textContent='本次已關閉紅點，暫時無法同步到其他裝置。';
    });
  }
  function redraw() {
    if(!current())return;
    const rows=newest(streams);
    const count=seen?rows.filter(item=>!seen.has(item.key)).length:0;
    if(!panel.hidden&&!details&&!document.hidden&&seen)acknowledge(rows[0]?.at);
    dot.hidden=!count||!rows.some(item=>!seen.has(item.key)&&newer(item.at,openedAt));
    if(peek&&(dot.hidden||seen?.has(peek.dataset.notice)||!rows.some(item=>item.key===peek.dataset.notice)))clearPeek();
    button.setAttribute('aria-label',count?'站內通知，有 '+count+' 則未讀':'站內通知');
    if(panel.hidden || details)return;
    summary.textContent=count?count+' 則未讀':'最近 5 則';
    const focus=list.contains(document.activeElement)?document.activeElement.dataset.key:null;
    list.replaceChildren();
    const loading=seen===null || streams.size<(news?5:staff?4:1);
    if(!rows.length || seen===null) {
      list.append(element('p','club-alert-empty',loading?'正在讀取通知…':errors.size?'暫時無法顯示全部通知。':'目前沒有新通知。'));
    } else {
      const ids=rows.some(r=>r.authorUid)?import('./ids.mjs?v=club19')
        .then(mod=>mod.forumIds(db,rows.map(item=>item.authorUid))).catch(()=>new Map()):null;
      for (const item of rows) {
        const row=element('button','club-alert-item');
        row.type='button';row.dataset.key=item.key;
        const read=seen.has(item.key);
        row.classList.toggle('is-read',read);
        if(item.id===launchId)row.classList.add('from-phone');
        const glyph=element('i','club-notice-thumb');
        glyph.setAttribute('aria-hidden','true');
        const icon=element('span');
        const symbol=item.mark==='◆'?'M3 6h18v12H3zM3 6l9 7 9-7':item.mark==='@'?'':'M4 4h16v13H10l-5 4v-4H3V4zM7 9h9M7 12h6';
        if(symbol)icon.innerHTML='<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linejoin="round" stroke-linecap="round" stroke-width="1.9"><path d="'+symbol+'"/></svg>';
        else icon.textContent='@';
        glyph.append(icon);
        const copy=element('span','club-notice-text'), title=element('b',null,item.kind);
        const date=item.at.toDate(),time=element('time',null,fmt.format(date));
        time.dateTime=date.toISOString();
        copy.append(title,element('span',null,item.title));
        if(item.body)copy.append(element('span','club-alert-excerpt',plain(item.body)));
        copy.append(time);
        row.append(glyph,copy);row.title=read?'已讀':'未讀';
        let byline=item.kind,subject='';
        const update=meta=>{
          if(meta) {
            showCover(glyph,meta.cover);
            if(item.postPath)subject=' · '+meta.title;
          }
          title.textContent=byline+subject;
          row.setAttribute('aria-label',row.title+'，'+title.textContent+'，'+item.title+'，'+time.textContent);
        };
        update(item.article);
        if(item.authorUid)ids?.then(names=>{
          if(!current()||!row.isConnected)return;
          byline=(names.get(item.authorUid)||'社員')+item.kind.slice(2);update();
        });
        if(item.forumId)lookup('guide:'+item.forumId).then(meta=>{
          if(!current()||!row.isConnected||!meta)return;
          item.title=meta.title;copy.children[1].textContent=item.title;update(meta);
        });
        if(item.postPath)lookup(item.postPath).then(meta=>{if(current() && row.isConnected)update(meta);});
        if(staff&&!read)row.classList.add('has-wax');
        row.onclick=()=>openItem(item,glyph);
        list.append(row);
        if(focus===item.key)row.focus({preventScroll:true});
      }
    }
    if(!busy) status.textContent=errors.size?'部分通知尚未同步，請確認網路後再重新整理。':'';
    place();
  }
  // A read receipt can repaint all rows. Keep the click effect independent
  // from it and never wait for an animation before opening the destination.
  function breakSeal(glyph){
    if(!staff||!glyph?.isConnected||matchMedia('(prefers-reduced-motion: reduce)').matches)return;
    const at=glyph.getBoundingClientRect(),box=panel.getBoundingClientRect();
    const wax=element('i','club-broken-wax');
    glyph.classList.add('opening-seal');
    wax.setAttribute('aria-hidden','true');
    wax.style.top=(at.top-box.top+panel.scrollTop-6)+'px';
    wax.style.left=(at.right-box.left-13)+'px';
    wax.append(element('i'),element('i'));
    panel.append(wax);
    setTimeout(()=>{wax.remove();glyph.classList.remove('opening-seal');},510);
  }
  async function openItem(item,glyph) {
    if(busy || !current())return;
    if(!seen.has(item.key))breakSeal(glyph);
    const view=++visit;
    busy=true;status.textContent='正在開啟…';
    try {
      let message,href=item.href;
      if((item.id||item.forumId||href?.startsWith('/guides/post/'))&&href&&location.pathname.startsWith('/pwa-test/'))href='/pwa-test'+href;
      if(item.id&&item.postPath)href=(await articleInfo(db)(item.postPath))?.href;
      // Only historic broadcasts need a conversation lookup.
      if(item.id && typeof item.body!=='string' && !href) {
        const row=await chat.collection('messages').doc(item.id).get({source:'server'});
        message=row.data();
        if(!row.exists || message.senderMode!=='official')throw Error('missing');
      }
      if(!current() || view!==visit)return;
      if(!seen.has(item.key)) {
        await db.runTransaction(async tx=>{
          const row=await tx.get(owner);
          if(!current() || view!==visit)throw Error('changed');
          const old=row.data()?.seen || [];
          if(!old.includes(item.key)) tx.set(owner,{seen:addSeen(old,item.key)},{merge:true});
        });
      }
      if(!current() || view!==visit)return;
      seen.add(item.key);status.textContent='';redraw();
      if(href) {
        // A full navigate also remounts asynchronous comments for same-page links.
        const url=new URL(href,location.origin);
        if(location.pathname===url.pathname && new URLSearchParams(location.search).get('id')===url.searchParams.get('id') && url.hash) {
          const node=document.getElementById(url.hash.slice(1));
          if(node){
            close();history.replaceState(history.state,'',location.pathname+location.search+url.hash);
            if(window.BGCDiscussion?.locate?.(node))return;
            document.querySelector('.club-comment-target')?.classList.remove('club-comment-target');
            node.classList.add('club-comment-target');node.scrollIntoView({block:'center'});node.focus({preventScroll:true});
            window.BGCDiscussion?.spotlight?.(node);
            return;
          }
        }
        close();location.assign(url.href);return;
      }
      details=item.key;summary.textContent='官方廣播';
      const back=element('button','club-alert-back','← 返回通知');
      back.type='button';
      back.onclick=()=>{details=null;redraw();[...list.children].find(row=>row.dataset.key===item.key)?.focus();};
      const copy=element('article'), text=message?.text||'';
      if(item.postPath)status.textContent='推廣文章目前無法閱讀，仍可查看通知內容。';
      copy.append(element('strong','',item.title),element('p','',item.body??(text.startsWith(item.title+'\n')?text.slice(item.title.length+1):text)));
      list.replaceChildren(back,copy);back.focus();place();
    } catch {
      if(current() && view===visit){
        if(panel.hidden)button.click();
        status.textContent='開啟失敗，請確認網路或重新整理後再試。';
      }
    } finally {if(view===visit)busy=false;}
  }

  button.onclick=()=>{
    clearPeek();
    if(!panel.hidden)return close(true);
    button.setAttribute('aria-expanded','true');panel.hidden=false;
    redraw();place();
    (list.querySelector('button')||closeButton).focus({preventScroll:true});
  };
  const landing=new URL(location.href);
  const requested=landing.searchParams.get('alerts');
  if(location.pathname==='/pwa-test/' && /^[a-zA-Z0-9]{20}$/.test(requested||'')){
    launchId=requested;
    landing.searchParams.delete('alerts');landing.searchParams.delete('from');
    history.replaceState(history.state,'',landing.href);
    button.click();
  }
  closeButton.onclick=()=>close(true);
  const abort=new AbortController(),opt={signal:abort.signal};
  document.addEventListener('pointerdown',e=>{
    if(!panel.hidden && !panel.contains(e.target) && !button.contains(e.target))close();
  },opt);
  document.addEventListener('keydown',e=>{
    if(e.key!=='Escape')return;
    if(peek)clearPeek();
    if(!panel.hidden){e.preventDefault();close(true);}
  },opt);
  document.addEventListener('hy-push-state-load',remount,opt);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)clearPeek();else if(!panel.hidden)redraw();},opt);
  window.addEventListener('resize',place,opt);
  window.addEventListener('scroll',place,{...opt,passive:true});
  function watch(key,query) {
    stops.push(query.onSnapshot({includeMetadataChanges:true},s=>{
      if(!current() || s.metadata.fromCache || s.metadata.hasPendingWrites)return;
      // Each source has its own initial snapshot. Neither that baseline nor a
      // read receipt or a re-render should ring for existing unread messages.
      const previous=streams.get(key),before=previous&&newest(streams);
      if(key==='seen'){
        const saved=s.data();
        seen=new Set(saved?.seen||[]);
        if(newer(saved?.openedAt,openedAt))openedAt=saved.openedAt;
      }
      else streams.set(key,s.docs.map(doc=>toNotice(key,doc.id,doc.data(),uid)));
      errors.delete(key);redraw();
      if(previous&&seen&&panel.hidden&&!dot.hidden){
        const first=newest(streams)[0];
        if(first?.key.startsWith(key+':')&&!seen.has(first.key)&&
          !previous.some(row=>row?.key===first.key)&&newer(first.at,openedAt)&&
          (!before.length||newer(first.at,before[0].at))){
          chime();replyPeek(first);
        }
      }
    },()=>{
      if(!current())return;
      errors.add(key);
      if(key==='seen')seen=new Set();
      else streams.set(key,[]);
      redraw();
    }));
  }
  watch('seen',owner);
  watch('f',db.collection('clubForumPosts').orderBy('at','desc').limit(LIMIT));
  if(staff) {
    const responses=scope=>scope.collection('comments').where('notifyUids','array-contains',uid).orderBy('createdAt','desc').limit(LIMIT);
    watch('c',responses(db));
    if(news)watch('n',responses(newsScope(db)));
  }
  if(staff)watch('g',db.collection('guides').where('status','==','published').where('notifyUids','array-contains',uid).orderBy('noticeAt','desc').limit(LIMIT));
  if(staff)watch('b',chat.collection('notices').orderBy('at','desc').limit(LIMIT));
  return ()=>{
    live=false;abort.abort();stopPhone();clearPeek();
    for (const stop of stops)stop();
    button.remove();panel.remove();
  };
}
